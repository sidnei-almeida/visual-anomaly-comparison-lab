"use client";

import { useEffect } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { X } from "lucide-react";
import type { InspectionResult } from "@/types/inspection";
import type { SessionMetrics } from "@/types/inference";
import { cn } from "@/lib/utils";

interface InspectionChartsProps {
  open: boolean;
  onClose: () => void;
  results: InspectionResult[];
  metrics: SessionMetrics;
  timelineLength: number;
}

interface RunPoint {
  run: number;
  name: string;
  score: number | null;
  latency: number;
  isAnomaly: boolean;
}

const TOP_COUNT = 5;

const AXIS_TICK = { fill: "#777777", fontSize: 9, fontFamily: "var(--font-mono), monospace" };
const AXIS_LINE = { stroke: "#2a2a2a" };
const GRID_STROKE = "#1c1c1c";
const HOVER_FILL = { fill: "rgba(240, 240, 240, 0.05)" };

const formatRun = (run: number) => `#${String(run).padStart(3, "0")}`;
const shortName = (name: string) => name.replace(/^Bottle - /, "");

function formatScore(value: number): string {
  return value >= 1000
    ? value.toLocaleString("en-US", { maximumFractionDigits: 0 })
    : value.toFixed(2);
}

function formatPower(value: number): string {
  return value >= 1000 ? `${value / 1000}k` : String(value);
}

/** Powers of ten around the values: scores run from about 2 to tens of thousands. */
function powerTicks(values: number[]): number[] {
  const low = Math.floor(Math.log10(Math.min(...values)));
  const high = Math.max(low + 1, Math.ceil(Math.log10(Math.max(...values))));
  return Array.from({ length: high - low + 1 }, (_, i) => 10 ** (low + i));
}

function RunTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: RunPoint }>;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="session-tooltip">
      <p className="session-tooltip__title">
        {formatRun(point.run)} · {shortName(point.name)}
      </p>
      <p>
        <span className={cn("session-key", point.isAnomaly && "session-key--anomaly")} />
        {point.isAnomaly ? "Anomaly" : "OK"}
        {point.score != null && ` · score ${formatScore(point.score)}`}
      </p>
      <p>{point.latency.toFixed(0)} ms</p>
    </div>
  );
}

function ChartCard({
  title,
  note,
  className,
  children,
}: {
  title: string;
  note?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("session-card", className)}>
      <header className="session-card__header">
        <h3 className="session-card__title">{title}</h3>
        {note && <p className="session-card__note">{note}</p>}
      </header>
      {children}
    </section>
  );
}

function SplitRow({ label, count, share, anomaly }: { label: string; count: number; share: number; anomaly?: boolean }) {
  return (
    <div className="session-split__item">
      <p className="session-split__label">
        <span className={cn("session-key", anomaly && "session-key--anomaly")} />
        {label}
      </p>
      <p className="session-split__count">{count}</p>
      <p className="session-split__share">{(share * 100).toFixed(1)}%</p>
    </div>
  );
}

