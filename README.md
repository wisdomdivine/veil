# Veil

**Zero-trust hybrid AI privacy firewall and browser side panel powered by Firebase AI Logic.**

Veil lets individuals, developers, and teams analyze sensitive leases, medical bills, contracts, and production error logs right inside Chrome without handing raw secrets or personal identifiers to external servers.

## Why Veil

People routinely paste sensitive bills, contracts, customer tickets, and stack traces (containing Stripe keys, JWTs, database URIs, and emails) into cloud AI tools. Veil treats **on-device inference as a security perimeter**:

1. **Local First by Default:** Short documents and restricted sites stay 100% inside Chrome on **Gemini Nano** via Firebase AI Logic (`PREFER_ON_DEVICE` / `ONLY_ON_DEVICE`) with zero network traffic.
2. **Dual-Engine Local Privacy Shield:** Before *any* prompt leaves the browser, an in-memory vault strips both consumer PII (names, emails, phones, SSNs, Luhn-checked payment cards, IBANs, street addresses, DOBs) and developer secrets (API keys, JWTs, database URLs, PEM keys, internal IPs), optionally followed by a fast local Gemini Nano semantic scan for confidential project names or spoken passwords.
3. **Sanitized Cloud Escalation + Tool Calling:** When a document exceeds `local_char_limit` or the user runs a Deep Scan, **Cloud Gemini** (`gemini-3.5-flash-lite` via `ONLY_IN_CLOUD`) only ever sees masked tags (`[PERSON_1]`, `[API_KEY_1]`), calls `report_page_flag` to mark risky lines, and Veil restores real values locally in memory and draws interactive selection frames directly on the open webpage.
4. **Live Team Rules (Firebase Remote Config):** Admins can enforce strict local-only domain lockouts (`strict_local_domains`), push confidential company terms (`org_redaction_terms`), tune `local_char_limit`, switch `cloud_model`, or toggle `cloud_enabled` globally without shipping a new extension build.
5. **Other AI Bridge:** Developers can scrub browser logs or tickets locally with one click before pasting into external coding agents (Claude, Cursor, ChatGPT), then restore real identifiers locally when pasting the agent's reply back.

## Architecture

```mermaid
flowchart LR
    Tab["Active Tab, Selection, Paste, or File"] --> Vault["In-Memory Redaction Vault (PII + Dev Secrets)"]
    Vault --> NanoCheck{"Local Nano Semantic Scrub (Zero Network)"}
    NanoCheck --> Policy{"Remote Config DLP Policy + Local Limit"}
    Policy -->|"Short / Offline / Locked Domain"| LocalAI["Firebase AI Logic: PREFER_ON_DEVICE / ONLY_ON_DEVICE (Gemini Nano)"]
    Policy -->|"Long Doc / Deep Scan / Cloud Allowed"| CloudAI["Firebase AI Logic: ONLY_IN_CLOUD + Function Calling (Masked Tags Only)"]
    LocalAI --> Rehydrate["Local Rehydration + Truthful Source Badge"]
    CloudAI --> Rehydrate
    Rehydrate --> UI["Side Panel Cards + Live Page Selection Cursors + Egress Payload Inspector"]
```

## Demo Video

