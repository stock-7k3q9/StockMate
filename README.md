# StackMate

An offline-first pallet counting and inventory audit app built for warehouse and retail floors. Count cases by layer, scan barcodes, compare against expected stock, and share clean shift summaries straight from your phone.

**Live app:** [stackmate.ai.studio](https://stackmate.ai.studio/)

---

## Features

### Count
- Fast pallet math by layers, cases per layer, and loose cases (with optional pack/unit breakdown).
- On-screen app keypad built for one-handed touch use so the screen never jumps while typing.
- Live visual pallet diagram showing full layers and loose cases.
- Multi-entry tally grouped by product with expandable entry breakdowns (`76 + 60 + 50`), quick `+ Add another` repeat button, and undo support.
- One-tap **Compare** button to send any tallied product total directly into Audit.

### Audit
- Compare **Expected** vs **Counted** quantities with clear Match, Probably fine, and Needs recount verdicts.
- Configurable **Audit tolerance** presets (`Strict`, `Normal`, `Relaxed`, or custom `% off`, layers per pallet, and wobble per layer with optional 12% cap).
- **Blind count mode** hides the verdict until you tap Reveal so counts stay unbiased.
- Inline edit for saved items (name, locations, note), search when history grows, and day dividers (`Today`, `Yesterday`, date).
- Screenshot-ready **Shift Summary** card (`Today`, `All`, `Recount`) exported offline as a shareable PNG or plain text.

### Barcode Scanning & Local Memory
- Built-in camera barcode scanner that remembers item names, cases per layer, and packaging sizes on your device.
- Manage saved barcodes in Settings: search, rename inline, delete individually (two-tap confirm), delete all, or export the barcode library as JSON to share with coworkers.

### Everyday Polish & Privacy
- **100% offline-ready PWA**: installable to your iPhone or Android home screen, works with zero signal in walk-ins and back rooms.
- **No accounts, no ads, no cloud tracking**: all data lives locally in your browser via `localStorage`.
- **Unified backup & restore**: export/import JSON backups (`Merge` or `Replace`) covering tally, audit history, tolerances, barcode names, and packaging sizes.
- **Appearance**: `Auto`, `Light`, `Dark`, and true-black `OLED` modes, plus a full HSL accent color wheel with automatic contrast adjustment.
- **Keep screen awake** toggle to prevent your phone from locking between pallets.
- **Compact** and **Roomy** layout modes.

---

## Tech Stack

- **React 19** + **TypeScript**
- **Vite 8** + **vite-plugin-pwa** (service worker + offline manifest)
- **Tailwind CSS v4**
- **lucide-react** icons

---

## Local Development

```bash
npm install
npm run dev
```

The dev server starts on `http://localhost:3000`.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server on port 3000 |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Remove `dist` and `server.js` |

---

## Project Structure

```text
src/
  App.tsx                     # App shell, tabs, global state, and dock controls
  main.tsx                    # Entry point
  index.css                   # Tailwind v4 styles and theme variables
  components/
    CountView.tsx             # Layer counting, tally list, and Compare handoff
    AuditView.tsx             # Expected vs Counted audits, history, search, inline edit
    ShiftSummaryModal.tsx     # Shareable PNG and text shift summary card
    ScannerModal.tsx          # Camera barcode scanner
    SettingsDrawer.tsx        # Theme, color wheel, layout, tolerance, backup, barcodes
    ColorWheel.tsx            # HSL accent color wheel
    AppKeypad.tsx             # Touch-friendly custom number keypad
    PalletDiagram.tsx         # Visual pallet layer diagram
    StepperInput.tsx          # Increment/decrement number field
    CheatSheetModal.tsx       # Quick reference modal
    InstallGuideModal.tsx     # Add-to-home-screen instructions
    InfoModals.tsx            # Help, feedback, and info dialogs
    BrandMark.tsx             # App icon mark
  lib/
    math.ts                   # Pallet math, tolerances, formatting, CSV/text exports
    storage.ts                # localStorage persistence and backup parsing
    theme.ts                  # Palette generation and WCAG contrast fitting
    types.ts                  # Shared TypeScript interfaces
```

---

## Data & Storage

All user data stays on the device under `localStorage`. Clearing browser site data without a backup will erase saved history and barcodes, so use **Settings > Backup & restore** regularly to save a JSON backup file.

---

## License

All rights reserved (add a license such as MIT if you plan to open-source this repository).
