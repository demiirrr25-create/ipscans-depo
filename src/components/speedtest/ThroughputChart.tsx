"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Trace } from "@/lib/speed-engine";

const DEFAULT_WIDTH = 560;
const DEFAULT_HEIGHT = 148;
const PAD_LEFT = 44;
const PAD_RIGHT = 12;
const PAD_TOP = 14;
const PAD_BOTTOM = 24;

type PlotPoint = {
  x: number;
  y: number;
  relSec: number;
  mbps: number;
};

function buildSmoothCurve(
  pts: PlotPoint[],
  baseY: number
): {
  line: string;
  area: string;
  last: PlotPoint | null;
} {
  if (pts.length === 0) return { line: "", area: "", last: null };
  if (pts.length === 1) {
    const p = pts[0];
    return {
      line: `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 2).toFixed(1)} ${p.y.toFixed(1)}`,
      area: `M ${p.x.toFixed(1)} ${baseY.toFixed(1)} L ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 2).toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 2).toFixed(1)} ${baseY.toFixed(1)} Z`,
      last: p,
    };
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  const first = pts[0];
  const last = pts[pts.length - 1];
  const area = `${d} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${first.x.toFixed(1)} ${baseY.toFixed(1)} Z`;

  return { line: d, area, last };
}

function niceCeiling(maxMbps: number): number {
  const target = Math.max(20, maxMbps * 1.15);
  const steps = [25, 50, 100, 150, 200, 300, 500, 750, 1000, 1500, 2500, 5000, 10000];
  for (const s of steps) {
    if (s >= target) return s;
  }
  return Math.ceil(target / 1000) * 1000;
}

function formatAxisMbps(v: number): string {
  if (v >= 1000) {
    const g = v / 1000;
    return Number.isInteger(g) ? `${g}G` : `${g.toFixed(1)}G`;
  }
  return `${Math.round(v)}`;
}

function findNearestPoint(pts: PlotPoint[], targetSec: number): PlotPoint | null {
  if (pts.length === 0) return null;
  let best = pts[0];
  let bestDist = Math.abs(pts[0].relSec - targetSec);
  for (let i = 1; i < pts.length; i++) {
    const dist = Math.abs(pts[i].relSec - targetSec);
    if (dist < bestDist) {
      bestDist = dist;
      best = pts[i];
    }
  }
  return best;
}

export function ThroughputChart({
  trace,
  running,
  activePhase,
  title,
  downloadLabel,
  uploadLabel,
  waitingLabel,
}: {
  trace: Trace[];
  running: boolean;
  activePhase?: string;
  title: string;
  downloadLabel: string;
  uploadLabel: string;
  waitingLabel: string;
}) {
  const uid = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT });
  const [hoverX, setHoverX] = useState<number | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;

    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  const downTrace = useMemo(
    () => trace.filter((t) => t.direction === "download"),
    [trace]
  );
  const upTrace = useMemo(
    () => trace.filter((t) => t.direction === "upload"),
    [trace]
  );

  const hasData = downTrace.length > 0 || upTrace.length > 0;

  // Normalize each phase to its own elapsed time (0s .. phaseDuration) so DL and UL
  // curves overlay cleanly with real elapsed seconds on the X-axis.
  const { downRel, upRel, maxSec, ceiling } = useMemo(() => {
    const d0 = downTrace[0]?.seconds ?? 0;
    const u0 = upTrace[0]?.seconds ?? 0;

    const dRel = downTrace.map((t) => ({
      relSec: Math.max(0, t.seconds - d0),
      mbps: t.mbps,
    }));
    const uRel = upTrace.map((t) => ({
      relSec: Math.max(0, t.seconds - u0),
      mbps: t.mbps,
    }));

    const maxMeasuredSec = Math.max(
      dRel[dRel.length - 1]?.relSec ?? 0,
      uRel[uRel.length - 1]?.relSec ?? 0
    );
    const axisMaxSec = running ? Math.max(6, maxMeasuredSec) : Math.max(1, maxMeasuredSec);

    const maxVal = Math.max(
      20,
      ...dRel.map((p) => p.mbps),
      ...uRel.map((p) => p.mbps)
    );

    return {
      downRel: dRel,
      upRel: uRel,
      maxSec: axisMaxSec,
      ceiling: niceCeiling(maxVal),
    };
  }, [downTrace, upTrace, running]);

  const plotW = Math.max(60, size.width - PAD_LEFT - PAD_RIGHT);
  const plotH = Math.max(40, size.height - PAD_TOP - PAD_BOTTOM);
  const baseY = PAD_TOP + plotH;

  const downPoints: PlotPoint[] = useMemo(
    () =>
      downRel.map((item) => ({
        x: PAD_LEFT + (Math.min(item.relSec, maxSec) / maxSec) * plotW,
        y: PAD_TOP + plotH * (1 - Math.min(1, Math.max(0, item.mbps / ceiling))),
        relSec: item.relSec,
        mbps: item.mbps,
      })),
    [downRel, maxSec, plotW, plotH, ceiling]
  );

  const upPoints: PlotPoint[] = useMemo(
    () =>
      upRel.map((item) => ({
        x: PAD_LEFT + (Math.min(item.relSec, maxSec) / maxSec) * plotW,
        y: PAD_TOP + plotH * (1 - Math.min(1, Math.max(0, item.mbps / ceiling))),
        relSec: item.relSec,
        mbps: item.mbps,
      })),
    [upRel, maxSec, plotW, plotH, ceiling]
  );

  const downCurve = useMemo(() => buildSmoothCurve(downPoints, baseY), [downPoints, baseY]);
  const upCurve = useMemo(() => buildSmoothCurve(upPoints, baseY), [upPoints, baseY]);

  // Interactive hover crosshair state
  const hoverInfo = useMemo(() => {
    if (hoverX == null || !hasData) return null;
    const clampedX = Math.min(PAD_LEFT + plotW, Math.max(PAD_LEFT, hoverX));
    const ratio = (clampedX - PAD_LEFT) / plotW;
    const hoverSec = ratio * maxSec;
    const dl = findNearestPoint(downPoints, hoverSec);
    const ul = findNearestPoint(upPoints, hoverSec);
    return {
      x: clampedX,
      sec: hoverSec,
      dl,
      ul,
      alignRight: clampedX > PAD_LEFT + plotW * 0.62,
    };
  }, [hoverX, hasData, plotW, maxSec, downPoints, upPoints]);

  const yTicks = [0, 0.5, 1];
  const xTicks = [0, 0.5, 1];

  return (
    <div className="ds-stage-card p-4 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`size-2 rounded-full ${
              running ? "bg-signal-cyan animate-pulse" : "bg-on-stage-3/50"
            }`}
          />
          <span className="text-xs font-medium text-on-stage-2">{title}</span>
        </div>

        <div className="flex items-center gap-4 text-xs" dir="ltr">
          <span className="inline-flex items-center gap-1.5 text-on-stage-2">
            <span className="h-2 w-2 rounded-full bg-signal-cyan" />
            <span>{downloadLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-on-stage-2">
            <span className="h-2 w-2 rounded-full bg-signal-violet" />
            <span>{uploadLabel}</span>
          </span>
          {hasData && (
            <span className="ds-mono text-[0.7rem] text-on-stage-3">
              0–{formatAxisMbps(ceiling)} Mbps
            </span>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative mt-2.5 h-[148px] w-full overflow-hidden rounded-md border border-stage-line bg-stage/70"
        dir="ltr"
        onPointerMove={(e) => {
          if (!hasData) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setHoverX(e.clientX - rect.left);
        }}
        onPointerLeave={() => setHoverX(null)}
      >
        <svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          className="block h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`dlArea-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#00c2ff" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#2f6bff" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id={`ulArea-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#7a5cff" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#7a5cff" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Y-axis horizontal grid lines & labels */}
          {yTicks.map((ratio) => {
            const y = PAD_TOP + plotH * (1 - ratio);
            const labelVal = ceiling * ratio;
            return (
              <g key={ratio}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={size.width - PAD_RIGHT}
                  y2={y}
                  stroke={
                    ratio === 0
                      ? "rgba(255, 255, 255, 0.1)"
                      : "rgba(255, 255, 255, 0.06)"
                  }
                  strokeDasharray={ratio === 0 ? undefined : "3 4"}
                  strokeWidth="1"
                />
                <text
                  x={PAD_LEFT - 7}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="rgba(185, 190, 200, 0.48)"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                >
                  {formatAxisMbps(labelVal)}
                </text>
              </g>
            );
          })}

          {/* X-axis elapsed seconds ticks */}
          {xTicks.map((ratio) => {
            const x = PAD_LEFT + plotW * ratio;
            const secVal = maxSec * ratio;
            return (
              <text
                key={ratio}
                x={x}
                y={size.height - 6}
                textAnchor={ratio === 0 ? "start" : ratio === 1 ? "end" : "middle"}
                fill="rgba(185, 190, 200, 0.42)"
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                {secVal.toFixed(1)}s
              </text>
            );
          })}

          {/* Download trace */}
          {downCurve.area && (
            <path d={downCurve.area} fill={`url(#dlArea-${uid})`} />
          )}
          {downCurve.line && (
            <path
              d={downCurve.line}
              fill="none"
              stroke="#00c2ff"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {downCurve.last && activePhase === "download" && (
            <g>
              <circle
                cx={downCurve.last.x}
                cy={downCurve.last.y}
                r="8"
                fill="rgba(0, 194, 255, 0.22)"
              />
              <circle
                cx={downCurve.last.x}
                cy={downCurve.last.y}
                r="4"
                fill="#00c2ff"
                stroke="#07080b"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Upload trace */}
          {upCurve.area && (
            <path d={upCurve.area} fill={`url(#ulArea-${uid})`} />
          )}
          {upCurve.line && (
            <path
              d={upCurve.line}
              fill="none"
              stroke="#7a5cff"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {upCurve.last && activePhase === "upload" && (
            <g>
              <circle
                cx={upCurve.last.x}
                cy={upCurve.last.y}
                r="8"
                fill="rgba(122, 92, 255, 0.25)"
              />
              <circle
                cx={upCurve.last.x}
                cy={upCurve.last.y}
                r="4"
                fill="#7a5cff"
                stroke="#07080b"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Interactive hover crosshair & highlight points */}
          {hoverInfo && (
            <g>
              <line
                x1={hoverInfo.x}
                y1={PAD_TOP}
                x2={hoverInfo.x}
                y2={baseY}
                stroke="rgba(255, 255, 255, 0.28)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              {hoverInfo.dl && (
                <circle
                  cx={hoverInfo.dl.x}
                  cy={hoverInfo.dl.y}
                  r="4"
                  fill="#00c2ff"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              )}
              {hoverInfo.ul && (
                <circle
                  cx={hoverInfo.ul.x}
                  cy={hoverInfo.ul.y}
                  r="4"
                  fill="#7a5cff"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              )}
            </g>
          )}
        </svg>

        {/* Glassmorphic crosshair tooltip */}
        {hoverInfo && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-md border border-stage-line-2 bg-[#0b0d12]/90 px-2.5 py-1.5 text-[11px] shadow-lift backdrop-blur-md"
            style={{
              left: hoverInfo.alignRight
                ? Math.max(8, hoverInfo.x - 142)
                : Math.min(size.width - 146, hoverInfo.x + 10),
            }}
          >
            <div className="ds-mono ds-tabular text-[10px] text-on-stage-3">
              t = {hoverInfo.sec.toFixed(1)}s
            </div>
            {hoverInfo.dl && (
              <div className="mt-0.5 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-on-stage-2">
                  <span className="size-1.5 rounded-full bg-signal-cyan" />
                  DL
                </span>
                <span className="ds-mono ds-tabular font-semibold text-on-stage">
                  {hoverInfo.dl.mbps.toFixed(1)} Mbps
                </span>
              </div>
            )}
            {hoverInfo.ul && (
              <div className="mt-0.5 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-on-stage-2">
                  <span className="size-1.5 rounded-full bg-signal-violet" />
                  UL
                </span>
                <span className="ds-mono ds-tabular font-semibold text-on-stage">
                  {hoverInfo.ul.mbps.toFixed(1)} Mbps
                </span>
              </div>
            )}
          </div>
        )}

        {!hasData && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-on-stage-3">
            {waitingLabel}
          </div>
        )}
      </div>
    </div>
  );
}
