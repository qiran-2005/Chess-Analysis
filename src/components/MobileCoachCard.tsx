"use client";

import React, { useMemo } from "react";
import { AnalyzedMove, ContinuationStep, ParsedGame, RetryState } from "@/types/chess";
import { CLASSIFICATION_META } from "@/lib/classifier";
import { generateCoachFeedback } from "@/lib/coach";
import { uciLineToSan } from "@/lib/pgnParser";
import { Sparkles, Loader2, RotateCcw } from "lucide-react";

interface MobileCoachCardProps {
  parsedGame: ParsedGame | null;
  analyzedMoves: AnalyzedMove[] | null;
  currentMove: AnalyzedMove | null;
  currentPly: number;
  isAnalyzing: boolean;
  progress: { completed: number; total: number };
  evalCp: number | null;
  evalMate: number | null;
  retryState: RetryState | null;
  previewMode: "none" | "best" | "show";
  continuationSteps: ContinuationStep[];
  showStepIndex: number;
  onSelectShowStep: (stepIndex: number) => void;
  userColor?: "w" | "b";
  onStartRetry?: () => void;
  onExitRetry?: () => void;
  onStartReview: () => void;
  onOpenImporter: () => void;
}

function formatEvalPill(
  evalCp: number | null,
  evalMate: number | null,
  currentMove: AnalyzedMove | null,
  previewMode: "none" | "best" | "show"
): string {
  if (previewMode === "none" && currentMove?.san.endsWith("#")) {
    return currentMove.color === "w" ? "1-0" : "0-1";
  }
  if (evalMate !== null && evalMate !== undefined) {
    return evalMate > 0 ? `+M${evalMate}` : `-M${Math.abs(evalMate)}`;
  }
  if (evalCp !== null && evalCp !== undefined) {
    const val = evalCp / 100;
    if (Math.abs(val) < 0.05) return "0.00";
    const sign = val > 0 ? "+" : "";
    return `${sign}${val.toFixed(2)}`;
  }
  return "0.00";
}

