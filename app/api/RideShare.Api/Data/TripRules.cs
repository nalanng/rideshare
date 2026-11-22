namespace RideShare.Api.Data;

/// <summary>Validation rules, kept free of ASP.NET and EF so they are easy to unit test.</summary>
public static class TripRules
{
    public const int MaxSeats = 8;
    public const int MaxSeatsPerBooking = 4;
    public static readonly TimeSpan MaxDaysAhead = TimeSpan.FromDays(60);

    public sealed record NewTrip(
        string Origin, string Destination, DateTimeOffset DepartureTime, int Seats,
        decimal? PricePerSeat, string? CarDescription, string? Notes);

    public static Dictionary<string, string[]> Validate(NewTrip trip, DateTimeOffset now)
    {
        var errors = new Dictionary<string, string[]>();
        if (!ValidText(trip.Origin, 2, 100)) errors["origin"] = ["Origin must be 2-100 characters."];
        if (!ValidText(trip.Destination, 2, 100)) errors["destination"] = ["Destination must be 2-100 characters."];
        if (ValidText(trip.Origin, 2, 100) && ValidText(trip.Destination, 2, 100) &&
            string.Equals(trip.Origin.Trim(), trip.Destination.Trim(), StringComparison.OrdinalIgnoreCase))
            errors["destination"] = ["Destination must differ from origin."];
        if (trip.DepartureTime <= now.AddMinutes(15)) errors["departureTime"] = ["Departure must be at least 15 minutes from now."];
        if (trip.DepartureTime > now + MaxDaysAhead) errors["departureTime"] = ["Departure must be within 60 days."];
        if (trip.Seats is < 1 or > MaxSeats) errors["seats"] = [$"Seats must be between 1 and {MaxSeats}."];
        if (trip.PricePerSeat is < 0 or > 10_000) errors["pricePerSeat"] = ["Price must be between 0 and 10,000."];
        if (trip.CarDescription?.Length > 100) errors["carDescription"] = ["Car description is too long."];
        if (trip.Notes?.Length > 500) errors["notes"] = ["Notes are too long."];
        return errors;
    }

    public static bool ValidSeatRequest(int seats) => seats is >= 1 and <= MaxSeatsPerBooking;

    private static bool ValidText(string? value, int min, int max) =>
        value is not null && value.Trim().Length >= min && value.Trim().Length <= max;
}

/// <summary>Ticket object layout in the bucket. The ticket function uses the same convention.</summary>
public static class TicketNames
{
    public static string For(Guid bookingId) => $"tickets/{bookingId:N}.pdf";

    public static bool IsTicketFor(Guid bookingId, string? objectName) =>
        string.Equals(objectName, For(bookingId), StringComparison.Ordinal);
}
