using Microsoft.EntityFrameworkCore;
using ProfileApi.Data;
using ProfileApi.Models;
using ProfileApi.Repositories.Interfaces;

namespace ProfileApi.Repositories;

public class UserProfileRepository : IUserProfileRepository
{
    private readonly ProfileDbContext _context;

    public UserProfileRepository(ProfileDbContext context)
    {
        _context = context;
    }

    public async Task<List<UserProfile>> GetAllAsync()
    {
        return await _context.UserProfiles
            .AsNoTracking()
            .OrderBy(x => x.FirstName)
            .ToListAsync();
    }

    public async Task<UserProfile?> GetByIdAsync(Guid id)
    {
        return await _context.UserProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id);
    }

    public async Task<UserProfile?> GetByClerkUserIdAsync(
        string clerkUserId)
    {
        return await _context.UserProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.ClerkUserId == clerkUserId);
    }

    public async Task<UserProfile?> GetByEmailAsync(string email)
    {
        var normalizedEmail = email.Trim().ToLowerInvariant();

        return await _context.UserProfiles
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.Email.ToLower() == normalizedEmail);
    }
    
    public async Task<UserProfile> CreateAsync(UserProfile profile)
    {
        _context.UserProfiles.Add(profile);
        await _context.SaveChangesAsync();

        return profile;
    }

    public async Task<bool> UpdateAsync(UserProfile profile)
    {
        var existing = await _context.UserProfiles
            .FirstOrDefaultAsync(x => x.Id == profile.Id);

        if (existing is null)
            return false;

        existing.FirstName = profile.FirstName;
        existing.LastName = profile.LastName;

        await _context.SaveChangesAsync();

        return true;
    }

    public async Task<bool> UpdateRoleAsync(Guid id, UserRole role)
    {
        var existing = await _context.UserProfiles
            .FirstOrDefaultAsync(x => x.Id == id);

        if (existing is null)
            return false;

        existing.Role = role;

        await _context.SaveChangesAsync();

        return true;
    }

    public async Task<bool> DeleteAsync(Guid id)
    {
        var existing = await _context.UserProfiles
            .FirstOrDefaultAsync(x => x.Id == id);

        if (existing is null)
            return false;

        _context.UserProfiles.Remove(existing);
        await _context.SaveChangesAsync();

        return true;
    }
}