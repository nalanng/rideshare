using Microsoft.EntityFrameworkCore;

namespace RideShare.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Trip> Trips => Set<Trip>();
    public DbSet<Booking> Bookings => Set<Booking>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Trip>(e =>
        {
            e.Property(t => t.DriverId).HasMaxLength(64);
            e.Property(t => t.DriverName).HasMaxLength(100);
            e.Property(t => t.Origin).HasMaxLength(100);
            e.Property(t => t.Destination).HasMaxLength(100);
            e.Property(t => t.CarDescription).HasMaxLength(100);
            e.Property(t => t.Notes).HasMaxLength(500);
            e.Property(t => t.PricePerSeat).HasPrecision(8, 2);
            e.Property(t => t.Status).HasConversion<string>().HasMaxLength(16);
            e.HasIndex(t => new { t.Status, t.DepartureTime });
            e.HasIndex(t => t.DriverId);
            e.HasMany(t => t.Bookings).WithOne(b => b.Trip).HasForeignKey(b => b.TripId).OnDelete(DeleteBehavior.Cascade);
            e.ToTable(t => t.HasCheckConstraint("CK_Trips_Seats", "[SeatsAvailable] >= 0 AND [SeatsAvailable] <= [SeatsTotal]"));
        });

        model.Entity<Booking>(e =>
        {
            e.Property(b => b.PassengerId).HasMaxLength(64);
            e.Property(b => b.PassengerName).HasMaxLength(100);
            e.Property(b => b.Status).HasConversion<string>().HasMaxLength(16);
            e.Property(b => b.TicketStatus).HasConversion<string>().HasMaxLength(16);
            e.Property(b => b.TicketObjectName).HasMaxLength(200);
            e.HasIndex(b => b.PassengerId);
            // At most one active booking per passenger per trip, enforced by the database.
            e.HasIndex(b => new { b.TripId, b.PassengerId })
                .IsUnique()
                .HasFilter("[Status] = 'Confirmed'");
        });
    }
}

public enum TripStatus { Open, Cancelled }

public sealed class Trip
{
    public Guid Id { get; set; }
    public required string DriverId { get; set; }
    public required string DriverName { get; set; }
    public required string Origin { get; set; }
    public required string Destination { get; set; }
    public DateTimeOffset DepartureTime { get; set; }
    public int SeatsTotal { get; set; }
    public int SeatsAvailable { get; set; }
    public decimal? PricePerSeat { get; set; }
    public string? CarDescription { get; set; }
    public string? Notes { get; set; }
    public TripStatus Status { get; set; } = TripStatus.Open;
    public DateTimeOffset CreatedAt { get; set; }
    public List<Booking> Bookings { get; set; } = [];
}

public enum BookingStatus { Confirmed, Cancelled }

public enum TicketStatus { Pending, Ready, Failed }

public sealed class Booking
{
    public Guid Id { get; set; }
    public Guid TripId { get; set; }
    public Trip? Trip { get; set; }
    public required string PassengerId { get; set; }
    public required string PassengerName { get; set; }
    public int Seats { get; set; }
    public BookingStatus Status { get; set; } = BookingStatus.Confirmed;
    public TicketStatus TicketStatus { get; set; } = TicketStatus.Pending;
    public string? TicketObjectName { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? CancelledAt { get; set; }
}
