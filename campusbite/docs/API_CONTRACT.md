# CampusBite API Contract

Base URL (local): `http://localhost:5000/api`

All JSON request bodies use `Content-Type: application/json`.

Protected routes require header:
```http
Authorization: Bearer <jwt_token>
```

## Standard Error Format

All errors return JSON with `success: false` and `message` (plus optional `errors` array for field validation):

```json
{
  "success": false,
  "message": "Descriptive error message"
}
```

Common status codes: `400` (validation/bad ObjectId/malformed JSON), `401` (missing/invalid/expired token), `403` (not a group member / insufficient permission), `404` (resource or route not found), `409` (duplicate email or duplicate group membership), `500` (server error).

---

## Health

`GET /health`

Example response:
```json
{
  "success": true,
  "status": "ok",
  "service": "campusbite-api",
  "database": "connected",
  "timestamp": "2026-12-13T10:30:00.000Z"
}
```

---

## Student Authentication & Profile (Member 2)

### Register student
`POST /auth/signup` (alias: `POST /auth/register`)

Request:
```json
{
  "name": "Aarav Sharma",
  "email": "aarav@sru.edu.in",
  "password": "Password123",
  "campus": "SR University",
  "preferredCuisines": ["Chinese", "South Indian"],
  "dietaryPreference": "vegetarian",
  "usualBudget": 150
}
```

Response (`201 Created`):
```json
{
  "success": true,
  "message": "Student registered successfully.",
  "token": "<jwt_token>",
  "student": {
    "_id": "...",
    "name": "Aarav Sharma",
    "email": "aarav@sru.edu.in",
    "role": "student",
    "college": "SR University",
    "campus": "SR University",
    "preferredCuisines": ["Chinese", "South Indian"],
    "dietaryPreference": "vegetarian",
    "usualBudget": 150
  }
}
```

### Login
`POST /auth/login`

Request:
```json
{
  "email": "aarav@sru.edu.in",
  "password": "Password123"
}
```

Response (`200 OK`): returns `{ success: true, message, token, student }`.

### Get authenticated student profile
`GET /students/me` (also `GET /auth/me`) — **Auth Required**

Response (`200 OK`): `{ "success": true, "student": { ... } }`

### Update authenticated student profile
`PUT /students/me` (also `PATCH /students/me`) — **Auth Required**

Updatable fields: `name`, `college`, `campus`, `preferredCuisines`, `dietaryPreference` (`vegetarian | non-vegetarian | vegan | no-preference`), `usualBudget` (`>= 0`).

---

## Restaurants (Member 2)

### List restaurants
`GET /restaurants`

Optional query parameters:
- `campus` (e.g., `SR University`)
- `cuisine` (comma-separated or single, case-insensitive)
- `isAvailable` (`true` | `false`)
- `minRating` (`0` to `5`)
- `search` or `q`
- `page` (default `1`), `limit` (default `20`, max `100`)

Response (`200 OK`):
```json
{
  "success": true,
  "count": 4,
  "total": 4,
  "page": 1,
  "totalPages": 1,
  "restaurants": [ ... ]
}
```

### Get restaurant details and menu
`GET /restaurants/:id`

Response (`200 OK`): `{ "success": true, "restaurant": { ... }, "menuItems": [ ... ] }`

### Create restaurant
`POST /restaurants` — **Restaurant Owner or Admin Required**

Request:
```json
{
  "name": "SRU Campus Canteen",
  "description": "Campus eatery serving South Indian meals.",
  "campus": "SR University",
  "cuisines": ["South Indian", "Snacks"],
  "address": "Main Academic Block, SR University",
  "location": "Inside Campus",
  "rating": 4.2,
  "isAvailable": true
}
```

---

## Food Discovery & Budget Filtering (Member 2)

### Search & filter food
`GET /food`

