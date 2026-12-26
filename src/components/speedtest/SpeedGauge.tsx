"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import { Icon } from "@/components/ds/Icon";

export type GaugePhase =
  | "idle"
  | "init"
  | "latency"
  | "download"
  | "upload"
  | "complete";

const SCALE_1G = [0, 5, 10, 25, 50, 100, 250, 500, 1000] as const;
const SCALE_2_5G = [0, 10, 25, 50, 100, 250, 500, 1000, 2500] as const;
const SCALE_10G = [0, 25, 100, 250, 500, 1000, 2500, 5000, 10000] as const;
const SCALE_LATENCY = [0, 5, 15, 30, 60, 100, 150, 250] as const;

const MINOR_COUNT = 48;

const CX = 180;
const CY = 176;
const RADIUS = 132;
const START_ANGLE = 150;
const SWEEP_ANGLE = 240;
const TOTAL_ARC_LEN = (2 * Math.PI * RADIUS * SWEEP_ANGLE) / 360;

const PHASE_PALETTES: Record<
  GaugePhase,
  {
    start: string;
    mid: string;
    end: string;
    halo: string;
    tickActive: string;
    dotFill: string;
  }
> = {
  idle: {
    start: "#2f6bff",
    mid: "#00c2ff",
    end: "#7a5cff",
    halo: "#2f6bff",
    tickActive: "rgba(0, 194, 255, 0.72)",
    dotFill: "#00c2ff",
  },
  init: {
    start: "#2f6bff",
    mid: "#00c2ff",
    end: "#7a5cff",
    halo: "#2f6bff",
    tickActive: "rgba(0, 194, 255, 0.72)",
    dotFill: "#00c2ff",
  },
  latency: {
    start: "#059669",
    mid: "#12b76a",
    end: "#34d399",
    halo: "#12b76a",
    tickActive: "rgba(18, 183, 106, 0.78)",
    dotFill: "#34d399",
  },
  download: {
    start: "#2f6bff",
    mid: "#00c2ff",
    end: "#38e8ff",
    halo: "#00c2ff",
    tickActive: "rgba(0, 194, 255, 0.78)",
    dotFill: "#00c2ff",
  },
  upload: {
    start: "#5b4bff",
    mid: "#7a5cff",
    end: "#b794ff",
    halo: "#7a5cff",
    tickActive: "rgba(155, 132, 255, 0.8)",
    dotFill: "#a78bfa",
  },
  complete: {
    start: "#2f6bff",
    mid: "#00c2ff",
    end: "#7a5cff",
    halo: "#2f6bff",
    tickActive: "rgba(0, 194, 255, 0.72)",
    dotFill: "#00c2ff",
  },
};

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

export function speedToRatio(
  value: number,
  isLatency: boolean,
  maxScale = 1000
): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (isLatency) {
    // Logarithmic latency scale across 0..250 ms for high resolution at low pings
    const ratio = Math.log10(1 + value / 12) / Math.log10(1 + 250 / 12);
    return Math.min(1, Math.max(0.02, ratio));
  }
  const knee = maxScale >= 10000 ? 18 : maxScale >= 2500 ? 6 : 2.5;
  const ratio = Math.log10(1 + value / knee) / Math.log10(1 + maxScale / knee);
  return Math.min(1, Math.max(0, ratio));
}

function formatTickLabel(tick: number, isLatency: boolean): string {
  if (isLatency) return `${tick}`;
  if (tick >= 1000) {
    const g = tick / 1000;
    return Number.isInteger(g) ? `${g}G` : `${g.toFixed(1)}G`;
  }
  return `${tick}`;
}

function formatGaugeNumber(val: number, hasValue: boolean): string {
  if (!hasValue) return "0.0";
  if (val >= 1000) return val.toFixed(0);
  if (val >= 100) return val.toFixed(0);
  return val.toFixed(1);
}

