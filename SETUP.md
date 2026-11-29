# Veil — Manual Setup Guide (Do These in Parallel)

While the codebase is being built, complete these steps in **Chrome** and the **Firebase Console**. Everything below maps directly to `.env.local` and the `#BuildHybridAI 2026` submission requirements.

---

## Step 1 — Verify Gemini Nano in Chrome (Do This First)

Good news from checking your Mac:
- Chrome **158.0.8127.37** is installed.
- Gemini Nano weights (`~/Library/Application Support/Google/Chrome/OptGuideOnDeviceModel/2025.8.8.1141/weights.bin`, 4.0 GB) already exist on disk.
- **Warning:** Your Mac currently has **~5.2 GiB free disk space** (`5.6 GB` APFS container free). Chrome normally enforces ~22 GB free space to download/update Gemini Nano models, and you will also need space for `npm install`, builds, and recording your 3-minute demo video.

### Check if Nano works right now
1. Open **Google Chrome**.
2. Open DevTools Console on any normal tab (`Cmd + Option + J`) and run:
   ```js
   await LanguageModel.availability()
   ```
   - If it returns `"available"` (or `"readily"`), **Gemini Nano is ready right now** — you do not need to re-download it.
   - If it returns `"downloadable"` or `"downloading"`, free up ~20 GB of disk space if stalled, then trigger a warm-up in Veil's header chip (**Enable Local Model**) or visit `chrome://on-device-internals`.
   - If it returns `"unavailable"`:
     1. Open `chrome://flags/#optimization-guide-on-device-model` and set it to **Enabled BypassPerfRequirement**.
     2. Open `chrome://flags/#prompt-api-for-gemini-nano` and set it to **Enabled**.
     3. Click **Relaunch** at the bottom right.
     4. Open `chrome://on-device-internals` → **Model Status** tab to confirm status and model version, and check `chrome://components` → **Optimization Guide On Device Model** → **Check for update**.
     5. Re-run `await LanguageModel.availability()` in DevTools Console.

---

## Step 2 — Create Firebase Project & Register Web App

1. Open the [Firebase Console](https://console.firebase.google.com/) signed in as `wisdomdivine3d@gmail.com`.
2. Click **Add project** (e.g., `veil-hybrid-ai`). Google Analytics is optional (off is fine).
3. On the Project Overview page, click the **Web (`</>`)** icon to register a web app:
   - App nickname: `Veil Chrome Extension`
   - Leave **Firebase Hosting** unchecked.
   - Click **Register app**.
4. Copy the `firebaseConfig` values into `/Users/user/veil/.env.local` (copy `.env.example` to `.env.local` first):
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`

---

## Step 3 — Enable Firebase AI Logic (Gemini Developer API)

1. In the left sidebar of your Firebase project, go to **Build → AI Logic** (or search "AI Logic" in the console search bar).
2. Click **Get started**.
3. Choose **Gemini Developer API** (Free tier — no Vertex AI billing required).
4. Click through **Enable** until the AI Logic dashboard shows Gemini Developer API as active.

---

## Step 4 — Set Up Firebase App Check & Debug Token

Firebase AI Logic requires App Check. Because Chrome MV3 extensions run on `chrome-extension://` and forbid remote reCAPTCHA scripts under strict CSP, Veil uses `self.FIREBASE_APPCHECK_DEBUG_TOKEN` paired with a CSP-safe `CustomProvider` (debug tokens are explicitly accepted for `#BuildHybridAI 2026`).

1. In the Firebase Console left sidebar, go to **Build → App Check**.
2. Click **Get started** (if prompted), then open the **Apps** tab.
3. Find your **Veil Chrome Extension** web app in the list.
   - If the console asks you to register an attestation provider first before allowing debug tokens, select **reCAPTCHA v3** or **reCAPTCHA Enterprise**, enter any placeholder site key (e.g. `6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI` or your own site key — Veil never loads reCAPTCHA at runtime because the debug token bypasses it), and save.
4. Click the **three dots (`⋮`)** on the right side of your web app row → **Manage debug tokens**.
5. Click **Add debug token**:
   - Name: `Veil Local Dev & Demo`
   - Click **Generate** (or paste a generated UUID v4) and **Save**.
6. Copy that exact UUID into `.env.local` as:
   ```env
   VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=<your-uuid-here>
   ```
7. Under **App Check → APIs**, confirm **Firebase AI Logic** is listed (or click **Enforce** if shown for Firebase AI Logic).

> **Note for release submission:** Decide before final packaging whether to bake a disposable debug token into the release `.zip` (so judges can test Cloud fallback immediately, then revoke the token after judging) or keep it out and document setup in `README.md`. Never commit `.env.local` to GitHub.

---

## Step 5 — Configure Firebase Remote Config (DLP Policy Engine)

Veil uses Remote Config as a live **Enterprise AI Governance & DLP Policy**.

1. In the Firebase Console left sidebar, go to **Run → Remote Config** (or **Build → Remote Config**).
2. Click **Create configuration** and add these **5 parameters**:

| Parameter Key | Data Type | Default Value | Purpose |
| :--- | :--- | :--- | :--- |
| `local_char_limit` | Number | `6000` | Redacted character limit above which Veil routes directly to Cloud |
| `cloud_model` | String | `gemini-3.5-flash-lite` | Cloud Gemini model ID (`gemini-3.5-flash-lite` or `gemini-3.8-flash`, both Free Tier) |
| `cloud_enabled` | Boolean | `true` | Org-wide kill switch for cloud inference |
| `strict_local_domains` | String | `console.aws.amazon.com,dashboard.stripe.com,chase.com,bankofamerica.com,mychart,ehr` | Comma-separated hostnames/substrings locked to `ONLY_ON_DEVICE` |
| `org_redaction_terms` | String | `` (empty string) | Org-wide confidential terms/codenames to redact before any inference |

3. Click **Save**, then click the blue **Publish changes** button at the top right.

---

## Step 6 — Load the Built Extension in Chrome

Once `npm run build` succeeds (after M0/M1):
1. Open `chrome://extensions/`.
2. Toggle **Developer mode** ON (top right).
3. Click **Load unpacked** and select `/Users/user/veil/dist`.
4. Pin **Veil** in the Chrome toolbar and click its icon to open the side panel.
5. After updating `.env.local`, always re-run `npm run build` and click the **Reload (`↻`)** icon on Veil in `chrome://extensions/`.