export function InspectionCharts({
  open,
  onClose,
  results,
  metrics,
  timelineLength,
}: InspectionChartsProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const runs: RunPoint[] = results
    .filter((r) => !r.isDemoFallback && !r.isUnsupported)
    .map((result, index) => ({
      run: index + 1,
      name: result.sampleName,
      // A log scale has no place for zero or missing scores.
      score: result.anomalyScore != null && result.anomalyScore > 0 ? result.anomalyScore : null,
      latency: result.latencyMs ?? 0,
      isAnomaly: result.isAnomaly,
    }));

  const scored = runs.filter((r): r is RunPoint & { score: number } => r.score != null);
  const threshold = metrics.scoreThreshold;
  const ticks = scored.length
    ? powerTicks([...scored.map((r) => r.score), ...(threshold ? [threshold] : [])])
    : [1, 10];
  const domain: [number, number] = [ticks[0], ticks[ticks.length - 1]];
  const position = (score: number) =>
    (100 * Math.log10(score / domain[0])) / Math.log10(domain[1] / domain[0]);

  const topAnomalies = scored
    .filter((r) => r.isAnomaly)
    .sort((a, b) => b.score - a.score)
    .slice(0, TOP_COUNT);

  const judged = metrics.normalCount + metrics.anomalyCount;
  const summary: Array<[string, string]> = [
    ["Processed", String(metrics.totalProcessed)],
    ["Anomaly rate", `${(metrics.anomalyRate * 100).toFixed(1)}%`],
    ["Avg score", metrics.avgAnomalyScore != null ? formatScore(metrics.avgAnomalyScore) : "—"],
    ["Threshold", threshold != null ? formatScore(threshold) : "—"],
    ["Avg latency", metrics.avgLatencyMs != null ? `${metrics.avgLatencyMs.toFixed(0)} ms` : "—"],
    ["Avg error mean", metrics.avgErrorMean != null ? metrics.avgErrorMean.toFixed(5) : "—"],
    ["Timeline entries", String(timelineLength)],
  ];

  const runAxis = {
    dataKey: "run",
    tickFormatter: formatRun,
    tick: AXIS_TICK,
    axisLine: AXIS_LINE,
    tickLine: false,
    tickMargin: 6,
    minTickGap: 16,
  };

  return (
    <div className="full-timeline-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="full-timeline-modal session-metrics"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-metrics-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="full-timeline-modal__header">
          <div>
            <p id="session-metrics-title" className="full-timeline-modal__title">
              Session metrics
            </p>
            <p className="full-timeline-modal__subtitle">
              {metrics.totalProcessed} real prediction{metrics.totalProcessed === 1 ? "" : "s"}
              {metrics.failedCount > 0 ? ` · ${metrics.failedCount} failed` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="full-timeline-modal__close"
            aria-label="Close session metrics"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {runs.length === 0 ? (
          <p className="session-empty">No prediction results yet. Run inspections to populate charts.</p>
        ) : (
          <div className="session-metrics__body">
            <ChartCard title="Score per run" note={`${threshold != null ? `- - threshold ${formatScore(threshold)} · ` : ""}Log scale`}>
              <div className="session-plot">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                    <XAxis
                      {...runAxis}
                      type="number"
                      domain={[0.5, runs.length + 0.5]}
                      ticks={runs.map((r) => r.run)}
                      allowDecimals={false}
                    />
                    <YAxis
                      dataKey="score"
                      type="number"
                      scale="log"
                      domain={domain}
                      ticks={ticks}
                      tickFormatter={formatPower}
                      tick={AXIS_TICK}
                      axisLine={false}
                      tickLine={false}
                      width={38}
                    />
                    <Tooltip content={<RunTooltip />} cursor={{ stroke: "#333333" }} isAnimationActive={false} />
                    {threshold != null && (
                      <ReferenceLine
                        y={threshold}
                        stroke="#f0f0f0"
                        strokeOpacity={0.6}
                        strokeDasharray="4 4"
                      />
                    )}
                    <Scatter data={scored} isAnimationActive={false}>
                      {scored.map((r) => (
                        <Cell
                          key={r.run}
                          fill={r.isAnomaly ? "var(--anomaly)" : "var(--success)"}
                          stroke="var(--bg-2)"
                          strokeWidth={1.5}
                        />
                      ))}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="OK vs anomaly">
              <div className="session-split">
                <SplitRow label="OK" count={metrics.normalCount} share={judged ? metrics.normalCount / judged : 0} />
                <SplitRow
                  label="Anomaly"
                  count={metrics.anomalyCount}
                  share={judged ? metrics.anomalyCount / judged : 0}
                  anomaly
                />
              </div>
              <div className="session-split__bar" aria-hidden>
                {metrics.normalCount > 0 && <span style={{ flexGrow: metrics.normalCount }} />}
                {metrics.anomalyCount > 0 && (
                  <span className="session-split__bar--anomaly" style={{ flexGrow: metrics.anomalyCount }} />
                )}
              </div>
            </ChartCard>

            <ChartCard title="Latency per run" note="ms">
              <div className="session-plot session-plot--short">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={runs} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap={2}>
                    <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                    <XAxis {...runAxis} />
                    <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={38} tickCount={4} />
                    <Tooltip content={<RunTooltip />} cursor={HOVER_FILL} isAnimationActive={false} />
                    <Bar
                      dataKey="latency"
                      fill="#8a8a8a"
                      radius={[2, 2, 0, 0]}
                      maxBarSize={24}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Top anomalies" note="Score, log scale">
              {topAnomalies.length === 0 ? (
                <p className="session-empty">No anomalies detected yet.</p>
              ) : (
                <ol className="session-top">
                  {topAnomalies.map((r) => (
                    <li key={r.run}>
                      <span className="session-top__name" title={r.name}>
                        {shortName(r.name)}
                      </span>
                      <span className="session-top__score">{formatScore(r.score)}</span>
                      <span className="session-top__track" aria-hidden>
                        <span style={{ left: `${position(r.score)}%` }} />
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </ChartCard>

            <dl className="session-summary">
              {summary.map(([label, value]) => (
                <div key={label} className="summary-metric">
                  <dt className="metric-label">{label}</dt>
                  <dd className="metric-value">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
