using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QueueApi.Infrastructure;
using QueueApi.Messaging;
using QueueApi.Repositories.Interfaces;
using QueueApi.Services;

namespace QueueApi.Controllers;

[ApiController]
[Authorize]
[Route("api/signalr")]
public class SignalRController : ControllerBase
{
    private readonly SignalRNegotiateService? _signalR;
    private readonly ITicketRepository _tickets;
    private readonly IQueueRepository _queues;
    private readonly IProfileLookup _profiles;

    public SignalRController(
        IEnumerable<SignalRNegotiateService> signalR,
        ITicketRepository tickets,
        IQueueRepository queues,
        IProfileLookup profiles)
    {
        _signalR = signalR.FirstOrDefault();
        _tickets = tickets;
        _queues = queues;
        _profiles = profiles;
    }

    // POST: api/signalr/negotiate?ticketId=&queueId=
    [HttpPost("negotiate")]
    public async Task<IActionResult> Negotiate(
        [FromQuery] Guid? ticketId,
        [FromQuery] Guid? queueId,
        CancellationToken cancellationToken)
    {
        if (_signalR is null)
            return StatusCode(
                StatusCodes.Status503ServiceUnavailable,
                "SignalR is not configured.");

        var userId = this.GetClerkUserId();

        if (string.IsNullOrWhiteSpace(userId))
            return Unauthorized();

        var profileResult = await this.RequireProfileAsync(_profiles);

        if (profileResult.Result is not null)
            return profileResult.Result;

        // Validate access to the requested ticket.
        if (ticketId is Guid requestedTicketId)
        {
            var ticket = await _tickets.GetByIdAsync(requestedTicketId);

            if (ticket is null)
                return NotFound("Ticket was not found.");

            var queue = await _queues.GetByIdAsync(ticket.QueueId);

            if (queue is null)
                return NotFound("Queue was not found.");

            var forbidden =
                await this.RequireOwnerOrStaffForOrganizationAsync(
                    _profiles,
                    ticket.UserId,
                    queue.OrganizationId);

            if (forbidden is not null)
                return forbidden;
        }

        // Validate access to the requested queue.
        if (queueId is Guid requestedQueueId)
        {
            var queue = await _queues.GetByIdAsync(requestedQueueId);

            if (queue is null)
                return NotFound("Queue was not found.");

            var forbidden =
                await this.RequireStaffForOrganizationAsync(
                    _profiles,
                    queue.OrganizationId);

            if (forbidden is not null)
                return forbidden;
        }

        // Negotiate only after all permissions have been validated.
        var response = await _signalR.NegotiateAsync(
            userId,
            ticketId,
            queueId,
            cancellationToken);

        return Ok(response);
    }
}