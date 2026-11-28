export type ChessComTimeClass = 'rapid' | 'blitz' | 'bullet' | 'daily';

export interface ChessComGameItem {
  id: string;
  pgn: string;
  white: {
    username: string;
    rating: number;
    result: string;
  };
  black: {
    username: string;
    rating: number;
    result: string;
  };
  timeClass: ChessComTimeClass;
  endTime: number;
  playerColor: 'white' | 'black';
  outcome: 'Win' | 'Loss' | 'Draw';
}

interface RawChessComPlayer {
  username: string;
  rating: number;
  result: string;
}

interface RawChessComGame {
  url: string;
  pgn?: string;
  rules: string;
  time_class: string;
  end_time: number;
  white: RawChessComPlayer;
  black: RawChessComPlayer;
}

const DRAW_RESULTS = new Set([
  'agreed',
  'repetition',
  'stalemate',
  'insufficient',
  '50move',
  'timevsinsufficient',
]);

function mapResultToOutcome(result: string): 'Win' | 'Loss' | 'Draw' {
  if (result === 'win') return 'Win';
  if (DRAW_RESULTS.has(result)) return 'Draw';
  return 'Loss';
}

function normalizeTimeClass(raw: string): ChessComTimeClass {
  if (raw === 'rapid' || raw === 'blitz' || raw === 'bullet' || raw === 'daily') {
    return raw;
  }
  return 'blitz';
}

async function fetchArchiveGames(archiveUrl: string): Promise<RawChessComGame[]> {
  const res = await fetch(archiveUrl);
  if (!res.ok) {
    throw new Error('Failed to fetch game archive from Chess.com.');
  }
  const data = (await res.json()) as { games?: RawChessComGame[] };
  return Array.isArray(data.games) ? data.games : [];
}

/**
 * Fetches up to 25 recent standard chess games with PGNs for a Chess.com username
 * using Chess.com's unauthenticated Public API.
 */
export async function fetchRecentChessComGames(
  username: string
): Promise<ChessComGameItem[]> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser) {
    throw new Error('Please enter a Chess.com username.');
  }

  const archivesRes = await fetch(
    `https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}/games/archives`
  );

  if (archivesRes.status === 404) {
    throw new Error('Player not found on Chess.com.');
  }
  if (!archivesRes.ok) {
    throw new Error('Failed to reach Chess.com. Please try again.');
  }

  const archivesData = (await archivesRes.json()) as { archives?: string[] };
  const archives = archivesData.archives;

  if (!archives || archives.length === 0) {
    throw new Error('No recent games found for this player.');
  }

  // Fetch most recent monthly archive
  const latestArchiveUrl = archives[archives.length - 1];
  let rawGames = await fetchArchiveGames(latestArchiveUrl);
  let standardGames = rawGames.filter((g) => g.rules === 'chess' && Boolean(g.pgn));

  // If fewer than 10 standard games and an earlier archive exists, fetch the previous month too
  if (standardGames.length < 10 && archives.length >= 2) {
    const prevArchiveUrl = archives[archives.length - 2];
    const prevRawGames = await fetchArchiveGames(prevArchiveUrl);
    rawGames = [...rawGames, ...prevRawGames];
    standardGames = rawGames.filter((g) => g.rules === 'chess' && Boolean(g.pgn));
  }

  if (standardGames.length === 0) {
    throw new Error('No recent standard chess games found for this player.');
  }

  // Sort newest first by end_time descending and take latest 25
  const sorted = [...standardGames]
    .sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0))
    .slice(0, 25);

  return sorted.map((g) => {
    const isWhite = g.white.username.toLowerCase() === cleanUser;
    const playerColor: 'white' | 'black' = isWhite ? 'white' : 'black';
    const playerResult = isWhite ? g.white.result : g.black.result;

    return {
      id: g.url,
      pgn: g.pgn as string,
      white: {
        username: g.white.username,
        rating: g.white.rating,
        result: g.white.result,
      },
      black: {
        username: g.black.username,
        rating: g.black.rating,
        result: g.black.result,
      },
      timeClass: normalizeTimeClass(g.time_class),
      endTime: g.end_time,
      playerColor,
      outcome: mapResultToOutcome(playerResult),
    };
  });
}
