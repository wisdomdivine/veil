# Veil — Devpost Submission Copy (#BuildHybridAI 2026)

**Platform:** Web (Chrome)

## About the Project

### What Veil Does
Veil is a zero-trust Chrome side panel extension that explains confusing contracts, hospital bills, and production incident logs without exposing personal identifiers or credentials to external servers. Users can check the active browser tab, selected text, pasted documents, or dropped text files, or scrub browser context before copying it into external coding assistants.

### Quality of the Idea
Most hybrid AI apps treat on-device models solely as a cost-saving or offline fallback. Veil turns **hybrid inference into a privacy boundary**. Short documents and sensitive domains run completely locally inside Chrome on Gemini Nano. When a long agreement or technical log requires cloud intelligence or structured tool calling, an in-memory privacy shield strips personal names, SSNs, Luhn-verified cards, IBANs, API keys, JWTs, and database credentials first, sends only masked placeholders to Cloud Gemini, and restores the real details locally inside the browser.

### Technological Implementation
Veil uses the **Firebase AI Logic Web SDK** (`firebase/ai`) across two deliberate inference stages in `src/ai/inference.ts`:
- **On-device tier (`PREFER_ON_DEVICE` / `ONLY_ON_DEVICE`):** Powered by Chrome's built-in Gemini Nano (`LanguageModel`), running full explanations offline and optionally performing a fast zero-egress semantic scrub before any cloud escalation. Every response verifies `result.response.inferenceSource` (`ON_DEVICE` vs `IN_CLOUD`) to render an honest badge and work trace.
- **Cloud tier (`ONLY_IN_CLOUD` with Function Calling):** Overcomes local context limits by sending strictly masked text to `gemini-3.5-flash-lite` with a `report_page_flag` tool declaration so Cloud Gemini identifies exact high-risk quotes that Veil highlights directly on the live webpage DOM.
- **Firebase App Check:** Initialized before AI Logic with a debug token and a Content Security Policy safe `CustomProvider` tailored for Manifest V3 Chrome extensions.
- **Firebase Remote Config:** Acts as a live team governance policy controlling `local_char_limit`, `cloud_model`, a `cloud_enabled` kill switch, `strict_local_domains` (forcing sensitive sites such as banking or cloud consoles to stay strictly on-device), and `org_redaction_terms`.

### Design and Completeness
Built with Vite, React, TypeScript, Inter Variable, Hugeicons, expressive bot states, and live page cursor markers, Veil pairs an airy minimal UI with transparent safety controls: a step-by-step work trace, hidden-entity breakdown, collapsible **"See what went to the cloud"** payload viewer, local-only enforcement toggle, and a two-way **Other AI** safe-copy and restore bridge.

### Potential Impact
Veil solves an everyday problem for consumers reviewing leases and medical bills and an urgent compliance bottleneck for engineering and operations teams blocked by Shadow AI concerns.
