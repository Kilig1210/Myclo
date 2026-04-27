# Supabase schema for MyClo

Apply migrations in order so **Auth**, **`profiles`**, **RLS**, **wardrobe**, **chat**, and **Storage** policies match the app and BFF.

## Option A: SQL Editor (Dashboard)

1. Open Supabase Dashboard → SQL → New query.
2. Paste the contents of [`migrations/20260427120000_myclo_auth_profiles_rls.sql`](./migrations/20260427120000_myclo_auth_profiles_rls.sql).
3. Run the script.

## Option B: Supabase CLI

From the repo root (with CLI linked to your project):

```bash
supabase db push
```

## Auth

In **Authentication → Providers**, enable **Email** with password sign-in. Decide whether email confirmation is required for your environment.

Ensure the **`wardrobe-images`** bucket exists if the migration’s `insert into storage.buckets` is not sufficient for your project setup (you can create it in Dashboard → Storage instead).
