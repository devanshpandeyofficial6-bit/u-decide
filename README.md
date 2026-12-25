# U-decide

> **Where every price is a conversation.**  
> Production-grade microservices classifieds marketplace with in-chat price negotiation, role-aware Buyer/Seller UI, observability, and cloud deployment. *(Formerly **Mol Bhaav** / **Mercato** / **TAGG**.)*

- **Live App:** https://udecide-frontend.onrender.com
- **Current Repository:** https://github.com/devanshpandeyofficial6-bit/u-decide
- **Health Endpoints** *(Render free tier may take a few seconds on cold start)*:
  - User Service: https://udecide-user-service.onrender.com/health/ready
  - Listing Service: https://udecide-listing-service.onrender.com/health/ready
  - Chat Service: https://udecide-chat-service.onrender.com/health/ready

---

## Project Evolution & Older Versions

| Version | Name | Repository / Ref | Notes |
| :--- | :--- | :--- | :--- |
| **v4 (Current)** | **U-decide** | [`devanshpandeyofficial6-bit/u-decide`](https://github.com/devanshpandeyofficial6-bit/u-decide) | Production hardening, Redis/BullMQ, circuit breakers, OpenTelemetry/Prometheus, CI/CD, Render Blueprint, Buyer/Seller dynamic UI |
| **v3 Tag** | TAGG Snapshot | [`v3-tagg-original`](https://github.com/devanshpandeyofficial6-bit/u-decide/tree/v3-tagg-original) | Pre-v4 snapshot preserved as a git tag |
| **v2 / v3** | **Mol Bhaav** | [`anshhh14/MOL-BHAAV`](https://github.com/anshhh14/MOL-BHAAV) | Team collaboration build with React 19, Vite, Tailwind CSS, and bargaining flow |
| **v1** | **TAGG** | [`devanshpandeyofficial6-bit/tagg-microservices`](https://github.com/devanshpandeyofficial6-bit/tagg-microservices) | Initial 3-service Docker Compose + AWS S3 marketplace prototype |

---

## Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite Frontend"] --> GW["Nginx Gateway (Brotli, least_conn)"]
    GW --> US["user-service (:3001)"]
    GW --> LS["listing-service (:3002)"]
    GW --> CS["chat-service (:3003)"]

    US --> PG[("PostgreSQL")]
    LS --> PG
    CS --> MG[("MongoDB")]

    US --> RD[("Redis (cache, rate limit)")]
    LS --> RD
    CS --> RD

    LS --> BQ["BullMQ + Sharp WebP Worker"]
    LS --> Media["Cloudinary / AWS S3 (optional)"]
    LS --> ST["Stripe Checkout (optional)"]

    US -.-> OBS["OpenTelemetry + Prometheus"]
    LS -.-> OBS
    CS -.-> OBS
```

### Services

| Service | Port | Data Store | Responsibilities |
| :--- | :--- | :--- | :--- |
| **frontend** | 80 (static) | — | React 19, React Router v7, Vite, Tailwind CSS, Buyer/Seller theme switching, Light/Dark mode, Brotli precompression |
| **gateway** | 8080 | — | Nginx reverse proxy with `least_conn` upstream balancing, Brotli, and SPA routing |
| **user-service** | 3001 | PostgreSQL + Redis | Argon2id authentication (with bcryptjs compatibility), RBAC, HttpOnly cookies + Bearer token support, profiles |
| **listing-service** | 3002 | PostgreSQL + Redis | Listings CRUD, search, orders, negotiated prices, BullMQ + Sharp WebP image pipeline, Cloudinary / AWS S3 storage, optional Stripe Checkout |
| **chat-service** | 3003 | MongoDB + Redis | Buyer–seller messaging threads, real-time offer negotiation, aggregation & pagination, idempotency |

---

## Engineering Highlights

- **Security & Auth:** Argon2id password hashing, HttpOnly cookie sessions with cross-origin `Bearer` token fallback for Render subdomains, RBAC middleware, Helmet headers, parameterized SQL & `LIKE` escaping, and Redis-backed distributed rate limiting.
- **Resilience:** Reusable **Circuit Breaker** wrapper (`CLOSED` / `OPEN` / `HALF_OPEN` with fallbacks) around Redis, Stripe, Cloudinary, and AWS S3; HTTP **idempotency** middleware; `/health/ready` readiness checks.
- **Performance & Media:** Redis caching, BullMQ async worker (`services/listing-service/src/worker.js`) with `sharp` WebP conversion (inline fallback when `ASYNC_IMAGE_JOBS=false`), Nginx Brotli compression, precompressed static assets, and idle route prefetching.
- **Observability:** OpenTelemetry SDK + OTLP HTTP tracing, Prometheus `/metrics` endpoints (`monitoring/prometheus.yml`) with alerting rules (`monitoring/alerts.yml`).
- **Infrastructure & CI/CD:** Multi-stage Dockerfiles, `docker-compose.yaml` (Postgres 16, Mongo 7, Redis 7 AOF `noeviction`), Kubernetes manifests (`k8s/` including HPA and backup CronJob), `render.yaml` free-tier Blueprint, and GitHub Actions workflow (`.github/workflows/ci-cd.yml`).
- **Testing:** Node.js built-in test runner (`tests/integration.test.mjs`) covering circuit breakers, compression, metrics, tracing, idempotency, and security utilities.

> **Demo note:** On the free-tier Render deployment, `STRIPE_SECRET_KEY` is optional so `listing-service` boots cleanly without live card charging enabled.

---

## Run Locally (Docker Compose)

1. Copy the environment template:
   ```powershell
   copy .env.example .env
   ```
2. Start the full stack:
   ```powershell
   docker compose up --build
   ```
3. Verify services:
   - App via gateway: `http://localhost:8080`
   - User health: `http://localhost:3001/health/ready`
   - Listing health: `http://localhost:3002/health/ready`
   - Chat health: `http://localhost:3003/health/ready`
4. Stop everything:
   ```powershell
   docker compose down
   ```

---

## Deploy on Render (Free-Tier Blueprint)

This repo includes [`render.yaml`](render.yaml) to deploy Postgres, Redis, all three Dockerized backend services, and the static React frontend:

1. In Render: **New → Blueprint** → select `devanshpandeyofficial6-bit/u-decide`.
2. Fill the `sync: false` environment variables:
   - `MONGO_URI` (MongoDB Atlas M0 URI for `chat-service`)
   - `FRONTEND_URL` & `ALLOWED_ORIGINS`
   - `VITE_USERS_API`, `VITE_LISTINGS_API`, `VITE_CHAT_API`
   - Optional: `CLOUDINARY_*` (WebP uploads), `STRIPE_SECRET_KEY`

---

## Verification & Tests

```bash
# Run unit & platform integration tests
npm test

# Syntax-check all backend services
node --check services/user-service/src/index.js
node --check services/listing-service/src/index.js
node --check services/chat-service/src/index.js

# Build frontend + Brotli precompression
npm run build:frontend
```

---

## Author

**Devansh Pandey** — [Portfolio](https://devanshpandeyofficial6-bit.github.io/) · [GitHub](https://github.com/devanshpandeyofficial6-bit) · [LinkedIn](https://www.linkedin.com/in/devanshkumarpandey/)
