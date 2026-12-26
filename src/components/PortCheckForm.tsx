"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { toolPath } from "@/lib/tool-routes";
import { toolCopy } from "@/components/tools/copy";
import { Icon } from "@/components/ds/Icon";
import { CopyButton } from "@/components/ds/CopyButton";

type PortEntry = {
  port: number;
  name: string;
  open: boolean;
  latencyMs?: number;
};

type PortResult = {
  engine?: string;
  host: string;
  ip: string;
  ports: PortEntry[];
};

const EXAMPLES = ["example.com", "cloudflare.com", "1.1.1.1", "8.8.8.8"] as const;

const DEFAULT_PORTS: { port: number; name: string }[] = [
  { port: 21, name: "FTP" },
  { port: 22, name: "SSH" },
  { port: 25, name: "SMTP" },
  { port: 53, name: "DNS" },
  { port: 80, name: "HTTP" },
  { port: 110, name: "POP3" },
  { port: 143, name: "IMAP" },
  { port: 443, name: "HTTPS" },
  { port: 554, name: "RTSP" },
  { port: 3306, name: "MySQL" },
  { port: 3389, name: "RDP" },
  { port: 5432, name: "PostgreSQL" },
  { port: 8000, name: "Hikvision-SDK" },
  { port: 8080, name: "HTTP-alt" },
  { port: 8899, name: "ONVIF" },
  { port: 37777, name: "Dahua-DVRIP" },
];

type PresetId = "common" | "web" | "mail" | "database" | "cctv";

const PORT_PRESETS: { id: PresetId; labelEn: string; labelTr: string; ports: string }[] = [
  { id: "common", labelEn: "Common (16)", labelTr: "Standart (16)", ports: "" },
  { id: "web", labelEn: "Web", labelTr: "Web", ports: "80,443,8080,8443,3000" },
  { id: "mail", labelEn: "Mail", labelTr: "E-posta", ports: "25,110,143,465,587,993,995" },
  { id: "database", labelEn: "Database", labelTr: "Veritabanı", ports: "3306,5432,6379,27017,1433" },
  { id: "cctv", labelEn: "CCTV / Hikvision / ONVIF", labelTr: "CCTV / Hikvision / ONVIF", ports: "80,443,554,8000,8080,8899,37777" },
];

function cleanHost(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "")
    .toLowerCase();
}

function parsePreviewPorts(raw: string): { port: number; name: string }[] {
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_PORTS;
  const known = new Map(DEFAULT_PORTS.map((p) => [p.port, p.name]));
  const seen = new Set<number>();
  const out: { port: number; name: string }[] = [];
  for (const tok of trimmed.split(/[\s,;]+/)) {
    if (!/^\d{1,5}$/.test(tok)) continue;
    const n = Number(tok);
    if (n >= 1 && n <= 65535 && !seen.has(n)) {
      seen.add(n);
      out.push({ port: n, name: known.get(n) ?? "Custom" });
      if (out.length >= 24) break;
    }
  }
  return out.length > 0 ? out : DEFAULT_PORTS;
}

function syncUrlQuery(host: string, ports: string) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.delete("q");
  if (host) {
    url.searchParams.set("host", host);
  } else {
    url.searchParams.delete("host");
  }
  if (ports.trim()) {
    url.searchParams.set("ports", ports.trim());
  } else {
    url.searchParams.delete("ports");
  }
  window.history.replaceState(null, "", url.toString());
}

