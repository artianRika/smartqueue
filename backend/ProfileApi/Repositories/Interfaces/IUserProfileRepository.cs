using ProfileApi.Models;

namespace ProfileApi.Repositories.Interfaces;

public interface IUserProfileRepository
{
    Task<List<UserProfile>> GetAllAsync();
    Task<UserProfile?> GetByIdAsync(Guid id);
    Task<UserProfile?> GetByClerkUserIdAsync(string clerkUserId);
    Task<UserProfile?> GetByEmailAsync(string email);
    Task<UserProfile> CreateAsync(UserProfile profile);
    Task<bool> UpdateAsync(UserProfile profile);
    Task<bool> UpdateRoleAsync(Guid id, UserRole role);
    Task<bool> DeleteAsync(Guid id);
}