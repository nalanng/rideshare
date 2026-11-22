using Google.Apis.Auth.OAuth2;
using Google.Cloud.Storage.V1;
using Microsoft.Extensions.Options;

namespace RideShare.Api.GoogleCloud;

public interface ITicketStorage
{
    /// <summary>Short-lived download link for a ticket in the private bucket.</summary>
    Task<string> CreateDownloadUrlAsync(string objectName, string downloadFileName, CancellationToken ct);
}

public sealed class GcsTicketStorage : ITicketStorage
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(5);

    private readonly GcpOptions _options;
    private readonly Lazy<Task<UrlSigner>> _signer;

    public GcsTicketStorage(IOptions<GcpOptions> options, IamBlobSigner iamSigner)
    {
        _options = options.Value;
        _signer = new Lazy<Task<UrlSigner>>(async () =>
            _options.UseApplicationDefault
                // Local dev: ADC impersonating the API service account can sign without IAM calls
                ? UrlSigner.FromCredential(await GoogleCredential.GetApplicationDefaultAsync())
                : UrlSigner.FromBlobSigner(iamSigner));
    }

    public async Task<string> CreateDownloadUrlAsync(string objectName, string downloadFileName, CancellationToken ct)
    {
        var template = UrlSigner.RequestTemplate
            .FromBucket(_options.TicketsBucket)
            .WithObjectName(objectName)
            .WithQueryParameters(new Dictionary<string, IEnumerable<string>>
            {
                // Makes the browser save the file with a friendly name.
                ["response-content-disposition"] = [$"attachment; filename=\"{downloadFileName}\""],
            });

        var signer = await _signer.Value;
        return await signer.SignAsync(
            template,
            UrlSigner.Options.FromDuration(Lifetime).WithSigningVersion(SigningVersion.V4),
            ct);
    }
}