export function PortCheckForm({
  dict,
  locale,
}: {
  dict: Dictionary["ports"];
  locale: Locale;
}) {
  const copy = toolCopy[locale];
  const [host, setHost] = useState("");
  const [customPorts, setCustomPorts] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const [result, setResult] = useState<PortResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [progressCount, setProgressCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const activeProbeList = useMemo(
    () => parsePreviewPorts(customPorts),
    [customPorts]
  );

  useEffect(() => {
    if (!loading) return;
    const timer = setInterval(() => {
      setProgressCount((prev) =>
        prev < activeProbeList.length ? prev + 1 : prev
      );
    }, 100);
    return () => clearInterval(timer);
  }, [loading, activeProbeList.length]);

  const check = useCallback(
    async (rawValue: string, rawPorts: string, updateHistory = true) => {
      const cleaned = cleanHost(rawValue);
      if (!cleaned) return;
      setHost(cleaned);
      setLastQuery(cleaned);
      setProgressCount(1);
      setLoading(true);
      setError(null);
      setResult(null);
      if (updateHistory) {
        syncUrlQuery(cleaned, rawPorts);
      }
      try {
        const params = new URLSearchParams({ host: cleaned });
        if (rawPorts.trim()) {
          params.set("ports", rawPorts.trim());
        }
        const res = await fetch(`/api/ports?${params.toString()}`);
        const data = await res.json();
        if (!res.ok || data.error) {
          setError(res.status === 403 ? copy.ports.privateTarget : dict.error);
        } else {
          setResult(data);
        }
      } catch {
        setError(dict.error);
      } finally {
        setLoading(false);
      }
    },
    [copy.ports.privateTarget, dict.error]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const initialHost = (params.get("host") ?? params.get("q") ?? "").trim();
    const initialPorts = (params.get("ports") ?? "").trim();
    if (!initialHost && !initialPorts) return;
    const id = window.setTimeout(() => {
      if (initialPorts) setCustomPorts(initialPorts);
      if (initialHost) {
        void check(initialHost, initialPorts, false);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [check]);

  const openCount = result ? result.ports.filter((p) => p.open).length : 0;
  const closedCount = result ? result.ports.length - openCount : 0;

  return (
    <div className="space-y-6">
      {/* Search Bar, Custom Ports & Presets Card */}
      <div className="ds-card p-6 sm:p-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void check(host, customPorts);
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 lg:grid-cols-[1.35fr_1fr_auto] lg:items-end">
            <div>
              <label htmlFor="PortCheckForm-input" className="ds-label">
                {copy.ports.inputLabel}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-4 text-ink-3">
                  <Icon name="plug" size={18} />
                </span>
                <input
                  id="PortCheckForm-input"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="off"
                  required
                  aria-invalid={error !== null}
                  aria-describedby={error ? "PortCheckForm-error" : undefined}
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder={dict.placeholder}
                  className="ds-input ds-mono ps-11"
                />
              </div>
            </div>

            <div>
              <label htmlFor="PortCheckForm-ports" className="ds-label">
                {locale === "tr" ? "Özel Portlar (isteğe bağlı)" : "Custom Ports (optional)"}
              </label>
              <input
                id="PortCheckForm-ports"
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
                value={customPorts}
                onChange={(e) => setCustomPorts(e.target.value)}
                placeholder="80, 443, 8000, 8443"
                className="ds-input ds-mono"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary lg:h-[56px]"
            >
              {loading ? (
                <span className="ds-spinner" aria-hidden="true" />
              ) : (
                <Icon name="search" size={17} />
              )}
              <span>{loading ? dict.loading : dict.button}</span>
            </button>
          </div>
        </form>

        {/* Quick Port Preset Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="ds-caption me-1">
            {locale === "tr" ? "Port Profilleri:" : "Presets:"}
          </span>
          {PORT_PRESETS.map((preset) => {
            const isSelected = customPorts.trim() === preset.ports;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={loading}
                onClick={() => {
                  setCustomPorts(preset.ports);
                  if (host.trim()) {
                    void check(host, preset.ports);
                  }
                }}
                className={`ds-chip cursor-pointer transition-colors disabled:opacity-50 ${
                  isSelected
                    ? "!bg-ink !text-surface !border-transparent"
                    : "hover:bg-surface-3 hover:text-ink"
                }`}
              >
                {locale === "tr" ? preset.labelTr : preset.labelEn}
              </button>
            );
          })}
        </div>

        {/* Example Hosts */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="ds-caption me-1">{copy.examples}:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={loading}
              onClick={() => {
                setHost(ex);
                void check(ex, customPorts);
              }}
              className="ds-chip ds-mono cursor-pointer transition-colors hover:bg-surface-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>

        {/* Disclaimer & Scope Note */}
        <div className="mt-5 flex flex-col gap-1.5 rounded-md border border-line bg-surface-dim p-4 text-xs leading-relaxed text-ink-2">
          <div className="flex items-start gap-2.5 font-medium text-ink">
            <Icon name="shield" size={16} className="mt-0.5 shrink-0 text-signal" />
            <span>{dict.disclaimer}</span>
          </div>
          <p className="ps-6 text-ink-3">{copy.ports.note}</p>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div
          id="PortCheckForm-error"
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-bad/25 bg-bad-soft p-5 sm:p-6"
        >
          <div className="flex items-center gap-3 text-ink">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-bad/15 text-bad">
              <Icon name="info" size={18} />
            </span>
            <p className="text-[0.95rem] font-medium text-ink">{error}</p>
          </div>
          {lastQuery && (
            <button
              type="button"
              onClick={() => void check(lastQuery, customPorts)}
              className="btn btn-secondary btn-sm"
            >
              <Icon name="refresh" size={15} />
              <span>{copy.retry}</span>
            </button>
          )}
        </div>
      )}

      {/* Results & Live Progress */}
      <div role="status" aria-live="polite" aria-busy={loading}>
        {loading && (
          <div className="ds-card p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="ds-spinner text-signal" aria-hidden="true" />
                <div>
                  <p className="font-medium text-ink">
                    {copy.ports.checking}{" "}
                    <code className="ds-mono text-signal">{lastQuery}</code>
                  </p>
                  <p className="ds-caption mt-0.5">{dict.loading}</p>
                </div>
              </div>
              <span className="ds-chip ds-mono ds-tabular">
                {progressCount} / {activeProbeList.length}
              </span>
            </div>

            <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-signal transition-all duration-150"
                style={{
                  width: `${Math.round((progressCount / activeProbeList.length) * 100)}%`,
                }}
              />
            </div>

            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {activeProbeList.map((p, idx) => {
                const active = idx < progressCount;
                return (
                  <div
                    key={p.port}
                    className={`flex items-center justify-between rounded-md border px-4 py-3 transition-colors ${
                      active
                        ? "border-signal/25 bg-signal-soft/35"
                        : "border-line bg-surface-dim opacity-60"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`size-2 rounded-full ${
                          active ? "bg-signal" : "bg-ink-4"
                        }`}
                      />
                      <span className="ds-mono ds-tabular font-semibold text-ink">
                        {p.port}
                      </span>
                      <span className="text-sm text-ink-3">{p.name}</span>
                    </div>
                    <div className="ds-skeleton h-5 w-16 rounded-full" />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!loading && !result && !error && (
          <div className="ds-card-muted flex flex-col items-center justify-center p-10 text-center sm:p-14">
            <span className="mb-4 grid size-12 place-items-center rounded-[14px] bg-signal-soft text-signal">
              <Icon name="plug" size={22} />
            </span>
            <h2 className="ds-h4 text-ink">{copy.emptyTitle}</h2>
            <p className="ds-body mt-2 max-w-[440px]">{copy.emptyBody}</p>
          </div>
        )}

        {!loading && result && (
          <div className="space-y-4">
            {/* Primary Answer Header */}
            <div className="ds-card p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="ds-caption">{copy.ports.inputLabel}</span>
                    {result.engine && (
                      <span className="ds-chip ds-mono text-[11px]">
                        {result.engine}
                      </span>
                    )}
                  </div>
                  <p className="ds-h2 ds-mono mt-1 break-all text-ink">
                    {result.host}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="ds-caption">{copy.ports.resolved}:</span>
                    <Link
                      href={`${toolPath("ipLookup", locale)}?ip=${encodeURIComponent(result.ip)}`}
                      className="ds-mono inline-flex items-center gap-1 text-sm font-medium text-signal hover:underline"
                    >
                      <span>{result.ip}</span>
                      <Icon name="arrowUpRight" size={13} />
                    </Link>
                    <CopyButton
                      value={result.ip}
                      label={copy.copy}
                      copiedLabel={copy.copied}
                    />
                    <CopyButton
                      value={JSON.stringify(result, null, 2)}
                      label="JSON"
                      copiedLabel={copy.copied}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="rounded-md border border-line bg-surface-dim px-3.5 py-2 text-end">
                    <span className="ds-caption block">{copy.ports.checked}</span>
                    <span className="ds-mono ds-tabular text-base font-semibold text-ink">
                      {result.ports.length}
                    </span>
                  </div>
                  <div className="rounded-md border border-line bg-surface-dim px-3.5 py-2 text-end">
                    <span className="ds-caption block">{copy.ports.openPorts}</span>
                    <span
                      className={`ds-mono ds-tabular text-base font-semibold ${
                        openCount > 0 ? "text-ok" : "text-ink"
                      }`}
                    >
                      {openCount}
                    </span>
                  </div>
                  <div className="rounded-md border border-line bg-surface-dim px-3.5 py-2 text-end">
                    <span className="ds-caption block">{copy.ports.noReply}</span>
                    <span className="ds-mono ds-tabular text-base font-semibold text-ink-2">
                      {closedCount}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Per-Port Result Rows — Open in OK green, Closed/Filtered in calm muted slate */}
            <div className="ds-card p-6 sm:p-8">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {result.ports.map((p) => (
                  <div
                    key={p.port}
                    className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3.5 transition-colors ${
                      p.open
                        ? "border-ok/30 bg-ok-soft/45"
                        : "border-line bg-surface-dim/65"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`size-2.5 shrink-0 rounded-full ${
                          p.open ? "bg-ok" : "bg-ink-4/70"
                        }`}
                      />
                      <span className="ds-mono ds-tabular text-base font-semibold text-ink">
                        {p.port}
                      </span>
                      <span className="ds-mono text-xs text-ink-3">/TCP</span>
                      <span className="truncate text-sm font-medium text-ink-2">
                        {p.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {p.latencyMs != null && p.latencyMs > 0 && (
                        <span className="ds-mono ds-tabular text-xs text-ink-3">
                          {p.latencyMs} ms
                        </span>
                      )}
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                          p.open
                            ? "bg-ok-soft text-ok"
                            : "bg-surface-2 text-ink-3 border border-line"
                        }`}
                      >
                        {p.open ? (
                          <>
                            <Icon name="check" size={13} />
                            <span>{dict.open}</span>
                          </>
                        ) : (
                          <span>{copy.ports.noReply}</span>
                        )}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tasteful Cross-Sell to Hardware/Security Shop */}
            {result.ports.some((p) => p.open) && (
              <div className="ds-card-muted flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
                <div className="flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-[13px] bg-signal-soft text-signal">
                    <Icon name="shield" size={20} />
                  </span>
                  <div>
                    <h3 className="ds-h4 text-ink">{dict.crossSell.title}</h3>
                    <p className="ds-body mt-1.5 max-w-[600px]">
                      {dict.crossSell.body}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/${locale}/shop`}
                  className="btn btn-secondary shrink-0 self-start sm:self-center"
                >
                  <span>{dict.crossSell.cta}</span>
                  <Icon
                    name="arrowRight"
                    size={16}
                    className="btn-arrow rtl-flip"
                  />
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
