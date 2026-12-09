using Microsoft.EntityFrameworkCore;
using QueueApi.Services;

namespace QueueApi.Data;

internal static class DemoDbSeeder
{
    // ProfileApi creates this organization before this seed command runs.
    private static readonly Guid OrganizationId = new("70000000-0000-4000-8000-000000000001");
    private static readonly Guid QueueId = new("70000000-0000-4000-8000-000000000002");
    private static readonly Guid CounterId = new("70000000-0000-4000-8000-000000000003");
    private static readonly Guid PausedQueueId = new("70000000-0000-4000-8000-000000000004");
    private static readonly Guid RegistrarQueueId = new("70000000-0000-4000-8000-000000000005");
    private static readonly Guid ItSupportQueueId = new("70000000-0000-4000-8000-000000000006");
    private static readonly Guid OverflowCounterId = new("70000000-0000-4000-8000-000000000007");
    private static readonly Guid RegistrarCounterId = new("70000000-0000-4000-8000-000000000008");
    private static readonly Guid ItSupportCounterId = new("70000000-0000-4000-8000-000000000009");

    public static async Task SeedAsync(QueueDbContext db, IProfileLookup profiles, string? staffClerkUserId)
    {
        if (await profiles.GetOrganizationNameAsync(OrganizationId) is null)
            throw new InvalidOperationException("Run the ProfileApi demo seed before the QueueApi demo seed.");

        if (string.IsNullOrWhiteSpace(staffClerkUserId))
            throw new InvalidOperationException("Set DemoSeed:StaffClerkUserId to the designated Clerk test account.");

        var staff = await profiles.GetUserByClerkIdAsync(staffClerkUserId)
            ?? throw new InvalidOperationException("The designated staff account must create a SmartQueue profile first.");

        var role = await profiles.GetOrganizationRoleAsync(staff.Id, OrganizationId);
        if (!OrganizationRoles.CanStaffQueue(role))
            throw new InvalidOperationException("Run the ProfileApi demo seed for the designated staff account first.");

        await using var transaction = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO queue.queues ("Id", "OrganizationId", "Name", "Description", "TicketPrefix", "IsOpen", "CreatedAt")
            VALUES
                ({QueueId}, {OrganizationId}, 'Demo Queue', 'Synthetic queue for deployment checks.', 'DEMO', true, now()),
                ({PausedQueueId}, {OrganizationId}, 'Paused Demo Queue', 'Synthetic queue closed to new tickets.', 'PAUSED', false, now()),
                ({RegistrarQueueId}, {OrganizationId}, 'Demo Registrar', 'Synthetic student registration desk.', 'REG', true, now()),
                ({ItSupportQueueId}, {OrganizationId}, 'Demo IT Support', 'Synthetic support desk with a closed counter.', 'TECH', true, now())
            ON CONFLICT ("Id") DO NOTHING
            """);

        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO queue.counters ("Id", "QueueId", "Name", "IsOpen", "CreatedAt")
            VALUES
                ({CounterId}, {QueueId}, 'Demo Counter', true, now()),
                ({OverflowCounterId}, {QueueId}, 'Overflow Counter', true, now()),
                ({RegistrarCounterId}, {RegistrarQueueId}, 'Registrar Counter', true, now()),
                ({ItSupportCounterId}, {ItSupportQueueId}, 'IT Support Counter', false, now())
            ON CONFLICT ("Id") DO NOTHING
            """);

        // The partial unique indexes prevent taking a staffed counter or double-assigning a staff member.
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO queue.counter_assignments ("Id", "CounterId", "StaffUserId", "AssignedAt")
            VALUES ({Guid.NewGuid()}, {CounterId}, {staff.Id}, now())
            ON CONFLICT DO NOTHING
            """);

        if (!await db.CounterAssignments.AnyAsync(assignment =>
                assignment.CounterId == CounterId && assignment.StaffUserId == staff.Id && assignment.EndedAt == null))
        {
            throw new InvalidOperationException("An existing active assignment conflicts with the demo staff assignment.");
        }

        await transaction.CommitAsync();
    }
}
