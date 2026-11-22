using System.Security.Claims;
using RideShare.Api;
using RideShare.Api.Data;
using Xunit;

namespace RideShare.Api.Tests;

public class TripRulesTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 1, 9, 0, 0, TimeSpan.Zero);

    private static TripRules.NewTrip Valid() =>
        new("Konyaaltı", "Akdeniz University", Now.AddHours(3), 3, 50m, "Grey Clio", null);

    [Fact]
    public void Valid_trip_has_no_errors() =>
        Assert.Empty(TripRules.Validate(Valid(), Now));

    [Fact]
    public void Departure_must_be_in_the_future() =>
        Assert.Contains("departureTime", TripRules.Validate(Valid() with { DepartureTime = Now.AddMinutes(5) }, Now).Keys);

    [Fact]
    public void Departure_must_be_within_60_days() =>
        Assert.Contains("departureTime", TripRules.Validate(Valid() with { DepartureTime = Now.AddDays(61) }, Now).Keys);

    [Theory]
    [InlineData(0)]
    [InlineData(9)]
    public void Seats_must_be_between_1_and_8(int seats) =>
        Assert.Contains("seats", TripRules.Validate(Valid() with { Seats = seats }, Now).Keys);

    [Fact]
    public void Origin_and_destination_must_differ() =>
        Assert.Contains("destination", TripRules.Validate(Valid() with { Destination = " konyaaltı " }, Now).Keys);

    [Theory]
    [InlineData(1, true)]
    [InlineData(4, true)]
    [InlineData(0, false)]
    [InlineData(5, false)]
    public void Seat_requests_are_limited(int seats, bool expected) =>
        Assert.Equal(expected, TripRules.ValidSeatRequest(seats));
}

public class TicketNamesTests
{
    [Fact]
    public void Ticket_name_uses_compact_guid()
    {
        var id = Guid.Parse("0f8fad5b-d9cb-469f-a165-70867728950e");
        Assert.Equal("tickets/0f8fad5bd9cb469fa16570867728950e.pdf", TicketNames.For(id));
        Assert.True(TicketNames.IsTicketFor(id, "tickets/0f8fad5bd9cb469fa16570867728950e.pdf"));
        Assert.False(TicketNames.IsTicketFor(id, "tickets/other.pdf"));
        Assert.False(TicketNames.IsTicketFor(id, null));
    }
}

public class ScopeCheckTests
{
    [Fact]
    public void Reads_space_separated_scp_claim()
    {
        var user = new ClaimsPrincipal(new ClaimsIdentity([new Claim("scp", "Other Rides.ReadWrite")], "test"));
        Assert.True(ScopeCheck.HasScope(user, AuthPolicies.RequiredScope));
        Assert.False(ScopeCheck.HasScope(user, "Rides.Admin"));
    }
}
