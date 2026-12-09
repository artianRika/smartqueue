using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QueueApi.Infrastructure;
using QueueApi.Repositories.Interfaces;
using QueueApi.Services;

namespace QueueApi.Controllers;

[ApiController]
[Authorize]
[Route("api/queues/{queueId:guid}/daily-counters")]
public class QueueDailyCountersController : ControllerBase
{
    private readonly IQueueDailyCounterRepository _counters;
    private readonly IQueueRepository _queues;
    private readonly IProfileLookup _profiles;

    public QueueDailyCountersController(
        IQueueDailyCounterRepository counters,
        IQueueRepository queues,
        IProfileLookup profiles)
    {
        _counters = counters;
        _queues = queues;
        _profiles = profiles;
    }

    // GET: api/queues/{queueId}/daily-counters
    [HttpGet]
    public async Task<IActionResult> GetByQueue(Guid queueId)
    {
        var queue = await _queues.GetByIdAsync(queueId);

        if (queue is null)
            return NotFound();

        var forbidden = await this.RequireStaffForOrganizationAsync(
            _profiles, queue.OrganizationId);

        if (forbidden is not null)
            return forbidden;

        var counters = await _counters.GetByQueueIdAsync(queueId);

        return Ok(counters);
    }

    // GET: api/queues/{queueId}/daily-counters/{ticketDate}
    [HttpGet("{ticketDate}")]
    public async Task<IActionResult> GetByDate(
        Guid queueId, DateOnly ticketDate)
    {
        var queue = await _queues.GetByIdAsync(queueId);

        if (queue is null)
            return NotFound();

        var forbidden = await this.RequireStaffForOrganizationAsync(
            _profiles, queue.OrganizationId);

        if (forbidden is not null)
            return forbidden;

        var counter = await _counters.GetAsync(queueId, ticketDate);

        if (counter is null)
            return NotFound();

        return Ok(counter);
    }
}