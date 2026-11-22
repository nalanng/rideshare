using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Google.Cloud.Storage.V1;
using Microsoft.Extensions.Options;

namespace RideShare.Api.GoogleCloud;

/// <summary>
/// Signs V4 signed-URL payloads with the IAM Credentials signBlob API, acting as the
/// API's Google service account. The federated Azure identity holds
/// roles/iam.serviceAccountTokenCreator on that account (see infra/gcp). No key exists.
/// </summary>
public sealed class IamBlobSigner(
    IHttpClientFactory httpClients,
    GoogleAccessTokenProvider tokens,
    IOptions<GcpOptions> options) : UrlSigner.IBlobSigner
{
    public string Id => options.Value.ApiServiceAccountEmail;

    public string Algorithm => "GOOG4-RSA-SHA256";

    public string CreateSignature(byte[] data, UrlSigner.BlobSignerParameters parameters) =>
        CreateSignatureAsync(data, parameters, CancellationToken.None).GetAwaiter().GetResult();

    public async Task<string> CreateSignatureAsync(
        byte[] data, UrlSigner.BlobSignerParameters parameters, CancellationToken cancellationToken)
    {
        var accessToken = await tokens.GetAccessTokenAsync(cancellationToken);
        var url = $"https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/{Uri.EscapeDataString(Id)}:signBlob";

        using var request = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = JsonContent.Create(new { payload = Convert.ToBase64String(data) }),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);

        using var http = httpClients.CreateClient();
        using var response = await http.SendAsync(request, cancellationToken);
        response.EnsureSuccessStatusCode();

        var result = await response.Content.ReadFromJsonAsync<SignBlobResponse>(cancellationToken)
                     ?? throw new InvalidOperationException("Empty signBlob response.");
        return result.SignedBlob; // base64, as UrlSigner expects
    }

    private sealed record SignBlobResponse([property: JsonPropertyName("signedBlob")] string SignedBlob);
}
