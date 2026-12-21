# CampusBite Backend

Node.js + Express + MongoDB Atlas REST API for **CampusBite** (*Discover what your campus wants to eat*).

## Setup

1. Install dependencies:
   ```powershell
   cd backend
   npm.cmd install
   ```

2. Configure environment variables by copying `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```

   Required and optional environment variables (never commit `.env`):
   - `PORT` — HTTP port (default `5000`)
   - `MONGODB_URI` — MongoDB Atlas connection string
   - `CLIENT_URL` — Allowed CORS origin(s), comma-separated (default `http://localhost:5173`)
   - `NODE_ENV` — `development` or `production`
   - `JWT_SECRET` — Secret key for signing student JWT tokens (required in all environments; validated lazily at sign/verify time — see [Known Limitations: JWT Secret Validation](#known-limitations-jwt-secret-validation))
   - `JWT_EXPIRES_IN` — JWT expiration window (default `7d`)
   - `SWIGGY_MCP_URL` — Optional Swiggy MCP endpoint (`https://mcp.swiggy.com/food`)
   - `SWIGGY_REDIRECT_URI` — Optional OAuth callback override (default `http://localhost:${PORT || 5000}/api/integrations/swiggy/callback`)
   - `SWIGGY_ACCESS_TOKEN` — Optional fallback Bearer token for Swiggy MCP

3. Optional: Seed local SR University demo restaurants and food items (marked `isDemoData: true`):
   ```powershell
   npm.cmd run seed
   ```

4. Start the backend server:
   ```powershell
   npm.cmd run dev
   ```
   Or for standard execution:
   ```powershell
   npm.cmd start
   ```

5. Run automated API integration tests:
   ```powershell
   npm.cmd test
   ```

## API Overview

Base URL: `http://localhost:5000/api`

See [`docs/API_CONTRACT.md`](../docs/API_CONTRACT.md) for complete request/response shapes, authentication headers, error responses, and teammate integration contracts.

### Implemented Core Endpoints (Member 2)

- **Health:** `GET /api/health`
- **Auth:**
  - `POST /api/auth/signup` (alias: `POST /api/auth/register`)
  - `POST /api/auth/login`
  - `GET /api/auth/me` (Bearer token)
- **Students:**
  - `GET /api/students/me` (Bearer token)
  - `PUT /api/students/me` / `PATCH /api/students/me` (Bearer token)
- **Restaurants:**
  - `GET /api/restaurants` (filters: `campus`, `cuisine`, `isAvailable`, `minRating`, `search`, `page`, `limit`)
  - `GET /api/restaurants/:id`
  - `POST /api/restaurants` (Bearer token; `restaurant_owner` or `admin` role)
- **Food & Budget Discovery:**
  - `GET /api/food` (filters: `cuisine`, `dietaryType`, `veg`, `minPrice`, `maxPrice`, `restaurant`, `campus`, `isAvailable`, `search`, `sort`, `page`, `limit`)
  - `GET /api/food/:id`
  - `POST /api/food` (Bearer token; `restaurant_owner` or `admin` role; owners restricted to own restaurants)
- **GroupBite:**
  - `GET /api/groups` (Bearer token)
  - `POST /api/groups` (Bearer token)
  - `POST /api/groups/join` (Bearer token, joins via `inviteCode`)
  - `POST /api/groups/:id/join` (Bearer token)
  - `GET /api/groups/:id` (Bearer token, member only)
  - `PUT /api/groups/:id/preferences` (Bearer token, member only)
  - `GET /api/groups/:id/suggestions` (Bearer token, member only)
- **Swiggy Integration & Partner Insights:**
  - `GET /api/integrations/swiggy/status` (optional Bearer token)
  - `GET /api/integrations/swiggy/auth/start` (Bearer token)
  - `GET /api/integrations/swiggy/callback` (OAuth 2.1 + PKCE redirect callback)
  - `POST /api/integrations/swiggy/auth/disconnect` (Bearer token)
  - `GET /api/integrations/swiggy/addresses` (Bearer token)
  - `GET /api/integrations/swiggy/restaurants/search` (Bearer token)
  - `GET /api/integrations/swiggy/fallback` (public, optional Bearer token for user-specific `integrationStatus`)
  - `GET /api/integrations/swiggy/partner-insights`
- **CampusCravings (Member 4, preserved):**
  - `GET /api/cuisines`
  - `POST /api/cuisines`
  - `POST /api/cuisines/:id/vote`
  - `GET /api/cuisines/analytics/summary`

## Known Limitations: JWT Secret Validation

- **Lazy validation (no startup validation):** `JWT_SECRET` is mandatory in all environments with no hardcoded fallback, **but startup validation is not implemented**. `server.js` starts and `GET /api/health` returns `200 OK` even when `JWT_SECRET` is missing, empty, or whitespace-only. Validation occurs only inside `signAuthToken()` and `verifyAuthToken()` in `src/utils/jwt.js`, which throw `JWT_SECRET environment variable is required.` when invoked.
- **Behavior when `JWT_SECRET` is unset or blank:**
  - `POST /api/auth/signup`, `POST /api/auth/login`, and `requireAuth`-protected endpoints (when a Bearer token is supplied) return HTTP `500` (`Internal server error.` when `NODE_ENV=production`).
  - During `POST /api/auth/signup`, `Student.create()` runs before `signAuthToken()`, so a missing or blank `JWT_SECRET` can leave an orphaned student record in MongoDB before returning `500`.
  - `optionalAuth` wraps `verifyAuthToken()` in a bare `catch {}`, so a missing or blank `JWT_SECRET` error is silently ignored on optional-auth routes when a Bearer token is supplied.
- Before running the backend locally, set a strong non-empty `JWT_SECRET` in `backend/.env` (see `.env.example`).

## Swiggy Integration Status & Limitations

- **Implementation:** Implements OAuth 2.1 + PKCE (`S256`) with RFC 7591 Dynamic Client Registration and official `@modelcontextprotocol/sdk` Streamable HTTP calls (`get_addresses`, `search_restaurants`) against `https://mcp.swiggy.com/food`, while preserving the honest local MongoDB fallback (`liveSwiggyData: false`) when unconnected and demand-vs-supply partner insights.
- **Prototype In-Memory Token Lifecycle Limitations:**
  - `studentSwiggyTokens`, `pendingOAuthStates`, and `registeredClientsByRedirectUri` in `src/services/swiggyService.js` are in-memory `Map` stores (intentionally avoiding rushed plaintext database token persistence for this prototype).
  - Backend restarts clear all connected Swiggy sessions and pending OAuth states.
  - Refresh tokens are stored in memory, **but automatic refresh-token exchange is not implemented**.
  - Users must reconnect via `GET /api/integrations/swiggy/auth/start` after session loss, restart, or token expiry (`401` with `code: "SWIGGY_AUTH_REQUIRED"`).
  - Production deployment requires secure persistent token storage, full refresh-token lifecycle handling, and Swiggy Builders Club exact-match HTTPS redirect URI approval.
