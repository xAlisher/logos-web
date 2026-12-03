# Architecture

How `apps/api` handles its two public routes: the funnel submission at
`POST /api/public/afform-submit`, with the order its checks run in, the Notion
and n8n writers, CORS and the env vars behind them, and the
[Node Programme signup](#node-programme-signup). The forms and the Notion schema
are in [docs/funnel/README.md](../../../docs/funnel/README.md); this page stops
at the endpoints. The app is a Next.js 16 route handler with no pages and no
database, and the dev server listens on port 3003. It needs Node 24 and pnpm
11.1, like the rest of the repo.

## Layout

```
apps/api/
├── src/
│   ├── app/api/public/afform-submit/
│   │   ├── route.ts              # validation, captcha, calls the writers
│   │   └── __tests__/route.test.ts
│   ├── app/api/public/node-programme-signup/
│   │   ├── route.ts              # origin, email, captcha, Ghost subscribe
│   │   └── __tests__/route.test.ts
│   ├── lib/
│   │   ├── hcaptcha.ts             # site keys, token verification, client IP
│   │   ├── intake-submit-flags.ts  # FUNNEL_INTAKE_NOTION_DISABLED
│   │   ├── node-programme-newsletter.ts  # Ghost member lookup, create, update
│   │   ├── public-cors.ts          # allowed origins for /api/public/*
│   │   ├── notion/                 # property builder, page POST, template blocks
│   │   └── n8n/                    # steward payload and webhook POST
│   └── middleware.ts               # CORS headers and preflight on /api/public/*
├── next.config.mjs
├── vercel.json                     # build command for the Vercel project
└── vitest.config.ts
```

## Request handling

`POST /api/public/afform-submit` handles the funnel forms. In order:

1. Parse the JSON body, reject one that is not an object, and reject a
   `formName` that is not `afformActivistBuilder`,
   `afformActivistLeaderSteward` or `afformCoalitionPartner`.
2. Reject a submission whose `hearAbout` does not resolve to a known option id,
   the same check `buildNotionProperties` uses before writing it. It runs
   whatever `FUNNEL_INTAKE_NOTION_DISABLED` says, so the requirement cannot lapse
   when the Notion write is off.
3. Reject a submission missing a field its form marks required, or whose `email`
   is not plausible. The list comes from `REQUIRED_FIELDS_BY_FORM` in
   `@repo/funnel`, which `apps/web` also builds its form schema from, and the
   `400` names the offending `fields`. Only `skills` may be an array; every
   other required answer must be a string. `country` must be a
   `COUNTRY_OPTIONS` id and `skills` must hold at least one `SKILLS_OPTIONS` id,
   so a scripted POST cannot write a row with an empty Country or Skills.
4. Verify the hCaptcha token once, with a five-second timeout: a missing token
   is a `400`, a failed check a `403`. The check sends the form's
   `captchaSitekey` (or the first key of `HCAPTCHA_SITEKEYS` when the form sends
   none), which must be listed in `HCAPTCHA_SITEKEYS`. The `hostname` hCaptcha
   returns is not checked: it comes from the browser, and hCaptcha reports only
   `vercel.app` for the web previews. A
   missing or blank `HCAPTCHA_SECRET` returns `503` before any write in Vercel
   Preview, Vercel Production and other production runs. Local development and
   tests can omit the secret to skip verification.
5. Write the Notion page, unless `FUNNEL_INTAKE_NOTION_DISABLED` is truthy. A
   Notion failure is logged and answered with a generic `502`, before anything
   reaches n8n, so a retry cannot leave a duplicate n8n row.
6. Forward the steward application (`afformActivistLeaderSteward`) to the
   n8n/Baserow webhook with a five-second timeout, then answer `201`.
   Best-effort: a failure or timeout is logged and the request still succeeds.
   This limit also applies while reading the webhook response.

The handler drops a `fields` key from the body before it does anything else, so
a client that sends one cannot push it into the Notion or n8n payloads.

The keys `buildN8nPayload` forwards are listed in the funnel doc's
[steward webhook payload](../../../docs/funnel/README.md#steward-webhook-payload).

### Notion write

`submitToNotion` in `src/lib/notion/submit.ts` does four things:

1. Read `NOTION_API_TOKEN` and `NOTION_DB_ID`, returning `{ ok: false }` if
   either is missing.
2. Find the data source. `NOTION_DATA_SOURCE_ID` wins when set; otherwise a
   `GET /v1/databases/{id}` uses the database's only data source, and fails when
   there is none or more than one.
3. Build the properties with `buildNotionProperties`. The property table is in
   the funnel doc. Skill, country, chat service and hear-about ids resolve only
   when they are known ids in the `@repo/funnel` maps; unknown ids are dropped
   instead of written raw, because Notion creates a new multi-select option for
   any name it receives and staff read the rich-text columns.
4. `POST /v1/pages` with `parent.data_source_id`, the properties and the blocks
   from `src/lib/notion/evaluation-template.ts`. Every request sends
   `Notion-Version: 2026-03-11` and times out after ten seconds.

Empty optional properties are left out, so rows stay sparse. Text is clipped to
2000 characters, Notion's limit for one rich-text element.

### CORS

`src/middleware.ts` matches `/api/public/:path*`, answers `OPTIONS` with a `204`
and adds the CORS headers to every response. Whether an origin is allowed is
decided only in `src/lib/public-cors.ts`: `https://logos.co` and
`https://dev.logos.co` on every deployment, plus `http://localhost:<port>` and
`https://logos-co-web*.vercel.app` when the deployment is not production, plus
anything listed in `CORS_ALLOWED_ORIGINS`. Production means
`VERCEL_ENV=production`, or `NODE_ENV=production` for a local `next start`. A
disallowed origin gets no `Access-Control-Allow-Origin` at all, because
`next.config.mjs` sets no headers of its own.

## Environment variables

[`apps/api/.env.example`](../.env.example) holds the same list with comments.

| Variable                           | Purpose                                                               |
| ---------------------------------- | --------------------------------------------------------------------- |
| `HCAPTCHA_SECRET`                  | Secret used to verify tokens on both routes; required in deployments  |
| `HCAPTCHA_SITEKEYS`                | Accepted site keys, comma separated; defaults to the production key   |
| `LOGOS_ADMIN_API_KEY`              | Ghost integration key for the Node Programme signup; server-only      |
| `NOTION_API_TOKEN`, `NOTION_DB_ID` | Notion intake target                                                  |
| `NOTION_DATA_SOURCE_ID`            | Pins writes when the database holds multiple data sources             |
| `FUNNEL_INTAKE_NOTION_DISABLED`    | Skip the Notion write                                                 |
| `N8N_STEWARD_WEBHOOK_TOKEN`        | `X-Webhook-Token` for the steward webhook; unset = forward skipped    |
| `CORS_ALLOWED_ORIGINS`             | Extra comma-separated origins for `/api/public/*`                     |

## Node Programme signup

[`POST /api/public/node-programme-signup`](../src/app/api/public/node-programme-signup/route.ts) verifies hCaptcha and subscribes the given email to the Node Programme Sign-ups newsletter in Ghost. Set `LOGOS_ADMIN_API_KEY` as a server-only Secret on `logos-web-api`, never on the web project. Reuse its `HCAPTCHA_SECRET` and `HCAPTCHA_SITEKEYS` settings. Add the exact web preview origin to `CORS_ALLOWED_ORIGINS` on the matching API preview branch. The configured site origins can call the endpoint without a CORS override.

The handler runs its checks in this order:

1. Reject an origin that `isNodeProgrammeOriginAllowed` in `src/lib/public-cors.ts` does not accept with a `403`, before any outbound call. It accepts the site origins and anything in `CORS_ALLOWED_ORIGINS`, but not the localhost and `logos-co-web*.vercel.app` patterns the funnel route accepts outside production.
2. Reject a body that is not a JSON object, and an `email` that is longer than 254 characters or not plausible, with a `400`.
3. Answer `503` when `LOGOS_ADMIN_API_KEY` or `HCAPTCHA_SECRET` is missing or blank. Unlike the funnel route, local development cannot skip the captcha by leaving the secret out.
4. Require string `captchaToken` and `captchaSitekey` fields, with the site key listed in `HCAPTCHA_SITEKEYS`, and verify the token once through `src/lib/hcaptcha.ts`. Any failure is a `403`.
5. Subscribe the email in Ghost and answer `200` with `{ "success": true }`. A Ghost failure is answered with a `502`.

`subscribeToNodeProgramme` in `src/lib/node-programme-newsletter.ts` calls the Ghost Admin members API at `https://news.logos.co/ghost/api/admin/members/`. It signs a short-lived JWT from `LOGOS_ADMIN_API_KEY`, which must have the form `<id>:<64 hex characters>`, and every request times out after eight seconds. It looks the member up by email first:

- A new address gets a member with only the Node Programme newsletter and the note `Source: Node programme`. If the create returns `422`, it looks the member up again, since another submission may have created the address since the first lookup, and updates the member it finds. When that second lookup finds nobody, the signup fails.
- An existing member keeps its other newsletters: the update adds the Node Programme newsletter and appends the source note when either is missing, and skips the update when both are already there.

## Checks

    pnpm --filter api test
    pnpm --filter api lint
    pnpm --filter api check-types

ESLint comes from `@repo/config/eslint/next` and TypeScript from the shared base
in `packages/config/typescript`, the same as `apps/web`. Vitest runs in a node
environment and mocks the outbound side: `fetch` in the lib tests and the
Node Programme route test, and the two writers in the funnel route test. The
suites cover request handling, the Notion property mapping, the n8n payload,
the env flag, the CORS allowlist and the Node Programme signup's origin check,
captcha check and Ghost create and update calls.
