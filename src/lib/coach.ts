import { Chess, Square } from 'chess.js';
import { AnalyzedMove } from '@/types/chess';
import { uciLineToSan } from '@/lib/pgnParser';

export interface CoachFeedback {
  headline: string;
  explanation: string;
}

const PIECE_NAMES: Record<string, string> = {
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

/**
 * Checks whether the moving side has a non-pawn piece left hanging or
 * attacked by a strictly lower-value piece on `fenAfter`.
 * Returns the highest-value vulnerable piece name (e.g. "queen", "rook"), or null.
 */
function findHangingPieceName(fenAfter: string, moverColor: 'w' | 'b'): string | null {
  try {
    const chess = new Chess(fenAfter);
    const opponentMoves = chess.moves({ verbose: true });

    let bestVictimValue = 0;
    let bestVictimName: string | null = null;

    for (const oppMove of opponentMoves) {
      if (!oppMove.captured || oppMove.captured === 'p' || oppMove.captured === 'k') {
        continue;
      }

      const victimValue = PIECE_VALUES[oppMove.captured] ?? 0;
      const attackerValue = PIECE_VALUES[oppMove.piece] ?? 0;
      const isDefended = chess.isAttacked(oppMove.to as Square, moverColor);

      if (!isDefended || attackerValue < victimValue) {
        if (victimValue > bestVictimValue) {
          bestVictimValue = victimValue;
          bestVictimName = PIECE_NAMES[oppMove.captured] ?? null;
        }
      }
    }

    return bestVictimName;
  } catch {
    return null;
  }
}

/**
 * Converts a White-perspective mate score to the moving player's perspective.
 * Positive = forced mate FOR the moving player; negative = forced mate AGAINST them.
 */
function toPlayerMate(mateScore: number | null, color: 'w' | 'b'): number | null {
  if (mateScore === null) return null;
  return color === 'w' ? mateScore : -mateScore;
}

/**
 * Detects classic checkmate patterns from `move.san` and `move.fenAfter`
 * and returns a tailored, celebratory checkmate explanation.
 */
export function getCheckmateCommentary(
  move: AnalyzedMove,
  userColor?: 'w' | 'b'
): string {
  const actor = userColor
    ? move.color === userColor
      ? 'You'
      : 'Your opponent'
    : move.color === 'w'
    ? 'White'
    : 'Black';

  try {
    const chess = new Chess(move.fenAfter);
    const matedColor: 'w' | 'b' = move.color === 'w' ? 'b' : 'w';
    const board = chess.board();

    let kingFileIdx = -1;
    let kingRankIdx = -1; // 0 = rank 8, 7 = rank 1
    const friendlyHeavies: Array<{ fileIdx: number; rankIdx: number }> = [];

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = board[r][f];
        if (!sq) continue;
        if (sq.type === 'k' && sq.color === matedColor) {
          kingFileIdx = f;
          kingRankIdx = r;
        } else if (
          sq.color === move.color &&
          (sq.type === 'r' || sq.type === 'q')
        ) {
          friendlyHeavies.push({ fileIdx: f, rankIdx: r });
        }
      }
    }

    // 1. Smothered mate: Knight delivers mate and all squares around the mated king are occupied by its own pieces
    if (move.san.startsWith('N') && kingFileIdx !== -1 && kingRankIdx !== -1) {
      let allSmothered = true;
      for (let dr = -1; dr <= 1; dr++) {
        for (let df = -1; df <= 1; df++) {
          if (dr === 0 && df === 0) continue;
          const nr = kingRankIdx + dr;
          const nf = kingFileIdx + df;
          if (nr < 0 || nr >= 8 || nf < 0 || nf >= 8) continue;
          const neighbor = board[nr][nf];
          if (!neighbor || neighbor.color !== matedColor) {
            allSmothered = false;
            break;
          }
        }
        if (!allSmothered) break;
      }
      if (allSmothered) {
        return `${actor} found a textbook smothered mate—the king is completely boxed in by its own pieces!`;
      }
    }

    const isHeavyMover = move.san.startsWith('R') || move.san.startsWith('Q');
    const toFileIdx = move.to.charCodeAt(0) - 97;
    const toRankIdx = 8 - Number(move.to[1]);

    // 2. Ladder mate: Rook/Queen delivers mate on an edge rank/file while a second friendly Rook/Queen controls the adjacent rank/file
    if (isHeavyMover && friendlyHeavies.length >= 2) {
      const otherHeavies = friendlyHeavies.filter(
        (h) => !(h.fileIdx === toFileIdx && h.rankIdx === toRankIdx)
      );
      const isEdgeRankMate = toRankIdx === 0 || toRankIdx === 7;
      const isEdgeFileMate = toFileIdx === 0 || toFileIdx === 7;
      const hasAdjacentRankHelper =
        isEdgeRankMate &&
        otherHeavies.some((h) => Math.abs(h.rankIdx - toRankIdx) === 1);
      const hasAdjacentFileHelper =
        isEdgeFileMate &&
        otherHeavies.some((h) => Math.abs(h.fileIdx - toFileIdx) === 1);

      if (hasAdjacentRankHelper || hasAdjacentFileHelper) {
        return `${actor} closed out the game with a ladder mate – just like in the books!`;
      }
    }

    // 3. Back-rank mate: Rook/Queen delivers mate on the back rank while the mated king is on the same back rank trapped behind its own pawns/pieces
    const backRankIdx = move.color === 'w' ? 0 : 7;
    const pawnRankIdx = move.color === 'w' ? 1 : 6;
    if (
      isHeavyMover &&
      toRankIdx === backRankIdx &&
      kingRankIdx === backRankIdx &&
      kingFileIdx !== -1
    ) {
      let forwardBlocked = true;
      let friendlyPawnCount = 0;
      for (let df = -1; df <= 1; df++) {
        const nf = kingFileIdx + df;
        if (nf < 0 || nf >= 8) continue;
        const sq = board[pawnRankIdx][nf];
        if (!sq || sq.color !== matedColor) {
          forwardBlocked = false;
        } else if (sq.type === 'p') {
          friendlyPawnCount++;
        }
      }
      if (forwardBlocked && friendlyPawnCount >= 1) {
        return `${actor} delivered checkmate on the back rank—the king had no escape!`;
      }
    }

    // 4. Queen mate
    if (move.san.startsWith('Q')) {
      return `Checkmate! ${actor} delivered the final blow with the queen to seal the win.`;
    }
  } catch {
    // Fall through to default celebratory message
  }

  return `Checkmate! ${actor} closed out the game with a clean finish.`;
}

