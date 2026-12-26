"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import { localeTags, type Locale } from "@/i18n/config";
import { toolPath } from "@/lib/tool-routes";
import { toolCopy } from "@/components/tools/copy";
import { Icon } from "@/components/ds/Icon";
import { CopyButton } from "@/components/ds/CopyButton";

type WhoisResult = {
  domain: string;
  handle?: string | null;
  registrar: string | null;
  created: string | null;
  updated: string | null;
  expires: string | null;
  dnssec?: boolean | null;
  status: string[];
  nameservers: string[];
  raw?: unknown;
};

type WhoisErrorState = {
  kind: "rdap_unsupported" | "not_found" | "generic";
  tld?: string;
};

const EXAMPLES = ["google.com", "cloudflare.com", "wikipedia.org", "iana.org"] as const;

const EPP_DESCRIPTIONS: Record<string, { en: string; tr: string }> = {
  clienttransferprohibited: {
    en: "Transfer locked by registrar to prevent unauthorized moves.",
    tr: "Yetkisiz transferleri önlemek için kayıt kuruluşu tarafından kilitli.",
  },
  servertransferprohibited: {
    en: "Registry-level transfer lock active.",
    tr: "Kayıt otoritesi düzeyinde transfer kilidi aktif.",
  },
  clientdeleteprohibited: {
    en: "Protected against accidental or unauthorized deletion.",
    tr: "Yanlışlıkla veya yetkisiz silinmeye karşı korumalı.",
  },
  serverdeleteprohibited: {
    en: "Registry-level deletion lock active.",
    tr: "Kayıt otoritesi düzeyinde silme kilidi aktif.",
  },
  clientupdateprohibited: {
    en: "Domain configuration updates locked by registrar.",
    tr: "Alan adı yapılandırma güncellemeleri kayıt kuruluşunca kilitli.",
  },
  serverupdateprohibited: {
    en: "Registry-level update lock active.",
    tr: "Kayıt otoritesi düzeyinde güncelleme kilidi aktif.",
  },
  clienthold: {
    en: "Domain suspended by registrar; excluded from DNS.",
    tr: "Alan adı kayıt kuruluşu tarafından askıya alınmış; DNS'te yayınlanmaz.",
  },
  serverhold: {
    en: "Domain suspended by registry; excluded from DNS.",
    tr: "Alan adı kayıt otoritesi tarafından askıya alınmış; DNS'te yayınlanmaz.",
  },
  ok: {
    en: "Active domain with no pending restrictions or operations.",
    tr: "Bekleyen kısıtlama veya işlem olmadan aktif alan adı.",
  },
  active: {
    en: "Active and operational in the DNS zone.",
    tr: "DNS bölgesinde aktif ve çalışır durumda.",
  },
  autorenewperiod: {
    en: "Recently auto-renewed within the grace period.",
    tr: "Yakın zamanda otomatik yenilenmiş ek süre döneminde.",
  },
  redemptionperiod: {
    en: "Expired and awaiting deletion unless restored.",
    tr: "Süresi dolmuş; kurtarılmazsa silinmeyi bekliyor.",
  },
  pendingdelete: {
    en: "Scheduled for permanent deletion from registry.",
    tr: "Kayıt otoritesinden kalıcı olarak silinmek üzere sırada.",
  },
};

function explainEppStatus(status: string, locale: Locale): string | null {
  const normalized = status.toLowerCase().replace(/[^a-z]/g, "");
  const entry = EPP_DESCRIPTIONS[normalized];
  if (!entry) return null;
  return locale === "tr" ? entry.tr : entry.en;
}

function cleanDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "")
    .toLowerCase();
}

function formatDate(date: string | null, locale: Locale): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return date;
  try {
    return new Intl.DateTimeFormat(localeTags[locale], {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}

function computeExpiryInfo(
  createdIso: string | null,
  expiresIso: string | null,
  locale: Locale,
  expiredLabel: string
): {
  daysRemaining: number;
  label: string;
  tone: "ok" | "warn" | "bad";
  progressPercent: number | null;
} | null {
  if (!expiresIso) return null;
  const exp = new Date(expiresIso);
  if (Number.isNaN(exp.getTime())) return null;

  const now = Date.now();
  const diffMs = exp.getTime() - now;
  const daysRemaining = Math.ceil(diffMs / 86_400_000);

  let label = expiredLabel;
  if (daysRemaining > 0) {
    try {
      const rtf = new Intl.RelativeTimeFormat(localeTags[locale], {
        numeric: "always",
        style: "long",
      });
      label = rtf.format(daysRemaining, "day");
    } catch {
      label = `${daysRemaining}d`;
    }
  }

  const tone: "ok" | "warn" | "bad" =
    daysRemaining <= 0 ? "bad" : daysRemaining <= 30 ? "warn" : "ok";

  let progressPercent: number | null = null;
  if (createdIso) {
    const cr = new Date(createdIso);
    if (!Number.isNaN(cr.getTime()) && exp.getTime() > cr.getTime()) {
      const total = exp.getTime() - cr.getTime();
      const elapsed = now - cr.getTime();
      progressPercent = Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)));
    }
  }

  return { daysRemaining, label, tone, progressPercent };
}

