"use client";

import React, { useMemo } from "react";
import { AnalyzedMove, ParsedGame, RetryState } from "@/types/chess";
import { CLASSIFICATION_META } from "@/lib/classifier";
import { generateCoachFeedback } from "@/lib/coach";
import { uciLineToSan } from "@/lib/pgnParser";
import { Sparkles, Loader2 } from "lucide-react";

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
  showBestOverride: boolean;
  userColor?: "w" | "b";
  onStartReview: () => void;
  onOpenImporter: () => void;
}

function formatEvalPill(
  evalCp: number | null,
  evalMate: number | null,
  currentMove: AnalyzedMove | null
): string {
  if (currentMove?.san.endsWith("#")) {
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
  showBestOverride,
  userColor,
  onStartReview,
  onOpenImporter,
}: MobileCoachCardProps) {
  const evalLabel = useMemo(
    () => formatEvalPill(evalCp, evalMate, currentMove),
    [evalCp, evalMate, currentMove]
  );

  const coachFeedback = useMemo(() => {
    if (!currentMove) return null;
    return generateCoachFeedback(currentMove, userColor);
  }, [currentMove, userColor]);

  const bestSan = useMemo(() => {
    if (!currentMove) return null;
    const bestUci = currentMove.topLinesBefore?.[0]?.bestMoveUci;
    if (!bestUci || bestUci === currentMove.uci) return null;
    const sans = uciLineToSan(currentMove.fenBefore, [bestUci], 1);
    return sans[0] ?? null;
  }, [currentMove]);

  const meta = currentMove?.classification
    ? CLASSIFICATION_META[currentMove.classification]
    : null;

  const isBadMove =
    currentMove?.classification === "inaccuracy" ||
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
              <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded">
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
              <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded shrink-0">
                {evalLabel}
              </span>
            </div>
            <p className="text-xs text-[#3c3a37] leading-snug line-clamp-2">
              {retryState.feedback || "Tap or drag the strongest move on the board."}
            </p>
          </div>
        ) : currentPly === 0 || !currentMove ? (
          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="text-xs font-extrabold text-[#262421] truncate">
                Starting Position
              </span>
              <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded shrink-0">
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
              <span className="bg-[#eceae6] text-[#262421] font-bold text-xs px-2 py-0.5 rounded shrink-0">
                {evalLabel}
              </span>
            </div>
            <p className="text-xs text-[#3c3a37] leading-snug line-clamp-2">
              {(showBestOverride || isBadMove) && bestSan ? (
                <>
                  <span className="font-bold text-[#4e7837]">Best: {bestSan}. </span>
                  {coachFeedback?.explanation}
                </>
              ) : (
                coachFeedback?.explanation
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
