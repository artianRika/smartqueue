using Microsoft.EntityFrameworkCore;
using ProfileApi.Models;

namespace ProfileApi.Data;

internal static class DemoDbSeeder
{
    // QueueApi's demo seeder uses the same organization ID without a cross-schema FK.
    private static readonly Guid OrganizationId = new("70000000-0000-4000-8000-000000000001");

    public static async Task SeedAsync(ProfileDbContext db, string? staffClerkUserId)
    {
        if (string.IsNullOrWhiteSpace(staffClerkUserId))
            throw new InvalidOperationException("Set DemoSeed:StaffClerkUserId to a designated Clerk test account.");

        var staff = await db.UserProfiles.SingleOrDefaultAsync(user => user.ClerkUserId == staffClerkUserId)
            ?? throw new InvalidOperationException("The designated staff account must create a SmartQueue profile first.");

        await using var transaction = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO profile.organizations ("Id", "Name", "CreatedAt")
            VALUES ({OrganizationId}, 'SmartQueue Demo', now())
            ON CONFLICT ("Id") DO NOTHING
            """);

        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO profile.organization_memberships ("Id", "UserId", "OrganizationId", "Role", "CreatedAt")
            VALUES ({Guid.NewGuid()}, {staff.Id}, {OrganizationId}, {nameof(UserRole.Staff)}, now())
            ON CONFLICT ("UserId", "OrganizationId") DO NOTHING
            """);

        var membership = await db.OrganizationMemberships.SingleAsync(
            item => item.UserId == staff.Id && item.OrganizationId == OrganizationId);
        if (membership.Role is not (UserRole.Staff or UserRole.OrganizationAdmin))
            throw new InvalidOperationException("The designated test account already has a non-staff demo membership.");

        await transaction.CommitAsync();
    }
}
