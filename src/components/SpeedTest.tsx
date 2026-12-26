"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { toolPath } from "@/lib/tool-routes";
import { Icon, type IconName } from "@/components/ds/Icon";
import { CopyButton } from "@/components/ds/CopyButton";
import { Reveal } from "@/components/ds/Reveal";
import { SignalField } from "@/components/ds/SignalField";
import { FeatureGrid, SectionHeader, formatBytes } from "@/components/ds/product";
import {
  analyzeStability,
  evaluateActivities,
  fetchServerInfo,
  getBufferbloatGrade,
  runSpeedTest,
  type ActivityId,
  type ActivityRating,
  type BufferbloatGrade,
  type ClientInfo,
  type ServerInfo,
  type SpeedResult,
  type SpeedUpdate,
  type Trace,
} from "@/lib/speed-engine";
import { speedTestCopy } from "@/components/speedtest/copy";
import { SpeedGauge, type GaugePhase } from "@/components/speedtest/SpeedGauge";
import { ThroughputChart } from "@/components/speedtest/ThroughputChart";

interface TestHistoryItem {
  id: string;
  timestamp: string;
  download: number;
  upload: number;
  ping: number;
  jitter: number | null;
  packetLoss?: number;
  bufferbloatGrade?: BufferbloatGrade | null;
  stabilityScore: number | null;
  server?: string;
  mode?: "multi" | "single";
}

type ServerMode = "auto" | "origin";
type ConnectionMode = "multi" | "single";

const STORAGE_KEY = "ipscans_speed_history_v2";

const ACTIVITY_ICONS: Record<ActivityId, IconName> = {
  streaming4k: "monitor",
  gaming: "bolt",
  videoCalls: "camera",
  cloudBackup: "server",
};

function getExtraLabels(locale: Locale) {
  if (locale === "tr") {
    return {
      packetLoss: "Paket Kaybı",
      packetLossDesc: "Başarısız gecikme sorgusu",
      autoEdge: "Otomatik Edge",
      originServer: "IPScans Sunucu",
      multiConn: "Çoklu 4x",
      singleConn: "Tekli 1x",
      dlLoaded: "İndirme Yükü",
      ulLoaded: "Yükleme Yükü",
      bufferbloatTitle: "Yük Altında Gecikme (Bufferbloat)",
      exportCsv: "CSV indir",
      exportJsonAll: "JSON indir",
      delta: "Fark",
      idleBase: "Boşta",
    };
  }
  return {
    packetLoss: "Packet Loss",
    packetLossDesc: "Failed latency probes",
    autoEdge: "Auto Edge",
    originServer: "IPScans Origin",
    multiConn: "Multi 4x",
    singleConn: "Single 1x",
    dlLoaded: "Download Load",
    ulLoaded: "Upload Load",
    bufferbloatTitle: "Loaded Latency & Bufferbloat",
    exportCsv: "Export CSV",
    exportJsonAll: "Export JSON",
    delta: "Delta",
    idleBase: "Idle",
  };
}

function gradeBadgeClasses(grade: BufferbloatGrade | null): string {
  if (!grade) return "border-stage-line text-on-stage-3 bg-white/[0.03]";
  if (grade === "A+" || grade === "A") {
    return "border-ok/35 bg-ok/15 text-ok";
  }
  if (grade === "B" || grade === "C") {
    return "border-warn/35 bg-warn/15 text-warn";
  }
  return "border-bad/35 bg-bad/15 text-bad";
}

function activityBadgeClasses(rating: ActivityRating): string {
  if (rating === "optimal") return "bg-ok-soft text-ok";
  if (rating === "good") return "bg-signal-soft text-signal";
  return "bg-warn-soft text-warn";
}

function formatDelta(current: number, previous: number | undefined): {
  text: string;
  tone: "ok" | "bad" | "neutral";
} | null {
  if (previous == null || !Number.isFinite(previous)) return null;
  const diff = current - previous;
  if (Math.abs(diff) < 0.1) return { text: "0.0", tone: "neutral" };
  return {
    text: `${diff > 0 ? "+" : ""}${diff.toFixed(1)}`,
    tone: diff > 0 ? "ok" : "bad",
  };
}

