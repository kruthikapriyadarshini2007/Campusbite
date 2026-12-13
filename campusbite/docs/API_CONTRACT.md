# CampusBite API contract (starter)

Base URL (local): `http://localhost:5000/api`

All JSON request bodies use `Content-Type: application/json`.

## Health

`GET /health`

Example response:
```json
{ "status": "ok", "service": "campusbite-api" }
```

## CampusCravings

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

## Planned endpoints (team to implement)

| Method | Endpoint | Owner |
|---|---|---|
| POST | `/auth/signup` | Member 2 |
| POST | `/auth/login` | Member 2 |
| GET | `/students/me` | Member 2 |
| GET | `/restaurants` | Member 2 |
| GET | `/food` | Member 2 |
| GET | `/food?maxPrice=150&cuisine=Chinese` | Member 2 |
| PUT | `/timetable` | Member 2 + 3 |
| GET | `/timetable/recommendations` | Member 2 + 3 |
| POST | `/groups` | Member 2 + 3 |
| POST | `/groups/:id/join` | Member 2 + 3 |
| GET | `/demand/analytics` | Member 4 |
