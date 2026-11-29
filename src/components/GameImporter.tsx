"use client";

import { useState, useEffect, useRef, useMemo, useSyncExternalStore } from "react";
import {
  X,
  AlertCircle,
  Search,
  Loader2,
  Clock,
  Check,
  Zap,
  Square,
  CheckCircle2,
} from "lucide-react";
import { parsePgn } from "@/lib/pgnParser";
import { fetchRecentChessComGames, ChessComGameItem } from "@/lib/chessComApi";
import { runFullGameAnalysis } from "@/lib/analyzePipeline";
import {
  getSavedInsights,
  saveGameInsight,
  subscribeInsights,
  getServerInsightsSnapshot,
} from "@/lib/insightsStore";
import { ParsedGame, SavedGameInsight } from "@/types/chess";

export interface LoadGameOptions {
  preferredOrientation?: "white" | "black";
  autoAnalyze?: boolean;
  gameUrl?: string;
  userUsername?: string;
  practiceColor?: "w" | "b";
}

interface GameImporterProps {
  isOpen: boolean;
  onClose: () => void;
  onGameLoaded: (game: ParsedGame, options?: LoadGameOptions) => void;
  onInsightSaved?: (insight: SavedGameInsight) => void;
}

interface BatchProgress {
  currentIndex: number;
  totalGames: number;
  opponentName: string;
  posCompleted: number;
  posTotal: number;
}

interface BatchSummary {
  added: number;
  skipped: number;
  stoppedEarly: boolean;
}

const LAST_USERNAME_KEY = "chess_review_last_username";
const BATCH_COUNT_OPTIONS = [5, 10, 20] as const;

