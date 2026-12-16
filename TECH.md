# Technical Design

## Architecture

The React and Vite frontend runs on WeaveFox Pages as `annual`. Chapters and share pages use hash routing, so the host does not need rewrite rules. WeaveFox OAuth handles sign-in, and the Agentbase `get-annual-report` function serves reports and manages likes.

## Local Development

```sh
npm install --no-package-lock
npm run dev
npm run typecheck
npm run build
```

Open the Vite URL on `localhost`, not `127.0.0.1`, for OAuth callbacks. The public connection settings in [`src/cloud.ts`](src/cloud.ts) point to production. For a separate deployment, replace them with your own Pages and Agentbase settings. No `.env` is required for the frontend. Keep management credentials and session tokens out of source control.

## API

[`cloud/get-annual-report.mjs`](cloud/get-annual-report.mjs) is deployed with execute access set to `any` so guests can read share pages. The function verifies the caller's session before returning a private report or accepting a like.

| Endpoint | Session | Behavior |
| --- | --- | --- |
| `GET /` | Required | Returns the signed-in user's report. |
| `GET /star?recipient=<WeaveFox ID>` | Optional | Returns the recipient ID and current like count. For signed-in callers, also indicates whether they already voted today and whether this is their own page. |
| `POST /` | Required | Likes the user specified by `recipient` in the JSON body. Returns `409` if the caller already voted that day. |

## Reports and Likes

Report data is currently mocked; likes are persisted. The reporting cutoff is December 25, 2026. To replace the mock, load precomputed report JSON by verified Agentbase account ID and return the [`payloadSchema`](src/report.ts) shape. Set `profile.id` to the account's `$id`, or return `{ "report": null }` when there is no report.

Share links use `#star/<WeaveFox ID>`, taken from `account.get().prefs.userId`. Guests can view a share page without signing in. Selecting the like button prompts sign-in when needed. Canceling OAuth with a valid `state` returns the visitor to the same page without recording a like.

Each account can send one like per Beijing calendar day, including to itself. Each received like adds one unit of raffle weight. The operations team runs the draw on the last workday before Lunar New Year 2027; the application does not select a winner.

## Storage

Restrict direct access to `annual_report_engagement` to administrators. The frontend reads and writes through the function.

| Field | Type | Index | Purpose |
| --- | --- | --- | --- |
| `$id` | System string | Primary key | Derived from the verified account ID and Beijing date for new likes, enforcing one like per account per day. |
| `recipient` | Nullable string, max 36 | Standard | Target key used to count likes. New likes use a stable key derived from the public WeaveFox ID. |
| `weavefox_id` | Nullable string, max 128 | Standard | Maps historical recipient rows to public WeaveFox IDs so old likes are still counted. |

## Deployment

1. Deploy `get-annual-report` to the bound Agentbase project with `node-appwrite@24.0.0` and configure `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, and `APPWRITE_DATABASE_ID` for the function.
2. Run `npm run build` and publish `dist/` to WeaveFox Pages.
