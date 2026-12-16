# CampusBite GitHub Workflow

## Branches

- `main` — stable, tested release only.
- `develop` — shared integration branch.
- `feature/student-frontend` — Member 1 (student auth, discovery, budget UI).
- `feature/core-backend` — Member 2 (Express app, MongoDB, auth, restaurants, food, GroupBite, Swiggy).
- `feature/timetable-ui` — Member 3 (timetable UI).
- `feature/groupbite-ui` — Member 3 (GroupBite UI).
- `feature/demand-dashboard` — Member 3 (Demand Dashboard UI).
- `feature/campuscravings-backend` — Member 4 (CampusCravings, voting, demand aggregation).
- `docs/project-documentation` — Member 4 (API documentation & GitHub workflow docs).

Create additional short-lived branches only when a task genuinely needs independent work. Avoid creating a branch for every tiny edit.

## First-time repository setup

The repository owner creates the GitHub repository, uploads the starter project, and pushes `main`, then creates `develop`:

```bash
git checkout -b develop
git push -u origin develop
```

Protect `main` (and ideally `develop`) in GitHub repository **Settings → Rules / Branches** so team members merge via reviewed pull requests rather than direct pushes.

## Each member's workflow

```bash
git checkout develop
git pull --ff-only origin develop
git checkout -b feature/your-feature
# make changes and run tests
git add <your-specific-files>
git commit -m "feat: describe the change"
git push -u origin feature/your-feature
```

Open a pull request:
- **Base:** `develop`
- **Compare:** your `feature/*` or `docs/*` branch

After peer review and automated tests pass, merge the pull request into `develop`. Before starting another task, update local `develop` and branch from it cleanly.

## Team Ownership & Shared Files

| Member | Main ownership | Branches |
|---|---|---|
| Member 1 | Landing, login/signup UI, student home, discovery and budget UI | `feature/student-frontend` |
| Member 2 | `backend/server.js`, `backend/src/app.js`, `db.js`, `Student.js`, `authMiddleware.js`, restaurant/food/group/Swiggy APIs | `feature/core-backend` |
| Member 3 | Timetable, GroupBite UI, Demand Dashboard UI, `frontend/src/services/api.js` | `feature/timetable-ui`, `feature/groupbite-ui`, `feature/demand-dashboard` |
| Member 4 | CampusCravings models/controllers/routes, `demandService.js`, `docs/API_DOCUMENTATION.md`, `docs/GITHUB_WORKFLOW.md` | `feature/campuscravings-backend`, `docs/project-documentation` |

**Shared-file coordination rules:**
1. Coordinate before modifying `backend/src/app.js`, `backend/server.js`, `backend/src/config/db.js`, `backend/src/models/Student.js`, `backend/src/middleware/authMiddleware.js`, `frontend/src/App.jsx`, or `frontend/src/services/api.js`.
2. Never overwrite another teammate's code or duplicate existing models/routes/services.
3. Keep `docs/API_CONTRACT.md` and `docs/API_DOCUMENTATION.md` aligned whenever endpoint paths or payloads change.

## Testing Requirements Before Opening a PR

For backend changes (`campusbite/backend`):
1. Ensure a local MongoDB instance is running on `127.0.0.1:27017` (the test runner refuses to connect to Atlas or production databases).
2. Run the full integrated backend test suite:
   ```powershell
   cd campusbite/backend
   npm test
   ```
3. Confirm all suites (`api.test.js` and `campuscravings.test.js`) pass with `0` failures and clean up synthetic test records.

## Commit Message Conventions

- `feat: add cuisine request API`
- `fix: prevent duplicate cuisine votes`
- `test: add CampusCravings API integration coverage`
- `docs: add CampusCravings and Demand Analytics API documentation`
- `chore: configure frontend environment`

## Pull Request Review Checklist

- [ ] Branch originates from up-to-date `develop` and targets `develop` (never `main` directly).
- [ ] `git status --short` shows only intended files (`package-lock.json` is not altered unintentionally).
- [ ] No `.env` files, database URIs, JWT secrets, or API tokens are committed.
- [ ] Teammate-owned shared files were not modified without coordination.
- [ ] `npm test` passes completely (include test counts in the PR description).
- [ ] API changes are reflected in `docs/API_DOCUMENTATION.md` / `docs/API_CONTRACT.md`.

## Integration Rules

1. Never commit `.env` or credentials.
2. Never push directly to `main` or force-push shared branches.
3. Always pull the latest `develop` before creating a feature or docs branch.
4. Keep pull requests focused and explain how you tested them.
5. Resolve merge conflicts with the file owner and re-run `npm test` after resolving.
