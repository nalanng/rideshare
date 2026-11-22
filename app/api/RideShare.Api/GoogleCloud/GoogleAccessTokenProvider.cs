using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Azure.Core;
using Google.Apis.Auth.OAuth2;
using Microsoft.Extensions.Options;

namespace RideShare.Api.GoogleCloud;

/// <summary>
/// Gives the API a short-lived Google Cloud access token without any service-account key.
///
/// In Azure: the Container App's managed-identity token (issued by Microsoft Entra ID) is
/// exchanged at Google STS through Workload Identity Federation:
///   Entra token (aud = api://&lt;federation-app&gt;)  --token exchange-->  Google federated access token
///
/// Locally: Application Default Credentials (gcloud auth application-default login
/// --impersonate-service-account ...).
/// </summary>
public sealed class GoogleAccessTokenProvider(
    IHttpClientFactory httpClients,
    TokenCredential azureCredential,
    IOptions<GcpOptions> options,
    ILogger<GoogleAccessTokenProvider> logger)
{
    private const string CloudPlatformScope = "https://www.googleapis.com/auth/cloud-platform";

    private readonly SemaphoreSlim _lock = new(1, 1);
    private string? _token;
    private DateTimeOffset _expiresAt;
    private GoogleCredential? _adc;

    public async Task<string> GetAccessTokenAsync(CancellationToken ct)
    {
        var o = options.Value;
        if (o.UseApplicationDefault)
        {
            _adc ??= (await GoogleCredential.GetApplicationDefaultAsync(ct)).CreateScoped(CloudPlatformScope);
            return await ((ITokenAccess)_adc).GetAccessTokenForRequestAsync(cancellationToken: ct);
        }

        if (_token is not null && DateTimeOffset.UtcNow < _expiresAt) return _token;

        await _lock.WaitAsync(ct);
        try
        {
            if (_token is not null && DateTimeOffset.UtcNow < _expiresAt) return _token;

            var azureToken = await azureCredential.GetTokenAsync(
                new TokenRequestContext([$"{o.AzureTokenAudience}/.default"]), ct);

            using var http = httpClients.CreateClient();
            using var response = await http.PostAsync("https://sts.googleapis.com/v1/token",
                new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["grant_type"] = "urn:ietf:params:oauth:grant-type:token-exchange",
                    ["audience"] = o.StsAudience,
                    ["scope"] = CloudPlatformScope,
                    ["requested_token_type"] = "urn:ietf:params:oauth:token-type:access_token",
                    ["subject_token_type"] = "urn:ietf:params:oauth:token-type:jwt",
                    ["subject_token"] = azureToken.Token,
                }), ct);

            if (!response.IsSuccessStatusCode)
            {
                var body = await response.Content.ReadAsStringAsync(ct);
                logger.LogError("Google STS token exchange failed: {Status} {Body}", response.StatusCode, body);
                response.EnsureSuccessStatusCode();
            }

            var sts = await response.Content.ReadFromJsonAsync<StsResponse>(ct)
                      ?? throw new InvalidOperationException("Empty STS response.");

            _token = sts.AccessToken;
            _expiresAt = DateTimeOffset.UtcNow.AddSeconds(Math.Max(60, sts.ExpiresIn - 300));
            return _token;
        }
        finally
        {
            _lock.Release();
        }
    }

    private sealed record StsResponse(
        [property: JsonPropertyName("access_token")] string AccessToken,
        [property: JsonPropertyName("expires_in")] int ExpiresIn);
}