Query parameters:
- `cuisine` (e.g., `Chinese` or `Chinese,South Indian`)
- `maxPrice` (non-negative number, e.g., `150`)
- `minPrice` (non-negative number)
- `dietaryType` (`vegetarian` | `non-vegetarian` | `vegan` | `other`)
- `veg` (`true` -> vegetarian & vegan; `false` -> non-vegetarian)
- `restaurant` or `restaurantId` (MongoDB ObjectId)
- `campus` (e.g., `SR University`)
- `isAvailable` / `availableOnly` (`true` | `false`)
- `search` or `q` (matches food name, description, cuisine, tags)
- `sort` (`price_asc` | `price_desc` | `newest` | `name_asc`)
- `page`, `limit`

Example: `GET /food?cuisine=Chinese&maxPrice=150`

Response (`200 OK`):
```json
{
  "success": true,
  "count": 3,
  "total": 3,
  "page": 1,
  "totalPages": 1,
  "foods": [
    {
      "_id": "...",
      "name": "Veg Hakka Noodles",
      "cuisine": "Chinese",
      "price": 120,
      "dietaryType": "vegan",
      "isAvailable": true,
      "isDemoData": true,
      "restaurant": {
        "_id": "...",
        "name": "Hanamkonda Spice Hub",
        "campus": "SR University"
      }
    }
  ]
}
```

### Get single food item
`GET /food/:id`

### Create food item
`POST /food` — **Restaurant Owner or Admin Required**

Restaurant owners can add food items only to restaurants they own. Admins can add food items to any restaurant. A restaurant ID is required for restaurant owners.

---

## GroupBite (Member 2 Backend / Member 3 Frontend)

All `/groups` endpoints require **Auth (`Authorization: Bearer <token>`)**.

### List authenticated student's groups
`GET /groups`

### Create group
`POST /groups`

Request:
```json
{
  "name": "Hostel Lunch Squad",
  "campus": "SR University",
  "mealTime": "13:00",
  "budget": 140,
  "preferredCuisines": ["Chinese"],
  "dietaryPreference": "vegetarian"
}
```

Response (`201 Created`): returns `{ success: true, message, group, budgetSummary }` with generated unique `inviteCode` (e.g., `7X4K9M`) and computed `budgetSummary` (`memberCount`, `membersWithBudget`, `combinedBudget`, `averageBudget`).

### Join group by invite code
`POST /groups/join` (also `POST /groups/:id/join`)

Request:
```json
{
  "inviteCode": "7X4K9M",
  "budget": 160,
  "preferredCuisines": ["Chinese", "Biryani"],
  "dietaryPreference": "no-preference",
  "note": "Ready by 1 PM"
}
```

Errors: `404` for invalid invite code, `409` if already a member, `400` if group is closed.

### Get group details
`GET /groups/:id` (group members only; `403` for non-members)

### Update authenticated member's preferences & budget
`PUT /groups/:id/preferences` (group members only)

Request:
```json
{
  "budget": 200,
  "preferredCuisines": ["Chinese", "South Indian"],
  "dietaryPreference": "vegetarian",
  "note": "Prefer quick prep"
}
```

Automatically recalculates `combinedBudget` from all actual member budgets.

### Get group meal suggestions
`GET /groups/:id/suggestions` (group members only)

Returns suggestions computed from real MongoDB `Food` and `Restaurant` records:
- `budgetSummary`: `{ memberCount, membersWithBudget, combinedBudget, averageBudget }`
- `sharedDietaryFilter`: strictest shared vegetarian/vegan compatibility
- `preferredCuisines`: ranked member cuisine preferences
- `liveOrderingSupported`: `false`
- `suggestions`: shared dishes within `combinedBudget`
- `restaurantOptions`: per-restaurant combinations covering every member within budget
- `memberSuggestions`: per-member individual picks

---

## Swiggy Integration & Partner Insights (Member 2 / Swiggy MCP)

