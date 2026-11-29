import { Chess, Square } from 'chess.js';
import { AnalyzedMove, MoveClassification } from '@/types/chess';
import { evalToExpectedPoints, toPlayerExpectedPoints } from '@/lib/chessMath';

export interface ClassificationMeta {
  label: string;
  symbol: string;
  color: string;
  bgColor: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    label: 'Brilliant',
    symbol: '!!',
    color: '#1baca6',
    bgColor: '#1baca625',
  },
  great: {
    label: 'Great Move',
    symbol: '!',
    color: '#5c8bb0',
    bgColor: '#5c8bb025',
  },
  best: {
    label: 'Best Move',
    symbol: '★',
    color: '#96bc4b',
    bgColor: '#96bc4b25',
  },
  excellent: {
    label: 'Excellent',
    symbol: '✓',
    color: '#96bc4b',
    bgColor: '#96bc4b25',
  },
  good: {
    label: 'Good',
    symbol: '👍',
    color: '#96af8b',
    bgColor: '#96af8b25',
  },
  book: {
    label: 'Book Move',
    symbol: '📖',
    color: '#a88865',
    bgColor: '#a8886525',
  },
  forced: {
    label: 'Forced Move',
    symbol: '→',
    color: '#96af8b',
    bgColor: '#96af8b25',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#f7c631',
    bgColor: '#f7c63125',
  },
  mistake: {
    label: 'Mistake',
    symbol: '?',
    color: '#e68a2e',
    bgColor: '#e68a2e25',
  },
  miss: {
    label: 'Miss',
    symbol: '✕',
    color: '#ee6b5b',
    bgColor: '#ee6b5b25',
  },
  blunder: {
    label: 'Blunder',
    symbol: '??',
    color: '#ca3431',
    bgColor: '#ca343125',
  },
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Checks if the move involves an intentional piece sacrifice (non-pawn).
 */
