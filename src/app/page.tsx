"use client";

import { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from "react";
import { Chess, Square } from "chess.js";
import { Volume2, VolumeX, RefreshCw, BarChart3 } from "lucide-react";
import BoardArea from "@/components/BoardArea";
import ReviewPanel from "@/components/ReviewPanel";
import SummaryPanel from "@/components/SummaryPanel";
import GameImporter, { LoadGameOptions } from "@/components/GameImporter";
import InsightsDashboard from "@/components/InsightsDashboard";
import {
  ParsedGame,
  EngineLine,
  AnalyzedMove,
  RetryState,
  PlayerPhaseGrades,
  EngineDepthPreset,
  DEPTH_PRESETS,
  SavedGameInsight,
} from "@/types/chess";
import { getStockfishService, AnalysisProgress } from "@/lib/stockfishWorker";
import {
  evalToExpectedPoints,
  toPlayerExpectedPoints,
} from "@/lib/chessMath";
import { runFullGameAnalysis } from "@/lib/analyzePipeline";
import {
  KeyMomentFilter,
  KeyMomentSide,
  getKeyMomentPlies,
} from "@/lib/classifier";
import { uciLineToSan, parsePgn } from "@/lib/pgnParser";
import {
  getSavedInsights,
  saveGameInsight,
  deleteGameInsight,
  clearAllInsights,
  subscribeInsights,
  getServerInsightsSnapshot,
} from "@/lib/insightsStore";
import {
  isMuted,
  setMuted,
  subscribeMute,
  playSound,
  getSoundForMove,
} from "@/lib/soundManager";

const DEFAULT_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const DEPTH_STORAGE_KEY = "chess-review-depth";
const depthListeners = new Set<() => void>();

function getStoredDepth(): EngineDepthPreset {
  if (typeof window === "undefined") return 14;
  try {
    const raw = localStorage.getItem(DEPTH_STORAGE_KEY);
    if (raw === "12") return 12;
    if (raw === "18") return 18;
    return 14;
  } catch {
    return 14;
  }
}

function setStoredDepth(depth: EngineDepthPreset): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DEPTH_STORAGE_KEY, String(depth));
  } catch {
    // Ignore storage errors
  }
  depthListeners.forEach((l) => l());
}

function subscribeDepth(listener: () => void): () => void {
  depthListeners.add(listener);
  return () => {
    depthListeners.delete(listener);
  };
}

