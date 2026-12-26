import { NextRequest, NextResponse } from "next/server";
import { Resolver } from "node:dns/promises";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DOMAIN_REGEX = /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.[A-Za-z]{2,})+$/;

type SoaRecord = {
  nsname: string;
  hostmaster: string;
  serial: number;
  refresh: number;
  retry: number;
  expire: number;
  minttl: number;
};

type CaaRecord = {
  critical: number;
  issue?: string;
  issuewild?: string;
  iodef?: string;
  contactemail?: string;
  contactphone?: string;
};

type SrvRecord = {
  name: string;
  port: number;
  priority: number;
  weight: number;
};

function formatCaa(r: CaaRecord): string {
  const tag =
    r.issue != null
      ? `issue "${r.issue}"`
      : r.issuewild != null
        ? `issuewild "${r.issuewild}"`
        : r.iodef != null
          ? `iodef "${r.iodef}"`
          : r.contactemail != null
            ? `contactemail "${r.contactemail}"`
            : r.contactphone != null
              ? `contactphone "${r.contactphone}"`
              : "";
  return `${r.critical} ${tag}`.trim();
}

export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get("domain")?.trim().toLowerCase();

  if (!domain || !DOMAIN_REGEX.test(domain)) {
    return NextResponse.json({ error: "Invalid domain" }, { status: 400 });
  }

  const startedAt = performance.now();
  const dns = new Resolver({ timeout: 2500, tries: 1 });
  const configuredServers = dns.getServers();
  const onlyLoopback =
    configuredServers.length === 0 ||
    configuredServers.every(
      (s) => s === "127.0.0.1" || s === "::1" || s.startsWith("127.")
    );
  if (onlyLoopback) {
    dns.setServers(["1.1.1.1", "8.8.8.8", "9.9.9.9"]);
  }

  async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (
        code === "ENODATA" ||
        code === "ENOTFOUND" ||
        code === "ENOTIMP" ||
        code === "ESERVFAIL" ||
        code === "EREFUSED"
      ) {
        return fallback;
      }
      throw error;
    }
  }

  async function safeOptional<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  }

  const records = await Promise.all([
    safe(() => dns.resolve4(domain, { ttl: true }), [] as { address: string; ttl: number }[]),
    safe(() => dns.resolve6(domain, { ttl: true }), [] as { address: string; ttl: number }[]),
    safe(() => dns.resolveMx(domain), [] as { exchange: string; priority: number }[]),
    safe(() => dns.resolveTxt(domain), [] as string[][]),
    safe(() => dns.resolveNs(domain), [] as string[]),
    safe(() => dns.resolveCname(domain), [] as string[]),
    safeOptional(() => dns.resolveSoa(domain), null as SoaRecord | null),
    safeOptional(() => dns.resolveCaa(domain), [] as CaaRecord[]),
    safeOptional(() => dns.resolveSrv(domain), [] as SrvRecord[]),
  ]).catch(() => null);

  if (!records) {
    return NextResponse.json(
      { error: "DNS resolver unavailable; retry later" },
      { status: 503 }
    );
  }

  const queryMs = Math.max(1, Math.round(performance.now() - startedAt));
  const [aList, aaaaList, mxRaw, txtRaw, nsList, cnameList, soaRecord, caaList, srvRaw] = records;

  const mxList = mxRaw.slice().sort((x, y) => x.priority - y.priority);
  const txtList = txtRaw.map((r) => r.join(" "));
  const soaFormatted = soaRecord
    ? [
        `${soaRecord.nsname} ${soaRecord.hostmaster} (serial ${soaRecord.serial}, refresh ${soaRecord.refresh}s, retry ${soaRecord.retry}s, expire ${soaRecord.expire}s, minTTL ${soaRecord.minttl}s)`,
      ]
    : [];
  const caaFormatted = caaList.map(formatCaa);
  const srvList = srvRaw.slice().sort((x, y) => x.priority - y.priority);
  const srvFormatted = srvList.map(
    (r) => `${r.priority} ${r.weight} ${r.port} ${r.name}`
  );

  return NextResponse.json({
    domain,
    queryMs,
    records: {
      A: aList.map((r) => r.address),
      AAAA: aaaaList.map((r) => r.address),
      MX: mxList.map((r) => `${r.priority} ${r.exchange}`),
      TXT: txtList,
      NS: nsList,
      CNAME: cnameList,
      SOA: soaFormatted,
      CAA: caaFormatted,
      SRV: srvFormatted,
    },
    details: {
      A: aList.map((r) => ({ value: r.address, ttl: r.ttl })),
      AAAA: aaaaList.map((r) => ({ value: r.address, ttl: r.ttl })),
      MX: mxList.map((r) => ({ value: r.exchange, priority: r.priority })),
      TXT: txtList.map((value) => ({ value })),
      NS: nsList.map((value) => ({ value })),
      CNAME: cnameList.map((value) => ({ value })),
      SOA: soaRecord
        ? [
            {
              value: soaFormatted[0],
              ttl: soaRecord.minttl,
            },
          ]
        : [],
      CAA: caaFormatted.map((value) => ({ value })),
      SRV: srvList.map((r) => ({
        value: `${r.name}:${r.port} (weight ${r.weight})`,
        priority: r.priority,
      })),
    },
  });
}