function isPieceSacrifice(move: AnalyzedMove): boolean {
  try {
    const chessBefore = new Chess(move.fenBefore);
    const pieceMoved = chessBefore.get(move.from as Square);
    if (!pieceMoved) return false;

    const pieceType = pieceMoved.type.toLowerCase();
    // Exclude pawn-only sacrifices
    if (pieceType === 'p' || pieceType === 'k') return false;

    const pieceMovedVal = PIECE_VALUES[pieceType] ?? 0;
    const pieceCaptured = chessBefore.get(move.to as Square);
    const capturedVal = pieceCaptured
      ? PIECE_VALUES[pieceCaptured.type.toLowerCase()] ?? 0
      : 0;

    const chessAfter = new Chess(move.fenAfter);
    const oppMoves = chessAfter.moves({ verbose: true });

    // Condition A: Captured strictly lower-value piece (or moved to empty square)
    // where opponent can immediately legally recapture on that square.
    if (capturedVal < pieceMovedVal) {
      const oppCanCaptureMovedPiece = oppMoves.some(
        (m) => m.to === move.to && m.isCapture()
      );
      if (oppCanCaptureMovedPiece) {
        return true;
      }
    }

    // Condition B: Opponent has a legal capture of a non-pawn piece belonging to the moving
    // player that is either undefended or attacked by a strictly lower-value piece.
    for (const oppMove of oppMoves) {
      if (oppMove.captured && oppMove.captured.toLowerCase() !== 'p') {
        const victimVal = PIECE_VALUES[oppMove.captured.toLowerCase()] ?? 0;
        const attackerVal = PIECE_VALUES[oppMove.piece.toLowerCase()] ?? 0;

        // Attacked by strictly lower-value piece
        if (attackerVal < victimVal) {
          return true;
        }

        // Check if undefended
        const testBoard = new Chess(move.fenAfter);
        testBoard.move({
          from: oppMove.from,
          to: oppMove.to,
          promotion: oppMove.promotion,
        });

        const playerResponses = testBoard.moves({ verbose: true });
        const hasRecapture = playerResponses.some(
          (r) => r.to === oppMove.to && r.isCapture()
        );

        if (!hasRecapture) {
          return true;
        }
      }
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Classifies a single analyzed move based on Chess.com's 10-tier strict priority waterfall.
 */
export function classifyMove(
  move: AnalyzedMove,
  prevMove: AnalyzedMove | null
): MoveClassification {
  // 0. Checkmate is always Best
  if (move.san.endsWith('#')) {
    return 'best';
  }

  // 1. Book Move
  if (move.isBookMove === true) {
    return 'book';
  }

  // 2. Forced Move (only 1 legal move existed in this position)
  if (move.legalMoveCount === 1) {
    return 'forced';
  }

  // 3. Brilliant Move
  const isTopTierAccuracy =
    move.uci === move.topLinesBefore[0]?.bestMoveUci || move.deltaE <= 0.02;

  if (isTopTierAccuracy && move.expectedPointsAfter >= 0.45) {
    const playerMateAfter =
      move.evalAfterMate !== null
        ? move.color === 'w'
          ? move.evalAfterMate
          : -move.evalAfterMate
        : null;

    let isMeaningful = false;

    if (move.expectedPointsBefore < 0.90) {
      isMeaningful = true;
    } else if (move.topLinesBefore.length >= 2) {
      const line2 = move.topLinesBefore[1];
      const wE_second = evalToExpectedPoints(line2.scoreCp, line2.scoreMate);
      const E_second = toPlayerExpectedPoints(wE_second, move.color);

      if (E_second < 0.85) {
        isMeaningful = true;
      } else if (playerMateAfter !== null && playerMateAfter > 0) {
        const line2Mate =
          line2.scoreMate !== null
            ? move.color === 'w'
              ? line2.scoreMate
              : -line2.scoreMate
            : null;
        if (line2Mate === null || line2Mate <= 0) {
          isMeaningful = true;
        }
      }
    }

    if (isMeaningful && isPieceSacrifice(move)) {
      return 'brilliant';
    }
  }

  // 4. Great Move (only good move that meaningfully saves or seizes the game)
  const isEngineTop1 =
    move.uci === move.topLinesBefore[0]?.bestMoveUci || move.deltaE <= 0.01;

  if (isEngineTop1 && move.topLinesBefore.length >= 2 && move.legalMoveCount > 2) {
    const wE_best = evalToExpectedPoints(
      move.topLinesBefore[0].scoreCp,
      move.topLinesBefore[0].scoreMate
    );
    const wE_second = evalToExpectedPoints(
      move.topLinesBefore[1].scoreCp,
      move.topLinesBefore[1].scoreMate
    );

    const E_best = toPlayerExpectedPoints(wE_best, move.color);
    const E_second = toPlayerExpectedPoints(wE_second, move.color);

    if (E_best - E_second >= 0.18 && E_best >= 0.45 && E_second <= 0.85) {
      return 'great';
    }
  }

  // 5. Miss
  const playerMateBefore =
    move.evalBeforeMate !== null
      ? move.color === 'w'
        ? move.evalBeforeMate
        : -move.evalBeforeMate
      : null;

  const playerMateAfter =
    move.evalAfterMate !== null
      ? move.color === 'w'
        ? move.evalAfterMate
        : -move.evalAfterMate
      : null;

  // Never classify as 'miss' if the move collapses into a clearly lost position (< 0.30)
  if (move.expectedPointsAfter >= 0.30) {
    const isMissedMate =
      playerMateBefore !== null &&
      playerMateBefore > 0 &&
      (playerMateAfter === null || playerMateAfter <= 0) &&
      move.expectedPointsAfter >= 0.45;

    const isMissedWin =
      (prevMove?.classification === 'mistake' ||
        prevMove?.classification === 'blunder' ||
        move.expectedPointsBefore >= 0.72) &&
      move.deltaE >= 0.15 &&
      move.expectedPointsAfter >= 0.40;

    if (isMissedMate || isMissedWin) {
      return 'miss';
    }
  }

  // 6. Standard Expected-Points-Lost (deltaE) Thresholds
  if (move.uci === move.topLinesBefore[0]?.bestMoveUci || move.deltaE <= 0.005) {
    return 'best';
  }
  if (move.deltaE <= 0.02) {
    return 'excellent';
  }
  if (move.deltaE <= 0.05) {
    return 'good';
  }
  if (move.deltaE <= 0.10) {
    return 'inaccuracy';
  }
  if (move.deltaE <= 0.20) {
    return 'mistake';
  }

  return 'blunder';
}

/**
 * Classifies all moves in a game sequentially from ply 1 to N.
 */
export function classifyGameMoves(moves: AnalyzedMove[]): AnalyzedMove[] {
  const result: AnalyzedMove[] = [];

  for (let i = 0; i < moves.length; i++) {
    const prevMove = i > 0 ? result[i - 1] : null;
    const classification = classifyMove(moves[i], prevMove);

    result.push({
      ...moves[i],
      classification,
    });
  }

  return result;
}

export type KeyMomentFilter = 'all' | 'mistakes';
export type KeyMomentSide = 'both' | 'w' | 'b';

const ALL_KEY_CLASSIFICATIONS = new Set<MoveClassification>([
  'brilliant',
  'great',
  'mistake',
  'miss',
  'blunder',
]);

const MISTAKE_KEY_CLASSIFICATIONS = new Set<MoveClassification>([
  'mistake',
  'miss',
  'blunder',
]);

/**
 * Returns sorted ply numbers matching the requested Key Moment filter and side.
 */
export function getKeyMomentPlies(
  moves: AnalyzedMove[] | null | undefined,
  filter: KeyMomentFilter = 'all',
  side: KeyMomentSide = 'both'
): number[] {
  if (!moves || moves.length === 0) return [];

  const targetSet =
    filter === 'mistakes' ? MISTAKE_KEY_CLASSIFICATIONS : ALL_KEY_CLASSIFICATIONS;

  return moves
    .filter((m) => {
      if (!m.classification || !targetSet.has(m.classification)) return false;
      if (side !== 'both' && m.color !== side) return false;
      return true;
    })
    .map((m) => m.ply)
    .sort((a, b) => a - b);
}
