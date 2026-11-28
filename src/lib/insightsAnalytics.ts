import {
  GamePhase,
  MoveClassification,
  PieceLetter,
  SavedGameInsight,
} from '@/types/chess';

export interface InsightsFilter {
  color: 'all' | 'w' | 'b';
  username?: string;
}

export interface AccuracyTrendPoint {
  id: string;
  index: number;
  dateLabel: string;
  accuracy: number;
  resultForUser: 'win' | 'loss' | 'draw';
  opponent: string;
  openingName: string;
}

export interface ColorSplitStats {
  games: number;
  winRate: number;
  avgAccuracy: number;
}

export interface OverviewStats {
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  drawRate: number;
  lossRate: number;
  avgAccuracy: number;
  avgGameRating: number;
  whiteStats: ColorSplitStats;
  blackStats: ColorSplitStats;
  accuracyTrend: AccuracyTrendPoint[];
}

export interface AggregatedPhaseStat {
  phase: GamePhase;
  label: string;
  avgAccuracy: number | null;
  gamesReached: number;
  grade: MoveClassification | null;
}

export interface PhaseStatsResult {
  phases: AggregatedPhaseStat[];
  strongestPhase: GamePhase | null;
  weakestPhase: GamePhase | null;
}

export interface OpeningStatRow {
  key: string;
  eco: string;
  name: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  avgAccuracy: number;
  avgBookMoves: number;
}

export interface ClassificationStatRow {
  classification: MoveClassification;
  totalCount: number;
  perGame: number;
}

export interface PieceErrorRow {
  piece: PieceLetter;
  label: string;
  count: number;
  percentage: number;
}

export interface MistakeStatsResult {
  totalMoves: number;
  totalErrors: number;
  classificationRows: ClassificationStatRow[];
  pieceRows: PieceErrorRow[];
}

const ALL_CLASSIFICATIONS: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'book',
  'excellent',
  'good',
  'forced',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

const PIECE_LABELS: Record<PieceLetter, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const ALL_PIECES: PieceLetter[] = ['p', 'n', 'b', 'r', 'q', 'k'];

function accuracyToGrade(accuracy: number): MoveClassification {
  if (accuracy >= 93) return 'best';
  if (accuracy >= 86) return 'excellent';
  if (accuracy >= 78) return 'good';
  if (accuracy >= 68) return 'inaccuracy';
  if (accuracy >= 55) return 'mistake';
  return 'blunder';
}

function parseGameTimestamp(game: SavedGameInsight): number {
  const rawDate = game.headers.date?.trim();
  if (rawDate && !rawDate.includes('?')) {
    const normalized = rawDate.replace(/\./g, '-');
    const parsed = Date.parse(normalized);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  return game.savedAt || 0;
}

function formatDateLabel(game: SavedGameInsight): string {
  const rawDate = game.headers.date?.trim();
  if (rawDate && !rawDate.includes('?')) {
    const normalized = rawDate.replace(/\./g, '-');
    const parsed = Date.parse(normalized);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
    }
  }
  if (game.savedAt) {
    return new Date(game.savedAt).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  }
  return '';
}

function computeColorSplit(games: SavedGameInsight[]): ColorSplitStats {
  if (games.length === 0) {
    return { games: 0, winRate: 0, avgAccuracy: 0 };
  }
  const wins = games.filter((g) => g.resultForUser === 'win').length;
  const sumAcc = games.reduce((sum, g) => sum + g.accuracy, 0);
  return {
    games: games.length,
    winRate: Math.round((wins / games.length) * 1000) / 10,
    avgAccuracy: Math.round((sumAcc / games.length) * 10) / 10,
  };
}

/**
 * Filters saved game insights by user color and optional case-insensitive username.
 */
export function filterInsights(
  games: SavedGameInsight[],
  filter: InsightsFilter
): SavedGameInsight[] {
  const cleanUser = filter.username?.trim().toLowerCase();

  return games.filter((g) => {
    if (filter.color !== 'all' && g.userColor !== filter.color) {
      return false;
    }
    if (cleanUser && cleanUser !== 'all' && g.userUsername.toLowerCase() !== cleanUser) {
      return false;
    }
    return true;
  });
}

