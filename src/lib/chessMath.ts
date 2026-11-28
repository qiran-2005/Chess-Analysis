import {
  AnalyzedMove,
  GameHeaders,
  GamePhase,
  MoveClassification,
  PhaseGrade,
  PlayerPhaseGrades,
} from '@/types/chess';

/**
 * Converts centipawns or mate scores (from White's perspective) to White's expected points [0, 1].
 * Uses standard logistic sigmoid: 1 / (1 + exp(-0.00368208 * cp)).
 */
export function evalToExpectedPoints(
  scoreCp: number | null,
  scoreMate: number | null
): number {
  if (scoreMate !== null) {
    if (scoreMate > 0) return 1.0;
    if (scoreMate < 0) return 0.0;
    return 0.5;
  }
  if (scoreCp !== null) {
    return 1 / (1 + Math.exp(-0.00368208 * scoreCp));
  }
  return 0.5;
}

/**
 * Converts White's expected points to the moving player's expected points.
 */
export function toPlayerExpectedPoints(whiteE: number, color: 'w' | 'b'): number {
  return color === 'w' ? whiteE : 1 - whiteE;
}

/**
 * Calculates the loss in expected points for the moving player (deltaE).
 * Clamped to 0 (non-negative) so engine horizon/depth fluctuations don't grant negative loss.
 */
export function calculateDeltaE(
  eBeforePlayer: number,
  eAfterPlayer: number
): number {
  return Math.max(0, eBeforePlayer - eAfterPlayer);
}

/**
 * Maps deltaE [0, 1] to per-move accuracy percentage [0, 100].
 * Formula: 103.1668 * exp(-4.354 * deltaE) - 3.1669, strictly clamped to [0, 100].
 */
export function calculateMoveAccuracy(deltaE: number): number {
  if (deltaE <= 0.0001) {
    return 100;
  }
  const raw = 103.1668 * Math.exp(-4.354 * deltaE) - 3.1669;
  return Math.min(100, Math.max(0, raw));
}

/**
 * Calculates overall game accuracy for a side ('w' | 'b') using a combination
 * of a volatility-weighted mean and a harmonic mean of per-move accuracy.
 * Returns a number rounded to 1 decimal place (e.g., 88.4).
 */
export function calculateGameAccuracy(
  moves: AnalyzedMove[],
  color: 'w' | 'b'
): number {
  const playerMoves = moves.filter((m) => m.color === color);
  if (playerMoves.length === 0) {
    return 100;
  }

  // 1. Volatility-weighted mean
  let totalWeightedAccuracy = 0;
  let totalWeight = 0;

  for (let i = 0; i < playerMoves.length; i++) {
    // Sliding window of expected points around move i (i - 2 to i + 2)
    const start = Math.max(0, i - 2);
    const end = Math.min(playerMoves.length - 1, i + 2);
    const windowVals: number[] = [];

    for (let j = start; j <= end; j++) {
      windowVals.push(playerMoves[j].expectedPointsBefore * 100);
    }

    const mean = windowVals.reduce((sum, v) => sum + v, 0) / windowVals.length;
    const variance =
      windowVals.reduce((sum, v) => sum + (v - mean) ** 2, 0) / windowVals.length;
    const stdDev = Math.sqrt(variance);

    // Clamped to minimum weight of 0.5 and maximum of 12
    const weight = Math.min(12, Math.max(0.5, stdDev));

    totalWeightedAccuracy += playerMoves[i].moveAccuracy * weight;
    totalWeight += weight;
  }

  const volatilityWeightedMean =
    totalWeight > 0 ? totalWeightedAccuracy / totalWeight : 100;

  // 2. Harmonic mean (clamps accuracy to at least 1 to prevent division by zero)
  let sumInverse = 0;
  for (const move of playerMoves) {
    const clampedAcc = Math.max(1, move.moveAccuracy);
    sumInverse += 1 / clampedAcc;
  }
  const harmonicMean = playerMoves.length / sumInverse;

  // Final Game Accuracy = average of volatility-weighted mean and harmonic mean
  const combined = (volatilityWeightedMean + harmonicMean) / 2;
  const clamped = Math.min(100, Math.max(0, combined));

  return Math.round(clamped * 10) / 10;
}

/**
 * Inspects the FEN piece-placement string to compute non-pawn, non-king material,
 * piece count, and queen presence.
 */
