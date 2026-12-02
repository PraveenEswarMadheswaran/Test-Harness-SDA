# taskflow-api

A task management REST API built with Node.js 20 and Express 4. The app is self-contained, with no database or external services, so it suits as a sample workload for CI/CD pipelines (build → test → containerise → deploy to Kubernetes).

- JWT authentication (bcrypt password hashing, tokens expire after 1 hour)
- Projects, tasks (with status/priority filters and assignment) and task comments
- Pagination, input validation with clear 400 errors, consistent JSON errors
- Liveness (`/health`) and readiness (`/ready`) endpoints, graceful shutdown
- Structured JSON logging, configured through environment variables
- In-memory store behind a small interface, so a real database can be swapped in later
- A plain HTML/CSS/JS browser page at `/` for checking the app by hand (no framework, no build step)

## Quick start

```bash
npm install
npm start                 # API and frontend at http://localhost:3000
curl localhost:3000/health
```

Then open **http://localhost:3000/** in a browser.

> **Windows PowerShell:** if `npm` fails with "running scripts is disabled", use `npm.cmd` (for example, `npm.cmd start`).

Use `npm run dev` to restart the server automatically when a file changes (`node --watch`).

## npm scripts

| Script | Purpose |
| --- | --- |
| `npm start` | Start the server |
| `npm run dev` | Start with file watching |
| `npm test` | Run all tests with coverage. Fails if coverage is below 80% |
| `npm run test:unit` | Unit tests only (services, utils, store, config, logger) |
| `npm run test:integration` | HTTP tests through Supertest, including checks on the static page |
| `npm run coverage` | Coverage report as text, HTML and lcov |
| `npm run lint` | ESLint |

Tests need no network access and no external services. Coverage reports are written to `coverage/`, including `cobertura-coverage.xml` and `lcov.info` for CI tools.

## Configuration

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `JWT_SECRET` | dev-only fallback | **Required when `NODE_ENV=production`**: startup fails without it. Outside production, a clearly marked insecure fallback is used and a warning is logged. |
| `LOG_LEVEL` | `info` (`silent` under test) | `silent`, `error`, `warn`, `info`, `debug` |
| `NODE_ENV` | `development` | `development`, `test`, `production` |

## Frontend

Express serves the files in `public/` (`index.html`, `app.js`, `styles.css`), with `index.html` at `/`. The page has:

- **Health badges** at the top. They call `GET /health` and `GET /ready` every 15 seconds, so the page itself shows that the app is running.
- **Account:** register and log in. The JWT is kept in a JavaScript variable only, never in `localStorage` or `sessionStorage`, so reloading the page logs you out. The page also logs you out when the 1-hour token expires.
- **Projects:** list your projects, create one, and click a project to select it.
- **Tasks** for the selected project: filter by status and priority, add a task, and change a task's status from its dropdown.

API errors, including the field-level validation details, appear as readable messages in each section. The forms skip browser validation on purpose, so you can see the API's own 400 responses. The frontend calls only the REST endpoints listed below and doesn't change how the API behaves. Paths that don't match a file in `public/` still get the usual JSON 404.

## API

