using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using RideShare.Api.Data;

namespace RideShare.Api.Endpoints;

public static class TripEndpoints
{
    public sealed record CreateTripRequest(
        string Origin, string Destination, DateTimeOffset DepartureTime, int Seats,
        decimal? PricePerSeat, string? CarDescription, string? Notes);

    public sealed record TripDto(
        Guid Id, string Origin, string Destination, DateTimeOffset DepartureTime,
        int SeatsTotal, int SeatsAvailable, decimal? PricePerSeat, string? CarDescription, string? Notes,
        string DriverName, string Status, bool IsMine, bool BookedByMe);

    public sealed record PassengerDto(string Name, int Seats, DateTimeOffset BookedAt);

    public sealed record MyTripDto(TripDto Trip, IReadOnlyList<PassengerDto> Passengers);

    public static void MapTripEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireAuthorization(AuthPolicies.User);

        // Search open, upcoming trips. "after"/"before" come from the browser in its own time zone.
        api.MapGet("/trips", async (string? origin, string? destination, DateTimeOffset? after, DateTimeOffset? before,
            ClaimsPrincipal user, AppDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequireUserId();
            var now = DateTimeOffset.UtcNow;
            var query = db.Trips.AsNoTracking().Where(t => t.Status == TripStatus.Open && t.DepartureTime > now);

            if (!string.IsNullOrWhiteSpace(origin)) query = query.Where(t => t.Origin.Contains(origin.Trim()));
            if (!string.IsNullOrWhiteSpace(destination)) query = query.Where(t => t.Destination.Contains(destination.Trim()));
            if (after is not null) query = query.Where(t => t.DepartureTime >= after);
            if (before is not null) query = query.Where(t => t.DepartureTime < before);

            var trips = await query
                .OrderBy(t => t.DepartureTime)
                .Take(50)
                .Select(t => new TripDto(
                    t.Id, t.Origin, t.Destination, t.DepartureTime, t.SeatsTotal, t.SeatsAvailable,
                    t.PricePerSeat, t.CarDescription, t.Notes, t.DriverName, t.Status.ToString(),
                    t.DriverId == userId,
                    t.Bookings.Any(b => b.PassengerId == userId && b.Status == BookingStatus.Confirmed)))
                .ToListAsync(ct);
            return Results.Ok(trips);
        });

        api.MapPost("/trips", async (CreateTripRequest request, ClaimsPrincipal user, AppDbContext db, CancellationToken ct) =>
        {
            var now = DateTimeOffset.UtcNow;
            var errors = TripRules.Validate(new TripRules.NewTrip(
                request.Origin, request.Destination, request.DepartureTime, request.Seats,
                request.PricePerSeat, request.CarDescription, request.Notes), now);
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var trip = new Trip
            {
                Id = Guid.NewGuid(),
                DriverId = user.RequireUserId(),
                DriverName = user.DisplayName(),
                Origin = request.Origin.Trim(),
                Destination = request.Destination.Trim(),
                DepartureTime = request.DepartureTime.ToUniversalTime(),
                SeatsTotal = request.Seats,
                SeatsAvailable = request.Seats,
                PricePerSeat = request.PricePerSeat,
                CarDescription = string.IsNullOrWhiteSpace(request.CarDescription) ? null : request.CarDescription.Trim(),
                Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
                CreatedAt = now,
            };
            db.Trips.Add(trip);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/trips/{trip.Id}", ToDto(trip, trip.DriverId));
        });

        // Driver cancels the whole trip; all its bookings are cancelled too.
        api.MapPost("/trips/{tripId:guid}/cancel", async (Guid tripId, ClaimsPrincipal user, AppDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequireUserId();
            var trip = await db.Trips.Include(t => t.Bookings).FirstOrDefaultAsync(t => t.Id == tripId && t.DriverId == userId, ct);
            if (trip is null) return Results.NotFound();
            if (trip.Status == TripStatus.Cancelled) return Results.NoContent();

            var now = DateTimeOffset.UtcNow;
            trip.Status = TripStatus.Cancelled;
            foreach (var booking in trip.Bookings.Where(b => b.Status == BookingStatus.Confirmed))
            {
                booking.Status = BookingStatus.Cancelled;
                booking.CancelledAt = now;
            }
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        // Trips I drive, with the passenger list.
        api.MapGet("/me/trips", async (ClaimsPrincipal user, AppDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequireUserId();
            var trips = await db.Trips.AsNoTracking()
                .Where(t => t.DriverId == userId)
                .OrderByDescending(t => t.DepartureTime)
                .Take(50)
                .Include(t => t.Bookings.Where(b => b.Status == BookingStatus.Confirmed))
                .ToListAsync(ct);

            return Results.Ok(trips.Select(t => new MyTripDto(
                ToDto(t, userId),
                t.Bookings.OrderBy(b => b.CreatedAt).Select(b => new PassengerDto(b.PassengerName, b.Seats, b.CreatedAt)).ToList())));
        });
    }

    internal static TripDto ToDto(Trip t, string userId) => new(
        t.Id, t.Origin, t.Destination, t.DepartureTime, t.SeatsTotal, t.SeatsAvailable,
        t.PricePerSeat, t.CarDescription, t.Notes, t.DriverName, t.Status.ToString(),
        t.DriverId == userId, false);
}
