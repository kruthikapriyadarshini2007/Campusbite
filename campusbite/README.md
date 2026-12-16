# CampusBite

**Discover what your campus wants to eat.**

CampusBite is a campus-focused food discovery and demand-intelligence web application. It helps students discover food, find meals within a budget, receive timetable-aware suggestions, request missing cuisines, coordinate group meals, and turn aggregated preferences into campus-level insights.

## Repository structure

```text
campusbite/
├── frontend/              # React + Vite student and dashboard UI
├── backend/               # Express API + MongoDB
├── docs/                  # API contract and GitHub workflow
├── .gitignore
└── README.md
```

## Requirements

- Node.js 20 or later (recommended)
- npm
- MongoDB Atlas account or local MongoDB
- Git

## 1. Configure the backend

```bash
cd backend
npm install
```

Copy `.env.example` to `.env` and add your own MongoDB connection string.

Windows PowerShell:
```powershell
Copy-Item .env.example .env
```

Start the backend:
```bash
npm run dev
```

API health check: `http://localhost:5000/api/health`

## 2. Configure the frontend

Open a second terminal:

```bash
cd frontend
npm install
```

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Start the frontend:
```bash
npm run dev
```

Vite will print the local URL, usually `http://localhost:5173`.

## 3. Current starter functionality

- React application shell with feature navigation.
- Express server and MongoDB connection.
- Health-check endpoint.
- Starter CampusCravings API:
  - `GET /api/cuisines` — list requests.
  - `POST /api/cuisines` — create a cuisine request.
  - `POST /api/cuisines/:id/vote` — record a vote for a student.
- Starter Mongoose models for students, food, restaurants, timetables, groups, cuisine requests and votes.

The starter is a foundation, not a production-ready application. Authentication, authorization, duplicate-vote protection under concurrent requests, input hardening, tests, and the remaining feature APIs must be completed before deployment.

## Team workflow

- `main`: stable, demo-ready code only.
- `develop`: shared integration branch.
- `feature/<short-name>`: individual work branches.
- Open pull requests from feature branches into `develop`.
- Merge `develop` into `main` only after integration testing.

See [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md), [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md), and [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md).

## Documentation & CampusCravings Module Reference

- **CampusCravings & Demand Intelligence API Reference:** [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) — covers public/JWT-protected endpoints (`GET /api/cuisines`, `GET /api/cuisines/:id`, `POST /api/cuisines`, `POST /api/cuisines/request`, `POST /api/cuisines/:id/vote`, `DELETE /api/cuisines/:id/vote`, `GET /api/demand/analytics`, `GET /api/cuisines/analytics/summary`), validation rules, Demand Dashboard integration fields, and 12 Postman test cases.
- **Full Team API Contract:** [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md)
- **GitHub Branching & PR Guide:** [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)

## Security

- Never commit `.env` files, credentials, API keys or tokens.
- Use `.env.example` with placeholder values only.
- Do not put MongoDB credentials or Swiggy MCP credentials in frontend code.
- Use only the Swiggy MCP capabilities officially provided for the challenge. Verify tool availability and permitted usage before implementing an integration.

## Suggested first tasks

1. Agree on API request/response shapes in `docs/API_CONTRACT.md`.
2. Get the backend and frontend running locally.
3. Test `/api/health`.
4. Implement and test CampusCravings end-to-end.
5. Build the other features in parallel using the agreed contracts.