- `GET /integrations/swiggy/status` (`optionalAuth`) — Honestly reports Swiggy Food MCP availability (`https://mcp.swiggy.com/food` via OAuth 2.1 + PKCE). Returns `liveAvailable: false`, `connectedForUser: false`, `mode: "unavailable_using_local_fallback"` when unconnected, or `liveAvailable: true`, `connectedForUser: true`, `mode: "connected_live_mcp"` for an authenticated student with an active Swiggy OAuth session.
- `GET /integrations/swiggy/auth/start` (`requireAuth`) — Performs RFC 7591 Dynamic Client Registration (cached per `redirectUri`), binds a single-use 10-minute `state` to `req.user.id`, generates PKCE `S256` parameters server-side, and returns `{ success: true, authorizeUrl, redirectUri, expiresInSeconds }`. Never exposes PKCE verifiers or client secrets.
- `GET /integrations/swiggy/callback` — Exchanges `code` + PKCE `code_verifier` for Swiggy OAuth tokens stored server-side.
  - Browser HTML requests (`Accept` includes `text/html` without `format=json`): `302` redirects to `${CLIENT_URL}/discover?swiggy=connected` on success, or `${CLIENT_URL}/discover?swiggy=error&code=<safeCode>` on failure (`SWIGGY_OAUTH_DENIED`, `SWIGGY_OAUTH_PROVIDER_ERROR`, `SWIGGY_OAUTH_MISSING_PARAMS`, `SWIGGY_OAUTH_STATE_INVALID`, `SWIGGY_OAUTH_STATE_EXPIRED`, `SWIGGY_OAUTH_TOKEN_EXCHANGE_FAILED`, or `SWIGGY_OAUTH_CALLBACK_FAILED`).
  - JSON/API requests (`?format=json` or non-HTML `Accept`): returns `200` `{ success: true, message, connected: true, scope }` or `400`/`502` `{ success: false, message, code }`.
- `POST /integrations/swiggy/auth/disconnect` (`requireAuth`) — Clears the authenticated student's stored Swiggy OAuth session and returns `{ success: true, message, connected: false }`.
- `GET /integrations/swiggy/addresses` (`requireAuth`, optional query `page` >= 1, `pageSize` 1..10) — Invokes Swiggy MCP `get_addresses` and returns `{ success: true, source: "swiggy-mcp", liveSwiggyData: true, addresses, pagination, resolution }`. Missing/expired Swiggy OAuth returns `401` with `code: "SWIGGY_AUTH_REQUIRED"` (distinct from CampusBite JWT `401` errors, which omit `code`).
- `GET /integrations/swiggy/restaurants/search` (`requireAuth`, required `query`, optional `addressId` or valid numeric `latitude` & `longitude` pair in `[-90, 90]` / `[-180, 180]`) — Invokes Swiggy MCP `search_restaurants` (auto-resolving default address via `get_addresses` when neither `addressId` nor coordinates are supplied; rejects partial coordinates or empty coordinate mismatches with `400`). Returns `{ success: true, count, source: "swiggy-mcp", liveSwiggyData: true, query, addressId, restaurants }`.
- `GET /integrations/swiggy/fallback?campus=SR%20University&cuisine=Chinese&maxPrice=150` (`optionalAuth`) — Public local MongoDB fallback (`source: "local-database-fallback"`, `liveSwiggyData: false`, `integrationStatus`, `note`, `restaurants`, `foods`). Uses `req.user.id` when valid CampusBite JWT auth is supplied so `integrationStatus` reflects that student's Swiggy connection; invalid/missing optional auth keeps public fallback access working.
- `GET /integrations/swiggy/partner-insights?campus=SR%20University` — Computes unmet cuisine demand vs local restaurant coverage from CampusBite MongoDB collections (`liveSwiggyData: false`).

### OAuth Token Lifecycle & Prototype Storage Limitations

For this hackathon prototype, Swiggy OAuth state and session data intentionally remain in memory (no plaintext database token storage):
- `studentSwiggyTokens`, `pendingOAuthStates`, and `registeredClientsByRedirectUri` are in-memory `Map` stores in `backend/src/services/swiggyService.js`.
- **Server restarts** clear all connected Swiggy user sessions, pending OAuth states, and cached Dynamic Client Registration records.
- **Refresh tokens** returned by Swiggy are stored in memory inside `studentSwiggyTokens`, **but automatic refresh-token exchange (`grant_type=refresh_token`) is not implemented**.
- **User reconnection required:** Students must reconnect via `GET /api/integrations/swiggy/auth/start` after backend restarts, session loss, disconnect, or token expiry (`401` with `code: "SWIGGY_AUTH_REQUIRED"`).
- **Production readiness:** Production deployment requires encrypted/secure persistent token storage, automated refresh-token lifecycle management, and Swiggy Builders Club exact-match HTTPS `redirect_uri` allowlisting.

