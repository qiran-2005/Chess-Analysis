"use client";

import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { GameHeaders, AnalyzedMove, MoveClassification, RetryState } from "@/types/chess";
import { CLASSIFICATION_META } from "@/lib/classifier";

interface BoardAreaProps {
  headers?: GameHeaders | null;
  fen?: string;
  lastMove?: { from: string; to: string } | null;
  currentMove?: AnalyzedMove | null;
  boardOrientation?: "white" | "black";
  evalCp?: number | null;
  evalMate?: number | null;
  retryState?: RetryState | null;
  onPieceDrop?: (sourceSquare: string, targetSquare: string | null) => boolean;
  onFlipBoard?: () => void;
  onFirst?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onLast?: () => void;
  canGoPrev?: boolean;
  canGoNext?: boolean;
  showBestArrowOverride?: boolean;
  previewArrow?: { from: string; to: string; color?: string } | null;
  mobileCompact?: boolean;
}

const DEFAULT_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const BAD_CLASSIFICATIONS = new Set<MoveClassification>([
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
]);

/**
 * BoardArea — Left column: animated vertical eval bar + chessboard + player info.
 * Supports board orientation flipping, dynamic FEN, last-move highlighting,
 * on-board classification badges, best-move arrows, dynamic eval animation, and Retry Mode.
 */
