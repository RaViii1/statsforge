This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## LoL Stats Pipeline

### Architecture
- `lib/riot/` — low-level Riot API client (`client.ts` fetch helper + `rateLimiter.ts`, 20 req/s). **No `api/` subfolder here.**
- `lib/lol/riot/` — programmatic wrappers over Riot endpoints (`account`, `match`, `summoner`, `league`). Used by services/ingest/scripts only; these are **not** HTTP routes.
- `lib/lol/service/` — domain logic (`player.ts` getOrCreatePlayer, `cache.ts`).
- `lib/lol/ingest/` — match ingestion (`fetch-matches.ts` fetchAndIngestForPuuid, `match-persist.ts` persistMatch).
- `lib/lol/aggregation/` — champion stats/matchups/builds aggregation (`aggregate.ts`, `matchup.ts`, `builds.ts`).
- `app/api/lol/` — Next.js HTTP route layer (the public API). Single source of truth for endpoints.
- `scripts/lol/` — CLI jobs (`ingest.ts`, `ingest-sample.ts`, `aggregate.ts`).
- `supabase/migrations/` — partitioned schema (run `0001_lol_schema.sql` first).

### Required env vars (`.env`)
```
RIOT_API_KEY=...
NEXT_PUBLIC_SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
DATABASE_URL=...
```

### How to use

**1. Set up the database**
Apply the migration in `supabase/migrations/0001_lol_schema.sql` to your Supabase project (partitioned tables + `lol_ensure_partition` helper).

**2. Ingest a player's match history**
HTTP route:
```
GET /api/lol/players/[puuid]/ingest?server=na1&count=20&start=0
POST /api/lol/matches/[server]/[puuid]/ingest  { "count": 20, "start": 0 }
```
Or via code:
```ts
import { fetchAndIngestForPuuid } from '@/lib/lol/ingest/fetch-matches';
const res = await fetchAndIngestForPuuid('na1', puuid, 20, 0);
```

**3. Resolve a Riot ID + ingest in one call**
```
GET /api/lol/profile/[server]/[username]/[tagline]/full?matches=50
```

**4. Run aggregation (recompute champion stats/matchups/builds)**
HTTP route:
```
POST /api/lol/stats/aggregate
```
CLI:
```
npx tsx scripts/lol/aggregate.ts
```

**5. CLI backfill / seed ingestion**
```
npx tsx scripts/lol/ingest.ts
npx tsx scripts/lol/ingest-sample.ts
```

### Rate limits
The client uses a token-bucket limiter (`lib/riot/rateLimiter.ts`) set to 20 req/s. Do not parallelize ingestion across many players without respecting Riot's limits, or you'll hit 429s.

### Key point
`app/api/lol/` is the only HTTP API layer. `lib/riot/` and `lib/lol/riot/` are client libraries — do not add another `api/` folder under `lib/riot/`.
