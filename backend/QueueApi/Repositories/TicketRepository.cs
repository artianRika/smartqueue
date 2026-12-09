using Microsoft.EntityFrameworkCore;
using QueueApi.Data;
using QueueApi.DTOs;
using QueueApi.Infrastructure;
using QueueApi.Messaging;
using QueueApi.Models;
using QueueApi.Repositories.Interfaces;

namespace QueueApi.Repositories;

public class TicketRepository : ITicketRepository
{
    private readonly QueueDbContext _context;

    public TicketRepository(QueueDbContext context)
    {
        _context = context;
    }

    public async Task<List<Ticket>> GetByQueueAsync(
        Guid queueId,
        TicketStatus? status,
        DateOnly? ticketDate)
    {
        var tickets = _context.Tickets.AsNoTracking().Where(x => x.QueueId == queueId);

        if (ticketDate is not null)
            tickets = tickets.Where(x => x.TicketDate == ticketDate);

        var query = WithEffectiveStatus(tickets);

        if (status is not null)
            query = query.Where(x => x.Status == status);

        var results = await query
            .OrderBy(x => x.Ticket.SortOrder)
            .ThenBy(x => x.Ticket.Number)
            .ToListAsync();

        return results.Select(ApplyEffectiveStatus).ToList();
    }

    public async Task<Ticket?> GetByIdAsync(Guid id)
    {
        var result = await WithEffectiveStatus(_context.Tickets.AsNoTracking())
            .FirstOrDefaultAsync(x => x.Ticket.Id == id);

        return result is null ? null : ApplyEffectiveStatus(result);
    }
    
    public async Task<List<Ticket>> GetByUserAsync(Guid userId)
    {
        var results = await WithEffectiveStatus(
                _context.Tickets
                    .AsNoTracking()
                    .Where(x => x.UserId == userId))
            .OrderByDescending(x => x.Ticket.CreatedAt)
            .ToListAsync();

        return results.Select(ApplyEffectiveStatus).ToList();
    }

    public async Task<Ticket> CreateAsync(Guid queueId, Guid userId, string ticketPrefix)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync();
        await RequireOpenQueueAsync(queueId);

        var now = DateTime.UtcNow;
        var ticketDate = DateOnly.FromDateTime(now);

        await ExpirePreviousDaysAsync(queueId, ticketDate);

        // Tickets inserted without going through this counter (seed or manual data)
        // must never be handed out again, so the counter never falls behind them.
        var numberValue = await DbCommands.ScalarAsync(
            _context,
            """
            INSERT INTO queue.queue_daily_counters ("QueueId", "TicketDate", "LastNumber")
            SELECT @queueId, @ticketDate, COALESCE(MAX("Number"), 0) + 1
            FROM queue.tickets
            WHERE "QueueId" = @queueId AND "TicketDate" = @ticketDate
            ON CONFLICT ("QueueId", "TicketDate")
            DO UPDATE SET "LastNumber" = GREATEST(
                queue.queue_daily_counters."LastNumber",
                EXCLUDED."LastNumber" - 1) + 1
            RETURNING "LastNumber"
            """,
            ("queueId", queueId),
            ("ticketDate", ticketDate));

        if (numberValue is not int number)
            throw new InvalidOperationException("Failed to issue a ticket number.");

        var ticket = new Ticket
        {
            Id = Guid.NewGuid(),
            QueueId = queueId,
            UserId = userId,
            Number = number,
            SortOrder = number,
            TicketCode = $"{ticketPrefix}{number}",
            TicketDate = ticketDate,
            Status = TicketStatus.Waiting,
            CreatedAt = now
        };

        _context.Tickets.Add(ticket);
        OutboxWriter.Add(_context, TicketEventTypes.TicketCreated, ticket);
        await RepositorySave.SaveChangesAsync(_context);
        await transaction.CommitAsync();

