import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/PageShell";
import { HikvisionStore } from "@/components/shop/HikvisionStore";
import { hikvisionCatalog, localizedField } from "@/content/hikvision-catalog";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { localizedAlternates } from "@/lib/seo";

const BASE_URL = "https://ipscans.com";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = getDictionary(locale);
  const title = `${dict.shop.title} — Hikvision × IPScans`;
  return {
    title,
    description: dict.shop.comingSoonBody,
    alternates: localizedAlternates(locale, "/shop"),
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description: dict.shop.comingSoonBody,
      url: `${BASE_URL}/${locale}/shop`,
      type: "website",
    },
  };
}

export default async function ShopPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const currency = locale === "tr" ? "TRY" : "USD";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${dict.shop.title} — IPScans × Hikvision`,
    description: dict.shop.comingSoonBody,
    url: `${BASE_URL}/${locale}/shop`,
    numberOfItems: hikvisionCatalog.length,
    itemListElement: hikvisionCatalog.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Product",
        name: localizedField(product.title, locale),
        description: localizedField(product.description, locale),
        sku: product.sku,
        mpn: product.sku,
        brand: {
          "@type": "Brand",
          name: "Hikvision",
        },
        category: product.series,
        url: `${BASE_URL}/${locale}/shop#${product.slug}`,
        offers: {
          "@type": "Offer",
          priceCurrency: currency,
          price: currency === "TRY" ? product.priceTry : product.priceUsd,
          availability: product.inStock
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
          url: `${BASE_URL}/${locale}/shop#${product.slug}`,
        },
      },
    })),
  };

  return (
    <PageShell
      eyebrow={locale === "tr" ? "IPScans × Hikvision Donanım Mağazası" : "IPScans × Hikvision Hardware Store"}
      title={dict.shop.comingSoonTitle}
      subtitle={dict.shop.comingSoonBody}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HikvisionStore locale={locale} />
    </PageShell>
  );
}
