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

## Deploy production

The Vite frontend is deployed to Vercel. The Express API is a separate long-running
service and should be deployed to Render (or another Node.js host); PostgreSQL and
Redis-compatible storage must also be provisioned. The API is not deployed by the
Vercel frontend project.

### 1. Deploy the API

Create a PostgreSQL database and Redis-compatible instance, then create a Render
Web Service from this repository with:

- Root Directory: `server`
- Build Command: `npm ci`
- Start Command: `npm start`
- Health Check Path: `/health`

Set these environment variables on the API service:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | PostgreSQL connection URL from your database provider |
| `REDIS_URL` | Redis connection URL from your Redis provider |
| `JWT_SECRET` | Unique random secret, at least 32 characters |
| `BASE_URL` | Public origin of the API, e.g. `https://shorty-api.onrender.com` |
| `CORS_ORIGINS` | Exact frontend origin(s), comma-separated, no trailing slash |
| `TRUST_PROXY` | `1` |

`npm start` runs database migrations before starting the API. Use the database
provider's externally accessible URL if the database is not on the same host.
Never put production credentials in source control or in the Vercel frontend
environment.

### 2. Deploy the frontend

Import the repository into Vercel and set **Root Directory** to `client`. Use the
Vite framework preset, `npm ci` as the install command, `npm run build` as the
build command, and `dist` as the output directory. The checked-in
[`vercel.json`](./vercel.json) rewrites client-side routes to the Vite app.

Add this Vercel environment variable for Production (and Preview if previews
should call the same API):

| Variable | Value |
| --- | --- |
| `VITE_API_BASE` | Public API origin, e.g. `https://shorty-api.onrender.com` |

Production builds intentionally fail if `VITE_API_BASE` is missing, rather than
shipping a frontend that tries to call `localhost`.
Set `CORS_ORIGINS` on the API to the Vercel production domain, for example
`https://your-project.vercel.app`. Include any Vercel custom domain as another
comma-separated origin. After changing environment variables, redeploy the
corresponding service; Vite embeds `VITE_API_BASE` at build time.

### 3. Verify

- Open `https://<api-origin>/health`; verify the response reports the database
  connected and Redis connected.
- Open the Vercel URL, register or log in, create a short link, and test the
  short link's redirect.
- If browser requests are blocked, check that `CORS_ORIGINS` exactly matches
  the frontend origin, including `https://` and excluding any path or trailing
  slash.

Keep `server/.env` private and never commit its credentials.
See [the evaluation record](../docs/evaluation.md) for verified checks and deployment evidence status.
