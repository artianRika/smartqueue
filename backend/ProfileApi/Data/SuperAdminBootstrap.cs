using Microsoft.EntityFrameworkCore;
using ProfileApi.Models;
using ProfileApi.Services;

namespace ProfileApi.Data;

internal static class SuperAdminBootstrap
{
    public static async Task PromoteAsync(ProfileDbContext db, ClerkUserClient clerk, string? clerkUserId, string? clerkSecretKey)
    {
        if (string.IsNullOrWhiteSpace(clerkUserId) || !clerkUserId.StartsWith("user_", StringComparison.Ordinal))
            throw new InvalidOperationException("Set Bootstrap:SuperAdminClerkUserId to the designated Clerk user ID.");

        var existingProfile = await db.UserProfiles.AnyAsync(user => user.ClerkUserId == clerkUserId);
        var newProfile = existingProfile ? null : await LoadClerkProfileAsync(clerk, clerkUserId, clerkSecretKey);

        await using var transaction = await db.Database.BeginTransactionAsync();
        // Serialize bootstrap executions so two accounts cannot both become the first admin.
        await db.Database.ExecuteSqlRawAsync("LOCK TABLE profile.user_profiles IN SHARE ROW EXCLUSIVE MODE");

        var profile = await db.UserProfiles.SingleOrDefaultAsync(user => user.ClerkUserId == clerkUserId);

        if (profile?.Role != UserRole.SuperAdmin)
        {
            if (await db.UserProfiles.AnyAsync(user => user.Role == UserRole.SuperAdmin))
                throw new InvalidOperationException("A SuperAdmin already exists. Use the existing admin API to grant additional roles.");

            if (profile is null)
            {
                profile = newProfile ?? throw new InvalidOperationException("The designated profile was removed during bootstrap. Retry the job.");
                if (await db.UserProfiles.AnyAsync(user => user.Email == profile.Email))
                    throw new InvalidOperationException("The Clerk email already belongs to a different SmartQueue profile.");

                db.UserProfiles.Add(profile);
            }

            profile.Role = UserRole.SuperAdmin;
            await db.SaveChangesAsync();
        }

        await transaction.CommitAsync();
    }

    private static async Task<UserProfile> LoadClerkProfileAsync(ClerkUserClient clerk, string clerkUserId, string? clerkSecretKey)
    {
        if (string.IsNullOrWhiteSpace(clerkSecretKey))
            throw new InvalidOperationException("Set Bootstrap:ClerkSecretKey to create a missing SmartQueue profile.");

        var user = await clerk.GetAsync(clerkUserId, clerkSecretKey);
        var email = user.GetVerifiedPrimaryEmail();
        if (email is null || email.Length > 320)
            throw new InvalidOperationException("Verify the designated Clerk user's primary email before bootstrapping.");

        return new UserProfile
        {
            ClerkUserId = clerkUserId,
            Email = email,
            FirstName = string.IsNullOrWhiteSpace(user.FirstName) ? "Super" : user.FirstName.Trim(),
            LastName = string.IsNullOrWhiteSpace(user.LastName) ? "Admin" : user.LastName.Trim()
        };
    }
}
