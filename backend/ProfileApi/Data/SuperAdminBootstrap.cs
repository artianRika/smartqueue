using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using ProfileApi.Models;

namespace ProfileApi.Data;

internal static class SuperAdminBootstrap
{
    public static async Task PromoteAsync(ProfileDbContext db, string? clerkUserId, string? clerkSecretKey)
    {
        if (string.IsNullOrWhiteSpace(clerkUserId) || !clerkUserId.StartsWith("user_", StringComparison.Ordinal))
            throw new InvalidOperationException("Set Bootstrap:SuperAdminClerkUserId to the designated Clerk user ID.");

        var existingProfile = await db.UserProfiles.AnyAsync(user => user.ClerkUserId == clerkUserId);
        var newProfile = existingProfile ? null : await LoadClerkProfileAsync(clerkUserId, clerkSecretKey);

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

    private static async Task<UserProfile> LoadClerkProfileAsync(string clerkUserId, string? clerkSecretKey)
    {
        if (string.IsNullOrWhiteSpace(clerkSecretKey))
            throw new InvalidOperationException("Set Bootstrap:ClerkSecretKey to create a missing SmartQueue profile.");

        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
        using var request = new HttpRequestMessage(
            HttpMethod.Get, $"https://api.clerk.com/v1/users/{Uri.EscapeDataString(clerkUserId)}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", clerkSecretKey);

        using var response = await client.SendAsync(request);
        if (!response.IsSuccessStatusCode)
            throw new InvalidOperationException($"Clerk user lookup failed (HTTP {(int)response.StatusCode}).");

        var user = await response.Content.ReadFromJsonAsync<ClerkUser>();
        if (user?.Id != clerkUserId || string.IsNullOrWhiteSpace(user.PrimaryEmailId))
            throw new InvalidOperationException("Clerk did not return the designated user with a primary email.");

        var email = user.Emails?.FirstOrDefault(address => address.Id == user.PrimaryEmailId);
        if (email?.Verification?.Status != "verified" || string.IsNullOrWhiteSpace(email.Address))
            throw new InvalidOperationException("Verify the designated Clerk user's primary email before bootstrapping.");

        return new UserProfile
        {
            ClerkUserId = clerkUserId,
            Email = email.Address,
            FirstName = string.IsNullOrWhiteSpace(user.FirstName) ? "Super" : user.FirstName.Trim(),
            LastName = string.IsNullOrWhiteSpace(user.LastName) ? "Admin" : user.LastName.Trim()
        };
    }

    private sealed record ClerkUser(
        string Id,
        [property: JsonPropertyName("first_name")] string? FirstName,
        [property: JsonPropertyName("last_name")] string? LastName,
        [property: JsonPropertyName("primary_email_address_id")] string? PrimaryEmailId,
        [property: JsonPropertyName("email_addresses")] ClerkEmail[]? Emails);

    private sealed record ClerkEmail(
        string Id,
        [property: JsonPropertyName("email_address")] string? Address,
        ClerkVerification? Verification);

    private sealed record ClerkVerification(string Status);
}
