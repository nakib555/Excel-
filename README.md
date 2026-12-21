<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1uC92CVGmUP9rUiSuZEx2KIsv6Sme0nCf

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Developer Tooling, Audits & MCP Servers

This workspace includes local audit tooling and Model Context Protocol (MCP) server configurations:

- **Accessibility (`axe-core`)**: `npm run audit:a11y` scans desktop (`1440x900`) and mobile (`390x844`) viewports across Light, Dark, and Halloween themes, writing results to `.audit-reports/axe-report.json`.
- **Performance, Accessibility, Best Practices & SEO (`lighthouse`)**: `npm run audit:lighthouse` generates desktop and mobile Lighthouse JSON/HTML reports in `.audit-reports/`.
- **Chrome DevTools MCP (`chrome-devtools-mcp`) & Playwright MCP (`@playwright/mcp`)**: Pre-configured in `.mcp.json` for Cursor, VS Code Copilot, Claude Code, and Gemini CLI, with cross-environment scripts `npm run mcp:devtools` and `npm run mcp:playwright`.
- **Unit Tests**: `npm test` runs all deterministic spreadsheet and worker tests under `utils/*.test.ts`.