        return ticket;
    }

    public async Task<Ticket?> CallNextAsync(Guid counterId, Guid queueId)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync();
        await RequireOpenQueueAsync(queueId);

        var lockedCounter = await DbCommands.ScalarAsync(
            _context,
            """
            SELECT "IsOpen"
            FROM queue.counters
            WHERE "Id" = @counterId AND "QueueId" = @queueId
            FOR UPDATE
            """,
            ("counterId", counterId),
            ("queueId", queueId));

        if (lockedCounter is not bool counterIsOpen)
            return null;

        if (!counterIsOpen)
            throw new ConflictException("Counter is closed.");

        var calledAt = DateTime.UtcNow;
        var ticketDate = DateOnly.FromDateTime(calledAt);

        await ExpirePreviousDaysAsync(queueId, ticketDate);

        var hasActiveTicket = await _context.Tickets.AnyAsync(x =>
            x.CounterId == counterId &&
            (x.Status == TicketStatus.Called || x.Status == TicketStatus.Serving));

        if (hasActiveTicket)
            throw new ConflictException("This counter already has a ticket in progress.");

        var ticketIdValue = await DbCommands.ScalarAsync(
            _context,
            """
            UPDATE queue.tickets
            SET "Status" = 'Called',
                "CounterId" = @counterId,
                "CalledAt" = @calledAt
            WHERE "Id" = (
                SELECT "Id"
                FROM queue.tickets
                WHERE "QueueId" = @queueId
                  AND "TicketDate" = @ticketDate
                  AND "Status" = 'Waiting'
                ORDER BY "SortOrder", "Number"
                FOR UPDATE SKIP LOCKED
                LIMIT 1
            )
            RETURNING "Id"
            """,
            ("counterId", counterId),
            ("calledAt", calledAt),
            ("queueId", queueId),
            ("ticketDate", ticketDate));

        if (ticketIdValue is not Guid ticketId)
        {
            await transaction.CommitAsync();
            return null;
        }

        var ticket = await _context.Tickets.FirstAsync(x => x.Id == ticketId);

        OutboxWriter.Add(_context, TicketEventTypes.TicketCalled, ticket);
        await RepositorySave.SaveChangesAsync(_context);
        await transaction.CommitAsync();

        return ticket;
    }

    public Task<Ticket?> StartServiceAsync(Guid id)
    {
        return TransitionAsync(
            id,
            TicketStatus.Called,
            TicketStatus.Serving,
            TicketEventTypes.TicketServiceStarted,
            ticket => ticket.ServiceStartedAt = DateTime.UtcNow,
            "Only a called ticket can be started.");
    }

    public Task<Ticket?> CompleteAsync(Guid id)
    {
        return TransitionAsync(
            id,
            TicketStatus.Serving,
            TicketStatus.Completed,
            TicketEventTypes.TicketCompleted,
            ticket => ticket.CompletedAt = DateTime.UtcNow,
            "Only a ticket in service can be completed.");
    }

    public async Task<Ticket?> CancelAsync(Guid id)
    {
        var result = await WithEffectiveStatus(_context.Tickets)
            .FirstOrDefaultAsync(x => x.Ticket.Id == id);

        if (result is null)
            return null;

        if (result.Status is not (TicketStatus.Waiting or TicketStatus.Called))
            throw new ConflictException("Only a waiting or called ticket can be cancelled.");

        var ticket = result.Ticket;
        ticket.Status = TicketStatus.Cancelled;
        OutboxWriter.Add(_context, TicketEventTypes.TicketCancelled, ticket);
        await RepositorySave.SaveChangesAsync(_context);

        return ticket;
    }

    public async Task<Ticket?> PostponeAsync(Guid id)
    {
        const int spots = 3;

        await using var transaction = await _context.Database.BeginTransactionAsync();

        var statusValue = await DbCommands.ScalarAsync(
            _context,
            """
            SELECT CASE WHEN "TicketDate" < @today AND "Status" IN ('Waiting', 'Called')
                        THEN 'Expired' ELSE "Status" END
            FROM queue.tickets
            WHERE "Id" = @id
            FOR UPDATE
            """,
            ("id", id),
            ("today", DateOnly.FromDateTime(DateTime.UtcNow)));

        if (statusValue is not string status)
        {
            await transaction.CommitAsync();
            return null;
        }

        if (status != nameof(TicketStatus.Waiting))
            throw new ConflictException("Only a waiting ticket can be moved back in the queue.");

        // Lock the tickets we may pass before rotating their order.
        await DbCommands.ExecuteAsync(
            _context,
            """
            SELECT t."Id"
            FROM queue.tickets t
            JOIN queue.tickets mine ON mine."Id" = @id
            WHERE t."QueueId" = mine."QueueId"
              AND t."TicketDate" = mine."TicketDate"
              AND t."Status" = 'Waiting'
              AND t."SortOrder" > mine."SortOrder"
            ORDER BY t."SortOrder"
            LIMIT @spots
            FOR UPDATE
            """,
            ("id", id),
            ("spots", spots));

        // Park the group on a free range first. Postgres checks the unique order per row,
        // so a direct rotation would collide with the keys still held by the other tickets.
        await DbCommands.ExecuteAsync(
            _context,
            """
            WITH mine AS (
                SELECT "Id", "QueueId", "TicketDate", "SortOrder"
                FROM queue.tickets
                WHERE "Id" = @id
            ),
            behind AS (
                SELECT t."Id"
                FROM queue.tickets t
                JOIN mine m
                  ON t."QueueId" = m."QueueId"
                 AND t."TicketDate" = m."TicketDate"
                WHERE t."Status" = 'Waiting'
                  AND t."SortOrder" > m."SortOrder"
                ORDER BY t."SortOrder"
                LIMIT @spots
            )
            UPDATE queue.tickets AS ticket
            SET "SortOrder" = ticket."SortOrder" + 1000000000000
            WHERE ticket."Id" = @id
               OR ticket."Id" IN (SELECT "Id" FROM behind)
            """,
            ("id", id),
            ("spots", spots));

        var updated = await DbCommands.ExecuteAsync(
            _context,
            """
            WITH mine AS (
                SELECT "Id", "QueueId", "TicketDate", "SortOrder" - 1000000000000 AS "SortOrder"
                FROM queue.tickets
                WHERE "Id" = @id
            ),
            behind AS (
                SELECT t."Id", t."SortOrder" - 1000000000000 AS "SortOrder"
                FROM queue.tickets t
                JOIN mine m
                  ON t."QueueId" = m."QueueId"
                 AND t."TicketDate" = m."TicketDate"
                WHERE t."Id" <> m."Id"
                  AND t."Status" = 'Waiting'
                  AND t."SortOrder" > 1000000000000
                ORDER BY t."SortOrder"
                LIMIT @spots
            ),
            group_rows AS (
                SELECT "Id", "SortOrder", 0 AS seq
                FROM mine
                UNION ALL
                SELECT "Id", "SortOrder", ROW_NUMBER() OVER (ORDER BY "SortOrder")
                FROM behind
            ),
            rotated AS (
                SELECT g."Id",
                       CASE
                           WHEN g.seq = 0 THEN (
                               SELECT last_row."SortOrder"
                               FROM group_rows last_row
                               ORDER BY last_row.seq DESC
                               LIMIT 1
                           )
                           ELSE (
                               SELECT previous_row."SortOrder"
                               FROM group_rows previous_row
                               WHERE previous_row.seq = g.seq - 1
                           )
                       END AS new_order
                FROM group_rows g
            )
            UPDATE queue.tickets AS ticket
            SET "SortOrder" = rotated.new_order
            FROM rotated
            WHERE ticket."Id" = rotated."Id"
            """,
            ("id", id),
            ("spots", spots));

        if (updated <= 1)
            throw new ConflictException("This ticket is already at the end of the queue.");

        _context.ChangeTracker.Clear();
        var ticket = await _context.Tickets.FirstAsync(x => x.Id == id);

        OutboxWriter.Add(_context, TicketEventTypes.TicketPostponed, ticket);
        await RepositorySave.SaveChangesAsync(_context);
        await transaction.CommitAsync();

        return ticket;
    }

    public Task<Ticket?> MarkNoShowAsync(Guid id)
    {
        return TransitionAsync(
            id,
            TicketStatus.Called,
            TicketStatus.NoShow,
            TicketEventTypes.TicketNoShow,
            _ => { },
            "Only a called ticket can be marked as a no-show.");
    }

    public async Task<TicketPositionResponse?> GetPositionAsync(Guid id)
    {
        var ticket = await GetByIdAsync(id);

        if (ticket is null)
            return null;

        if (ticket.Status != TicketStatus.Waiting)
        {
            return new TicketPositionResponse
            {
                TicketId = ticket.Id,
                Status = ticket.Status,
                Position = null
            };
        }

        var ahead = await _context.Tickets.CountAsync(x =>
            x.QueueId == ticket.QueueId &&
            x.TicketDate == ticket.TicketDate &&
            x.Status == TicketStatus.Waiting &&
            (x.SortOrder < ticket.SortOrder ||
             (x.SortOrder == ticket.SortOrder && x.Number < ticket.Number)));

        return new TicketPositionResponse
        {
            TicketId = ticket.Id,
            Status = ticket.Status,
            Position = ahead + 1
        };
    }

    private async Task RequireOpenQueueAsync(Guid queueId)
    {
        // A shared lock keeps the queue open until the transaction commits while allowing concurrent ticket work.
        var queueIsOpen = await DbCommands.ScalarAsync(
            _context,
            """
            SELECT "IsOpen"
            FROM queue.queues
            WHERE "Id" = @queueId
            FOR SHARE
            """,
            ("queueId", queueId));

        if (queueIsOpen is not true)
            throw new ConflictException("Queue is closed or no longer exists.");
    }

    // Numbers reset daily, so tickets left open from an earlier day can no longer be served.
    private Task<int> ExpirePreviousDaysAsync(Guid queueId, DateOnly today)
    {
        return _context.Tickets
            .Where(x =>
                x.QueueId == queueId &&
                x.TicketDate < today &&
                (x.Status == TicketStatus.Waiting || x.Status == TicketStatus.Called))
            .ExecuteUpdateAsync(setters => setters.SetProperty(x => x.Status, TicketStatus.Expired));
    }

    private static IQueryable<TicketWithStatus> WithEffectiveStatus(IQueryable<Ticket> tickets)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        return tickets.Select(ticket => new TicketWithStatus
        {
            Ticket = ticket,
            Status = ticket.TicketDate < today &&
                (ticket.Status == TicketStatus.Waiting || ticket.Status == TicketStatus.Called)
                    ? TicketStatus.Expired
                    : ticket.Status
        });
    }

    private static Ticket ApplyEffectiveStatus(TicketWithStatus result)
    {
        result.Ticket.Status = result.Status;
        return result.Ticket;
    }

    private sealed class TicketWithStatus
    {
        public required Ticket Ticket { get; init; }
        public required TicketStatus Status { get; init; }
    }

    private async Task<Ticket?> TransitionAsync(
        Guid id,
        TicketStatus requiredStatus,
        TicketStatus nextStatus,
        string eventType,
        Action<Ticket> apply,
        string conflictMessage)
    {
        var result = await WithEffectiveStatus(_context.Tickets)
            .FirstOrDefaultAsync(x => x.Ticket.Id == id);

        if (result is null)
            return null;

        if (result.Status != requiredStatus)
            throw new ConflictException(conflictMessage);

        var ticket = result.Ticket;
        ticket.Status = nextStatus;
        apply(ticket);
        OutboxWriter.Add(_context, eventType, ticket);
        await RepositorySave.SaveChangesAsync(_context);

        return ticket;
    }
}