/**
 * Computes overview KPIs, White/Black splits, and chronological accuracy trend.
 */
export function computeOverviewStats(games: SavedGameInsight[]): OverviewStats {
  const totalGames = games.length;
  if (totalGames === 0) {
    return {
      totalGames: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      winRate: 0,
      drawRate: 0,
      lossRate: 0,
      avgAccuracy: 0,
      avgGameRating: 0,
      whiteStats: { games: 0, winRate: 0, avgAccuracy: 0 },
      blackStats: { games: 0, winRate: 0, avgAccuracy: 0 },
      accuracyTrend: [],
    };
  }

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let sumAcc = 0;
  let sumRating = 0;

  for (const g of games) {
    if (g.resultForUser === 'win') wins++;
    else if (g.resultForUser === 'draw') draws++;
    else losses++;
    sumAcc += g.accuracy;
    sumRating += g.gameRating;
  }

  const whiteGames = games.filter((g) => g.userColor === 'w');
  const blackGames = games.filter((g) => g.userColor === 'b');

  // Reverse first so same-day batch games preserve chronological oldest -> newest order
  const chronological = [...games]
    .reverse()
    .sort((a, b) => parseGameTimestamp(a) - parseGameTimestamp(b));

  const accuracyTrend: AccuracyTrendPoint[] = chronological.map((g, idx) => ({
    id: g.id,
    index: idx + 1,
    dateLabel: formatDateLabel(g),
    accuracy: g.accuracy,
    resultForUser: g.resultForUser,
    opponent: g.userColor === 'w' ? g.headers.black : g.headers.white,
    openingName: g.openingName || 'Unknown Opening',
  }));

  return {
    totalGames,
    wins,
    draws,
    losses,
    winRate: Math.round((wins / totalGames) * 1000) / 10,
    drawRate: Math.round((draws / totalGames) * 1000) / 10,
    lossRate: Math.round((losses / totalGames) * 1000) / 10,
    avgAccuracy: Math.round((sumAcc / totalGames) * 10) / 10,
    avgGameRating: Math.round(sumRating / totalGames / 10) * 10,
    whiteStats: computeColorSplit(whiteGames),
    blackStats: computeColorSplit(blackGames),
    accuracyTrend,
  };
}

/**
 * Computes average accuracy and grade across Opening, Middlegame, and Endgame.
 */
export function computePhaseStats(games: SavedGameInsight[]): PhaseStatsResult {
  const phaseConfigs: { phase: GamePhase; label: string }[] = [
    { phase: 'opening', label: 'Opening' },
    { phase: 'middlegame', label: 'Middlegame' },
    { phase: 'endgame', label: 'Endgame' },
  ];

  const phases: AggregatedPhaseStat[] = phaseConfigs.map(({ phase, label }) => {
    const valid = games.filter(
      (g) => g.phases?.[phase]?.accuracy !== null && g.phases?.[phase]?.accuracy !== undefined
    );
    const gamesReached = valid.length;
    if (gamesReached === 0) {
      return { phase, label, avgAccuracy: null, gamesReached: 0, grade: null };
    }

    const sum = valid.reduce((acc, g) => acc + (g.phases[phase].accuracy ?? 0), 0);
    const avgAccuracy = Math.round((sum / gamesReached) * 10) / 10;

    return {
      phase,
      label,
      avgAccuracy,
      gamesReached,
      grade: accuracyToGrade(avgAccuracy),
    };
  });

  const reached = phases.filter((p) => p.avgAccuracy !== null);
  let strongestPhase: GamePhase | null = null;
  let weakestPhase: GamePhase | null = null;

  if (reached.length >= 1) {
    const sorted = [...reached].sort(
      (a, b) => (b.avgAccuracy ?? 0) - (a.avgAccuracy ?? 0)
    );
    strongestPhase = sorted[0].phase;
    if (sorted.length >= 2) {
      weakestPhase = sorted[sorted.length - 1].phase;
    }
  }

  return { phases, strongestPhase, weakestPhase };
}

