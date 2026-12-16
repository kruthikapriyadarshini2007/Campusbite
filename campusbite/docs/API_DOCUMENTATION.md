# CampusBite — CampusCravings & Demand Intelligence API Documentation

**Base URL (local):** `http://localhost:5000/api`  
**Module Owner:** Member 4 (CampusCravings Backend, Voting, Demand Aggregation & GitHub Coordination)  
**Pilot Campus:** SR University, Warangal

> **Note:** CampusBite collects student food requests and aggregates demand to surface insights for potential restaurant and Swiggy partner opportunities. It does not directly create restaurants or guarantee food availability.

---

## 1. Authentication & Request Conventions

- **Content Type:** All JSON request bodies must include `Content-Type: application/json`.
- **Protected Endpoints (`requireAuth`):** Send a JWT Bearer token obtained from Member 2's authentication API (`POST /api/auth/signup` or `POST /api/auth/login`):
  ```http
  Authorization: Bearer <jwt_token>
  ```
- **Student Identity Handling:** Protected CampusCravings routes derive the student identity strictly from `req.user.id` (populated by `requireAuth`). **Never send `studentId` in the request body** — any `studentId` provided in the body is ignored.
- **Error Response Formats:**
  - Middleware errors (`requireAuth`, malformed JSON, unmatched routes) return `{ "success": false, "message": "..." }`.
  - CampusCravings controller errors return `{ "message": "..." }`.
  - All error responses include a human-readable `message` string.

### Quick Reference: Obtaining a JWT Token (Member 2 Auth API)

- **Login:** `POST /api/auth/login`
  ```json
  {
    "email": "student@sru.edu.in",
    "password": "Password123"
  }
  ```
- **Successful Response (`200 OK`):** Returns `{ "success": true, "message": "Login successful.", "token": "<jwt_token>", "student": { ... } }`.

---

## 2. CampusCravings Endpoints (`/api/cuisines`)

### A. List Cuisine Requests
- **Method:** `GET`
- **Endpoints:** `/api/cuisines` *(primary)* and `/api/cuisines/requests` *(alias)*
- **Authentication:** Public (no token required)
- **Query Parameters (all optional):**
  - `campus` — Case-insensitive exact campus match (e.g., `SR University`). Empty/whitespace values are ignored.
  - `cuisine` — Case-insensitive exact cuisine match (e.g., `Chinese`). Empty/whitespace values are ignored.
  - `status` — Filter by status: `open` | `reviewed` | `closed`.
  - `sort` — Sort order:
    - `votes` *(default)*: highest `voteCount` first, then newest `createdAt`
    - `newest`: newest `createdAt` first
    - `budget_asc`: lowest `preferredBudget` first
    - `budget_desc`: highest `preferredBudget` first
  - `page` — Positive integer (default `1`).
  - `limit` — Positive integer (default `20`, capped at `100`).
- **Example Requests:**
  - `GET /api/cuisines?campus=SR%20University&cuisine=Chinese&status=open&sort=votes&page=1&limit=20`
  - `GET /api/cuisines/requests?campus=SR%20University&cuisine=Chinese&status=open&sort=votes&page=1&limit=20`
