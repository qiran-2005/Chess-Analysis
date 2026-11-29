"use client";

import { useMemo, useState } from "react";
import { SavedGameInsight } from "@/types/chess";
import { CLASSIFICATION_META } from "@/lib/classifier";
import {
  filterInsights,
  computeOverviewStats,
  computePhaseStats,
  computeOpeningStats,
  computeMistakeStats,
  generateStudyPlan,
} from "@/lib/insightsAnalytics";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  Clock,
  Layers,
  BookOpen,
  AlertTriangle,
  History,
  Trash2,
  Play,
  FolderOpen,
  Sparkles,
  Target,
} from "lucide-react";

interface InsightsDashboardProps {
  insights: SavedGameInsight[];
  onBackToReview: () => void;
  onOpenImporter: () => void;
  onReviewGame: (insight: SavedGameInsight) => void;
  onPracticeGame: (insight: SavedGameInsight) => void;
  onDeleteInsight: (id: string) => void;
  onClearAll: () => void;
}

type InsightsTab = "overview" | "phases" | "openings" | "mistakes" | "games";
type OpeningSortKey = "games" | "winRate" | "avgAccuracy";

const TABS: { id: InsightsTab; label: string; icon: typeof BarChart3 }[] = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "phases", label: "Phases", icon: Layers },
  { id: "openings", label: "Openings", icon: BookOpen },
  { id: "mistakes", label: "Mistakes", icon: AlertTriangle },
  { id: "games", label: "Games", icon: History },
];

