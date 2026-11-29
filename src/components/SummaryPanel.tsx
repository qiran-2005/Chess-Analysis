"use client";

import { useMemo } from "react";
import {
  ParsedGame,
  AnalyzedMove,
  MoveClassification,
  EngineLine,
  PlayerPhaseGrades,
  GamePhase,
  EngineDepthPreset,
} from "@/types/chess";
import { CLASSIFICATION_META } from "@/lib/classifier";
import EvalGraph from "@/components/EvalGraph";
import { Bot } from "lucide-react";

interface SummaryPanelProps {
  parsedGame?: ParsedGame | null;
  analyzedMoves: AnalyzedMove[];
  whiteAccuracy?: number | null;
  blackAccuracy?: number | null;
  whiteGameRating?: number | null;
  blackGameRating?: number | null;
  whitePhases?: PlayerPhaseGrades | null;
  blackPhases?: PlayerPhaseGrades | null;
  analyzedDepth?: EngineDepthPreset | null;
  currentPly: number;
  evaluations?: EngineLine[][] | null;
  panelMode: "summary" | "review";
  onSetPanelMode: (mode: "summary" | "review") => void;
  onSelectPly: (ply: number) => void;
  onStartReview: () => void;
  onOpenImporter: () => void;
}

const PHASE_ROWS: { key: GamePhase; label: string }[] = [
  { key: "opening", label: "Opening" },
  { key: "middlegame", label: "Middlegame" },
  { key: "endgame", label: "Endgame" },
];

/**
 * SummaryPanel — Chess.com Dark Game Review summary card.
 * Features coach greeting, advantage graph, accuracy comparison,
 * 10-tier move classification tally, Game Rating, Phase Grades, and review actions.
 */
