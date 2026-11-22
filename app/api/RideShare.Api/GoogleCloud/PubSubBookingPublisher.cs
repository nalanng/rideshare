using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace RideShare.Api.GoogleCloud;

/// <summary>Message the ticket function receives. Keep in sync with functions/ticket/lib.js.</summary>
public sealed record BookingConfirmedMessage(
    Guid BookingId,
    Guid TripId,
    string PassengerName,
    string DriverName,
    string Origin,
    string Destination,
    DateTimeOffset DepartureTime,
    int Seats,
    decimal? PricePerSeat,
    string? CarDescription);

public interface IBookingPublisher
{
    Task PublishBookingConfirmedAsync(BookingConfirmedMessage message, CancellationToken ct);
}

/// <summary>
/// Publishes to Google Cloud Pub/Sub over REST with a federated token: the API on Azure
/// puts a message on a queue in Google Cloud, which triggers the ticket function.
/// </summary>
public sealed class PubSubBookingPublisher(
    IHttpClientFactory httpClients,
    GoogleAccessTokenProvider tokens,
    IOptions<GcpOptions> options) : IBookingPublisher
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public async Task PublishBookingConfirmedAsync(BookingConfirmedMessage message, CancellationToken ct)
    {
        var o = options.Value;
        var data = Convert.ToBase64String(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(message, Json)));
        var url = $"https://pubsub.googleapis.com/v1/projects/{o.ProjectId}/topics/{o.BookingTopic}:publish";

        using var request = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = JsonContent.Create(new
            {
                messages = new[]
                {
                    new { data, attributes = new Dictionary<string, string> { ["type"] = "booking.confirmed" } },
                },
            }),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await tokens.GetAccessTokenAsync(ct));

        using var http = httpClients.CreateClient();
        using var response = await http.SendAsync(request, ct);
        response.EnsureSuccessStatusCode();
    }
}