/**
 * Pure, deterministic Chess.com-style Coach commentary generator.
 * Grounded in actual board tactics, mate threats, and Stockfish's top line.
 */
export function generateCoachFeedback(
  move: AnalyzedMove,
  userColor?: 'w' | 'b'
): CoachFeedback {
  // Checkmate always receives dedicated checkmate commentary and "best" headline
  if (move.san.endsWith('#')) {
    return {
      headline: `${move.san} is best`,
      explanation: getCheckmateCommentary(move, userColor),
    };
  }

  const classification = move.classification ?? 'good';

  // Convert top engine move UCI to readable SAN
  const bestMoveUci = move.topLinesBefore?.[0]?.bestMoveUci;
  const bestSan =
    bestMoveUci
      ? uciLineToSan(move.fenBefore, [bestMoveUci], 1)[0] || bestMoveUci
      : 'the best move';

  // Tactical checks
  const isCheckmate = move.san.endsWith('#');
  const isCheck = move.san.endsWith('+');
  const playerMateBefore = toPlayerMate(move.evalBeforeMate, move.color);
  const playerMateAfter = toPlayerMate(move.evalAfterMate, move.color);

  const lostForcedMate =
    playerMateBefore !== null &&
    playerMateBefore > 0 &&
    (playerMateAfter === null || playerMateAfter <= 0);

  const allowsForcedMate = playerMateAfter !== null && playerMateAfter < 0;
  const hangingPiece = findHangingPieceName(move.fenAfter, move.color);

  switch (classification) {
    case 'book':
      return {
        headline: `${move.san} is a book move.`,
        explanation: `Standard opening theory in the ${move.openingName || 'opening'}.`,
      };

    case 'forced':
      return {
        headline: `${move.san} is forced.`,
        explanation: 'This was the only legal move available in the position.',
      };

    case 'brilliant':
      return {
        headline: `${move.san} is brilliant!!`,
        explanation:
          playerMateAfter !== null && playerMateAfter > 0
            ? `An unexpected sacrifice that forces checkmate in ${playerMateAfter}!`
            : 'An unexpected sacrifice that seizes a decisive tactical advantage.',
      };

    case 'great':
      return {
        headline: `${move.san} is a great move!`,
        explanation:
          'The only strong move in a critical position—every alternative gives up the edge.',
      };

    case 'best':
      if (isCheckmate) {
        return {
          headline: `${move.san} is the best move.`,
          explanation: 'Checkmate! A clinical finish to the game.',
        };
      }
      if (playerMateAfter !== null && playerMateAfter > 0) {
        return {
          headline: `${move.san} is the best move.`,
          explanation: `The strongest continuation, leading to a forced mate in ${playerMateAfter}.`,
        };
      }
      if (isCheck) {
        return {
          headline: `${move.san} is the best move.`,
          explanation: 'A sharp check that keeps maximum pressure on your opponent.',
        };
      }
      return {
        headline: `${move.san} is the best move.`,
        explanation: 'The most accurate choice on the board.',
      };

    case 'excellent':
    case 'good':
      return {
        headline: `${move.san} is ${classification}.`,
        explanation: 'A solid decision that keeps your position healthy.',
      };

    case 'inaccuracy':
      return {
        headline: `${move.san} is an inaccuracy.`,
        explanation: `A slight slip that gives your opponent a bit more play. ${bestSan} was cleaner.`,
      };

    case 'mistake':
      return {
        headline: `${move.san} is a mistake.`,
        explanation: hangingPiece
          ? `This leaves your ${hangingPiece} vulnerable and weakens your position. ${bestSan} was much stronger here.`
          : `This gives up control of the position. ${bestSan} was much stronger here.`,
      };

    case 'miss':
      return {
        headline: `${move.san} is a miss.`,
        explanation: lostForcedMate
          ? `You had a forced checkmate with ${bestSan}!`
          : `You walked past a major tactical chance—${bestSan} punished your opponent.`,
      };

    case 'blunder':
      if (allowsForcedMate) {
        return {
          headline: `${move.san} is a blunder.`,
          explanation: `This allows a forced checkmate! ${bestSan} was necessary.`,
        };
      }
      if (hangingPiece) {
        return {
          headline: `${move.san} is a blunder.`,
          explanation: `This leaves your ${hangingPiece} vulnerable. ${bestSan} kept you in the game.`,
        };
      }
      return {
        headline: `${move.san} is a blunder.`,
        explanation: `A critical oversight that swings the game. ${bestSan} was the right idea.`,
      };
  }
}
