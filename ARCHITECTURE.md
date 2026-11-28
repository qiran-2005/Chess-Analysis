# Chess Game Review System — Architecture Blueprint

## Stack

| Layer         | Technology                                                   |
| ------------- | ------------------------------------------------------------ |
| Framework     | Next.js (App Router)                                         |
| Language      | TypeScript (strict mode)                                     |
| Styling       | Tailwind CSS                                                 |
| Chess logic   | `chess.js`                                                   |
| Board UI      | `react-chessboard`                                           |
| Icons         | `lucide-react`                                               |
| Engine        | Stockfish WASM (single-threaded lite build, added in Task 4) |

## Folder Structure

```
src/
├── types/
│   └── chess.ts              # Single source of truth for all TypeScript interfaces
├── lib/
│   ├── pgnParser.ts          # PGN parsing and move extraction
│   ├── stockfishWorker.ts    # Stockfish WASM Web Worker wrapper
│   ├── chessMath.ts          # Sigmoid expected points, deltaE, accuracy formulas
│   ├── openings.ts           # Opening book (exact-match map + stillInBook gate)
│   ├── classifier.ts         # 10-tier Chess.com move classifier
│   └── coach.ts              # Coach explanations and retry-mode logic
├── components/
│   ├── BoardArea.tsx          # Chessboard + eval bar + player info strips
│   ├── EvalGraph.tsx          # Vertical eval bar & interactive eval graph
│   ├── SummaryPanel.tsx       # Post-game summary (accuracy, openings, etc.)
│   ├── ReviewPanel.tsx        # Right-side panel (review mode, move list, badges)
│   └── GameImporter.tsx       # Load PGN modal & Chess.com username importer
└── app/
    ├── layout.tsx             # Root layout
    └── page.tsx               # Main page (2-column layout)
```

## 12-Task Roadmap

| #  | Task                                                                 | Status      |
| -- | -------------------------------------------------------------------- | ----------- |
| 1  | Project Shell & Shared Types                                         | ✅ Complete |
| 2  | PGN Parser & Load PGN Modal                                         | ✅ Complete |
| 3  | Board Navigation & Keyboard Controls                                | ✅ Complete |
| 4  | Stockfish WASM Worker (MultiPV 2 + White-perspective normalization)  | ✅ Complete |
| 5  | Math Core (Sigmoid Expected Points, deltaE, Move & Game Accuracy)   | ✅ Complete |
| 6  | Opening Book (Exact-match Map + strict `stillInBook` gate)           | ✅ Complete |
| 7  | 10-Tier Chess.com Move Classifier                                   | ✅ Complete |
| 8  | Vertical Eval Bar & Interactive Eval Graph                           | ✅ Complete |
| 9  | Game Review Summary Panel                                            | ✅ Complete |
| 10 | Interactive Review Mode, Board Badges & Best-Move Arrows             | ✅ Complete |
| 11 | Coach Explanations & Retry Mode                                      | ✅ Complete |
| 12 | Chess.com Public API Username Importer                               | ✅ Complete |

## Design Tokens (Chess.com Dark Theme)

| Token              | Value     | Usage                        |
| ------------------ | --------- | ---------------------------- |
| `bg-main`          | `#302e2b` | Main background              |
| `bg-panel`         | `#262421` | Right-side panel background  |
| `border-subtle`    | `#3c3a37` | Card/section borders         |
| `green-primary`    | `#81b64c` | Primary button color         |
| `green-hover`      | `#95cc5c` | Button hover state           |
| `dark-square`      | `#769656` | Board dark square            |
| `light-square`     | `#eeeed2` | Board light square           |

## Strict Rules

1. **Never implement future tasks ahead of schedule.** Each task must be fully complete and verified before starting the next.
2. **Separation of concerns:** Engine logic, math, and classification live in `src/lib/` as pure, UI-independent modules. React components in `src/components/` consume them but never contain business logic.
3. **Single source of truth:** All TypeScript interfaces and types are defined in `src/types/chess.ts`. Components and lib modules import from there — never define local type duplicates.
4. **100% client-side:** No server-side API routes. All computation (Stockfish, math, classification) runs in the browser.
5. **No SSR hydration issues:** Components using browser APIs or interactive state must be marked `'use client'`.
