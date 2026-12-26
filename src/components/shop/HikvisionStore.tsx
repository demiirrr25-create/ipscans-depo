"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Icon } from "@/components/ds/Icon";
import {
  formatHardwarePrice,
  hikvisionCatalog,
  hikvisionCategories,
  ipScansAppMeta,
  localizedField,
  type HikvisionCategory,
  type HikvisionProduct,
} from "@/content/hikvision-catalog";
import type { Locale } from "@/i18n/config";
import { ProductVisual } from "./ProductVisual";

type CurrencyCode = "TRY" | "USD";
type SortKey = "featured" | "price-asc" | "price-desc";
type CategoryFilter = "all" | HikvisionCategory;

interface CartItem {
  productId: string;
  quantity: number;
}

interface QuoteSubmissionResult {
  referenceId: string;
  createdAt: string;
  currency: CurrencyCode;
  totalUnits: number;
  subtotalUsd: number;
  subtotalTry: number;
  customer: {
    name: string;
    company: string;
    email: string;
    phone: string;
  };
  items: {
    id: string;
    sku: string;
    title: string;
    quantity: number;
    unitPriceUsd: number;
    unitPriceTry: number;
    lineTotalUsd: number;
    lineTotalTry: number;
  }[];
}

interface InquiryApiResponse {
  ok: boolean;
  error?: string;
  referenceId?: string;
  createdAt?: string;
  currency?: CurrencyCode;
  totalUnits?: number;
  subtotalUsd?: number;
  subtotalTry?: number;
  customer?: QuoteSubmissionResult["customer"];
  items?: QuoteSubmissionResult["items"];
}