export default function SummaryPanel({
  parsedGame,
  analyzedMoves,
  whiteAccuracy,
  blackAccuracy,
  whiteGameRating,
  blackGameRating,
  whitePhases,
  blackPhases,
  analyzedDepth,
  currentPly,
  evaluations,
  panelMode,
  onSetPanelMode,
  onSelectPly,
  onStartReview,
  onOpenImporter,
}: SummaryPanelProps) {
  const headers = parsedGame?.headers;

  // Compute White and Black classification tallies
  const { whiteCounts, blackCounts, totalWhiteMoves, totalBlackMoves } = useMemo(() => {
    const wCounts: Record<MoveClassification, number> = {
      brilliant: 0,
      great: 0,
      best: 0,
      book: 0,
      forced: 0,
      excellent: 0,
      good: 0,
      inaccuracy: 0,
      mistake: 0,
      miss: 0,
      blunder: 0,
    };

    const bCounts: Record<MoveClassification, number> = {
      brilliant: 0,
      great: 0,
      best: 0,
      book: 0,
      forced: 0,
      excellent: 0,
      good: 0,
      inaccuracy: 0,
      mistake: 0,
      miss: 0,
      blunder: 0,
    };

    let wTotal = 0;
    let bTotal = 0;

    for (const m of analyzedMoves) {
      if (m.color === "w") {
        wTotal++;
        if (m.classification && wCounts[m.classification] !== undefined) {
          wCounts[m.classification]++;
        }
      } else {
        bTotal++;
        if (m.classification && bCounts[m.classification] !== undefined) {
          bCounts[m.classification]++;
        }
      }
    }

    return {
      whiteCounts: wCounts,
      blackCounts: bCounts,
      totalWhiteMoves: wTotal,
      totalBlackMoves: bTotal,
    };
  }, [analyzedMoves]);

  // Exact Chess.com display order (show 'forced' only if either player has > 0)
  const displayTiers = useMemo<MoveClassification[]>(() => {
    const list: MoveClassification[] = [
      "brilliant",
      "great",
      "best",
      "book",
    ];

    if (whiteCounts.forced > 0 || blackCounts.forced > 0) {
      list.push("forced");
    }

    list.push("excellent", "good", "inaccuracy", "mistake", "miss", "blunder");
    return list;
  }, [whiteCounts.forced, blackCounts.forced]);

  // Dynamic 1-line coach greeting
  const coachGreeting = useMemo(() => {
    const hasBrilliant = whiteCounts.brilliant > 0 || blackCounts.brilliant > 0;
    const hasBlunder = whiteCounts.blunder > 0 || blackCounts.blunder > 0;
    const wAcc = whiteAccuracy ?? 0;
    const bAcc = blackAccuracy ?? 0;

    if (hasBrilliant) {
      return "There was a brilliant sacrifice in this game! Ready to review?";
    }
    if (wAcc >= 90 && bAcc >= 90) {
      return "An exceptionally accurate battle by both sides! Ready to review?";
    }
    if (hasBlunder) {
      return "A dramatic game with key turnarounds. Let's walk through it.";
    }
    return "Game analyzed! Let's walk through the key moments.";
  }, [whiteCounts, blackCounts, whiteAccuracy, blackAccuracy]);

  // Clicking graph in Summary selects ply and switches to Review mode
  const handleGraphSelectPly = (ply: number) => {
    onSelectPly(ply);
    onSetPanelMode("review");
  };

  return (
    <div
      className="flex flex-col rounded-lg overflow-hidden border shadow-lg w-full h-auto max-h-[82dvh] lg:max-h-none lg:h-[calc(min(600px,calc(100vh-230px))+124px)]"
      style={{
        backgroundColor: "#262421",
        borderColor: "#3c3a37",
      }}
    >
      {/* ── Tab Header (Summary | Review) ─────────────────────── */}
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

      {/* ── Scrollable Body ───────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* 1. Coach Greeting Strip */}
        <div className="flex items-center gap-2.5 px-3 py-2 bg-[#211f1c] border-b border-[#3c3a37] shrink-0">
          <div className="w-7 h-7 rounded-full bg-[#302e2b] border border-[#3c3a37] flex items-center justify-center shrink-0">
            <Bot size={15} className="text-[#81b64c]" />
          </div>
          <p className="text-neutral-200 text-xs leading-snug line-clamp-2">
            {coachGreeting}
          </p>
        </div>

        {/* 2. Interactive Advantage Graph */}
        <div className="px-3 pt-2 pb-1 bg-[#211f1c] border-b border-[#3c3a37] shrink-0">
          <EvalGraph
            analyzedMoves={analyzedMoves}
            currentPly={currentPly}
            onSelectPly={handleGraphSelectPly}
            initialEvalCp={evaluations?.[0]?.[0]?.scoreCp ?? null}
            initialEvalMate={evaluations?.[0]?.[0]?.scoreMate ?? null}
          />
        </div>

        {/* 3. Players & Accuracy Comparison Row */}
        <div className="px-4 py-2 bg-[#1e1c18] border-b border-[#3c3a37] flex items-center justify-between shrink-0">
          {/* White Player & Accuracy */}
          <div className="flex flex-col items-center gap-1 flex-1 min-w-0 pr-2">
            <div className="flex items-center gap-1.5 max-w-full">
              <div className="w-3.5 h-3.5 rounded-xs bg-[#eeeed2] border border-[#d6d6ba] shrink-0" />
              <span className="font-semibold text-white truncate text-xs">
                {headers?.white || "White"}
              </span>
            </div>
            <span className="bg-white text-[#262421] font-extrabold px-3 py-0.5 rounded text-sm tracking-tight shadow-xs">
              {whiteAccuracy !== null && whiteAccuracy !== undefined ? `${whiteAccuracy}%` : "--"}
            </span>
          </div>

          {/* Center Accuracy Label */}
          <div className="flex flex-col items-center justify-center shrink-0 px-2 text-neutral-500 font-bold text-[10px] uppercase tracking-wider">
            <span>Accuracy</span>
          </div>

          {/* Black Player & Accuracy */}
          <div className="flex flex-col items-center gap-1 flex-1 min-w-0 pl-2">
            <div className="flex items-center gap-1.5 max-w-full">
              <div className="w-3.5 h-3.5 rounded-xs bg-[#769656] border border-[#5b7543] shrink-0" />
              <span className="font-semibold text-white truncate text-xs">
                {headers?.black || "Black"}
              </span>
            </div>
            <span className="bg-[#3c3a37] text-white font-extrabold px-3 py-0.5 rounded border border-[#524f4b] text-sm tracking-tight shadow-xs">
              {blackAccuracy !== null && blackAccuracy !== undefined ? `${blackAccuracy}%` : "--"}
            </span>
          </div>
        </div>

        {/* 4. Classification Tally List (Header + Rows) */}
        <div className="grid grid-cols-[1fr_36px_28px_36px] items-center px-4 py-1 text-[11px] font-semibold text-neutral-400 border-b border-[#3c3a37] bg-[#211f1c] shrink-0">
          <span>Move Quality</span>
          <span className="flex justify-center items-center" title={`White (${totalWhiteMoves} moves)`}>
            <span className="w-2.5 h-2.5 rounded-xs bg-[#eeeed2]" />
          </span>
          <span />
          <span className="flex justify-center items-center" title={`Black (${totalBlackMoves} moves)`}>
            <span className="w-2.5 h-2.5 rounded-xs bg-[#769656]" />
          </span>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 px-2 py-0.5 space-y-0.5">
          {displayTiers.map((tier) => {
            const meta = CLASSIFICATION_META[tier];
            const wCount = whiteCounts[tier];
            const bCount = blackCounts[tier];

            return (
              <div
                key={tier}
                className="grid grid-cols-[1fr_36px_28px_36px] items-center py-1 px-2 rounded hover:bg-[#2e2c28] transition-colors"
              >
                {/* Left: Label */}
                <span className="text-xs font-medium text-neutral-300 truncate">
                  {meta.label}
                </span>

                {/* White Count */}
                <span
                  className={`text-xs text-center font-mono ${
                    wCount > 0 ? "font-bold" : "text-neutral-500 font-normal"
                  }`}
                  style={{ color: wCount > 0 ? meta.color : undefined }}
                >
                  {wCount}
                </span>

                {/* Center Badge Icon */}
                <div className="flex justify-center">
                  <span
                    className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold font-mono shrink-0 select-none"
                    style={{
                      color: meta.color,
                      backgroundColor: meta.bgColor,
                      border: `1px solid ${meta.color}40`,
                    }}
                    title={meta.label}
                  >
                    {meta.symbol}
                  </span>
                </div>

                {/* Black Count */}
                <span
                  className={`text-xs text-center font-mono ${
                    bCount > 0 ? "font-bold" : "text-neutral-500 font-normal"
                  }`}
                  style={{ color: bCount > 0 ? meta.color : undefined }}
                >
                  {bCount}
                </span>
              </div>
            );
          })}

          {/* ── Game Rating Row (V2.2) ─────────────────────────── */}
          {whiteGameRating !== null &&
            whiteGameRating !== undefined &&
            blackGameRating !== null &&
            blackGameRating !== undefined && (
              <div className="mt-1.5 pt-2 pb-1.5 px-2 border-t border-[#3c3a37] grid grid-cols-[1fr_56px_56px] items-center gap-2">
                <span className="text-xs font-semibold text-neutral-300">
                  Game Rating
                </span>
                <div className="flex justify-center">
                  <span className="bg-white text-[#262421] font-extrabold text-sm px-3 py-0.5 rounded shadow-xs font-mono">
                    {whiteGameRating}
                  </span>
                </div>
                <div className="flex justify-center">
                  <span className="bg-[#3c3a37] text-white font-extrabold text-sm px-3 py-0.5 rounded border border-[#524f4b] shadow-xs font-mono">
                    {blackGameRating}
                  </span>
                </div>
              </div>
            )}

          {/* ── Game Phases Section (Opening / Middlegame / Endgame) ── */}
          {whitePhases && blackPhases && (
            <div className="mt-1 pt-1.5 pb-1 border-t border-[#3c3a37] space-y-0.5">
              {PHASE_ROWS.map(({ key, label }) => {
                const wPhase = whitePhases[key];
                const bPhase = blackPhases[key];
                const wMeta = wPhase.grade ? CLASSIFICATION_META[wPhase.grade] : null;
                const bMeta = bPhase.grade ? CLASSIFICATION_META[bPhase.grade] : null;

                return (
                  <div
                    key={key}
                    className="grid grid-cols-[1fr_56px_56px] items-center gap-2 py-1 px-2 rounded hover:bg-[#2e2c28] transition-colors"
                  >
                    <span className="text-xs font-medium text-neutral-300">
                      {label}
                    </span>

                    {/* White Phase Grade */}
                    <div className="flex justify-center">
                      {wMeta ? (
                        <span
                          className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold font-mono select-none"
                          style={{
                            color: wMeta.color,
                            backgroundColor: wMeta.bgColor,
                            border: `1px solid ${wMeta.color}40`,
                          }}
                          title={`${label}: ${wPhase.accuracy?.toFixed(1)}% (${wPhase.moveCount} moves)`}
                        >
                          {wMeta.symbol}
                        </span>
                      ) : (
                        <span className="text-xs text-neutral-500">—</span>
                      )}
                    </div>

                    {/* Black Phase Grade */}
                    <div className="flex justify-center">
                      {bMeta ? (
                        <span
                          className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold font-mono select-none"
                          style={{
                            color: bMeta.color,
                            backgroundColor: bMeta.bgColor,
                            border: `1px solid ${bMeta.color}40`,
                          }}
                          title={`${label}: ${bPhase.accuracy?.toFixed(1)}% (${bPhase.moveCount} moves)`}
                        >
                          {bMeta.symbol}
                        </span>
                      ) : (
                        <span className="text-xs text-neutral-500">—</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {analyzedDepth && (
            <div className="pt-1.5 pb-1 text-center text-[10px] font-mono text-neutral-500">
              Stockfish 19 · Depth {analyzedDepth}
            </div>
          )}
        </div>
      </div>

      {/* ── 5. Pinned Bottom Action Buttons ───────────────────── */}
      <div className="p-3 shrink-0 flex items-center gap-2 bg-[#211f1c] border-t border-[#3c3a37]">
        <button
          type="button"
          onClick={onOpenImporter}
          className="py-2.5 px-3.5 rounded-md text-xs font-semibold text-neutral-300 hover:text-white bg-[#302e2b] hover:bg-[#383633] border border-[#3c3a37] transition-colors cursor-pointer shrink-0"
        >
          New Game
        </button>
        <button
          type="button"
          onClick={onStartReview}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs font-bold text-white transition-colors cursor-pointer shadow-sm"
          style={{ backgroundColor: "#81b64c" }}
          onMouseOver={(e) =>
            ((e.target as HTMLButtonElement).style.backgroundColor = "#95cc5c")
          }
          onMouseOut={(e) =>
            ((e.target as HTMLButtonElement).style.backgroundColor = "#81b64c")
          }
        >
          Start Review
        </button>
      </div>
    </div>
  );
}
