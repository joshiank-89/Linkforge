# Linkforge

Linkforge turns long web addresses into short links. Paste a URL, optionally choose a custom alias, and copy the result. The React frontend keeps recent links in the current browser. The Express backend saves link destinations to disk so short links survive a server restart.

## Local development

Use Node.js 24 LTS (Node.js 22.12 or later) and npm. Run these commands from the repository root.

```sh
npm install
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
| `DATA_FILE` | Path to the JSON link store. Use an absolute path on a persistent volume for deployment. Relative paths resolve from the backend process's working directory. | `backend/data/links.json` |
| `LINK_DELETE_TOKEN` | Operator token that enables link deletion. Use a long, randomly generated token without whitespace. | Deletion disabled |

With `LINK_DELETE_TOKEN` configured, choose **Delete** next to a short link, enter the operator token, and confirm. The short link stops redirecting and disappears from Recent links in that browser.

Use one Express process per data file. This project stores link mappings in a local JSON file and serializes writes within that process. Keep the public origin stable so previously shared links continue to reach the application.

## API

All paths are relative to the Express origin.

| Method and path | Behavior |
| --- | --- |
| `POST /api/links` | Accepts JSON with a required `url` and an optional `alias`. Returns `201 Created` with `code`, `url`, and `shortUrl`. |
| `DELETE /api/links/:code` | Deletes the saved link and returns `204 No Content`. Requires the configured operator token. |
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

To delete a link, start Express with `LINK_DELETE_TOKEN` set and send the same token in the `Authorization` header.

```sh
curl -i -X DELETE -H "Authorization: Bearer ${LINK_DELETE_TOKEN}" http://127.0.0.1:3001/api/links/start-here
```

Deletion returns `401 Unauthorized` for a missing or incorrect token, `400 Bad Request` for an invalid code, and `404 Not Found` for an unknown link or when deletion is disabled.

## Verification

```sh
npm test
npm run build
```

The integration tests launch Express on temporary ports with isolated link stores. They cover creation, redirects, validation, alias conflicts, persistence, and serving a built frontend. To check the browser flow, run both development servers with `npm run dev`, create a link, copy and open it, then reload the frontend to confirm the link appears in recent history.

## Project layout

- `frontend/` contains the React application and Vite configuration.
- `backend/` contains the Express application and JSON persistence.
- `backend/test/` contains the HTTP integration tests.
