<div align="center">

<img src="./public/icon.svg" alt="ELVAUR VANTAGE Emblem" width="76" height="76" />

# ELVAUR — VANTAGE

**A zero-framework, local-first Personal Life OS.**
*Four adaptive operating modes · IndexedDB blob storage · AES-256-GCM Web Crypto Vault · Lazy-loaded Natural Earth World Atlas · Procedural Web Audio Soundscapes · Natural-Language `⌘K` Capture · Real Bank CSV Importer*

<p>
  <a href="https://razzy213.github.io/elvaur-vantage/">
    <img src="https://img.shields.io/badge/Live%20App-Launch%20VANTAGE-b08b4e?style=for-the-badge" alt="Launch Live App" />
  </a>
</p>

<p>
  <a href="https://github.com/Razzy213/elvaur-vantage/actions/workflows/ci.yml">
    <img src="https://github.com/Razzy213/elvaur-vantage/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="https://github.com/Razzy213/elvaur-vantage/actions/workflows/deploy.yml">
    <img src="https://github.com/Razzy213/elvaur-vantage/actions/workflows/deploy.yml/badge.svg" alt="Deploy Pages" />
  </a>
  <img src="https://img.shields.io/badge/TypeScript-5.7%20Strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Runtime%20Dependencies-0-62a47e" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/License-MIT-d1b277" alt="MIT License" />
</p>

<br />

<img src="./docs/screenshots/chamber-dashboard.png" alt="ELVAUR VANTAGE — Chamber Command Dashboard" width="100%" />

</div>

---

## Visual Tour

ELVAUR VANTAGE adapts its entire color system, navigation rail, intelligence layer, and toolset around four deliberate operating states — while keeping 100% of your data local inside your browser.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/command-palette.png" alt="Natural-Language Command Palette" width="100%" />
      <br />
      <strong>⚡ Natural-Language <code>⌘K</code> Quick Capture</strong>
      <br />
      <sub>Type <code>spent 18.50 food organic groceries</code>, <code>task finalize Q4 high tomorrow</code>, or <code>sleep 7.5</code> directly in the Command Palette for instant structured entry.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/recovery-atlas.png" alt="Interactive Natural Earth World Travel Atlas" width="100%" />
      <br />
      <strong>◌ Recovery — Interactive 177-Country Travel Atlas</strong>
      <br />
      <sub>Code-split Natural Earth vector map with drag pan, wheel zoom, click-to-pin destinations, visited country highlights, and three-stage trip planning.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/capital-dashboard.png" alt="Capital Financial Command & 6-Month Cashflow" width="100%" />
      <br />
      <strong>◇ Capital — Cashflow, Budgets &amp; Encrypted Vault</strong>
      <br />
      <sub>Multi-month SVG cashflow breakdown, live category overspend alerts, net worth balance sheet, APR debt payoff math, printable PDF invoices, and an AES-256-GCM document vault.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/capital-csv-importer.png" alt="Real Bank Statement CSV Importer" width="100%" />
      <br />
      <strong>⇄ Real Bank Statement CSV Importer</strong>
      <br />
      <sub>Drop exports from N26, Revolut, Sparkasse, Wise, ING, or generic CSVs — auto-detects delimiters &amp; EU/US decimals, categorizes merchants, and skips duplicate imports.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="./docs/screenshots/ghost-soundscapes.png" alt="Ghost Mode Focus Timer and Procedural Web Audio Soundscapes" width="100%" />
  <br />
  <strong>⌁ Ghost Mode — Deep Focus Channel &amp; Procedural Web Audio Soundscapes</strong>
  <br />
  <sub>Pomodoro focus engine paired with real-time synthesized <em>Deep Brown</em>, <em>Soft Rain</em>, <em>Warm Horizon</em>, and <em>10 Hz Alpha</em> soundscapes (0 KB audio assets) plus live <code>AnalyserNode</code> oscilloscope visualization.</sub>
</p>

---

## Four Modes, One System

| Mode | Palette | Focus | Highlights |
| :--- | :--- | :--- | :--- |
| **◈ Chamber** | Obsidian & Brass | Daily Command | Priority queue, composite Readiness Ring, 7-day Habit Matrix with streak calculation, 3-column Project Kanban, Monthly Calendar, Auto-saving Journal, Screen-time Audit |
| **◌ Recovery** | Deep Plum & Rose | Rest & Exploration | Lazy-loaded 177-country Natural Earth SVG World Atlas, Sleep & Weight trend charts, 4s-cadence Breathing Studio + Web Audio Soundscapes, Hobby Discovery Deck, AES-256 Private Photo Memories |
| **◇ Capital** | Forest & Gold | Personal Finance & Business | 6-month Cashflow SVG Chart, Bank CSV Importer, Multi-currency (`EUR`/`USD`/`CHF`/`GBP`), Overspend Budget Watch, Net Worth, APR Debt Payoff Calculator, Printable PDF Invoices (`@media print`), 10-lesson Money Academy, AES-256-GCM Encrypted Vault |
| **⌁ Ghost** | Void & Amethyst | 7–90 Day Focus Sprint | Transformation Arc Planner, Pomodoro Focus Timer + Web Audio Soundscapes & Harmonic Chimes, Focus Guard with `/etc/hosts` blocklist export, Cross-mode alert isolation, Debrief `.txt` export |

---

## Natural-Language `⌘K` Cheat Sheet

Press **`⌘K`** (macOS) or **`Ctrl+K`** (Windows/Linux) from anywhere to search modules, jump to records, run actions, or capture structured entries in plain English:

| Command Example | Parsed Destination | Extracted Fields |
| :--- | :--- | :--- |
| `spent €18,50 food organic groceries yesterday` | Capital → Money Flow | Expense · `18.50` · Food · Personal · Yesterday |
| `income 1250 business Nordic Studio` | Capital → Money Flow | Income · `1250` · Business · Business · Today |
| `saved 500 emergency reserve` | Capital → Money Flow | Saving · `500` · Today |
| `task finalize Q4 roadmap high tomorrow` | Chamber → Priorities | Priority: High · Due: Tomorrow |
| `mission ship benchmarks +3d high` | Active Mode → Missions | Essential · Due: +3 days |
| `idea Quiet mornings: leave phone outside` | Chamber → Notes & Ideas | Title + Body · Type: Idea |
| `habit Read 20 pages weekdays` | Chamber → Habit Tracker | Frequency: Weekdays |
| `sleep 7.5` / `weight 74.2` / `meal 580kcal 42g salmon` | Recovery / Ghost Trackers | Structured numeric measurement logged for today |

---

## Engineering & Security Highlights

- **Zero Runtime Dependencies:** Built strictly on modern Web Platform APIs (`IndexedDB`, `SubtleCrypto`, `AudioContext`, `AnalyserNode`, `Notification`, `ServiceWorker`, `SVG`, `inert` modal focus trapping) with Vite 6 + TypeScript 5.7 (`strict: true`).
- **Client-Side AES-256-GCM Vault (`src/core/crypto.ts`):** Derives a non-extractable 256-bit key via `PBKDF2-SHA256` (150,000 iterations) + random 128-bit salt + unique 96-bit IV per record or file attachment. Passphrases never touch disk or network.
- **IndexedDB State & Binary Blob Store (`src/core/storage.ts`):** Stores structured state and file attachments (up to 15 MB per file) in IndexedDB instead of the 5 MB `localStorage` limit, with graceful fallback and schema migration.
- **Code-Split Vector Atlas (`src/ui/worldMap.ts`):** The 158 KB Natural Earth SVG geometry (`src/data/world-countries.json`) splits into a dedicated async chunk (`world-atlas`) loaded only when visiting the Travel Atlas.
- **The Handler · Local Intelligence + Optional BYOK AI (`src/core/handler.ts`):** Works 100% offline by analyzing live budget overruns, overdue invoices, habit streaks, readiness scores, and savings math — with optional client-side Bring-Your-Own-Key support for **Google Gemini**, **OpenAI**, or local **Ollama**.
- **Defense-in-Depth Data Portability (`src/core/analytics.ts`):** Formula-injection-hardened CSV export (neutralizing `=`, `+`, `-`, `@` payloads), schema-validated JSON backup/restore, and 1-click Undo on deletions.
- **Offline-First PWA & Self-Hosted Variable Typography:** Installable via `manifest.webmanifest` + Service Worker (`public/sw.js`), typeset in the **Author** variable font family (normal + true italic WOFF2).

---

## Architecture

```mermaid
flowchart TB
    UI["UI Layer (src/ui/*)<br/>Dashboard · 64 Sections · Drawer · ⌘K Quick Capture · Soundscapes · Bank CSV Importer · Lazy Atlas"]
    Main["Unified Event Controller (src/main.ts)<br/>Delegation · Keyboard Shortcuts · Timer & Reminder Loops"]
    Store["Reactive Store (src/core/store.ts)<br/>State · XP Engine · Undo Stack · In-Memory Vault Key"]
    Engines["Pure Domain Engines (src/core/*)<br/>Analytics · Quick Capture Parser · Bank CSV Importer · Local/BYOK Handler"]
    Audio["Web Audio Synth (src/core/soundscapes.ts)<br/>Brown Noise · Rain · Harmonic Drone · Binaural + AnalyserNode"]
    Crypto["Web Crypto Engine (src/core/crypto.ts)<br/>PBKDF2-SHA256 → AES-256-GCM"]
    IDB["IndexedDB Engine (src/core/storage.ts)<br/>State Store + Binary/Encrypted Blob Store"]

    Main --> UI
    UI --> Store
    Main --> Store
    UI --> Engines
    UI --> Audio
    Store --> Crypto
    Store --> IDB
```

---

## Local Development & Verification

```bash
# Install dependencies
npm install

# Run local development server
npm run dev

# Strict TypeScript check & full Vitest unit test suite (26 tests across 5 suites)
npm run typecheck
npm test

# Production bundle & local preview
npm run build
npm run preview
```

### Automated Test Coverage (`tests/`)
- [`analytics.test.ts`](./tests/analytics.test.ts) — Cashflow aggregation, budget overruns, APR debt payoff amortization, habit streaks, OWASP CSV formula escaping, backup schema validation.
- [`crypto.test.ts`](./tests/crypto.test.ts) — Real Web Crypto PBKDF2 derivation, passphrase verification, unique IV randomness, AES-256-GCM JSON round-trip, cross-key rejection.
- [`quickCapture.test.ts`](./tests/quickCapture.test.ts) — Natural-language parsing across expenses, income, savings, prioritized tasks, relative dates, notes, habits, sleep, weight, and meals.
- [`csvImporter.test.ts`](./tests/csvImporter.test.ts) — Delimiter auto-detection, RFC-4180 quoted parsing, EU/US currency & date normalization, merchant categorization, and duplicate fingerprinting.
- [`handler.test.ts`](./tests/handler.test.ts) — Mode-aware telemetry briefs, budget overrun alerts, and feasibility-checked savings calculations.

---

## License

[MIT](./LICENSE)