export function HikvisionStore({ locale }: { locale: Locale }) {
  const isTr = locale === "tr";
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("featured");
  const [currency, setCurrency] = useState<CurrencyCode>(isTr ? "TRY" : "USD");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [specProduct, setSpecProduct] = useState<HikvisionProduct | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  // Quote inquiry form state
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [quoteResult, setQuoteResult] = useState<QuoteSubmissionResult | null>(null);

  const t = useMemo(
    () => ({
      synergyBadge: isTr ? "IPScans × Hikvision Donanım Ekosistemi" : "IPScans × Hikvision Hardware Ecosystem",
      synergyTitle: isTr
        ? "IPScans yazılımlarıyla önceden test edilmiş kurumsal Hikvision donanımları"
        : "Enterprise Hikvision hardware pre-verified with the IPScans software stack",
      synergyDesc: isTr
        ? "Her kamera, NVR, PoE switch ve interkom modeli ONVIF/ISAPI keşfi, Port 8000 SDK uyumluluğu ve düşük gecikmeli RTSP akışı için doğrulandı."
        : "Every camera, NVR, PoE switch, and intercom is verified for ONVIF/ISAPI discovery, Port 8000 SDK telemetry, and low-latency RTSP streaming.",
      pillars: isTr
        ? [
            { title: "ONVIF & ISAPI Otomatik Keşif", desc: "IPscans+ ile saniyeler içinde IP, MAC ve Port 8000 envanteri." },
            { title: "LPR Pro ANPR Doğrulaması", desc: "DeepinView kameralar bariyer röle tetikleme ve gece far filtresi için test edildi." },
            { title: "Cortex Yerel AI Akışı", desc: "4K ColorVu ve 32 kanallı NVR modelleri yerel yapay zekâ kurallarına hazır." },
            { title: "Sentinel Güvenlik Duvarı", desc: "VLAN izolasyonu ve hedefe özel Windows firewall kurallarıyla uyumlu." },
          ]
        : [
            { title: "ONVIF & ISAPI Auto-Discovery", desc: "Instant IP, MAC, and Port 8000 inventory inside IPscans+." },
            { title: "LPR Pro ANPR Verified", desc: "DeepinView optics pre-calibrated for barrier relay triggers & night HLC." },
            { title: "Cortex Local AI Ready", desc: "4K ColorVu and 32-Ch enterprise NVRs tested for local visual rules." },
            { title: "Sentinel Firewall Hardening", desc: "Clean VLAN segmentation paired with target-specific Windows firewall rules." },
          ],
      allCategories: isTr ? "Tüm Ürünler" : "All Hardware",
      searchPlaceholder: isTr
        ? "Model kodu (DS-2CD...), seri (ColorVu, ANPR) veya özellik ara..."
        : "Search by SKU (DS-2CD...), series (ColorVu, ANPR), or feature...",
      clearSearch: isTr ? "Aramayı temizle" : "Clear search",
      sortLabel: isTr ? "Sırala" : "Sort",
      sortFeatured: isTr ? "Öne Çıkanlar" : "Featured",
      sortPriceAsc: isTr ? "Fiyat: Artan" : "Price: Low to High",
      sortPriceDesc: isTr ? "Fiyat: Azalan" : "Price: High to Low",
      inStock: isTr ? "Stokta" : "In Stock",
      specsBtn: isTr ? "Teknik Detay" : "Specs",
      addToQuote: isTr ? "Teklife Ekle" : "Add to Quote",
      inQuote: isTr ? "Sepette" : "In Quote",
      quoteCart: isTr ? "Teklif Sepeti" : "Quote Cart",
      itemsCount: (n: number) => (isTr ? `${n} ürün` : `${n} ${n === 1 ? "unit" : "units"}`),
      resultsCount: (n: number) => (isTr ? `${n} donanım listeleniyor` : `Showing ${n} hardware models`),
      emptyTitle: isTr ? "Eşleşen donanım bulunamadı" : "No matching hardware found",
      emptyDesc: isTr
        ? "Farklı bir Hikvision model kodu veya kategori seçerek aramanızı genişletin."
        : "Try another Hikvision SKU, series name, or reset your active filters.",
      resetFilters: isTr ? "Filtreleri Sıfırla" : "Reset Filters",
      compatibleWith: isTr ? "Uyumlu IPScans Uygulamaları" : "Verified IPScans Apps",
      datasheetTitle: isTr ? "Teknik Veri Sayfası" : "Technical Datasheet",
      highlightsTitle: isTr ? "Öne Çıkan Özellikler" : "Key Engineering Highlights",
      specLabels: isTr
        ? {
            sku: "Model Kodu (SKU)",
            series: "Seri",
            resolution: "Çözünürlük / Kanal",
            lens: "Lens / Portlar",
            weather: "Koruma / Kasa",
            poe: "PoE / Besleme",
            protocols: "Protokoller & SDK",
            ai: "Yapay Zekâ / Analitik",
            storage: "Depolama / Bant Genişliği",
            power: "Güç Tüketimi",
            temp: "Çalışma Sıcaklığı",
          }
        : {
            sku: "Model SKU",
            series: "Series",
            resolution: "Resolution / Channels",
            lens: "Lens / Interfaces",
            weather: "Ingress / Chassis",
            poe: "PoE Standard",
            protocols: "Protocols & SDK",
            ai: "AI & Analytics",
            storage: "Storage / Throughput",
            power: "Power Draw",
            temp: "Operating Temp",
          },
      close: isTr ? "Kapat" : "Close",
      cartEmptyTitle: isTr ? "Teklif sepetiniz boş" : "Your quote cart is empty",
      cartEmptyDesc: isTr
        ? "Projeniz için Hikvision kamera, NVR veya PoE switch ekleyerek anında kurumsal teklif oluşturun."
        : "Add Hikvision cameras, NVRs, or PoE switches to generate an instant project quote.",
      browseHardware: isTr ? "Ürünlere Göz At" : "Browse Hardware",
      subtotal: isTr ? "Tahmini Ara Toplam" : "Estimated Subtotal",
      vatNote: isTr
        ? "KDV hariç liste fiyatlarıdır. Proje bazlı adetli alımlarda özel bayi iskontosu uygulanır."
        : "List pricing excl. tax. Volume project discounts apply for multi-unit deployments.",
      copySummary: isTr ? "Teklif Özetini Kopyala" : "Copy Quote Summary",
      copied: isTr ? "Kopyalandı" : "Copied",
      remove: isTr ? "Kaldır" : "Remove",
      formTitle: isTr ? "Sipariş & Teklif Talebi" : "Request Official Quote",
      formSubtitle: isTr
        ? "Mühendislik ekibimiz stok, proje iskontosu ve IPScans entegrasyon planıyla dönüş yapar."
        : "Our engineering team responds with stock allocation, volume pricing, and IPScans deployment notes.",
      nameLabel: isTr ? "Ad Soyad *" : "Full Name *",
      namePlaceholder: isTr ? "Örn. Ahmet Yılmaz" : "e.g. Alex Carter",
      companyLabel: isTr ? "Şirket / Kurum" : "Company / Organization",
      companyPlaceholder: isTr ? "Örn. Güvenlik Sistemleri A.Ş." : "e.g. Apex Security Integrators",
      emailLabel: isTr ? "Kurumsal E-posta *" : "Work Email *",
      emailPlaceholder: "name@company.com",
      phoneLabel: isTr ? "Telefon *" : "Phone *",
      phonePlaceholder: isTr ? "+90 5XX XXX XX XX" : "+1 555 010 9900",
      notesLabel: isTr ? "Proje Notları (İsteğe Bağlı)" : "Project Notes (Optional)",
      notesPlaceholder: isTr
        ? "Kamera sayısı, bariyer tipi, LPR Pro veya Cortex kurulum detayları..."
        : "Site count, gate barrier specs, LPR Pro or Cortex integration requirements...",
      submitBtn: isTr ? "Teklif Talebini Gönder" : "Submit Quote Request",
      submittingBtn: isTr ? "Gönderiliyor..." : "Submitting...",
      successTitle: isTr ? "Teklif Talebiniz Alındı" : "Quote Request Confirmed",
      successBody: isTr
        ? "Sunucu tarafında doğrulanan teklif referans numaranız aşağıdadır. Ekibimiz en kısa sürede e-posta ve telefon üzerinden dönüş yapacaktır."
        : "Your server-verified quote reference has been issued below. Our team will follow up via email and phone shortly.",
      refLabel: isTr ? "Teklif Referans Kodu" : "Quote Reference ID",
      verifiedTotal: isTr ? "Doğrulanmış Toplam" : "Verified Total",
      newQuote: isTr ? "Yeni Teklif Oluştur" : "Start New Quote",
      genericError: isTr
        ? "Teklif gönderilemedi. Lütfen alanları kontrol edip tekrar deneyin."
        : "Could not submit quote. Please check your details and try again.",
    }),
    [isTr],
  );

  // Close modal / drawer on Escape and lock body scroll while open
  useEffect(() => {
    const isOverlayOpen = cartOpen || specProduct !== null;
    if (!isOverlayOpen) return;

    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSpecProduct(null);
        setCartOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [cartOpen, specProduct]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: hikvisionCatalog.length,
      "ip-cameras": 0,
      anpr: 0,
      nvr: 0,
      "poe-switches": 0,
      intercom: 0,
    };
    for (const item of hikvisionCatalog) {
      counts[item.category] += 1;
    }
    return counts;
  }, []);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = hikvisionCatalog.filter((product) => {
      if (category !== "all" && product.category !== category) return false;
      if (!q) return true;
      const haystack = [
        product.sku,
        product.series,
        product.title.en,
        product.title.tr,
        product.subtitle.en,
        product.subtitle.tr,
        product.specs.resolutionOrChannels,
        product.specs.protocols,
        product.specs.aiAnalytics,
        ...product.compatibleApps.map((id) => ipScansAppMeta[id].name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    const sorted = [...list];
    if (sortBy === "price-asc") {
      sorted.sort((a, b) => (currency === "TRY" ? a.priceTry - b.priceTry : a.priceUsd - b.priceUsd));
    } else if (sortBy === "price-desc") {
      sorted.sort((a, b) => (currency === "TRY" ? b.priceTry - a.priceTry : b.priceUsd - a.priceUsd));
    } else {
      sorted.sort((a, b) => a.featuredRank - b.featuredRank);
    }
    return sorted;
  }, [category, query, sortBy, currency]);

  const cartDetails = useMemo(() => {
    const rows = cart
      .map((entry) => {
        const product = hikvisionCatalog.find((p) => p.id === entry.productId);
        if (!product) return null;
        return { product, quantity: entry.quantity };
      })
      .filter((row): row is { product: HikvisionProduct; quantity: number } => row !== null);

    let totalUnits = 0;
    let subtotalUsd = 0;
    let subtotalTry = 0;
    for (const row of rows) {
      totalUnits += row.quantity;
      subtotalUsd += row.product.priceUsd * row.quantity;
      subtotalTry += row.product.priceTry * row.quantity;
    }
    return { rows, totalUnits, subtotalUsd, subtotalTry };
  }, [cart]);

  const getProductQty = (productId: string) =>
    cart.find((item) => item.productId === productId)?.quantity ?? 0;

  const addToCart = (productId: string) => {
    setQuoteResult(null);
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === productId);
      if (existing) {
        return prev.map((item) =>
          item.productId === productId
            ? { ...item, quantity: Math.min(500, item.quantity + 1) }
            : item,
        );
      }
      return [...prev, { productId, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId
            ? { ...item, quantity: Math.min(500, item.quantity + delta) }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const priceOf = (product: HikvisionProduct) =>
    formatHardwarePrice(currency === "TRY" ? product.priceTry : product.priceUsd, currency, locale);

  const subtotalFormatted = formatHardwarePrice(
    currency === "TRY" ? cartDetails.subtotalTry : cartDetails.subtotalUsd,
    currency,
    locale,
  );

  const handleCopySummary = async () => {
    if (cartDetails.rows.length === 0) return;
    const header = isTr
      ? `IPScans × Hikvision Donanım Teklif Özeti (${currency})`
      : `IPScans × Hikvision Hardware Quote Summary (${currency})`;
    const lines = cartDetails.rows.map(({ product, quantity }) => {
      const unit = currency === "TRY" ? product.priceTry : product.priceUsd;
      const lineTotal = formatHardwarePrice(unit * quantity, currency, locale);
      return `- ${quantity}x ${product.sku} | ${localizedField(product.title, locale)} = ${lineTotal}`;
    });
    const footer = `${t.subtotal}: ${subtotalFormatted} (${t.itemsCount(cartDetails.totalUnits)})`;
    try {
      await navigator.clipboard.writeText([header, ...lines, footer].join("\n"));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Clipboard API unavailable in non-secure context; ignore gracefully
    }
  };

  const handleCopyRef = async (refId: string) => {
    try {
      await navigator.clipboard.writeText(refId);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmitQuote = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (cartDetails.rows.length === 0 || submitting) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch("/api/shop/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale,
          currency,
          customer: {
            name,
            company,
            email,
            phone,
            notes,
          },
          items: cartDetails.rows.map((row) => ({
            id: row.product.id,
            quantity: row.quantity,
          })),
        }),
      });

      const data = (await response.json()) as InquiryApiResponse;
      if (!response.ok || !data.ok || !data.referenceId || !data.items || !data.customer) {
        setSubmitError(data.error ?? t.genericError);
        return;
      }

      setQuoteResult({
        referenceId: data.referenceId,
        createdAt: data.createdAt ?? new Date().toISOString(),
        currency: data.currency ?? currency,
        totalUnits: data.totalUnits ?? cartDetails.totalUnits,
        subtotalUsd: data.subtotalUsd ?? cartDetails.subtotalUsd,
        subtotalTry: data.subtotalTry ?? cartDetails.subtotalTry,
        customer: data.customer,
        items: data.items,
      });
      setCart([]);
      setNotes("");
    } catch {
      setSubmitError(t.genericError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Ecosystem Synergy Strip */}
      <section className="ds-stage p-6 sm:p-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-70"
          style={{
            background:
              "radial-gradient(60% 80% at 88% 12%, rgba(47, 107, 255, 0.24) 0%, rgba(0, 194, 255, 0.08) 42%, transparent 72%)",
          }}
        />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-stage-line-2 bg-white/5 px-3.5 py-1 text-xs font-medium tracking-wide text-on-stage-2">
              <span className="ds-live-dot" />
              {t.synergyBadge}
            </span>
            <h2 className="ds-h3 mt-4 text-on-stage">{t.synergyTitle}</h2>
            <p className="mt-3 text-[0.98rem] leading-relaxed text-on-stage-2">{t.synergyDesc}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="btn btn-inverse"
              aria-label={t.quoteCart}
            >
              <Icon name="cpu" size={18} />
              <span>{t.quoteCart}</span>
              <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-signal px-2 py-0.5 text-xs font-semibold text-white ds-tabular">
                {cartDetails.totalUnits}
              </span>
              {cartDetails.totalUnits > 0 && (
                <span className="border-s border-black/15 ps-2.5 text-sm font-semibold ds-tabular">
                  {subtotalFormatted}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {t.pillars.map((pillar, idx) => {
            const icons = ["network", "camera", "sparkle", "shield"] as const;
            return (
              <div key={pillar.title} className="ds-stage-card p-4">
                <div className="flex items-center gap-2.5 text-on-stage">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-signal/20 text-signal-cyan">
                    <Icon name={icons[idx]} size={16} />
                  </span>
                  <p className="text-sm font-medium leading-snug">{pillar.title}</p>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-on-stage-2">{pillar.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Filter, Search, Sort & Currency Toolbar */}
      <section className="ds-card p-4 sm:p-5" aria-label={isTr ? "Katalog filtreleri" : "Catalog filters"}>
        <div className="flex flex-col gap-4">
          {/* Category Pills */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label={isTr ? "Kategoriler" : "Categories"}>
            <button
              type="button"
              role="tab"
              aria-selected={category === "all"}
              onClick={() => setCategory("all")}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-200 ${
                category === "all"
                  ? "border-transparent bg-ink text-surface"
                  : "border-line bg-surface-dim text-ink-2 hover:border-line-2 hover:text-ink"
              }`}
            >
              <span>{t.allCategories}</span>
              <span className="text-xs opacity-70 ds-tabular">{categoryCounts.all}</span>
            </button>

            {hikvisionCategories.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat.id)}
                  className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-200 ${
                    active
                      ? "border-transparent bg-ink text-surface"
                      : "border-line bg-surface-dim text-ink-2 hover:border-line-2 hover:text-ink"
                  }`}
                >
                  <span>{localizedField(cat.label, locale)}</span>
                  <span className="text-xs opacity-70 ds-tabular">{categoryCounts[cat.id]}</span>
                </button>
              );
            })}
          </div>

          {/* Search + Sort + Currency Row */}
          <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
            <div className="relative">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-3"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="ds-input !h-12 !rounded-full !ps-11 !pe-10 text-sm"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t.clearSearch}
                  className="absolute end-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <Icon name="close" size={15} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="hikvision-sort" className="sr-only">
                {t.sortLabel}
              </label>
              <select
                id="hikvision-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="ds-input !h-12 !w-auto !rounded-full !px-4 text-sm font-medium"
              >
                <option value="featured">{t.sortFeatured}</option>
                <option value="price-asc">{t.sortPriceAsc}</option>
                <option value="price-desc">{t.sortPriceDesc}</option>
              </select>

              {/* Currency Toggle */}
              <div
                className="inline-flex h-12 items-center rounded-full border border-line-2 bg-surface-dim p-1"
                role="group"
                aria-label={isTr ? "Para birimi" : "Currency"}
              >
                {(["TRY", "USD"] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setCurrency(code)}
                    aria-pressed={currency === code}
                    className={`h-10 rounded-full px-3.5 text-sm font-medium transition-colors duration-200 ds-tabular ${
                      currency === code
                        ? "bg-ink text-surface shadow-sm"
                        : "text-ink-2 hover:text-ink"
                    }`}
                  >
                    {code === "TRY" ? "TRY ₺" : "USD $"}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="btn btn-secondary !min-h-12 whitespace-nowrap"
            >
              <Icon name="cpu" size={16} />
              <span>{t.quoteCart}</span>
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-signal-soft px-1.5 py-0.5 text-xs font-semibold text-signal ds-tabular">
                {cartDetails.totalUnits}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Results Count */}
      <div className="flex items-center justify-between text-sm text-ink-3">
        <p className="ds-tabular">{t.resultsCount(filteredProducts.length)}</p>
        {cartDetails.totalUnits > 0 && (
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="font-medium text-signal hover:underline ds-tabular"
          >
            {t.quoteCart}: {t.itemsCount(cartDetails.totalUnits)} · {subtotalFormatted}
          </button>
        )}
      </div>

      {/* Product Grid or Actionable Empty State */}
      {filteredProducts.length === 0 ? (
        <div className="ds-card flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="grid size-14 place-items-center rounded-2xl bg-surface-2 text-ink-3">
            <Icon name="search" size={26} />
          </div>
          <h3 className="ds-h4 mt-5 text-ink">{t.emptyTitle}</h3>
          <p className="ds-body mt-2 max-w-md">{t.emptyDesc}</p>
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setQuery("");
              setSortBy("featured");
            }}
            className="btn btn-primary btn-sm mt-6"
          >
            <Icon name="refresh" size={16} />
            {t.resetFilters}
          </button>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {filteredProducts.map((product) => {
            const qtyInCart = getProductQty(product.id);
            return (
              <article
                key={product.id}
                className="ds-card ds-card-interactive flex flex-col overflow-hidden p-5"
              >
                {/* Top visual + badges */}
                <div className="relative">
                  <ProductVisual kind={product.visual} sku={product.sku} />
                  <div className="absolute start-3 top-3 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[var(--surface-glass)] px-2.5 py-1 text-xs font-medium text-ink backdrop-blur-md">
                      {product.series}
                    </span>
                    {product.badge && (
                      <span className="rounded-full bg-signal px-2.5 py-1 text-xs font-medium text-white shadow-sm">
                        {localizedField(product.badge, locale)}
                      </span>
                    )}
                  </div>
                  {product.inStock && (
                    <span className="absolute end-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-glass)] px-2.5 py-1 text-xs font-medium text-ink backdrop-blur-md">
                      <span className="ds-live-dot !size-2" />
                      {t.inStock}
                    </span>
                  )}
                </div>

                {/* Title & description */}
                <div className="mt-5 flex-1">
                  <p className="text-xs font-medium tracking-wide text-signal ds-mono">
                    {product.sku}
                  </p>
                  <h3 className="mt-1.5 text-[1.15rem] font-medium leading-snug text-ink">
                    {localizedField(product.title, locale)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">
                    {localizedField(product.subtitle, locale)}
                  </p>

                  {/* Spec chips */}
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    <span className="ds-chip !h-auto !py-1 text-xs">
                      {product.specs.resolutionOrChannels.split("·")[0].trim()}
                    </span>
                    <span className="ds-chip !h-auto !py-1 text-xs">
                      {product.specs.weatherRating.split("·")[0].trim()}
                    </span>
                    <span className="ds-chip !h-auto !py-1 text-xs">
                      {product.specs.poeStandard.split("/")[0].trim()}
                    </span>
                  </div>

                  {/* Compatible IPScans apps */}
                  <div className="mt-4 border-t border-line pt-3.5">
                    <p className="text-[0.72rem] font-medium uppercase tracking-wider text-ink-3">
                      {t.compatibleWith}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {product.compatibleApps.map((appId) => {
                        const app = ipScansAppMeta[appId];
                        return (
                          <Link
                            key={appId}
                            href={`/${locale}${app.path}`}
                            className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-dim px-2.5 py-0.5 text-xs font-medium text-ink-2 transition-colors hover:border-signal hover:text-signal"
                          >
                            <Icon name="check" size={12} className="text-ok" />
                            {app.name}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Price & Actions */}
                <div className="mt-5 flex items-end justify-between gap-3 border-t border-line pt-4">
                  <div>
                    <p className="text-[0.72rem] uppercase tracking-wider text-ink-3">
                      {currency === "TRY" ? (isTr ? "Liste Fiyatı" : "List Price") : "MSRP"}
                    </p>
                    <p className="mt-0.5 text-xl font-semibold tracking-tight text-ink ds-tabular">
                      {priceOf(product)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSpecProduct(product)}
                      className="btn btn-secondary btn-sm"
                    >
                      {t.specsBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => addToCart(product.id)}
                      className={`btn btn-sm ${qtyInCart > 0 ? "btn-signal" : "btn-primary"}`}
                    >
                      {qtyInCart > 0 ? (
                        <>
                          <Icon name="check" size={15} />
                          <span className="ds-tabular">
                            {t.inQuote} ({qtyInCart})
                          </span>
                        </>
                      ) : (
                        <>
                          <span>{t.addToQuote}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Quick Spec Modal */}
      {specProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="spec-modal-title"
          onClick={() => setSpecProduct(null)}
        >
          <div
            className="ds-card max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6 shadow-float sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-signal-soft px-3 py-1 text-xs font-semibold text-signal ds-mono">
                    {specProduct.sku}
                  </span>
                  <span className="ds-pill">{specProduct.series}</span>
                </div>
                <h3 id="spec-modal-title" className="ds-h3 mt-3 text-ink">
                  {localizedField(specProduct.title, locale)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSpecProduct(null)}
                aria-label={t.close}
                className="btn btn-ghost btn-sm btn-icon shrink-0"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1.15fr]">
              <div>
                <ProductVisual kind={specProduct.visual} sku={specProduct.sku} />
                <p className="ds-body mt-4 text-sm">
                  {localizedField(specProduct.description, locale)}
                </p>

                <div className="mt-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">
                    {t.highlightsTitle}
                  </p>
                  <ul className="mt-2.5 space-y-2 text-sm text-ink-2">
                    {(isTr ? specProduct.highlights.tr : specProduct.highlights.en).map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <Icon name="check" size={16} className="mt-0.5 shrink-0 text-ok" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">
                  {t.datasheetTitle}
                </p>
                <div className="mt-2 divide-y divide-line text-sm">
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.sku}</span>
                    <span className="ds-mono">{specProduct.sku}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.resolution}</span>
                    <span>{specProduct.specs.resolutionOrChannels}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.lens}</span>
                    <span>{specProduct.specs.lensOrPorts}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.weather}</span>
                    <span>{specProduct.specs.weatherRating}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.poe}</span>
                    <span>{specProduct.specs.poeStandard}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.protocols}</span>
                    <span className="ds-mono text-xs">{specProduct.specs.protocols}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.ai}</span>
                    <span>{specProduct.specs.aiAnalytics}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.storage}</span>
                    <span>{specProduct.specs.storageOrThroughput}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.power}</span>
                    <span>{specProduct.specs.powerConsumption}</span>
                  </div>
                  <div className="ds-kv !py-2.5">
                    <span>{t.specLabels.temp}</span>
                    <span>{specProduct.specs.operatingTemp}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Compatible IPScans Apps direct links */}
            <div className="mt-6 rounded-2xl border border-line bg-surface-dim p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">
                {t.compatibleWith}
              </p>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {specProduct.compatibleApps.map((appId) => {
                  const app = ipScansAppMeta[appId];
                  return (
                    <Link
                      key={appId}
                      href={`/${locale}${app.path}`}
                      onClick={() => setSpecProduct(null)}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 transition-colors hover:border-signal"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink group-hover:text-signal">
                          {app.name}
                        </p>
                        <p className="truncate text-xs text-ink-3">
                          {localizedField(app.role, locale)}
                        </p>
                      </div>
                      <Icon name="arrowUpRight" size={16} className="shrink-0 text-ink-3 group-hover:text-signal" />
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Modal footer CTA */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
              <div>
                <p className="text-xs text-ink-3">{t.subtotal}</p>
                <p className="text-2xl font-semibold text-ink ds-tabular">{priceOf(specProduct)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    addToCart(specProduct.id);
                    setSpecProduct(null);
                    setCartOpen(true);
                  }}
                  className="btn btn-primary"
                >
                  <Icon name="check" size={16} />
                  {t.addToQuote}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Quote Cart Drawer */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quote-drawer-title"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col border-s border-line bg-surface shadow-float"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-line px-6 py-5">
              <div>
                <h2 id="quote-drawer-title" className="ds-h4 text-ink">
                  {t.quoteCart}
                </h2>
                <p className="text-xs text-ink-3 ds-tabular">
                  {t.itemsCount(cartDetails.totalUnits)} · {currency}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label={t.close}
                className="btn btn-ghost btn-sm btn-icon"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {quoteResult ? (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-ok/30 bg-ok-soft/60 p-5">
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ok text-white">
                        <Icon name="check" size={20} />
                      </span>
                      <div>
                        <h3 className="text-base font-semibold text-ink">{t.successTitle}</h3>
                        <p className="text-xs text-ink-2">{quoteResult.customer.email}</p>
                      </div>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-ink-2">{t.successBody}</p>
                    <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3">
                      <div>
                        <p className="text-[0.7rem] uppercase tracking-wider text-ink-3">
                          {t.refLabel}
                        </p>
                        <p className="text-base font-semibold text-ink ds-mono">
                          {quoteResult.referenceId}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyRef(quoteResult.referenceId)}
                        className="btn btn-secondary btn-sm"
                      >
                        <Icon name={copiedRef ? "check" : "copy"} size={15} />
                        {copiedRef ? t.copied : t.refLabel.split(" ")[0]}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-line bg-surface-dim p-4">
                    <ul className="divide-y divide-line text-sm">
                      {quoteResult.items.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">
                              {item.quantity}× {item.sku}
                            </p>
                            <p className="truncate text-xs text-ink-3">{item.title}</p>
                          </div>
                          <span className="shrink-0 font-medium text-ink ds-tabular">
                            {formatHardwarePrice(
                              quoteResult.currency === "TRY" ? item.lineTotalTry : item.lineTotalUsd,
                              quoteResult.currency,
                              locale,
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-base font-semibold text-ink">
                      <span>{t.verifiedTotal}</span>
                      <span className="ds-tabular">
                        {formatHardwarePrice(
                          quoteResult.currency === "TRY"
                            ? quoteResult.subtotalTry
                            : quoteResult.subtotalUsd,
                          quoteResult.currency,
                          locale,
                        )}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setQuoteResult(null);
                      setCartOpen(false);
                    }}
                    className="btn btn-primary w-full"
                  >
                    {t.newQuote}
                  </button>
                </div>
              ) : cartDetails.rows.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="grid size-14 place-items-center rounded-2xl bg-surface-2 text-ink-3">
                    <Icon name="cpu" size={26} />
                  </div>
                  <h3 className="ds-h4 mt-5 text-ink">{t.cartEmptyTitle}</h3>
                  <p className="ds-body mt-2 max-w-xs text-sm">{t.cartEmptyDesc}</p>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    className="btn btn-primary btn-sm mt-6"
                  >
                    {t.browseHardware}
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Line Items */}
                  <ul className="space-y-3">
                    {cartDetails.rows.map(({ product, quantity }) => {
                      const unit = currency === "TRY" ? product.priceTry : product.priceUsd;
                      return (
                        <li
                          key={product.id}
                          className="flex items-start gap-3.5 rounded-2xl border border-line bg-surface-dim p-3.5"
                        >
                          <ProductVisual kind={product.visual} sku={product.sku} compact />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-signal ds-mono">
                                  {product.sku}
                                </p>
                                <p className="truncate text-sm font-medium text-ink">
                                  {localizedField(product.title, locale)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeFromCart(product.id)}
                                aria-label={`${t.remove} ${product.sku}`}
                                className="rounded-lg p-1 text-ink-3 transition-colors hover:bg-surface-2 hover:text-bad"
                              >
                                <Icon name="close" size={15} />
                              </button>
                            </div>

                            <div className="mt-3 flex items-center justify-between gap-2">
                              <div className="inline-flex items-center rounded-full border border-line-2 bg-surface">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(product.id, -1)}
                                  aria-label="-"
                                  className="grid size-7 place-items-center text-sm font-semibold text-ink-2 hover:text-ink"
                                >
                                  −
                                </button>
                                <span className="min-w-7 text-center text-xs font-semibold text-ink ds-tabular">
                                  {quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(product.id, 1)}
                                  aria-label="+"
                                  className="grid size-7 place-items-center text-sm font-semibold text-ink-2 hover:text-ink"
                                >
                                  +
                                </button>
                              </div>
                              <span className="text-sm font-semibold text-ink ds-tabular">
                                {formatHardwarePrice(unit * quantity, currency, locale)}
                              </span>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Subtotal + Copy Summary */}
                  <div className="rounded-2xl border border-line bg-surface-dim p-4">
                    <div className="flex items-center justify-between text-base font-semibold text-ink">
                      <span>{t.subtotal}</span>
                      <span className="text-lg ds-tabular">{subtotalFormatted}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-3">{t.vatNote}</p>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="btn btn-secondary btn-sm mt-3.5 w-full"
                    >
                      <Icon name={copiedSummary ? "check" : "copy"} size={15} />
                      {copiedSummary ? t.copied : t.copySummary}
                    </button>
                  </div>

                  {/* Request Quote Form */}
                  <form onSubmit={handleSubmitQuote} className="space-y-4 border-t border-line pt-5">
                    <div>
                      <h3 className="text-base font-semibold text-ink">{t.formTitle}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-ink-3">{t.formSubtitle}</p>
                    </div>

                    {submitError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-bad/30 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
                      >
                        {submitError}
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="quote-name" className="ds-label !mb-1.5 !text-xs">
                          {t.nameLabel}
                        </label>
                        <input
                          id="quote-name"
                          type="text"
                          required
                          minLength={2}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={t.namePlaceholder}
                          className="ds-input !h-11 !rounded-xl !px-3.5 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="quote-company" className="ds-label !mb-1.5 !text-xs">
                          {t.companyLabel}
                        </label>
                        <input
                          id="quote-company"
                          type="text"
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          placeholder={t.companyPlaceholder}
                          className="ds-input !h-11 !rounded-xl !px-3.5 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="quote-email" className="ds-label !mb-1.5 !text-xs">
                          {t.emailLabel}
                        </label>
                        <input
                          id="quote-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder={t.emailPlaceholder}
                          className="ds-input !h-11 !rounded-xl !px-3.5 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="quote-phone" className="ds-label !mb-1.5 !text-xs">
                          {t.phoneLabel}
                        </label>
                        <input
                          id="quote-phone"
                          type="tel"
                          required
                          minLength={7}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder={t.phonePlaceholder}
                          className="ds-input !h-11 !rounded-xl !px-3.5 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="quote-notes" className="ds-label !mb-1.5 !text-xs">
                        {t.notesLabel}
                      </label>
                      <textarea
                        id="quote-notes"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={t.notesPlaceholder}
                        className="ds-input !h-auto !rounded-xl !p-3.5 text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn btn-primary w-full"
                    >
                      <Icon name="mail" size={16} />
                      {submitting ? t.submittingBtn : t.submitBtn}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
