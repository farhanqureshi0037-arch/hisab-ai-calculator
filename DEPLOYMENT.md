# HISAB AI deployment

## Run locally

Use Node.js 18 or newer; no npm dependencies are required.

```sh
cd HISAB-AI-SOURCE
node server/ai-proxy.js
```

Open `http://localhost:8787`. The local calculator, Hindi/English math parsing, history, daily records, backup/restore and PWA assets run without an account or AI key. HTTPS is required in production for service workers and browser microphone access.

## Optional real AI chat

General-purpose AI is optional. Configure `OPENAI_API_KEY` and, if needed, `OPENAI_MODEL` and `OPENAI_API_BASE` in the server host's secret manager, then restart the Node service. Never put the key in `index.html`, `js/`, a public environment variable, or a committed `.env` file. The Node service proxies `/api/ai-status` and `/api/ai-chat` without returning the key to the browser.

AI provider usage and hosting may cost money. A provider can change pricing, limits, or availability; HISAB AI does not promise unlimited free AI usage. Set a provider spending limit and monitor usage. If AI is unconfigured or unavailable, supported local calculations still work and the chat states that no generated AI response was produced.

The server includes a small per-process IP rate limit. For a public deployment, put it behind HTTPS and a trusted reverse proxy. Set `TRUST_PROXY=true` only when the proxy overwrites forwarded-address headers. Multiple server instances need a shared rate limiter; apply any required authentication, abuse monitoring, and retention controls before public launch.

### Render deployment

The included `render.yaml` and `package.json` prepare the source for a Render Node web service:

1. Push `HISAB-AI-SOURCE` as the repository root.
2. In Render, create a **Blueprint** from the repository and select `render.yaml`, or create a **Web Service** with `npm install --omit=dev` as the build command and `npm start` as the start command.
3. In Render's environment settings, add `OPENAI_API_KEY` as a secret value. Never add it to `render.yaml`, GitHub, browser JavaScript, or chat messages.
4. Keep `OPENAI_API_BASE=https://api.openai.com/v1` and set `OPENAI_MODEL` to the exact model enabled for the provider account. Set `TRUST_PROXY=true` for Render's reverse proxy.
5. Deploy, open the HTTPS URL, and verify `/api/ai-status`. It should report `"configured": true` with the model name, but no secret.
6. Set a provider spending limit before public use and monitor provider billing. Render's free plan or provider usage can change or expire; HISAB AI does not promise unlimited free AI usage.

## Data and privacy

History, settings and income/expense records are stored in the browser's local storage. They are not synchronized to the server. Voice recognition may use the browser or operating system speech service, which can transmit audio. When optional AI is configured, chat messages go to the server and its selected provider; consult that provider's data policy. Export backups before clearing browser storage or moving devices.

## PWA and Android

Deploy the static app and `/api/` endpoints on the same HTTPS origin. The service worker caches local app files, not AI API responses. On iPhone/iPad, use Safari's **Share → Add to Home Screen**. Android browsers may offer their own install prompt.

The Android wrapper in `HISAB-AI-ANDROID` currently loads the published website URL. It does not bundle the web source, so rebuilding that wrapper alone will not publish these web changes. After deploying the updated website at the URL configured in `MainActivity.java`, rebuild with an Android SDK and Java version supported by the Gradle wrapper:

```sh
cd HISAB-AI-ANDROID
cp local.properties.example local.properties
# Set sdk.dir in local.properties to the installed Android SDK.
./gradlew assembleDebug
```

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`. A debug APK is for testing, not Play Store distribution; a release APK requires the original signing key and release configuration.

The supplied Android manifest still locks the wrapper to portrait and the original activity requests microphone permission at startup. Those native behaviors and installation on physical Android devices were not validated in this web-focused repair.