export default function InsightsDashboard({
  insights,
  onBackToReview,
  onOpenImporter,
  onReviewGame,
  onPracticeGame,
  onDeleteInsight,
  onClearAll,
}: InsightsDashboardProps) {
  const [activeTab, setActiveTab] = useState<InsightsTab>("overview");
  const [colorFilter, setColorFilter] = useState<"all" | "w" | "b">("all");
  const [usernameFilter, setUsernameFilter] = useState<string>("all");
  const [openingSortKey, setOpeningSortKey] = useState<OpeningSortKey>("games");
  const [openingSortAsc, setOpeningSortAsc] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Distinct usernames for optional dropdown
  const distinctUsernames = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of insights) {
      const lower = g.userUsername.trim().toLowerCase();
      if (lower && !map.has(lower)) {
        map.set(lower, g.userUsername.trim());
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [insights]);

  const effectiveUsernameFilter = useMemo(() => {
    if (usernameFilter === "all") return "all";
    const exists = distinctUsernames.some(
      (u) => u.toLowerCase() === usernameFilter.toLowerCase()
    );
    return exists ? usernameFilter : "all";
  }, [usernameFilter, distinctUsernames]);

  const filteredGames = useMemo(
    () =>
      filterInsights(insights, {
        color: colorFilter,
        username: effectiveUsernameFilter,
      }),
    [insights, colorFilter, effectiveUsernameFilter]
  );

  const overview = useMemo(
    () => computeOverviewStats(filteredGames),
    [filteredGames]
  );
  const phaseStats = useMemo(
    () => computePhaseStats(filteredGames),
    [filteredGames]
  );
  const openingRows = useMemo(
    () => computeOpeningStats(filteredGames),
    [filteredGames]
  );
  const mistakeStats = useMemo(
    () => computeMistakeStats(filteredGames),
    [filteredGames]
  );
  const studyPlan = useMemo(
    () => generateStudyPlan(filteredGames),
    [filteredGames]
  );
  const gameById = useMemo(
    () => new Map(filteredGames.map((g) => [g.id, g])),
    [filteredGames]
  );

  const sortedOpenings = useMemo(() => {
    const copy = [...openingRows];
    copy.sort((a, b) => {
      const diff = a[openingSortKey] - b[openingSortKey];
      if (diff !== 0) return openingSortAsc ? diff : -diff;
      return b.games - a.games;
    });
    return copy;
  }, [openingRows, openingSortKey, openingSortAsc]);

  const handleToggleOpeningSort = (key: OpeningSortKey) => {
    if (openingSortKey === key) {
      setOpeningSortAsc((prev) => !prev);
    } else {
      setOpeningSortKey(key);
      setOpeningSortAsc(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#302e2b] text-white">
      <div className="max-w-5xl mx-auto px-4 py-5 space-y-4">
        {/* ── Top Toolbar ────────────────────────────────────────── */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-[#262421] border border-[#3c3a37] rounded-lg px-3 sm:px-4 py-3">
          <div className="flex items-center gap-2.5">
            <BarChart3 size={20} className="text-[#81b64c]" />
            <h1 className="text-base font-bold tracking-wide text-white">
              Chess Insights
            </h1>
            <span className="px-2 py-0.5 rounded bg-[#302e2b] border border-[#3c3a37] text-xs font-mono font-semibold text-neutral-300">
              {filteredGames.length}{" "}
              {filteredGames.length === 1 ? "game" : "games"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Color Filter Pills */}
            <div className="flex items-center rounded-md bg-[#1e1c18] border border-[#3c3a37] p-0.5">
              {(
                [
                  { value: "all", label: "All" },
                  { value: "w", label: "White" },
                  { value: "b", label: "Black" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setColorFilter(opt.value)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    colorFilter === opt.value
                      ? "bg-[#3c3a37] text-white border border-[#81b64c]/60"
                      : "text-neutral-400 hover:text-neutral-200 border border-transparent"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Optional Username Dropdown */}
            {distinctUsernames.length > 1 && (
              <select
                value={effectiveUsernameFilter}
                onChange={(e) => setUsernameFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-md bg-[#1e1c18] border border-[#3c3a37] text-xs text-neutral-200 focus:outline-none focus:border-[#81b64c] cursor-pointer"
                aria-label="Filter by username"
              >
                <option value="all">All Players</option>
                {distinctUsernames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={onBackToReview}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-[#3c3a37] hover:bg-[#4a4743] border border-[#524f4b] transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to Review</span>
            </button>
          </div>
        </div>

        {/* ── Empty State ────────────────────────────────────────── */}
        {filteredGames.length === 0 ? (
          <div className="bg-[#262421] border border-[#3c3a37] rounded-lg p-12 text-center space-y-3">
            <BarChart3 size={36} className="mx-auto text-[#81b64c] opacity-80" />
            <h2 className="text-base font-bold text-white">
              No Games Match Your Insights Filter
            </h2>
            <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
              Analyze games individually or click{" "}
              <strong className="text-neutral-200">
                Load Game → Batch Analyze
              </strong>{" "}
              on Chess.com to populate your personal performance analytics.
            </p>
            <div className="pt-2 flex items-center justify-center gap-2">
              {insights.length > 0 && colorFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => {
                    setColorFilter("all");
                    setUsernameFilter("all");
                  }}
                  className="px-3.5 py-2 rounded text-xs font-semibold text-neutral-200 bg-[#302e2b] hover:bg-[#3c3a37] border border-[#484541] transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={onOpenImporter}
                className="flex items-center gap-1.5 px-4 py-2 rounded text-xs font-bold text-white bg-[#81b64c] hover:bg-[#95cc5c] transition-colors cursor-pointer"
              >
                <FolderOpen size={14} />
                <span>Load Game</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* ── 5 Sub-Tabs ─────────────────────────────────────── */}
            <div className="flex flex-nowrap overflow-x-auto bg-[#262421] border border-[#3c3a37] rounded-lg p-1 gap-1">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 whitespace-nowrap flex-1 min-w-[96px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#302e2b] text-white border border-[#81b64c]/60 shadow-xs"
                        : "text-neutral-400 hover:text-neutral-200 hover:bg-[#2c2a26] border border-transparent"
                    }`}
                  >
                    <Icon
                      size={14}
                      className={isActive ? "text-[#81b64c]" : "text-neutral-500"}
                    />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* ── TAB 1: OVERVIEW ────────────────────────────────── */}
            {activeTab === "overview" && (
              <div key="overview" className="space-y-4 animate-coach-fade-in">
                {/* 4 KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-[#262421] border border-white/[0.08] rounded-lg p-4 hover:-translate-y-0.5 hover:border-white/20 transition-all duration-200">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                      Games Analyzed
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold font-mono text-white tabular-nums">
                      {overview.totalGames}
                    </div>
                    <div className="mt-1 text-[11px] text-neutral-400 tabular-nums">
                      {overview.wins}W · {overview.draws}D · {overview.losses}L
                    </div>
                  </div>

                  <div className="bg-[#262421] border border-white/[0.08] rounded-lg p-4 hover:-translate-y-0.5 hover:border-white/20 transition-all duration-200">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                      Win Rate
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold font-mono text-[#81b64c] tabular-nums">
                      {overview.winRate.toFixed(1)}%
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full overflow-hidden flex bg-[#3c3a37]">
                      <div
                        className="transition-all duration-500 ease-out"
                        style={{
                          width: `${overview.winRate}%`,
                          backgroundColor: "#81b64c",
                        }}
                        title={`Wins: ${overview.winRate}%`}
                      />
                      <div
                        className="transition-all duration-500 ease-out"
                        style={{
                          width: `${overview.drawRate}%`,
                          backgroundColor: "#9e9b95",
                        }}
                        title={`Draws: ${overview.drawRate}%`}
                      />
                      <div
                        className="transition-all duration-500 ease-out"
                        style={{
                          width: `${overview.lossRate}%`,
                          backgroundColor: "#ca3431",
                        }}
                        title={`Losses: ${overview.lossRate}%`}
                      />
                    </div>
                  </div>

                  <div className="bg-[#262421] border border-white/[0.08] rounded-lg p-4 hover:-translate-y-0.5 hover:border-white/20 transition-all duration-200">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                      Avg Accuracy
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold font-mono text-white tabular-nums">
                      {overview.avgAccuracy.toFixed(1)}%
                    </div>
                    <div className="mt-1 text-[11px] text-neutral-400">
                      Across all moves
                    </div>
                  </div>

                  <div className="bg-[#262421] border border-white/[0.08] rounded-lg p-4 hover:-translate-y-0.5 hover:border-white/20 transition-all duration-200">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                      Avg Game Rating
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold font-mono text-white tabular-nums">
                      {overview.avgGameRating}
                    </div>
                    <div className="mt-1 text-[11px] text-neutral-400">
                      Estimated performance
                    </div>
                  </div>
                </div>

                {/* Focus Next · Personal Study Plan (Task I-4) */}
                {studyPlan.length > 0 && (
                  <div className="bg-[#262421] border border-[#3c3a37] rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Target size={15} className="text-[#81b64c]" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                          Focus Next · Personal Study Plan
                        </h3>
                      </div>
                      <span className="text-[10px] font-mono text-neutral-500">
                        Top {studyPlan.length}{" "}
                        {studyPlan.length === 1 ? "priority" : "priorities"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {studyPlan.map((rec) => {
                        const borderColor =
                          rec.priority === "high"
                            ? "#ca3431"
                            : rec.priority === "medium"
                            ? "#5c8bb0"
                            : "#81b64c";

                        const priorityLabel =
                          rec.priority === "high"
                            ? "High Priority"
                            : rec.priority === "medium"
                            ? "Focus"
                            : "Strength";

                        const priorityClasses =
                          rec.priority === "high"
                            ? "bg-[#ca3431]/20 text-[#ee6b5b] border-[#ca3431]/40"
                            : rec.priority === "medium"
                            ? "bg-[#5c8bb0]/20 text-[#7ab0db] border-[#5c8bb0]/40"
                            : "bg-[#81b64c]/20 text-[#81b64c] border-[#81b64c]/40";

                        return (
                          <div
                            key={rec.id}
                            className="bg-[#302e2b] border border-white/[0.08] rounded-md p-3.5 flex flex-col justify-between gap-2.5 hover:-translate-y-0.5 hover:border-white/20 transition-all duration-200"
                            style={{ borderLeft: `4px solid ${borderColor}` }}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {rec.priority === "strength" && (
                                    <Sparkles
                                      size={13}
                                      className="text-[#81b64c] shrink-0"
                                    />
                                  )}
                                  <h4 className="text-xs font-bold text-white truncate">
                                    {rec.title}
                                  </h4>
                                </div>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 font-mono ${priorityClasses}`}
                                >
                                  {rec.metricBadge}
                                </span>
                              </div>

                              <p className="text-[11px] text-neutral-300 leading-relaxed">
                                {rec.summary}
                              </p>

                              <div className="text-[11px] text-neutral-400 bg-[#262421] border border-[#3c3a37] rounded px-2.5 py-1.5 leading-snug">
                                <span className="font-semibold text-[#81b64c] mr-1">
                                  {priorityLabel} Tip:
                                </span>
                                {rec.actionTip}
                              </div>
                            </div>

                            {rec.relatedGameIds.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {rec.relatedGameIds.map((gid) => {
                                  const g = gameById.get(gid);
                                  if (!g) return null;
                                  const opp =
                                    g.userColor === "w"
                                      ? g.headers.black
                                      : g.headers.white;

                                  return (
                                    <button
                                      key={gid}
                                      type="button"
                                      onClick={() => onPracticeGame(g)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold bg-[#262421] hover:bg-[#3c3a37] text-neutral-200 hover:text-white border border-[#3c3a37] hover:border-[#81b64c]/60 transition-colors cursor-pointer"
                                      title={`Jump straight to your mistakes vs. ${opp}`}
                                    >
                                      <span className="truncate max-w-[110px]">
                                        vs. {opp}
                                      </span>
                                      <span className="text-neutral-400 font-mono">
                                        · {g.accuracy.toFixed(1)}%
                                      </span>
                                      <ArrowRight
                                        size={10}
                                        className="text-[#81b64c] shrink-0"
                                      />
                                      <span className="text-[#81b64c]">Practice</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Accuracy Trend SVG Chart */}
                <AccuracyTrendChart
                  points={overview.accuracyTrend}
                  avgAccuracy={overview.avgAccuracy}
                />

                {/* White vs Black Split Card */}
                <div className="bg-[#262421] border border-[#3c3a37] rounded-lg p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-3">
                    White vs. Black Performance
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-[#302e2b] border border-[#3c3a37] rounded-md p-3.5 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-5 h-5 rounded-xs bg-[#eeeed2] border border-[#d6d6ba] shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-white">
                            Playing White
                          </div>
                          <div className="text-[11px] text-neutral-400">
                            {overview.whiteStats.games} games
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-sm font-extrabold text-white">
                          {overview.whiteStats.games > 0 ? (
                            <>
                              {overview.whiteStats.avgAccuracy.toFixed(1)}%{" "}
                              <span className="text-[10px] font-normal text-neutral-400">
                                acc
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </div>
                        <div className="text-[11px] text-[#81b64c] font-semibold">
                          {overview.whiteStats.games > 0
                            ? `${overview.whiteStats.winRate.toFixed(1)}% win`
                            : "—"}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#302e2b] border border-[#3c3a37] rounded-md p-3.5 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-5 h-5 rounded-xs bg-[#769656] border border-[#5b7543] shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-white">
                            Playing Black
                          </div>
                          <div className="text-[11px] text-neutral-400">
                            {overview.blackStats.games} games
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-sm font-extrabold text-white">
                          {overview.blackStats.games > 0 ? (
                            <>
                              {overview.blackStats.avgAccuracy.toFixed(1)}%{" "}
                              <span className="text-[10px] font-normal text-neutral-400">
                                acc
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </div>
                        <div className="text-[11px] text-[#81b64c] font-semibold">
                          {overview.blackStats.games > 0
                            ? `${overview.blackStats.winRate.toFixed(1)}% win`
                            : "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 2: PHASES ──────────────────────────────────── */}
            {activeTab === "phases" && (
              <div key="phases" className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-coach-fade-in">
                {phaseStats.phases.map((p) => {
                  const meta = p.grade ? CLASSIFICATION_META[p.grade] : null;
                  const isStrongest = phaseStats.strongestPhase === p.phase;
                  const isWeakest = phaseStats.weakestPhase === p.phase;

                  return (
                    <div
                      key={p.phase}
                      className="bg-[#262421] border border-white/[0.08] rounded-lg p-4 flex flex-col justify-between gap-3 hover:-translate-y-0.5 hover:border-white/20 transition-all duration-200"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-white">
                            {p.label}
                          </h3>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            Based on {p.gamesReached}{" "}
                            {p.gamesReached === 1 ? "game" : "games"}
                          </p>
                        </div>

                        {isStrongest && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#81b64c]/20 text-[#81b64c] border border-[#81b64c]/40">
                            Strongest
                          </span>
                        )}
                        {isWeakest && !isStrongest && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#e68a2e]/20 text-[#f7c631] border border-[#e68a2e]/40">
                            Biggest Opportunity
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-2xl font-extrabold font-mono text-white">
                          {p.avgAccuracy !== null ? `${p.avgAccuracy.toFixed(1)}%` : "—"}
                        </span>

                        {meta && (
                          <span
                            className="px-2.5 py-1 rounded text-xs font-bold font-mono flex items-center gap-1.5"
                            style={{
                              color: meta.color,
                              backgroundColor: meta.bgColor,
                              border: `1px solid ${meta.color}45`,
                            }}
                          >
                            <span>{meta.symbol}</span>
                            <span>{meta.label}</span>
                          </span>
                        )}
                      </div>

                      <div className="h-2 w-full rounded-full bg-[#302e2b] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500 ease-out"
                          style={{
                            width: `${p.avgAccuracy ?? 0}%`,
                            backgroundColor: meta?.color ?? "#5c5852",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── TAB 3: OPENINGS ────────────────────────────────── */}
            {activeTab === "openings" && (
              <div className="bg-[#262421] border border-[#3c3a37] rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#211f1c] border-b border-[#3c3a37] text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                        <th className="py-2.5 px-3 w-16">ECO</th>
                        <th className="py-2.5 px-3">Opening</th>
                        <th className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleOpeningSort("games")}
                            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                          >
                            <span>Games</span>
                            <ArrowUpDown size={11} />
                          </button>
                        </th>
                        <th className="py-2.5 px-3 min-w-[150px]">
                          <button
                            type="button"
                            onClick={() => handleToggleOpeningSort("winRate")}
                            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                          >
                            <span>Score (W / D / L)</span>
                            <ArrowUpDown size={11} />
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleOpeningSort("avgAccuracy")}
                            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                          >
                            <span>Avg Accuracy</span>
                            <ArrowUpDown size={11} />
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-right">Avg Book</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#33312d]">
                      {sortedOpenings.map((row) => {
                        const wPct = (row.wins / row.games) * 100;
                        const dPct = (row.draws / row.games) * 100;
                        const lPct = (row.losses / row.games) * 100;

                        return (
                          <tr
                            key={row.key}
                            className="hover:bg-[#2c2a26] transition-colors"
                          >
                            <td className="py-2.5 px-3 font-mono font-bold text-[#81b64c]">
                              {row.eco || "—"}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-white max-w-[240px] truncate">
                              {row.name}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold text-neutral-200">
                              {row.games}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-col gap-1">
                                <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#3c3a37]">
                                  <div
                                    style={{
                                      width: `${wPct}%`,
                                      backgroundColor: "#81b64c",
                                    }}
                                  />
                                  <div
                                    style={{
                                      width: `${dPct}%`,
                                      backgroundColor: "#9e9b95",
                                    }}
                                  />
                                  <div
                                    style={{
                                      width: `${lPct}%`,
                                      backgroundColor: "#ca3431",
                                    }}
                                  />
                                </div>
                                <div className="text-[10px] font-mono text-neutral-400">
                                  {Math.round(wPct)}% / {Math.round(dPct)}% /{" "}
                                  {Math.round(lPct)}%
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-white">
                              {row.avgAccuracy.toFixed(1)}%
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-neutral-300">
                              {row.avgBookMoves.toFixed(1)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── TAB 4: MISTAKES ────────────────────────────────── */}
            {activeTab === "mistakes" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Move Quality Breakdown */}
                <div className="bg-[#262421] border border-[#3c3a37] rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      Move Quality Breakdown
                    </h3>
                    <span className="text-[11px] font-mono text-neutral-400">
                      {mistakeStats.totalMoves} total moves
                    </span>
                  </div>

                  <div className="space-y-2">
                    {mistakeStats.classificationRows.map((row) => {
                      const meta = CLASSIFICATION_META[row.classification];
                      const pct =
                        mistakeStats.totalMoves > 0
                          ? (row.totalCount / mistakeStats.totalMoves) * 100
                          : 0;

                      return (
                        <div key={row.classification} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold font-mono"
                                style={{
                                  color: meta.color,
                                  backgroundColor: meta.bgColor,
                                  border: `1px solid ${meta.color}40`,
                                }}
                              >
                                {meta.symbol}
                              </span>
                              <span className="font-medium text-neutral-200">
                                {meta.label}
                              </span>
                            </div>
                            <div className="font-mono text-[11px] flex items-center gap-2">
                              <span className="text-neutral-400">
                                {row.perGame.toFixed(1)} / game
                              </span>
                              <span className="font-bold text-white w-8 text-right">
                                {row.totalCount}
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#302e2b] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500 ease-out"
                              style={{
                                width: `${Math.min(100, pct)}%`,
                                backgroundColor: meta.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Errors by Piece */}
                <div className="bg-[#262421] border border-[#3c3a37] rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      Errors by Piece (Mistakes, Misses & Blunders)
                    </h3>
                    <span className="text-[11px] font-mono text-neutral-400">
                      {mistakeStats.totalErrors} errors
                    </span>
                  </div>

                  <div className="space-y-3 pt-1">
                    {mistakeStats.pieceRows.map((row) => (
                      <div key={row.piece} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-neutral-200">
                            {row.label}
                          </span>
                          <div className="font-mono text-[11px] flex items-center gap-2">
                            <span className="text-neutral-400">
                              {row.percentage.toFixed(1)}%
                            </span>
                            <span className="font-bold text-white w-8 text-right">
                              {row.count}
                            </span>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#302e2b] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500 ease-out"
                            style={{
                              width: `${row.percentage}%`,
                              backgroundColor: "#e68a2e",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 5: GAMES (SAVED HISTORY) ───────────────────── */}
            {activeTab === "games" && (
              <div className="bg-[#262421] border border-[#3c3a37] rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-[#211f1c] border-b border-[#3c3a37] flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-300">
                    Saved Game History ({filteredGames.length})
                  </span>
                  {insights.length > 0 && (
                    <div className="flex items-center gap-2">
                      {confirmClearAll ? (
                        <>
                          <span className="text-[11px] text-red-300">
                            Delete all {insights.length} games?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onClearAll();
                              setConfirmClearAll(false);
                            }}
                            className="px-2.5 py-1 rounded text-[11px] font-bold text-white bg-[#ca3431] hover:bg-[#e03e3b] transition-colors cursor-pointer"
                          >
                            Confirm Clear
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearAll(false)}
                            className="px-2 py-1 rounded text-[11px] text-neutral-400 hover:text-white transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(true)}
                          className="px-2.5 py-1 rounded text-[11px] font-semibold text-red-300 hover:text-white bg-red-950/40 hover:bg-red-900/60 border border-red-800/60 transition-colors cursor-pointer"
                        >
                          Clear All
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="divide-y divide-[#33312d]">
                  {filteredGames.map((item) => {
                    const pillLetter =
                      item.resultForUser === "win"
                        ? "W"
                        : item.resultForUser === "loss"
                        ? "L"
                        : "D";
                    const pillClasses =
                      item.resultForUser === "win"
                        ? "bg-[#81b64c]/20 text-[#81b64c] border-[#81b64c]/40"
                        : item.resultForUser === "loss"
                        ? "bg-[#ca3431]/20 text-[#ee6b5b] border-[#ca3431]/40"
                        : "bg-[#3c3a37] text-neutral-300 border-[#524f4b]";

                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#2c2a26] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span
                            className={`w-6 h-6 rounded flex items-center justify-center text-[11px] font-extrabold border shrink-0 ${pillClasses}`}
                          >
                            {pillLetter}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {item.headers.white} vs {item.headers.black}
                            </div>
                            <div className="text-[11px] text-neutral-400 truncate flex items-center gap-1.5 mt-0.5">
                              {item.openingEco && (
                                <span className="font-mono text-[10px] font-bold text-[#81b64c]">
                                  {item.openingEco}
                                </span>
                              )}
                              <span className="truncate">{item.openingName}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-[#302e2b] border border-[#3c3a37] text-white font-mono font-bold">
                            {item.accuracy}%
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#302e2b] border border-[#3c3a37] text-neutral-300 font-mono">
                            ~{item.gameRating}
                          </span>
                          <span className="text-neutral-500 font-mono text-[10px] flex items-center gap-0.5 w-9">
                            <Clock size={10} />D{item.analyzedDepth}
                          </span>
                          <button
                            type="button"
                            onClick={() => onReviewGame(item)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold text-white bg-[#81b64c] hover:bg-[#95cc5c] transition-colors cursor-pointer"
                          >
                            <Play size={11} className="fill-current" />
                            <span>Review</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteInsight(item.id)}
                            title="Delete saved game"
                            aria-label="Delete saved game"
                            className="p-1.5 rounded text-neutral-500 hover:text-red-400 hover:bg-[#383633] transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ── Accuracy Trend SVG Chart ────────────────────────────────────── */
function AccuracyTrendChart({
  points,
  avgAccuracy,
}: {
  points: ReturnType<typeof computeOverviewStats>["accuracyTrend"];
  avgAccuracy: number;
}) {
  const width = 800;
  const height = 180;
  const padX = 28;
  const padY = 18;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const coords = useMemo(() => {
    if (points.length === 0) return [];
    return points.map((p, idx) => {
      const x =
        points.length === 1
          ? padX + usableW / 2
          : padX + (idx / (points.length - 1)) * usableW;
      const clamped = Math.max(0, Math.min(100, p.accuracy));
      const y = padY + ((100 - clamped) / 100) * usableH;
      return { ...p, x, y };
    });
  }, [points, usableW, usableH]);

  if (coords.length === 0) return null;

  const linePath =
    "M " + coords.map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" L ");
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(
    1
  )} ${height - padY} L ${coords[0].x.toFixed(1)} ${height - padY} Z`;

  const avgY = padY + ((100 - Math.max(0, Math.min(100, avgAccuracy))) / 100) * usableH;

  return (
    <div className="bg-[#262421] border border-[#3c3a37] rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
          Accuracy Trend (Oldest → Newest)
        </h3>
        <div className="flex items-center gap-3 text-[10px] text-neutral-400">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#81b64c]" /> Win
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#9e9b95]" /> Draw
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#ca3431]" /> Loss
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
      >
        <defs>
          <linearGradient id="accuracyAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#81b64c" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#81b64c" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines (0%, 50%, 100%) */}
        {[0, 50, 100].map((pct) => {
          const y = padY + ((100 - pct) / 100) * usableH;
          return (
            <g key={pct}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#3c3a37"
                strokeWidth={1}
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                fill="#7a7a7a"
                fontSize={10}
                fontFamily="monospace"
              >
                {pct}%
              </text>
            </g>
          );
        })}

        {/* Average dashed line */}
        <line
          x1={padX}
          y1={avgY}
          x2={width - padX}
          y2={avgY}
          stroke="#81b64c"
          strokeOpacity={0.5}
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />

        {/* Area fill */}
        {coords.length > 1 && (
          <path d={areaPath} fill="url(#accuracyAreaGrad)" />
        )}

        {/* Trend line */}
        {coords.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="#dcdad7"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Colored result dots */}
        {coords.map((c) => {
          const fill =
            c.resultForUser === "win"
              ? "#81b64c"
              : c.resultForUser === "loss"
              ? "#ca3431"
              : "#9e9b95";
          return (
            <circle
              key={c.id}
              cx={c.x}
              cy={c.y}
              r={4.5}
              fill={fill}
              stroke="#262421"
              strokeWidth={1.5}
              className="cursor-pointer transition-all duration-150 hover:r-[7]"
            >
              <title>
                {`Game #${c.index}${c.dateLabel ? ` (${c.dateLabel})` : ""}: vs ${
                  c.opponent
                } · ${c.openingName} — ${c.accuracy.toFixed(1)}% (${
                  c.resultForUser.toUpperCase()
                })`}
              </title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}
