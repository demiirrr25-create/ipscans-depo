import { NextRequest, NextResponse } from "next/server";
import net from "node:net";
import { promises as dns } from "node:dns";
import { isPublicTarget } from "@/lib/public-target";
import { runRustPortScan } from "@/lib/rust-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOST_REGEX =
  /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.[A-Za-z0-9-]{1,63})*$|^(\d{1,3}\.){3}\d{1,3}$/;

const MAX_CUSTOM_PORTS = 24;

const KNOWN_PORT_NAMES: Record<number, string> = {
  21: "FTP",
  22: "SSH",
  23: "Telnet",
  25: "SMTP",
  53: "DNS",
  80: "HTTP",
  110: "POP3",
  143: "IMAP",
  443: "HTTPS",
  465: "SMTPS",
  554: "RTSP",
  587: "Submission",
  993: "IMAPS",
  995: "POP3S",
  1433: "MSSQL",
  3000: "Dev-HTTP",
  3306: "MySQL",
  3389: "RDP",
  5432: "PostgreSQL",
  6379: "Redis",
  8000: "Hikvision-SDK",
  8080: "HTTP-alt",
  8443: "HTTPS-alt",
  8899: "ONVIF",
  27017: "MongoDB",
  37777: "Dahua-DVRIP",
};

const COMMON_PORTS: { port: number; name: string }[] = [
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

function parseCustomPorts(raw: string | null): { port: number; name: string }[] | null {
  if (!raw || !raw.trim()) return null;
  const tokens = raw.split(/[\s,;]+/).filter(Boolean);
  const seen = new Set<number>();
  const parsed: { port: number; name: string }[] = [];

  for (const token of tokens) {
    if (!/^\d{1,5}$/.test(token)) continue;
    const num = Number(token);
    if (!Number.isInteger(num) || num < 1 || num > 65535 || seen.has(num)) {
      continue;
    }
    seen.add(num);
    parsed.push({
      port: num,
      name: KNOWN_PORT_NAMES[num] ?? "Custom",
    });
    if (parsed.length >= MAX_CUSTOM_PORTS) break;
  }

  return parsed.length > 0 ? parsed : null;
}

function checkPort(
  host: string,
  port: number,
  timeout = 1500
): Promise<{ open: boolean; latencyMs: number }> {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    const socket = new net.Socket();
    let settled = false;
    const done = (open: boolean) => {
      if (settled) return;
      settled = true;
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
      socket.destroy();
      resolve({ open, latencyMs });
    };
    socket.setTimeout(timeout);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
    socket.connect(port, host);
  });
}

export async function GET(request: NextRequest) {
  const host = request.nextUrl.searchParams.get("host")?.trim().toLowerCase();
  const customPortsRaw = request.nextUrl.searchParams.get("ports");

  if (!host || host.length > 253 || !HOST_REGEX.test(host)) {
    return NextResponse.json({ error: "Invalid host" }, { status: 400 });
  }

  const targetPorts = parseCustomPorts(customPortsRaw) ?? COMMON_PORTS;

  let ip = host;
  if (!net.isIP(host)) {
    try {
      const { address } = await dns.lookup(host);
      ip = address;
    } catch {
      return NextResponse.json({ error: "Host not found" }, { status: 404 });
    }
  }

  if (!isPublicTarget(ip)) {
    return NextResponse.json(
      { error: "Private/internal targets are not allowed" },
      { status: 403 }
    );
  }

  const rustScan = await runRustPortScan(
    ip,
    targetPorts.map((p) => p.port)
  );

  if (rustScan) {
    const results = targetPorts.map((p) => {
      const match = rustScan.find((r) => r.port === p.port);
      return {
        ...p,
        open: match ? match.status === "open" : false,
        latencyMs: match?.latencyMs ?? 0,
      };
    });
    return NextResponse.json({
      engine: "ipscans-rust-core/3.0",
      host,
      ip,
      ports: results,
    });
  }

  const results = await Promise.all(
    targetPorts.map(async (p) => {
      const probe = await checkPort(ip, p.port);
      return {
        ...p,
        open: probe.open,
        latencyMs: probe.latencyMs,
      };
    })
  );

  return NextResponse.json({
    engine: "node-tcp-probe/1.0",
    host,
    ip,
    ports: results,
  });
}
