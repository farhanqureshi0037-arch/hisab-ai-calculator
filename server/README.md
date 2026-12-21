# HISAB AI server

The dependency-free Node server serves the existing PWA and its optional AI endpoints on the same origin. It does not need an API key for calculator, voice math, local records or PWA features.

Run from `HISAB-AI-SOURCE` with Node.js 18 or newer:

```sh
node server/ai-proxy.js
```

Open `http://localhost:8787`. To enable optional AI, configure `OPENAI_API_KEY`, `OPENAI_MODEL`, and optionally `OPENAI_API_BASE` in the hosting secret manager, then restart the service. Never add a real key to `.env.example`, browser JavaScript, or a committed file. The default model is `gpt-4o-mini`; provider pricing and availability can change.

The server limits each client address to 12 chat requests per minute and each provider request to 30 seconds. Behind a trusted reverse proxy, set `TRUST_PROXY=true` so the rate limiter can use the forwarded client address; do not enable this when clients can set `X-Forwarded-For` directly. This in-memory limit is per process, not a substitute for provider spending limits or a durable multi-instance rate limiter.

For production, serve the site over HTTPS and apply provider spending limits, monitoring, retention controls, and any authentication/rate limiting appropriate to a public service. Chat messages are sent to the configured provider and may incur charges. With no key, `/api/ai-status` reports AI as unconfigured and `/api/ai-chat` returns HTTP 503; the client only answers supported local calculations and does not fabricate a generated AI response.
