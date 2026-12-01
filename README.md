# VOTOI

## Project introduction

VOTOI is a web app for Vietnamese speakers who are learning English or Simplified Mandarin. It includes a dictionary, flashcards, quizzes, and progress tracking.

I am learning DevOps. I built and deployed VOTOI myself with AI guidance.

## Project goals

- Set up an AWS server with Terraform.
- Run the app and database with Docker Compose.
- Use GitHub Actions to test, build, and deploy the app.
- Serve the app over HTTPS and monitor its containers.
- Practice rolling back the app and restoring its data.

## Technologies used

| Area | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Backend and database | Node.js, Express, Prisma, PostgreSQL |
| Infrastructure and containers | AWS EC2, Terraform, Docker, Docker Compose |
| CI/CD and image storage | GitHub Actions, GitHub Container Registry (GHCR) |
| Web access | Nginx, DuckDNS, HTTPS |
| Monitoring and alerts | Prometheus, Grafana, cAdvisor, Node Exporter, Blackbox Exporter, Discord |

## System architecture

```mermaid
flowchart LR
    Browser["Browser"]
    DNS["DuckDNS"]
    CI["GitHub Actions"]
    GHCR["GHCR"]
    Admin["My computer"]
    Discord["Discord"]

    subgraph EC2["AWS EC2"]
        Proxy["Host Nginx"]
        Runner["Self-hosted runner"]
        subgraph Compose["Docker Compose app"]
            Frontend["Frontend Nginx / React"]
            API["Express API"]
            DB[("PostgreSQL")]
        end
        subgraph Monitoring["Monitoring"]
            Cadvisor["cAdvisor"]
            NodeExporter["Node Exporter"]
            Blackbox["Blackbox Exporter"]
            Prometheus["Prometheus"]
            Grafana["Grafana"]
        end
        Proxy -->|Local port 8080| Frontend
        Frontend -->|API requests| API
        API --> DB
    end

    Browser -.->|DNS lookup| DNS
    Browser -->|HTTPS| Proxy
    CI -->|Push images| GHCR
    CI -->|Run deploy job| Runner
    GHCR -->|Images tagged by commit SHA| Runner
    Runner -->|Update app services| Compose
    Compose -.->|Container metrics| Cadvisor
    Prometheus -->|Collect container metrics| Cadvisor
    Prometheus -->|Collect server metrics| NodeExporter
    Prometheus -->|Collect website checks| Blackbox
    Blackbox -->|Check public HTTPS URL| Proxy
    Grafana -->|Read metrics| Prometheus
    Grafana -->|FIRING and RESOLVED| Discord
    Admin -->|SSH tunnel| Grafana
    Admin -->|SSH tunnel| Prometheus
```

## AWS EC2 and Terraform

I use one Ubuntu 24.04 EC2 instance. It is a `t3.small` with 2 vCPUs, 2 GB of RAM, and 20 GB of gp3 storage. Terraform defines the VPC, public subnet, internet gateway, routes, security group, and instance. The security group allows public HTTP and HTTPS. A Terraform variable sets the IP range allowed to use SSH.

See the [Terraform configuration](infrastructure/main.tf).

## Docker and Docker Compose

I build separate images for the frontend and backend. Nginx serves the frontend files. The backend image runs the Express API.

Docker Compose runs the frontend, backend, and PostgreSQL. The backend waits for PostgreSQL to pass its health check. The frontend waits for the backend's `/healthz` check. PostgreSQL uses an external Docker volume so the data survives container replacement.

The [Compose file](compose.yaml) in this repo uses local `v2` image tags. The deployment workflow passes commit SHAs to the server script.

## GitHub Actions CI/CD

- **Frontend CI** runs lint, type checks, tests, and the build.
- **Backend CI** validates the Prisma schema, runs migrations and seeds a CI database, builds the API, and runs unit and integration tests.
- **Deployment** runs on pushes to `main`. It calls both CI workflows and waits for them to succeed before running the deploy job on a self-hosted Linux runner.

See the [GitHub Actions workflows](.github/workflows).

## GHCR and image versioning

On pushes that run the image build jobs, the workflows publish both app images to GHCR. Each image gets a `ci` tag and a tag based on the Git commit SHA. The `ci` tag can move to a newer build. The SHA tag tells me which commit an image came from. The deploy job passes the same SHA for both images.

## Deployment and rollback mechanism

The runner calls `deploy.sh` on the server. The workflow limits deployment to one run at a time.

I implemented automatic rollback to bring back the previous app version if a deployment fails. **Automatic rollback is implemented but still needs a full test.** I plan to force a failure in a test environment and check that the previous frontend and backend work. Database recovery has its own steps.

The repo contains the workflow that calls the script. The script itself is on the server.

## Nginx, DuckDNS and HTTPS

DuckDNS points the app hostname to the EC2 public IP. Cron runs a Bash script to update the IP every five minutes. I also set it to run after reboot. I still need to verify that the reboot update runs automatically.

Nginx on the host handles HTTPS and forwards traffic to the frontend container through port `8080` on localhost. Inside the container, Nginx serves the React app and forwards `/api/` requests to Express.

The [frontend Nginx config](frontend/nginx.conf) is in the repo. I manage the host proxy and HTTPS settings on the server.

## Prometheus, Grafana and cAdvisor

- **cAdvisor** tracks container CPU and memory use.
- **Node Exporter** tracks server CPU, memory, and disk use.
- **Blackbox Exporter** checks if the website is up. It tracks response time, HTTP status, and when the SSL certificate expires.
- **Prometheus** collects data from all three exporters. **Grafana** shows the data in dashboards.