function syncUrlQuery(paramName: string, value: string) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.delete("q");
  if (value) {
    url.searchParams.set(paramName, value);
  } else {
    url.searchParams.delete(paramName);
  }
  window.history.replaceState(null, "", url.toString());
}

export function WhoisForm({
  dict,
  locale = "en",
}: {
  dict: Dictionary["whois"];
  locale?: Locale;
}) {
  const copy = toolCopy[locale];
  const [domain, setDomain] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const [result, setResult] = useState<WhoisResult | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<WhoisErrorState | null>(null);

  const lookup = useCallback(async (rawValue: string, updateHistory = true) => {
    const cleaned = cleanDomain(rawValue);
    if (!cleaned) return;
    setDomain(cleaned);
    setLastQuery(cleaned);
    setLoading(true);
    setError(null);
    setResult(null);
    setShowRaw(false);
    if (updateHistory) {
      syncUrlQuery("domain", cleaned);
    }
    try {
      const res = await fetch(`/api/whois?domain=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok || data.error) {
        if (data.code === "rdap_unsupported") {
          setError({ kind: "rdap_unsupported", tld: data.tld });
        } else if (res.status === 404) {
          setError({ kind: "not_found", tld: data.tld });
        } else {
          setError({ kind: "generic" });
        }
      } else {
        setResult(data);
      }
    } catch {
      setError({ kind: "generic" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const initial = (params.get("domain") ?? params.get("q") ?? "").trim();
    if (!initial) return;
    const id = window.setTimeout(() => {
      void lookup(initial, false);
    }, 0);
    return () => window.clearTimeout(id);
  }, [lookup]);

  const createdFormatted = result ? formatDate(result.created, locale) : null;
  const updatedFormatted = result ? formatDate(result.updated, locale) : null;
  const expiresFormatted = result ? formatDate(result.expires, locale) : null;
  const expiryInfo = result
    ? computeExpiryInfo(result.created, result.expires, locale, copy.whois.expired)
    : null;

  const rawJsonText = result?.raw ? JSON.stringify(result.raw, null, 2) : null;

  return (
    <div className="space-y-6">
      {/* Search Bar Card */}
      <div className="ds-card p-6 sm:p-8">
        <label htmlFor="WhoisForm-input" className="ds-label">
          {dict.fields.domain}
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookup(domain);
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-4 text-ink-3">
              <Icon name="search" size={18} />
            </span>
            <input
              id="WhoisForm-input"
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              required
              aria-invalid={error !== null}
              aria-describedby={error ? "WhoisForm-error" : undefined}
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder={dict.placeholder}
              className="ds-input ds-mono ps-11"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary sm:shrink-0"
          >
            {loading ? (
              <span className="ds-spinner" aria-hidden="true" />
            ) : (
              <Icon name="search" size={17} />
            )}
            <span>{loading ? dict.loading : dict.button}</span>
          </button>
        </form>

        {/* Example Chips */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="ds-caption me-1">{copy.examples}:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={loading}
              onClick={() => {
                setDomain(ex);
                void lookup(ex);
              }}
              className="ds-chip ds-mono cursor-pointer transition-colors hover:bg-surface-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {/* Error / ccTLD RDAP Fallback Alert */}
      {error && (
        <div
          id="WhoisForm-error"
          role="alert"
          className={`flex flex-wrap items-start justify-between gap-4 rounded-lg border p-5 sm:p-6 ${
            error.kind === "rdap_unsupported"
              ? "border-warn/30 bg-warn-soft"
              : "border-bad/25 bg-bad-soft"
          }`}
        >
          <div className="flex items-start gap-3 text-ink max-w-[640px]">
            <span
              className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${
                error.kind === "rdap_unsupported"
                  ? "bg-warn/15 text-warn"
                  : "bg-bad/15 text-bad"
              }`}
            >
              <Icon name="info" size={18} />
            </span>
            <div>
              <p className="text-[0.95rem] font-medium text-ink">
                {error.kind === "rdap_unsupported"
                  ? locale === "tr"
                    ? `.${error.tld} uzantısı için herkese açık RDAP servisi yayınlanmıyor.`
                    : `Public RDAP lookup is not published for .${error.tld} domains.`
                  : dict.error}
              </p>
              {error.kind === "rdap_unsupported" && (
                <p className="ds-caption mt-1 text-ink-2">
                  {locale === "tr"
                    ? "Bazı ülke uzantıları (örn. .tr, .de, .eu) ICANN RDAP dizininde yer almaz. Alan adının canlı NS, MX ve A kayıtlarını DNS Sorgulama aracından inceleyebilirsiniz."
                    : "Some ccTLD registries (such as .tr, .de, and .eu) do not expose public ICANN RDAP endpoints. You can inspect live nameservers and zone records via DNS Lookup instead."}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {lastQuery && (
              <Link
                href={`${toolPath("dns", locale)}?domain=${encodeURIComponent(lastQuery)}`}
                className="btn btn-primary btn-sm"
              >
                <Icon name="dns" size={14} />
                <span>{locale === "tr" ? "DNS Sorgula" : "Check DNS"}</span>
              </Link>
            )}
            {lastQuery && error.kind !== "rdap_unsupported" && (
              <button
                type="button"
                onClick={() => void lookup(lastQuery)}
                className="btn btn-secondary btn-sm"
              >
                <Icon name="refresh" size={15} />
                <span>{copy.retry}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Results & Live Status */}
      <div role="status" aria-live="polite" aria-busy={loading}>
        {loading && (
          <div className="space-y-4">
            <div className="ds-card p-6 sm:p-8">
              <div className="ds-skeleton h-4 w-28" />
              <div className="ds-skeleton mt-3 h-9 w-64 max-w-full" />
              <div className="ds-skeleton mt-6 h-2.5 w-full rounded-full" />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {[0, 1].map((col) => (
                <div key={col} className="ds-card p-6 sm:p-8 space-y-4">
                  <div className="ds-skeleton h-6 w-36" />
                  {[0, 1, 2, 3].map((row) => (
                    <div key={row} className="flex justify-between gap-4 py-2">
                      <div className="ds-skeleton h-4 w-28" />
                      <div className="ds-skeleton h-4 w-36" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && !result && !error && (
          <div className="ds-card-muted flex flex-col items-center justify-center p-10 text-center sm:p-14">
            <span className="mb-4 grid size-12 place-items-center rounded-[14px] bg-signal-soft text-signal">
              <Icon name="search" size={22} />
            </span>
            <h2 className="ds-h4 text-ink">{copy.emptyTitle}</h2>
            <p className="ds-body mt-2 max-w-[440px]">{copy.emptyBody}</p>
          </div>
        )}

        {!loading && result && (
          <div className="space-y-4">
            {/* Primary Domain & Expiry Card */}
            <div className="ds-card p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="ds-caption">{dict.fields.domain}</span>
                    {result.dnssec != null && (
                      <span
                        className={`ds-mono inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          result.dnssec
                            ? "bg-ok-soft text-ok"
                            : "bg-surface-2 text-ink-3"
                        }`}
                      >
                        <Icon name="shield" size={11} />
                        <span>
                          DNSSEC:{" "}
                          {result.dnssec
                            ? locale === "tr"
                              ? "İmzalı"
                              : "Signed"
                            : locale === "tr"
                              ? "İmzasız"
                              : "Unsigned"}
                        </span>
                      </span>
                    )}
                  </div>
                  <Link
                    href={`${toolPath("dns", locale)}?domain=${encodeURIComponent(result.domain)}`}
                    className="ds-h2 ds-mono mt-1 inline-flex items-center gap-2 break-all text-ink hover:text-signal transition-colors"
                  >
                    <span>{result.domain}</span>
                    <Icon name="arrowUpRight" size={20} className="shrink-0 text-signal" />
                  </Link>
                  {result.registrar && (
                    <p className="ds-body mt-1.5 text-ink-2">{result.registrar}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {expiryInfo ? (
                    <span
                      className={`inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-xs font-medium ${
                        expiryInfo.tone === "ok"
                          ? "bg-ok-soft text-ok"
                          : expiryInfo.tone === "warn"
                            ? "bg-warn-soft text-warn"
                            : "bg-bad-soft text-bad"
                      }`}
                    >
                      <Icon name="clock" size={14} />
                      <span>
                        {copy.whois.remaining}: {expiryInfo.label}
                      </span>
                    </span>
                  ) : (
                    <span className="ds-chip">{copy.whois.unknownExpiry}</span>
                  )}
                  <Link
                    href={`${toolPath("dns", locale)}?domain=${encodeURIComponent(result.domain)}`}
                    className="btn btn-secondary btn-sm"
                  >
                    <Icon name="dns" size={14} />
                    <span>DNS</span>
                  </Link>
                  <CopyButton
                    value={result.domain}
                    label={copy.copy}
                    copiedLabel={copy.copied}
                  />
                </div>
              </div>

              {/* Registration Term Progress Bar */}
              {expiryInfo && expiryInfo.progressPercent != null && (
                <div className="mt-6 border-t border-line pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
                    <span>
                      {dict.fields.created}:{" "}
                      <strong className="font-medium text-ink">
                        {createdFormatted ?? "—"}
                      </strong>
                    </span>
                    <span className="ds-mono">{copy.whois.term}</span>
                    <span>
                      {dict.fields.expires}:{" "}
                      <strong className="font-medium text-ink">
                        {expiresFormatted ?? "—"}
                      </strong>
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-2">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        expiryInfo.tone === "ok"
                          ? "bg-signal"
                          : expiryInfo.tone === "warn"
                            ? "bg-warn"
                            : "bg-bad"
                      }`}
                      style={{ width: `${expiryInfo.progressPercent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Details & Nameservers/Status Grid */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="ds-card p-6 sm:p-8">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-[11px] bg-signal-soft text-signal">
                    <Icon name="clock" size={18} />
                  </span>
                  <h2 className="ds-h4 text-ink">{copy.whois.term}</h2>
                </div>
                <dl className="mt-5">
                  <div className="ds-kv">
                    <dt>{dict.fields.domain}</dt>
                    <dd className="ds-mono">{result.domain}</dd>
                  </div>
                  <div className="ds-kv">
                    <dt>{dict.fields.registrar}</dt>
                    <dd>{result.registrar || "—"}</dd>
                  </div>
                  <div className="ds-kv">
                    <dt>{dict.fields.created}</dt>
                    <dd className="ds-tabular">{createdFormatted || "—"}</dd>
                  </div>
                  <div className="ds-kv">
                    <dt>{dict.fields.updated}</dt>
                    <dd className="ds-tabular">{updatedFormatted || "—"}</dd>
                  </div>
                  <div className="ds-kv">
                    <dt>{dict.fields.expires}</dt>
                    <dd className="ds-tabular">
                      {expiresFormatted || copy.whois.unknownExpiry}
                    </dd>
                  </div>
                  {expiryInfo && (
                    <div className="ds-kv">
                      <dt>{copy.whois.remaining}</dt>
                      <dd className="ds-tabular">{expiryInfo.label}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="ds-card flex flex-col justify-between gap-6 p-6 sm:p-8">
                {/* Nameservers */}
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-[11px] bg-signal-soft text-signal">
                        <Icon name="server" size={18} />
                      </span>
                      <h2 className="ds-h4 text-ink">{dict.fields.nameservers}</h2>
                    </div>
                    <span className="ds-chip ds-mono ds-tabular">
                      {result.nameservers.length}
                    </span>
                  </div>

                  {result.nameservers.length > 0 ? (
                    <ul className="mt-5 divide-y divide-line">
                      {result.nameservers.map((ns) => (
                        <li
                          key={ns}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <code className="ds-mono break-all text-sm font-medium text-ink">
                            {ns}
                          </code>
                          <CopyButton
                            value={ns}
                            label={copy.copy}
                            copiedLabel={copy.copied}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="ds-body mt-4 text-ink-3">—</p>
                  )}
                </div>

                {/* Status Codes with Human-Readable EPP Explanations */}
                <div className="border-t border-line pt-5">
                  <p className="ds-caption mb-3 font-medium text-ink-2">
                    {dict.fields.status}
                  </p>
                  {result.status.length > 0 ? (
                    <ul className="space-y-2">
                      {result.status.map((st) => {
                        const desc = explainEppStatus(st, locale);
                        return (
                          <li
                            key={st}
                            className="rounded-md border border-line bg-surface-dim px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <Icon name="shield" size={13} className="text-signal shrink-0" />
                              <code className="ds-mono text-xs font-semibold text-ink">
                                {st}
                              </code>
                            </div>
                            {desc && (
                              <p className="mt-1 text-xs text-ink-3 ps-5">{desc}</p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="ds-caption">—</p>
                  )}
                </div>
              </div>
            </div>

            {/* Collapsible Raw RDAP JSON Viewer */}
            {rawJsonText && (
              <div className="ds-card p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    aria-expanded={showRaw}
                    onClick={() => setShowRaw((prev) => !prev)}
                    className="inline-flex items-center gap-2 text-sm font-medium text-ink hover:text-signal transition-colors cursor-pointer"
                  >
                    <Icon
                      name="chevronRight"
                      size={16}
                      className={`transition-transform duration-200 ${
                        showRaw ? "rotate-90" : ""
                      }`}
                    />
                    <span>
                      {locale === "tr" ? "Ham RDAP JSON Verisi" : "Raw RDAP JSON"}
                    </span>
                  </button>
                  <CopyButton
                    value={rawJsonText}
                    label={locale === "tr" ? "JSON Kopyala" : "Copy JSON"}
                    copiedLabel={copy.copied}
                  />
                </div>

                {showRaw && (
                  <pre className="ds-mono mt-4 max-h-96 overflow-auto rounded-md border border-line bg-surface-dim p-4 text-xs leading-relaxed text-ink-2">
                    {rawJsonText}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
