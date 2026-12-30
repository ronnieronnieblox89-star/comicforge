# ComicForge AI 1.0

## Run on your laptop
1. Install Node.js 20.12 or newer (nodejs.org).
2. Copy `.env.example` to `.env` and paste your Account ID and API token after the `=` signs.
3. In this folder run `node local.js`, then open http://localhost:3000. No npm install is needed.

Restart the command after editing `.env`. Projects saved on localhost do not carry over to the deployed site.

## Deploy to Vercel
1. Push the folder to GitHub (`.env` is ignored) and import the repository in Vercel, framework "Other".
2. Add `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `APP_PASSWORD` under Project > Settings > Environment Variables, then redeploy.
3. Enter the same password in the app's Settings.

Models: `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (scripts), `@cf/black-forest-labs/flux-2-klein-4b` (art).

## Limits of 1.0
- Character consistency relies on reference images and descriptions; AI can still drift. Up to 4 references per panel.
- Characters described only in text have no reference image, so they vary more. Upload a drawing for better results.
- Projects live in one browser. Export anything important.
- A very slow image request can exceed the 300 second function limit; use Retry.
