# CampusBite GitHub workflow

## Branches

- `main` — stable, tested release.
- `develop` — shared integration branch.
- `feature/student-frontend`
- `feature/core-backend`
- `feature/timetable-groupbite`
- `feature/campuscravings-backend`
- `feature/demand-dashboard`
- `docs/project-documentation`

Create additional short-lived branches when a task genuinely needs independent work. Avoid creating a branch for every tiny edit.

## First-time repository setup

The repository owner creates the GitHub repository `campusbite`, uploads this starter project, and pushes `main`.

Then create `develop`:

```bash
git checkout -b develop
git push -u origin develop
```

Protect `main` in GitHub repository Settings → Rules (or Branches) so team members use pull requests rather than direct pushes.

## Each member's workflow

```bash
git checkout develop
git pull origin develop
git checkout -b feature/your-feature
# make changes
git add .
git commit -m "feat: describe the change"
git push -u origin feature/your-feature
```

Open a pull request:
- Base: `develop`
- Compare: your feature branch

After review and testing, merge the pull request into `develop`.

Before starting another task, update local `develop` and create a fresh feature branch.

## Suggested ownership

| Member | Main ownership | Suggested branch |
|---|---|---|
| Member 1 | Landing, login/signup UI, student home, discovery and budget UI | `feature/student-frontend` |
| Member 2 | Express setup, MongoDB, auth, restaurant and food APIs | `feature/core-backend` |
| Member 3 | Timetable, recommendations, GroupBite UI and dashboard UI | `feature/timetable-groupbite` |
| Member 4 | CampusCravings backend, voting, demand aggregation, GitHub coordination | `feature/campuscravings-backend` |

The dashboard UI can be developed by Member 3 against the response contract, while Member 4 owns the demand analytics endpoint. Coordinate changes to shared files such as `server.js`, `App.jsx`, and `api.js` before editing them.

## Commit message examples

- `feat: add student food discovery page`
- `feat: add cuisine request API`
- `fix: prevent duplicate cuisine votes`
- `docs: update API contract`
- `chore: configure frontend environment`

## Rules

1. Never commit `.env`.
2. Never push directly to `main`.
3. Pull the latest `develop` before creating a feature branch.
4. Keep pull requests focused and explain how you tested them.
5. Do not overwrite another member's work; coordinate shared files.
6. Resolve conflicts with the file owner and test after resolving.
