# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

Record your plan here before editing code.

- Presentation tier decision: Keep route pages in React components under `octofit-tracker/frontend/src`, and use a shared API client to fetch relative `/api` URLs. Preserve separation from backend logic and data access. Reuse accessible loading, empty, success, and error states across all capability pages.
- Logic tier decision: Keep Express route handlers thin and place capability-specific validation and aggregation in services. Reject malformed IDs and missing references before Mongoose writes so invalid activity requests return deliberate 4xx responses.
- Data tier decision: Define one Mongoose model per capability in `octofit-tracker/backend/src/models`, with required fields and sensible defaults. Keep MongoDB-specific persistence and seed behavior isolated from HTTP routes.
- Activity tracking approach: Require existing valid `userId` and `teamId` references plus `type` and `minutes`. Store the resolved user/team ObjectIds, type, minutes, computed positive points, and creation time. List activities with their stored references serialized as strings.
- Team management approach: Require `name` and `mascot`, default `members` to an empty array, and preserve submitted names and mascots. Validate team membership IDs and expose member ObjectIds consistently through API responses.
- Leaderboard approach: Aggregate activity `points` by team, sort totals highest first, and assign a 1-based rank after sorting. Return only `teamName`, `totalPoints`, and `rank`.
- Workout suggestions approach: Find the user by normalized email, inspect recent activities, and select a workout matching the user's fitness goal or most recent activity pattern. Include a human-readable reason and return a deliberate 4xx for unknown users.

## Test plan

Record the commands you run and what each failure means.

- Data-tier command: `npm run test:data --prefix octofit-tracker/backend`
  - Verifies Mongoose validation and idempotent seed behavior.
  - Run first. Failures indicate missing required model fields, defaults, relationships, or seed logic.
- API command: `npm run test:api --prefix octofit-tracker/backend`
  - Verifies activity and team CRUD contracts, leaderboard ranking, and workout suggestions.
  - Run after data contracts pass. `501` responses indicate unfinished routes; malformed-ID failures indicate missing validation; empty or incomplete payloads indicate missing logic.
- Frontend command: `npm test --prefix octofit-tracker/frontend`
  - Verifies route rendering, loading and empty states, API error alerts, and workout suggestion requests.
  - Run after API contracts pass. Missing text or roles indicate incomplete presentation behavior; unexpected `fetch` calls indicate an incorrect API path.
- Backend build command: `npm run build --prefix octofit-tracker/backend`
  - Runs the backend TypeScript type check. Run after API implementation to catch route, model, and service type errors.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend`
  - Runs the frontend type check and Vite production build. Run after presentation implementation to catch component and bundling errors.
