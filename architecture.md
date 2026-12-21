# HISAB AI — Architecture & Design

## Product shape
HISAB AI is an offline-first progressive web app for quick voice math and everyday money tracking. It is intentionally client-side: calculations, settings, history, and daily records remain in the browser's local storage, so the app works without an account or backend.

## Design direction
- **Design Movement:** Warm utility / expressive fintech: a dependable pocket calculator with a friendly regional voice.
- **Core Principles:** Fast to scan, safe to use, forgiving input, and clear about local-only data.
- **Color Philosophy:** A violet-to-coral gradient gives the app a memorable signature while green/red financial accents communicate income and expense without ambiguity.
- **Layout Paradigm:** A focused single-column mobile workspace with persistent bottom navigation, compact cards, and a dark calculation surface that makes answers feel immediate.
- **Signature Elements:** Gradient app mark, orbiting microphone, and dark result surfaces with high-contrast numeric answers.
- **Interaction Philosophy:** Every action has a visible result, lightweight toast feedback, and a recoverable path through backup/restore.
- **Animation:** Short fade/scale transitions only for navigation, mic listening, splash, and toast feedback; no motion is required to understand a value.
- **Typography System:** Local system UI fonts with optional installed Inter/Noto Sans Devanagari/Arabic fallbacks; this avoids a network font dependency while preserving readable Hindi and Urdu when those fonts exist on the device. Strong 800–900 weight is used for totals and calm 600–700 weight for labels.
- **Brand Essence:** A voice-first hisaab companion for shopkeepers, families, and everyday users who want quick answers without signup. Personality: clear, warm, practical.
- **Brand Voice:** Short Hinglish/Hindi prompts such as “Aaj ka hisaab turant dekhein” and “Backup rakhein, data aapka hai.”
- **Wordmark & Logo:** A rounded calculator mark paired with the HISAB AI wordmark; the mark is reused in the splash, header, favicon, and install icon.
- **Signature Brand Color:** `#6c63ff`, a vivid violet that owns the product's identity without competing with income/expense semantics.

## Technical architecture
- `index.html` contains the app shell, five views, modal sheets, and accessible form controls.
- `js/calculator.js` owns calculator state and safe expression evaluation.
- `js/voice.js` owns browser speech recognition, multilingual parsing, and speech synthesis.
- `js/storage.js` owns versioned localStorage access for settings, calculation history, daily records, and backup import/export normalization.
- `js/app.js` owns navigation, rendering, backup/restore, install prompt, and UI event coordination.
- `sw.js` provides cache-first local assets with a network fallback for the document, avoids caching API responses, and removes only HISAB AI's own old caches.
- `manifest.json`, iOS Apple web-app metadata, and `manus-routes.json` make the app installable and discoverable to the Webdev runtime. iPhone/iPad users use the same website as a Safari PWA via Add to Home Screen; the bundled APK is intentionally Android-only.

## Runtime and delivery
Run `node server/ai-proxy.js` to serve the static PWA and same-origin API endpoints from one Node.js process. The calculator, voice math and local records need no account or API key. Real general-purpose AI is optional and requires a separately configured server-side provider key; provider usage and hosting may cost money.
