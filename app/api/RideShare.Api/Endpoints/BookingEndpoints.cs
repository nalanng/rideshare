using System.Security.Claims;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using RideShare.Api.Data;
using RideShare.Api.GoogleCloud;

namespace RideShare.Api.Endpoints;

public static class BookingEndpoints
{
    public sealed record CreateBookingRequest(int Seats);

    public sealed record BookingDto(
        Guid Id, Guid TripId, string Origin, string Destination, DateTimeOffset DepartureTime,
        string DriverName, string? CarDescription, decimal? PricePerSeat,
        int Seats, string Status, string TicketStatus, DateTimeOffset CreatedAt);

    public static void MapBookingEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireAuthorization(AuthPolicies.User);

        // Book seats. Confirmation is automatic when seats are free; the seat count is
        // decremented with one conditional UPDATE, so two passengers can never get the last seat.
        api.MapPost("/trips/{tripId:guid}/bookings", async (Guid tripId, CreateBookingRequest request,
            ClaimsPrincipal user, AppDbContext db, IBookingPublisher publisher, ILoggerFactory loggers, CancellationToken ct) =>
        {
            if (!TripRules.ValidSeatRequest(request.Seats))
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["seats"] = [$"You can book 1-{TripRules.MaxSeatsPerBooking} seats."],
                });

