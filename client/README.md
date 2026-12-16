# Shorty

Shorty is a React/Vite URL shortener with an Express API, PostgreSQL storage, Redis redirect caching, and click analytics.

## Requirements

- Node.js 20.19 or newer
- The PostgreSQL database configured for the API
- Redis for production URL caching (local development can run without Redis)

## Run locally

Install dependencies in both folders:

```powershell
cd client
npm install

cd ..\server
npm install
```

### One-command Windows startup

From the repository root, run:

```powershell
.\run.cmd
```

It opens the API and client in separate PowerShell windows. Node.js can be
installed globally or placed in `%LOCALAPPDATA%\Programs\nodejs`. The equivalent
GNU Make target is `make dev`.

Copy `server/.env.example` to `server/.env` and configure `DATABASE_URL`, a random `JWT_SECRET` (32+ characters),
`BASE_URL`, and `CORS_ORIGINS`. Set `REDIS_URL` to enable redirect caching. When
`NODE_ENV=production`, the API requires Redis and a strong JWT secret. For Render,
set `TRUST_PROXY=1` so visitor IPs resolve through the platform proxy. Raw IP
addresses are used only for GeoIP lookup and are not stored.

In one terminal, start the API. This applies the idempotent schema baseline and any
pending additive migrations before serving requests:

```powershell
cd server
npm start
```

API documentation is available at `http://localhost:8080/api-docs`, with the raw
OpenAPI document at `http://localhost:8080/openapi.json`.

In another terminal, start the client:

```powershell
cd client
npm run dev
```

Open the Vite URL printed in the client terminal (usually `http://localhost:5173`).
The client uses `http://localhost:8080` for the API by default. Set
`VITE_API_BASE` in the client environment to override it.

The links page supports search, sorting, and pagination. Short links can use an
optional custom alias and expiry. Country and device analytics are recorded for
clicks after the analytics migration is applied; historical click totals remain
available, but old clicks do not have location or device details.

For Vercel, configure `VITE_API_BASE` to the deployed API URL. Configure the API's
`BASE_URL`, `CORS_ORIGINS`, `DATABASE_URL`, `JWT_SECRET`, and `REDIS_URL` for the
Render deployment. Keep `server/.env` private and never commit its credentials.
See [the evaluation record](../docs/evaluation.md) for verified checks and deployment evidence status.
