using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.Identity.Web;

namespace RideShare.Api;

public sealed class GcpOptions
{
    public const string Section = "Gcp";

    /// <summary>"AzureFederation" (in Azure) or "ApplicationDefault" (local development).</summary>
    public string Mode { get; set; } = "AzureFederation";

    [Required] public string ProjectId { get; set; } = "";
    [Required] public string TicketsBucket { get; set; } = "";
    [Required] public string BookingTopic { get; set; } = "";

    /// <summary>Google service account that represents the API (signs ticket download URLs).</summary>
    [Required] public string ApiServiceAccountEmail { get; set; } = "";

    // Workload Identity Federation (only used when Mode = AzureFederation)
    public string ProjectNumber { get; set; } = "";
    public string WorkloadIdentityPoolId { get; set; } = "";
    public string WorkloadIdentityProviderId { get; set; } = "";

    /// <summary>Application ID URI the managed identity requests a token for, e.g. api://&lt;client-id&gt;.</summary>
    public string AzureTokenAudience { get; set; } = "";

    public bool UseApplicationDefault => Mode.Equals("ApplicationDefault", StringComparison.OrdinalIgnoreCase);

    public string StsAudience =>
        $"//iam.googleapis.com/projects/{ProjectNumber}/locations/global/workloadIdentityPools/{WorkloadIdentityPoolId}/providers/{WorkloadIdentityProviderId}";
}

public sealed class CallbackOptions
{
    public const string Section = "Callback";

    /// <summary>Audience the function puts in its Google ID token (the API base URL).</summary>
    [Required] public string Audience { get; set; } = "";

    /// <summary>Only this service account may call the internal callback endpoint.</summary>
    [Required] public string FunctionServiceAccountEmail { get; set; } = "";
}

public static class AuthSchemes
{
    public const string Google = "Google";
}

public static class AuthPolicies
{
    public const string User = "User";
    public const string TicketCallback = "TicketCallback";
    public const string RequiredScope = "Rides.ReadWrite";
}

public static class ScopeCheck
{
    private static readonly string[] ScopeClaimTypes =
        ["scp", "http://schemas.microsoft.com/identity/claims/scope"];

    public static bool HasScope(ClaimsPrincipal user, string scope) =>
        user.Claims
            .Where(c => ScopeClaimTypes.Contains(c.Type))
            .SelectMany(c => c.Value.Split(' ', StringSplitOptions.RemoveEmptyEntries))
            .Contains(scope, StringComparer.Ordinal);
}

public static class UserExtensions
{
    public static string RequireUserId(this ClaimsPrincipal user) =>
        user.GetObjectId() ?? throw new InvalidOperationException("Token has no oid claim.");

    public static string DisplayName(this ClaimsPrincipal user)
    {
        var name = user.GetDisplayName() ?? user.FindFirst("preferred_username")?.Value ?? "RideShare user";
        return name.Length > 100 ? name[..100] : name;
    }
}