/**
 * Groups games by ECO + Opening Name and computes win rates, accuracy, and book depth.
 */
export function computeOpeningStats(games: SavedGameInsight[]): OpeningStatRow[] {
  const map = new Map<
    string,
    {
      eco: string;
      name: string;
      games: number;
      wins: number;
      draws: number;
      losses: number;
      sumAcc: number;
      sumBook: number;
    }
  >();

  for (const g of games) {
    const eco = g.openingEco?.trim() || '';
    const name = g.openingName?.trim() || 'Unknown Opening';
    const key = `${eco}::${name}`;

    const entry = map.get(key) ?? {
      eco,
      name,
      games: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      sumAcc: 0,
      sumBook: 0,
    };

    entry.games++;
    if (g.resultForUser === 'win') entry.wins++;
    else if (g.resultForUser === 'draw') entry.draws++;
    else entry.losses++;

    entry.sumAcc += g.accuracy;
    entry.sumBook += g.bookMoveCount;
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([key, e]) => ({
      key,
      eco: e.eco,
      name: e.name,
      games: e.games,
      wins: e.wins,
      draws: e.draws,
      losses: e.losses,
      winRate: Math.round((e.wins / e.games) * 1000) / 10,
      avgAccuracy: Math.round((e.sumAcc / e.games) * 10) / 10,
      avgBookMoves: Math.round((e.sumBook / e.games) * 10) / 10,
    }))
    .sort((a, b) => {
      if (b.games !== a.games) return b.games - a.games;
      return b.avgAccuracy - a.avgAccuracy;
    });
}

/**
 * Aggregates move quality classifications and errors by moved piece across all games.
 */
export function computeMistakeStats(games: SavedGameInsight[]): MistakeStatsResult {
  const totalGames = games.length;
  const classTotals: Record<MoveClassification, number> = {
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

  const pieceTotals: Record<PieceLetter, number> = {
    p: 0,
    n: 0,
    b: 0,
    r: 0,
    q: 0,
    k: 0,
  };

  let totalMoves = 0;

  for (const g of games) {
    totalMoves += g.totalMoves;
    for (const c of ALL_CLASSIFICATIONS) {
      classTotals[c] += g.classifications?.[c] ?? 0;
    }
    for (const p of ALL_PIECES) {
      pieceTotals[p] += g.blunderedPieces?.[p] ?? 0;
    }
  }

  const classificationRows: ClassificationStatRow[] = ALL_CLASSIFICATIONS.map((c) => ({
    classification: c,
    totalCount: classTotals[c],
    perGame: totalGames > 0 ? Math.round((classTotals[c] / totalGames) * 10) / 10 : 0,
  }));

  const totalErrors = ALL_PIECES.reduce((sum, p) => sum + pieceTotals[p], 0);

  const pieceRows: PieceErrorRow[] = ALL_PIECES.map((p) => ({
    piece: p,
    label: PIECE_LABELS[p],
    count: pieceTotals[p],
    percentage:
      totalErrors > 0 ? Math.round((pieceTotals[p] / totalErrors) * 1000) / 10 : 0,
  })).sort((a, b) => b.count - a.count);

  return {
    totalMoves,
    totalErrors,
    classificationRows,
    pieceRows,
  };
}

export interface StudyRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'strength';
  category: 'phase' | 'opening' | 'tactics' | 'piece' | 'color';
  title: string;
  metricBadge: string;
  summary: string;
  actionTip: string;
  relatedGameIds: string[];
}

const PHASE_DRILL_TIPS: Record<GamePhase, string> = {
  opening:
    'Review the first out-of-book move in these games and check core piece development principles.',
  middlegame:
    'Before committing to a plan, scan for undefended pieces and candidate pawn breaks.',
  endgame:
    'Activate your king early, push passed pawns, and drill basic rook and pawn endgames.',
};

/**
 * Generates up to 4 prioritized, data-backed study recommendations from saved games.
 */