            var userId = user.RequireUserId();
            var trip = await db.Trips.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tripId, ct);
            if (trip is null) return Results.NotFound();
            if (trip.DriverId == userId) return Problem(StatusCodes.Status400BadRequest, "You cannot book your own trip.");
            if (trip.Status != TripStatus.Open || trip.DepartureTime <= DateTimeOffset.UtcNow)
                return Problem(StatusCodes.Status409Conflict, "This trip is no longer available.");
            if (await db.Bookings.AnyAsync(b => b.TripId == tripId && b.PassengerId == userId && b.Status == BookingStatus.Confirmed, ct))
                return Problem(StatusCodes.Status409Conflict, "You already have a booking on this trip.");

            var booking = new Booking
            {
                Id = Guid.NewGuid(),
                TripId = tripId,
                PassengerId = userId,
                PassengerName = user.DisplayName(),
                Seats = request.Seats,
                CreatedAt = DateTimeOffset.UtcNow,
            };

            // With EnableRetryOnFailure, user transactions must run inside the execution strategy.
            var strategy = db.Database.CreateExecutionStrategy();
            var outcome = await strategy.ExecuteAsync(async () =>
            {
                db.ChangeTracker.Clear();
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                var now = DateTimeOffset.UtcNow;
                var reserved = await db.Trips
                    .Where(t => t.Id == tripId && t.Status == TripStatus.Open && t.DepartureTime > now && t.SeatsAvailable >= request.Seats)
                    .ExecuteUpdateAsync(s => s.SetProperty(t => t.SeatsAvailable, t => t.SeatsAvailable - request.Seats), ct);
                if (reserved == 0) return BookOutcome.NoSeats;

                db.Bookings.Add(booking);
                try
                {
                    await db.SaveChangesAsync(ct);
                }
                catch (DbUpdateException e) when (e.InnerException is SqlException { Number: 2601 or 2627 })
                {
                    return BookOutcome.Duplicate; // unique index: one active booking per passenger and trip
                }
                await tx.CommitAsync(ct);
                return BookOutcome.Booked;
            });

            if (outcome == BookOutcome.NoSeats) return Problem(StatusCodes.Status409Conflict, "Not enough free seats left.");
            if (outcome == BookOutcome.Duplicate) return Problem(StatusCodes.Status409Conflict, "You already have a booking on this trip.");

            // Ticket generation runs on Google Cloud. If publishing fails the booking still
            // stands; the ticket stays "Pending" and the passenger can retry.
            await TryPublishAsync(publisher, ToMessage(booking, trip), loggers, ct);

            return Results.Created($"/api/bookings/{booking.Id}", ToDto(booking, trip));
        });

        api.MapGet("/me/bookings", async (ClaimsPrincipal user, AppDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequireUserId();
            var bookings = await db.Bookings.AsNoTracking()
                .Where(b => b.PassengerId == userId)
                .Include(b => b.Trip)
                .OrderByDescending(b => b.Trip!.DepartureTime)
                .Take(50)
                .ToListAsync(ct);
            return Results.Ok(bookings.Select(b => ToDto(b, b.Trip!)));
        });

        // Passenger cancels; the seats go back to the trip.
        api.MapPost("/bookings/{bookingId:guid}/cancel", async (Guid bookingId, ClaimsPrincipal user, AppDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequireUserId();
            var booking = await db.Bookings.Include(b => b.Trip)
                .FirstOrDefaultAsync(b => b.Id == bookingId && b.PassengerId == userId, ct);
            if (booking is null) return Results.NotFound();
            if (booking.Status == BookingStatus.Cancelled) return Results.NoContent();
            if (booking.Trip!.DepartureTime <= DateTimeOffset.UtcNow)
                return Problem(StatusCodes.Status409Conflict, "The trip has already departed.");

            var strategy = db.Database.CreateExecutionStrategy();
            await strategy.ExecuteAsync(async () =>
            {
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                await db.Trips
                    .Where(t => t.Id == booking.TripId && t.Status == TripStatus.Open)
                    .ExecuteUpdateAsync(s => s.SetProperty(t => t.SeatsAvailable, t => t.SeatsAvailable + booking.Seats), ct);
                booking.Status = BookingStatus.Cancelled;
                booking.CancelledAt = DateTimeOffset.UtcNow;
                await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
            });
            return Results.NoContent();
        });

        // Short-lived signed download link for the PDF ticket.
        api.MapGet("/bookings/{bookingId:guid}/ticket", async (Guid bookingId, ClaimsPrincipal user,
            AppDbContext db, ITicketStorage storage, CancellationToken ct) =>
        {
            var userId = user.RequireUserId();
            var booking = await db.Bookings.AsNoTracking()
                .FirstOrDefaultAsync(b => b.Id == bookingId && b.PassengerId == userId, ct);
            if (booking is null) return Results.NotFound();
            if (booking.Status != BookingStatus.Confirmed || booking.TicketStatus != TicketStatus.Ready || booking.TicketObjectName is null)
                return Problem(StatusCodes.Status409Conflict, "The ticket is not available.");

            var url = await storage.CreateDownloadUrlAsync(booking.TicketObjectName, $"rideshare-ticket-{booking.Id:N}.pdf", ct);
            return Results.Ok(new { url });
        });

        // Re-queue ticket generation if it failed or the message was never sent.
        api.MapPost("/bookings/{bookingId:guid}/ticket/retry", async (Guid bookingId, ClaimsPrincipal user,
            AppDbContext db, IBookingPublisher publisher, ILoggerFactory loggers, CancellationToken ct) =>
        {
            var userId = user.RequireUserId();
            var booking = await db.Bookings.Include(b => b.Trip)
                .FirstOrDefaultAsync(b => b.Id == bookingId && b.PassengerId == userId, ct);
            if (booking is null) return Results.NotFound();
            if (booking.Status != BookingStatus.Confirmed || booking.TicketStatus == TicketStatus.Ready)
                return Problem(StatusCodes.Status409Conflict, "Nothing to retry.");

            booking.TicketStatus = TicketStatus.Pending;
            await db.SaveChangesAsync(ct);
            var sent = await TryPublishAsync(publisher, ToMessage(booking, booking.Trip!), loggers, ct);
            return sent ? Results.Accepted() : Problem(StatusCodes.Status503ServiceUnavailable, "Could not queue the ticket. Try again later.");
        });
    }

    private enum BookOutcome { Booked, NoSeats, Duplicate }

    private static async Task<bool> TryPublishAsync(IBookingPublisher publisher, BookingConfirmedMessage message,
        ILoggerFactory loggers, CancellationToken ct)
    {
        try
        {
            await publisher.PublishBookingConfirmedAsync(message, ct);
            return true;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or InvalidOperationException)
        {
            loggers.CreateLogger("Bookings").LogError(e, "Publishing booking {BookingId} to Pub/Sub failed", message.BookingId);
            return false;
        }
    }

    private static BookingConfirmedMessage ToMessage(Booking b, Trip t) => new(
        b.Id, t.Id, b.PassengerName, t.DriverName, t.Origin, t.Destination,
        t.DepartureTime, b.Seats, t.PricePerSeat, t.CarDescription);

    private static BookingDto ToDto(Booking b, Trip t) => new(
        b.Id, t.Id, t.Origin, t.Destination, t.DepartureTime, t.DriverName, t.CarDescription, t.PricePerSeat,
        b.Seats, b.Status.ToString(), b.TicketStatus.ToString(), b.CreatedAt);

    private static IResult Problem(int status, string detail) => Results.Problem(detail: detail, statusCode: status);
}