All `/api` routes except `/api/auth/register` and `/api/auth/login` need `Authorization: Bearer <token>`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Liveness probe |
| GET | `/ready` | Readiness probe (503 while shutting down or when the store is unavailable) |
| POST | `/api/auth/register` | `{ email, password (8-72 chars), name }` |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, tokenType, expiresIn, user }` |
| GET | `/api/auth/me` | Current user |
| POST | `/api/projects` | `{ name, description? }` |
| GET | `/api/projects` | Projects you own or are a member of (paginated) |
| GET | `/api/projects/:projectId` | Get a project |
| PATCH | `/api/projects/:projectId` | Update `name` / `description` (owner only) |
| DELETE | `/api/projects/:projectId` | Delete a project and its tasks and comments (owner only) |
| POST | `/api/projects/:projectId/members` | `{ userId }`: add a member (owner only) |
| POST | `/api/projects/:projectId/tasks` | `{ title, description?, status?, priority?, dueDate?, assigneeId? }` |
| GET | `/api/projects/:projectId/tasks` | List tasks. Filters: `?status=todo\|in_progress\|done&priority=low\|medium\|high` |
| GET | `/api/projects/:projectId/tasks/:taskId` | Get a task |
| PATCH | `/api/projects/:projectId/tasks/:taskId` | Partially update a task |
| DELETE | `/api/projects/:projectId/tasks/:taskId` | Delete a task and its comments |
| PUT | `/api/projects/:projectId/tasks/:taskId/assignee` | `{ assigneeId }` (must be a project member; `null` unassigns) |
| POST | `/api/projects/:projectId/tasks/:taskId/comments` | `{ body }` |
| GET | `/api/projects/:projectId/tasks/:taskId/comments` | List comments (paginated) |

**Pagination:** `?page=1&limit=20`. `limit` can be at most 100. Values that are not valid return 400. List responses look like this:

```json
{ "data": [ ... ], "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
```

**Errors** all have the same shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Validation failed",
             "details": [{ "field": "title", "message": "is required" }], "requestId": "..." } }
```

**Access rules:** project members can read the project and fully manage its tasks and comments. Only the owner can update or delete the project, or add members. A user who is not a member gets `404` rather than `403`, so they can't tell which project IDs exist.

### Example session

```bash
curl -s -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"ada@example.com","password":"Password123!","name":"Ada"}'

TOKEN=$(curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"ada@example.com","password":"Password123!"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.token')

curl -s -X POST localhost:3000/api/projects -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"name":"Launch"}'
```

## Project layout

```
src/
  app.js            Express app factory (no listen), wires middleware and routers
  server.js         Process entry point: config, listen, graceful shutdown
  config.js         Environment-driven configuration
  logger.js         Dependency-free structured JSON logger
  middleware/       auth (JWT), validate (schemas), errorHandler, requestLogger
  routes/           health, auth, projects, tasks, comments
  services/         Business logic, independent of HTTP
  store/            Store interface + in-memory implementation
  utils/            errors, validator, schemas, pagination, asyncHandler
public/
  index.html        Browser page served at /
  app.js            Frontend logic (vanilla JS, token kept in memory)
  styles.css        Styling
tests/
  unit/             services, utils, store, config, logger
  integration/      full HTTP flows through Supertest, plus checks on the static page
k8s/                Deployment, Service, ConfigMap
```

### Swapping in a real database

Services only use the interface documented in [src/store/index.js](src/store/index.js). To add a database:

1. Implement the same collection methods (`insert`, `findById`, `findOne`, `find`, `count`, `update`, `delete`, `deleteMany`) and the store-level `isReady` / `close` methods.
2. Throw `DuplicateKeyError` when a unique constraint is violated (for example, on `users.email`).
3. Register the new store in `createStore()`.

## Docker

```bash
docker build -t taskflow-api:local .
docker run --rm -p 3000:3000 -e JWT_SECRET="$(openssl rand -hex 32)" taskflow-api:local
```

The image uses a multi-stage build on `node:20-alpine` and installs production dependencies only. The image includes `src/` and `public/`. It runs as the unprivileged `node` user, exposes port 3000, and its `HEALTHCHECK` calls `/health`.

## Kubernetes

The manifests in `k8s/` define:

- A Deployment with 2 replicas, a liveness probe on `/health` and a readiness probe on `/ready`
- Resource requests of 100m CPU / 128Mi and limits of 300m CPU / 256Mi
- A rolling update with no unavailable pods, a non-root security context and a read-only root filesystem
- A ClusterIP Service on port 80 that targets container port 3000
- A ConfigMap holding `LOG_LEVEL` and `NODE_ENV`

Replace `IMAGE_PLACEHOLDER` in `k8s/deployment.yaml` with the built image. Create the JWT secret outside the repository (it is never committed):

```bash
kubectl create secret generic taskflow-api-secrets --from-literal=JWT_SECRET="$(openssl rand -hex 32)"
kubectl apply -f k8s/
```

> **Note:** data lives in memory in each pod, so the two replicas do not share state, and all data is lost when a pod restarts. This is fine for a pipeline test workload. Swap in a real store before using the app for anything else.