export function generateStudyPlan(
  games: SavedGameInsight[]
): StudyRecommendation[] {
  if (games.length < 3) {
    return [
      {
        id: 'more-games',
        priority: 'medium',
        category: 'tactics',
        title: 'Analyze a Few More Games',
        metricBadge: `${games.length} / 3 games`,
        summary:
          'Your personal study plan unlocks pattern detection once at least 3 games are analyzed.',
        actionTip:
          'Use Load Game → Batch Analyze on Chess.com to quickly build your sample.',
        relatedGameIds: games.slice(0, 3).map((g) => g.id),
      },
    ];
  }

  const recommendations: StudyRecommendation[] = [];
  const overview = computeOverviewStats(games);
  const phaseStats = computePhaseStats(games);
  const openingStats = computeOpeningStats(games);
  const mistakeStats = computeMistakeStats(games);

  // 1. Weakest Phase Leak (phases with gamesReached >= 2)
  const eligiblePhases = phaseStats.phases.filter(
    (p) => p.gamesReached >= 2 && p.avgAccuracy !== null
  );
  if (eligiblePhases.length > 0) {
    const sortedAsc = [...eligiblePhases].sort(
      (a, b) => (a.avgAccuracy ?? 100) - (b.avgAccuracy ?? 100)
    );
    const weakest = sortedAsc[0];
    const strongest = sortedAsc[sortedAsc.length - 1];
    const weakAcc = weakest.avgAccuracy ?? 0;
    const strongAcc = strongest.avgAccuracy ?? weakAcc;

    const isHigh = weakAcc < 80 || strongAcc - weakAcc >= 5;
    const worstPhaseGames = [...games]
      .filter(
        (g) =>
          g.phases?.[weakest.phase]?.accuracy !== null &&
          g.phases?.[weakest.phase]?.accuracy !== undefined
      )
      .sort(
        (a, b) =>
          (a.phases[weakest.phase].accuracy ?? 100) -
          (b.phases[weakest.phase].accuracy ?? 100)
      )
      .slice(0, 3)
      .map((g) => g.id);

    recommendations.push({
      id: `phase-${weakest.phase}`,
      priority: isHigh ? 'high' : 'medium',
      category: 'phase',
      title: `Tighten Up Your ${weakest.label}s`,
      metricBadge: `${weakAcc.toFixed(1)}% acc`,
      summary: `Your ${weakest.label.toLowerCase()} accuracy (${weakAcc.toFixed(
        1
      )}%) is your lowest across ${weakest.gamesReached} games${
        strongest.phase !== weakest.phase
          ? `, trailing your ${strongest.label.toLowerCase()} (${strongAcc.toFixed(1)}%)`
          : ''
      }.`,
      actionTip: PHASE_DRILL_TIPS[weakest.phase],
      relatedGameIds: worstPhaseGames,
    });
  }

  // 2. Leaky Opening (games >= 2 and below overall winRate or avgAccuracy)
  const candidateOpenings = openingStats.filter(
    (o) =>
      o.games >= 2 &&
      (o.winRate < overview.winRate || o.avgAccuracy < overview.avgAccuracy)
  );
  if (candidateOpenings.length > 0) {
    const worstOpening = [...candidateOpenings].sort((a, b) => {
      if (a.winRate !== b.winRate) return a.winRate - b.winRate;
      return a.avgAccuracy - b.avgAccuracy;
    })[0];

    const matchingGames = [...games]
      .filter((g) => {
        const key = `${g.openingEco?.trim() || ''}::${
          g.openingName?.trim() || 'Unknown Opening'
        }`;
        return key === worstOpening.key;
      })
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 3)
      .map((g) => g.id);

    recommendations.push({
      id: `opening-${worstOpening.key}`,
      priority:
        worstOpening.winRate < 40 || worstOpening.avgAccuracy < 75
          ? 'high'
          : 'medium',
      category: 'opening',
      title: `Shore Up the ${worstOpening.name}`,
      metricBadge: `${worstOpening.winRate.toFixed(0)}% win · ${worstOpening.avgAccuracy.toFixed(1)}% acc`,
      summary: `In ${worstOpening.games} games with ${worstOpening.name}, you averaged ${worstOpening.avgBookMoves.toFixed(
        1
      )} book moves and scored ${worstOpening.winRate.toFixed(0)}% wins.`,
      actionTip:
        'Review the first out-of-book move in each game below to spot recurring early inaccuracies.',
      relatedGameIds: matchingGames,
    });
  }

  // 3. Most Error-Prone Piece (non-king, totalErrors >= 3)
  if (mistakeStats.totalErrors >= 3) {
    const topPiece = mistakeStats.pieceRows.find(
      (p) => p.piece !== 'k' && p.count > 0
    );
    if (topPiece) {
      const pieceGames = [...games]
        .filter((g) => (g.blunderedPieces?.[topPiece.piece] ?? 0) > 0)
        .sort(
          (a, b) =>
            (b.blunderedPieces?.[topPiece.piece] ?? 0) -
            (a.blunderedPieces?.[topPiece.piece] ?? 0)
        )
        .slice(0, 3)
        .map((g) => g.id);

      recommendations.push({
        id: `piece-${topPiece.piece}`,
        priority: topPiece.percentage >= 35 ? 'high' : 'medium',
        category: 'piece',
        title: `Watch Your ${topPiece.label} Moves`,
        metricBadge: `${Math.round(topPiece.percentage)}% of errors`,
        summary: `${topPiece.label} moves accounted for ${topPiece.count} of your ${mistakeStats.totalErrors} mistakes, misses, and blunders.`,
        actionTip: `Double-check tactical squares and undefended defenders before moving your ${topPiece.label.toLowerCase()}.`,
        relatedGameIds: pieceGames,
      });
    }
  }

  // 4. Blunder / Tactical Conversion Check or Strength Highlight
  const totalBlundersAndMisses = games.reduce(
    (sum, g) =>
      sum + (g.classifications?.blunder ?? 0) + (g.classifications?.miss ?? 0),
    0
  );
  const blundersPerGame = totalBlundersAndMisses / games.length;

  if (blundersPerGame >= 1.5) {
    const worstBlunderGames = [...games]
      .sort(
        (a, b) =>
          (b.classifications?.blunder ?? 0) +
          (b.classifications?.miss ?? 0) -
          ((a.classifications?.blunder ?? 0) + (a.classifications?.miss ?? 0))
      )
      .slice(0, 3)
      .map((g) => g.id);

    recommendations.push({
      id: 'tactics-blunders',
      priority: 'high',
      category: 'tactics',
      title: 'Cut Down on Tactical Blunders',
      metricBadge: `${blundersPerGame.toFixed(1)} blunders/game`,
      summary: `You averaged ${blundersPerGame.toFixed(
        1
      )} blunders or missed wins per game, which swings winning positions.`,
      actionTip:
        'Pause for checks, captures, and threats (both yours and your opponent’s) before moving.',
      relatedGameIds: worstBlunderGames,
    });
  } else if (overview.avgAccuracy >= 88 && eligiblePhases.length > 0) {
    const strongest = [...eligiblePhases].sort(
      (a, b) => (b.avgAccuracy ?? 0) - (a.avgAccuracy ?? 0)
    )[0];
    const bestPhaseGames = [...games]
      .filter((g) => g.phases?.[strongest.phase]?.accuracy !== null)
      .sort(
        (a, b) =>
          (b.phases[strongest.phase].accuracy ?? 0) -
          (a.phases[strongest.phase].accuracy ?? 0)
      )
      .slice(0, 3)
      .map((g) => g.id);

    recommendations.push({
      id: `strength-${strongest.phase}`,
      priority: 'strength',
      category: 'phase',
      title: `Elite ${strongest.label} Precision`,
      metricBadge: `${(strongest.avgAccuracy ?? 0).toFixed(1)}% acc`,
      summary: `You are averaging ${overview.avgAccuracy.toFixed(
        1
      )}% overall accuracy and dominating the ${strongest.label.toLowerCase()}.`,
      actionTip:
        'Keep challenging higher-rated opponents and practicing sharp endgames to push even higher.',
      relatedGameIds: bestPhaseGames,
    });
  }

  const priorityOrder: Record<StudyRecommendation['priority'], number> = {
    high: 0,
    medium: 1,
    strength: 2,
  };

  return recommendations
    .sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])
    .slice(0, 4);
}
