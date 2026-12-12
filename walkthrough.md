# Security Summary

1. **AI Proxy Request Validation, Origin Guards, Security Headers & Sanitized Errors (`/server.ts`, `/worker.ts`)**:
   - Enforced an 8,000-character maximum prompt length on `/api/ai` in addition to non-empty validation, strict JSON parsing, and a 2 MB request body limit, returning HTTP 400/413 on invalid or oversized payloads.
   - Kept Gemini credentials strictly server-side (`process.env.GEMINI_API_KEY` / Worker `env.GEMINI_API_KEY` sent via `x-goog-api-key` header rather than URL query parameters), enforced same-origin checks when an `Origin` header is present, and separated system instructions from untrusted user prompts.
   - Added baseline security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cache-Control: no-store` on `/api/ai`) while omitting `X-Frame-Options` so embedded preview framing works cleanly.
   - Replaced raw upstream error forwarding with sanitized generic error messages while keeping server-side diagnostics in server logs, and ensured unknown `/api/*` routes return JSON `404` instead of falling through to SPA HTML.

2. **Safe Spreadsheet Hyperlink Protocol Allowlisting (`/components/Grid.tsx`, `/components/Cell.tsx`, `/app/handlers/cell.handlers.ts`)**:
   - Upgraded hyperlink parsing to validate constructed `URL` instances against an explicit protocol allowlist (`http:`, `https:`, and `mailto:` only).
   - Untrusted or dangerous schemes (such as `javascript:` or `data:`) are rejected instead of being rendered as clickable anchors or blindly prefixed with `https://`.

3. **Spreadsheet Import Safeguards (`/utils/xlsx.ts`)**:
   - Added client-side import boundary guards (`validateXlsxImportFile`, `sanitizeImportedSheetName`) checking extension allowlists (`.xlsx`, `.xls`, `.ods`), non-empty files, and a 10 MB size ceiling.
   - Configured `XLSX.read` with `cellHTML: false`, `cellStyles: false`, and `sheetStubs: false`, skipped dangerous prototype-pollution sheet names (`__proto__`, `constructor`, `prototype`), stored parsed sheet maps cleanly (`Object.create(null)` + `Object.defineProperty`), and capped parsed dimensions to 5,000 rows × 100 columns.
   - Residual dependency note: `xlsx@0.18.5` carries upstream advisory items with no patched release published on npm; import validation, dimension bounding, and key filtering reduce exposure.

## PoC Verification

- **Automated Unit, Formula & Cloudflare Worker Suite**: `npx tsx --test utils/*.test.ts` passed **40/40 tests** covering safe URL/XLSX sheet validation (`__proto__`, unsupported extension, oversized workbook), formula shifting invariants, Excel functions (`LINEST`, `LOGEST`, `OFFSET`, `XLOOKUP`, `INDIRECT`, `LatticeExcelPlugin`), HyperFormula lifecycle sync, and Cloudflare Worker `/api/health`, `/api/ai`, CORS/origin checks, header-based key passing, and SPA fallback behavior.
- **Typecheck, Lint, Build & Cloudflare Dry-Run**: `npx tsc --noEmit` (0 errors), `lint_applet` (`eslint . --quiet`), `compile_applet`, `npx vite build` (11 assets including `dist/_headers`), and `npx wrangler deploy --dry-run` (8.39 KiB / gzip 2.55 KiB) all passed cleanly.
- **Browser End-to-End & 10-Second Post-Wait Console Verification**: Headless Chromium Playwright verification across Desktop (`1440×900`), Tablet (`768×1024`, touch-enabled), and Mobile (`390×844`, touch-enabled) verified zero console errors and zero uncaught page errors both after a 10.5-second idle wait and across all interactive flows (inline editing, Name Box focus handoff -> `Ctrl/Cmd+A`, mobile top-bar + split editor + Pick mode scroll guard + live-edit transition, touch selection handles & floating action bar).