export default function HomePage() {
  const [parsedGame, setParsedGame] = useState<ParsedGame | null>(null);
  const [currentPly, setCurrentPly] = useState(0);
  const [boardOrientation, setBoardOrientation] = useState<"white" | "black">("white");
  const [panelMode, setPanelMode] = useState<"summary" | "review">("summary");
  const [retryState, setRetryState] = useState<RetryState | null>(null);
  const [keyMomentFilter, setKeyMomentFilter] = useState<KeyMomentFilter>("all");
  const [keyMomentSide, setKeyMomentSide] = useState<KeyMomentSide>("both");
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [activeView, setActiveView] = useState<"review" | "insights">("review");

  // Engine evaluation & Math Core state
  const [evaluations, setEvaluations] = useState<EngineLine[][] | null>(null);
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[] | null>(null);
  const [whiteAccuracy, setWhiteAccuracy] = useState<number | null>(null);
  const [blackAccuracy, setBlackAccuracy] = useState<number | null>(null);
  const [whiteGameRating, setWhiteGameRating] = useState<number | null>(null);
  const [blackGameRating, setBlackGameRating] = useState<number | null>(null);
  const [whitePhases, setWhitePhases] = useState<PlayerPhaseGrades | null>(null);
  const [blackPhases, setBlackPhases] = useState<PlayerPhaseGrades | null>(null);
  const [detectedOpening, setDetectedOpening] = useState<{ name: string; eco: string } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzedDepth, setAnalyzedDepth] = useState<EngineDepthPreset | null>(null);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const analysisRunIdRef = useRef<number>(0);
  const pendingPracticeColorRef = useRef<"w" | "b" | null>(null);
  const prevPlyRef = useRef<number>(0);
  const prevGameRef = useRef<ParsedGame | null>(null);
  const gameMetaRef = useRef<{
    userColor: "w" | "b";
    userUsername: string;
    gameUrl?: string;
    isSample: boolean;
  }>({
    userColor: "w",
    userUsername: "White",
    isSample: false,
  });

  const muted = useSyncExternalStore(subscribeMute, isMuted, () => false);
  const engineDepth = useSyncExternalStore<EngineDepthPreset>(
    subscribeDepth,
    getStoredDepth,
    () => 14
  );
  const savedInsights = useSyncExternalStore(
    subscribeInsights,
    getSavedInsights,
    getServerInsightsSnapshot
  );

  const totalPlies = parsedGame?.moves.length ?? 0;

  // Play move sound when stepping to ply > 0 (skip initial load, ply 0, and Strict Mode duplicates)
  useEffect(() => {
    if (parsedGame !== prevGameRef.current) {
      prevGameRef.current = parsedGame;
      prevPlyRef.current = currentPly;
      return;
    }

    if (!parsedGame || currentPly <= 0 || currentPly === prevPlyRef.current) {
      prevPlyRef.current = currentPly;
      return;
    }

    prevPlyRef.current = currentPly;
    const move = parsedGame.moves[currentPly - 1];
    if (move) {
      playSound(getSoundForMove(move, currentPly === parsedGame.moves.length));
    }
  }, [parsedGame, currentPly]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      getStockfishService().terminate();
    };
  }, []);

  // Run full game analysis with Stockfish 19 MultiPV 2 + Math Core + Opening Book
  const runAnalysisForGame = async (
    gameToAnalyze: ParsedGame,
    depthOverride?: EngineDepthPreset
  ) => {
    const depthToUse = depthOverride ?? engineDepth;
    const runId = ++analysisRunIdRef.current;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsAnalyzing(true);
    setAnalysisProgress({ completed: 0, total: gameToAnalyze.moves.length + 1 });

    // Clear previous analysis only when not re-analyzing on top of an existing review,
    // or clear cleanly if desired—note we preserve currentPly!
    setEvaluations(null);
    setAnalyzedMoves(null);
    setAnalyzedDepth(null);
    setWhiteAccuracy(null);
    setBlackAccuracy(null);
    setWhiteGameRating(null);
    setBlackGameRating(null);
    setWhitePhases(null);
    setBlackPhases(null);
    setDetectedOpening(null);

    try {
      const meta = gameMetaRef.current;
      const { evaluations: results, analysisResult, savedInsight } =
        await runFullGameAnalysis(gameToAnalyze, {
          depth: depthToUse,
          userColor: meta.userColor,
          userUsername: meta.userUsername,
          gameId: meta.gameUrl,
          onProgress: (completed, total) => {
            if (runId === analysisRunIdRef.current) {
              setAnalysisProgress({ completed, total });
            }
          },
          signal: controller.signal,
        });

      // Ignore stale results if another analysis run started or was aborted
      if (runId !== analysisRunIdRef.current || controller.signal.aborted) {
        return;
      }

      setEvaluations(results);
      setAnalyzedMoves(analysisResult.moves);
      setAnalyzedDepth(depthToUse);
      setWhiteAccuracy(analysisResult.whiteAccuracy);
      setBlackAccuracy(analysisResult.blackAccuracy);
      setWhiteGameRating(analysisResult.whiteGameRating);
      setBlackGameRating(analysisResult.blackGameRating);
      setWhitePhases(analysisResult.whitePhases);
      setBlackPhases(analysisResult.blackPhases);
      setDetectedOpening({
        name: analysisResult.openingName,
        eco: analysisResult.eco,
      });

      const practiceColor = pendingPracticeColorRef.current;
      pendingPracticeColorRef.current = null;
      if (practiceColor) {
        const mistakePlies = getKeyMomentPlies(
          analysisResult.moves,
          "mistakes",
          practiceColor
        );
        setPanelMode("review");
        setCurrentPly(
          mistakePlies.length > 0 ? mistakePlies[0] : Math.min(1, analysisResult.moves.length)
        );
      } else {
        setCurrentPly((prev) => Math.min(prev, analysisResult.moves.length));
        setPanelMode("summary");
      }

      // Auto-save to Local Insights Store (skip built-in Opera Game sample)
      if (!meta.isSample) {
        saveGameInsight(savedInsight);
      }
    } catch (err: unknown) {
      if (!(err instanceof Error && err.message === "Analysis aborted")) {
        console.error("Stockfish analysis error:", err);
      }
    } finally {
      if (runId === analysisRunIdRef.current) {
        setIsAnalyzing(false);
        setAnalysisProgress(null);
      }
    }
  };

  const handleStartAnalysis = () => {
    if (!parsedGame) return;
    void runAnalysisForGame(parsedGame, engineDepth);
  };

  const handleDepthChange = (newDepth: EngineDepthPreset) => {
    if (newDepth === engineDepth) return;
    setStoredDepth(newDepth);

    if (isAnalyzing && parsedGame) {
      // Abort in-flight worker run and restart cleanly at the new depth
      analysisRunIdRef.current++;
      abortControllerRef.current?.abort();
      setTimeout(() => {
        void runAnalysisForGame(parsedGame, newDepth);
      }, 35);
    }
  };

  // Whenever a new game is loaded, reset navigation, auto-orient, and optionally auto-analyze
  const handleGameLoaded = (game: ParsedGame, options?: LoadGameOptions) => {
    analysisRunIdRef.current++;
    abortControllerRef.current?.abort();

    const userColor: "w" | "b" = options?.preferredOrientation === "black" ? "b" : "w";
    const userUsername =
      options?.userUsername || (userColor === "w" ? game.headers.white : game.headers.black);
    const isSample =
      game.headers.event === "Paris Opera" &&
      game.headers.white === "Paul Morphy" &&
      game.headers.black === "Duke Karl / Count Isouard";

    gameMetaRef.current = {
      userColor,
      userUsername,
      gameUrl: options?.gameUrl,
      isSample,
    };

    setParsedGame(game);
    setActiveView("review");
    setCurrentPly(0);
    setBoardOrientation(options?.preferredOrientation ?? "white");

    if (options?.practiceColor) {
      pendingPracticeColorRef.current = options.practiceColor;
      setPanelMode("review");
      setKeyMomentFilter("mistakes");
      setKeyMomentSide(options.practiceColor);
    } else {
      pendingPracticeColorRef.current = null;
      setPanelMode("summary");
    }

    setRetryState(null);
    setEvaluations(null);
    setAnalyzedMoves(null);
    setAnalyzedDepth(null);
    setWhiteAccuracy(null);
    setBlackAccuracy(null);
    setWhiteGameRating(null);
    setBlackGameRating(null);
    setWhitePhases(null);
    setBlackPhases(null);
    setDetectedOpening(null);
    setIsAnalyzing(false);
    setAnalysisProgress(null);

    if (options?.autoAnalyze) {
      void runAnalysisForGame(game, engineDepth);
    }
  };

  const handleCancelAnalysis = () => {
    analysisRunIdRef.current++;
    abortControllerRef.current?.abort();
    setIsAnalyzing(false);
    setAnalysisProgress(null);
  };

  const handleSelectPly = (ply: number) => {
    setRetryState(null);
    setCurrentPly(Math.max(0, Math.min(totalPlies, ply)));
  };

  // Clicking "Start Review" sets currentPly to 1 if 0, and switches to Review mode
  const handleStartReview = () => {
    setRetryState(null);
    if (currentPly === 0 && (parsedGame?.moves.length ?? 0) > 0) {
      setCurrentPly(1);
    }
    setPanelMode("review");
  };

  // Compute current FEN based on active ply
  const currentFen = useMemo(() => {
    if (!parsedGame) return DEFAULT_FEN;
    if (currentPly === 0) return parsedGame.initialFen || DEFAULT_FEN;
    return parsedGame.moves[currentPly - 1]?.fenAfter || DEFAULT_FEN;
  }, [parsedGame, currentPly]);

  // Compute last move for square highlighting
  const lastMove = useMemo(() => {
    if (!parsedGame || currentPly === 0) return null;
    const move = parsedGame.moves[currentPly - 1];
    return move ? { from: move.from, to: move.to } : null;
  }, [parsedGame, currentPly]);

  // Currently active AnalyzedMove (null at ply 0 or before analysis)
  const currentMove = useMemo(() => {
    if (!analyzedMoves || currentPly === 0) return null;
    return analyzedMoves[currentPly - 1] ?? null;
  }, [analyzedMoves, currentPly]);

  // Retry Mode handlers (Task 11)
  const handleStartRetry = () => {
    if (!currentMove) return;
    const playerLabel = currentMove.color === "w" ? "White" : "Black";
    setRetryState({
      active: true,
      status: "prompt",
      feedback: `Find a better move for ${playerLabel}!`,
    });
  };

  const handleExitRetry = () => {
    setRetryState(null);
  };

  const handleShowSolution = () => {
    setRetryState(null);
  };

  const handleRetryPieceDrop = (sourceSquare: string, targetSquare: string | null): boolean => {
    if (!retryState?.active || !currentMove || !targetSquare) return false;
    if (retryState.status === "correct" || retryState.status === "close") return false;

    try {
      const tempChess = new Chess(currentMove.fenBefore);
      const movingPiece = tempChess.get(sourceSquare as Square);
      const isPromotion =
        movingPiece?.type === "p" &&
        ((movingPiece.color === "w" && targetSquare[1] === "8") ||
          (movingPiece.color === "b" && targetSquare[1] === "1"));

      const moveResult = tempChess.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: isPromotion ? "q" : undefined,
      });

      if (!moveResult) return false;

      const attemptedUci = `${moveResult.from}${moveResult.to}${moveResult.promotion ?? ""}`;
      const attemptedSan = moveResult.san;

      const topLine = currentMove.topLinesBefore?.[0];
      const secondLine = currentMove.topLinesBefore?.[1];
      const bestMoveUci = topLine?.bestMoveUci;
      const bestSan = bestMoveUci
        ? uciLineToSan(currentMove.fenBefore, [bestMoveUci], 1)[0] || bestMoveUci
        : "the best move";

      if (bestMoveUci && attemptedUci === bestMoveUci) {
        playSound(getSoundForMove({ san: attemptedSan }, tempChess.isGameOver()));
        setRetryState({
          active: true,
          status: "correct",
          attemptedFen: tempChess.fen(),
          feedback: `Brilliant find! ${attemptedSan} was the engine's best move.`,
        });
        return true;
      }

      if (attemptedUci === currentMove.uci) {
        playSound("illegal");
        setRetryState({
          active: true,
          status: "wrong",
          feedback: `${attemptedSan} was the move played in the game—try a different idea!`,
        });
        return false;
      }

      if (secondLine && attemptedUci === secondLine.bestMoveUci && topLine) {
        const e1 = toPlayerExpectedPoints(
          evalToExpectedPoints(topLine.scoreCp, topLine.scoreMate),
          currentMove.color
        );
        const e2 = toPlayerExpectedPoints(
          evalToExpectedPoints(secondLine.scoreCp, secondLine.scoreMate),
          currentMove.color
        );
        if (Math.abs(e1 - e2) <= 0.05) {
          playSound(getSoundForMove({ san: attemptedSan }, tempChess.isGameOver()));
          setRetryState({
            active: true,
            status: "close",
            attemptedFen: tempChess.fen(),
            feedback: `Nice! ${attemptedSan} is a solid improvement, though ${bestSan} was even stronger.`,
          });
          return true;
        }
      }

      playSound("illegal");
      setRetryState({
        active: true,
        status: "wrong",
        feedback: `${attemptedSan} isn't the strongest option here. Give it another shot!`,
      });
      return false;
    } catch {
      return false;
    }
  };

  // Current position's White-normalized evaluation for the Eval Bar (Task 8)
  const currentEval = useMemo<{ evalCp: number | null; evalMate: number | null }>(() => {
    if (analyzedMoves && analyzedMoves.length > 0) {
      if (currentPly === 0) {
        // Ply 0 before any moves
        const ply0Line = evaluations?.[0]?.[0];
        if (ply0Line) {
          return { evalCp: ply0Line.scoreCp ?? null, evalMate: ply0Line.scoreMate ?? null };
        }
        return { evalCp: 30, evalMate: null }; // Default +0.3 for initial position
      }
      const prevMove = analyzedMoves[currentPly - 1];
      if (prevMove) {
        return { evalCp: prevMove.evalAfterCp, evalMate: prevMove.evalAfterMate };
      }
    } else if (evaluations && evaluations[currentPly]?.[0]) {
      const line = evaluations[currentPly][0];
      return { evalCp: line.scoreCp ?? null, evalMate: line.scoreMate ?? null };
    }
    // Default before analysis
    return { evalCp: null, evalMate: null };
  }, [analyzedMoves, evaluations, currentPly]);

  const keyMomentPlies = useMemo(
    () => getKeyMomentPlies(analyzedMoves, keyMomentFilter, keyMomentSide),
    [analyzedMoves, keyMomentFilter, keyMomentSide]
  );

  const goToNextKeyMoment = useCallback(() => {
    const nextPly = keyMomentPlies.find((p) => p > currentPly);
    if (nextPly !== undefined) {
      setRetryState(null);
      setCurrentPly(nextPly);
    }
  }, [keyMomentPlies, currentPly]);

  const goToPrevKeyMoment = useCallback(() => {
    let prevPly: number | undefined;
    for (let i = keyMomentPlies.length - 1; i >= 0; i--) {
      if (keyMomentPlies[i] < currentPly) {
        prevPly = keyMomentPlies[i];
        break;
      }
    }
    if (prevPly !== undefined) {
      setRetryState(null);
      setCurrentPly(prevPly);
    }
  }, [keyMomentPlies, currentPly]);

  const handleReopenSavedGame = (insight: SavedGameInsight) => {
    try {
      const parsed = parsePgn(insight.pgn);
      setActiveView("review");
      handleGameLoaded(parsed, {
        preferredOrientation: insight.userColor === "b" ? "black" : "white",
        autoAnalyze: true,
        gameUrl: insight.id.startsWith("pgn-") ? undefined : insight.id,
        userUsername: insight.userUsername,
      });
    } catch (err) {
      console.error("Failed to reopen saved game:", err);
    }
  };

  const handlePracticeGame = (insight: SavedGameInsight) => {
    try {
      const parsed = parsePgn(insight.pgn);
      setActiveView("review");
      handleGameLoaded(parsed, {
        preferredOrientation: insight.userColor === "b" ? "black" : "white",
        autoAnalyze: true,
        gameUrl: insight.id.startsWith("pgn-") ? undefined : insight.id,
        userUsername: insight.userUsername,
        practiceColor: insight.userColor,
      });
    } catch (err) {
      console.error("Failed to open game for practice:", err);
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Disabled while modal or Insights dashboard is open or when typing in text fields
      if (isImporterOpen || activeView === "insights") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      // Flip board orientation
      if (e.key === "f" || e.key === "F") {
        setBoardOrientation((prev) => (prev === "white" ? "black" : "white"));
        return;
      }

      if (!parsedGame) return;

      // Key Moment jump shortcuts
      if ((e.shiftKey && e.key === "ArrowRight") || e.key === "k" || e.key === "K") {
        e.preventDefault();
        goToNextKeyMoment();
        return;
      }
      if ((e.shiftKey && e.key === "ArrowLeft") || e.key === "j" || e.key === "J") {
        e.preventDefault();
        goToPrevKeyMoment();
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        setRetryState(null);
        setCurrentPly((prev) => Math.min(totalPlies, prev + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setRetryState(null);
        setCurrentPly((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowUp" || e.key === "Home") {
        e.preventDefault();
        setRetryState(null);
        setCurrentPly(0);
      } else if (e.key === "ArrowDown" || e.key === "End") {
        e.preventDefault();
        setRetryState(null);
        setCurrentPly(totalPlies);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isImporterOpen, activeView, parsedGame, totalPlies, goToNextKeyMoment, goToPrevKeyMoment]);

  return (
    <div className="flex flex-col min-h-dvh overflow-x-hidden lg:h-screen lg:overflow-hidden">
      {/* ── Header Bar ───────────────────────────────────────────── */}
      <header
        className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-0 min-h-12 shrink-0"
        style={{ backgroundColor: "#262421", borderBottom: "1px solid #3c3a37" }}
      >
        <span className="text-white font-semibold text-sm tracking-wide shrink-0">
          Game Review
        </span>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Compact Engine Depth Selector */}
          <div className="flex items-center rounded-md bg-[#1e1c18] border border-[#3c3a37] p-0.5">
            {DEPTH_PRESETS.map((preset) => {
              const isActive = engineDepth === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => handleDepthChange(preset.value)}
                  title={preset.description}
                  className={`min-h-[36px] sm:min-h-0 px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#3c3a37] text-white border border-[#81b64c]/60"
                      : "text-neutral-400 hover:text-neutral-200 border border-transparent"
                  }`}
                >
                  <span className="hidden sm:inline">{preset.label} </span>
                  <span className="sm:hidden">D</span>
                  {preset.value}
                </button>
              );
            })}
          </div>

          {/* Re-analyze button when depth differs from current review */}
          {parsedGame &&
            analyzedMoves &&
            !isAnalyzing &&
            analyzedDepth !== null &&
            analyzedDepth !== engineDepth && (
              <button
                type="button"
                onClick={handleStartAnalysis}
                title={`Re-analyze current game at Depth ${engineDepth}`}
                className="min-h-[40px] sm:min-h-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold text-white bg-[#81b64c] hover:bg-[#95cc5c] transition-colors cursor-pointer"
              >
                <RefreshCw size={12} />
                <span className="hidden sm:inline">Re-analyze </span>
                <span>(D{engineDepth})</span>
              </button>
            )}

          <button
            type="button"
            onClick={() => setMuted(!muted)}
            title={muted ? "Unmute sounds" : "Mute sounds"}
            aria-label={muted ? "Unmute sounds" : "Mute sounds"}
            className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-2 flex items-center justify-center rounded text-neutral-300 hover:text-white hover:bg-[#363430] border border-[#3c3a37] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveView((prev) => (prev === "insights" ? "review" : "insights"))
            }
            title="Toggle Chess Insights Dashboard"
            className={`min-h-[40px] sm:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer border ${
              activeView === "insights"
                ? "text-white bg-[#3c3a37] border-[#81b64c]"
                : "text-neutral-200 hover:text-white bg-[#302e2b] hover:bg-[#3c3a37] border-[#3c3a37]"
            }`}
          >
            <BarChart3 size={14} className="text-[#81b64c]" />
            <span>
              <span className="hidden sm:inline">Insights </span>({savedInsights.length})
            </span>
          </button>
          <button
            onClick={() => setIsImporterOpen(true)}
            className="min-h-[40px] sm:min-h-0 load-pgn-btn px-3 sm:px-4 py-1.5 rounded text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            Load Game
          </button>
        </div>
      </header>

      {activeView === "insights" ? (
        <InsightsDashboard
          insights={savedInsights}
          onBackToReview={() => setActiveView("review")}
          onOpenImporter={() => setIsImporterOpen(true)}
          onReviewGame={handleReopenSavedGame}
          onPracticeGame={handlePracticeGame}
          onDeleteInsight={(id) => deleteGameInsight(id)}
          onClearAll={() => clearAllInsights()}
        />
      ) : (
        /* ── Main 2-Column Layout ─────────────────────────────────── */
        <main className="flex-1 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4 lg:gap-6 p-2 sm:p-4 lg:p-6 lg:overflow-hidden">
        {/* Left — Board Area */}
        <div className="flex justify-center items-center w-full lg:w-auto">
          <BoardArea
            headers={parsedGame?.headers}
            fen={currentFen}
            lastMove={lastMove}
            currentMove={currentMove}
            boardOrientation={boardOrientation}
            evalCp={currentEval.evalCp}
            evalMate={currentEval.evalMate}
            retryState={retryState}
            onPieceDrop={handleRetryPieceDrop}
          />
        </div>

        {/* Right — Summary / Review Panel */}
        <div className="w-full lg:w-[380px] shrink-0 flex flex-col">
          {analyzedMoves && panelMode === "summary" ? (
            <SummaryPanel
              parsedGame={parsedGame}
              analyzedMoves={analyzedMoves}
              whiteAccuracy={whiteAccuracy}
              blackAccuracy={blackAccuracy}
              whiteGameRating={whiteGameRating}
              blackGameRating={blackGameRating}
              whitePhases={whitePhases}
              blackPhases={blackPhases}
              analyzedDepth={analyzedDepth}
              currentPly={currentPly}
              evaluations={evaluations}
              panelMode={panelMode}
              onSetPanelMode={setPanelMode}
              onSelectPly={handleSelectPly}
              onStartReview={handleStartReview}
              onOpenImporter={() => setIsImporterOpen(true)}
            />
          ) : (
            <ReviewPanel
              parsedGame={parsedGame}
              currentPly={currentPly}
              evaluations={evaluations}
              analyzedMoves={analyzedMoves}
              openingName={detectedOpening?.name}
              eco={detectedOpening?.eco}
              isAnalyzing={isAnalyzing}
              analyzingDepth={engineDepth}
              analysisProgress={analysisProgress}
              panelMode={panelMode}
              onSetPanelMode={setPanelMode}
              retryState={retryState}
              onStartRetry={handleStartRetry}
              onExitRetry={handleExitRetry}
              onShowSolution={handleShowSolution}
              keyMomentFilter={keyMomentFilter}
              onSetKeyMomentFilter={setKeyMomentFilter}
              keyMomentSide={keyMomentSide}
              onSetKeyMomentSide={setKeyMomentSide}
              keyMomentPlies={keyMomentPlies}
              onNextKeyMoment={goToNextKeyMoment}
              onPrevKeyMoment={goToPrevKeyMoment}
              onSelectPly={handleSelectPly}
              onFlipBoard={() =>
                setBoardOrientation((prev) => (prev === "white" ? "black" : "white"))
              }
              onStartAnalysis={handleStartAnalysis}
              onCancelAnalysis={handleCancelAnalysis}
            />
          )}
        </div>
      </main>
      )}

      {/* ── Load PGN Modal ───────────────────────────────────────── */}
      <GameImporter
        isOpen={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
        onGameLoaded={handleGameLoaded}
      />
    </div>
  );
}
