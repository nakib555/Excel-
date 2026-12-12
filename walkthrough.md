# Verification Walkthrough

# Security Summary

1. **AI Proxy Request Validation, Security Headers & Sanitized Errors (`/server.ts`, `/worker.ts`)**:
   - Enforced an 8,000-character maximum prompt length on `/api/ai` in addition to the existing non-empty check and 2 MB body limit, returning HTTP 400 on invalid payloads.
   - Added baseline security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cache-Control: no-store` on `/api/ai`) while omitting `X-Frame-Options` so embedded preview framing works cleanly.
   - Replaced raw upstream error forwarding on HTTP 500 responses with sanitized generic error messages while keeping server-side diagnostics in server logs.

2. **Safe Spreadsheet Hyperlink Protocol Allowlisting (`/components/Grid.tsx`, `/components/Cell.tsx`, `/app/handlers/cell.handlers.ts`)**:
   - Upgraded hyperlink parsing to validate constructed `URL` instances against an explicit protocol allowlist (`http:`, `https:`, and `mailto:` only).
   - Untrusted or dangerous schemes (such as `javascript:` or `data:`) are rejected instead of being rendered as clickable anchors or blindly prefixed with `https://`.

3. **Spreadsheet Import Safeguards (`/utils/xlsx.ts`)**:
   - Added client-side import boundary guards (`validateXlsxImportFile`, `sanitizeImportedSheetName`) checking extension allowlists (`.xlsx`, `.xls`, `.ods`), non-empty files, and a 10 MB size ceiling.
   - Configured `XLSX.read` with `cellHTML: false`, `cellStyles: false`, and `sheetStubs: false`, skipped dangerous prototype-pollution sheet names (`__proto__`, `constructor`, `prototype`), stored parsed sheet maps cleanly (`Object.create(null)` + `Object.defineProperty`), and capped parsed dimensions to 5,000 rows × 100 columns.
   - Residual dependency note: `xlsx@0.18.5` carries upstream advisory items with no patch release on npm; replacing the Excel parser library was outside scope, so import validation, dimension bounding, and key filtering reduce exposure.

## PoC Verification

- **Automated Unit & Security Guard Suite**: `npx tsx --test utils/*.test.ts` verifies safe URL/XLSX sheet validation (`__proto__`, unsupported extension, oversized workbook), formula shifting invariants, Excel regression formulas (`LINEST`, `LOGEST`, `OFFSET`, `XLOOKUP`, `INDIRECT`), and HyperFormula lifecycle sync.
- **Static & Production Build Verification**: Verified via `lint_applet` and `compile_applet`, followed by live server startup on port 3000.
- **Browser End-to-End Verification**: Automated headless Playwright verification across desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`) confirms live UI flows, mobile bottom bar & editor behavior, live cell mirroring, sticky column header visibility, zero console errors, and zero uncaught page errors after a 10-second idle wait.
