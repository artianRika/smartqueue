using System.ComponentModel.DataAnnotations;
using ProfileApi.Models;

namespace ProfileApi.DTOs;

public record CreateMembershipRequest(
    Guid? UserId,
    Guid OrganizationId,
    [Required] UserRole? Role,
    [EmailAddress] string? Email = null
);