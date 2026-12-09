using Microsoft.EntityFrameworkCore;
using ProfileApi.Data;
using ProfileApi.Models;
using ProfileApi.Repositories.Interfaces;

namespace ProfileApi.Repositories;

public class OrganizationRepository : IOrganizationRepository
{
    private readonly ProfileDbContext _context;

    public OrganizationRepository(ProfileDbContext context)
    {
        _context = context;
    }

    public async Task<List<Organization>> GetAllAsync()
    {
        return await _context.Organizations
            .AsNoTracking()
            .OrderBy(x => x.Name)
            .ToListAsync();
    }

    public async Task<Organization?> GetByIdAsync(Guid id)
    {
        return await _context.Organizations
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id);
    }

    public async Task<Organization> CreateAsync(Organization organization)
    {
        _context.Organizations.Add(organization);

        await _context.SaveChangesAsync();

        return organization;
    }

    public async Task<bool> UpdateAsync(Organization organization)
    {
        var existing = await _context.Organizations
            .FirstOrDefaultAsync(x => x.Id == organization.Id);

        if (existing is null)
            return false;

        existing.Name = organization.Name;

        await _context.SaveChangesAsync();

        return true;
    }

    public async Task<OrganizationDeletionResult> DeleteAsync(Guid id)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync();
        // Use the same transaction lock as QueueApi when it creates a queue for this organization.
        await _context.Database.ExecuteSqlInterpolatedAsync($"""
            SELECT pg_advisory_xact_lock(hashtextextended('smartqueue.organization:' || CAST({id} AS text), 0))
            """);

        var existing = await _context.Organizations
            .FirstOrDefaultAsync(x => x.Id == id);

        if (existing is null)
            return OrganizationDeletionResult.NotFound;

        // ProfileApi can start before QueueApi has applied its migrations.
        var queuesTableExists = await _context.Database.SqlQuery<bool>($"""
            SELECT to_regclass('queue.queues') IS NOT NULL AS "Value"
            """).SingleAsync();

        if (queuesTableExists && await _context.Database.SqlQuery<bool>($"""
            SELECT EXISTS (SELECT 1 FROM queue.queues WHERE "OrganizationId" = {id}) AS "Value"
            """).SingleAsync())
        {
            return OrganizationDeletionResult.HasQueues;
        }

        _context.Organizations.Remove(existing);

        await _context.SaveChangesAsync();
        await transaction.CommitAsync();

        return OrganizationDeletionResult.Deleted;
    }
}
