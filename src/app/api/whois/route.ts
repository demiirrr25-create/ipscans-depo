import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DOMAIN_REGEX = /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.[A-Za-z]{2,})+$/;

const KNOWN_NON_RDAP_TLDS = new Set([
  "tr",
  "de",
  "eu",
  "cn",
  "ru",
  "it",
  "es",
  "be",
  "at",
  "ch",
  "dk",
  "se",
  "jp",
  "kr",
  "gr",
  "az",
]);

type RdapEvent = { eventAction: string; eventDate: string };
type RdapEntity = {
  roles?: string[];
  vcardArray?: [string, [string, object, string, string][]];
};
type RdapResponse = {
  handle?: string;
  ldhName?: string;
  events?: RdapEvent[];
  entities?: RdapEntity[];
  nameservers?: { ldhName?: string }[];
  status?: string[];
  secureDNS?: {
    delegationSigned?: boolean;
    zoneSigned?: boolean;
  };
};

function eventDate(events: RdapEvent[] | undefined, action: string) {
  return events?.find((e) => e.eventAction === action)?.eventDate ?? null;
}

function registrarName(entities: RdapEntity[] | undefined): string | null {
  const registrar = entities?.find((e) => e.roles?.includes("registrar"));
  const fn = registrar?.vcardArray?.[1]?.find((v) => v[0] === "fn");
  return (fn?.[3] as string) ?? null;
}

export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get("domain")?.trim().toLowerCase();

  if (!domain || !DOMAIN_REGEX.test(domain)) {
    return NextResponse.json({ error: "Invalid domain" }, { status: 400 });
  }

  const tld = domain.split(".").pop() ?? "";

  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: {
        Accept: "application/rdap+json",
        "User-Agent": "ipscans.com WHOIS lookup (+https://ipscans.com)",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 0 },
    });

    if (!res.ok) {
      const unsupported = KNOWN_NON_RDAP_TLDS.has(tld);
      return NextResponse.json(
        {
          error: unsupported
            ? `Public RDAP is not available for .${tld} domains`
            : "Not found",
          code: unsupported ? "rdap_unsupported" : "not_found",
          tld,
        },
        { status: 404 }
      );
    }

    const data: RdapResponse = await res.json();
    const dnssec =
      typeof data.secureDNS?.delegationSigned === "boolean"
        ? data.secureDNS.delegationSigned
        : typeof data.secureDNS?.zoneSigned === "boolean"
          ? data.secureDNS.zoneSigned
          : null;

    return NextResponse.json({
      domain,
      handle: data.handle ?? null,
      registrar: registrarName(data.entities),
      created: eventDate(data.events, "registration"),
      updated: eventDate(data.events, "last changed"),
      expires: eventDate(data.events, "expiration"),
      dnssec,
      status: data.status ?? [],
      nameservers: (data.nameservers ?? [])
        .map((n) => n.ldhName?.toLowerCase())
        .filter((n): n is string => Boolean(n)),
      raw: data,
    });
  } catch {
    const unsupported = KNOWN_NON_RDAP_TLDS.has(tld);
    if (unsupported) {
      return NextResponse.json(
        {
          error: `Public RDAP is not available for .${tld} domains`,
          code: "rdap_unsupported",
          tld,
        },
        { status: 404 }
      );
    }
    return NextResponse.json({ error: "Lookup failed" }, { status: 502 });
  }
}
