# HISAB AI — Product Requirements

## Core experience
1. The app must open directly into a working voice-calculator view with no account, signup, or payment wall.
2. Users must be able to calculate arithmetic, decimals, percentage, and square root with touch buttons and keyboard input.
3. Hindi and English digit-based math phrases are the supported, tested voice-calculation languages. Other speech locales may be selected for browser recognition and text-to-speech, but their math parsing is unverified and must not be advertised as supported.
4. The app must show the recognized phrase, expression, and answer, and optionally speak the answer aloud with clearly labeled Voice ON/OFF, replay, test, and volume controls. A user tap must provide a reliable speech-output path even when automatic speech after recognition is blocked by the browser.

## Daily hisaab
5. Users must be able to add income or expense records with amount, description, and date.
6. The app must show income, expense, balance, and savings percentage for all records and for today/week/month filters.
7. Users must be able to delete individual records or clear all records after confirmation.

## History and data ownership
8. Each successful calculation must appear in history with expression, result, timestamp, and individual/full delete controls.
9. All user data must be stored locally in the browser by default and the UI must explain that clearing browser data can remove it.
10. Users must be able to export a JSON backup and restore a validated backup without corrupting the existing state. Restore must require confirmation and refresh the visible app state.

## PWA and quality
11. The app must be responsive on mobile and desktop, support light/dark theme persistence, and offer install/share actions where the browser supports them. The same PWA must be usable on iPhone/iPad Safari through the website and Add to Home Screen; Android APK remains Android-only. Voice support depends on browser implementation, permission and connection.
12. Service-worker caching must include all local app assets and use a versioned cache so updates are not silently stuck.
13. The app must provide useful empty states, validation feedback, keyboard focus styles, and graceful fallbacks when speech or sharing APIs are unavailable.
14. The More view must expose a visible direct Android APK download when an installable APK is part of the delivered app, in addition to the browser install action.
15. Static checks, targeted logic tests, and an HTTP smoke test must pass before delivery.

## Explicit scope boundary
This version is offline-first and local-only. It does not invent cloud sync, multi-user accounts, payment processing, or financial advice features without a separate product request.
