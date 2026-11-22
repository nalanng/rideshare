using Azure.Core;
using Azure.Identity;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Identity.Web;
using RideShare.Api;
using RideShare.Api.Data;
using RideShare.Api.Endpoints;
using RideShare.Api.GoogleCloud;

var builder = WebApplication.CreateBuilder(args);

// One Azure credential for the whole app. In Azure it is the user-assigned
// managed identity (AZURE_CLIENT_ID); locally it falls back to `az login`.
TokenCredential azureCredential = new DefaultAzureCredential(new DefaultAzureCredentialOptions
{
    ManagedIdentityClientId = builder.Configuration["AZURE_CLIENT_ID"],
});
builder.Services.AddSingleton(azureCredential);

// Secrets (the SQL connection string) come from Key Vault, never from app settings.
// Secret name "ConnectionStrings--Default" maps to ConnectionStrings:Default.
var keyVaultUri = builder.Configuration["KeyVault:Uri"];
if (!string.IsNullOrWhiteSpace(keyVaultUri))
{
    builder.Configuration.AddAzureKeyVault(new Uri(keyVaultUri), azureCredential);
}

builder.Services.AddOptions<GcpOptions>()
    .Bind(builder.Configuration.GetSection(GcpOptions.Section))
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddOptions<CallbackOptions>()
    .Bind(builder.Configuration.GetSection(CallbackOptions.Section))
    .ValidateDataAnnotations()
    .ValidateOnStart();

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString("Default"),
        sql => sql.EnableRetryOnFailure(maxRetryCount: 6))); // serverless SQL may be resuming from auto-pause

// --- Authentication -------------------------------------------------------
// 1) Users: Microsoft Entra ID access tokens issued for this API.
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

// 2) The ticket function on Google Cloud: Google-signed OIDC ID tokens.
var callback = builder.Configuration.GetSection(CallbackOptions.Section).Get<CallbackOptions>() ?? new CallbackOptions();
builder.Services
    .AddAuthentication()
    .AddJwtBearer(AuthSchemes.Google, options =>
    {
        options.Authority = "https://accounts.google.com";
        options.MapInboundClaims = false;
        options.TokenValidationParameters.ValidIssuers = ["https://accounts.google.com", "accounts.google.com"];
        options.TokenValidationParameters.ValidAudience = callback.Audience;
    });

builder.Services.AddAuthorizationBuilder()
    .AddPolicy(AuthPolicies.User, policy => policy
        .AddAuthenticationSchemes(JwtBearerDefaults.AuthenticationScheme)
        .RequireAuthenticatedUser()
        .RequireAssertion(ctx => ScopeCheck.HasScope(ctx.User, AuthPolicies.RequiredScope)))
    .AddPolicy(AuthPolicies.TicketCallback, policy => policy
        .AddAuthenticationSchemes(AuthSchemes.Google)
        .RequireAuthenticatedUser()
        .RequireClaim("email_verified", "true")
        .RequireClaim("email", callback.FunctionServiceAccountEmail));

// --- Google Cloud access (keyless, via Workload Identity Federation) -------
builder.Services.AddHttpClient();
builder.Services.AddSingleton<GoogleAccessTokenProvider>();
builder.Services.AddSingleton<IamBlobSigner>();
builder.Services.AddSingleton<ITicketStorage, GcsTicketStorage>();
builder.Services.AddSingleton<IBookingPublisher, PubSubBookingPublisher>();

builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [])
    .AllowAnyHeader()
    .AllowAnyMethod()));

builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseExceptionHandler();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/healthz", () => Results.Ok(new { status = "ok" })).AllowAnonymous();
app.MapTripEndpoints();
app.MapBookingEndpoints();
app.MapInternalEndpoints();

// Small project: create the schema on start-up instead of running migrations in CI.
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.EnsureCreatedAsync();
}

app.Run();
