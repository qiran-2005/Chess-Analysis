"use client";

import React, { useEffect, useRef } from "react";
import { AnalyzedMove, ParsedGame } from "@/types/chess";
import { CLASSIFICATION_META } from "@/lib/classifier";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface MobileMoveStripProps {
  moves: ParsedGame["moves"];
  analyzedMoves: AnalyzedMove[] | null;
  currentPly: number;
  onSelectPly: (ply: number) => void;
  onPrev: () => void;
  onNext: () => void;
  canGoPrev: boolean;
  canGoNext: boolean;
}

export default function MobileMoveStrip({
  moves,
  analyzedMoves,
  currentPly,
  onSelectPly,
  onPrev,
  onNext,
  canGoPrev,
  canGoNext,
}: MobileMoveStripProps) {
  const activeChipRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeChipRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [currentPly]);

  return (
    <div className="lg:hidden shrink-0 h-12 px-2 flex items-center gap-1 bg-[#262421]">
      <button
        type="button"
        onClick={onPrev}
        disabled={!canGoPrev}
        aria-label="Previous move"
        className="w-10 h-10 shrink-0 rounded-lg flex items-center justify-center text-[#c3c0bc] hover:text-white hover:bg-[#33312e] disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      <div className="flex-1 overflow-x-auto no-scrollbar flex items-center gap-1.5 px-1">
        {moves.length === 0 ? (
          <span className="text-xs text-[#8b8987] px-2">No moves loaded</span>
        ) : (
          moves.map((m) => {
            const analyzed = analyzedMoves?.[m.ply - 1];
            const meta = analyzed?.classification
              ? CLASSIFICATION_META[analyzed.classification]
              : null;
            const isActive = currentPly === m.ply;
            const showIcon =
              meta &&
              analyzed?.classification !== "book" &&
              analyzed?.classification !== "good";

            return (
              <button
                key={m.ply}
                ref={isActive ? activeChipRef : null}
                type="button"
                onClick={() => onSelectPly(m.ply)}
                className={`shrink-0 inline-flex items-center gap-1 text-xs rounded px-2 py-1 transition whitespace-nowrap ${
                  isActive
                    ? "bg-[#3c3a37] text-white font-bold border-b-2 border-[#81b64c]"
                    : "text-[#c3c0bc] hover:bg-[#302e2b]"
                }`}
              >
                {m.color === "w" && (
                  <span className="text-[#8b8987] font-medium">{m.moveNumber}.</span>
                )}
                {showIcon && meta && (
                  <span
                    className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full text-[9px] font-black text-white leading-none"
                    style={{ backgroundColor: meta.color }}
                  >
                    {meta.symbol}
                  </span>
                )}
                <span>{m.san}</span>
              </button>
            );
          })
        )}
      </div>

      <button
        type="button"
        onClick={onNext}
        disabled={!canGoNext}
        aria-label="Next move"
        className="w-10 h-10 shrink-0 rounded-lg flex items-center justify-center text-[#c3c0bc] hover:text-white hover:bg-[#33312e] disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}