- **Success Response (`200 OK`):**
  ```json
  {
    "requests": [
      {
        "_id": "675c1234abcd5678ef901234",
        "student": {
          "_id": "675c0000abcd5678ef900001",
          "name": "Aarav Sharma",
          "campus": "SR University"
        },
        "campus": "SR University",
        "cuisine": "Chinese",
        "dish": "Noodles",
        "preferredBudget": 150,
        "note": "Would like more affordable Chinese food options.",
        "voteCount": 12,
        "status": "open",
        "createdAt": "2026-12-13T08:00:00.000Z",
        "updatedAt": "2026-12-13T08:05:00.000Z"
      }
    ],
    "pagination": {
      "total": 1,
      "page": 1,
      "limit": 20,
      "totalPages": 1
    }
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: Invalid `status` (`"Invalid status filter. Allowed values: open, reviewed, closed."`), invalid `page` (`"page must be a positive integer."`), invalid `limit` (`"limit must be a positive integer."`), or invalid `sort` (`"Invalid sort option. Allowed values: votes, newest, budget_asc, budget_desc."`).
  - `500 Internal Server Error`: `{ "message": "Could not fetch cuisine requests." }`

---

### B. Get a Single Cuisine Request
- **Method:** `GET`
- **Endpoint:** `/api/cuisines/:id`
- **Authentication:** Public (no token required)
- **Success Response (`200 OK`):**
  ```json
  {
    "request": {
      "_id": "675c1234abcd5678ef901234",
      "student": {
        "_id": "675c0000abcd5678ef900001",
        "name": "Aarav Sharma",
        "campus": "SR University"
      },
      "campus": "SR University",
      "cuisine": "Chinese",
      "dish": "Noodles",
      "preferredBudget": 150,
      "note": "Would like more affordable Chinese food options.",
      "voteCount": 12,
      "status": "open",
      "createdAt": "2026-12-13T08:00:00.000Z",
      "updatedAt": "2026-12-13T08:05:00.000Z"
    }
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: `{ "message": "Invalid cuisine request ID." }`
  - `404 Not Found`: `{ "message": "Cuisine request not found." }`
  - `500 Internal Server Error`: `{ "message": "Could not fetch cuisine request." }`

---

### C. Submit a Cuisine Request
- **Method:** `POST`
- **Endpoints:** `/api/cuisines` *(primary)* and `/api/cuisines/request` *(compatibility alias)*
- **Authentication:** **JWT Required** (`Authorization: Bearer <jwt_token>`)
- **Request Body:**
  ```json
  {
    "campus": "SR University",
    "cuisine": "Chinese",
    "dish": "Noodles",
    "preferredBudget": 150,
    "note": "Would like more affordable Chinese food options."
  }
  ```
- **Validation Rules:**
  - `campus`: Required, non-empty string, `2–100` characters (trimmed).
  - `cuisine`: Required, non-empty string, `2–60` characters (trimmed).
  - `preferredBudget`: Required, finite positive number (`> 0`).
  - `dish`: Optional string, max `80` characters (trimmed).
  - `note`: Optional string, max `300` characters (trimmed).
  - `status` defaults to `"open"` and `voteCount` defaults to `0` (cannot be spoofed on creation).
- **Success Response (`201 Created`):**
  ```json
  {
    "message": "Cuisine request submitted.",
    "request": {
      "_id": "675c1234abcd5678ef901234",
      "student": "675c0000abcd5678ef900001",
      "campus": "SR University",
      "cuisine": "Chinese",
      "dish": "Noodles",
      "preferredBudget": 150,
      "note": "Would like more affordable Chinese food options.",
      "voteCount": 0,
      "status": "open",
      "createdAt": "2026-12-13T08:00:00.000Z",
      "updatedAt": "2026-12-13T08:00:00.000Z"
    }
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: Missing/empty `campus` or `cuisine`, non-positive/non-numeric `preferredBudget`, non-string `dish` or `note`, or Mongoose length validation failure.
  - `401 Unauthorized`: Missing, malformed, invalid, or expired Bearer token.
  - `500 Internal Server Error`: `{ "message": "Could not create cuisine request." }`

---

### D. Vote on a Cuisine Request
- **Method:** `POST`
- **Endpoint:** `/api/cuisines/:id/vote`
- **Authentication:** **JWT Required** (`Authorization: Bearer <jwt_token>`)
- **Request Body:** None required (voter is derived from `req.user.id`).
- **Business Rules:**
  - One vote per student per request, enforced at the database level via unique compound index `{ request: 1, student: 1 }` on `Vote`.
  - Requests with `status: "closed"` cannot receive votes.
  - Uses a MongoDB transaction (`session.withTransaction`) when supported (MongoDB Atlas replica sets) and falls back to sequential writes with compensating cleanup on standalone local MongoDB servers.
- **Success Response (`201 Created`):**
  ```json
  {
    "message": "Vote recorded.",
    "requestId": "675c1234abcd5678ef901234",
    "voteCount": 13
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: `{ "message": "Invalid cuisine request ID." }` or `{ "message": "Cannot vote on a closed cuisine request." }`
  - `401 Unauthorized`: Missing, malformed, invalid, or expired Bearer token.
  - `404 Not Found`: `{ "message": "Cuisine request not found." }`
  - `409 Conflict`: `{ "message": "You have already voted on this cuisine request." }`
  - `500 Internal Server Error`: `{ "message": "Could not record vote." }`

---

### E. Remove Own Vote
- **Method:** `DELETE`
- **Endpoint:** `/api/cuisines/:id/vote`
- **Authentication:** **JWT Required** (`Authorization: Bearer <jwt_token>`)
- **Business Rules:**
  - Students can remove **only** their own vote (`{ request: requestId, student: studentId }`).
  - `voteCount` is decremented only when `voteCount > 0` so counts never become negative.
- **Success Response (`200 OK`):**
  ```json
  {
    "message": "Vote removed.",
    "requestId": "675c1234abcd5678ef901234",
    "voteCount": 12
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: `{ "message": "Invalid cuisine request ID." }`
  - `401 Unauthorized`: Missing, malformed, invalid, or expired Bearer token.
  - `404 Not Found`: `{ "message": "Cuisine request not found." }` or `{ "message": "You have not voted on this cuisine request." }`
  - `500 Internal Server Error`: `{ "message": "Could not remove vote." }`

---

## 3. Demand Analytics Endpoints (`/api/demand`)

### Get Campus Demand Analytics
- **Method:** `GET`
- **Endpoints:** `/api/demand/analytics` *(primary)* and `/api/cuisines/analytics/summary` *(compatibility alias)*
- **Authentication:** Public (no token required)
- **Query Parameters (all optional):**
  - `campus` — Non-empty string (`<= 100` characters). Case-insensitive exact match. If omitted, aggregates across all campuses (`campus: "all"`).
  - `limit` — Integer between `1` and `50` (default `10`). Limits `topCuisines` and `topDishes`.
- **Example Request:**
  `GET /api/demand/analytics?campus=SR%20University&limit=10`
- **Success Response (`200 OK`):**
  ```json
  {
    "campus": "SR University",
    "totalRequests": 5,
    "totalVotes": 2,
    "averageBudget": 190,
    "topCuisines": [
      {
        "cuisine": "Chinese",
        "requests": 2,
        "votes": 2
      },
      {
        "cuisine": "South Indian",
        "requests": 1,
        "votes": 0
      }
    ],
    "topDishes": [
      {
        "dish": "Noodles",
        "cuisine": "Chinese",
        "requests": 1,
        "votes": 2
      }
    ],
    "budgetDistribution": [
      { "range": "Under 100", "requests": 1, "votes": 0 },
      { "range": "100-150", "requests": 1, "votes": 2 },
      { "range": "150-200", "requests": 1, "votes": 0 },
      { "range": "200-300", "requests": 1, "votes": 0 },
      { "range": "300+", "requests": 1, "votes": 0 }
    ],
    "campusBreakdown": [
      {
        "campus": "SR University",
        "requests": 5,
        "votes": 2
      }
    ]
  }
  ```
- **Aggregation Details:**
  - All numbers come from real MongoDB `CuisineRequest` records via one `$facet` aggregation pipeline (never hardcoded).
  - Grouping happens directly on `CuisineRequest` without `$lookup`/`$unwind` on `Vote`, preventing vote double-counting.
  - Budget buckets use lower-inclusive, upper-exclusive bounds: `< 100`, `100–149`, `150–199`, `200–299`, and `>= 300`.
  - When no matching records exist, `totalRequests`, `totalVotes`, and `averageBudget` are `0`, list arrays are `[]`, and all five `budgetDistribution` ranges return `0` counts.
- **Error Responses:**
  - `400 Bad Request`: Empty or `> 100`-char `campus` (`"campus query parameter must be a non-empty string."`), or non-integer/out-of-range `limit` (`"limit must be an integer between 1 and 50."`).
  - `500 Internal Server Error`: `{ "message": "Could not calculate demand analytics." }`

---

## 4. Demand Dashboard Frontend Integration Guide (Member 3)

| Dashboard Element | Recommended Component | API Field(s) Used |
|---|---|---|
| Total Requests KPI | `DemandCard.jsx` | `totalRequests` |
| Total Votes KPI | `DemandCard.jsx` | `totalVotes` |
| Average Budget KPI | `DemandCard.jsx` | `averageBudget` |
| Top Cuisines Bar/Pie Chart | `CuisineChart.jsx` | `topCuisines` (`cuisine`, `requests`, `votes`) |
| Top Requested Dishes List | `DemandDashboard.jsx` | `topDishes` (`dish`, `cuisine`, `requests`, `votes`) |
| Budget Range Distribution Chart | `DemandDashboard.jsx` | `budgetDistribution` (`range`, `requests`, `votes`) |
| Campus Breakdown Table/Filter | `DemandDashboard.jsx` | `campusBreakdown` (`campus`, `requests`, `votes`) |

**Frontend `frontend/src/services/api.js` Migration Notes:**
- Switch `getDemandAnalytics(campus)` to call `/demand/analytics` (keeping `/cuisines/analytics/summary` working during transition).
- Pass `Authorization: Bearer ${token}` on `createCuisineRequest`, `voteForCuisineRequest`, and a new `removeVoteForCuisineRequest` (`DELETE /cuisines/${requestId}/vote`), and remove `studentId` from request payloads.

---

## 5. Postman Test Cases (12 Scenarios)

> **Setup before running Postman tests:** Register or log in via `POST http://localhost:5000/api/auth/login` and save the returned `token` as a Postman environment variable `{{jwtToken}}`. Use a valid existing request ID as `{{requestId}}`.

| # | Test Case | Method & URL | Required Headers | Request Body | Expected Status | Expected Response |
|---|---|---|---|---|---|---|
| 1 | Successful cuisine request | `POST /api/cuisines/request` *(or `POST /api/cuisines`)* | `Content-Type: application/json`, `Authorization: Bearer {{jwtToken}}` | `{"campus":"SR University","cuisine":"Chinese","dish":"Noodles","preferredBudget":150,"note":"More affordable options"}` | `201` | `{ "message": "Cuisine request submitted.", "request": { ... "status": "open", "voteCount": 0 } }` |
| 2 | Empty cuisine request | `POST /api/cuisines` | `Content-Type: application/json`, `Authorization: Bearer {{jwtToken}}` | `{"campus":"SR University","cuisine":"","preferredBudget":150}` | `400` | `{ "message": "cuisine is required and must be a non-empty string." }` |
| 3 | Invalid budget (`0` or negative) | `POST /api/cuisines` | `Content-Type: application/json`, `Authorization: Bearer {{jwtToken}}` | `{"campus":"SR University","cuisine":"Chinese","preferredBudget":0}` | `400` | `{ "message": "preferredBudget is required and must be a positive number." }` |
| 4 | Successful request retrieval | `GET /api/cuisines?campus=SR%20University&page=1&limit=10` *(or `GET /api/cuisines/requests`)* | None | None | `200` | `{ "requests": [...], "pagination": { "total": ..., "page": 1, "limit": 10, "totalPages": ... } }` |
| 5 | Invalid request ID | `GET /api/cuisines/invalid-id` | None | None | `400` | `{ "message": "Invalid cuisine request ID." }` |
| 6 | Voting successfully | `POST /api/cuisines/{{requestId}}/vote` | `Authorization: Bearer {{jwtToken}}` | None | `201` | `{ "message": "Vote recorded.", "requestId": "{{requestId}}", "voteCount": 1 }` |
| 7 | Attempting to vote twice | `POST /api/cuisines/{{requestId}}/vote` *(same student)* | `Authorization: Bearer {{jwtToken}}` | None | `409` | `{ "message": "You have already voted on this cuisine request." }` |
| 8 | Removing a vote | `DELETE /api/cuisines/{{requestId}}/vote` *(voter's token)* | `Authorization: Bearer {{jwtToken}}` | None | `200` | `{ "message": "Vote removed.", "requestId": "{{requestId}}", "voteCount": 0 }` |
| 9 | Requesting analytics (all) | `GET /api/demand/analytics` | None | None | `200` | `{ "campus": "all", "totalRequests": ..., "totalVotes": ..., "averageBudget": ..., "topCuisines": [...], "topDishes": [...], "budgetDistribution": [...], "campusBreakdown": [...] }` |
| 10 | Analytics filtered by campus | `GET /api/demand/analytics?campus=SR%20University` | None | None | `200` | `{ "campus": "SR University", "totalRequests": ..., "totalVotes": ..., "topCuisines": [...], ... }` |
| 11 | Unauthorized write request | `POST /api/cuisines` *(no token)* | `Content-Type: application/json` | `{"campus":"SR University","cuisine":"Chinese","preferredBudget":150}` | `401` | `{ "success": false, "message": "Authentication required. Provide a Bearer token." }` |
| 12 | Voting on a nonexistent request | `POST /api/cuisines/65f000000000000000000000/vote` | `Authorization: Bearer {{jwtToken}}` | None | `404` | `{ "message": "Cuisine request not found." }` |