---

## CampusCravings & Demand Intelligence (Member 4)

See [`docs/API_DOCUMENTATION.md`](API_DOCUMENTATION.md) for complete schemas, validation rules, error responses, and Postman test cases.

### List requests
`GET /cuisines?campus=SR%20University&cuisine=Chinese&status=open&sort=votes&page=1&limit=20` (alias: `GET /cuisines/requests`, using the same query parameters and response structure)

Response (`200 OK`): `{ "requests": [ ... ], "pagination": { "total", "page", "limit", "totalPages" } }`

### Get single request
`GET /cuisines/:id`

Response (`200 OK`): `{ "request": { ... } }` (`400` on invalid ObjectId, `404` if not found)

### Create a request
`POST /cuisines` (alias: `POST /cuisines/request`) — **Auth Required (`Authorization: Bearer <token>`)**

Student identity is derived from `req.user.id` (never send `studentId` in the body).

Request:
```json
{
  "campus": "SR University",
  "cuisine": "Chinese",
  "dish": "Noodles",
  "preferredBudget": 150,
  "note": "More affordable options"
}
```

Response (`201 Created`): `{ "message": "Cuisine request submitted.", "request": { ... } }`

### Vote on a request
`POST /cuisines/:id/vote` — **Auth Required (`Authorization: Bearer <token>`)**

Body: none required. Enforces one vote per student per request (`409` on duplicate vote, `400` if request is `closed`).

Response (`201 Created`): `{ "message": "Vote recorded.", "requestId": "...", "voteCount": 1 }`

### Remove own vote
`DELETE /cuisines/:id/vote` — **Auth Required (`Authorization: Bearer <token>`)**

Response (`200 OK`): `{ "message": "Vote removed.", "requestId": "...", "voteCount": 0 }` (`404` if request missing or student has not voted)

### Demand Analytics
`GET /demand/analytics?campus=SR%20University&limit=10` (compatibility alias: `GET /cuisines/analytics/summary`, returning the same response structure)

Response (`200 OK`): `{ "campus", "totalRequests", "totalVotes", "averageBudget", "topCuisines", "topDishes", "budgetDistribution", "campusBreakdown" }`

`averageBudget` is the top-level average of `preferredBudget` across matching requests, rounded to 2 decimal places (`0` when no matching requests exist).

---

## Teammate Coordination Notes

- **Member 1 (Student Frontend):** Can wire login/signup to `/api/auth/signup` and `/api/auth/login`, store the JWT token, and call `/api/restaurants`, `/api/food?cuisine=...&maxPrice=...`, `/api/students/me`, and `/api/cuisines` (with `Authorization: Bearer <token>` for creating requests and voting).
- **Member 3 (GroupBite & Dashboard Frontend):** Can wire `frontend/src/services/api.js` (with `Authorization: Bearer <token>`) to `/api/groups`, `/api/groups/join`, `/api/groups/:id`, `/api/groups/:id/preferences`, `/api/groups/:id/suggestions`, and `/api/demand/analytics` (consuming `totalRequests`, `totalVotes`, `averageBudget`, `topCuisines`, `topDishes`, `budgetDistribution`, and `campusBreakdown`). Timetable endpoints (`PUT /timetable`, `GET /timetable/recommendations`) remain open for Member 2 + Member 3 coordination if needed.
- **Member 4 (CampusCravings & Demand):** Implemented and integrated with `requireAuth` (`req.user.id`), `DELETE /api/cuisines/:id/vote`, `demandService.js`, and `/api/demand/analytics` mounted in `backend/src/app.js`. See [`docs/API_DOCUMENTATION.md`](API_DOCUMENTATION.md) for full details.