const SAMPLE_PGN = `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.10.21"]
[Round "?"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]
[WhiteElo "2600"]
[BlackElo "2100"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const TIME_CLASS_LABELS: Record<ChessComGameItem["timeClass"], string> = {
  rapid: "Rapid",
  blitz: "Blitz",
  bullet: "Bullet",
  daily: "Daily",
};

function formatShortDate(unixSeconds: number): string {
  if (!unixSeconds) return "";
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export default function GameImporter({
  isOpen,
  onClose,
  onGameLoaded,
  onInsightSaved,
}: GameImporterProps) {
  const [activeTab, setActiveTab] = useState<"chesscom" | "pgn">("chesscom");

  // Chess.com tab state (lazy init from localStorage)
  const [username, setUsername] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(LAST_USERNAME_KEY) || "";
    } catch {
      return "";
    }
  });
  const [searchedUser, setSearchedUser] = useState("");
  const [games, setGames] = useState<ChessComGameItem[]>([]);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Batch Analyzer state (Task I-2)
  const [batchCount, setBatchCount] = useState<5 | 10 | 20>(10);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [batchSummary, setBatchSummary] = useState<BatchSummary | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  // Paste PGN tab state
  const [pgnText, setPgnText] = useState("");
  const [pgnError, setPgnError] = useState<string | null>(null);

  // Live saved insights for smart deduplication
  const savedInsights = useSyncExternalStore(
    subscribeInsights,
    getSavedInsights,
    getServerInsightsSnapshot
  );

  const savedIdSet = useMemo(
    () => new Set(savedInsights.map((s) => s.id)),
    [savedInsights]
  );

  const unsavedGames = useMemo(
    () => games.filter((g) => !savedIdSet.has(g.id)),
    [games, savedIdSet]
  );

  const targetBatchCount = Math.min(batchCount, unsavedGames.length);

  // Close on Escape key (blocked while batch is running)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBatchRunning) {
        setPgnError(null);
        setFetchError(null);
        setBatchSummary(null);
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isBatchRunning, onClose]);

  const handleClose = () => {
    if (isBatchRunning) return;
    setPgnError(null);
    setFetchError(null);
    setBatchSummary(null);
    onClose();
  };

  if (!isOpen) return null;

  const handleFetchGames = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isBatchRunning) return;

    const clean = username.trim();
    if (!clean) {
      setFetchError("Please enter a Chess.com username.");
      return;
    }

    setIsFetching(true);
    setFetchError(null);
    setBatchSummary(null);

    try {
      const recentGames = await fetchRecentChessComGames(clean);
      setGames(recentGames);
      setSearchedUser(clean.toLowerCase());
      try {
        localStorage.setItem(LAST_USERNAME_KEY, clean);
      } catch {
        // Ignore storage errors
      }
    } catch (err: unknown) {
      setGames([]);
      if (err instanceof Error) {
        setFetchError(err.message);
      } else {
        setFetchError("Failed to fetch games from Chess.com.");
      }
    } finally {
      setIsFetching(false);
    }
  };

  const handleSelectChessComGame = (gameItem: ChessComGameItem) => {
    if (isBatchRunning) return;
    try {
      setFetchError(null);
      const parsedGame = parsePgn(gameItem.pgn);
      const userUsername =
        gameItem.playerColor === "white"
          ? gameItem.white.username
          : gameItem.black.username;
      onGameLoaded(parsedGame, {
        preferredOrientation: gameItem.playerColor,
        autoAnalyze: true,
        gameUrl: gameItem.id,
        userUsername,
      });
      handleClose();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setFetchError(err.message);
      } else {
        setFetchError("Failed to parse the selected game's PGN.");
      }
    }
  };

  const handleStartBatch = async () => {
    if (isBatchRunning || unsavedGames.length === 0) return;

    const queue = unsavedGames.slice(0, batchCount);
    const controller = new AbortController();
    batchAbortRef.current = controller;

    setIsBatchRunning(true);
    setBatchSummary(null);
    setFetchError(null);

    let added = 0;
    let skipped = 0;
    let stoppedEarly = false;

    for (let i = 0; i < queue.length; i++) {
      if (controller.signal.aborted) {
        stoppedEarly = true;
        break;
      }

      const g = queue[i];
      const userColor: "w" | "b" = g.playerColor === "black" ? "b" : "w";
      const userUsername =
        userColor === "w" ? g.white.username : g.black.username;
      const opponentName =
        userColor === "w" ? g.black.username : g.white.username;

      setBatchProgress({
        currentIndex: i + 1,
        totalGames: queue.length,
        opponentName,
        posCompleted: 0,
        posTotal: 1,
      });

      try {
        const { savedInsight } = await runFullGameAnalysis(g.pgn, {
          depth: 12,
          userColor,
          userUsername,
          gameId: g.id,
          signal: controller.signal,
          onProgress: (completed, total) => {
            setBatchProgress({
              currentIndex: i + 1,
              totalGames: queue.length,
              opponentName,
              posCompleted: completed,
              posTotal: total,
            });
          },
        });

        saveGameInsight(savedInsight);
        onInsightSaved?.(savedInsight);
        added++;
      } catch (err: unknown) {
        if (err instanceof Error && err.message === "Analysis aborted") {
          stoppedEarly = true;
          break;
        }
        console.warn(`Batch analyzer skipped game ${g.id}:`, err);
        skipped++;
      }
    }

    setIsBatchRunning(false);
    setBatchProgress(null);
    setBatchSummary({ added, skipped, stoppedEarly });
    batchAbortRef.current = null;
  };

  const handleStopBatch = () => {
    batchAbortRef.current?.abort();
  };

  const handleLoadPgn = () => {
    try {
      setPgnError(null);
      const parsedGame = parsePgn(pgnText);
      onGameLoaded(parsedGame);
      handleClose();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setPgnError(err.message);
      } else {
        setPgnError("An unexpected error occurred while parsing the PGN.");
      }
    }
  };

  const handleLoadSample = () => {
    setPgnText(SAMPLE_PGN);
    setPgnError(null);
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBatchRunning) handleClose();
      }}
    >
      <div
        className="w-[95vw] max-w-lg max-h-[90dvh] rounded-lg border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: "#262421",
          borderColor: "#3c3a37",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Modal Header ────────────────────────────────────── */}
        <div
          className="flex items-center justify-between px-4 sm:px-5 py-3.5 shrink-0"
          style={{ borderBottom: "1px solid #3c3a37" }}
        >
          <h3 className="text-white font-semibold text-base">Load Game</h3>
          <button
            onClick={handleClose}
            disabled={isBatchRunning}
            className="text-neutral-400 hover:text-white p-1 rounded transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* ── Tabs (Chess.com | Paste PGN) ────────────────────── */}
        <div className="flex border-b border-[#3c3a37] bg-[#211f1c] shrink-0">
          <button
            type="button"
            disabled={isBatchRunning}
            onClick={() => setActiveTab("chesscom")}
            className={`flex-1 py-2.5 text-xs font-bold tracking-wide transition-colors cursor-pointer disabled:cursor-not-allowed ${
              activeTab === "chesscom"
                ? "text-white border-b-2 border-[#81b64c] bg-[#262421]"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Chess.com
          </button>
          <button
            type="button"
            disabled={isBatchRunning}
            onClick={() => setActiveTab("pgn")}
            className={`flex-1 py-2.5 text-xs font-bold tracking-wide transition-colors cursor-pointer disabled:cursor-not-allowed ${
              activeTab === "pgn"
                ? "text-white border-b-2 border-[#81b64c] bg-[#262421]"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Paste PGN
          </button>
        </div>

        {/* ── Tab 1: Chess.com Username Importer ──────────────── */}
        {activeTab === "chesscom" && (
          <div className="p-4 sm:p-5 flex flex-col gap-3 overflow-y-auto min-h-0 flex-1">
            <form
              onSubmit={handleFetchGames}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none"
                />
                <input
                  type="text"
                  value={username}
                  disabled={isBatchRunning}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (fetchError) setFetchError(null);
                  }}
                  placeholder="Enter Chess.com username (e.g. Hikaru)"
                  className="w-full pl-8 pr-3 py-2 rounded text-xs text-white placeholder:text-neutral-500 border focus:outline-none focus:border-[#81b64c] transition-colors disabled:opacity-60"
                  style={{
                    backgroundColor: "#1e1c18",
                    borderColor: "#3c3a37",
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={isFetching || isBatchRunning}
                className="px-4 py-2 rounded text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0"
                style={{ backgroundColor: "#81b64c" }}
              >
                {isFetching ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Fetching...
                  </>
                ) : (
                  "Fetch Games"
                )}
              </button>
            </form>

            {fetchError && (
              <div className="flex items-start gap-2 p-3 rounded bg-red-950/60 border border-red-800 text-red-200 text-xs">
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
                <span>{fetchError}</span>
              </div>
            )}

            {/* ── Batch Progress Card (Active) ─────────────────── */}
            {isBatchRunning && batchProgress && (
              <div className="p-3.5 rounded-md bg-[#1e1c18] border border-[#81b64c]/50 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Loader2 size={13} className="animate-spin text-[#81b64c] shrink-0" />
                      <span>
                        Analyzing game {batchProgress.currentIndex} of{" "}
                        {batchProgress.totalGames}
                      </span>
                      <span className="text-neutral-400 font-normal truncate">
                        · vs {batchProgress.opponentName}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleStopBatch}
                    className="px-2.5 py-1 rounded text-[11px] font-semibold text-red-200 bg-red-950/60 hover:bg-red-900/70 border border-red-800/70 transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Square size={10} className="fill-current" />
                    Stop Batch
                  </button>
                </div>

                {/* Overall progress bar */}
                <div className="h-2 w-full bg-[#302e2b] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#81b64c] transition-all duration-200"
                    style={{
                      width: `${Math.round(
                        ((batchProgress.currentIndex - 1 +
                          batchProgress.posCompleted / Math.max(1, batchProgress.posTotal)) /
                          batchProgress.totalGames) *
                          100
                      )}%`,
                    }}
                  />
                </div>

                {/* Current game sub-progress */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[10px] text-neutral-400 font-mono">
                    <span>
                      Position {batchProgress.posCompleted} / {batchProgress.posTotal}...
                    </span>
                    <span>Fast D12</span>
                  </div>
                  <div className="h-1 w-full bg-[#302e2b] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#5c8bb0] transition-all duration-150"
                      style={{
                        width: `${Math.round(
                          (batchProgress.posCompleted /
                            Math.max(1, batchProgress.posTotal)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ── Batch Completion Banner ──────────────────────── */}
            {!isBatchRunning && batchSummary && (
              <div className="px-3.5 py-2.5 rounded-md bg-[#1e1c18] border border-[#81b64c]/60 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-white">
                  <CheckCircle2 size={15} className="text-[#81b64c] shrink-0" />
                  <span>
                    {batchSummary.stoppedEarly ? "Stopped:" : "Done!"}{" "}
                    <strong>{batchSummary.added}</strong>{" "}
                    {batchSummary.added === 1 ? "game" : "games"} added to Insights.
                    {batchSummary.skipped > 0 && (
                      <span className="text-neutral-400 ml-1">
                        ({batchSummary.skipped} skipped)
                      </span>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-2.5 py-1 rounded text-[11px] font-semibold text-white bg-[#81b64c] hover:bg-[#95cc5c] transition-colors cursor-pointer shrink-0"
                >
                  Close
                </button>
              </div>
            )}

            {isFetching && (
              <div className="flex items-center justify-center py-10 text-neutral-400 text-xs gap-2">
                <Loader2 size={18} className="animate-spin text-[#81b64c]" />
                <span>Loading recent games from Chess.com...</span>
              </div>
            )}

            {!isFetching && games.length > 0 && (
              <div className="flex flex-col gap-2">
                {/* ── Batch Analyze for Insights Banner ────────── */}
                {!isBatchRunning && (
                  <div className="px-3 py-2 rounded-md bg-[#211f1c] border border-[#3c3a37] flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-neutral-300">
                        Insights Batch:
                      </span>
                      <div className="flex items-center rounded bg-[#1a1816] border border-[#3c3a37] p-0.5">
                        {BATCH_COUNT_OPTIONS.map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setBatchCount(count)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                              batchCount === count
                                ? "bg-[#3c3a37] text-white"
                                : "text-neutral-400 hover:text-neutral-200"
                            }`}
                          >
                            {count}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleStartBatch}
                      disabled={targetBatchCount === 0}
                      title={
                        targetBatchCount === 0
                          ? "All fetched games are already saved in Insights"
                          : `Analyze up to ${targetBatchCount} unsaved games at Fast Depth 12`
                      }
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold text-white bg-[#3c3a37] hover:bg-[#4a4743] border border-[#81b64c]/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Zap size={12} className="text-[#81b64c]" />
                      <span>
                        {targetBatchCount === 0
                          ? "All Saved"
                          : `Batch Analyze (Fast D12)`}
                      </span>
                    </button>
                  </div>
                )}

                <div className="text-[11px] text-neutral-400 font-medium flex items-center justify-between px-0.5">
                  <span>Recent Standard Games ({games.length})</span>
                  <span>Click any game to review</span>
                </div>
                <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
                  {games.map((g) => {
                    const pillLetter =
                      g.outcome === "Win" ? "W" : g.outcome === "Loss" ? "L" : "D";
                    const pillClasses =
                      g.outcome === "Win"
                        ? "bg-[#81b64c]/20 text-[#81b64c] border-[#81b64c]/40"
                        : g.outcome === "Loss"
                        ? "bg-[#ca3431]/20 text-[#ee6b5b] border-[#ca3431]/40"
                        : "bg-[#3c3a37] text-neutral-300 border-[#524f4b]";

                    const isWhiteSearched =
                      g.white.username.toLowerCase() === searchedUser;
                    const isBlackSearched =
                      g.black.username.toLowerCase() === searchedUser;
                    const isAlreadySaved = savedIdSet.has(g.id);

                    return (
                      <button
                        key={g.id}
                        type="button"
                        disabled={isBatchRunning}
                        onClick={() => handleSelectChessComGame(g)}
                        className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded bg-[#1e1c18] hover:bg-[#302e2b] border border-[#3c3a37] hover:border-[#524f4b] transition-colors text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* W / L / D Pill */}
                          <span
                            className={`w-6 h-6 rounded flex items-center justify-center text-[11px] font-extrabold border shrink-0 ${pillClasses}`}
                            title={g.outcome}
                          >
                            {pillLetter}
                          </span>

                          {/* Matchup */}
                          <div className="text-xs truncate">
                            <span
                              className={
                                isWhiteSearched
                                  ? "font-bold text-white"
                                  : "text-neutral-300"
                              }
                            >
                              {g.white.username}
                            </span>{" "}
                            <span className="text-neutral-500 text-[11px]">
                              ({g.white.rating})
                            </span>
                            <span className="text-neutral-500 mx-1.5">vs</span>
                            <span
                              className={
                                isBlackSearched
                                  ? "font-bold text-white"
                                  : "text-neutral-300"
                              }
                            >
                              {g.black.username}
                            </span>{" "}
                            <span className="text-neutral-500 text-[11px]">
                              ({g.black.rating})
                            </span>
                          </div>
                        </div>

                        {/* Saved badge + Time Class + Date */}
                        <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
                          {isAlreadySaved && (
                            <span className="px-1.5 py-0.5 rounded bg-[#81b64c]/15 text-[#81b64c] border border-[#81b64c]/40 text-[10px] font-semibold flex items-center gap-0.5">
                              <Check size={10} />
                              Saved
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-[#2a2824] border border-[#3c3a37] text-neutral-300 font-medium flex items-center gap-1">
                            <Clock size={10} className="text-[#81b64c]" />
                            {TIME_CLASS_LABELS[g.timeClass]}
                          </span>
                          <span className="text-neutral-500 w-11 text-right font-mono text-[10px]">
                            {formatShortDate(g.endTime)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!isFetching && !fetchError && games.length === 0 && (
              <div className="py-8 text-center text-xs text-neutral-500">
                Search a Chess.com username to import and review their recent games.
              </div>
            )}
          </div>
        )}

        {/* ── Tab 2: Paste PGN ────────────────────────────────── */}
        {activeTab === "pgn" && (
          <>
            <div className="p-5 flex flex-col gap-3">
              {pgnError && (
                <div className="flex items-start gap-2 p-3 rounded bg-red-950/60 border border-red-800 text-red-200 text-xs">
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
                  <span>{pgnError}</span>
                </div>
              )}

              <label className="text-xs font-medium text-neutral-300">
                Paste Portable Game Notation (PGN):
              </label>
              <textarea
                value={pgnText}
                onChange={(e) => {
                  setPgnText(e.target.value);
                  if (pgnError) setPgnError(null);
                }}
                placeholder='[Event "Live Chess"]&#10;[White "Player1"]&#10;[Black "Player2"]&#10;&#10;1. e4 e5 2. Nf3 Nc6...'
                className="w-full h-44 p-3 rounded font-mono text-xs text-neutral-200 placeholder:text-neutral-600 border focus:outline-none focus:border-[#81b64c] transition-colors resize-none"
                style={{
                  backgroundColor: "#1e1c18",
                  borderColor: "#3c3a37",
                }}
              />
            </div>

            <div
              className="flex items-center justify-between px-5 py-3.5 bg-[#211f1c]"
              style={{ borderTop: "1px solid #3c3a37" }}
            >
              <button
                type="button"
                onClick={handleLoadSample}
                className="px-3 py-1.5 rounded text-xs font-semibold text-neutral-300 hover:text-white bg-[#363430] hover:bg-[#42403b] border border-[#484541] transition-colors cursor-pointer"
              >
                Load Sample Game
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3 py-1.5 rounded text-xs font-medium text-neutral-300 hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleLoadPgn}
                  className="px-4 py-1.5 rounded text-xs font-semibold text-white transition-colors cursor-pointer"
                  style={{ backgroundColor: "#81b64c" }}
                  onMouseOver={(e) =>
                    ((e.target as HTMLButtonElement).style.backgroundColor = "#95cc5c")
                  }
                  onMouseOut={(e) =>
                    ((e.target as HTMLButtonElement).style.backgroundColor = "#81b64c")
                  }
                >
                  Load Game
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
