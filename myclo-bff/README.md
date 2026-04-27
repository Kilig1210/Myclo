# MyClo BFF Proxy

## Run locally

```bash
cd /Users/starry/Desktop/Myclo/myclo-bff
npm install --registry=https://registry.npmjs.org
cp .env.example .env
npm run dev
```

Default port: `8787`

## Endpoints

- `GET /health`
- `POST /chat`
- `POST /recognize`

`/chat` expects:

```json
{
  "sessionId": "optional",
  "scene": "interview",
  "message": "今晚约会怎么穿",
  "wardrobe": []
}
```

## Authentication

`POST /chat` requires:

`Authorization: Bearer <supabase_access_token>`

The BFF verifies the JWT with **`SUPABASE_JWT_SECRET`** (Dashboard → Settings → API → JWT Secret) and persists `user_id` on `chat_sessions`.

## Security notes

- Keep `LLM_API_KEY` only on server side
- Never expose `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_JWT_SECRET` to mobile/web clients (only the **anon key** belongs in apps)


`/recognize` expects:

```json
{
  "imageBase64": "...",
  "mimeType": "image/jpeg"
}
```

It also requires `Authorization: Bearer <supabase_access_token>`.
