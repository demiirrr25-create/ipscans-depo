import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getProductById, type HikvisionProduct } from "@/content/hikvision-catalog";
import { isLocale, type Locale } from "@/i18n/config";

export const runtime = "nodejs";

type CurrencyCode = "TRY" | "USD";

interface RawInquiryPayload {
  locale?: unknown;
  currency?: unknown;
  customer?: unknown;
  items?: unknown;
}

interface RawCustomer {
  name?: unknown;
  company?: unknown;
  email?: unknown;
  phone?: unknown;
  notes?: unknown;
}

interface RawItem {
  id?: unknown;
  quantity?: unknown;
}

interface ValidatedCustomer {
  name: string;
  company: string;
  email: string;
  phone: string;
  notes: string;
}

interface VerifiedLineItem {
  id: string;
  sku: string;
  title: string;
  quantity: number;
  unitPriceUsd: number;
  unitPriceTry: number;
  lineTotalUsd: number;
  lineTotalTry: number;
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 18;
}

function generateReferenceId(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const token = randomBytes(2).toString("hex").toUpperCase();
  return `IPS-HK-${y}${m}${d}-${token}`;
}

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 },
    );
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return NextResponse.json(
      { ok: false, error: "Request body must be an object." },
      { status: 400 },
    );
  }

  const payload = raw as RawInquiryPayload;
  const locale: Locale =
    typeof payload.locale === "string" && isLocale(payload.locale)
      ? payload.locale
      : "en";
  const currency: CurrencyCode = payload.currency === "TRY" ? "TRY" : "USD";

  if (!payload.customer || typeof payload.customer !== "object" || Array.isArray(payload.customer)) {
    return NextResponse.json(
      { ok: false, error: "Customer details are required." },
      { status: 400 },
    );
  }

  const rawCustomer = payload.customer as RawCustomer;
  const customer: ValidatedCustomer = {
    name: sanitizeText(rawCustomer.name, 120),
    company: sanitizeText(rawCustomer.company, 140),
    email: sanitizeText(rawCustomer.email, 160).toLowerCase(),
    phone: sanitizeText(rawCustomer.phone, 40),
    notes: sanitizeText(rawCustomer.notes, 1000),
  };

  if (customer.name.length < 2) {
    return NextResponse.json(
      { ok: false, field: "name", error: "Please enter your full name." },
      { status: 400 },
    );
  }
  if (!isValidEmail(customer.email)) {
    return NextResponse.json(
      { ok: false, field: "email", error: "Please enter a valid email address." },
      { status: 400 },
    );
  }
  if (!isValidPhone(customer.phone)) {
    return NextResponse.json(
      { ok: false, field: "phone", error: "Please enter a valid phone number." },
      { status: 400 },
    );
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0 || payload.items.length > 50) {
    return NextResponse.json(
      { ok: false, field: "items", error: "Quote cart must contain between 1 and 50 items." },
      { status: 400 },
    );
  }

  // Merge duplicate product IDs and resolve strictly against server catalog
  const merged = new Map<string, { product: HikvisionProduct; quantity: number }>();

  for (const entry of payload.items) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return NextResponse.json(
        { ok: false, field: "items", error: "Invalid cart item entry." },
        { status: 400 },
      );
    }
    const rawItem = entry as RawItem;
    const id = sanitizeText(rawItem.id, 80);
    const quantity = typeof rawItem.quantity === "number" ? Math.trunc(rawItem.quantity) : NaN;

    if (!id || !Number.isInteger(quantity) || quantity < 1 || quantity > 500) {
      return NextResponse.json(
        { ok: false, field: "items", error: "Item quantity must be an integer between 1 and 500." },
        { status: 400 },
      );
    }

    const product = getProductById(id);
    if (!product) {
      return NextResponse.json(
        { ok: false, field: "items", error: `Unknown catalog item: ${id}` },
        { status: 400 },
      );
    }

    const existing = merged.get(product.id);
    if (existing) {
      const nextQty = existing.quantity + quantity;
      if (nextQty > 500) {
        return NextResponse.json(
          { ok: false, field: "items", error: `Maximum quantity per SKU is 500 (${product.sku}).` },
          { status: 400 },
        );
      }
      existing.quantity = nextQty;
    } else {
      merged.set(product.id, { product, quantity });
    }
  }

  const verifiedItems: VerifiedLineItem[] = [];
  let subtotalUsd = 0;
  let subtotalTry = 0;
  let totalUnits = 0;

  for (const { product, quantity } of merged.values()) {
    const lineTotalUsd = product.priceUsd * quantity;
    const lineTotalTry = product.priceTry * quantity;
    subtotalUsd += lineTotalUsd;
    subtotalTry += lineTotalTry;
    totalUnits += quantity;

    verifiedItems.push({
      id: product.id,
      sku: product.sku,
      title: locale === "tr" ? product.title.tr : product.title.en,
      quantity,
      unitPriceUsd: product.priceUsd,
      unitPriceTry: product.priceTry,
      lineTotalUsd,
      lineTotalTry,
    });
  }

  const referenceId = generateReferenceId();
  const createdAt = new Date().toISOString();

  return NextResponse.json(
    {
      ok: true,
      referenceId,
      createdAt,
      locale,
      currency,
      totalUnits,
      subtotalUsd,
      subtotalTry,
      customer: {
        name: customer.name,
        company: customer.company,
        email: customer.email,
        phone: customer.phone,
      },
      items: verifiedItems,
    },
    {
      status: 201,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
