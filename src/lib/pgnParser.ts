import { Chess } from 'chess.js';
import { GameHeaders, ParsedGame, ParsedMove } from '@/types/chess';

export type { ParsedGame };

const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Pure, UI-independent PGN parser using chess.js.
 * Extracts headers, validates move sequence, and calculates per-ply metadata
 * (FEN before/after, legal move count, UCI notation, move numbering).
 */
export function parsePgn(pgnText: string): ParsedGame {
  const trimmed = pgnText?.trim();
  if (!trimmed) {
    throw new Error('Please paste a valid PGN.');
  }

  const chess = new Chess();
  try {
    chess.loadPgn(trimmed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid PGN format.';
    throw new Error(`Failed to parse PGN: ${message}`);
  }

  // Extract headers
  const rawHeaders: Record<string, string | null> =
    typeof chess.getHeaders === 'function' ? chess.getHeaders() : chess.header();

  const getHeader = (key: string): string | undefined => {
    const val =
      rawHeaders[key] ||
      rawHeaders[key.toLowerCase()] ||
      rawHeaders[key.toUpperCase()] ||
      undefined;
    return val && val !== '?' ? val : undefined;
  };

  const headers: GameHeaders = {
    white: getHeader('White') || 'White',
    black: getHeader('Black') || 'Black',
    whiteElo: getHeader('WhiteElo'),
    blackElo: getHeader('BlackElo'),
    result: getHeader('Result'),
    date: getHeader('Date'),
    event: getHeader('Event'),
  };

  // Extract history
  const historyMoves = chess.history({ verbose: true });
  if (!historyMoves || historyMoves.length === 0) {
    throw new Error('No valid moves found in this PGN.');
  }

  // Determine initial FEN (e.g. for custom starting positions)
  const initialFen = getHeader('FEN') || DEFAULT_FEN;

  // Replay move-by-move on a fresh instance to extract accurate per-ply data
  const replay = new Chess(initialFen);
  const moves: ParsedMove[] = [];

  for (let i = 0; i < historyMoves.length; i++) {
    const move = historyMoves[i];
    const fenBefore = replay.fen();
    const legalMoveCount = replay.moves().length;

    // Execute move
    replay.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });

    const fenAfter = replay.fen();
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`;

    moves.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: move.color,
      san: move.san,
      uci,
      from: move.from,
      to: move.to,
      fenBefore,
      fenAfter,
      legalMoveCount,
    });
  }

  return {
    headers,
    initialFen,
    moves,
    pgn: trimmed,
  };
}

/**
 * Converts a sequence of UCI moves starting from a given FEN into readable SAN notation.
 * Stops safely if any move is invalid or maxPlies is reached.
 */
export function uciLineToSan(fen: string, uciMoves: string[], maxPlies = 5): string[] {
  if (!fen || !uciMoves || uciMoves.length === 0 || maxPlies <= 0) return [];

  const sanMoves: string[] = [];
  try {
    const chess = new Chess(fen);
    const limit = Math.min(uciMoves.length, maxPlies);

    for (let i = 0; i < limit; i++) {
      const uci = uciMoves[i]?.trim();
      if (!uci || uci.length < 4) break;

      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length > 4 ? uci[4] : undefined;

      const moveResult = chess.move({ from, to, promotion });
      if (!moveResult) break;

      sanMoves.push(moveResult.san);
    }
  } catch {
    // Return whatever valid SAN moves were converted before failure
  }

  return sanMoves;
}