function inspectFenMaterial(fen: string): {
  totalMaterial: number;
  minorMajorCount: number;
  hasQueens: boolean;
} {
  const placement = fen.split(' ')[0] ?? '';
  let totalMaterial = 0;
  let minorMajorCount = 0;
  let hasQueens = false;

  for (let i = 0; i < placement.length; i++) {
    const ch = placement[i].toLowerCase();
    if (ch === 'n' || ch === 'b') {
      totalMaterial += 3;
      minorMajorCount++;
    } else if (ch === 'r') {
      totalMaterial += 5;
      minorMajorCount++;
    } else if (ch === 'q') {
      totalMaterial += 9;
      minorMajorCount++;
      hasQueens = true;
    }
  }

  return { totalMaterial, minorMajorCount, hasQueens };
}

/**
 * Assigns a monotonic game phase ('opening' -> 'middlegame' -> 'endgame')
 * to every analyzed move.
 */
export function assignGamePhases(moves: AnalyzedMove[]): AnalyzedMove[] {
  let currentPhase: GamePhase = 'opening';

  return moves.map((move) => {
    const { totalMaterial, minorMajorCount, hasQueens } = inspectFenMaterial(
      move.fenAfter
    );

    if (
      totalMaterial <= 26 ||
      (!hasQueens && totalMaterial <= 32) ||
      minorMajorCount <= 6
    ) {
      currentPhase = 'endgame';
    } else if (
      currentPhase === 'opening' &&
      (move.ply >= 20 ||
        totalMaterial <= 52 ||
        (!move.isBookMove && move.ply >= 12))
    ) {
      currentPhase = 'middlegame';
    }

    return {
      ...move,
      phase: currentPhase,
    };
  });
}

function accuracyToGrade(accuracy: number): MoveClassification {
  if (accuracy >= 93) return 'best';
  if (accuracy >= 86) return 'excellent';
  if (accuracy >= 78) return 'good';
  if (accuracy >= 68) return 'inaccuracy';
  if (accuracy >= 55) return 'mistake';
  return 'blunder';
}

function computeSinglePhaseGrade(
  moves: AnalyzedMove[],
  color: 'w' | 'b',
  phase: GamePhase
): PhaseGrade {
  const phaseMoves = moves.filter((m) => m.color === color && m.phase === phase);
  if (phaseMoves.length === 0) {
    return { phase, accuracy: null, moveCount: 0, grade: null };
  }

  const accuracy = calculateGameAccuracy(phaseMoves, color);
  return {
    phase,
    accuracy,
    moveCount: phaseMoves.length,
    grade: accuracyToGrade(accuracy),
  };
}

/**
 * Calculates Opening, Middlegame, and Endgame accuracy grades for one side.
 */
export function calculatePhaseGrades(
  moves: AnalyzedMove[],
  color: 'w' | 'b'
): PlayerPhaseGrades {
  return {
    opening: computeSinglePhaseGrade(moves, color, 'opening'),
    middlegame: computeSinglePhaseGrade(moves, color, 'middlegame'),
    endgame: computeSinglePhaseGrade(moves, color, 'endgame'),
  };
}

/**
 * Estimates a player's single-game Elo rating ("Game Rating") based on accuracy,
 * opponent/player baseline ratings, and game outcome.
 */
export function estimateGameRating(
  accuracy: number,
  color: 'w' | 'b',
  headers: GameHeaders
): number {
  const clampedAcc = Math.max(0, Math.min(100, accuracy));
  const accElo = 100 + 2900 * Math.pow(clampedAcc / 100, 2.2);

  const parsedWhite = headers.whiteElo ? parseInt(headers.whiteElo, 10) : NaN;
  const parsedBlack = headers.blackElo ? parseInt(headers.blackElo, 10) : NaN;

  const validElos: number[] = [];
  if (Number.isFinite(parsedWhite) && parsedWhite > 0) validElos.push(parsedWhite);
  if (Number.isFinite(parsedBlack) && parsedBlack > 0) validElos.push(parsedBlack);

  let rating: number;
  if (validElos.length > 0) {
    const avgElo = validElos.reduce((sum, e) => sum + e, 0) / validElos.length;
    rating = 0.65 * accElo + 0.35 * avgElo;
  } else {
    rating = accElo;
  }

  const res = headers.result?.trim();
  if (
    (res === '1-0' && color === 'w') ||
    (res === '0-1' && color === 'b')
  ) {
    rating += 100;
  } else if (
    (res === '0-1' && color === 'w') ||
    (res === '1-0' && color === 'b')
  ) {
    rating -= 100;
  }

  const rounded = Math.round(rating / 50) * 50;
  return Math.min(3200, Math.max(100, rounded));
}
