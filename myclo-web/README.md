# MyClo MVP Starter

MyClo has been converted from a static blueprint into a runnable **MVP project skeleton**.

## Current scope

- Five business tabs: `换衣 / 推荐 / 衣柜 / 商城 / 分享`
- Mock-backed domain data for wardrobe, avatar, outfits, and KPI cards
- Supabase client bootstrap (`@supabase/supabase-js`) with environment detection
- Ready-to-extend structure for moving from mock data to real backend APIs

## Project structure

- `src/App.tsx`: MVP shell and tab workflows
- `src/data/mock.ts`: temporary mock data source
- `src/types.ts`: domain types
- `src/lib/supabase.ts`: Supabase client entry
- `.env.example`: required environment variables

## Quick start

```bash
npm install --registry=https://registry.npmjs.org
npm run dev
```

## Connect Supabase and BFF

1. Copy `.env.example` to `.env`
2. Fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_BFF_BASE_URL` (same as Expo `EXPO_PUBLIC_BFF_BASE_URL`, e.g. `http://localhost:8787`)
3. Apply database migration from [`../supabase/migrations/`](../supabase/migrations/) (see [`../supabase/README.md`](../supabase/README.md))
4. Restart `npm run dev`

You will see a **login/register** screen first; after sign-in, the preview shell loads. Use **我的** to edit **`profiles`** and **退出登录**.
