import {
  AnalyzedMove,
  EngineDepthPreset,
  EngineLine,
  GameAnalysisResult,
  ParsedGame,
  SavedGameInsight,
} from '@/types/chess';
import { parsePgn } from '@/lib/pgnParser';
import { getStockfishService } from '@/lib/stockfishWorker';
import {
  evalToExpectedPoints,
  toPlayerExpectedPoints,
  calculateDeltaE,
  calculateMoveAccuracy,
  calculateGameAccuracy,
  assignGamePhases,
  calculatePhaseGrades,
  estimateGameRating,
} from '@/lib/chessMath';
import { applyOpeningBook } from '@/lib/openings';
import { classifyGameMoves } from '@/lib/classifier';
import { buildSavedGameInsight } from '@/lib/insightsStore';

export interface RunFullGameAnalysisOptions {
  depth: EngineDepthPreset;
  userColor: 'w' | 'b';
  userUsername?: string;
  gameId?: string;
  onProgress?: (completed: number, total: number) => void;
  signal?: AbortSignal;
}

export interface FullGameAnalysisOutput {
  parsedGame: ParsedGame;
  evaluations: EngineLine[][];
  analysisResult: GameAnalysisResult;
  savedInsight: SavedGameInsight;
}

/**
 * Shared client-side analysis pipeline used by both single-game review and batch analysis.
 * Guarantees identical Stockfish evaluation, Expected Points math, Opening Book,
 * 10-tier Classification, Phase Grades, and Game Rating calculations.
 */
export async function runFullGameAnalysis(
  pgnOrGame: string | ParsedGame,
  options: RunFullGameAnalysisOptions
): Promise<FullGameAnalysisOutput> {
  const { depth, userColor, userUsername, gameId, onProgress, signal } = options;

  const parsedGame =
    typeof pgnOrGame === 'string' ? parsePgn(pgnOrGame) : pgnOrGame;

  const stockfish = getStockfishService();
  const evaluations = await stockfish.analyzeGamePositions(parsedGame, {
    depth,
    onProgress: (p) => onProgress?.(p.completed, p.total),
    signal,
  });

  if (signal?.aborted) {
    throw new Error('Analysis aborted');
  }

  // Combine parsed moves + raw engine evaluations into AnalyzedMove[]
  const rawAnalyzedMoves: AnalyzedMove[] = parsedGame.moves.map((m, i) => {
    const linesBefore = evaluations[i] || [];
    const linesAfter = evaluations[i + 1] || [];
    const topBefore = linesBefore[0];
    const topAfter = linesAfter[0];

    const evalBeforeCp = topBefore?.scoreCp ?? null;
    const evalBeforeMate = topBefore?.scoreMate ?? null;
    const evalAfterCp = topAfter?.scoreCp ?? null;
    const evalAfterMate = topAfter?.scoreMate ?? null;

    const whiteEBefore = evalToExpectedPoints(evalBeforeCp, evalBeforeMate);
    const whiteEAfter = evalToExpectedPoints(evalAfterCp, evalAfterMate);

    const expectedPointsBefore = toPlayerExpectedPoints(whiteEBefore, m.color);
    const expectedPointsAfter = toPlayerExpectedPoints(whiteEAfter, m.color);

    const deltaE = calculateDeltaE(expectedPointsBefore, expectedPointsAfter);
    const moveAccuracy = calculateMoveAccuracy(deltaE);

    const isMateOrEmpty = m.san.endsWith('#') || linesAfter.length === 0;
    const continuationPv = isMateOrEmpty
      ? []
      : (topAfter?.pv ?? []).slice(0, 6);

    return {
      ...m,
      evalBeforeCp,
      evalBeforeMate,
      evalAfterCp,
      evalAfterMate,
      expectedPointsBefore,
      expectedPointsAfter,
      deltaE,
      moveAccuracy,
      topLinesBefore: linesBefore,
      continuationPv,
      isBookMove: false,
    };
  });

  // Apply exact-match opening book & strict stillInBook gate
  const { moves: bookMoves, openingName, eco } = applyOpeningBook(rawAnalyzedMoves);

  // Classify every move using Chess.com's 10-tier priority waterfall
  const classifiedMoves = classifyGameMoves(bookMoves);

  // Assign game phases (opening / middlegame / endgame)
  const phasedMoves = assignGamePhases(classifiedMoves);

  const whiteAccuracy = calculateGameAccuracy(phasedMoves, 'w');
  const blackAccuracy = calculateGameAccuracy(phasedMoves, 'b');
  const whiteGameRating = estimateGameRating(whiteAccuracy, 'w', parsedGame.headers);
  const blackGameRating = estimateGameRating(blackAccuracy, 'b', parsedGame.headers);
  const whitePhases = calculatePhaseGrades(phasedMoves, 'w');
  const blackPhases = calculatePhaseGrades(phasedMoves, 'b');

  const analysisResult: GameAnalysisResult = {
    headers: parsedGame.headers,
    moves: phasedMoves,
    whiteAccuracy,
    blackAccuracy,
    openingName,
    eco,
    whiteGameRating,
    blackGameRating,
    whitePhases,
    blackPhases,
  };

  const savedInsight = buildSavedGameInsight({
    parsedGame,
    analyzedMoves: phasedMoves,
    userColor,
    userUsername,
    accuracy: userColor === 'w' ? whiteAccuracy : blackAccuracy,
    gameRating: userColor === 'w' ? whiteGameRating : blackGameRating,
    phases: userColor === 'w' ? whitePhases : blackPhases,
    analyzedDepth: depth,
    openingEco: eco,
    openingName,
    pgn: typeof pgnOrGame === 'string' ? pgnOrGame : parsedGame.pgn,
    gameUrl: gameId,
  });

  return {
    parsedGame,
    evaluations,
    analysisResult,
    savedInsight,
  };
}
