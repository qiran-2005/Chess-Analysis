"use client";

import { useMemo, useRef, useState, useEffect } from "react";
import { AnalyzedMove, MoveClassification } from "@/types/chess";
import { CLASSIFICATION_META } from "@/lib/classifier";
import { evalToExpectedPoints } from "@/lib/chessMath";

interface EvalGraphProps {
  analyzedMoves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
  initialEvalCp?: number | null;
  initialEvalMate?: number | null;
}

interface GraphPoint {
  ply: number;
  whiteE: number;
  x: number;
  y: number;
  label: string;
  evalStr: string;
  classification?: MoveClassification;
}

const NOTABLE_CLASSIFICATIONS = new Set<MoveClassification>([
  "brilliant",
  "great",
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
]);

/**
 * EvalGraph — Sleek, interactive Chess.com-style SVG advantage chart.
 * Renders White-perspective advantage over game plies (0 to N).
 * White fill rises from the bottom; notable moves display colored classification dots.
 */
export default function EvalGraph({
  analyzedMoves,
  currentPly,
  onSelectPly,
  initialEvalCp = null,
  initialEvalMate = null,
}: EvalGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(340);
  const [hoveredPly, setHoveredPly] = useState<number | null>(null);

  // Measure container width dynamically
  useEffect(() => {
    if (!containerRef.current) return;
    const updateWidth = () => {
      if (containerRef.current) {
        const w = containerRef.current.clientWidth;
        if (w > 0) setContainerWidth(w);
      }
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const totalMoves = analyzedMoves.length;
  const height = 72;
  const padY = 4;
  const hUsable = height - 2 * padY;

  // Build N + 1 data points (ply 0 to totalMoves)
  const points = useMemo<GraphPoint[]>(() => {
    if (totalMoves === 0) return [];

    const pts: GraphPoint[] = [];

    // Ply 0 (initial position)
    const initE =
      initialEvalCp !== null || initialEvalMate !== null
        ? evalToExpectedPoints(initialEvalCp, initialEvalMate)
        : evalToExpectedPoints(30, null); // ~0.53

    let initEvalStr = "0.0";
    if (initialEvalMate !== null) {
      initEvalStr = `M${initialEvalMate > 0 ? "+" : ""}${initialEvalMate}`;
    } else if (initialEvalCp !== null) {
      initEvalStr = `${initialEvalCp > 0 ? "+" : ""}${(initialEvalCp / 100).toFixed(1)}`;
    }

    const x0 = 0;
    const y0 = padY + (1 - initE) * hUsable;
    pts.push({
      ply: 0,
      whiteE: initE,
      x: x0,
      y: y0,
      label: "Start",
      evalStr: initEvalStr,
    });

    // Plies 1 to totalMoves
    for (let i = 0; i < totalMoves; i++) {
      const m = analyzedMoves[i];
      // Convert player-perspective expected points to White-perspective
      const whiteE = m.color === "w" ? m.expectedPointsAfter : 1 - m.expectedPointsAfter;
      const x = ((i + 1) / totalMoves) * containerWidth;
      const y = padY + (1 - Math.max(0, Math.min(1, whiteE))) * hUsable;

      let evalStr = "0.0";
      if (m.san.endsWith("#")) {
        evalStr = m.color === "w" ? "1-0" : "0-1";
      } else if (m.evalAfterMate !== null) {
        evalStr = `M${m.evalAfterMate > 0 ? "+" : ""}${m.evalAfterMate}`;
      } else if (m.evalAfterCp !== null) {
        evalStr = `${m.evalAfterCp > 0 ? "+" : ""}${(m.evalAfterCp / 100).toFixed(1)}`;
      }

      const moveNumber = Math.ceil(m.ply / 2);
      const moveLabel = `${moveNumber}${m.color === "w" ? "." : "..."} ${m.san}`;

      pts.push({
        ply: m.ply,
        whiteE,
        x,
        y,
        label: moveLabel,
        evalStr,
        classification: m.classification,
      });
    }

    return pts;
  }, [analyzedMoves, totalMoves, containerWidth, initialEvalCp, initialEvalMate, hUsable, padY]);

  // SVG paths
  const { curvePath, fillPath } = useMemo(() => {
    if (points.length === 0) return { curvePath: "", fillPath: "" };

    const linePoints = points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" L ");
    const curve = `M ${linePoints}`;
    const fill = `M 0 ${height} L ${linePoints} L ${containerWidth.toFixed(1)} ${height} Z`;

    return { curvePath: curve, fillPath: fill };
  }, [points, containerWidth, height]);

  // Click & hover handlers
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || points.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const ply = Math.round(ratio * (points.length - 1));
    setHoveredPly(ply);
  };

  const handleMouseLeave = () => {
    setHoveredPly(null);
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || points.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const ply = Math.round(ratio * (points.length - 1));
    onSelectPly(ply);
  };

  if (points.length === 0) return null;

  const activePoint = points[Math.min(currentPly, points.length - 1)];
  const hoveredPoint = hoveredPly !== null ? points[hoveredPly] : null;

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative w-full h-[72px] bg-[#383531] rounded-md overflow-hidden cursor-pointer select-none group border border-[#484541]"
      title={hoveredPoint ? `${hoveredPoint.label} (${hoveredPoint.evalStr})` : "Advantage Graph (Click to navigate)"}
    >
      <svg
        width={containerWidth}
        height={height}
        className="block"
        style={{ width: "100%", height: "100%" }}
      >
        {/* Horizontal 0.5 midline (equal advantage) */}
        <line
          x1={0}
          y1={36}
          x2={containerWidth}
          y2={36}
          stroke="#5c5852"
          strokeWidth={1}
          strokeDasharray="3 3"
        />

        {/* White advantage filled polygon (fills upward from bottom) */}
        {fillPath && (
          <path
            d={fillPath}
            fill="#dcdad7"
            fillOpacity={0.9}
          />
        )}

        {/* Crisp curve along the evaluation line */}
        {curvePath && (
          <path
            d={curvePath}
            fill="none"
            stroke="#eae6e1"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Notable move colored dots */}
        {points.map((p) => {
          if (!p.classification || !NOTABLE_CLASSIFICATIONS.has(p.classification)) {
            return null;
          }
          const meta = CLASSIFICATION_META[p.classification];
          return (
            <circle
              key={`dot-${p.ply}`}
              cx={p.x}
              cy={p.y}
              r={2.8}
              fill={meta.color}
              stroke="#262421"
              strokeWidth={1}
            />
          );
        })}

        {/* Hover cursor line */}
        {hoveredPoint && hoveredPoint.ply !== activePoint?.ply && (
          <line
            x1={hoveredPoint.x}
            y1={0}
            x2={hoveredPoint.x}
            y2={height}
            stroke="#ffffff"
            strokeWidth={1}
            strokeOpacity={0.35}
            strokeDasharray="2 2"
          />
        )}

        {/* Active ply vertical highlight line & dot */}
        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              y1={0}
              x2={activePoint.x}
              y2={height}
              stroke="#ffffff"
              strokeWidth={1.5}
              strokeOpacity={0.8}
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r={4}
              fill="#ffffff"
              stroke="#262421"
              strokeWidth={1.5}
            />
          </g>
        )}
      </svg>

      {/* Lightweight Hover Tooltip Pill */}
      {hoveredPoint && (
        <div
          className="absolute pointer-events-none z-20 px-2 py-0.5 rounded text-[10px] font-mono font-medium shadow-md flex items-center gap-1.5 whitespace-nowrap"
          style={{
            backgroundColor: "rgba(30, 28, 26, 0.94)",
            border: "1px solid #4a4742",
            color: "#ffffff",
            left: Math.max(6, Math.min(containerWidth - 110, hoveredPoint.x - 45)),
            top: hoveredPoint.y < 36 ? "auto" : "6px",
            bottom: hoveredPoint.y < 36 ? "6px" : "auto",
          }}
        >
          <span>{hoveredPoint.label}</span>
          <span className="font-bold text-[#81b64c]">{hoveredPoint.evalStr}</span>
          {hoveredPoint.classification && (
            <span
              className="px-1 py-0.2 rounded text-[9px] font-bold leading-none"
              style={{
                color: CLASSIFICATION_META[hoveredPoint.classification].color,
                backgroundColor: CLASSIFICATION_META[hoveredPoint.classification].bgColor,
              }}
            >
              {CLASSIFICATION_META[hoveredPoint.classification].symbol}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
