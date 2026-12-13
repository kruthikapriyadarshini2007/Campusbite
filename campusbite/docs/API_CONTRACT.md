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

## Swiggy Integration & Partner Insights (Member 2)

- `GET /integrations/swiggy/status` — Honestly reports whether live Swiggy MCP (`https://mcp.swiggy.com/food` via OAuth 2.1 + PKCE) is configured (`liveAvailable: false` when unconfigured).
- `GET /integrations/swiggy/fallback?campus=SR%20University&cuisine=Chinese&maxPrice=150` — Local database fallback (`liveSwiggyData: false`).
- `GET /integrations/swiggy/partner-insights?campus=SR%20University` — Computes unmet cuisine demand vs local restaurant coverage from CampusBite MongoDB collections (`liveSwiggyData: false`).

---

## CampusCravings (Member 4)

### List requests
`GET /cuisines?campus=SR%20University`

### Create a request
`POST /cuisines`

Request:
```json
{
  "studentId": "REPLACE_WITH_STUDENT_OBJECT_ID",
  "campus": "SR University",
  "cuisine": "Chinese",
  "dish": "Noodles",
  "preferredBudget": 150,
  "note": "More affordable options"
}
```

### Vote
`POST /cuisines/:id/vote`

Request:
```json
{
  "studentId": "REPLACE_WITH_STUDENT_OBJECT_ID"
}
```

The starter vote route stores a vote and increments the request's vote count. It is intended for local development only. Add authentication, ownership checks, unique indexes and robust duplicate-vote handling before a public deployment.

### Demand Analytics
`GET /cuisines/analytics/summary?campus=SR%20University`

---

## Teammate Coordination Notes

- **Member 1 (Student Frontend):** Can wire login/signup to `/api/auth/signup` and `/api/auth/login`, store the JWT token, and call `/api/restaurants`, `/api/food?cuisine=...&maxPrice=...`, and `/api/students/me`.
- **Member 3 (GroupBite & Dashboard Frontend):** Can wire `frontend/src/services/api.js` (with `Authorization: Bearer <token>`) to `/api/groups`, `/api/groups/join`, `/api/groups/:id`, `/api/groups/:id/preferences`, and `/api/groups/:id/suggestions`. Timetable endpoints (`PUT /timetable`, `GET /timetable/recommendations`) remain open for Member 2 + Member 3 coordination if needed.
- **Member 4 (CampusCravings & Demand):** Existing `/api/cuisines` and `/api/cuisines/analytics/summary` endpoints remain untouched. When ready to protect CampusCravings routes, Member 4 can import `requireAuth` from `backend/src/middleware/authMiddleware.js` and use `req.student._id` instead of body `studentId`.
