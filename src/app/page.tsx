"use client";

import { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from "react";
import { Chess, Square } from "chess.js";
import { Volume2, VolumeX, RefreshCw, BarChart3, ArrowUpDown, Search, Star, Upload } from "lucide-react";
import BoardArea from "@/components/BoardArea";
import ReviewPanel from "@/components/ReviewPanel";
import SummaryPanel from "@/components/SummaryPanel";
import GameImporter, { LoadGameOptions } from "@/components/GameImporter";
import InsightsDashboard from "@/components/InsightsDashboard";
import MobileCoachCard from "@/components/MobileCoachCard";
import MobileMoveStrip from "@/components/MobileMoveStrip";
import {
  ParsedGame,
  EngineLine,
  AnalyzedMove,
  RetryState,
  PlayerPhaseGrades,
  EngineDepthPreset,
  DEPTH_PRESETS,
  SavedGameInsight,
  ContinuationStep,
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
  const [mobilePreviewMode, setMobilePreviewMode] = useState<"none" | "best" | "show">("none");
  const [showStepIndex, setShowStepIndex] = useState(0);
  const [isShowAutoPlaying, setIsShowAutoPlaying] = useState(false);
  const [userColor, setUserColor] = useState<"w" | "b" | undefined>(undefined);

  const resetMobilePreview = useCallback(() => {
    setMobilePreviewMode("none");
    setShowStepIndex(0);
    setIsShowAutoPlaying(false);
  }, []);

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
    setUserColor(
      options?.preferredOrientation === "black"
        ? "b"
        : options?.preferredOrientation === "white"
        ? "w"
        : undefined
    );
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
    resetMobilePreview();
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
    resetMobilePreview();
    setCurrentPly(Math.max(0, Math.min(totalPlies, ply)));
  };

  // Clicking "Start Review" sets currentPly to 1 if 0, and switches to Review mode
  const handleStartReview = () => {
    setRetryState(null);
    resetMobilePreview();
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
    resetMobilePreview();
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
      resetMobilePreview();
      setCurrentPly(nextPly);
    }
  }, [keyMomentPlies, currentPly, resetMobilePreview]);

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
      resetMobilePreview();
      setCurrentPly(prevPly);
    }
  }, [keyMomentPlies, currentPly, resetMobilePreview]);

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
        resetMobilePreview();
        setCurrentPly((prev) => Math.min(totalPlies, prev + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setRetryState(null);
        resetMobilePreview();
        setCurrentPly((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowUp" || e.key === "Home") {
        e.preventDefault();
        setRetryState(null);
        resetMobilePreview();
        setCurrentPly(0);
      } else if (e.key === "ArrowDown" || e.key === "End") {
        e.preventDefault();
        setRetryState(null);
        resetMobilePreview();
        setCurrentPly(totalPlies);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isImporterOpen,
    activeView,
    parsedGame,
    totalPlies,
    goToNextKeyMoment,
    goToPrevKeyMoment,
    resetMobilePreview,
  ]);

  // 4-6 move strong continuation ("Show" line) from the position after currentMove
  const continuationSteps = useMemo<ContinuationStep[]>(() => {
    if (!currentMove?.continuationPv?.length || currentMove.san.endsWith("#")) {
      return [];
    }
    try {
      const chess = new Chess(currentMove.fenAfter);
      const steps: ContinuationStep[] = [];
      let moveNum =
        currentMove.color === "w" ? currentMove.moveNumber : currentMove.moveNumber + 1;

      for (const uci of currentMove.continuationPv.slice(0, 6)) {
        if (uci.length < 4) break;
        const from = uci.slice(0, 2);
        const to = uci.slice(2, 4);
        const promotion = uci.length > 4 ? uci[4] : undefined;
        const turn = chess.turn();
        const result = chess.move({ from, to, promotion });
        if (!result) break;
        steps.push({
          fen: chess.fen(),
          san: result.san,
          from: result.from,
          to: result.to,
          moveNumber: moveNum,
          color: turn,
        });
        if (turn === "b") {
          moveNum++;
        }
      }
      return steps;
    } catch {
      return [];
    }
  }, [currentMove]);

  // Auto-play 800ms timer for mobile "Show" continuation line
  useEffect(() => {
    if (mobilePreviewMode !== "show" || !isShowAutoPlaying) return;
    if (showStepIndex >= continuationSteps.length) return;

    const timer = window.setTimeout(() => {
      const nextIdx = showStepIndex + 1;
      const step = continuationSteps[nextIdx - 1];
      if (step) {
        playSound(getSoundForMove({ san: step.san }, step.san.endsWith("#")));
      }
      setShowStepIndex(nextIdx);
      if (nextIdx >= continuationSteps.length) {
        setIsShowAutoPlaying(false);
      }
    }, 800);

    return () => window.clearTimeout(timer);
  }, [mobilePreviewMode, isShowAutoPlaying, showStepIndex, continuationSteps]);

  const handleToggleMobileBest = () => {
    if (!currentMove) return;
    if (retryState?.active) setRetryState(null);
    setShowStepIndex(0);
    setIsShowAutoPlaying(false);
    setMobilePreviewMode((prev) => (prev === "best" ? "none" : "best"));
  };

  const handleToggleMobileShow = () => {
    if (!currentMove || currentPly === 0 || continuationSteps.length === 0) return;
    if (retryState?.active) setRetryState(null);
    if (mobilePreviewMode === "show") {
      resetMobilePreview();
      return;
    }
    const firstStep = continuationSteps[0];
    if (firstStep) {
      playSound(getSoundForMove({ san: firstStep.san }, firstStep.san.endsWith("#")));
    }
    setMobilePreviewMode("show");
    setShowStepIndex(1);
    setIsShowAutoPlaying(continuationSteps.length > 1);
  };

  const handleSelectShowStep = (stepIndex: number) => {
    setIsShowAutoPlaying(false);
    setShowStepIndex(stepIndex);
    const step = continuationSteps[stepIndex - 1];
    if (step) {
      playSound(getSoundForMove({ san: step.san }, step.san.endsWith("#")));
    }
  };

  const handleMobilePrev = () => {
    if (mobilePreviewMode === "show") {
      setIsShowAutoPlaying(false);
      if (showStepIndex > 1) {
        const prevIdx = showStepIndex - 1;
        const step = continuationSteps[prevIdx - 1];
        if (step) {
          playSound(getSoundForMove({ san: step.san }, step.san.endsWith("#")));
        }
        setShowStepIndex(prevIdx);
      } else {
        resetMobilePreview();
      }
      return;
    }
    handleSelectPly(Math.max(0, currentPly - 1));
  };

  const handleMobileNext = () => {
    if (mobilePreviewMode === "show") {
      setIsShowAutoPlaying(false);
      if (showStepIndex < continuationSteps.length) {
        const nextIdx = showStepIndex + 1;
        const step = continuationSteps[nextIdx - 1];
        if (step) {
          playSound(getSoundForMove({ san: step.san }, step.san.endsWith("#")));
        }
        setShowStepIndex(nextIdx);
      } else {
        resetMobilePreview();
      }
      return;
    }
    handleSelectPly(Math.min(totalPlies, currentPly + 1));
  };

  const activeShowStep =
    mobilePreviewMode === "show" && showStepIndex > 0
      ? continuationSteps[showStepIndex - 1] ?? null
      : null;

  const mobileBoardFen =
    mobilePreviewMode === "best" && currentMove
      ? currentMove.fenBefore
      : activeShowStep
      ? activeShowStep.fen
      : currentFen;

  const mobileBoardLastMove =
    mobilePreviewMode === "best"
      ? null
      : activeShowStep
      ? { from: activeShowStep.from, to: activeShowStep.to }
      : lastMove;

  const mobilePreviewArrow = activeShowStep
    ? {
        from: activeShowStep.from,
        to: activeShowStep.to,
        color: "rgba(245, 158, 11, 0.88)",
      }
    : null;

  const isOnFinalPlyWithAnalysis = Boolean(
    parsedGame && analyzedMoves && currentPly >= totalPlies
  );

  return (
    <div
      className={
        activeView === "review"
          ? "flex flex-col h-dvh overflow-hidden bg-[#262421] lg:h-screen lg:overflow-hidden lg:bg-transparent"
          : "flex flex-col min-h-dvh overflow-x-hidden lg:h-screen lg:overflow-hidden"
      }
    >
      {/* ── Desktop Header Bar (also shown on mobile for Insights) ── */}
      <header
        className={`${
          activeView === "review" ? "hidden lg:flex" : "flex"
        } flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-0 min-h-12 shrink-0`}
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

      {activeView === "review" && (
        /* ── Compact Mobile Top Bar (< lg) ──────────────────────── */
        <header className="lg:hidden h-11 px-2 flex items-center justify-between bg-[#1e1c1a] border-b border-[#3c3a37] shrink-0">
          {analyzedMoves ? (
            <div className="flex items-center rounded-lg bg-[#262421] border border-[#3c3a37] p-0.5">
              <button
                type="button"
                onClick={() => setPanelMode("summary")}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                  panelMode === "summary"
                    ? "bg-[#3c3a37] text-white"
                    : "text-[#8b8987] hover:text-white"
                }`}
              >
                Summary
              </button>
              <button
                type="button"
                onClick={() => setPanelMode("review")}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                  panelMode === "review"
                    ? "bg-[#3c3a37] text-white"
                    : "text-[#8b8987] hover:text-white"
                }`}
              >
                Review
              </button>
            </div>
          ) : (
            <span className="text-white font-semibold text-sm tracking-wide pl-1">
              Game Review
            </span>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setBoardOrientation((prev) => (prev === "white" ? "black" : "white"))
              }
              title="Flip Board"
              aria-label="Flip Board"
              className="w-9 h-9 flex items-center justify-center rounded text-neutral-300 hover:text-white hover:bg-[#302e2b] transition cursor-pointer"
            >
              <ArrowUpDown size={16} />
            </button>
            <button
              type="button"
              onClick={() => setMuted(!muted)}
              title={muted ? "Unmute sounds" : "Mute sounds"}
              aria-label={muted ? "Unmute sounds" : "Mute sounds"}
              className="w-9 h-9 flex items-center justify-center rounded text-neutral-300 hover:text-white hover:bg-[#302e2b] transition cursor-pointer"
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              type="button"
              onClick={() => setActiveView("insights")}
              title="Insights Dashboard"
              className="h-9 px-2 flex items-center gap-1 rounded text-xs font-semibold text-neutral-200 hover:text-white bg-[#262421] border border-[#3c3a37] transition cursor-pointer"
            >
              <BarChart3 size={14} className="text-[#81b64c]" />
              <span>({savedInsights.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setIsImporterOpen(true)}
              title="Load Game"
              aria-label="Load Game"
              className="h-9 px-2.5 flex items-center gap-1 rounded bg-[#81b64c] hover:bg-[#95cc5c] text-white text-xs font-bold transition cursor-pointer"
            >
              <Upload size={14} />
              <span>Load</span>
            </button>
          </div>
        </header>
      )}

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
        <>
          {/* ── Mobile Single-Screen Review Shell (< lg) ──────────── */}
          <div className="lg:hidden flex-1 min-h-0 flex flex-col">
            {analyzedMoves && panelMode === "summary" ? (
              <div className="flex-1 min-h-0 overflow-y-auto p-2">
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
              </div>
            ) : (
              <>
                <MobileCoachCard
                  parsedGame={parsedGame}
                  analyzedMoves={analyzedMoves}
                  currentMove={currentMove}
                  currentPly={currentPly}
                  isAnalyzing={isAnalyzing}
                  progress={
                    analysisProgress ?? {
                      completed: 0,
                      total: parsedGame ? parsedGame.moves.length + 1 : 0,
                    }
                  }
                  evalCp={currentEval.evalCp}
                  evalMate={currentEval.evalMate}
                  retryState={retryState}
                  previewMode={mobilePreviewMode}
                  continuationSteps={continuationSteps}
                  showStepIndex={showStepIndex}
                  onSelectShowStep={handleSelectShowStep}
                  userColor={userColor}
                  onStartRetry={handleStartRetry}
                  onExitRetry={handleExitRetry}
                  onStartReview={handleStartAnalysis}
                  onOpenImporter={() => setIsImporterOpen(true)}
                />

                <div className="flex-1 min-h-0 flex items-center justify-center px-1">
                  <BoardArea
                    mobileCompact
                    showBestArrowOverride={mobilePreviewMode === "best"}
                    previewArrow={mobilePreviewArrow}
                    headers={parsedGame?.headers}
                    fen={mobileBoardFen}
                    lastMove={mobileBoardLastMove}
                    currentMove={currentMove}
                    boardOrientation={boardOrientation}
                    evalCp={currentEval.evalCp}
                    evalMate={currentEval.evalMate}
                    retryState={retryState}
                    onPieceDrop={handleRetryPieceDrop}
                    onFlipBoard={() =>
                      setBoardOrientation((prev) => (prev === "white" ? "black" : "white"))
                    }
                    onFirst={() => handleSelectPly(0)}
                    onPrev={handleMobilePrev}
                    onNext={handleMobileNext}
                    onLast={() => handleSelectPly(totalPlies)}
                    canGoPrev={
                      mobilePreviewMode === "show"
                        ? true
                        : Boolean(parsedGame && currentPly > 0)
                    }
                    canGoNext={
                      mobilePreviewMode === "show"
                        ? true
                        : Boolean(parsedGame && currentPly < totalPlies)
                    }
                  />
                </div>

                <MobileMoveStrip
                  moves={parsedGame?.moves ?? []}
                  analyzedMoves={analyzedMoves}
                  currentPly={currentPly}
                  onSelectPly={handleSelectPly}
                  onPrev={handleMobilePrev}
                  onNext={handleMobileNext}
                  canGoPrev={
                    mobilePreviewMode === "show"
                      ? true
                      : Boolean(parsedGame && currentPly > 0)
                  }
                  canGoNext={
                    mobilePreviewMode === "show"
                      ? true
                      : Boolean(parsedGame && currentPly < totalPlies)
                  }
                />

                {/* Fixed Bottom Action Dock (NO Skills button) */}
                <div className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#211f1c] border-t border-[#33312e] flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      !analyzedMoves ||
                      currentPly === 0 ||
                      continuationSteps.length === 0
                    }
                    onClick={handleToggleMobileShow}
                    className={`w-14 h-12 rounded-lg flex flex-col items-center justify-center gap-0.5 transition disabled:opacity-35 disabled:pointer-events-none active:scale-95 ${
                      mobilePreviewMode === "show"
                        ? "text-[#81b64c] bg-[#2c2a26]"
                        : "text-[#c3c0bc] hover:text-white hover:bg-[#2c2a26]"
                    }`}
                  >
                    <Search size={18} />
                    <span className="text-[11px] font-semibold leading-none">
                      Show
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!analyzedMoves || !currentMove}
                    onClick={handleToggleMobileBest}
                    className={`w-14 h-12 rounded-lg flex flex-col items-center justify-center gap-0.5 transition disabled:opacity-35 disabled:pointer-events-none active:scale-95 ${
                      mobilePreviewMode === "best"
                        ? "text-[#81b64c] bg-[#2c2a26]"
                        : "text-[#c3c0bc] hover:text-white hover:bg-[#2c2a26]"
                    }`}
                  >
                    <Star size={18} />
                    <span className="text-[11px] font-semibold leading-none">Best</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (mobilePreviewMode === "show") {
                        handleMobileNext();
                        return;
                      }
                      if (!parsedGame) {
                        setIsImporterOpen(true);
                        return;
                      }
                      if (isOnFinalPlyWithAnalysis) {
                        setRetryState(null);
                        resetMobilePreview();
                        setPanelMode("summary");
                        return;
                      }
                      handleSelectPly(Math.min(totalPlies, currentPly + 1));
                    }}
                    className="flex-1 h-12 rounded-xl bg-[#81b64c] hover:bg-[#95c85c] active:scale-[0.98] text-white font-extrabold text-base shadow-[0_3px_0_#4e7837] transition flex items-center justify-center cursor-pointer"
                  >
                    {isOnFinalPlyWithAnalysis ? "Summary" : "Next"}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* ── Desktop 2-Column Layout (lg and above, 100% untouched) ── */}
          <main className="hidden lg:flex flex-1 flex-row items-start justify-center gap-6 p-6 overflow-hidden">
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
            onFlipBoard={() =>
              setBoardOrientation((prev) => (prev === "white" ? "black" : "white"))
            }
            onFirst={() => handleSelectPly(0)}
            onPrev={() => handleSelectPly(Math.max(0, currentPly - 1))}
            onNext={() => handleSelectPly(Math.min(totalPlies, currentPly + 1))}
            onLast={() => handleSelectPly(totalPlies)}
            canGoPrev={Boolean(parsedGame && currentPly > 0)}
            canGoNext={Boolean(parsedGame && currentPly < totalPlies)}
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
              onStartAnalysis={handleStartAnalysis}
              onCancelAnalysis={handleCancelAnalysis}
              userColor={userColor}
            />
          )}
        </div>
          </main>
        </>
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
