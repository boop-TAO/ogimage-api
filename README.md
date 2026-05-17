# 🔗 OgImage API

> Extract Open Graph metadata from any URL — titles, descriptions, images, and more.

## Quick Start

```bash
# POST
curl -X POST https://ogimage-api.vercel.app/api/og \
  -H "Content-Type: application/json" \
  -d '{"url": "https://github.com"}'

# GET
curl "https://ogimage-api.vercel.app/api/og?url=https://github.com"
```

## Response

```json
{
  "success": true,
  "url": "https://github.com",
  "data": {
    "title": "GitHub",
    "description": "GitHub is where over 150 million developers shape the future of software...",
    "image": "https://github.githubassets.com/assets/github-logo-...",
    "favicon": "https://github.com/favicon.ico",
    "site_name": "GitHub",
    "type": "object",
    "url": "https://github.com"
  }
}
```

## Deploy Your Own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/boop-TAO/ogimage-api)

1. Click the button above
2. Done — your API is live

Or manually:

```bash
git clone https://github.com/boop-TAO/ogimage-api
cd ogimage-api
npm install
vercel deploy
```

## Tech

- Zero dependencies beyond Node.js stdlib (cheerio for robustness, entirely optional)
- Serverless (Vercel Functions)
- No API keys, no database, no state

## License

MIT — © 2026 [boop-TAO](https://github.com/boop-TAO)