export function SpeedGauge({
  value,
  peakValue = 0,
  isLatency,
  phase = "idle",
  running,
  hasResult = false,
  label,
  unit,
  subLabel,
  idleCaption,
  startLabel,
  restartLabel,
  stopLabel,
  onStart,
  onStop,
}: {
  value: number | null;
  peakValue?: number;
  isLatency: boolean;
  phase?: GaugePhase;
  running: boolean;
  hasResult?: boolean;
  label: string;
  unit: string;
  subLabel?: string | null;
  idleCaption: string;
  startLabel?: string;
  restartLabel?: string;
  stopLabel?: string;
  onStart?: () => void;
  onStop?: () => void;
}) {
  const uid = useId();
  const palette = PHASE_PALETTES[phase];

  // Auto-expand max scale up to 2.5G or 10G when measured throughput exceeds 1000 Mbps
  const maxScale = useMemo(() => {
    if (isLatency) return 250;
    const high = Math.max(value ?? 0, peakValue);
    if (high > 2500) return 10000;
    if (high > 1000) return 2500;
    return 1000;
  }, [isLatency, value, peakValue]);

  const majorTicks: readonly number[] = useMemo(() => {
    if (isLatency) return SCALE_LATENCY;
    if (maxScale >= 10000) return SCALE_10G;
    if (maxScale >= 2500) return SCALE_2_5G;
    return SCALE_1G;
  }, [isLatency, maxScale]);

  const targetValue = value ?? 0;
  const targetRatio =
    value != null ? speedToRatio(value, isLatency, maxScale) : 0;

  // Imperative DOM refs — zero React setState inside requestAnimationFrame
  const arcRef = useRef<SVGPathElement | null>(null);
  const needleGroupRef = useRef<SVGGElement | null>(null);
  const needleLineRef = useRef<SVGLineElement | null>(null);
  const needleDotRef = useRef<SVGCircleElement | null>(null);
  const valueTextRef = useRef<HTMLDivElement | null>(null);
  const minorTickRefs = useRef<(SVGLineElement | null)[]>([]);
  const majorTickLineRefs = useRef<(SVGLineElement | null)[]>([]);
  const majorTickTextRefs = useRef<(SVGTextElement | null)[]>([]);

  const animRef = useRef({
    ratio: 0,
    val: 0,
    targetRatio: 0,
    targetVal: 0,
    hasValue: false,
    tickActiveColor: palette.tickActive,
    majorRatios: majorTicks.map((t) => speedToRatio(t, isLatency, maxScale)),
  });

  const applyFrameToDom = (ratio: number, val: number) => {
    const clampedRatio = Math.min(1, Math.max(0, ratio));

    if (arcRef.current) {
      arcRef.current.style.strokeDashoffset = `${(TOTAL_ARC_LEN * (1 - clampedRatio)).toFixed(2)}`;
    }

    const angle = START_ANGLE + SWEEP_ANGLE * clampedRatio;
    const headPos = polar(CX, CY, RADIUS, angle);
    const needleInner = polar(CX, CY, RADIUS - 26, angle);
    const needleOuter = polar(CX, CY, RADIUS - 6, angle);

    if (needleGroupRef.current) {
      needleGroupRef.current.style.opacity = clampedRatio > 0.004 ? "1" : "0";
    }
    if (needleLineRef.current) {
      needleLineRef.current.setAttribute("x1", needleInner.x.toFixed(2));
      needleLineRef.current.setAttribute("y1", needleInner.y.toFixed(2));
      needleLineRef.current.setAttribute("x2", needleOuter.x.toFixed(2));
      needleLineRef.current.setAttribute("y2", needleOuter.y.toFixed(2));
    }
    if (needleDotRef.current) {
      needleDotRef.current.setAttribute("cx", headPos.x.toFixed(2));
      needleDotRef.current.setAttribute("cy", headPos.y.toFixed(2));
    }

    if (valueTextRef.current) {
      valueTextRef.current.textContent = formatGaugeNumber(
        val,
        animRef.current.hasValue
      );
    }

    const activeStroke = animRef.current.tickActiveColor;
    for (let i = 0; i <= MINOR_COUNT; i++) {
      const el = minorTickRefs.current[i];
      if (!el) continue;
      const frac = i / MINOR_COUNT;
      const isActive = clampedRatio > 0.002 && frac <= clampedRatio;
      el.setAttribute(
        "stroke",
        isActive ? activeStroke : "rgba(255, 255, 255, 0.1)"
      );
    }

    const mRatios = animRef.current.majorRatios;
    for (let i = 0; i < mRatios.length; i++) {
      const reached =
        animRef.current.hasValue &&
        clampedRatio >= mRatios[i] - 0.005 &&
        animRef.current.targetVal > 0;
      const lineEl = majorTickLineRefs.current[i];
      if (lineEl) {
        lineEl.setAttribute(
          "stroke",
          reached ? "rgba(255, 255, 255, 0.72)" : "rgba(255, 255, 255, 0.18)"
        );
      }
      const textEl = majorTickTextRefs.current[i];
      if (textEl) {
        textEl.setAttribute(
          "fill",
          reached ? "rgba(255, 255, 255, 0.92)" : "rgba(185, 190, 200, 0.44)"
        );
        textEl.setAttribute("font-weight", reached ? "600" : "400");
      }
    }
  };

  useEffect(() => {
    animRef.current.targetRatio = targetRatio;
    animRef.current.targetVal = targetValue;
    animRef.current.hasValue = value != null;
    animRef.current.tickActiveColor = palette.tickActive;
    animRef.current.majorRatios = majorTicks.map((t) =>
      speedToRatio(t, isLatency, maxScale)
    );

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      animRef.current.ratio = animRef.current.targetRatio;
      animRef.current.val = animRef.current.targetVal;
      applyFrameToDom(animRef.current.ratio, animRef.current.val);
      return;
    }

    let raf = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      // Clamp dt to 50ms to prevent jumps after background tab switch
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const cur = animRef.current;
      const dR = cur.targetRatio - cur.ratio;
      const dV = cur.targetVal - cur.val;

      if (Math.abs(dR) < 0.0006 && Math.abs(dV) < 0.03) {
        cur.ratio = cur.targetRatio;
        cur.val = cur.targetVal;
        applyFrameToDom(cur.ratio, cur.val);
        return;
      }

      // Frame-rate independent delta-time exponential damping
      const alphaR = 1 - Math.exp(-11 * dt);
      const alphaV = 1 - Math.exp(-13 * dt);

      cur.ratio += dR * alphaR;
      cur.val += dV * alphaV;
      applyFrameToDom(cur.ratio, cur.val);
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetRatio, targetValue, value, palette.tickActive, majorTicks, maxScale, isLatency, phase]);

  const pStart = polar(CX, CY, RADIUS, START_ANGLE);
  const pEnd = polar(CX, CY, RADIUS, START_ANGLE + SWEEP_ANGLE);
  const arcPath = `M ${pStart.x.toFixed(2)} ${pStart.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 1 1 ${pEnd.x.toFixed(2)} ${pEnd.y.toFixed(2)}`;

  const showIntegratedAction = Boolean(onStart && onStop);

  return (
    <div
      className="relative flex w-full flex-col items-center justify-center select-none"
      dir="ltr"
    >
      <div className="relative aspect-[360/320] w-full max-w-[356px]">
        <svg
          viewBox="0 0 360 320"
          className="h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={`signalArc-${uid}`}
              x1="0%"
              y1="100%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor={palette.start} />
              <stop offset="52%" stopColor={palette.mid} />
              <stop offset="100%" stopColor={palette.end} />
            </linearGradient>

            <radialGradient id={`coreHalo-${uid}`} cx="50%" cy="54%" r="50%">
              <stop
                offset="0%"
                stopColor={palette.halo}
                stopOpacity={running ? "0.22" : "0.08"}
              />
              <stop offset="65%" stopColor={palette.mid} stopOpacity="0.03" />
              <stop offset="100%" stopColor="#07080b" stopOpacity="0" />
            </radialGradient>

            <filter
              id={`glow-${uid}`}
              x="-35%"
              y="-35%"
              width="170%"
              height="170%"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Ambient inner halo */}
          <circle cx={CX} cy={CY} r={148} fill={`url(#coreHalo-${uid})`} />

          {/* Subtle inner reference ring */}
          <circle
            cx={CX}
            cy={CY}
            r={RADIUS - 26}
            fill="none"
            stroke="rgba(255, 255, 255, 0.04)"
            strokeWidth="1"
          />

          {/* Fine minor radial ticks */}
          {Array.from({ length: MINOR_COUNT + 1 }).map((_, idx) => {
            const frac = idx / MINOR_COUNT;
            const ang = START_ANGLE + SWEEP_ANGLE * frac;
            const isMajorStep = idx % 6 === 0;
            const inner = polar(
              CX,
              CY,
              RADIUS - (isMajorStep ? 16 : 12.5),
              ang
            );
            const outer = polar(CX, CY, RADIUS - 8.5, ang);
            return (
              <line
                key={idx}
                ref={(el) => {
                  minorTickRefs.current[idx] = el;
                }}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke="rgba(255, 255, 255, 0.1)"
                strokeWidth={isMajorStep ? 1.5 : 1}
                strokeLinecap="round"
              />
            );
          })}

          {/* Dynamic major scale ticks (ms during latency; 1G / 2.5G / 10G during transfer) */}
          {majorTicks.map((tick, idx) => {
            const r = speedToRatio(tick, isLatency, maxScale);
            const angle = START_ANGLE + SWEEP_ANGLE * r;
            const t1 = polar(CX, CY, RADIUS + 9, angle);
            const t2 = polar(CX, CY, RADIUS + 15.5, angle);
            const labelPos = polar(CX, CY, RADIUS + 28, angle);
            return (
              <g key={`${isLatency ? "ms" : maxScale}-${tick}`}>
                <line
                  ref={(el) => {
                    majorTickLineRefs.current[idx] = el;
                  }}
                  x1={t1.x}
                  y1={t1.y}
                  x2={t2.x}
                  y2={t2.y}
                  stroke="rgba(255, 255, 255, 0.18)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <text
                  ref={(el) => {
                    majorTickTextRefs.current[idx] = el;
                  }}
                  x={labelPos.x}
                  y={labelPos.y + 3.5}
                  textAnchor="middle"
                  fill="rgba(185, 190, 200, 0.44)"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                  fontWeight="400"
                >
                  {formatTickLabel(tick, isLatency)}
                </text>
              </g>
            );
          })}

          {/* Track background arc */}
          <path
            d={arcPath}
            fill="none"
            stroke="rgba(255, 255, 255, 0.08)"
            strokeWidth={10}
            strokeLinecap="round"
          />

          {/* Active phase-colored signal arc */}
          <path
            ref={arcRef}
            d={arcPath}
            fill="none"
            stroke={`url(#signalArc-${uid})`}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={TOTAL_ARC_LEN}
            strokeDashoffset={TOTAL_ARC_LEN}
            filter={`url(#glow-${uid})`}
          />

          {/* Precision needle & glowing tip (updated imperatively) */}
          <g
            ref={needleGroupRef}
            style={{ opacity: 0, transition: "opacity 160ms ease-out" }}
          >
            <line
              ref={needleLineRef}
              x1={pStart.x}
              y1={pStart.y}
              x2={pStart.x}
              y2={pStart.y}
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.9"
            />
            <circle
              ref={needleDotRef}
              cx={pStart.x}
              cy={pStart.y}
              r="6.5"
              fill="#ffffff"
              stroke="#07080b"
              strokeWidth="2.5"
              filter={`url(#glow-${uid})`}
            />
          </g>
        </svg>

        {/* Center telemetry readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-5">
          <span className="ds-mono text-[0.68rem] font-medium uppercase tracking-[0.18em] text-on-stage-3">
            {label}
          </span>

          <div
            ref={valueTextRef}
            className="ds-tabular mt-1 font-display text-[3.5rem] sm:text-[4.15rem] leading-none font-medium tracking-[-0.04em] text-on-stage"
          >
            {formatGaugeNumber(targetValue, value != null)}
          </div>

          <div className="mt-2 flex items-center gap-2">
            <span className="ds-mono rounded-full border border-stage-line-2 bg-white/[0.06] px-2.5 py-0.5 text-[0.72rem] font-medium text-on-stage-2">
              {unit}
            </span>
            {subLabel && (
              <span className="ds-mono text-[0.72rem] text-on-stage-3">
                {subLabel}
              </span>
            )}
          </div>
        </div>

        {/* Integrated centered tactile GO / Stop control in bottom gauge notch */}
        {showIntegratedAction && (
          <div className="absolute inset-x-0 bottom-0 flex justify-center">
            {running ? (
              <button
                type="button"
                onClick={onStop}
                aria-label={stopLabel || "Stop"}
                className="group inline-flex h-12 min-w-[144px] items-center justify-center gap-2 rounded-full border border-bad/45 bg-bad/15 px-6 text-sm font-medium text-on-stage shadow-[0_0_24px_-6px_rgba(240,68,56,0.5)] backdrop-blur-md transition-all duration-200 hover:bg-bad/25 hover:border-bad/70 active:scale-[0.97] cursor-pointer"
              >
                <span className="size-2.5 rounded-[2px] bg-bad transition-transform group-hover:scale-110" />
                <span>{stopLabel || "Stop"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStart}
                aria-label={hasResult ? restartLabel || "Restart" : startLabel || "GO"}
                className="group relative inline-flex h-13 min-w-[164px] items-center justify-center gap-2.5 rounded-full bg-white px-7 text-sm font-semibold tracking-tight text-[#07080b] shadow-[0_0_32px_-6px_rgba(0,194,255,0.55),0_10px_24px_-10px_rgba(0,0,0,0.65)] transition-all duration-200 hover:bg-[#f2f6ff] hover:shadow-[0_0_40px_-4px_rgba(0,194,255,0.75)] active:scale-[0.97] cursor-pointer"
              >
                <Icon
                  name={hasResult ? "refresh" : "play"}
                  size={16}
                  className="text-[#2f6bff] transition-transform duration-300 group-hover:scale-110"
                />
                <span>{hasResult ? restartLabel || "Restart" : startLabel || "GO"}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {value == null && !running && (
        <p className="mt-2.5 text-center text-xs text-on-stage-3 max-w-[290px]">
          {idleCaption}
        </p>
      )}
    </div>
  );
}