[![Watch the Veil demo](https://img.youtube.com/vi/IZ-RBblEWt4/maxresdefault.jpg)](https://youtu.be/IZ-RBblEWt4)

> 1 min 20 sec recorded with Chrome DevTools Offline emulation for the on-device segment, Cloud Gemini live for the cloud escalation segment, and Firebase Remote Config governance enforcement.

## Screenshots

<table>
<tr>
<td align="center" width="50%">
<img src="docs/screenshots/01_welcome.png" width="300" alt="Welcome modal"><br>
<sub>Welcome modal on first open</sub>
</td>
<td align="center" width="50%">
<img src="docs/screenshots/02_tour.png" width="300" alt="Guided tour spotlight card"><br>
<sub>Guided tour spotlight card</sub>
</td>
</tr>
<tr>
<td align="center" width="50%">
<img src="docs/screenshots/03_offline.png" width="300" alt="On-device result with nothing sent badge"><br>
<sub>On-device result — nothing sent to the cloud</sub>
</td>
<td align="center" width="50%">
<img src="docs/screenshots/04_cloud.png" width="300" alt="Cloud result with masked payload inspector open"><br>
<sub>Cloud result with masked payload inspector open</sub>
</td>
</tr>
<tr>
<td align="center" width="50%">
<img src="docs/screenshots/05_other_ai.png" width="300" alt="Other AI bridge with 13 private items hidden"><br>
<sub>Other AI bridge — 13 private items hidden before pasting</sub>
</td>
<td align="center" width="50%">
<img src="docs/screenshots/06_settings.png" width="300" alt="Settings drawer with live Team rules from Firebase"><br>
<sub>Settings drawer with live Team rules from Firebase</sub>
</td>
</tr>
<tr>
<td align="center" width="50%">
<img src="docs/screenshots/07_local_lock.png" width="300" alt="Local-only enforcement blocking long text from leaving Chrome"><br>
<sub>Local-only governance blocking long text from leaving Chrome</sub>
</td>
<td></td>
</tr>
</table>

## Where Firebase AI Logic Is Called

- **Firebase initialization + App Check + AI Logic backend:** [`src/firebase/index.ts`](src/firebase/index.ts) (`ensureAppCheck(app)` precedes `getAI(app, { backend: new GoogleAIBackend() })`)
- **App Check MV3 debug provider:** [`src/firebase/appcheck.ts`](src/firebase/appcheck.ts) (assigns `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before `initializeAppCheck` with a CSP-safe `CustomProvider`)
- **Remote Config DLP policy engine:** [`src/firebase/remoteConfig.ts`](src/firebase/remoteConfig.ts)
- **Runtime `firebase/ai` calls in [`src/ai/inference.ts`](src/ai/inference.ts):**
  - Lines `1-7`: imports `getGenerativeModel`, `InferenceMode`, and `InferenceSource` from `'firebase/ai'`
  - Lines `88-97`: `warmUpLocalModel` initializes on-device Gemini Nano via `model.initializeDeviceModel(...)`
  - Lines `304-375`: Cloud tool-calling path (`InferenceMode.ONLY_IN_CLOUD` with `report_page_flag` declaration) calling `cloudModel.generateContent(...)` and reading `response.inferenceSource`
  - Lines `381-422`: Hybrid inference path (`InferenceMode.PREFER_ON_DEVICE` / `ONLY_ON_DEVICE`) calling `hybridModel.generateContentStream(...)` / `hybridModel.generateContent(...)` and verifying `response.inferenceSource` (`ON_DEVICE` vs `IN_CLOUD`)

## Privacy Model and Honest Limits

- **In-memory only:** Placeholder maps (`[PERSON_1]` → original text) live only in React component memory during the active session and are never persisted to `chrome.storage`, `localStorage`, or disk.
- **Best-effort local masking:** Regex, Luhn validation, stoplists, and optional local Nano checks catch common PII and developer secrets, but pattern masking is not infallible. Veil includes a collapsible **"See what went to the cloud"** view on every result so users can audit the exact masked payload.
- **Truthful attribution:** Result banners always read `response.inferenceSource` returned by Firebase AI Logic rather than assuming which tier executed.

## Setup & Installation

See [`SETUP.md`](SETUP.md) for step-by-step Firebase Console and Chrome Gemini Nano setup instructions.

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template and fill in your Firebase project keys + App Check debug token
cp .env.example .env.local

# 3. Run unit tests and typecheck
npm test
npm run typecheck

# 4. Build the unpacked Chrome extension into dist/ and release/veil-extension.zip
npm run package
```

### Load Unpacked in Chrome

1. Open `chrome://extensions/` and enable **Developer mode**.
2. Click **Load unpacked** and select `/Users/user/veil/dist` (or extract `release/veil-extension.zip` and select that folder).
3. Pin **Veil** in the Chrome toolbar and click it to open the side panel.

## 3-Minute Demo Script

1. **Problem (0:00 to 0:20):** Show why pasting a hospital bill, lease, or production error log with Stripe keys into cloud chatbots is risky.
2. **Offline On-Device Proof (0:20 to 1:10):** Go offline (system Wi-Fi off or Chrome DevTools Offline), load the **Short home lease** or **Server error log with keys**, click **Check safely**, show the green **Checked on your device** banner, work trace, findings, and **"Nothing was sent"** inspector.
3. **Sanitized Cloud Escalation + Live Page Cursors (1:10 to 2:10):** Go back online, open **Long work contract** (or run **Deep scan** on a test page), show the amber **Checked with cloud help** banner, open **"See what went to the cloud"** to verify `[PERSON_1]`, `[IBAN_1]`, and `[API_KEY_1]` placeholders, and click **Show on page** to drop the live cursor marker on the clause.
4. **Remote Config Governance & Local Lockdown (2:10 to 2:45):** Refresh **Team rules** / toggle **Stay on this device only** and show Veil refusing to send long text to the cloud.
5. **Close (2:45 to 3:00):** Summarize the zero-trust hybrid architecture and **Other AI** safe-copy bridge.

## License

Apache License 2.0 — see [`LICENSE`](LICENSE).
