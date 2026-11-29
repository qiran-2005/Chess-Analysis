"use client";

import { useMemo, useRef, useEffect } from "react";
import {
  ParsedGame,
  ParsedMove,
  EngineLine,
  AnalyzedMove,
  MoveClassification,
  RetryState,
  EngineDepthPreset,
} from "@/types/chess";
import {
  CLASSIFICATION_META,
  KeyMomentFilter,
  KeyMomentSide,
} from "@/lib/classifier";
import { uciLineToSan } from "@/lib/pgnParser";
import { generateCoachFeedback } from "@/lib/coach";
import EvalGraph from "@/components/EvalGraph";
import {
  ArrowUpDown,
  Bot,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CheckCircle2,
  Cpu,
  RotateCcw,
  SkipBack,
  Sparkles,
  XCircle,
} from "lucide-react";

const BAD_CLASSIFICATIONS = new Set<MoveClassification>([
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
]);

interface ReviewPanelProps {
  parsedGame?: ParsedGame | null;
  currentPly: number;
  evaluations?: EngineLine[][] | null;
  analyzedMoves?: AnalyzedMove[] | null;
  openingName?: string | null;
  eco?: string | null;
  isAnalyzing?: boolean;
  analyzingDepth?: EngineDepthPreset;
  analysisProgress?: { completed: number; total: number } | null;
  panelMode?: "summary" | "review";
  onSetPanelMode?: (mode: "summary" | "review") => void;
  retryState?: RetryState | null;
  onStartRetry?: () => void;
  onExitRetry?: () => void;
  onShowSolution?: () => void;
  keyMomentFilter?: KeyMomentFilter;
  onSetKeyMomentFilter?: (filter: KeyMomentFilter) => void;
  keyMomentSide?: KeyMomentSide;
  onSetKeyMomentSide?: (side: KeyMomentSide) => void;
  keyMomentPlies?: number[];
  onNextKeyMoment?: () => void;
  onPrevKeyMoment?: () => void;
  onSelectPly: (ply: number) => void;
  onFlipBoard: () => void;
  onStartAnalysis: () => void;
  onCancelAnalysis: () => void;
}

interface MoveRow {
  moveNumber: number;
  white?: ParsedMove | AnalyzedMove;
  black?: ParsedMove | AnalyzedMove;
}

/**
 * ReviewPanel — Right column: game review info, 2-column move list,
 * pinned navigation controls, and Stockfish 19 MultiPV 2 Engine Debug with Math Core readout.
 */
