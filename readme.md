# Linkforge

Linkforge turns long web addresses into short links. Paste a URL, optionally choose a custom alias, and copy the result. The React frontend keeps recent links in the current browser. The Express backend stores link destinations in Neon Postgres so short links survive a server restart.

## Local development

Use Node.js 24 LTS (Node.js 22.12 or later) and npm. Copy `.env.example` to `.env` at the repository root and fill in the pooled and direct connection strings from your project's **Connect** dialog in Neon. Keep `.env` out of version control. Run these commands from the repository root.

```sh
npm install
npm run db:migrate -w @linkforge/backend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The Vite development server proxies API requests to Express on port 3001. Short links use the Express address in development, so keep both servers running while you try them.

## Build and serve

```sh
npm run build
npm start
```

Open [http://127.0.0.1:3001](http://127.0.0.1:3001). Express serves the built app, API, and short links from one origin.

| Environment variable | Purpose | Default |
| --- | --- | --- |
| `HOST` | Address Express binds to. Set `0.0.0.0` when running in a container that accepts traffic from outside the container. | `127.0.0.1` |
| `PORT` | HTTP port for Express. | `3001` |
| `PUBLIC_BASE_URL` | Public origin used to construct short links, such as `https://go.example.com`. Set this to the externally visible origin when deploying behind a reverse proxy. | Origin of the API request |
| `DATABASE_URL` | Pooled Neon Postgres connection string used by Express. | Required for the server |
| `DATABASE_URL_UNPOOLED` | Direct Neon Postgres connection string for schema setup and importing legacy links. | Required for the database commands |
| `LINK_DELETE_TOKEN` | Optional operator token for deleting any link, including links created before browser-based deletion was added. Use a long, randomly generated token without whitespace. | Only per-link deletion keys are accepted |

Keep the public origin stable so previously shared links continue to reach the application.

## Import links from the former JSON store

Stop the old Express process so its JSON file stays current during the cutover. After running `db:migrate`, import `backend/data/links.json` before starting the new server.

```sh
npm run db:import -w @linkforge/backend
```

For a custom file, append `--` followed by its absolute path, or set `DATA_FILE` when running the import. The importer leaves the file intact and skips matching links already in Postgres. If an existing code points to a different destination, the whole import rolls back. Run the import only for the cutover, since importing the old file again can restore links deleted since the migration.

## API

All paths are relative to the Express origin.

| Method and path | Behavior |
| --- | --- |
| `POST /api/links` | Accepts JSON with a required `url` and an optional `alias`. Returns `201 Created` with `code`, `url`, and `shortUrl`. The `Link-Deletion-Token` response header contains the private deletion key for that link. |
| `DELETE /api/links/:code` | Deletes the saved link and returns `204 No Content`. Requires the link’s deletion key or the configured operator token. |
| `GET /:code` | Returns a `302 Found` redirect to the saved destination. An unknown code returns `404 Not Found`. |
| `GET /api/health` | Returns `200 OK` with `{"status":"ok"}`. |

The destination must be an absolute HTTP or HTTPS URL with no embedded credentials. Custom aliases are case-sensitive and use 3–32 ASCII letters, digits, hyphens, or underscores. The names `api`, `assets`, `favicon`, `index`, and `robots` are reserved in any letter case. Invalid requests return `400 Bad Request` and an alias already in use returns `409 Conflict`. Request bodies over 16 KiB return `413 Content Too Large`. Client errors include a JSON `error` message.

For example, send this body to `POST /api/links` with `Content-Type: application/json`.

```json
{
  "url": "https://example.com/guides/getting-started",
  "alias": "start-here"
}
```

The response includes the short link at the default server address.

```json
{
  "code": "start-here",
  "url": "https://example.com/guides/getting-started",
  "shortUrl": "http://127.0.0.1:3001/start-here"
}
```

Click **Delete** next to a link in **Recent links**. The browser remembers the deletion key for links it creates. For older links, enter the operator token when prompted. API clients can send either authorized token in the `Authorization` header.

```sh
curl -i -X DELETE -H "Authorization: Bearer ${TOKEN}" http://127.0.0.1:3001/api/links/start-here
```

Deletion returns `401 Unauthorized` for a missing or incorrect token and `400 Bad Request` for an invalid code. Requests using the operator token return `404 Not Found` for an unknown link.

## Verification

```sh
npm test
npm run build
```

The integration tests launch Express on temporary ports with an isolated Postgres database provided by PGlite. They cover creation, redirects, validation, alias conflicts, persistence, legacy imports, and serving a built frontend. To check the browser flow, run both development servers with `npm run dev`, create a link, copy and open it, then reload the frontend to confirm the link appears in recent history.

## Project layout

- `frontend/` contains the React application and Vite configuration.
- `backend/` contains the Express application, Postgres store, and database scripts.
- `backend/test/` contains the HTTP integration tests.