I open Grafana and Prometheus through an SSH tunnel.

## Discord alerts

Grafana sends alerts to Discord. I received both `FIRING` when an alert started and `RESOLVED` when it cleared. I still need to test both messages during a real outage and recovery.

## Database backup and recovery

A Bash script uses `pg_dump` to back up PostgreSQL in custom format. Cron is set to run the script daily. The script uses retention rules to remove older backups. I still need to verify that Cron creates the backups on schedule and that retention works.

**I used `pg_restore` to restore the backup into a separate database and verified 20,147 vocabulary records.**

## Basic security

- I keep credentials, private keys, Terraform state, and database backups out of Git.
- I use HTTPS for browser traffic and limit SSH by source IP. SSH password authentication is disabled.
- Docker Compose binds the frontend port to localhost and keeps the API and database ports internal.
- Terraform encrypts the EC2 root disk and requires IMDSv2 for instance metadata.

## Problems I faced and how I solved them

| Problem | What I checked or changed |
| --- | --- |
| Prisma had database connection and permission errors. | I checked the connection settings and the permissions for the app and migration roles. |
| The backend rejected the JWT secret. | I checked that the backend loaded the secret and that it met the validation rules. |
| I had problems with HTTPS proxy and secure cookie settings. | I checked that Nginx forwarded the original HTTPS scheme and that Express trusted the right proxy and used secure cookies. |
| Prometheus had trouble reaching Node Exporter. | I checked the target address and port from Prometheus. |
| I had errors with a cAdvisor image tag. | I checked that the tag existed and that Docker could pull it. |
| I had trouble connecting through an SSH tunnel. | I checked the SSH connection and the local and remote ports used by the tunnel. |
| A shared image tag made it hard to tell which commit an image came from. | I added a Git commit SHA tag and passed that SHA to the deploy script. |
| The API needs PostgreSQL to be ready before it starts. | I added a PostgreSQL health check and made Compose wait for it. |
| I needed to know if a backup could be restored. | I restored it and checked the vocabulary record count. |

## What I learned

- I learned how AWS networking and security groups control access to EC2.
- I learned how tests, image builds, and deployments fit together in GitHub Actions.
- I learned how to trace a request from Nginx to the API and database.
- I learned to check the recovered data after a restore.

## Current limitations and future improvements

| Status | Work |
| --- | --- |
| Completed | I built and deployed the app on one EC2 instance. |
| Tested | I restored 20,147 vocabulary records in a separate database. I also received both Grafana notification types in Discord. |
| Implemented, needs more testing | I need to test automatic rollback after a failed deployment. |
| Needs verification | I need to test Grafana alerts during a real outage and recovery. |
| Needs verification | I need to confirm that Cron runs backups daily and removes old backups according to the retention rules. |
| Needs verification | I need to confirm that DuckDNS updates automatically after a reboot. |
| Current limit | The app and database share one EC2 instance. If it goes down, the app can go offline. |
| Future work | I still need to test storing backups off-site and restoring from an off-site copy. I also plan to practice restoring user accounts and learning progress. |

## Local development and project notes

See the [release report](docs/v1-release.md), [browser screenshots](docs/visual-qa), and [dictionary data credits](DATA_ATTRIBUTION.md).



### Configuration and local development

Use Node.js 22.12+ or 24, npm and PostgreSQL with the `pg_trgm` extension available. Copy `backend/.env.example` to `backend/.env`. Set unique credentials, a private random JWT signing secret, the API port and the frontend origin. Use a schema-owning migration identity and a separate application identity with DML access to current and future tables and sequences. The Windows [database bootstrap](backend/scripts/bootstrap-local-db.sql) sets up these roles. Keep credentials and backups outside source control.

In each package, run `npm ci`. From `backend`, run `npm run db:generate`. Apply migrations with `npm run db:deploy` while `DATABASE_URL` points to the migration role. Restore the application URL before starting the API. On Windows, `backend/scripts/deploy-local.ps1` switches the two configured roles for migration and seed. On other platforms run `npm run db:seed` with the application role after migration.

From `backend`, preview each data operation, review its counts, then apply. Bundled catalogs and classification files support offline release imports.

```sh
npm run db:vocabulary
npm run db:vocabulary -- --apply
npm run db:classify
npm run db:classify -- --apply
npm run db:mandarin
npm run db:mandarin -- --apply
```

Run `npm run dev` in separate terminals under backend and frontend. Open the Vite URL on port 3000. It proxies API requests to the backend. Guest progress stays on the device. Registered accounts persist learning activity per language in PostgreSQL.

### Verification

From frontend run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. From backend run `npm test` and `npm run build`. Set `TEST_DATABASE_URL` to a separate migrated and seeded database for `npm run test:integration`. The integration scenario checks cross-account access, review scheduling, duplicate submissions, quiz scoring and activity persistence.

To reproduce the screenshots, run `node scripts/visual-qa.mjs` from frontend with the local preview running. Set `CHROMIUM_BINARY` to an installed Chromium executable outside the default Windows Edge location. For signed-in checks, serve the built frontend and API together on local port 4100 or 4101 against the disposable database, import Mandarin there, then set `VOTOI_PREVIEW_ORIGIN`, `VOTOI_TEST_JOURNEY=1` and `VOTOI_JOURNEY_ONLY=1` before running the script. The flow creates a temporary learner in that database.
