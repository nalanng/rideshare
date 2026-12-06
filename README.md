# RideShare

A campus ride-sharing web app deployed across **Microsoft Azure** and **Google Cloud**.
Drivers offer the empty seats in their car; passengers search for a ride, book seats and
download a **PDF ticket with a QR code**. Tickets are produced by a queue-triggered
serverless function on Google Cloud.

> **Demo video:** [Watch on Google Drive](https://drive.google.com/file/d/1A5EzBaAoA92Tm5g_gtg217PY5WhssFyi/view) (about 8 minutes)

The app is deliberately small. The interesting part is the cloud architecture: two
providers that trust each other **without any shared secret or service-account key**.

---

## Architecture

```mermaid
flowchart LR
    user([Browser])

    subgraph Azure
        swa[Static Web Apps<br/>React + MSAL + GA4]
        entra[Microsoft Entra ID]
        api[Container Apps<br/>ASP.NET Core API]
        mi[User-assigned<br/>managed identity]
        kv[(Key Vault)]
        sql[(Azure SQL Database<br/>free offer, serverless)]
    end

    subgraph GCP[Google Cloud]
        wif[Workload Identity<br/>Federation]
        topic[[Pub/Sub topic<br/>rideshare-bookings]]
        fn[Cloud Run function<br/>ticket]
        gcs[(Cloud Storage<br/>private tickets bucket)]
    end

    ga[Google Analytics 4]

    user -- loads app --> swa
    user -- sign in --> entra
    user -- "REST + Entra access token" --> api
    user -- "GET ticket with signed URL" --> gcs
    user -. "book_seat event" .-> ga

    api --- mi
    mi -- "connection string" --> kv
    api -- "EF Core, seat check in a transaction" --> sql
    mi -- "Entra token → Google token" --> wif
    api -- "publish booking.confirmed" --> topic
    topic -- "Eventarc trigger" --> fn
    fn -- "write PDF" --> gcs
    fn -- "callback + Google ID token" --> api
```

**Booking flow**

1. The passenger presses **Book**. The React app calls `POST /api/trips/{id}/bookings`
   with an Entra access token and sends the GA4 custom event `book_seat`.
2. The API reserves the seats in Azure SQL with a single conditional `UPDATE … WHERE
   SeatsAvailable >= @seats` inside a transaction, so two passengers can never take the
   last seat. A filtered unique index allows only one active booking per passenger and trip.
   Bookings are confirmed automatically.
3. The API publishes a `booking.confirmed` message to **Pub/Sub** on Google Cloud. Its
   managed identity exchanges an Entra token for a Google token (Workload Identity
   Federation), so no Google key exists anywhere.
4. The message triggers the **Cloud Run function** (Pub/Sub event, not HTTP). It renders a
   PDF ticket with a QR code and stores it in the private bucket.
5. The function calls `POST /internal/bookings/{id}/ticket` on the Azure API with a
   **Google-signed ID token**. The API accepts only tokens issued to the function's service
   account and marks the ticket `Ready`.
6. The passenger downloads the ticket through a 5-minute **signed URL**, which the API
   signs as its Google service account using IAM `signBlob`.

If publishing or rendering fails, the booking still stands and the ticket shows
`Failed` or `Pending`; the passenger can press **retry**, which re-queues the message.

## Which component runs where, and why

| Component | Cloud | Service | Why here |
|---|---|---|---|
| Web interface | Azure | Static Web Apps (Free) | Free static hosting with global CDN and HTTPS |
| Authentication | Azure | Microsoft Entra ID | Required by the assignment; native to Azure |
| Backend API | Azure | Container Apps (consumption, min 0 replicas) | Runs the ASP.NET Core container, scales to zero, free monthly grant |
| Database | Azure | Azure SQL Database free offer (serverless, auto-pause) | Relational data and transactions for seat bookings, at zero cost |
| Secrets | Azure | Key Vault (RBAC) | Holds the SQL connection string; read by the managed identity |
| Message queue | Google Cloud | Pub/Sub | Decouples booking from ticket generation; free tier |
| Serverless function | Google Cloud | Cloud Run functions + Eventarc | Triggered by queue messages, scales to zero |
| Object storage | Google Cloud | Cloud Storage (private, public access prevention enforced) | Always-free tier in `us-central1`; signed URLs |
| Analytics | Google | Google Analytics 4 | Required; custom events listed below |
| Container registry | GitHub | GHCR (public image) | Free; avoids Azure Container Registry's monthly fee |

Azure holds identity and transactional data; Google Cloud does the asynchronous work and
stores the generated files. Traffic flows in both directions: API → Pub/Sub and signing on
Google Cloud, function → API callback on Azure.

## Mandatory components → where to find them

| Requirement | Implementation |
|---|---|
| Multi-cloud | `infra/azure`, `infra/gcp`; cross-cloud calls in `app/api/RideShare.Api/GoogleCloud/` and `functions/ticket/index.js` |
| Web interface | `app/web` (Vite + React + TypeScript) |
| Backend | `app/api/RideShare.Api` (ASP.NET Core 10 minimal API) |
| Database | Azure SQL via EF Core, `Data/AppDbContext.cs`; seat booking in `Endpoints/BookingEndpoints.cs` |
| Event-triggered function | `functions/ticket`, Pub/Sub trigger in `infra/gcp/main.tf` (`event_trigger`) |
| Private object storage | `google_storage_bucket.tickets` (`public_access_prevention = "enforced"`) |
| Secrets | Key Vault + managed identity; no secrets in code, repo or app settings (see below) |
| Entra ID sign-in + token validation | `infra/identity`, `app/web/src/auth.ts`, `Microsoft.Identity.Web` in `Program.cs` |
| GA4 + custom events | `app/web/src/analytics.ts`; `book_seat`, `create_trip`, `search_trips`, `download_ticket`, `cancel_booking` |
| Terraform with remote state | `infra/*`; Azure Blob backend and GCS backend |
| CI/CD with OIDC | `.github/workflows/pr.yml`, `deploy.yml`, `destroy.yml` |

### How secrets are handled

| Credential | Where it lives |
|---|---|
| SQL admin password | Generated by Terraform (`random_password`), stored only in Key Vault; the API reads it with its managed identity |
| Azure access for CI | None stored: GitHub OIDC → Entra federated credential |
| Google access for CI | None stored: GitHub OIDC → Workload Identity Federation |
| API → Google Cloud (Pub/Sub, URL signing) | None stored: managed identity token → Workload Identity Federation |
| Function → API | None stored: Google-signed ID token, validated by the API |
| Static Web Apps deploy token | Fetched at run time with `az`, masked in logs, never saved in GitHub |

GitHub only holds **repository variables** (IDs and names), no secrets. `gitleaks`
scans the full history on every pull request.

Whoever applies `infra/identity` gets **Key Vault Reader** on the vault. The portal then
shows which secrets exist and when they changed, but not their values.

> Terraform state contains the generated SQL password. Both state backends are
> private, encrypted, versioned and reachable only with Entra ID / Google IAM.

## API

| Method | Path | Who |
|---|---|---|
| `GET` | `/api/trips?origin=&destination=&after=&before=` | signed-in user: search upcoming trips |
| `POST` | `/api/trips` | driver: offer a ride |
| `POST` | `/api/trips/{id}/cancel` | driver: cancel a ride and its bookings |
| `GET` | `/api/me/trips` | driver: my rides with passengers |
| `POST` | `/api/trips/{id}/bookings` | passenger: book 1-4 seats (auto-confirmed) |
| `GET` | `/api/me/bookings` | passenger: my bookings and ticket status |
| `POST` | `/api/bookings/{id}/cancel` | passenger: cancel, seats are returned |
| `GET` | `/api/bookings/{id}/ticket` | passenger: 5-minute signed download URL |
| `POST` | `/api/bookings/{id}/ticket/retry` | passenger: re-queue a failed ticket |
| `POST` | `/internal/bookings/{id}/ticket` | ticket function only (Google ID token) |

## Repository layout

```
app/
  api/                ASP.NET Core API + unit tests (RideShare.slnx)
  web/                React front end
functions/
  ticket/             Cloud Run function (Node.js 22, pdfkit + qrcode)
infra/
  bootstrap/azure/    state storage, GitHub OIDC identity, budget   (run once, state then moved to remote)
  bootstrap/gcp/      state bucket, GitHub WIF, Azure WIF pool, budget (run once, state then moved to remote)
  identity/           Entra ID app registrations                     (remote state, run locally)
  azure/              Azure application stack                        (remote state, CI)
  gcp/                Google Cloud application stack                 (remote state, CI)
.github/workflows/
  pr.yml              build, test, gitleaks, terraform fmt/validate/plan → PR comment
  deploy.yml          on merge to main: image → apply Azure → apply GCP → deploy front end
  destroy.yml         manual: terraform destroy both application stacks
```

## Deployment

### Prerequisites

- Azure subscription (Azure for Students works; the "Students **Starter**" offer does not support the SQL free offer) and permission to create app registrations in its Entra tenant
- Google Cloud project linked to a billing account (free trial or education credits)
- Terraform ≥ 1.9, Azure CLI, gcloud CLI, Node.js 22, .NET 10 SDK, Docker (optional locally)

### One-time setup (in this order)

1. **Budget alerts first.** They are created in steps 2 and 4. If your offer rejects the
   Terraform budget, create a USD 5 alert in the portal and set `create_budget = false`.
2. **Azure bootstrap.** Its backend is the storage account it creates, so the first apply
   uses local state and then moves it there:
   ```bash
   az login
   cd infra/bootstrap/azure
   cp terraform.tfvars.example terraform.tfvars   # fill in
   printf 'terraform {\n  backend "local" {}\n}\n' > backend_override.tf
   terraform init && terraform apply
   terraform output github_variables
   rm backend_override.tf
   terraform init -migrate-state \
     -backend-config="resource_group_name=<TFSTATE_RESOURCE_GROUP>" \
     -backend-config="storage_account_name=<TFSTATE_STORAGE>"
   ```
   Newer GitHub repositories put immutable IDs in the OIDC subject
   (`repo:owner@<id>/name@<id>:…`). Set `github_oidc_subject_prefix` to the output of
   `gh api repos/OWNER/REPO/actions/oidc/customization/sub --jq .sub_claim_prefix`,
   otherwise Azure login fails with `AADSTS700213: No matching federated identity record`.
3. **Entra ID app registrations**, first pass:
   ```bash
   cd infra/identity
   cp terraform.tfvars.example terraform.tfvars   # values from step 2
   terraform init -backend-config="resource_group_name=<TFSTATE_RESOURCE_GROUP>" \
                  -backend-config="storage_account_name=<TFSTATE_STORAGE>"
   terraform apply
   ```
4. **Google Cloud bootstrap** (needs `tenant_id` and `gcp_federation_audience` from step 3).
   Same pattern: local state for the first apply, then into the bucket it created:
   ```bash
   gcloud auth application-default login
   cd infra/bootstrap/gcp
   cp terraform.tfvars.example terraform.tfvars   # fill in
   printf 'terraform {\n  backend "local" {}\n}\n' > backend_override.tf
   terraform init && terraform apply
   terraform output github_variables
   rm backend_override.tf
   terraform init -migrate-state -backend-config="bucket=<GCP_TFSTATE_BUCKET>"
   ```
5. **GitHub repository variables** (Settings → Secrets and variables → Actions → *Variables*):
   `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, `TFSTATE_RESOURCE_GROUP`,
   `TFSTATE_STORAGE`, `GCP_PROJECT_ID`, `GCP_PROJECT_NUMBER`, `GCP_WIF_PROVIDER`,
   `GCP_DEPLOYER_SA`, `GCP_TFSTATE_BUCKET`, `GA_MEASUREMENT_ID`.
6. **First deploy:** push to `main` (or run *Deploy* manually). After the first run, open
   GitHub → Packages → `rideshare-api` → *Package settings* and set visibility to **Public**,
   so Container Apps can pull it without registry credentials. Re-run the workflow.
7. **Identity, second pass:** run `terraform apply` in `infra/identity` again. It now reads
   the Static Web App hostname and registers the production redirect URI.

Before the first commit, run `terraform fmt -recursive infra` once so the PR format check passes.

### Day-to-day flow

- Open a pull request → `pr.yml` builds and tests everything, scans for secrets and posts
  the Terraform plan for both clouds as a PR comment.
- Merge to `main` → `deploy.yml` builds the API image, applies Azure, applies Google Cloud
  and deploys the front end.
- After recording the demo → run **Destroy environment** (type `destroy`). Bootstrap and
  identity stay, so the next deploy recreates everything.
- To remove the bootstrap stacks as well, first move their state back to local (add the
  `backend_override.tf` from step 2 and run `terraform init -migrate-state`), because
  `terraform destroy` deletes the storage that holds it.

### Local development

```bash
# API (http://localhost:5080)
cd app/api/RideShare.Api
cp appsettings.Development.json.example appsettings.Development.json   # fill in IDs
gcloud auth application-default login --impersonate-service-account rideshare-api@<project>.iam.gserviceaccount.com
az login
dotnet run --urls http://localhost:5080

# Front end (http://localhost:5173)
cd app/web
cp .env.example .env.local   # fill in IDs
npm install && npm run dev
```

Locally your own user needs `Key Vault Secrets User` on the vault, `Service Account Token
Creator` on the `rideshare-api` service account, and your IP in `developer_ip`.

## Resources not created by the pipeline

| Resource | How | Why |
|---|---|---|
| `infra/bootstrap/*` (state storage, CI identities, Azure WIF pool, budgets) | Terraform, applied from a workstation; first apply with local state, then the state is migrated into the backend it created | The state backend and the CI identity must exist before any remote-state or OIDC-based run. The Azure WIF pool is here because deleted pools block their ID for 30 days, which would break destroy/re-create of `infra/gcp`. |
| `infra/identity` (Entra app registrations) | Terraform, applied from a workstation, remote state | Creating app registrations needs Microsoft Graph permissions; giving them to the CI identity requires tenant-admin consent. |
| Azure subscription, Google Cloud project and billing link | Portal / console | Accounts and billing cannot be created with project-level credentials. |
| GA4 property and web data stream | Google Analytics UI | There is no official Terraform provider for GA4. |
| GHCR package visibility (public) | GitHub UI, once | Lets Container Apps pull the image without stored registry credentials. |
| GitHub repository variables | GitHub UI | Identifiers that connect the workflows to the clouds; no secrets. |
| Demo passenger account (`passenger@<tenant>.onmicrosoft.com`) | Entra admin center | A second user to show a booking made by someone other than the driver. Creating users with Terraform would put their password in state. |

## Costs

Everything uses free tiers or scale-to-zero services. Free allowances change over time,
so check them against the providers' current pricing pages.

| Service | Pricing basis | Expected for this project |
|---|---|---|
| Static Web Apps | Free plan | $0 |
| Container Apps | Monthly free grant of vCPU-seconds, GiB-seconds and requests; 0 replicas when idle | $0 |
| Azure SQL Database | Free offer: 100,000 vCore-seconds and 32 GB per month; set to auto-pause when used up | $0 |
| Key Vault | Per 10,000 operations | < $0.05 |
| Log Analytics | First 5 GB per month free; daily cap 0.1 GB | $0 |
| Terraform state (Blob + GCS) | A few KB | < $0.05 |
| Pub/Sub | Free monthly message volume | $0 |
| Cloud Run functions, Eventarc | Free invocations and compute tiers | $0 |
| Cloud Storage | Always-free tier in `us-central1`; tickets are deleted after 90 days | $0 |
| Cloud Build, Artifact Registry | Free build minutes; 0.5 GB of images free | $0 to $0.20 |
| **Total** | | **≈ $0 to $1, budget alert at $5** |

**Actual cost (November 2026, the month the project ran):** effectively zero on both clouds.

- **Azure:** under $0.01 in total, against a $5 monthly budget. By service from 1 November to
  6 December: Key Vault $0.00036, Storage (Terraform state) $0.00014, SQL Database, Log
  Analytics and Bandwidth $0.00. Container Apps and Static Web Apps stayed inside their free
  allowances and do not appear at all.
- **Google Cloud:** ₺0.00. Cloud Run functions used ₺0.14, which the free tier cancelled
  ("Other savings"); Pub/Sub, Artifact Registry and Cloud Storage were ₺0.00.

![Azure Cost Management, November 2026: under $0.01, budget $5.00 per month](docs/images/cost-azure.png)

![Google Cloud Billing report, November 2026: ₺0.00 after ₺0.14 of free-tier savings](docs/images/cost-gcp.png)

## Contribution

| Member | Contribution |
|---|---|
| Nalan Gelir | Sole member: architecture, application code, Terraform, CI/CD, documentation, demo |

## Known limitations and possible improvements

- Database schema is created with `EnsureCreated`; a real project would run EF Core
  migrations in the pipeline.
- Scale to zero has a price: after about 5 idle minutes the API container stops, and
  after an idle hour the database pauses. The next request then waits up to a minute.
  The front end pings `/healthz` as soon as the page opens, so most of that happens while
  the user signs in, and the loading screen says the server is waking up. Keeping one
  replica warm would cost a few dollars a month; keeping the database online would use up
  the free offer within days.
- The API connects to SQL with a password from Key Vault. Microsoft Entra-only SQL
  authentication with the managed identity would remove that secret entirely.
- The booking is committed before the Pub/Sub message is sent. A transactional outbox
  would guarantee delivery; here a failed publish leaves the ticket `Pending` with a
  manual retry.
- Ticket QR codes contain only the booking ID; a signed token would let drivers verify
  tickets offline.
- CI uses one identity for plan and apply; a read-only identity for pull requests would
  follow least privilege more closely.
