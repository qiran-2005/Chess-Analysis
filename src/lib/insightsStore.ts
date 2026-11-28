import { Chess, Square } from 'chess.js';
import {
  AnalyzedMove,
  MoveClassification,
  ParsedGame,
  PieceLetter,
  PlayerPhaseGrades,
  SavedGameInsight,
} from '@/types/chess';

const STORAGE_KEY = 'chess-review-insights-v1';
const MAX_SAVED_GAMES = 200;
const EMPTY_INSIGHTS: SavedGameInsight[] = [];

const listeners = new Set<() => void>();
let cachedInsights: SavedGameInsight[] | null = null;

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

/**
 * Subscription helper for React's useSyncExternalStore (hydration-safe).
 */
export function subscribeInsights(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getServerInsightsSnapshot(): SavedGameInsight[] {
  return EMPTY_INSIGHTS;
}

/**
 * Reads all saved game insights from localStorage (sorted newest first).
 * Returns a referentially stable array for useSyncExternalStore.
 */
export function getSavedInsights(): SavedGameInsight[] {
  if (typeof window === 'undefined') return EMPTY_INSIGHTS;
  if (cachedInsights !== null) return cachedInsights;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cachedInsights = EMPTY_INSIGHTS;
      return cachedInsights;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedInsights = EMPTY_INSIGHTS;
      return cachedInsights;
    }
    const valid = (parsed as SavedGameInsight[])
      .filter((item) => item && typeof item.id === 'string' && typeof item.pgn === 'string')
      .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
      .slice(0, MAX_SAVED_GAMES);

    cachedInsights = valid;
    return cachedInsights;
  } catch {
    cachedInsights = EMPTY_INSIGHTS;
    return cachedInsights;
  }
}

function persistInsights(records: SavedGameInsight[]): SavedGameInsight[] {
  const capped = [...records]
    .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
    .slice(0, MAX_SAVED_GAMES);

  cachedInsights = capped;

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(capped));
    } catch {
      // If storage quota is exceeded, trim oldest half and retry once
      try {
        const trimmed = capped.slice(0, Math.max(10, Math.floor(capped.length / 2)));
        cachedInsights = trimmed;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      } catch {
        // Ignore storage errors
      }
    }
  }

  notifyListeners();
  return cachedInsights;
}

/**
 * Upserts a SavedGameInsight by `id` (updating if already present) and caps at 200 games.
 */
export function saveGameInsight(record: SavedGameInsight): SavedGameInsight[] {
  const existing = getSavedInsights();
  const filtered = existing.filter((item) => item.id !== record.id);
  return persistInsights([record, ...filtered]);
}

/**
 * Deletes a single saved insight by `id`.
 */
export function deleteGameInsight(id: string): SavedGameInsight[] {
  const existing = getSavedInsights();
  return persistInsights(existing.filter((item) => item.id !== id));
}

/**
 * Clears all saved game insights from localStorage.
 */
export function clearAllInsights(): void {
  cachedInsights = EMPTY_INSIGHTS;
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  notifyListeners();
}

/**
 * Deterministic 53-bit hash for deduplicating pasted PGNs without a Chess.com URL.
 */
function hashString(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const val = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return val.toString(36);
}

function reconstructPgn(parsedGame: ParsedGame): string {
  const { headers, moves } = parsedGame;
  const headerLines = [
    `[White "${headers.white}"]`,
    `[Black "${headers.black}"]`,
    headers.result ? `[Result "${headers.result}"]` : '',
    headers.date ? `[Date "${headers.date}"]` : '',
    headers.event ? `[Event "${headers.event}"]` : '',
    headers.whiteElo ? `[WhiteElo "${headers.whiteElo}"]` : '',
    headers.blackElo ? `[BlackElo "${headers.blackElo}"]` : '',
  ].filter(Boolean);

  const moveTokens: string[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const w = moves[i]?.san ?? '';
    const b = moves[i + 1]?.san ?? '';
    moveTokens.push(b ? `${num}. ${w} ${b}` : `${num}. ${w}`);
  }

  return `${headerLines.join('\n')}\n\n${moveTokens.join(' ')} ${headers.result ?? '*'}`.trim();
}

export interface BuildSavedGameInsightParams {
  parsedGame: ParsedGame;
  analyzedMoves: AnalyzedMove[];
  userColor: 'w' | 'b';
  userUsername?: string;
  accuracy: number;
  gameRating: number;
  phases: PlayerPhaseGrades;
  analyzedDepth: number;
  openingEco: string;
  openingName: string;
  pgn?: string;
  gameUrl?: string;
}

/**
 * Extracts a compact SavedGameInsight record from a completed game analysis.
 */
export function buildSavedGameInsight(
  params: BuildSavedGameInsightParams
): SavedGameInsight {
  const {
    parsedGame,
    analyzedMoves,
    userColor,
    userUsername,
    accuracy,
    gameRating,
    phases,
    analyzedDepth,
    openingEco,
    openingName,
    pgn,
    gameUrl,
  } = params;

  const { headers } = parsedGame;
  const first10Moves = parsedGame.moves
    .slice(0, 10)
    .map((m) => m.san)
    .join(' ');
  const deterministicKey = `${headers.date ?? ''}|${headers.white}|${headers.black}|${first10Moves}`;
  const id = gameUrl?.trim() || `pgn-${hashString(deterministicKey)}`;

  const rawResult = headers.result?.trim();
  let resultForUser: 'win' | 'loss' | 'draw' = 'draw';
  if (rawResult === '1-0') {
    resultForUser = userColor === 'w' ? 'win' : 'loss';
  } else if (rawResult === '0-1') {
    resultForUser = userColor === 'b' ? 'win' : 'loss';
  }

  const classifications: Record<MoveClassification, number> = {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    forced: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };

  const blunderedPieces: Record<PieceLetter, number> = {
    p: 0,
    n: 0,
    b: 0,
    r: 0,
    q: 0,
    k: 0,
  };

  const userMoves = analyzedMoves.filter((m) => m.color === userColor);
  let bookMoveCount = 0;

  for (const move of userMoves) {
    if (move.isBookMove) {
      bookMoveCount++;
    }
    if (move.classification && classifications[move.classification] !== undefined) {
      classifications[move.classification]++;
    }
    if (
      move.classification === 'mistake' ||
      move.classification === 'miss' ||
      move.classification === 'blunder'
    ) {
      try {
        const chess = new Chess(move.fenBefore);
        const piece = chess.get(move.from as Square);
        if (piece && blunderedPieces[piece.type] !== undefined) {
          blunderedPieces[piece.type]++;
        }
      } catch {
        // Ignore malformed FEN
      }
    }
  }

  const resolvedUsername =
    userUsername?.trim() || (userColor === 'w' ? headers.white : headers.black);

  return {
    id,
    savedAt: Date.now(),
    pgn: pgn || parsedGame.pgn || reconstructPgn(parsedGame),
    analyzedDepth,
    headers,
    userColor,
    userUsername: resolvedUsername,
    resultForUser,
    openingEco,
    openingName,
    bookMoveCount,
    totalMoves: userMoves.length,
    accuracy,
    gameRating,
    phases,
    classifications,
    blunderedPieces,
  };
}