export default function ReviewPanel({
  parsedGame,
  currentPly,
  evaluations,
  analyzedMoves,
  openingName,
  eco,
  isAnalyzing = false,
  analyzingDepth = 14,
  analysisProgress = null,
  panelMode = "review",
  onSetPanelMode,
  retryState = null,
  onStartRetry,
  onExitRetry,
  onShowSolution,
  keyMomentFilter = "all",
  onSetKeyMomentFilter,
  keyMomentSide = "both",
  onSetKeyMomentSide,
  keyMomentPlies = [],
  onNextKeyMoment,
  onPrevKeyMoment,
  onSelectPly,
  onFlipBoard,
  onStartAnalysis,
  onCancelAnalysis,
}: ReviewPanelProps) {
  const totalPlies = parsedGame?.moves.length ?? 0;
  const moveCount = Math.ceil(totalPlies / 2);
  const headers = parsedGame?.headers;

  const canGoBack = Boolean(parsedGame && currentPly > 0);
  const canGoForward = Boolean(parsedGame && currentPly < totalPlies);

  // Group plies into White/Black move pairs (prefer analyzedMoves when available)
  const moveRows = useMemo<MoveRow[]>(() => {
    const moves = (analyzedMoves && analyzedMoves.length === totalPlies) ? analyzedMoves : parsedGame?.moves;
    if (!moves) return [];
    const rows: MoveRow[] = [];
    for (let i = 0; i < moves.length; i += 2) {
      rows.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: moves[i],
        black: moves[i + 1],
      });
    }
    return rows;
  }, [parsedGame, analyzedMoves, totalPlies]);

  // Smoothly auto-scroll the active move into view
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeMoveRef.current) {
      activeMoveRef.current.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [currentPly]);

  // Active move and best continuation SAN for Active Move Review Card (Task 10)
  const activeMove =
    analyzedMoves && currentPly > 0 ? analyzedMoves[currentPly - 1] ?? null : null;

  const bestSanLine = useMemo(() => {
    if (
      !activeMove ||
      !activeMove.classification ||
      !BAD_CLASSIFICATIONS.has(activeMove.classification)
    ) {
      return [];
    }
    const topLine = activeMove.topLinesBefore?.[0];
    if (!topLine?.bestMoveUci || topLine.bestMoveUci === activeMove.uci) {
      return [];
    }
    const pvUci = topLine.pv && topLine.pv.length > 0 ? topLine.pv : [topLine.bestMoveUci];
    return uciLineToSan(activeMove.fenBefore, pvUci, 4);
  }, [activeMove]);

  const coachFeedback = useMemo(() => {
    if (!activeMove) return null;
    return generateCoachFeedback(activeMove);
  }, [activeMove]);

  const keyMomentSet = useMemo(() => new Set(keyMomentPlies), [keyMomentPlies]);
  const hasPrevKey = keyMomentPlies.some((p) => p < currentPly);
  const hasNextKey = keyMomentPlies.some((p) => p > currentPly);
  const currentKeyIdx = keyMomentPlies.indexOf(currentPly);

  const keyCounterLabel =
    keyMomentPlies.length === 0
      ? "0 found"
      : currentKeyIdx !== -1
      ? `${currentKeyIdx + 1} / ${keyMomentPlies.length}`
      : `${keyMomentPlies.length} key`;

  return (
    <div
      className="flex flex-col rounded-lg overflow-hidden border shadow-lg w-full h-auto lg:h-[calc(min(640px,calc(100vh-180px))+76px)]"
      style={{
        backgroundColor: "#262421",
        borderColor: "#3c3a37",
      }}
    >
      {/* ── Tab Header (Summary | Review) when analyzed ─────────── */}
      {analyzedMoves && onSetPanelMode ? (
        <div className="flex border-b border-[#3c3a37] bg-[#211f1c] shrink-0">
          <button
            type="button"
            onClick={() => onSetPanelMode("summary")}
            className={`flex-1 py-2 text-xs font-bold tracking-wide transition-colors cursor-pointer ${
              panelMode === "summary"
                ? "text-white border-b-2 border-[#81b64c] bg-[#262421]"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Summary
          </button>
          <button
            type="button"
            onClick={() => onSetPanelMode("review")}
            className={`flex-1 py-2 text-xs font-bold tracking-wide transition-colors cursor-pointer ${
              panelMode === "review"
                ? "text-white border-b-2 border-[#81b64c] bg-[#262421]"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Review
          </button>
        </div>
      ) : (
        /* ── Panel Header when not analyzed ─────────────────────── */
        <div
          className="px-4 py-2.5 shrink-0 flex items-center justify-between"
          style={{ borderBottom: "1px solid #3c3a37" }}
        >
          <h2 className="text-white text-sm font-semibold tracking-wide flex items-center gap-1.5">
            Game Review
          </h2>
          {parsedGame ? (
            <span className="flex items-center gap-1 text-[11px] font-medium text-[#81b64c]">
              <CheckCircle2 size={13} />
              {totalPlies} plies ({moveCount} moves)
            </span>
          ) : (
            <span className="text-[11px] text-neutral-500">No game loaded</span>
          )}
        </div>
      )}

      {/* ── Panel Body ────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {!parsedGame ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <p
              className="text-center text-sm leading-relaxed"
              style={{ color: "#7a7a7a" }}
            >
              Load a PGN to start reviewing your game.
            </p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Compact Matchup Header */}
            <div
              className="px-4 py-2 shrink-0 flex items-center justify-between text-xs"
              style={{
                backgroundColor: "#211f1c",
                borderBottom: "1px solid #3c3a37",
              }}
            >
              <div className="truncate font-medium text-white max-w-[240px]">
                <span>{headers?.white || "White"}</span>
                {headers?.whiteElo && (
                  <span className="text-neutral-400 font-normal ml-0.5">
                    ({headers.whiteElo})
                  </span>
                )}
                <span className="text-neutral-500 mx-1.5">vs</span>
                <span>{headers?.black || "Black"}</span>
                {headers?.blackElo && (
                  <span className="text-neutral-400 font-normal ml-0.5">
                    ({headers.blackElo})
                  </span>
                )}
              </div>
              <div className="font-semibold text-white px-1.5 py-0.5 rounded bg-[#302e2b] border border-[#3c3a37] text-[11px] shrink-0">
                {headers?.result || "*"}
              </div>
            </div>

            {/* Detected Opening */}
            {openingName && (
              <div
                className="px-4 py-1.5 shrink-0 flex items-center gap-1.5 text-xs text-neutral-300 font-medium"
                style={{
                  backgroundColor: "#1e1c18",
                  borderBottom: "1px solid #3c3a37",
                }}
              >
                {eco && (
                  <span className="font-mono text-[10px] font-bold text-[#81b64c] bg-[#2a2824] px-1.5 py-0.5 rounded border border-[#3c3a37]">
                    {eco}
                  </span>
                )}
                <span className="truncate">{openingName}</span>
              </div>
            )}

            {/* ── Interactive Advantage Graph (Task 8) ────────────── */}
            {analyzedMoves && analyzedMoves.length > 0 && !isAnalyzing && (
              <div
                className="px-3 py-2 shrink-0 bg-[#211f1c]"
                style={{ borderBottom: "1px solid #3c3a37" }}
              >
                <EvalGraph
                  analyzedMoves={analyzedMoves}
                  currentPly={currentPly}
                  onSelectPly={onSelectPly}
                  initialEvalCp={evaluations?.[0]?.[0]?.scoreCp ?? null}
                  initialEvalMate={evaluations?.[0]?.[0]?.scoreMate ?? null}
                />
              </div>
            )}

            {/* ── Active Move Coach & Retry Card (Tasks 10 & 11) ──── */}
            {analyzedMoves && analyzedMoves.length > 0 && !isAnalyzing && (
              <div className="px-3 py-2 shrink-0 bg-[#211f1c] border-b border-[#3c3a37]">
                {currentPly === 0 || !activeMove ? (
                  <div className="bg-[#302e2b] border border-[#3c3a37] rounded-md px-3 py-2 flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-[#24221f] border border-[#3c3a37] flex items-center justify-center shrink-0">
                      <Bot size={15} className="text-[#81b64c]" />
                    </div>
                    <span className="text-xs text-neutral-300 font-medium">
                      Starting Position — Step forward to begin reviewing.
                    </span>
                  </div>
                ) : retryState?.active ? (
                  <div
                    className="rounded-md px-3 py-2.5 border transition-colors"
                    style={{
                      backgroundColor: "#302e2b",
                      borderColor:
                        retryState.status === "correct"
                          ? "#81b64c"
                          : retryState.status === "close"
                          ? "#5c8bb0"
                          : retryState.status === "wrong"
                          ? "#ca3431"
                          : "#4a4742",
                    }}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-[#24221f] border border-[#3c3a37] flex items-center justify-center shrink-0 mt-0.5">
                        <Bot
                          size={15}
                          className={
                            retryState.status === "correct"
                              ? "text-[#81b64c]"
                              : retryState.status === "close"
                              ? "text-[#5c8bb0]"
                              : retryState.status === "wrong"
                              ? "text-[#ca3431]"
                              : "text-[#81b64c]"
                          }
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">
                          Coach · Retry Mode
                        </div>
                        <p className="text-xs text-white font-medium leading-snug">
                          {retryState.feedback}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-end gap-2">
                      {retryState.status === "correct" || retryState.status === "close" ? (
                        <button
                          type="button"
                          onClick={onExitRetry}
                          className="px-3 py-1 rounded text-xs font-bold text-white bg-[#81b64c] hover:bg-[#95cc5c] transition-colors cursor-pointer"
                        >
                          Continue
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={onShowSolution}
                            className="px-2.5 py-1 rounded text-[11px] font-semibold text-neutral-200 bg-[#24221f] hover:bg-[#383633] border border-[#484541] transition-colors cursor-pointer"
                          >
                            Show Solution
                          </button>
                          <button
                            type="button"
                            onClick={onExitRetry}
                            className="px-2.5 py-1 rounded text-[11px] font-semibold text-neutral-400 hover:text-white transition-colors cursor-pointer"
                          >
                            Exit Retry
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  (() => {
                    const classification = activeMove.classification ?? "good";
                    const meta = CLASSIFICATION_META[classification];
                    const movePrefix = `${activeMove.moveNumber}${activeMove.color === "w" ? "." : "..."}`;
                    const isRetryEligible = BAD_CLASSIFICATIONS.has(classification);

                    let evalText = "0.0";
                    if (activeMove.evalAfterMate !== null) {
                      evalText = `${activeMove.evalAfterMate > 0 ? "" : "-"}M${Math.abs(activeMove.evalAfterMate)}`;
                    } else if (activeMove.evalAfterCp !== null) {
                      evalText = `${activeMove.evalAfterCp > 0 ? "+" : ""}${(activeMove.evalAfterCp / 100).toFixed(1)}`;
                    }

                    return (
                      <div className="bg-[#302e2b] border border-[#3c3a37] rounded-md px-3 py-2">
                        {/* Header row: Coach avatar + Badge + Headline + Eval pill */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 rounded-full bg-[#24221f] border border-[#3c3a37] flex items-center justify-center shrink-0">
                              <Bot size={13} className="text-[#81b64c]" />
                            </div>
                            <span
                              className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-extrabold font-mono shrink-0 shadow-xs"
                              style={{ backgroundColor: meta.color }}
                              title={meta.label}
                            >
                              {meta.symbol}
                            </span>
                            <span className="text-xs font-bold text-white truncate">
                              {movePrefix} {coachFeedback?.headline ?? activeMove.san}
                            </span>
                          </div>

                          <span className="px-1.5 py-0.5 rounded bg-[#24221f] border border-[#3c3a37] text-[11px] font-mono font-semibold text-neutral-300 shrink-0">
                            {evalText}
                          </span>
                        </div>

                        {/* Coach explanation */}
                        {coachFeedback && (
                          <p className="mt-1.5 text-[11px] text-neutral-300 leading-snug">
                            {coachFeedback.explanation}
                          </p>
                        )}

                        {/* Best Move Callout + Retry Button */}
                        {(bestSanLine.length > 0 || (isRetryEligible && onStartRetry)) && (
                          <div className="mt-1.5 pt-1.5 border-t border-[#3c3a37] flex items-center justify-between gap-2">
                            <div className="text-[11px] flex items-center gap-1.5 flex-wrap min-w-0">
                              {bestSanLine.length > 0 && (
                                <>
                                  <span className="font-semibold text-[#81b64c]">
                                    Best was {bestSanLine[0]}
                                  </span>
                                  {bestSanLine.length > 1 && (
                                    <span className="text-neutral-400 font-mono text-[10px] truncate">
                                      ({bestSanLine.slice(1).join(" ")})
                                    </span>
                                  )}
                                </>
                              )}
                            </div>

                            {isRetryEligible && onStartRetry && (
                              <button
                                type="button"
                                onClick={onStartRetry}
                                className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-white bg-[#454340] hover:bg-[#575450] border border-[#5c5852] transition-colors cursor-pointer"
                                title="Try to find a better move on the board"
                              >
                                <RotateCcw size={11} />
                                Retry
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()
                )}
              </div>
            )}

            {/* ── Engine Analysis Status / Trigger Section ────────── */}
            {(!evaluations || isAnalyzing) && (
              <div
                className="px-3 py-2 shrink-0"
                style={{
                  backgroundColor: "#1a1816",
                  borderBottom: "1px solid #3c3a37",
                }}
              >
                {!evaluations && !isAnalyzing && (
                  <button
                    type="button"
                    onClick={onStartAnalysis}
                    className="w-full flex items-center justify-center gap-2 py-1.5 px-3 rounded text-xs font-semibold text-white transition-colors cursor-pointer"
                    style={{ backgroundColor: "#81b64c" }}
                    onMouseOver={(e) =>
                      ((e.target as HTMLButtonElement).style.backgroundColor = "#95cc5c")
                    }
                    onMouseOut={(e) =>
                      ((e.target as HTMLButtonElement).style.backgroundColor = "#81b64c")
                    }
                  >
                    <Cpu size={14} />
                    Analyze Game (Stockfish 19 MultiPV 2)
                  </button>
                )}

                {isAnalyzing && analysisProgress && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-neutral-300 font-medium flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#81b64c] animate-pulse" />
                        Analyzing at Depth {analyzingDepth} · Position {analysisProgress.completed} / {analysisProgress.total}...
                      </span>
                      <button
                        type="button"
                        onClick={onCancelAnalysis}
                        className="text-neutral-400 hover:text-red-400 flex items-center gap-1 text-[10px] transition-colors cursor-pointer"
                        title="Cancel Analysis"
                      >
                        <XCircle size={12} />
                        Cancel
                      </button>
                    </div>
                    {/* Progress track */}
                    <div className="h-1.5 w-full bg-[#302e2b] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#81b64c] transition-all duration-150"
                        style={{
                          width: `${Math.round(
                            (analysisProgress.completed / analysisProgress.total) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Scrollable 2-Column Move List */}
            <div className="max-h-[260px] lg:max-h-none flex-1 overflow-y-auto min-h-0 p-2 space-y-0.5">
              {moveRows.map((row) => {
                const whiteMove = row.white;
                const blackMove = row.black;

                return (
                  <div
                    key={row.moveNumber}
                    className="flex items-center text-xs py-0.5 px-1 rounded hover:bg-[#2c2a26] transition-colors"
                  >
                    {/* Move Number */}
                    <span className="w-8 shrink-0 text-neutral-500 font-mono text-right pr-2 select-none">
                      {row.moveNumber}.
                    </span>

                    {/* White Move */}
                    {whiteMove ? (
                      (() => {
                        const classification = (whiteMove as AnalyzedMove).classification;
                        const meta = classification ? CLASSIFICATION_META[classification] : null;
                        const isKey = keyMomentSet.has(whiteMove.ply);
                        const isDimmed =
                          analyzedMoves &&
                          keyMomentFilter === "mistakes" &&
                          !isKey &&
                          currentPly !== whiteMove.ply;
                        return (
                          <button
                            ref={currentPly === whiteMove.ply ? activeMoveRef : null}
                            onClick={() => onSelectPly(whiteMove.ply)}
                            className={`flex-1 py-1 px-2 text-left rounded font-medium transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                              currentPly === whiteMove.ply
                                ? "bg-[#454340] text-white font-semibold shadow-xs"
                                : "text-neutral-300 hover:bg-[#383633] hover:text-white"
                            } ${isDimmed ? "opacity-45 hover:opacity-100" : ""}`}
                          >
                            <span className="truncate flex items-center gap-1.5">
                              {isKey && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: meta?.color ?? "#81b64c" }}
                                />
                              )}
                              <span className="truncate">{whiteMove.san}</span>
                            </span>
                            {meta && (
                              <span
                                className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded font-mono leading-none flex items-center justify-center"
                                style={{
                                  color: meta.color,
                                  backgroundColor: meta.bgColor,
                                  border: `1px solid ${meta.color}40`,
                                }}
                                title={meta.label}
                              >
                                {meta.symbol}
                              </span>
                            )}
                          </button>
                        );
                      })()
                    ) : (
                      <div className="flex-1" />
                    )}

                    {/* Black Move */}
                    {blackMove ? (
                      (() => {
                        const classification = (blackMove as AnalyzedMove).classification;
                        const meta = classification ? CLASSIFICATION_META[classification] : null;
                        const isKey = keyMomentSet.has(blackMove.ply);
                        const isDimmed =
                          analyzedMoves &&
                          keyMomentFilter === "mistakes" &&
                          !isKey &&
                          currentPly !== blackMove.ply;
                        return (
                          <button
                            ref={currentPly === blackMove.ply ? activeMoveRef : null}
                            onClick={() => onSelectPly(blackMove.ply)}
                            className={`flex-1 py-1 px-2 text-left rounded font-medium transition-all cursor-pointer ml-1 flex items-center justify-between gap-1.5 ${
                              currentPly === blackMove.ply
                                ? "bg-[#454340] text-white font-semibold shadow-xs"
                                : "text-neutral-300 hover:bg-[#383633] hover:text-white"
                            } ${isDimmed ? "opacity-45 hover:opacity-100" : ""}`}
                          >
                            <span className="truncate flex items-center gap-1.5">
                              {isKey && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: meta?.color ?? "#81b64c" }}
                                />
                              )}
                              <span className="truncate">{blackMove.san}</span>
                            </span>
                            {meta && (
                              <span
                                className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded font-mono leading-none flex items-center justify-center"
                                style={{
                                  color: meta.color,
                                  backgroundColor: meta.bgColor,
                                  border: `1px solid ${meta.color}40`,
                                }}
                                title={meta.label}
                              >
                                {meta.symbol}
                              </span>
                            )}
                          </button>
                        );
                      })()
                    ) : (
                      <div className="flex-1 ml-1" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── Pinned Key Moments Bar (V2.3) ────────────────────── */}
      {analyzedMoves && analyzedMoves.length > 0 && !isAnalyzing && (
        <div
          className="px-2.5 py-1.5 shrink-0 flex flex-wrap items-center justify-between gap-2 bg-[#1e1c18]"
          style={{ borderTop: "1px solid #3c3a37" }}
        >
          {/* Left: Mode + Side Pills */}
          <div className="flex items-center gap-1.5 min-w-0">
            {/* Mode toggle: Key | Mistakes */}
            <div className="flex items-center rounded bg-[#2a2824] p-0.5 border border-[#3c3a37]">
              <button
                type="button"
                onClick={() => onSetKeyMomentFilter?.("all")}
                className={`px-2 py-1 lg:px-1.5 lg:py-0.5 rounded text-[11px] lg:text-[10px] font-semibold transition-colors cursor-pointer ${
                  keyMomentFilter === "all"
                    ? "bg-[#454340] text-white"
                    : "text-neutral-400 hover:text-neutral-200"
                }`}
              >
                Key
              </button>
              <button
                type="button"
                onClick={() => onSetKeyMomentFilter?.("mistakes")}
                className={`px-2 py-1 lg:px-1.5 lg:py-0.5 rounded text-[11px] lg:text-[10px] font-semibold transition-colors cursor-pointer ${
                  keyMomentFilter === "mistakes"
                    ? "bg-[#454340] text-white"
                    : "text-neutral-400 hover:text-neutral-200"
                }`}
              >
                Mistakes
              </button>
            </div>

            {/* Side toggle: All | W | B */}
            <div className="flex items-center rounded bg-[#2a2824] p-0.5 border border-[#3c3a37]">
              {(
                [
                  { value: "both", label: "All" },
                  { value: "w", label: "W" },
                  { value: "b", label: "B" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSetKeyMomentSide?.(opt.value)}
                  className={`px-2 py-1 lg:px-1.5 lg:py-0.5 rounded text-[11px] lg:text-[10px] font-semibold transition-colors cursor-pointer ${
                    keyMomentSide === opt.value
                      ? "bg-[#454340] text-white"
                      : "text-neutral-400 hover:text-neutral-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Counter + Prev/Next Key Jump */}
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <span className="text-[10px] font-mono text-neutral-400 px-1">
              {keyCounterLabel}
            </span>
            <button
              type="button"
              onClick={onPrevKeyMoment}
              disabled={!hasPrevKey}
              title="Previous Key Moment (J / Shift+Left)"
              className="min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1 flex items-center justify-center rounded bg-[#2a2824] hover:bg-[#383633] text-neutral-300 hover:text-white border border-[#3c3a37] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <SkipBack size={13} />
            </button>
            <button
              type="button"
              onClick={onNextKeyMoment}
              disabled={!hasNextKey}
              title="Next Key Moment (K / Shift+Right)"
              className="min-h-[40px] lg:min-h-0 flex items-center justify-center gap-1 px-3 py-1.5 lg:px-2 lg:py-1 rounded text-xs lg:text-[10px] font-semibold bg-[#3c3a37] hover:bg-[#4a4743] text-white border border-[#81b64c]/60 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Sparkles size={12} className="text-[#81b64c]" />
              <span>Next</span>
            </button>
          </div>
        </div>
      )}

      {/* ── Pinned Bottom Control Bar ────────────────────────── */}
      <div
        className="px-3 sm:px-4 py-1.5 sm:py-2 shrink-0 flex items-center justify-between"
        style={{
          backgroundColor: "#211f1c",
          borderTop: "1px solid #3c3a37",
        }}
      >
        {/* Flip Board Button */}
        <button
          type="button"
          onClick={onFlipBoard}
          title="Flip Board (F)"
          className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] transition-colors cursor-pointer"
        >
          <ArrowUpDown size={18} />
        </button>

        {/* Navigation Step Buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSelectPly(0)}
            disabled={!canGoBack}
            title="First Move (Home / ArrowUp)"
            className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-neutral-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronsLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => onSelectPly(Math.max(0, currentPly - 1))}
            disabled={!canGoBack}
            title="Previous Move (ArrowLeft)"
            className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-neutral-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => onSelectPly(Math.min(totalPlies, currentPly + 1))}
            disabled={!canGoForward}
            title="Next Move (ArrowRight)"
            className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-neutral-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            onClick={() => onSelectPly(totalPlies)}
            disabled={!canGoForward}
            title="Last Move (End / ArrowDown)"
            className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-neutral-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronsRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
