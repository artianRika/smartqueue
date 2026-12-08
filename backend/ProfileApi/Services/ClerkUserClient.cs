using System.Net.Http.Headers;
using System.Text.Json.Serialization;

namespace ProfileApi.Services;

public sealed class ClerkUserClient(HttpClient client)
{
    internal async Task<ClerkUser> GetAsync(
        string userId, string secretKey, CancellationToken cancellationToken = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"users/{Uri.EscapeDataString(userId)}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);

        using var response = await client.SendAsync(request, cancellationToken);
        response.EnsureSuccessStatusCode();

        var user = await response.Content.ReadFromJsonAsync<ClerkUser>(cancellationToken);
        return user?.Id == userId
            ? user
            : throw new HttpRequestException("Clerk returned an invalid user response.");
    }

    internal sealed record ClerkUser(
        string Id,
        [property: JsonPropertyName("first_name")] string? FirstName,
        [property: JsonPropertyName("last_name")] string? LastName,
        [property: JsonPropertyName("primary_email_address_id")] string? PrimaryEmailId,
        [property: JsonPropertyName("email_addresses")] ClerkEmail[]? Emails)
    {
        public string? GetVerifiedPrimaryEmail()
        {
            if (string.IsNullOrWhiteSpace(PrimaryEmailId))
                return null;

            var email = Emails?.FirstOrDefault(address => address.Id == PrimaryEmailId);
            return email?.Verification?.Status == "verified" && !string.IsNullOrWhiteSpace(email.Address)
                ? email.Address.Trim()
                : null;
        }
    }

    internal sealed record ClerkEmail(
        string Id,
        [property: JsonPropertyName("email_address")] string? Address,
        ClerkVerification? Verification);

    internal sealed record ClerkVerification(string Status);
}
