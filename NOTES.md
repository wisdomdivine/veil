# Veil — Engineering Notes & Architectural Decisions

## Hackathon Alignment (#BuildHybridAI 2026)
- **Deadline:** Nov 30, 2026, 11:00pm GMT+1.
- **Core thesis:** Flipping hybrid inference from "cheap offline fallback" into a **Zero-Trust Hybrid AI Firewall & Agentic Browser Copilot** for developers, ops/security teams, and everyday sensitive documents.

## SDK & Model Notes (Verified against Current Docs)
- **Deprecated Model Avoidance:** `gemini-2.5-flash` is deprecated and shuts down **Dec 1, 2026** (one day after submission). Using `gemini-3.5-flash-lite` as the default `cloud_model` in Remote Config (Free Tier, 1M input context, supports Function Calling and Structured Outputs), with `gemini-3.8-flash` also compatible via Remote Config override.
- **Hybrid SDK Configuration:** Current `firebase/ai` uses `getAI(app, { backend: new GoogleAIBackend() })` and `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, inCloudParams: { model }, onDeviceParams: ... })`. Exact TypeScript interfaces from installed `node_modules/firebase/ai` will be verified in M1.
- **Truthful Attribution:** `result.response.inferenceSource` exposes `ON_DEVICE` vs `IN_CLOUD` directly from the SDK, supplemented by deterministic routing telemetry (`ONLY_ON_DEVICE`, `ONLY_IN_CLOUD`, domain policy lock, char limit).
- **App Check in MV3 Chrome Extensions:** Standard reCAPTCHA providers attempt to load remote `recaptcha.net` scripts which violate MV3's strict `script-src 'self'` CSP and fail on `chrome-extension://` origins. Veil sets `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before `initializeAppCheck` and supplies a CSP-safe `CustomProvider` fallback so zero remote scripts are ever injected.
- **MCP / Agentic Positioning:** Chrome extensions cannot run local stdio MCP servers without native host binaries (a non-starter for judges), and Chrome's `navigator.modelContext` (WebMCP) requires experimental browser flags. Instead, Veil uses:
  1. **Cloud Gemini Function Calling** (`ONLY_IN_CLOUD` over strictly locally redacted text) for structured findings + live **in-browser DOM highlighting** (`chrome.scripting.executeScript`).
  2. **Agent / MCP Privacy Bridge** ("Copy Safe Masked Context" + "Decode Agent Reply") powered by the same in-memory `RedactionVault` so devs can safely paste browser logs/errors into Cursor, Claude Code, or MCP tools without leaking credentials or PII.

## Environment Observations (Nov 29, 2026)
- macOS 15.7.3 (Apple M1, 16 GB RAM), Chrome `158.0.8127.37`, Node `v26.8.1`, npm `11.19.0`, Firebase CLI `15.30.1`.
- Existing Gemini Nano weights found at `~/Library/Application Support/Google/Chrome/OptGuideOnDeviceModel/2025.8.8.1141/weights.bin` (4.0 GB).
- Disk free space at project start: `5.2 GiB` (`5.6 GB` container free) — flagged in `SETUP.md` in case Chrome requires ~22 GB free for model updates or demo recording.
