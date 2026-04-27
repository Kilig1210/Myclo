# MyClo iPhone App (Expo)

## 1) Install and run

```bash
cd /Users/starry/Desktop/Myclo/myclo-app
npm install --registry=https://registry.npmjs.org
cp .env.example .env
npm run ios
```

You can also run `npm run start` and scan with Expo Go.

## 2) Environment variables

Set values in `.env`:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_BFF_BASE_URL`

## 3) Implemented MVP capabilities

- Email/password login and persisted session (Supabase Auth)
- **我的**：个人资料（`profiles`）与示例指标；语音助手通过菜单打开并调用 BFF `/chat`（携带 JWT）
- iPhone-style UI shell with tab modules
- Wardrobe import via camera and gallery (`wardrobe_items` scoped to `auth.uid()`)
- Upload to Supabase Storage + metadata insert when configured

## 4) Supabase setup

Run the SQL migration from the repo (profiles, RLS, wardrobe, chat, storage policies):

- [`../supabase/migrations/20260427120000_myclo_auth_profiles_rls.sql`](../supabase/migrations/20260427120000_myclo_auth_profiles_rls.sql)

See [`../supabase/README.md`](../supabase/README.md) for Dashboard vs CLI steps. Enable **Email + password** auth in Supabase. Ensure Storage bucket **`wardrobe-images`** exists for photo imports.