export default function MobileCoachCard({
  parsedGame,
  analyzedMoves,
  currentMove,
  currentPly,
  isAnalyzing,
  progress,
  evalCp,
  evalMate,
  retryState,
  previewMode,
  continuationSteps,
  showStepIndex,
  onSelectShowStep,
  userColor,
  onStartRetry,
  onExitRetry,
  onStartReview,
  onOpenImporter,
}: MobileCoachCardProps) {
  const evalLabel = useMemo(
    () => formatEvalPill(evalCp, evalMate, currentMove, previewMode),
    [evalCp, evalMate, currentMove, previewMode]
  );

  const coachFeedback = useMemo(() => {
    if (!currentMove) return null;
    return generateCoachFeedback(currentMove, userColor);
  }, [currentMove, userColor]);

  const bestMoveUci = currentMove?.topLinesBefore?.[0]?.bestMoveUci;
  const bestSan = useMemo(() => {
    if (!currentMove || !bestMoveUci) return null;
    const sans = uciLineToSan(currentMove.fenBefore, [bestMoveUci], 1);
    return sans[0] ?? null;
  }, [currentMove, bestMoveUci]);

  const meta = currentMove?.classification
    ? CLASSIFICATION_META[currentMove.classification]
    : null;

  const isRetryEligible =
    currentMove?.classification === "mistake" ||
    currentMove?.classification === "miss" ||
    currentMove?.classification === "blunder";

  const pct =
    progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  return (
    <div className="lg:hidden px-3 py-2 flex items-end gap-2.5 shrink-0">
      {/* Circular Coach Avatar */}
      <div className="w-11 h-11 rounded-full bg-[#302e2b] border border-[#4a4743] shrink-0 flex items-center justify-center shadow-md overflow-hidden">
        <span className="text-xl leading-none select-none" aria-hidden="true">
          🎓
        </span>
      </div>

      {/* Crisp White Speech Bubble */}
      <div className="bg-white text-[#262421] rounded-2xl rounded-bl-sm px-3 py-2 flex-1 min-w-0 shadow-md relative">
        {/* Left-pointing speech tail */}
        <span
          className="absolute -left-1.5 bottom-2 w-3 h-3 bg-white rotate-45 rounded-[1px]"
          aria-hidden="true"
        />

        <div key={`${currentPly}-${previewMode}-${showStepIndex}`} className="animate-coach-fade-in">
        {!parsedGame ? (
          <div className="relative flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#262421]">
                Ready to review a game
              </p>
              <p className="text-xs text-[#3c3a37] leading-snug line-clamp-2">
                Load a PGN or import from Chess.com to begin.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenImporter}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#81b64c] text-white text-xs font-bold shadow-sm active:scale-95 transition"
            >
              Load
            </button>
          </div>
        ) : isAnalyzing ? (
          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-extrabold text-[#262421] flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#81b64c]" />
                Reviewing game...
              </span>
              <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded tabular-nums">
                {pct}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-[#e3e0da] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#81b64c] transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        ) : !analyzedMoves ? (
          <div className="relative flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#262421] truncate">
                {parsedGame.headers.white} vs {parsedGame.headers.black}
              </p>
              <p className="text-xs text-[#3c3a37] leading-snug line-clamp-1">
                {parsedGame.moves.length} plies loaded. Start engine review.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartReview}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#81b64c] text-white text-xs font-bold shadow-sm flex items-center gap-1 active:scale-95 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Review
            </button>
          </div>
        ) : retryState?.active ? (
          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="text-xs font-extrabold text-[#262421] truncate">
                {retryState.status === "correct" || retryState.status === "close"
                  ? "Great find!"
                  : retryState.status === "wrong"
                  ? "Not quite — try again"
                  : "Find the best move!"}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {onExitRetry && (
                  <button
                    type="button"
                    onClick={onExitRetry}
                    className="px-2 py-0.5 rounded bg-[#eceae6] hover:bg-[#dedbd4] text-[#262421] text-[11px] font-bold transition"
                  >
                    Exit
                  </button>
                )}
                <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded tabular-nums">
                  {evalLabel}
                </span>
              </div>
            </div>
            <p className="text-xs text-[#3c3a37] leading-snug line-clamp-2">
              {retryState.feedback || "Tap or drag the strongest move on the board."}
            </p>
          </div>
        ) : previewMode === "show" && continuationSteps.length > 0 ? (
          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-extrabold text-[#262421] truncate">
                Follow-up Line
              </span>
              <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded shrink-0 tabular-nums">
                {evalLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {continuationSteps.map((step, idx) => {
                const isPlayedStep = idx === showStepIndex - 1;
                const isUpcomingStep = idx === showStepIndex;
                const label =
                  step.color === "w"
                    ? `${step.moveNumber}. ${step.san}`
                    : idx === 0
                    ? `${step.moveNumber}... ${step.san}`
                    : step.san;
                return (
                  <button
                    key={`${idx}-${step.san}`}
                    type="button"
                    onClick={() => onSelectShowStep(idx + 1)}
                    className={`px-1.5 py-0.5 rounded text-[11px] font-semibold leading-tight transition cursor-pointer ${
                      isPlayedStep
                        ? "bg-[#81b64c] text-white font-bold shadow-xs"
                        : isUpcomingStep
                        ? "bg-[#eceae6] text-[#262421] ring-2 ring-[#f59e0b]/80 font-bold"
                        : "bg-[#eceae6] text-[#262421] hover:bg-[#dedbd4]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : previewMode === "best" && currentMove ? (
          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-black text-white shrink-0"
                  style={{ backgroundColor: CLASSIFICATION_META.best.color }}
                >
                  {CLASSIFICATION_META.best.symbol}
                </span>
                <span className="text-xs font-extrabold text-[#262421] truncate">
                  {bestSan ? `Best Move: ${bestSan}` : "Best Move"}
                </span>
              </div>
              <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded shrink-0 tabular-nums">
                {evalLabel}
              </span>
            </div>
            <p className="text-xs text-[#3c3a37] leading-snug line-clamp-2">
              {bestMoveUci && currentMove.uci === bestMoveUci
                ? `${bestSan ?? currentMove.san} was already the best move.`
                : `Best move was ${bestSan ?? "the engine's top choice"}.`}
            </p>
          </div>
        ) : currentPly === 0 || !currentMove ? (
          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="text-xs font-extrabold text-[#262421] truncate">
                Starting Position
              </span>
              <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded shrink-0 tabular-nums">
                {evalLabel}
              </span>
            </div>
            <p className="text-xs text-[#3c3a37] leading-snug line-clamp-2">
              Tap Next to step through the game move by move.
            </p>
          </div>
        ) : (
          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                {meta && (
                  <span
                    className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-black text-white shrink-0"
                    style={{ backgroundColor: meta.color }}
                  >
                    {meta.symbol}
                  </span>
                )}
                <span className="text-xs font-extrabold text-[#262421] truncate">
                  {coachFeedback?.headline ?? `${currentMove.san}`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isRetryEligible && onStartRetry && (
                  <button
                    type="button"
                    onClick={onStartRetry}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#e68a2e]/15 hover:bg-[#e68a2e]/25 text-[#b55e0a] text-[11px] font-bold transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Retry
                  </button>
                )}
                <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded tabular-nums">
                  {evalLabel}
                </span>
              </div>
            </div>
            <p className="text-xs text-[#3c3a37] leading-snug line-clamp-2">
              {coachFeedback?.explanation}
            </p>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
