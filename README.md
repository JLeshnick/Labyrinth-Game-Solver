# Labyrinth Game Solver (Web Edition)

Labyrinth Game Solver is a web application designed to solve configurations of the classic board game **Ravensburger Labyrinth**. The application helps users design board layouts, set up player pawns and target cards, and utilizes an optimized Breadth-First Search (BFS) solver to compute the shortest path of moves (tile shifts and pawn steps) required to collect target cards.

It runs directly in any modern mobile or desktop web browser and is hosted for free on **GitHub Pages**, built using **Vite**, **React**, **TypeScript**, and **Tailwind CSS v4**.

---

## 📱 Mobile-First & Web Features

1. **iPhone / iOS Home Screen PWA**: Configured with Apple Web App meta tags and viewport constraints to disable browser double-tap zoom bouncing. Use **"Add to Home Screen"** in Safari to run it full-screen just like a native mobile app.
2. **Sticky Mobile Action Bar**: Controls like **Undo**, **Redo**, **Rotate Board Perspective**, **Stats**, and **Audio** are placed in a thumb-friendly bottom toolbar on mobile viewports.
3. **Intuitive Tab Editor & Drag-and-Drop**: Build configurations easily on touch screens. Drag movable tiles onto the grid or tap them to rotate. The app uses a 34-tile movable pool (15 corners, 12 straight corridors, 7 T-junctions) and requires exactly 1 spare tile.
4. **Official Board Rules**:
   - Spawns match exact game rules: **Red (Top-Left)** is diagonal to **Blue (Bottom-Right)**, and **Yellow (Top-Right)** diagonal to **Green (Bottom-Left)**.
   - Core treasures labeled textually (e.g., "Foot Ghost", "Lady Pig", "Gold Menorah").
5. **Multi-Threaded BFS Solver**: Path searches are handed off to a background thread Web Worker (`solver.worker.ts`), keeping the browser UI fully responsive.
6. **Timeline History & LocalStorage Sync**: Full Undo/Redo support. All saves, auto-saves, and layouts are synced directly to your browser's client-side `LocalStorage` database (runs serverless).
7. **Synthesized Retro Audio**: Retro sound effects built natively using the browser's Web Audio API (oscillators) for game actions.

---

## 🖼️ Screenshots

| Setup | Solver |
|---|---|
| ![Setup panel with randomized board](docs/screenshots/desktop-setup.png) | ![Solver panel with suggested routes](docs/screenshots/desktop-solver.png) |

| Welcome guide | Go Home |
|---|---|
| ![First-run welcome guide](docs/screenshots/welcome-guide.png) | ![Go Home routing a pawn back to its corner](docs/screenshots/go-home.png) |

| Mobile — expanded panel | Mobile — collapsed panel |
|---|---|
| ![Mobile view with the setup panel expanded](docs/screenshots/mobile-expanded.png) | ![Mobile view with the setup panel collapsed to a peek strip, board fully visible](docs/screenshots/mobile-peek.png) |

---

## 🎮 How to Play / Run Online

Simply open the live URL on your desktop browser or mobile phone:
👉 **[https://jleshnick.github.io/Labyrinth-Game-Solver/](https://jleshnick.github.io/Labyrinth-Game-Solver/)**

### 📲 Save as an iOS App:
1. Load the link above in **Safari** on your iPhone.
2. Tap the **Share** button in Safari's bottom toolbar.
3. Scroll down and choose **Add to Home Screen**.
4. Launch it from your home screen to enjoy the full-screen standalone experience!

---

## 🛠️ Developer Setup (Running from Source)

### Prerequisites
You need [Node.js](https://nodejs.org/) (v20 or newer) and [Git](https://git-scm.com/) installed on your computer.

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/JLeshnick/Labyrinth-Game-Solver.git
   cd Labyrinth-Game-Solver
   ```
2. Install package dependencies:
   ```bash
   npm install
   ```

---

## Developer Commands

### 1. Run Development Server
Launches the local Vite hot-reloading dev server:
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser.

### 2. Compile Web Application
Compiles production assets and outputs them to the `dist/` directory:
```bash
npm run build
```

### 3. Run Tests & Lint
```bash
npm run test        # Runs Vitest unit tests
npm run typecheck   # Typechecks the TypeScript source
npm run lint        # Lints files using oxlint
```

---

## Directory Structure

```
src/
├── App.tsx                 # Core application controller & React state machine
├── index.css               # Tailwind CSS v4 styling & scrollbars
├── main.tsx                # Bootstrap React mounting
├── solver.ts               # BFS solver, sliding, scoring, and coop search
├── solver.worker.ts        # Background worker for non-blocking solver computations
├── constants.ts            # Board presets, coordinates, and treasure names
├── types.ts                # App-wide TypeScript interfaces
├── components/             # React view components
│   ├── board/              # Board, Tile, and snapshot renderers
│   ├── panels/             # Setup, solver, stats, and side panels
│   ├── modals/             # Settings, history, scan, and welcome dialogs
│   └── ui/                 # Accessible Radix primitives and UI shells
├── hooks/                  # Custom React hooks for game, history, storage, and solver
├── lib/                    # Board scanner, solver adapter, and shared helpers
├── data/                   # Tile-template atlas configuration
└── utils/                  # Audio, safe storage, and SVG helpers

ios/                        # SwiftUI companion app
docs/                       # Architecture notes, changelog, and planning docs
```

---

## License

[MIT](LICENSE)