export default function BoardArea({
  headers,
  fen = DEFAULT_FEN,
  lastMove = null,
  currentMove = null,
  boardOrientation = "white",
  evalCp = null,
  evalMate = null,
  retryState = null,
  onPieceDrop,
  onFlipBoard,
  onFirst,
  onPrev,
  onNext,
  onLast,
  canGoPrev = false,
  canGoNext = false,
  showBestArrowOverride = false,
  previewArrow = null,
  mobileCompact = false,
}: BoardAreaProps) {
  const isFlipped = boardOrientation === "black";

  const blackName = headers?.black || "Black";
  const blackElo = headers?.blackElo || "";
  const whiteName = headers?.white || "White";
  const whiteElo = headers?.whiteElo || "";

  // Dynamic player assignment based on orientation
  const topPlayer = isFlipped
    ? { name: whiteName, elo: whiteElo, color: "w" as const }
    : { name: blackName, elo: blackElo, color: "b" as const };

  const bottomPlayer = isFlipped
    ? { name: blackName, elo: blackElo, color: "b" as const }
    : { name: whiteName, elo: whiteElo, color: "w" as const };

  const isRetryActive = Boolean(retryState?.active);
  const isCheckmateMove = Boolean(!isRetryActive && currentMove?.san.endsWith("#"));

  // Calculate Eval Bar fill percentage (0 to 100)
  let whitePercent = 50;
  if (isCheckmateMove && currentMove) {
    whitePercent = currentMove.color === "w" ? 100 : 0;
  } else if (evalMate !== null && evalMate !== undefined) {
    whitePercent = evalMate > 0 ? 100 : 0;
  } else if (evalCp !== null && evalCp !== undefined) {
    const e = 1 / (1 + Math.exp(-0.004 * evalCp));
    whitePercent = Math.min(95, Math.max(5, e * 100));
  }

  // Format score label
  let scoreLabel = "0.0";
  if (isCheckmateMove && currentMove) {
    scoreLabel = currentMove.color === "w" ? "1-0" : "0-1";
  } else if (evalMate !== null && evalMate !== undefined) {
    scoreLabel = `M${Math.abs(evalMate)}`;
  } else if (evalCp !== null && evalCp !== undefined) {
    scoreLabel = (Math.abs(evalCp) / 100).toFixed(1);
  }

  const isWhiteAhead = isCheckmateMove && currentMove
    ? currentMove.color === "w"
    : evalMate !== null && evalMate !== undefined
      ? evalMate > 0
      : (evalCp ?? 0) >= 0;

  // Label positioning and text color according to board orientation
  const labelPosition = isFlipped
    ? isWhiteAhead
      ? "top-1"
      : "bottom-1"
    : isWhiteAhead
    ? "bottom-1"
    : "top-1";

  const labelTextColor = isWhiteAhead ? "text-[#403d39]" : "text-[#ffffff]";

  const displayFen = isRetryActive
    ? retryState?.attemptedFen || currentMove?.fenBefore || fen
    : fen;
  const allowDragging = Boolean(
    isRetryActive && retryState?.status !== "correct" && retryState?.status !== "close"
  );

  // Tap-to-move selection state for touch devices during Retry Mode
  const [selectedSquare, setSelectedSquare] = useState<{
    fen: string;
    square: string;
  } | null>(null);

  const activeSelectedSquare =
    allowDragging && selectedSquare?.fen === displayFen
      ? selectedSquare.square
      : null;

  const handleSquareClick = ({
    piece,
    square,
  }: {
    piece: { pieceType: string } | null;
    square: string;
  }) => {
    if (!allowDragging || !onPieceDrop) return;

    if (!activeSelectedSquare) {
      if (piece) {
        setSelectedSquare({ fen: displayFen, square });
      }
      return;
    }

    if (activeSelectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    onPieceDrop(activeSelectedSquare, square);
    setSelectedSquare(null);
  };

  // Move highlight for from and to squares (or selected tap-to-move square + legal dots in Retry Mode)
  const squareStyles = useMemo(() => {
    if (isRetryActive) {
      if (!activeSelectedSquare) return undefined;
      const styles: Record<string, React.CSSProperties> = {
        [activeSelectedSquare]: {
          backgroundColor: "rgba(255, 255, 51, 0.45)",
        },
      };
      try {
        const chess = new Chess(displayFen);
        const moves = chess.moves({
          square: activeSelectedSquare as Parameters<Chess["moves"]>[0]["square"],
          verbose: true,
        });
        for (const m of moves) {
          styles[m.to] = m.captured
            ? {
                background:
                  "radial-gradient(circle, transparent 58%, rgba(0, 0, 0, 0.24) 60%, rgba(0, 0, 0, 0.24) 74%, transparent 76%)",
              }
            : {
                background:
                  "radial-gradient(circle, rgba(0, 0, 0, 0.22) 22%, transparent 24%)",
              };
        }
      } catch {
        // Ignore invalid FEN in retry preview
      }
      return styles;
    }
    if (!lastMove) return undefined;
    const classification = currentMove?.classification;
    const highlightColor = classification
      ? `${CLASSIFICATION_META[classification].color}59`
      : "rgba(255, 255, 51, 0.4)";

    return {
      [lastMove.from]: { backgroundColor: highlightColor },
      [lastMove.to]: { backgroundColor: highlightColor },
    };
  }, [isRetryActive, activeSelectedSquare, displayFen, lastMove, currentMove]);

  // Best-move arrow for inaccuracy / mistake / miss / blunder, or explicit preview arrows
  const arrows = useMemo(() => {
    if (isRetryActive) {
      return [];
    }
    if (previewArrow) {
      return [
        {
          startSquare: previewArrow.from,
          endSquare: previewArrow.to,
          color: previewArrow.color ?? "rgba(245, 158, 11, 0.88)",
        },
      ];
    }
    if (!currentMove) {
      return [];
    }
    const isBadMove =
      currentMove.classification !== undefined &&
      currentMove.classification !== null &&
      BAD_CLASSIFICATIONS.has(currentMove.classification);

    if (!showBestArrowOverride && !isBadMove) {
      return [];
    }
    const bestMoveUci = currentMove.topLinesBefore?.[0]?.bestMoveUci;
    if (
      !bestMoveUci ||
      bestMoveUci.length < 4 ||
      (!showBestArrowOverride && bestMoveUci === currentMove.uci)
    ) {
      return [];
    }
    return [
      {
        startSquare: bestMoveUci.slice(0, 2),
        endSquare: bestMoveUci.slice(2, 4),
        color: "rgba(129, 182, 76, 0.85)",
      },
    ];
  }, [isRetryActive, previewArrow, currentMove, showBestArrowOverride]);

  // On-board classification badge coordinate calculation (hidden during Retry Mode or mobile previews)
  const badgeOverlay = useMemo(() => {
    if (
      isRetryActive ||
      showBestArrowOverride ||
      previewArrow ||
      !currentMove?.classification ||
      !currentMove.to
    ) {
      return null;
    }
    const meta = CLASSIFICATION_META[currentMove.classification];
    const square = currentMove.to;
    const fileIdx = square.charCodeAt(0) - 97;
    const rankIdx = parseInt(square[1], 10) - 1;
    if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) return null;

    const col = isFlipped ? 7 - fileIdx : fileIdx;
    const row = isFlipped ? rankIdx : 7 - rankIdx;

    const translateX = col === 7 ? "-95%" : "-70%";
    const translateY = row === 0 ? "5%" : "-15%";

    return {
      meta,
      left: `${(col + 1) * 12.5}%`,
      top: `${row * 12.5}%`,
      transform: `translate(${translateX}, ${translateY})`,
    };
  }, [isRetryActive, showBestArrowOverride, previewArrow, currentMove, isFlipped]);

  return (
    <div
      className={`flex flex-col items-center gap-1.5 w-full ${
        mobileCompact
          ? "max-w-[min(100vw-8px,calc(100dvh-260px))] lg:max-w-[min(600px,calc(100vh-230px))]"
          : "max-w-[min(100vw-16px,600px)] lg:max-w-[min(600px,calc(100vh-230px))]"
      }`}
    >
      {/* ── Top Player Info Strip ─────────────────────────────── */}
      <div className={mobileCompact ? "hidden lg:flex w-full" : "w-full"}>
        <PlayerStrip
          name={topPlayer.name}
          elo={topPlayer.elo}
          color={topPlayer.color}
        />
      </div>

      {/* ── Board Row: Animated Eval Bar + Chessboard ─────────── */}
      <div
        className={`flex items-stretch gap-1.5 sm:gap-2 w-full ${
          mobileCompact ? "max-h-[calc(100dvh-260px)] lg:max-h-none" : ""
        }`}
      >
        {/* Eval Bar — White fill anchors to bottom if normal, top if flipped */}
        <div
          className={`relative ${
            mobileCompact ? "w-3.5 lg:w-6" : "w-5 sm:w-6"
          } shrink-0 rounded-sm overflow-hidden self-stretch flex flex-col ${
            isFlipped ? "justify-start" : "justify-end"
          }`}
          style={{ backgroundColor: "#403d39" }}
        >
          {/* White fill bar with smooth height transition */}
          <div
            className="w-full transition-[height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              backgroundColor: "#ffffff",
              height: `${whitePercent}%`,
            }}
          />

          {/* Dynamic score label */}
          <span
            className={`absolute ${labelPosition} left-0 right-0 text-center text-[10px] font-bold ${labelTextColor} leading-none select-none z-10 font-mono tabular-nums`}
          >
            {scoreLabel}
          </span>
        </div>

        {/* Chessboard + On-Board Classification Badge Overlay */}
        <div
          className={`flex-1 aspect-square min-w-0 relative rounded-sm transition-shadow duration-300 ${
            allowDragging ? "touch-none" : ""
          } ${
            isRetryActive && retryState?.status === "wrong"
              ? "animate-retry-shake"
              : isRetryActive &&
                (retryState?.status === "correct" || retryState?.status === "close")
              ? "ring-2 ring-[#81b64c] shadow-[0_0_16px_rgba(129,182,76,0.35)]"
              : ""
          }`}
        >
          <Chessboard
            options={{
              position: displayFen,
              boardOrientation,
              squareStyles,
              arrows,
              allowDragging,
              onSquareClick: allowDragging ? handleSquareClick : undefined,
              onPieceDrop: onPieceDrop
                ? ({ sourceSquare, targetSquare }) => {
                    setSelectedSquare(null);
                    return onPieceDrop(sourceSquare, targetSquare);
                  }
                : undefined,
              darkSquareStyle: { backgroundColor: "#769656" },
              lightSquareStyle: { backgroundColor: "#eeeed2" },
              animationDurationInMs: 180,
            }}
          />

          {badgeOverlay && (
            <div
              key={`${currentMove?.ply}-${currentMove?.classification}`}
              className={`absolute pointer-events-none z-30 w-5 h-5 sm:w-7 sm:h-7 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white font-extrabold text-[10px] sm:text-xs font-mono leading-none select-none animate-badge-pop ${
                currentMove?.classification === "brilliant"
                  ? "animate-brilliant-glow"
                  : ""
              }`}
              style={{
                backgroundColor: badgeOverlay.meta.color,
                left: badgeOverlay.left,
                top: badgeOverlay.top,
                transform: badgeOverlay.transform,
              }}
              title={badgeOverlay.meta.label}
            >
              {badgeOverlay.meta.symbol}
            </div>
          )}
        </div>
      </div>

      {/* ── Bottom Player Info Strip ──────────────────────────── */}
      <div className={mobileCompact ? "hidden lg:flex w-full" : "w-full"}>
        <PlayerStrip
          name={bottomPlayer.name}
          elo={bottomPlayer.elo}
          color={bottomPlayer.color}
        />
      </div>

      {/* ── Board Navigation Controls Bar ─────────────────────── */}
      <div
        className={`${
          mobileCompact ? "hidden lg:flex" : "flex"
        } w-full bg-[#262421] border border-[#3c3a37] rounded-lg px-3 py-1.5 items-center justify-between shrink-0`}
      >
        <button
          type="button"
          onClick={onFlipBoard}
          title="Flip Board (F)"
          aria-label="Flip Board"
          className="min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] transition-colors cursor-pointer"
        >
          <ArrowUpDown size={18} />
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onFirst}
            disabled={!canGoPrev}
            title="First Move (Home / ArrowUp)"
            aria-label="First Move"
            className="min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-neutral-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronsLeft size={18} />
          </button>
          <button
            type="button"
            onClick={onPrev}
            disabled={!canGoPrev}
            title="Previous Move (ArrowLeft)"
            aria-label="Previous Move"
            className="min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-neutral-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={!canGoNext}
            title="Next Move (ArrowRight)"
            aria-label="Next Move"
            className="min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-neutral-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            onClick={onLast}
            disabled={!canGoNext}
            title="Last Move (End / ArrowDown)"
            aria-label="Last Move"
            className="min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 p-2 lg:p-1.5 flex items-center justify-center rounded text-neutral-400 hover:text-white hover:bg-[#363430] disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-neutral-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronsRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Player Info Strip ─────────────────────────────────────────── */
function PlayerStrip({
  name,
  elo,
  color,
}: {
  name: string;
  elo: string;
  color: "w" | "b";
}) {
  return (
    <div
      className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm shrink-0"
      style={{ backgroundColor: "#262421" }}
    >
      {/* Piece color indicator */}
      <div
        className="w-5 h-5 rounded-sm shrink-0"
        style={{
          backgroundColor: color === "w" ? "#eeeed2" : "#769656",
        }}
      />
      <span className="text-white font-medium">{name}</span>
      {elo && <span className="text-gray-400 text-xs">({elo})</span>}
    </div>
  );
}
