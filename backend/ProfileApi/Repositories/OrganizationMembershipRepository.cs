using Microsoft.EntityFrameworkCore;
using ProfileApi.Data;
using ProfileApi.Models;
using ProfileApi.Repositories.Interfaces;

namespace ProfileApi.Repositories;

public class OrganizationMembershipRepository
    : IOrganizationMembershipRepository
{
    private readonly ProfileDbContext _context;

    public OrganizationMembershipRepository(ProfileDbContext context)
    {
        _context = context;
    }

    public async Task<List<OrganizationMembership>> GetAllAsync()
    {
        return await _context.OrganizationMemberships
            .AsNoTracking()
            .Include(x => x.User)
            .Include(x => x.Organization)
            .ToListAsync();
    }

    public async Task<OrganizationMembership?> GetByIdAsync(Guid id)
    {
        return await _context.OrganizationMemberships
            .AsNoTracking()
            .Include(x => x.User)
            .Include(x => x.Organization)
            .FirstOrDefaultAsync(x => x.Id == id);
    }

    public async Task<List<OrganizationMembership>> GetByOrganizationAsync(
        Guid organizationId)
    {
        return await _context.OrganizationMemberships
            .AsNoTracking()
            .Include(x => x.User)
            .Include(x => x.Organization)
            .Where(x => x.OrganizationId == organizationId)
            .ToListAsync();
    }

    public async Task<List<OrganizationMembership>> GetByUserAsync(
        Guid userId)
    {
        return await _context.OrganizationMemberships
            .AsNoTracking()
            .Include(x => x.User)
            .Include(x => x.Organization)
            .Where(x => x.UserId == userId)
            .ToListAsync();
    }
    
    public async Task<OrganizationMembership?> GetByUserAndOrganizationAsync(
        Guid userId,
        Guid organizationId)
    {
        return await _context.OrganizationMemberships
            .AsNoTracking()
            .FirstOrDefaultAsync(x =>
                x.UserId == userId &&
                x.OrganizationId == organizationId);
    }

    public async Task<bool> UserExistsAsync(Guid userId)
    {
        return await _context.UserProfiles
            .AnyAsync(x => x.Id == userId);
    }

    public async Task<bool> OrganizationExistsAsync(Guid organizationId)
    {
        return await _context.Organizations
            .AnyAsync(x => x.Id == organizationId);
    }

    public async Task<bool> MembershipExistsAsync(
        Guid userId,
        Guid organizationId)
    {
        return await _context.OrganizationMemberships
            .AnyAsync(x =>
                x.UserId == userId &&
                x.OrganizationId == organizationId);
    }

    public async Task<OrganizationMembership> CreateAsync(
        OrganizationMembership membership)
    {
        _context.OrganizationMemberships.Add(membership);

        await _context.SaveChangesAsync();

        return membership;
    }

    public async Task<bool> UpdateRoleAsync(Guid id, UserRole role)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync();
        var membership = await _context.OrganizationMemberships
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id);

        if (membership is null)
            return false;

        await LockCounterAssignmentsAsync(membership.UserId);

        var updated = await _context.OrganizationMemberships
            .Where(item => item.Id == id)
            .ExecuteUpdateAsync(setters => setters.SetProperty(item => item.Role, role));

        if (updated == 0)
            return false;

        if (role == UserRole.Visitor)
            await ReleaseCounterAssignmentAsync(membership);

        await transaction.CommitAsync();
        return true;
    }

    public async Task<bool> DeleteAsync(Guid id)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync();
        var membership = await _context.OrganizationMemberships
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id);

        if (membership is null)
            return false;

        await LockCounterAssignmentsAsync(membership.UserId);

        var deleted = await _context.OrganizationMemberships
            .Where(item => item.Id == id)
            .ExecuteDeleteAsync();

        if (deleted == 0)
            return false;

        await ReleaseCounterAssignmentAsync(membership);
        await transaction.CommitAsync();
        return true;
    }

    private Task LockCounterAssignmentsAsync(Guid userId)
    {
        // Same transaction lock as QueueApi's counter assignment creation.
        return _context.Database.ExecuteSqlInterpolatedAsync($"""
            SELECT pg_advisory_xact_lock(hashtextextended('smartqueue.counter-assignment:' || CAST({userId} AS text), 0))
            """);
    }

    private async Task ReleaseCounterAssignmentAsync(OrganizationMembership membership)
    {
        // ProfileApi can run before QueueApi creates its tables.
        var assignmentTableExists = await _context.Database.SqlQuery<bool>($"""
            SELECT to_regclass('queue.counter_assignments') IS NOT NULL AS "Value"
            """).SingleAsync();

        if (!assignmentTableExists)
            return;

        var superAdmin = await _context.UserProfiles.AnyAsync(
            user => user.Id == membership.UserId && user.Role == UserRole.SuperAdmin);

        if (superAdmin)
            return;

        await _context.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE queue.counter_assignments AS assignment
            SET "EndedAt" = statement_timestamp()
            FROM queue.counters AS counter
            JOIN queue.queues AS queue ON queue."Id" = counter."QueueId"
            WHERE assignment."CounterId" = counter."Id"
              AND assignment."StaffUserId" = {membership.UserId}
              AND assignment."EndedAt" IS NULL
              AND queue."OrganizationId" = {membership.OrganizationId}
            """);
    }
}
