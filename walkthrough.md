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

- **Automated Unit, Formula & Cloudflare Worker Suite**: `npx --yes tsx --test utils/*.test.ts` passed **53/53 tests** covering safe URL/XLSX sheet validation, formula shifting invariants, Excel functions, post-commit & live formula validation diagnostics (`getPostCommitFormulaNotice`, dangling colon ranges, unknown-function suggestions), Excel-style `1, 2` AutoFill series detection (including currency prefixes and dominant-axis inference), HyperFormula lifecycle sync, and Cloudflare Worker routes.
- **Excel Selection Box AutoFill, Live & Post-Commit Formula Warnings, and Editing Expand Handoff**: Verified across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`) — `1, 2` selection AutoFill drag accurately extends `3, 4, 5, ...` with single-axis lock, dashed preview, and Auto Fill Options; clicking Expand works cleanly during Grid inline edits and FormulaBar edits without dropping draft/cursor/baseline; mobile Expand cleanly yields FormulaBar local edit state so post-commit updates and red cell error indicators (`#DIV/0!`, `#NAME?`) render accurately without overlapping tooltips.
- **Typecheck, Lint, Build, Cloudflare Dry-Run & 10-Second Post-Wait Browser Verification**: `npx tsc --noEmit` (0 errors), `lint_applet` (`eslint . --quiet`), `compile_applet`, `npx vite build`, and `npx wrangler deploy --dry-run` (8.39 KiB / gzip 2.55 KiB) passed cleanly alongside a 10+ second live browser stability & console error check (0 errors).

