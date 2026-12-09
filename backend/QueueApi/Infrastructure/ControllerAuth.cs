using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using QueueApi.Repositories.Interfaces;
using QueueApi.Services;

namespace QueueApi.Infrastructure;

public static class ControllerAuth
{
    public static string? GetClerkUserId(this ControllerBase controller) =>
        controller.User.FindFirstValue("sub");

    public static async Task<ActionResult<ProfileUser>> RequireProfileAsync(
        this ControllerBase controller,
        IProfileLookup profiles)
    {
        var clerkUserId = controller.GetClerkUserId();

        if (string.IsNullOrWhiteSpace(clerkUserId))
            return controller.Unauthorized();

        var profile = await profiles.GetUserByClerkIdAsync(clerkUserId);

        if (profile is null)
            return controller.NotFound("Profile not created yet. Call ProfileApi POST /api/userprofiles/me first.");

        return profile;
    }

    public static async Task<IActionResult?> RequireStaffForOrganizationAsync(
        this ControllerBase controller,
        IProfileLookup profiles,
        Guid organizationId)
    {
        var profileResult = await controller.RequireProfileAsync(profiles);

        if (profileResult.Result is not null)
            return profileResult.Result;

        var profile = profileResult.Value!;
        var role = await profiles.GetOrganizationRoleAsync(profile.Id, organizationId);

        if (!OrganizationRoles.CanStaffQueue(role))
            return controller.Forbid();

        return null;
    }

    public static async Task<IActionResult?> RequireOwnerOrStaffForOrganizationAsync(
        this ControllerBase controller,
        IProfileLookup profiles,
        Guid ticketUserId,
        Guid organizationId)
    {
        var profileResult = await controller.RequireProfileAsync(profiles);

        if (profileResult.Result is not null)
            return profileResult.Result;

        if (profileResult.Value!.Id == ticketUserId)
            return null;

        return await controller.RequireStaffForOrganizationAsync(profiles, organizationId);
    }

    public static async Task<IActionResult?> RequireOrganizationAdministratorAsync(
        this ControllerBase controller, IProfileLookup profiles, Guid organizationId)
    {
        var profile = await controller.RequireProfileAsync(profiles);
        if (profile.Result is not null)
            return profile.Result;

        var role = await profiles.GetOrganizationRoleAsync(profile.Value!.Id, organizationId);
        return OrganizationRoles.CanManageOrganization(role) ? null : controller.Forbid();
    }

    public static async Task<IActionResult?> RequireCounterOperatorAsync(
        this ControllerBase controller,
        IProfileLookup profiles,
        ICounterAssignmentRepository assignments,
        Guid organizationId,
        Guid? counterId,
        Guid? ticketOwnerId = null)
    {
        var profile = await controller.RequireProfileAsync(profiles);
        if (profile.Result is not null)
            return profile.Result;

        var userId = profile.Value!.Id;
        if (userId == ticketOwnerId)
            return null;

        var role = await profiles.GetOrganizationRoleAsync(userId, organizationId);
        if (OrganizationRoles.CanManageOrganization(role))
            return null;

        if (role != OrganizationRoles.Staff || counterId is not Guid assignedCounterId)
            return controller.Forbid();

        var assignment = await assignments.GetActiveByCounterIdAsync(assignedCounterId);
        return assignment?.StaffUserId == userId ? null : controller.Forbid();
    }
}
