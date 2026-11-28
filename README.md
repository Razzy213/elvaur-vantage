# ELVAUR — VANTAGE v4

> **A zero-framework, local-first Personal Life OS built with strict TypeScript, IndexedDB, Web Crypto AES-256-GCM encryption, an interactive Natural Earth vector travel atlas, procedural Web Audio ambient soundscapes, a real Bank CSV Importer, and a Natural-Language `⌘K` Command Palette.**

[![CI](https://github.com/Razzy213/elvaur-vantage/actions/workflows/ci.yml/badge.svg)](https://github.com/Razzy213/elvaur-vantage/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/Razzy213/elvaur-vantage/actions/workflows/deploy.yml/badge.svg)](https://github.com/Razzy213/elvaur-vantage/actions/workflows/deploy.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Zero Runtime Dependencies](https://img.shields.io/badge/Runtime%20Deps-0-62a47e)](#technical-highlights)

**Live App:** [https://razzy213.github.io/elvaur-vantage/](https://razzy213.github.io/elvaur-vantage/)

---

## Overview

Most personal productivity tools scatter tasks, finances, health, and deep-focus sprints across five separate subscriptions — locking personal records behind remote servers.

**ELVAUR VANTAGE** unifies four distinct operating states into one cohesive, keyboard-first web application with **zero runtime dependencies** and **100% client-side data sovereignty**:

| Mode | Palette | Focus | Key Capabilities |
| :--- | :--- | :--- | :--- |
| **◈ Chamber** | Obsidian & Brass | Daily Command | Priority queue, composite Readiness Ring, 7-day Habit Matrix with streaks, 3-column Project Kanban, Monthly Calendar, Auto-saving Journal, Screen-time Audit |
| **◌ Recovery** | Deep Plum & Rose | Rest & Exploration | **Lazy-loaded 177-country Natural Earth SVG World Atlas** (pan/wheel-zoom/click-to-pin), Sleep & Weight SVG charts, 4s-cadence Breathing Studio + **Web Audio Soundscapes**, Hobby Discovery Deck, AES-256 Private Photo Memories |
| **◇ Capital** | Forest & Gold | Personal Finance & Business | **6-month Cashflow SVG Chart**, **Real Bank CSV Importer** (auto-delimiter, EU/US decimals, merchant categorization, deduplication), Multi-account Ledger (`EUR`/`USD`/`CHF`/`GBP`), Live Overspend Budget Watch, Net Worth Balance Sheet, APR Debt Payoff Calculator, Printable PDF Invoices (`@media print`), 10-lesson Money Academy, **AES-256-GCM Encrypted Document Vault** |
| **⌁ Ghost** | Void & Amethyst | 7–90 Day Focus Sprint | Transformation Arc Planner, Pomodoro Focus Timer + **Procedural Web Audio Soundscapes & Live Waveform Visualizer**, Focus Guard with `/etc/hosts` blocklist export, Cross-mode alert isolation, Debrief `.txt` export |

---

## Technical Highlights

- **Zero Runtime Dependencies:** Built purely on modern Web Platform APIs (`IndexedDB`, `SubtleCrypto`, `AudioContext`, `AnalyserNode`, `Notification`, `ServiceWorker`, `SVG`, `inert` focus trapping) compiled cleanly with Vite 6 + strict TypeScript.
- **Natural-Language Quick Capture in `⌘K` (`src/core/quickCapture.ts`):** Type commands directly in the Command Palette (`spent 18.50 food groceries`, `income 1250 business sprint`, `task review Q4 roadmap high tomorrow`, `sleep 7.5`, `weight 74.2`, `meal 580kcal 42g salmon bowl`) with live structured preview and 1-keystroke commit.
- **Procedural Ambient Soundscapes (`src/core/soundscapes.ts`):** Synthesizes four focus/relaxation environments (*Deep Brown Noise*, *Soft Rainfall*, *Warm Harmonic Drone*, and *10 Hz Alpha Binaural Focus*) purely in real time via Web Audio API filters, LFOs, and noise buffers (**0 KB of audio files**) paired with a live `<canvas>` oscilloscope visualizer.
- **Real Bank Statement CSV Importer (`src/core/csvImporter.ts`):** Parses comma- and semicolon-delimited exports (N26, Revolut, Sparkasse, Wise, ING, generic CSV), normalizes European (`-64,80 €`) and US (`$1,250.50`) amounts, maps merchants to categories automatically, and skips duplicate transactions via content fingerprinting.
- **Client-Side AES-256-GCM Vault (`src/core/crypto.ts`):** Derives a non-extractable 256-bit AES-GCM key from the user's passphrase via `PBKDF2-SHA256` (150,000 iterations) + random 128-bit salt + unique 96-bit IV per encrypted record or file attachment. Passphrases never touch disk or network.
- **IndexedDB Persistence + Binary Blob Store (`src/core/storage.ts`):** Eliminates the 5 MB `localStorage` bottleneck by storing application state and attachments (up to 15 MB per file) in IndexedDB, with seamless fallback and automatic schema migration.
- **Code-Split Vector Travel Atlas (`src/ui/worldMap.ts`):** The 158 KB Natural Earth SVG country geometry (`world-countries.json`) is emitted as a dedicated async chunk (`world-atlas`) and fetched on demand only when opening the Travel Atlas.
- **The Handler · Local Intelligence + BYOK AI (`src/core/handler.ts`):** Works offline out-of-the-box by analyzing live budget overruns, overdue invoices, habit streaks, readiness scores, and savings math — with optional Bring-Your-Own-Key support for **Google Gemini**, **OpenAI**, or **local Ollama** directly from the browser.
- **Defense-in-Depth Data Portability (`src/core/analytics.ts`):** Formula-injection-hardened CSV export (neutralizing `=`, `+`, `-`, `@` spreadsheet payloads), schema-validated JSON backup/restore, and undo-able deletions.
- **Offline-First PWA & Self-Hosted Variable Typography:** Installable via `manifest.webmanifest` + stale-while-revalidate Service Worker (`public/sw.js`), typeset in the **Author** variable font family.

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

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start local dev server
npm run dev

# 3. Run strict TypeScript check & Vitest unit test suite
npm run typecheck
npm test

# 4. Create optimized production bundle
npm run build
npm run preview
```

---

## Testing & CI

Automated unit tests (`tests/`) verify critical business logic, parsers, and cryptography:

- `tests/analytics.test.ts` — Multi-month cashflow aggregation, budget overrun calculation, APR debt payoff amortization, consecutive habit streaks, OWASP CSV formula-injection escaping, and backup schema validation.
- `tests/crypto.test.ts` — Real Web Crypto PBKDF2 key derivation, passphrase verification, unique IV randomness, AES-256-GCM JSON round-trip, and cross-key decryption rejection.
- `tests/handler.test.ts` — Mode-aware telemetry briefs, live overrun detection, and feasibility-checked savings math.
- `tests/quickCapture.test.ts` — Natural-language parsing across expenses, income, savings, prioritized tasks, relative dates, notes, habits, sleep, weight, and meals.
- `tests/csvImporter.test.ts` — Delimiter detection, RFC-4180 quoted CSV parsing, EU/US amount & date normalization, merchant auto-categorization, and transaction fingerprinting deduplication.

GitHub Actions workflows in `.github/workflows/` automatically run typechecking, unit tests, production builds (`ci.yml`), and GitHub Pages deployment (`deploy.yml`) on every push to `main`.

---

## License

[MIT](./LICENSE)
