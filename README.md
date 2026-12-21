# HISAB AI Calculator

HISAB AI is a free, responsive Hindi/English calculator PWA with voice math, daily income-expense records, history, backup/restore and an optional server-side AI chat.

## Run locally

Use Node.js 18 or newer:

```sh
npm start
```

Open `http://localhost:8787`.

## Deployment

The app uses a dependency-free Node server and optional OpenAI-compatible AI proxy. See [DEPLOYMENT.md](DEPLOYMENT.md) for local setup, privacy, PWA and Render instructions.

For live AI, set `OPENAI_API_KEY` in the hosting platform's secret environment only. Do not commit the key or place it in browser code.
