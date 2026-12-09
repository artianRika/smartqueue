using System.ComponentModel.DataAnnotations;
using ProfileApi.Models;

namespace ProfileApi.DTOs;

public record UpdateMembershipRoleRequest(
    [Required] UserRole? Role
);
