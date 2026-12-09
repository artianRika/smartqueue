using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ProfileApi.DTOs;
using ProfileApi.Models;
using ProfileApi.Repositories.Interfaces;
using ProfileApi.Services;

namespace ProfileApi.Controllers;

[ApiController]
[Authorize]
[Route("api/userprofiles")]
public class UserProfilesController : ControllerBase
{
    private readonly IUserProfileRepository _repository;

    public UserProfilesController(IUserProfileRepository repository)
    {
        _repository = repository;
    }

    private string? ClerkUserId =>
        User.FindFirstValue("sub");

    private async Task<bool> IsSuperAdminAsync()
    {
        if (string.IsNullOrWhiteSpace(ClerkUserId))
            return false;

        var user = await _repository.GetByClerkUserIdAsync(ClerkUserId);

        return user?.Role == UserRole.SuperAdmin;
    }

    // GET: api/userprofiles/me
    [HttpGet("me")]
    public async Task<IActionResult> GetMe()
    {
        if (string.IsNullOrWhiteSpace(ClerkUserId))
            return Unauthorized();

        var profile = await _repository.GetByClerkUserIdAsync(
            ClerkUserId);

        if (profile is null)
            return NotFound("Profile not created yet.");

        return Ok(profile);
    }

    // POST: api/userprofiles/me
    [HttpPost("me")]
    public async Task<IActionResult> CreateMe(
        [FromBody] CreateUserProfileRequest request,
        [FromServices] ClerkUserClient clerk,
        [FromServices] IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(ClerkUserId))
            return Unauthorized();

        var existing = await _repository.GetByClerkUserIdAsync(
            ClerkUserId);

        if (existing is not null)
            return Conflict("Profile already exists.");

        var secretKey = configuration["Clerk:SecretKey"];
        if (string.IsNullOrWhiteSpace(secretKey))
            return StatusCode(StatusCodes.Status503ServiceUnavailable, "Clerk email verification is not configured.");

        string? email;
        try
        {
            var user = await clerk.GetAsync(ClerkUserId, secretKey, cancellationToken);
            email = user.GetVerifiedPrimaryEmail();
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException ||
            (exception is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, "Could not verify the email with Clerk. Try again later.");
        }

        if (email is null || email.Length > 320)
            return UnprocessableEntity("A verified primary email is required to create a profile.");

        var profile = new UserProfile
        {
            Id = Guid.NewGuid(),
            ClerkUserId = ClerkUserId,
            FirstName = request.FirstName.Trim(),
            LastName = request.LastName.Trim(),
            Email = email,
            Role = UserRole.Visitor,
            CreatedAt = DateTime.UtcNow
        };

        UserProfile created;
        try
        {
            created = await _repository.CreateAsync(profile);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
            {
                SqlState: PostgresErrorCodes.UniqueViolation,
                ConstraintName: "IX_user_profiles_ClerkUserId"
            })
        {
            return Conflict("Profile already exists.");
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
            {
                SqlState: PostgresErrorCodes.UniqueViolation,
                ConstraintName: "IX_user_profiles_Email"
            })
        {
            return Conflict("A profile already uses this email.");
        }

        return CreatedAtAction(
            nameof(GetMe),
            null,
            created);
    }

    // PUT: api/userprofiles/me
    [HttpPut("me")]
    public async Task<IActionResult> UpdateMe(
        [FromBody] UpdateUserProfileRequest request)
    {
        if (string.IsNullOrWhiteSpace(ClerkUserId))
            return Unauthorized();

        var existing = await _repository.GetByClerkUserIdAsync(
            ClerkUserId);

        if (existing is null)
            return NotFound();

        if (string.IsNullOrWhiteSpace(request.FirstName) ||
            string.IsNullOrWhiteSpace(request.LastName))
        {
            return BadRequest("First and last name are required.");
        }

        var profile = new UserProfile
        {
            Id = existing.Id,
            FirstName = request.FirstName.Trim(),
            LastName = request.LastName.Trim()
        };

        var updated = await _repository.UpdateAsync(profile);

        return updated ? NoContent() : NotFound();
    }

    // GET: api/userprofiles
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        if (!await IsSuperAdminAsync())
            return Forbid();

        return Ok(await _repository.GetAllAsync());
    }

    // GET: api/userprofiles/{id}
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        if (!await IsSuperAdminAsync())
            return Forbid();

        var profile = await _repository.GetByIdAsync(id);

        return profile is null ? NotFound() : Ok(profile);
    }

    // PATCH: api/userprofiles/{id}/role
    [HttpPatch("{id:guid}/role")]
    public async Task<IActionResult> UpdateRole(
        Guid id,
        [FromBody] UpdateUserRoleRequest request)
    {
        if (!await IsSuperAdminAsync())
            return Forbid();

        if (request.Role is null ||
            !Enum.IsDefined(request.Role.Value))
        {
            return BadRequest("Invalid role.");
        }

        // Organization-specific roles belong to memberships.
        if (request.Role.Value is not
            (UserRole.Visitor or UserRole.SuperAdmin))
        {
            return BadRequest(
                "Staff and OrganizationAdmin must be assigned through organization memberships.");
        }

        var updated = await _repository.UpdateRoleAsync(
            id,
            request.Role.Value);

        return updated ? NoContent() : NotFound();
    }

    // DELETE: api/userprofiles/{id}
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        if (!await IsSuperAdminAsync())
            return Forbid();

        var deleted = await _repository.DeleteAsync(id);

        return deleted ? NoContent() : NotFound();
    }
}