export function SpeedTest({
  dict,
  locale,
  embedded = false,
}: {
  dict: Dictionary["speedTest"];
  locale: Locale;
  embedded?: boolean;
}) {
  const copy = speedTestCopy[locale] ?? speedTestCopy.en;
  const extra = getExtraLabels(locale);

  const [serverMode, setServerMode] = useState<ServerMode>("auto");
  const [connMode, setConnMode] = useState<ConnectionMode>("multi");

  const [update, setUpdate] = useState<SpeedUpdate | null>(null);
  const [result, setResult] = useState<SpeedResult | null>(null);
  const [tracePoints, setTracePoints] = useState<Trace[]>([]);
  const [running, setRunning] = useState(false);
  const [errorState, setErrorState] = useState<"offline" | "blocked" | null>(null);
  const [stoppedNotice, setStoppedNotice] = useState(false);

  // Persistent phase values so download stays visible while upload runs
  const [lockedDownload, setLockedDownload] = useState<number | null>(null);
  const [lockedUpload, setLockedUpload] = useState<number | null>(null);
  const [liveDownloadBytes, setLiveDownloadBytes] = useState<number>(0);
  const [liveUploadBytes, setLiveUploadBytes] = useState<number>(0);
  const [livePing, setLivePing] = useState<number | null>(null);
  const [liveMinPing, setLiveMinPing] = useState<number | null>(null);
  const [liveJitter, setLiveJitter] = useState<number | null>(null);
  const [liveLoadedDown, setLiveLoadedDown] = useState<number | null>(null);
  const [liveLoadedUp, setLiveLoadedUp] = useState<number | null>(null);
  const [stageProgress, setStageProgress] = useState(0);

  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [clientInfo, setClientInfo] = useState<ClientInfo | null>(null);

  const [history, setHistory] = useState<TestHistoryItem[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed.slice(0, 15) : [];
    } catch {
      return [];
    }
  });

  const controllerRef = useRef<AbortController | null>(null);

  // Discover real server/edge and client IP/ISP on mount
  useEffect(() => {
    const ac = new AbortController();
    fetchServerInfo(ac.signal)
      .then((info) => {
        if (ac.signal.aborted) return;
        setServerInfo(info.server);
        setClientInfo(info.client);
      })
      .catch(() => {
        // Leave null so UI shows "—"
      });
    return () => {
      ac.abort();
      controllerRef.current?.abort();
    };
  }, []);

  async function start() {
    if (running) return;

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setErrorState("offline");
      return;
    }

    setErrorState(null);
    setStoppedNotice(false);
    setUpdate(null);
    setResult(null);
    setTracePoints([]);
    setLockedDownload(null);
    setLockedUpload(null);
    setLiveDownloadBytes(0);
    setLiveUploadBytes(0);
    setLivePing(null);
    setLiveMinPing(null);
    setLiveJitter(null);
    setLiveLoadedDown(null);
    setLiveLoadedUp(null);
    setStageProgress(0);
    setRunning(true);

    const session = new AbortController();
    controllerRef.current = session;

    try {
      const measured = await runSpeedTest(
        session.signal,
        (val) => {
          if (session.signal.aborted) return;
          setUpdate(val);

          if (val.server) setServerInfo(val.server);
          if (val.client) {
            setClientInfo((prev) => ({ ...prev, ...val.client }));
          }

          if (val.ping != null) setLivePing(val.ping);
          if (val.minPing != null) setLiveMinPing(val.minPing);
          if (val.jitter != null) setLiveJitter(val.jitter);

          if (val.phase === "download") {
            if (val.phaseBytes != null) setLiveDownloadBytes(val.phaseBytes);
            if (val.loadedPing != null) setLiveLoadedDown(val.loadedPing);
          } else if (val.phase === "download_complete") {
            if (val.downloadBytes != null) setLiveDownloadBytes(val.downloadBytes);
          } else if (val.phase === "upload") {
            if (val.phaseBytes != null) setLiveUploadBytes(val.phaseBytes);
            if (val.loadedPing != null) setLiveLoadedUp(val.loadedPing);
          } else if (val.phase === "upload_complete") {
            if (val.uploadBytes != null) setLiveUploadBytes(val.uploadBytes);
          }

          if (val.downloadFinal != null && val.downloadFinal > 0) {
            setLockedDownload(val.downloadFinal);
          }
          if (val.uploadFinal != null && val.uploadFinal > 0) {
            setLockedUpload(val.uploadFinal);
          }

          if (val.phase === "init") {
            setStageProgress(4);
          } else if (val.phase === "latency") {
            const p = val.progress ?? 0.5;
            setStageProgress(Math.min(18, Math.max(4, 4 + p * 14)));
          } else if (val.phase === "download") {
            const p = val.progress ?? 0;
            setStageProgress(Math.min(58, Math.max(18, 18 + p * 40)));
          } else if (val.phase === "download_complete") {
            setStageProgress(58);
          } else if (val.phase === "upload") {
            const p = val.progress ?? 0;
            setStageProgress(Math.min(98, Math.max(58, 58 + p * 40)));
          } else if (val.phase === "upload_complete" || val.phase === "complete") {
            setStageProgress(100);
          }

          if (val.trace) {
            setTracePoints((prev) => [...prev.slice(-160), val.trace!]);
          }
        },
        {
          serverMode,
          workers: connMode === "single" ? 1 : 4,
        }
      );

      setLockedDownload(measured.download);
      setLockedUpload(measured.upload);
      setLiveDownloadBytes(measured.downloadBytes);
      setLiveUploadBytes(measured.uploadBytes);
      setLivePing(measured.idle);
      setLiveMinPing(measured.minPing);
      setLiveJitter(measured.jitter);
      setLiveLoadedDown(measured.loadedDownload);
      setLiveLoadedUp(measured.loadedUpload);
      setStageProgress(100);
      setResult(measured);

      if (measured.server) setServerInfo(measured.server);
      if (measured.client) {
        setClientInfo((prev) => ({ ...prev, ...measured.client }));
      }

      try {
        const item: TestHistoryItem = {
          id: crypto.randomUUID(),
          timestamp: measured.timestamp,
          download: measured.download,
          upload: measured.upload,
          ping: measured.idle,
          jitter: measured.jitter,
          packetLoss: measured.packetLoss,
          bufferbloatGrade: measured.stabilityAnalysis.bufferbloatGrade,
          stabilityScore: measured.stabilityAnalysis.score,
          server: measured.server?.name,
          mode: connMode,
        };
        setHistory((prev) => {
          const next = [item, ...prev].slice(0, 15);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Storage full or disabled
          }
          return next;
        });
      } catch {
        // Ignore storage errors
      }
    } catch {
      if (session.signal.aborted) {
        setStoppedNotice(true);
        setStageProgress(0);
        return;
      }
      const isOffline =
        typeof navigator !== "undefined" && navigator.onLine === false;
      setErrorState(isOffline ? "offline" : "blocked");
    } finally {
      controllerRef.current = null;
      setRunning(false);
    }
  }

  function stop() {
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
      setRunning(false);
    }
  }

  function clearHistory() {
    setHistory([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  // Gauge phase & value calculations
  const isLatencyPhase = running && update?.phase === "latency";

  const gaugePhase: GaugePhase = useMemo(() => {
    if (result && !running) return "complete";
    if (!running || !update) return "idle";
    if (update.phase === "init") return "init";
    if (update.phase === "latency") return "latency";
    if (update.phase === "download" || update.phase === "download_complete") {
      return "download";
    }
    if (update.phase === "upload" || update.phase === "upload_complete") {
      return "upload";
    }
    return "complete";
  }, [result, running, update]);

  const liveGaugeValue = useMemo(() => {
    if (result) return result.download;
    if (!update) return null;
    if (update.phase === "latency") return update.ping ?? livePing ?? 0;
    if (update.phase === "download") return update.mbps;
    if (update.phase === "download_complete") return lockedDownload ?? update.mbps;
    if (update.phase === "upload") return update.mbps;
    if (update.phase === "upload_complete") return lockedUpload ?? update.mbps;
    return update.mbps;
  }, [result, update, livePing, lockedDownload, lockedUpload]);

  const observedPeakMbps = useMemo(() => {
    if (result) return Math.max(result.peakDownload, result.peakUpload);
    return tracePoints.reduce((max, t) => Math.max(max, t.mbps), 0);
  }, [result, tracePoints]);

  const gaugeLabel = useMemo(() => {
    if (result) return copy.gauge.resultLabel;
    if (!running) return dict.download;
    if (update?.phase === "latency") return copy.gauge.latencyLabel;
    if (update?.phase === "upload" || update?.phase === "upload_complete") {
      return copy.gauge.uploadLabel;
    }
    return copy.gauge.downloadLabel;
  }, [result, running, update, copy, dict.download]);

  const gaugeSubLabel = useMemo(() => {
    if (result) {
      return `${copy.gauge.peakPrefix} ${result.peakDownload.toFixed(1)} Mbps`;
    }
    if (isLatencyPhase && liveMinPing != null) {
      return `${copy.gauge.minPrefix} ${liveMinPing.toFixed(1)} ms`;
    }
    if (running && update?.phase === "download" && tracePoints.length > 0) {
      const dlPeak = Math.max(
        0,
        ...tracePoints.filter((t) => t.direction === "download").map((t) => t.mbps)
      );
      if (dlPeak > 0) return `${copy.gauge.peakPrefix} ${dlPeak.toFixed(1)} Mbps`;
    }
    if (running && update?.phase === "upload" && tracePoints.length > 0) {
      const ulPeak = Math.max(
        0,
        ...tracePoints.filter((t) => t.direction === "upload").map((t) => t.mbps)
      );
      if (ulPeak > 0) return `${copy.gauge.peakPrefix} ${ulPeak.toFixed(1)} Mbps`;
    }
    return null;
  }, [result, isLatencyPhase, liveMinPing, running, update, tracePoints, copy]);

  // Separate loadedDownload & loadedUpload latencies + Bufferbloat grade
  const loadedDownValue = result?.loadedDownload ?? liveLoadedDown;
  const loadedUpValue = result?.loadedUpload ?? liveLoadedUp;
  const baseIdlePing = result?.idle ?? livePing;

  const loadedPingWorst = useMemo(() => {
    const vals = [loadedDownValue, loadedUpValue].filter(
      (v): v is number => v != null && v > 0
    );
    return vals.length > 0 ? Math.max(...vals) : null;
  }, [loadedDownValue, loadedUpValue]);

  const bufferbloatDelta = useMemo(() => {
    if (baseIdlePing == null || loadedPingWorst == null) return null;
    return Math.max(0, loadedPingWorst - baseIdlePing);
  }, [baseIdlePing, loadedPingWorst]);

  const bufferbloatGrade = useMemo(
    () =>
      result?.stabilityAnalysis.bufferbloatGrade ??
      getBufferbloatGrade(bufferbloatDelta),
    [result, bufferbloatDelta]
  );

  // Stability analysis (live or final)
  const stabilityInfo = useMemo(() => {
    if (result) return result.stabilityAnalysis;
    return analyzeStability(null, liveJitter, bufferbloatDelta);
  }, [result, liveJitter, bufferbloatDelta]);

  // Activity suitability evaluations when result is ready
  const activities = useMemo(() => {
    if (!result) return [];
    return evaluateActivities(
      result.download,
      result.upload,
      result.idle,
      result.jitter
    );
  }, [result]);

  // Formatted summary text for clipboard sharing
  const summaryText = useMemo(() => {
    if (!result) return "";
    const parts = [
      `IPScans ${dict.title}`,
      `${dict.download}: ${result.download.toFixed(1)} Mbps (${copy.metrics.peak} ${result.peakDownload.toFixed(1)} Mbps)`,
      `${dict.upload}: ${result.upload.toFixed(1)} Mbps (${copy.metrics.peak} ${result.peakUpload.toFixed(1)} Mbps)`,
      `${dict.ping}: ${result.idle.toFixed(1)} ms (${copy.metrics.minPing} ${result.minPing.toFixed(1)} ms)`,
      `${extra.packetLoss}: ${result.packetLoss.toFixed(1)}%`,
    ];
    if (result.jitter != null) {
      parts.push(`${copy.metrics.jitter}: ±${result.jitter.toFixed(1)} ms`);
    }
    if (loadedDownValue != null || loadedUpValue != null) {
      parts.push(
        `${copy.metrics.loadedLatency}: DL ${loadedDownValue?.toFixed(0) ?? "—"} ms / UL ${loadedUpValue?.toFixed(0) ?? "—"} ms${
          bufferbloatGrade ? ` (${bufferbloatGrade})` : ""
        }`
      );
    }
    if (result.server?.name) {
      parts.push(
        `${copy.network.server}: ${result.server.name}${
          result.server.location ? ` · ${result.server.location}` : ""
        }`
      );
    }
    return parts.join(" · ");
  }, [result, dict, copy, extra.packetLoss, loadedDownValue, loadedUpValue, bufferbloatGrade]);

  function downloadFile(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportResultJson() {
    if (!result) return;
    downloadFile(
      JSON.stringify(result, null, 2),
      `ipscans-speedtest-${new Date(result.timestamp).toISOString().slice(0, 10)}.json`,
      "application/json"
    );
  }

  function exportHistoryJson() {
    if (history.length === 0) return;
    downloadFile(
      JSON.stringify(history, null, 2),
      `ipscans-speedtest-history-${new Date().toISOString().slice(0, 10)}.json`,
      "application/json"
    );
  }

  function exportHistoryCsv() {
    if (history.length === 0) return;
    const header = [
      "timestamp",
      "download_mbps",
      "upload_mbps",
      "ping_ms",
      "jitter_ms",
      "packet_loss_pct",
      "bufferbloat_grade",
      "stability_score",
      "mode",
      "server",
    ];
    const rows = history.map((item) =>
      [
        item.timestamp,
        item.download.toFixed(2),
        item.upload.toFixed(2),
        item.ping.toFixed(2),
        item.jitter != null ? item.jitter.toFixed(2) : "",
        item.packetLoss != null ? item.packetLoss.toFixed(1) : "",
        item.bufferbloatGrade ?? "",
        item.stabilityScore ?? "",
        item.mode ?? "multi",
        `"${(item.server ?? "").replace(/"/g, '""')}"`,
      ].join(",")
    );
    downloadFile(
      [header.join(","), ...rows].join("\n"),
      `ipscans-speedtest-history-${new Date().toISOString().slice(0, 10)}.csv`,
      "text/csv;charset=utf-8;"
    );
  }

  // Active step for the 4-phase stepper
  const activeStepIndex = useMemo(() => {
    if (result) return 4;
    if (!running || !update) return 0;
    if (update.phase === "init" || update.phase === "latency") return 1;
    if (update.phase === "download" || update.phase === "download_complete") return 2;
    if (update.phase === "upload" || update.phase === "upload_complete") return 3;
    return 4;
  }, [result, running, update]);

  // Screen-reader live announcement
  const liveAnnouncement = useMemo(() => {
    if (errorState === "offline") return copy.errors.offlineTitle;
    if (errorState === "blocked") return copy.errors.blockedTitle;
    if (stoppedNotice) return copy.errors.stopped;
    if (result) {
      return `${copy.phases.complete}: ${dict.download} ${result.download.toFixed(1)} Mbps, ${dict.upload} ${result.upload.toFixed(1)} Mbps, ${dict.ping} ${result.idle.toFixed(1)} ms`;
    }
    if (!running || !update) return "";
    if (update.phase === "latency") return copy.phases.latency;
    if (update.phase === "download") return copy.phases.download;
    if (update.phase === "upload") return copy.phases.upload;
    return "";
  }, [errorState, stoppedNotice, result, running, update, copy, dict]);

  const clientLocationText = useMemo(() => {
    if (!clientInfo) return "—";
    const parts = [
      clientInfo.city,
      clientInfo.countryCode || clientInfo.country,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(", ") : "—";
  }, [clientInfo]);

  const serverDisplayText = useMemo(() => {
    if (serverMode === "origin" && !running && !result) {
      return extra.originServer;
    }
    if (!serverInfo) return "—";
    if (serverInfo.location && !serverInfo.name.includes(serverInfo.location)) {
      return `${serverInfo.name} · ${serverInfo.location}`;
    }
    return serverInfo.name || "—";
  }, [serverInfo, serverMode, running, result, extra.originServer]);

  const downloadDisplay =
    result != null
      ? result.download.toFixed(1)
      : lockedDownload != null
        ? lockedDownload.toFixed(1)
        : update?.phase === "download"
          ? update.mbps.toFixed(1)
          : "—";

  const uploadDisplay =
    result != null
      ? result.upload.toFixed(1)
      : lockedUpload != null
        ? lockedUpload.toFixed(1)
        : update?.phase === "upload"
          ? update.mbps.toFixed(1)
          : "—";

  const pingDisplay =
    result != null
      ? result.idle.toFixed(1)
      : livePing != null
        ? livePing.toFixed(1)
        : "—";

  const jitterDisplay =
    result?.jitter != null
      ? result.jitter.toFixed(1)
      : liveJitter != null
        ? liveJitter.toFixed(1)
        : "—";

  const packetLossDisplay =
    result != null ? `${result.packetLoss.toFixed(1)}%` : "—";

  const maxLatencyScale = Math.max(
    60,
    baseIdlePing ?? 0,
    loadedDownValue ?? 0,
    loadedUpValue ?? 0
  );

  return (
    <div
      className={
        embedded
          ? "pb-8"
          : "pt-[calc(var(--header-h)+20px)] pb-16 sm:pb-24"
      }
      aria-label={dict.title}
    >
      {/* Screen-reader phase & result announcer */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* 1. Compact Header so the Dark Stage Instrument Cockpit sits cleanly above the fold */}
      <section className="ds-container">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-[700px]">
            <p className="ds-eyebrow mb-2">{copy.eyebrow}</p>
            <h1 className="ds-h2 text-ink">{dict.title}</h1>
            <p className="ds-body mt-1.5 max-w-[580px]">{dict.subtitle}</p>
          </div>

          {result && (
            <div className="flex flex-wrap items-center gap-2">
              <CopyButton
                value={summaryText}
                label={copy.results.copyReport}
                copiedLabel={copy.results.copied}
                className="h-9 px-3.5 text-xs"
              />
              <button
                type="button"
                onClick={exportResultJson}
                className="btn btn-secondary btn-sm"
              >
                <Icon name="download" size={14} />
                <span>{copy.results.exportJson}</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Dark Stage Instrument Cockpit (Above the Fold) */}
      <section className="ds-container mt-5 sm:mt-6">
        <div className="ds-stage p-4 sm:p-6 lg:p-8 shadow-float">
          {/* Brand canvas backdrop inside stage */}
          <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-40">
            <SignalField variant="stage" />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(65%_75%_at_28%_45%,rgb(7_8_11/0.88)_20%,rgb(7_8_11/0.58)_100%)]"
          />

          {/* Compact Stage Top Bar: Stepper + Server/Connection Controls + Progress */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stage-line pb-4">
            {/* Phase Stepper */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {(
                [
                  { step: 1, label: copy.phases.latency, accent: "border-ok/50 bg-ok/15 text-on-stage", dot: "bg-ok" },
                  { step: 2, label: copy.phases.download, accent: "border-signal-cyan/50 bg-signal/20 text-on-stage", dot: "bg-signal-cyan" },
                  { step: 3, label: copy.phases.upload, accent: "border-signal-violet/60 bg-signal-violet/20 text-on-stage", dot: "bg-signal-violet" },
                  { step: 4, label: copy.phases.complete, accent: "border-signal-cyan/50 bg-signal/20 text-on-stage", dot: "bg-ok" },
                ] as const
              ).map(({ step, label, accent, dot }) => {
                const isDone = activeStepIndex > step || (step === 4 && result != null);
                const isCurrent = running && activeStepIndex === step;
                return (
                  <div
                    key={step}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      isCurrent
                        ? accent
                        : isDone
                          ? "border-stage-line-2 bg-white/[0.06] text-on-stage"
                          : "border-stage-line bg-white/[0.02] text-on-stage-3"
                    }`}
                  >
                    {isDone ? (
                      <Icon name="check" size={12} className="text-ok" />
                    ) : isCurrent ? (
                      <span className={`size-1.5 rounded-full ${dot} animate-pulse`} />
                    ) : (
                      <span className="ds-mono text-[0.68rem] opacity-60">{step}</span>
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>

            {/* Server Selector, Connection Mode Toggle & Progress */}
            <div className="flex flex-wrap items-center gap-2 ms-auto">
              {/* Server Mode Selector */}
              <div
                role="group"
                aria-label={copy.network.server}
                className="inline-flex items-center rounded-full border border-stage-line bg-white/[0.03] p-0.5 text-[11px]"
              >
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setServerMode("auto")}
                  className={`rounded-full px-2.5 py-1 font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    serverMode === "auto"
                      ? "bg-white text-[#07080b]"
                      : "text-on-stage-2 hover:text-on-stage"
                  }`}
                >
                  {extra.autoEdge}
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setServerMode("origin")}
                  className={`rounded-full px-2.5 py-1 font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    serverMode === "origin"
                      ? "bg-white text-[#07080b]"
                      : "text-on-stage-2 hover:text-on-stage"
                  }`}
                >
                  {extra.originServer}
                </button>
              </div>

              {/* Connection Mode Toggle */}
              <div
                role="group"
                aria-label="Connection streams"
                className="inline-flex items-center rounded-full border border-stage-line bg-white/[0.03] p-0.5 text-[11px]"
              >
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setConnMode("multi")}
                  className={`ds-mono rounded-full px-2.5 py-1 font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    connMode === "multi"
                      ? "bg-signal text-white"
                      : "text-on-stage-2 hover:text-on-stage"
                  }`}
                >
                  {extra.multiConn}
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setConnMode("single")}
                  className={`ds-mono rounded-full px-2.5 py-1 font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    connMode === "single"
                      ? "bg-signal text-white"
                      : "text-on-stage-2 hover:text-on-stage"
                  }`}
                >
                  {extra.singleConn}
                </button>
              </div>

              {/* Progress Pill */}
              <div className="hidden sm:flex items-center gap-2 ps-1" dir="ltr">
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full transition-[width] duration-200 ease-out"
                    style={{
                      width: `${stageProgress}%`,
                      background: "var(--signal-gradient)",
                    }}
                  />
                </div>
                <span className="ds-mono ds-tabular text-[11px] text-on-stage-2 w-9 text-end">
                  {running || result ? `${Math.round(stageProgress)}%` : copy.phases.idle}
                </span>
              </div>
            </div>
          </div>

          {/* Main Cockpit Grid: Left = Gauge + Integrated GO/Stop, Right = Telemetry + Loaded Bars + Chart */}
          <div className="mt-5 grid items-stretch gap-5 lg:grid-cols-[0.95fr_1.35fr] lg:gap-6">
            {/* Left Column: Precision SpeedGauge with Centered GO/Stop */}
            <div className="flex flex-col items-center justify-center rounded-lg border border-stage-line bg-stage-2/75 px-4 py-5 sm:px-5 sm:py-6">
              <SpeedGauge
                value={liveGaugeValue}
                peakValue={observedPeakMbps}
                isLatency={isLatencyPhase}
                phase={gaugePhase}
                running={running}
                hasResult={result != null}
                label={gaugeLabel}
                unit={isLatencyPhase ? "ms" : "Mbps"}
                subLabel={gaugeSubLabel}
                idleCaption={copy.gauge.idleCaption}
                startLabel={dict.start}
                restartLabel={dict.restart}
                stopLabel={copy.stop}
                onStart={start}
                onStop={stop}
              />

              {stoppedNotice && !running && (
                <p className="mt-2 text-xs text-on-stage-3">{copy.errors.stopped}</p>
              )}
            </div>

            {/* Right Column: Primary DL/UL + 4 Secondary Telemetry + Loaded Latency Bars + Chart */}
            <div className="flex flex-col justify-between gap-3.5">
              {/* Error Banner */}
              {errorState && (
                <div
                  role="alert"
                  className="rounded-lg border border-bad/40 bg-bad/10 p-4 text-on-stage"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="max-w-[500px]">
                      <p className="text-sm font-medium text-on-stage">
                        {errorState === "offline"
                          ? copy.errors.offlineTitle
                          : copy.errors.blockedTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-on-stage-2">
                        {errorState === "offline"
                          ? copy.errors.offlineBody
                          : copy.errors.blockedBody}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={start}
                      className="btn btn-inverse btn-sm shrink-0"
                    >
                      <Icon name="refresh" size={14} />
                      <span>{copy.retry}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Primary Download & Upload Cards with Live Transferred Bytes */}
              <div className="grid gap-3 sm:grid-cols-2">
                {/* Download Card */}
                <div
                  className={`ds-stage-card p-4 transition-colors ${
                    running && update?.phase === "download"
                      ? "border-signal-cyan/55 bg-white/[0.06]"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-on-stage-2">
                      <Icon name="arrowDown" size={14} className="text-signal-cyan" />
                      <span>{dict.download}</span>
                    </span>
                    {result && (
                      <span className="ds-mono text-[0.7rem] text-on-stage-3" dir="ltr">
                        {copy.metrics.peak} {result.peakDownload.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5" dir="ltr">
                    <span className="ds-tabular font-display text-3xl sm:text-[2.15rem] font-medium leading-none tracking-tight text-on-stage">
                      {downloadDisplay}
                    </span>
                    <span className="ds-mono text-xs text-on-stage-3">Mbps</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-on-stage-3">
                    <span>{copy.metrics.transferred}</span>
                    <span className="ds-mono ds-tabular text-on-stage-2" dir="ltr">
                      {liveDownloadBytes > 0 ? formatBytes(liveDownloadBytes) : "—"}
                    </span>
                  </div>
                </div>

                {/* Upload Card */}
                <div
                  className={`ds-stage-card p-4 transition-colors ${
                    running && update?.phase === "upload"
                      ? "border-signal-violet/60 bg-white/[0.06]"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-on-stage-2">
                      <Icon name="arrowUp" size={14} className="text-signal-violet" />
                      <span>{dict.upload}</span>
                    </span>
                    {result && (
                      <span className="ds-mono text-[0.7rem] text-on-stage-3" dir="ltr">
                        {copy.metrics.peak} {result.peakUpload.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5" dir="ltr">
                    <span className="ds-tabular font-display text-3xl sm:text-[2.15rem] font-medium leading-none tracking-tight text-on-stage">
                      {uploadDisplay}
                    </span>
                    <span className="ds-mono text-xs text-on-stage-3">Mbps</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-on-stage-3">
                    <span>{copy.metrics.transferred}</span>
                    <span className="ds-mono ds-tabular text-on-stage-2" dir="ltr">
                      {liveUploadBytes > 0 ? formatBytes(liveUploadBytes) : "—"}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 Compact Telemetry Cards: Ping, Jitter, Packet Loss %, Stability */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {/* 1. Idle Ping */}
                <div
                  className={`ds-stage-card px-3.5 py-3 transition-colors ${
                    running && update?.phase === "latency"
                      ? "border-ok/55 bg-ok/10"
                      : ""
                  }`}
                >
                  <span className="block text-[11px] font-medium text-on-stage-2">
                    {dict.ping}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1" dir="ltr">
                    <span className="ds-tabular font-display text-xl font-medium text-on-stage">
                      {pingDisplay}
                    </span>
                    <span className="ds-mono text-[11px] text-on-stage-3">ms</span>
                  </div>
                  <p className="ds-mono mt-0.5 text-[10px] text-on-stage-3" dir="ltr">
                    {result || liveMinPing != null
                      ? `${copy.metrics.minPing} ${(result?.minPing ?? liveMinPing ?? 0).toFixed(1)} ms`
                      : copy.metrics.medianPing}
                  </p>
                </div>

                {/* 2. Jitter */}
                <div className="ds-stage-card px-3.5 py-3">
                  <span className="block text-[11px] font-medium text-on-stage-2">
                    {copy.metrics.jitter}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1" dir="ltr">
                    <span className="ds-tabular font-display text-xl font-medium text-on-stage">
                      {jitterDisplay !== "—" ? `±${jitterDisplay}` : "—"}
                    </span>
                    {jitterDisplay !== "—" && (
                      <span className="ds-mono text-[11px] text-on-stage-3">ms</span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-on-stage-3">
                    {copy.metrics.jitterDesc}
                  </p>
                </div>

                {/* 3. Packet Loss % */}
                <div className="ds-stage-card px-3.5 py-3">
                  <span className="block text-[11px] font-medium text-on-stage-2">
                    {extra.packetLoss}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1" dir="ltr">
                    <span
                      className={`ds-tabular font-display text-xl font-medium ${
                        result == null
                          ? "text-on-stage"
                          : result.packetLoss === 0
                            ? "text-ok"
                            : result.packetLoss <= 2
                              ? "text-warn"
                              : "text-bad"
                      }`}
                    >
                      {packetLossDisplay}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-on-stage-3">
                    {extra.packetLossDesc}
                  </p>
                </div>

                {/* 4. Stability */}
                <div className="ds-stage-card px-3.5 py-3">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[11px] font-medium text-on-stage-2">
                      {copy.metrics.stability}
                    </span>
                    {stabilityInfo.score != null && (
                      <span className="ds-mono text-[10px] text-on-stage-2" dir="ltr">
                        {stabilityInfo.score}/100
                      </span>
                    )}
                  </div>
                  <div className="mt-1">
                    <span className="font-display text-lg font-medium text-on-stage truncate block">
                      {copy.stabilityRatings[stabilityInfo.rating]}
                    </span>
                  </div>
                  <p className="ds-mono mt-0.5 text-[10px] text-on-stage-3" dir="ltr">
                    {stabilityInfo.cvPercent != null
                      ? `${copy.metrics.variance} ${stabilityInfo.cvPercent.toFixed(1)}%`
                      : copy.metrics.stabilityDesc}
                  </p>
                </div>
              </div>

              {/* Separate Loaded Download vs Loaded Upload Latency Bars + Bufferbloat Grade */}
              <div className="ds-stage-card px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-on-stage-2">
                    {extra.bufferbloatTitle}
                  </span>
                  <div className="flex items-center gap-2" dir="ltr">
                    {bufferbloatDelta != null && (
                      <span className="ds-mono ds-tabular text-[11px] text-on-stage-3">
                        +{bufferbloatDelta.toFixed(0)} ms {copy.metrics.underLoad}
                      </span>
                    )}
                    <span
                      className={`ds-mono rounded-full border px-2 py-0.5 text-[11px] font-semibold ${gradeBadgeClasses(
                        bufferbloatGrade
                      )}`}
                    >
                      {bufferbloatGrade ?? "—"}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2" dir="ltr">
                  {/* Loaded Download Bar */}
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-on-stage-3">{extra.dlLoaded}</span>
                      <span className="ds-mono ds-tabular text-on-stage">
                        {loadedDownValue != null ? `${loadedDownValue.toFixed(0)} ms` : "—"}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-signal-cyan transition-[width] duration-300"
                        style={{
                          width:
                            loadedDownValue != null
                              ? `${Math.min(100, Math.max(6, (loadedDownValue / maxLatencyScale) * 100))}%`
                              : "0%",
                        }}
                      />
                    </div>
                  </div>

                  {/* Loaded Upload Bar */}
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-on-stage-3">{extra.ulLoaded}</span>
                      <span className="ds-mono ds-tabular text-on-stage">
                        {loadedUpValue != null ? `${loadedUpValue.toFixed(0)} ms` : "—"}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-signal-violet transition-[width] duration-300"
                        style={{
                          width:
                            loadedUpValue != null
                              ? `${Math.min(100, Math.max(6, (loadedUpValue / maxLatencyScale) * 100))}%`
                              : "0%",
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Real-Time Throughput Graph (ResizeObserver + Hover Crosshair) */}
              <ThroughputChart
                trace={tracePoints}
                running={running}
                activePhase={update?.phase}
                title={copy.chart.title}
                downloadLabel={dict.download}
                uploadLabel={dict.upload}
                waitingLabel={copy.chart.waiting}
              />
            </div>
          </div>

          {/* Stage Footer: Real Server/Edge & Client ISP/IP Metadata Strip */}
          <div className="mt-5 grid gap-3 border-t border-stage-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-sm border border-stage-line bg-white/[0.04] text-signal-cyan">
                <Icon name="server" size={16} />
              </span>
              <div className="min-w-0">
                <span className="block text-[0.7rem] text-on-stage-3">
                  {copy.network.server}
                </span>
                <span className="block truncate text-xs sm:text-sm font-medium text-on-stage" dir="ltr">
                  {serverDisplayText}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-sm border border-stage-line bg-white/[0.04] text-on-stage-2">
                <Icon name="globe" size={16} />
              </span>
              <div className="min-w-0">
                <span className="block text-[0.7rem] text-on-stage-3">
                  {copy.network.clientIp}
                </span>
                {clientInfo?.ip ? (
                  <Link
                    href={`${toolPath("ipLookup", locale)}?ip=${encodeURIComponent(clientInfo.ip)}`}
                    className="ds-mono block truncate text-xs sm:text-sm font-medium text-on-stage hover:text-signal-cyan transition-colors"
                    dir="ltr"
                  >
                    {clientInfo.ip}
                  </Link>
                ) : (
                  <span className="ds-mono block truncate text-xs sm:text-sm font-medium text-on-stage" dir="ltr">
                    —
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-sm border border-stage-line bg-white/[0.04] text-on-stage-2">
                <Icon name="network" size={16} />
              </span>
              <div className="min-w-0">
                <span className="block text-[0.7rem] text-on-stage-3">
                  {copy.network.isp}
                </span>
                <span className="block truncate text-xs sm:text-sm font-medium text-on-stage">
                  {clientInfo?.isp || clientInfo?.org || "—"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-sm border border-stage-line bg-white/[0.04] text-on-stage-2">
                <Icon name="map" size={16} />
              </span>
              <div className="min-w-0">
                <span className="block text-[0.7rem] text-on-stage-3">
                  {copy.network.location}
                </span>
                <span className="block truncate text-xs sm:text-sm font-medium text-on-stage">
                  {clientLocationText}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Detailed Results Panel (Revealed upon completion) */}
      {result && (
        <section className="ds-container mt-10 sm:mt-12">
          <div className="ds-card p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-5 border-b border-line pb-5">
              <div>
                <p className="ds-eyebrow mb-2.5">{copy.results.eyebrow}</p>
                <h2 className="ds-h3 text-ink">{copy.results.title}</h2>
                <p className="ds-body mt-1.5 max-w-[600px]">{copy.results.lead}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <CopyButton
                  value={summaryText}
                  label={copy.results.copyReport}
                  copiedLabel={copy.results.copied}
                  className="h-10 px-4 text-sm"
                />
                <button
                  type="button"
                  onClick={exportResultJson}
                  className="btn btn-secondary btn-sm"
                >
                  <Icon name="download" size={15} />
                  <span>{copy.results.exportJson}</span>
                </button>
                <button
                  type="button"
                  onClick={start}
                  className="btn btn-primary btn-sm"
                >
                  <Icon name="refresh" size={15} />
                  <span>{dict.restart}</span>
                </button>
              </div>
            </div>

            {/* Activity Suitability Cards */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {activities.map((act) => {
                const text = copy.results.activities[act.id];
                const ratingLabel = copy.results.ratings[act.rating];
                return (
                  <div
                    key={act.id}
                    className="rounded-md border border-line bg-surface-dim p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="grid size-10 place-items-center rounded-[12px] bg-signal-soft text-signal">
                          <Icon name={ACTIVITY_ICONS[act.id]} size={19} />
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${activityBadgeClasses(
                            act.rating
                          )}`}
                        >
                          {ratingLabel}
                        </span>
                      </div>
                      <h3 className="mt-4 font-medium text-ink">{text.title}</h3>
                      <p className="ds-caption mt-1.5">{text.desc}</p>
                    </div>

                    <div className="mt-5 border-t border-line pt-3 text-xs">
                      <div className="flex items-center justify-between text-ink-3">
                        <span>{copy.results.measuredLabel}</span>
                        <span className="ds-mono font-medium text-ink" dir="ltr">
                          {act.metric}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-ink-3">
                        <span>{copy.results.thresholdLabel}</span>
                        <span className="ds-mono text-ink-2" dir="ltr">
                          {act.threshold}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Technical Telemetry Metadata Strip */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4 text-xs text-ink-3">
              <div className="flex flex-wrap items-center gap-5">
                <span>
                  {copy.results.duration}:{" "}
                  <strong className="ds-mono font-medium text-ink" dir="ltr">
                    {result.seconds.toFixed(1)}s
                  </strong>
                </span>
                <span>
                  {copy.results.totalData}:{" "}
                  <strong className="ds-mono font-medium text-ink" dir="ltr">
                    {formatBytes(result.bytes)}
                  </strong>
                </span>
                <span>
                  {copy.results.samples}:{" "}
                  <strong className="ds-mono font-medium text-ink" dir="ltr">
                    {result.latencySamples}
                  </strong>
                </span>
                <span>
                  {extra.packetLoss}:{" "}
                  <strong className="ds-mono font-medium text-ink" dir="ltr">
                    {result.packetLoss.toFixed(1)}%
                  </strong>
                </span>
              </div>
              <span className="ds-mono text-ink-3" dir="ltr">
                {new Date(result.timestamp).toLocaleTimeString(locale, {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 4. Recent Measurements History with Delta vs Previous + JSON/CSV Export */}
      {history.length > 0 && (
        <section className="ds-container mt-8">
          <div className="ds-card p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2.5">
                <Icon name="clock" size={18} className="text-signal" />
                <h3 className="ds-h4 text-ink">{copy.history.title}</h3>
                <span className="ds-chip ds-tabular">{history.length}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={exportHistoryCsv}
                  className="btn btn-secondary btn-sm"
                >
                  <Icon name="download" size={14} />
                  <span>{extra.exportCsv}</span>
                </button>
                <button
                  type="button"
                  onClick={exportHistoryJson}
                  className="btn btn-secondary btn-sm"
                >
                  <Icon name="download" size={14} />
                  <span>{extra.exportJsonAll}</span>
                </button>
                <button
                  type="button"
                  onClick={clearHistory}
                  className="btn btn-ghost btn-sm text-ink-3 hover:text-bad"
                >
                  {copy.history.clear}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-3">
                    <th className="py-3 pe-4 text-start font-medium">{copy.history.time}</th>
                    <th className="py-3 px-4 text-start font-medium">{dict.download}</th>
                    <th className="py-3 px-4 text-start font-medium">{dict.upload}</th>
                    <th className="py-3 px-4 text-start font-medium">{dict.ping}</th>
                    <th className="py-3 px-4 text-start font-medium">{copy.metrics.jitter}</th>
                    <th className="py-3 px-4 text-start font-medium">{copy.metrics.bufferbloat}</th>
                    <th className="py-3 ps-4 text-start font-medium">{copy.network.server}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.map((item, index) => {
                    const prev = history[index + 1];
                    const dlDelta = formatDelta(item.download, prev?.download);
                    const ulDelta = formatDelta(item.upload, prev?.upload);
                    return (
                      <tr key={item.id} className="text-ink-2">
                        <td className="ds-mono py-3.5 pe-4 text-xs text-ink-3 whitespace-nowrap" dir="ltr">
                          {new Date(item.timestamp).toLocaleTimeString(locale, {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="ds-mono ds-tabular py-3.5 px-4 font-medium text-ink whitespace-nowrap" dir="ltr">
                          <span>{item.download.toFixed(1)} Mbps</span>
                          {dlDelta && (
                            <span
                              className={`ms-2 text-[11px] font-medium ${
                                dlDelta.tone === "ok"
                                  ? "text-ok"
                                  : dlDelta.tone === "bad"
                                    ? "text-bad"
                                    : "text-ink-3"
                              }`}
                            >
                              {dlDelta.text}
                            </span>
                          )}
                        </td>
                        <td className="ds-mono ds-tabular py-3.5 px-4 font-medium text-ink whitespace-nowrap" dir="ltr">
                          <span>{item.upload.toFixed(1)} Mbps</span>
                          {ulDelta && (
                            <span
                              className={`ms-2 text-[11px] font-medium ${
                                ulDelta.tone === "ok"
                                  ? "text-ok"
                                  : ulDelta.tone === "bad"
                                    ? "text-bad"
                                    : "text-ink-3"
                              }`}
                            >
                              {ulDelta.text}
                            </span>
                          )}
                        </td>
                        <td className="ds-mono ds-tabular py-3.5 px-4 whitespace-nowrap" dir="ltr">
                          {item.ping.toFixed(1)} ms
                        </td>
                        <td className="ds-mono ds-tabular py-3.5 px-4 text-ink-3 whitespace-nowrap" dir="ltr">
                          {item.jitter != null ? `±${item.jitter.toFixed(1)} ms` : "—"}
                        </td>
                        <td className="ds-mono py-3.5 px-4 text-xs whitespace-nowrap" dir="ltr">
                          {item.bufferbloatGrade ?? "—"}
                        </td>
                        <td className="py-3.5 ps-4 text-xs text-ink-3 whitespace-nowrap" dir="ltr">
                          {item.server || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* 5. Light Surface Methodology Section & Note */}
      <section className="ds-container ds-section-sm pb-0">
        <SectionHeader
          eyebrow={copy.methodology.eyebrow}
          title={copy.methodology.title}
          lead={copy.methodology.lead}
        />

        <div className="mt-10 sm:mt-12">
          <FeatureGrid
            columns={3}
            features={[
              {
                icon: "gauge",
                title: copy.methodology.items[0].title,
                body: copy.methodology.items[0].body,
              },
              {
                icon: "activity",
                title: copy.methodology.items[1].title,
                body: copy.methodology.items[1].body,
              },
              {
                icon: "shield",
                title: copy.methodology.items[2].title,
                body: copy.methodology.items[2].body,
              },
            ]}
          />
        </div>

        <Reveal className="mt-8 rounded-md border border-line bg-surface-dim px-5 py-4 flex items-center gap-3 text-sm text-ink-2">
          <Icon name="info" size={18} className="shrink-0 text-signal" />
          <p>{dict.note}</p>
        </Reveal>
      </section>
    </div>
  );
}
