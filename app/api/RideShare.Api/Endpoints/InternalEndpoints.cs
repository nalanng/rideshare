using RideShare.Api.Data;

namespace RideShare.Api.Endpoints;

/// <summary>
/// Called by the ticket function on Google Cloud (not by users).
/// Authenticated with a Google-signed ID token; only the function's service account is allowed.
/// </summary>
public static class InternalEndpoints
{
    public sealed record TicketResultRequest(bool Success, string? TicketObjectName, string? Error);

    public static void MapInternalEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/internal/bookings/{bookingId:guid}/ticket", async (
                Guid bookingId, TicketResultRequest request, AppDbContext db, ILoggerFactory loggers, CancellationToken ct) =>
            {
                var booking = await db.Bookings.FindAsync([bookingId], ct);
                if (booking is null) return Results.NotFound();

                if (request.Success)
                {
                    if (!TicketNames.IsTicketFor(bookingId, request.TicketObjectName))
                        return Results.BadRequest(new { error = "Unexpected ticket object name." });
                    booking.TicketStatus = TicketStatus.Ready;
                    booking.TicketObjectName = request.TicketObjectName;
                }
                else
                {
                    booking.TicketStatus = TicketStatus.Failed;
                    loggers.CreateLogger("TicketCallback").LogWarning("Ticket failed for {BookingId}: {Error}", bookingId, request.Error);
                }

                await db.SaveChangesAsync(ct);
                return Results.NoContent();
            })
            .RequireAuthorization(AuthPolicies.TicketCallback);
    }
}
