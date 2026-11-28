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
 * Pure, deterministic Chess.com-style Coach commentary generator.
 * Grounded in actual board tactics, mate threats, and Stockfish's top line.
 */
export function generateCoachFeedback(move: AnalyzedMove): CoachFeedback {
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
