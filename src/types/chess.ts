// ============================================================================
// Chess Game Review System — Shared Types
// Single source of truth for all TypeScript interfaces and types.
// Every module imports from here. Never define local type duplicates.
// ============================================================================

/**
 * 10-tier Chess.com move classification + "forced" for single legal moves.
 */
export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'forced'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

/**
 * A single engine line from Stockfish MultiPV output.
 */
export interface EngineLine {
  /** MultiPV index (1-based) */
  multipv: number;
  /** Centipawn score from White's perspective, or null if mate score */
  scoreCp: number | null;
  /** Mate-in-N from White's perspective, or null if centipawn score */
  scoreMate: number | null;
  /** Best move in UCI notation (e.g. "e2e4") */
  bestMoveUci: string;
  /** Principal variation as array of UCI moves */
  pv: string[];
}

/**
 * A parsed move extracted from PGN — no engine data yet.
 */
export interface ParsedMove {
  /** Half-move number (1-based: 1 = White's first, 2 = Black's first, etc.) */
  ply: number;
  /** Full move number (1, 2, 3, ...) */
  moveNumber: number;
  /** Side to move */
  color: 'w' | 'b';
  /** Standard Algebraic Notation (e.g. "Nf3") */
  san: string;
  /** UCI notation (e.g. "g1f3") */
  uci: string;
  /** Origin square (e.g. "g1") */
  from: string;
  /** Destination square (e.g. "f3") */
  to: string;
  /** FEN before this move was played */
  fenBefore: string;
  /** FEN after this move was played */
  fenAfter: string;
  /** Number of legal moves available in this position (before the move) */
  legalMoveCount: number;
}

/**
 * A fully analyzed move — extends ParsedMove with engine evaluation data.
 */
export interface AnalyzedMove extends ParsedMove {
  /** Centipawn eval before the move (White's perspective), null if mate */
  evalBeforeCp: number | null;
  /** Mate-in-N before the move (White's perspective), null if cp eval */
  evalBeforeMate: number | null;
  /** Centipawn eval after the move (White's perspective), null if mate */
  evalAfterCp: number | null;
  /** Mate-in-N after the move (White's perspective), null if cp eval */
  evalAfterMate: number | null;
  /** Expected points (0–1) from the position before the move */
  expectedPointsBefore: number;
  /** Expected points (0–1) from the position after the move */
  expectedPointsAfter: number;
  /** Change in expected points (negative = lost advantage) */
  deltaE: number;
  /** Per-move accuracy percentage (0–100) */
  moveAccuracy: number;
  /** Top engine lines for the position before the move */
  topLinesBefore: EngineLine[];
  /** Strong 4-6 ply continuation (UCI moves) from the position after this move */
  continuationPv?: string[];
  /** Whether this move is a known book move */
  isBookMove: boolean;
  /** Opening name (if still in book) */
  openingName?: string;
  /** ECO code (if still in book) */
  eco?: string;
  /** Chess.com-style move classification */
  classification?: MoveClassification;
  /** Game phase when this move was played */
  phase?: GamePhase;
}

/**
 * Game phase classification.
 */
export type GamePhase = 'opening' | 'middlegame' | 'endgame';

/**
 * Per-phase accuracy and grade summary for a player.
 */
export interface PhaseGrade {
  phase: GamePhase;
  accuracy: number | null;
  moveCount: number;
  grade: MoveClassification | null;
}

/**
 * Complete phase breakdown for one side.
 */
export interface PlayerPhaseGrades {
  opening: PhaseGrade;
  middlegame: PhaseGrade;
  endgame: PhaseGrade;
}

/**
 * PGN game headers.
 */
export interface GameHeaders {
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  result?: string;
  date?: string;
  event?: string;
}

/**
 * A successfully parsed game ready for review or analysis.
 */
export interface ParsedGame {
  headers: GameHeaders;
  initialFen: string;
  moves: ParsedMove[];
  /** Original raw PGN text if available */
  pgn?: string;
}

/**
 * Complete result of a full game analysis.
 */
export interface GameAnalysisResult {
  headers: GameHeaders;
  moves: AnalyzedMove[];
  /** Overall accuracy for White (0–100) */
  whiteAccuracy: number;
  /** Overall accuracy for Black (0–100) */
  blackAccuracy: number;
  /** Detected opening name */
  openingName: string;
  /** ECO code of the detected opening */
  eco: string;
  /** Estimated Game Rating (Elo) for White */
  whiteGameRating: number;
  /** Estimated Game Rating (Elo) for Black */
  blackGameRating: number;
  /** Phase grades for White */
  whitePhases: PlayerPhaseGrades;
  /** Phase grades for Black */
  blackPhases: PlayerPhaseGrades;
}

/**
 * A single step in a 4–6 move engine continuation preview ("Show" line).
 */
export interface ContinuationStep {
  fen: string;
  san: string;
  from: string;
  to: string;
  moveNumber: number;
  color: 'w' | 'b';
}

/**
 * Interactive Retry Mode state during game review.
 */
export interface RetryState {
  active: boolean;
  status: 'prompt' | 'wrong' | 'close' | 'correct';
  feedback: string;
  attemptedFen?: string;
}

export type EngineDepthPreset = 12 | 14 | 18;

export const DEPTH_PRESETS: ReadonlyArray<{
  value: EngineDepthPreset;
  label: string;
  description: string;
}> = [
  { value: 12, label: 'Fast', description: 'Depth 12 · Quick blunder check' },
  { value: 14, label: 'Balanced', description: 'Depth 14 · Standard game review' },
  {
    value: 18,
    label: 'Deep',
    description: 'Depth 18 · High-precision tactics (slower, best for sharp middlegames and endgames)',
  },
];

export type PieceLetter = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

/**
 * Compact persisted record for Local Chess Insights (V3).
 * Omits heavy EngineLine[] PV arrays to stay well within localStorage limits.
 */
export interface SavedGameInsight {
  id: string;
  savedAt: number;
  pgn: string;
  analyzedDepth: number;
  headers: GameHeaders;
  userColor: 'w' | 'b';
  userUsername: string;
  resultForUser: 'win' | 'loss' | 'draw';
  openingEco: string;
  openingName: string;
  bookMoveCount: number;
  totalMoves: number;
  accuracy: number;
  gameRating: number;
  phases: PlayerPhaseGrades;
  classifications: Record<MoveClassification, number>;
  blunderedPieces: Record<PieceLetter, number>;
}
