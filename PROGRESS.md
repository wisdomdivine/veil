# Veil — Build Progress

## Current Status: M0 through M4 Code, Tests, Build, Zip, and Docs Complete

### Completed
- [x] **M0–M4:** Built extension, redaction vault, Firebase AI Logic hybrid + Function Calling router, App Check debug provider, Remote Config DLP policy, custom UI/walkthrough/brand suite, tests, build, and docs.
- [x] **Firebase Console Setup:** Provisioned `veil-hybrid-ai-ed0c8`, AI Logic (Gemini Developer API), App Check debug token (enforced), and published all 5 Remote Config parameters.
- [x] **Live Chrome Verification:** Verified Walkthrough tour, Remote Config (`Live from Firebase` 200), On-Device Gemini Nano, Cloud fallback + `report_page_flag` Function Calling (200) + masking/rehydration, Local-only lock, Other AI bridge, and clean console/network.

### Remaining (Manual Recording & Devpost Submission)
- [ ] Click Reload on Veil in `chrome://extensions/` and verify `This page` + `Show on page` cursor markers on a live tab + Wi-Fi OFF demo run.
- [ ] Record <= 3:00 demo video, upload to YouTube (Public), prepare clean release zip without `.env.local` if publishing on GitHub Releases, and submit on Devpost.
