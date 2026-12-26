import type { Locale } from "@/i18n/config";

export type HikvisionCategory =
  | "ip-cameras"
  | "anpr"
  | "nvr"
  | "poe-switches"
  | "intercom";

export type HikvisionSeries =
  | "ColorVu"
  | "AcuSense"
  | "DeepinView"
  | "Smart PoE"
  | "Pro Series";

export type IpScansAppId = "scanner" | "lpr-pro" | "cortex" | "sentinel";

export type ProductVisualKind =
  | "bullet"
  | "turret"
  | "dome"
  | "anpr-box"
  | "anpr-bullet"
  | "nvr-1u"
  | "nvr-2u"
  | "switch-8p"
  | "switch-24p"
  | "intercom-modular"
  | "face-terminal";

export interface BilingualText {
  readonly en: string;
  readonly tr: string;
}

export interface HikvisionSpecs {
  readonly resolutionOrChannels: string;
  readonly lensOrPorts: string;
  readonly weatherRating: string;
  readonly poeStandard: string;
  readonly protocols: string;
  readonly aiAnalytics: string;
  readonly storageOrThroughput: string;
  readonly powerConsumption: string;
  readonly operatingTemp: string;
}

export interface HikvisionProduct {
  readonly id: string;
  readonly slug: string;
  readonly sku: string;
  readonly category: HikvisionCategory;
  readonly series: HikvisionSeries;
  readonly visual: ProductVisualKind;
  readonly priceUsd: number;
  readonly priceTry: number;
  readonly inStock: boolean;
  readonly featuredRank: number;
  readonly badge?: BilingualText;
  readonly title: BilingualText;
  readonly subtitle: BilingualText;
  readonly description: BilingualText;
  readonly specs: HikvisionSpecs;
  readonly highlights: {
    readonly en: readonly string[];
    readonly tr: readonly string[];
  };
  readonly compatibleApps: readonly IpScansAppId[];
}

export interface IpScansAppMeta {
  readonly id: IpScansAppId;
  readonly name: string;
  readonly path: string;
  readonly role: BilingualText;
}

export const ipScansAppMeta: Record<IpScansAppId, IpScansAppMeta> = {
  scanner: {
    id: "scanner",
    name: "IPscans+",
    path: "/applications/scanner",
    role: {
      en: "ONVIF / SADP LAN discovery & port 8000 audit",
      tr: "ONVIF / SADP yerel ağ keşfi ve port 8000 denetimi",
    },
  },
  "lpr-pro": {
    id: "lpr-pro",
    name: "IPScans LPR Pro",
    path: "/lpr-pro",
    role: {
      en: "Real-time ANPR gate & parking plate engine",
      tr: "Gerçek zamanlı bariyer ve otopark plaka tanıma motoru",
    },
  },
  cortex: {
    id: "cortex",
    name: "IPScans Cortex",
    path: "/cortex",
    role: {
      en: "Local AI visual rules & RTSP stream intelligence",
      tr: "Yerel yapay zekâ görsel kural motoru ve RTSP analitiği",
    },
  },
  sentinel: {
    id: "sentinel",
    name: "IPScans Sentinel",
    path: "/sentinel",
    role: {
      en: "Target-specific Windows firewall hardening & rollback",
      tr: "Hedefe özel güvenlik duvarı sertleştirme ve geri alma",
    },
  },
};

export const hikvisionCategories: readonly {
  readonly id: HikvisionCategory;
  readonly label: BilingualText;
  readonly shortLabel: BilingualText;
}[] = [
  {
    id: "ip-cameras",
    label: { en: "IP Cameras", tr: "IP Kameralar" },
    shortLabel: { en: "ColorVu & AcuSense", tr: "ColorVu & AcuSense" },
  },
  {
    id: "anpr",
    label: { en: "ANPR / LPR Cameras", tr: "Plaka Tanıma (ANPR)" },
    shortLabel: { en: "LPR Pro Verified", tr: "LPR Pro Onaylı" },
  },
  {
    id: "nvr",
    label: { en: "NVR Recorders", tr: "NVR Kayıt Cihazları" },
    shortLabel: { en: "4K & Enterprise", tr: "4K & Kurumsal" },
  },
  {
    id: "poe-switches",
    label: { en: "PoE Switches", tr: "PoE Switch'ler" },
    shortLabel: { en: "Smart Managed", tr: "Akıllı Yönetilebilir" },
  },
  {
    id: "intercom",
    label: { en: "IP Intercom & Access", tr: "IP İnterkom & Geçiş" },
    shortLabel: { en: "Modular & MinMoe", tr: "Modüler & MinMoe" },
  },
];

export const hikvisionCatalog: readonly HikvisionProduct[] = [
  {
    id: "hk-2cd2047g2h-liu",
    slug: "ds-2cd2047g2h-liu",
    sku: "DS-2CD2047G2H-LIU",
    category: "ip-cameras",
    series: "ColorVu",
    visual: "bullet",
    priceUsd: 129,
    priceTry: 4650,
    inStock: true,
    featuredRank: 2,
    badge: { en: "Best Seller", tr: "Çok Satan" },
    title: {
      en: "4MP Smart Hybrid Light ColorVu Fixed Mini Bullet",
      tr: "4MP Smart Hybrid Light ColorVu Sabit Mini Bullet Kamera",
    },
    subtitle: {
      en: "F1.0 full-color night imaging with dual IR/warm light & built-in mic",
      tr: "F1.0 tam renkli gece görüşü, hibrit IR/sıcak ışık ve dahili mikrofon",
    },
    description: {
      en: "Engineered with a large F1.0 aperture and 1/1.8\" CMOS sensor, the DS-2CD2047G2H-LIU dynamically switches between covert IR and warm white illumination when a human or vehicle enters the scene.",
      tr: "F1.0 geniş diyafram ve 1/1.8\" CMOS sensörle donatılan DS-2CD2047G2H-LIU, sahneye insan veya araç girdiğinde gizli kızılötesi ile sıcak beyaz ışık arasında otomatik geçiş yaparak 7/24 net renkli kanıt sunar.",
    },
    specs: {
      resolutionOrChannels: "4 MP (2688 × 1520 @ 25/30 fps)",
      lensOrPorts: "2.8 mm / 4 mm Fixed · F1.0 · Built-in Mic",
      weatherRating: "IP67 Weatherproof · Metal Housing",
      poeStandard: "IEEE 802.3af PoE (Class 3) / 12 VDC",
      protocols: "ONVIF Profile S/G/T · ISAPI · SDK Port 8000 · RTSP",
      aiAnalytics: "AcuSense Human & Vehicle Classification, Line Crossing",
      storageOrThroughput: "MicroSD up to 512 GB · H.265+",
      powerConsumption: "Max. 7.5 W (PoE)",
      operatingTemp: "-30 °C to +60 °C",
    },
    highlights: {
      en: [
        "Smart Hybrid Light with 40 m IR & warm supplemental range",
        "130 dB true WDR for harsh backlit entrances",
        "Instant RTSP & ISAPI discovery in IPscans+ and Cortex",
      ],
      tr: [
        "40 m menzilli Smart Hybrid Light (IR + sıcak beyaz ışık)",
        "Zorlu arka ışık koşulları için 130 dB gerçek WDR",
        "IPscans+ ve Cortex ile anında RTSP / ISAPI keşfi",
      ],
    },
    compatibleApps: ["scanner", "cortex", "sentinel"],
  },
  {
    id: "hk-2cd2387g2h-liu",
    slug: "ds-2cd2387g2h-liu",
    sku: "DS-2CD2387G2H-LIU",
    category: "ip-cameras",
    series: "ColorVu",
    visual: "turret",
    priceUsd: 219,
    priceTry: 7890,
    inStock: true,
    featuredRank: 3,
    badge: { en: "4K ColorVu", tr: "4K ColorVu" },
    title: {
      en: "8MP 4K Smart Hybrid Light ColorVu Turret",
      tr: "8MP 4K Smart Hybrid Light ColorVu Turret Kamera",
    },
    subtitle: {
      en: "Ultra-HD 4K 1/1.2\" sensor with zero IR glare turret geometry",
      tr: "IR parlamasını önleyen turret gövdede 1/1.2\" Ultra-HD 4K sensör",
    },
    description: {
      en: "Flagship 8MP turret camera delivering cinema-grade 4K clarity in near-zero lux environments. Ideal for perimeter entrances, retail forecourts, and high-detail Cortex AI rule zones.",
      tr: "Sıfıra yakın ışıkta dahi 4K netlik sağlayan amiral gemisi 8MP turret kamera. Çevre girişleri, ticari ön cepheler ve yüksek detaylı Cortex yapay zekâ kural bölgeleri için idealdir.",
    },
    specs: {
      resolutionOrChannels: "8 MP 4K (3840 × 2160 @ 25/30 fps)",
      lensOrPorts: "2.8 mm Fixed · F1.0 · Built-in Dual Mic",
      weatherRating: "IP67 Weatherproof · Anti-Corrosion Metal",
      poeStandard: "IEEE 802.3af PoE / 12 VDC",
      protocols: "ONVIF Profile S/G/T · ISAPI · SDK Port 8000 · RTSP",
      aiAnalytics: "AcuSense Deep Learning Perimeter & Intrusion",
      storageOrThroughput: "MicroSD up to 512 GB · H.265+",
      powerConsumption: "Max. 8.5 W (PoE)",
      operatingTemp: "-30 °C to +60 °C",
    },
    highlights: {
      en: [
        "1/1.2\" progressive scan CMOS for ultra-low-light 4K",
        "Turret form factor eliminates dome IR reflection & spider webs",
        "Pre-verified high-bitrate H.265 stream for IPScans Cortex",
      ],
      tr: [
        "Ultra düşük ışıkta 4K için büyük 1/1.2\" CMOS sensör",
        "Turret gövde ile kubbe camı yansıması olmadan net gece çekimi",
        "IPScans Cortex için ön testli yüksek bit hızlı H.265 akışı",
      ],
    },
    compatibleApps: ["scanner", "cortex", "sentinel"],
  },
  {
    id: "hk-2cd2t46g2-4i",
    slug: "ds-2cd2t46g2-4i",
    sku: "DS-2CD2T46G2-4I",
    category: "ip-cameras",
    series: "AcuSense",
    visual: "bullet",
    priceUsd: 149,
    priceTry: 5390,
    inStock: true,
    featuredRank: 7,
    title: {
      en: "4MP AcuSense DarkFighter Long-Range Bullet",
      tr: "4MP AcuSense DarkFighter Uzun Menzilli Bullet Kamera",
    },
    subtitle: {
      en: "80 m EXIR 2.0 infrared reach for industrial perimeters & depots",
      tr: "Endüstriyel çevre hatları ve depolar için 80 m EXIR 2.0 kızılötesi",
    },
    description: {
      en: "Powered-by-DarkFighter optics paired with 80-meter EXIR 2.0 infrared illumination and AcuSense false-alarm filtering. Eliminates alerts from rain, foliage, and shadows across wide yards.",
      tr: "DarkFighter optik teknolojisi, 80 metre EXIR 2.0 kızılötesi aydınlatma ve AcuSense yanlış alarm filtrelemesi bir arada. Yağmur, yaprak ve gölge kaynaklı sahte alarmları %90'a kadar azaltır.",
    },
    specs: {
      resolutionOrChannels: "4 MP (2688 × 1520 @ 25/30 fps)",
      lensOrPorts: "4 mm / 6 mm Fixed · 80 m EXIR 2.0 IR",
      weatherRating: "IP67 Weatherproof · Heavy-Duty Aluminum",
      poeStandard: "IEEE 802.3af PoE / 12 VDC",
      protocols: "ONVIF Profile S/G/T · ISAPI · SDK Port 8000 · RTSP",
      aiAnalytics: "AcuSense Human/Vehicle Filter, Region Entrance/Exit",
      storageOrThroughput: "MicroSD up to 512 GB · H.265+",
      powerConsumption: "Max. 12.5 W (PoE)",
      operatingTemp: "-30 °C to +60 °C",
    },
    highlights: {
      en: [
        "80 m long-range EXIR 2.0 night vision for perimeter corridors",
        "120 dB WDR with 3D DNR low-noise signal processing",
        "Zero-config discovery & port health check via IPscans+",
      ],
      tr: [
        "Geniş çevre koridorları için 80 m EXIR 2.0 gece görüşü",
        "120 dB WDR ve 3D DNR düşük gürültülü görüntü işleme",
        "IPscans+ ile sıfır yapılandırmalı keşif ve port sağlık kontrolü",
      ],
    },
    compatibleApps: ["scanner", "cortex", "sentinel"],
  },
  {
    id: "hk-2cd2143g2-iu",
    slug: "ds-2cd2143g2-iu",
    sku: "DS-2CD2143G2-IU",
    category: "ip-cameras",
    series: "AcuSense",
    visual: "dome",
    priceUsd: 112,
    priceTry: 4050,
    inStock: true,
    featuredRank: 9,
    title: {
      en: "4MP AcuSense IK10 Vandal-Resistant Dome",
      tr: "4MP AcuSense IK10 Darbe Dayanımlı Dome Kamera",
    },
    subtitle: {
      en: "IK10 impact-rated indoor/outdoor dome with built-in audio",
      tr: "Dahili mikrofonlu, IK10 darbe dayanımlı iç/dış mekân dome",
    },
    description: {
      en: "Compact vandal-resistant fixed dome built for lobbies, elevators, retail ceilings, and low-clearance corridors where tamper resistance and clean aesthetics are mandatory.",
      tr: "Lobi, asansör, mağaza tavanları ve alçak koridorlar için tasarlanmış IK10 darbe dayanımlı kompakt sabit dome kamera. Kurcalamaya karşı yüksek koruma ve sade mimari görünüm sunar.",
    },
    specs: {
      resolutionOrChannels: "4 MP (2688 × 1520 @ 25/30 fps)",
      lensOrPorts: "2.8 mm Wide-Angle (103° HFOV) · Built-in Mic",
      weatherRating: "IP67 Weatherproof · IK10 Vandal-Resistant",
      poeStandard: "IEEE 802.3af PoE / 12 VDC",
      protocols: "ONVIF Profile S/G/T · ISAPI · SDK Port 8000 · RTSP",
      aiAnalytics: "AcuSense Human & Vehicle Target Classification",
      storageOrThroughput: "MicroSD up to 512 GB · H.265+",
      powerConsumption: "Max. 6.5 W (PoE)",
      operatingTemp: "-30 °C to +60 °C",
    },
    highlights: {
      en: [
        "IK10 vandal-proof polycarbonate dome + IP67 weather sealing",
        "120 dB WDR handles glass lobby entrances cleanly",
        "Lightweight 6.5 W PoE draw maximizes switch port density",
      ],
      tr: [
        "IK10 darbe korumalı polikarbon kubbe ve IP67 dış ortam yalıtımı",
        "Cam cepheli lobi girişlerinde 120 dB WDR netliği",
        "6.5 W düşük PoE tüketimi ile switch port kapasitesini verimli kullanır",
      ],
    },
    compatibleApps: ["scanner", "cortex"],
  },
  {
    id: "hk-ids-2cd7a46g0-p-izhsy",
    slug: "ids-2cd7a46g0-p-izhsy",
    sku: "iDS-2CD7A46G0/P-IZHSY",
    category: "anpr",
    series: "DeepinView",
    visual: "anpr-box",
    priceUsd: 785,
    priceTry: 28250,
    inStock: true,
    featuredRank: 1,
    badge: { en: "LPR Pro Verified", tr: "LPR Pro Onaylı" },
    title: {
      en: "DeepinView 4MP Moto-Varifocal ANPR Camera",
      tr: "DeepinView 4MP Motorize Varifokal Plaka Tanıma (ANPR) Kamerası",
    },
    subtitle: {
      en: "High-speed LPR optics with NEMA 4X anti-corrosion & relay barrier I/O",
      tr: "NEMA 4X korozyon korumalı, bariyer röle çıkışlı yüksek hızlı ANPR kamerası",
    },
    description: {
      en: "Reference-grade DeepinView ANPR camera validated directly with IPScans LPR Pro. Captures high-contrast license plates up to 120 km/h day or night, with dual alarm relay outputs for automated barrier gates.",
      tr: "IPScans LPR Pro ile doğrudan laboratuvar ve saha testlerinden geçirilmiş referans sınıfı DeepinView ANPR kamerası. Gece-gündüz 120 km/sa hıza kadar plaka yakalar ve bariyer röle çıkışlarıyla otopark kapılarını doğrudan tetikler.",
    },
    specs: {
      resolutionOrChannels: "4 MP (2688 × 1520 @ 50/60 fps High-Speed)",
      lensOrPorts: "2.8–12 mm or 8–32 mm Motorized · 2× Alarm Out / Wiegand",
      weatherRating: "IP67 · IK10 · NEMA 4X Anti-Corrosion",
      poeStandard: "IEEE 802.3at PoE+ / 12 VDC / 24 VAC",
      protocols: "ONVIF Profile S/G/T · ISAPI · SDK Port 8000 · Wiegand",
      aiAnalytics: "Onboard ANPR, Vehicle Color/Type/Brand, Allow/Blocklist",
      storageOrThroughput: "MicroSD up to 1 TB · Dual-Stream 60 fps",
      powerConsumption: "Max. 16.5 W (PoE+ with Heater)",
      operatingTemp: "-40 °C to +60 °C (Built-in Heater)",
    },
    highlights: {
      en: [
        "Pre-calibrated shutter & HLC profile for IPScans LPR Pro",
        "140 dB WDR neutralizes direct headlight glare at night",
        "Direct Wiegand & dry-contact relay for barrier controllers",
      ],
      tr: [
        "IPScans LPR Pro için ön kalibreli enstantane ve far parlaması (HLC) profili",
        "Gece far parlamasını bastıran 140 dB gerçek WDR",
        "Bariyer kontrol panelleri için doğrudan Wiegand ve kuru kontak röle",
      ],
    },
    compatibleApps: ["lpr-pro", "cortex", "scanner", "sentinel"],
  },
  {
    id: "hk-2cd4a26fwd-izs-p",
    slug: "ds-2cd4a26fwd-izs-p",
    sku: "DS-2CD4A26FWD-IZS/P",
    category: "anpr",
    series: "DeepinView",
    visual: "anpr-bullet",
    priceUsd: 495,
    priceTry: 17850,
    inStock: true,
    featuredRank: 6,
    badge: { en: "Gate Ready", tr: "Bariyer Uyumlu" },
    title: {
      en: "2MP DarkFighter ANPR Motorized Bullet",
      tr: "2MP DarkFighter Motorize Plaka Tanıma Bullet Kamera",
    },
    subtitle: {
      en: "Dedicated 50 fps gate & parking entry LPR camera with 120 dB WDR",
      tr: "Site ve otopark girişleri için 50 fps, 120 dB WDR plaka tanıma kamerası",
    },
    description: {
      en: "Cost-effective dedicated ANPR bullet engineered for residential estates, corporate parking barriers, and logistics weighbridges. Pairs seamlessly with IPScans LPR Pro via RTSP and ISAPI.",
      tr: "Site girişleri, kurumsal otopark bariyerleri ve lojistik kantarları için optimize edilmiş ekonomik profesyonel ANPR kamera. RTSP ve ISAPI üzerinden IPScans LPR Pro ile kusursuz çalışır.",
    },
    specs: {
      resolutionOrChannels: "2 MP Full HD (1920 × 1080 @ 50/60 fps)",
      lensOrPorts: "2.8–12 mm Motorized Varifocal · Audio & Alarm I/O",
      weatherRating: "IP67 Weatherproof · Integrated Sunshield",
      poeStandard: "IEEE 802.3at PoE+ / 12 VDC",
      protocols: "ONVIF Profile S/G · ISAPI · SDK Port 8000 · RTSP",
      aiAnalytics: "Dedicated License Plate Recognition & Direction Trigger",
      storageOrThroughput: "MicroSD up to 256 GB · H.265 / H.264",
      powerConsumption: "Max. 14 W (PoE+)",
      operatingTemp: "-30 °C to +60 °C",
    },
    highlights: {
      en: [
        "1/1.8\" DarkFighter CMOS tuned for reflective plate capture",
        "Motorized autofocus simplifies lane commissioning remotely",
        "Tested with IPScans LPR Pro multi-lane barrier automation",
      ],
      tr: [
        "Reflektörlü plakalar için ayarlanmış 1/1.8\" DarkFighter sensör",
        "Motorize otomatik odak ile uzaktan hızlı şerit kurulumu",
        "IPScans LPR Pro çok şeritli bariyer otomasyonu ile test edildi",
      ],
    },
    compatibleApps: ["lpr-pro", "scanner", "cortex"],
  },
  {
    id: "hk-7616nxi-k2-16p",
    slug: "ds-7616nxi-k2-16p",
    sku: "DS-7616NXI-K2/16P",
    category: "nvr",
    series: "AcuSense",
    visual: "nvr-1u",
    priceUsd: 389,
    priceTry: 13990,
    inStock: true,
    featuredRank: 4,
    badge: { en: "16-Ch PoE", tr: "16 Kanal PoE" },
    title: {
      en: "16-Ch AcuSense 4K PoE NVR Recorder",
      tr: "16 Kanal AcuSense 4K PoE NVR Kayıt Cihazı",
    },
    subtitle: {
      en: "160 Mbps incoming bandwidth with 16 built-in plug-and-play PoE ports",
      tr: "160 Mbps giriş bant genişliği ve 16 dahili tak-çalıştır PoE portu",
    },
    description: {
      en: "1U rackmount 16-channel AcuSense NVR with integrated 200 W PoE switch fabric, 4K HDMI output, and Motion Detection 2.0 across all channels. Stream individual channels directly into IPScans Cortex.",
      tr: "Dahili 200 W PoE switch yapısı, 4K HDMI çıkışı ve tüm kanallarda Hareket Algılama 2.0 sunan 1U 16 kanal AcuSense NVR. Her kanalı doğrudan IPScans Cortex'e RTSP olarak aktarabilirsiniz.",
    },
    specs: {
      resolutionOrChannels: "16 IP Channels · Up to 12 MP Decoding · 4K HDMI",
      lensOrPorts: "16× RJ45 PoE Ports + 1× Gigabit Uplink · 2× SATA",
      weatherRating: "1U Metal Rackmount Chassis (385 × 315 × 52 mm)",
      poeStandard: "16× IEEE 802.3af/at · 200 W Total PoE Budget",
      protocols: "ONVIF · ISAPI · SDK Port 8000 · RTSP · SNMP",
      aiAnalytics: "AcuSense Motion Detection 2.0, Facial Comparison (1-Ch)",
      storageOrThroughput: "160 Mbps In / 160 Mbps Out · 2× SATA (up to 20 TB)",
      powerConsumption: "≤ 15 W (without HDD & PoE)",
      operatingTemp: "-10 °C to +55 °C",
    },
    highlights: {
      en: [
        "16 independent PoE ports with 200 W power budget",
        "12-Ch @ 1080p or 2-Ch @ 12 MP simultaneous decoding",
        "Auto-discovered in IPscans+ with instant channel & port inventory",
      ],
      tr: [
        "200 W toplam güç bütçeli 16 bağımsız PoE kamera portu",
        "12 kanal 1080p veya 2 kanal 12 MP eşzamanlı kod çözme",
        "IPscans+ ile otomatik cihaz envanteri ve port denetimi",
      ],
    },
    compatibleApps: ["scanner", "cortex", "sentinel"],
  },
  {
    id: "hk-7732nxi-i4-s",
    slug: "ds-7732nxi-i4-s",
    sku: "DS-7732NXI-I4/S",
    category: "nvr",
    series: "Pro Series",
    visual: "nvr-2u",
    priceUsd: 890,
    priceTry: 31990,
    inStock: true,
    featuredRank: 5,
    badge: { en: "Cortex Verified", tr: "Cortex Onaylı" },
    title: {
      en: "32-Ch DeepinMind Enterprise 4K NVR",
      tr: "32 Kanal DeepinMind Kurumsal 4K NVR",
    },
    subtitle: {
      en: "256 Mbps dual-NIC throughput, 4× SATA RAID-ready & POS/ANPR metadata",
      tr: "256 Mbps çift Gigabit NIC, 4× SATA disk yuvası ve ANPR/AI meta verisi",
    },
    description: {
      en: "Enterprise 1.5U NVR built for multi-building campuses, factories, and control rooms. Dual Gigabit NICs allow isolated camera VLANs while feeding low-latency RTSP streams to IPScans Cortex.",
      tr: "Çok binalı kampüsler, fabrikalar ve kontrol merkezleri için geliştirilmiş kurumsal 1.5U NVR. Çift Gigabit ağ kartı ile izole kamera VLAN'ı kurarken IPScans Cortex'e düşük gecikmeli RTSP akışı sağlar.",
    },
    specs: {
      resolutionOrChannels: "32 IP Channels · Dual 4K HDMI + VGA Independent Out",
      lensOrPorts: "2× 1000M RJ45 NIC · 4× SATA · 16/4 Alarm I/O · RS-485",
      weatherRating: "1.5U Enterprise Rackmount (445 × 400 × 75 mm)",
      poeStandard: "External Managed PoE Switch Recommended (Dual NIC)",
      protocols: "ONVIF · ISAPI · SDK Port 8000 · RTSP · SNMP · iSCSI",
      aiAnalytics: "4-Ch Perimeter Protection, 4-Ch Facial Recognition, ANPR",
      storageOrThroughput: "256 Mbps In / 256 Mbps Out · 4× SATA (up to 40 TB)",
      powerConsumption: "≤ 20 W (without HDD)",
      operatingTemp: "-10 °C to +55 °C",
    },
    highlights: {
      en: [
        "Dual Gigabit Ethernet interfaces for VLAN segregation & failover",
        "Validated with IPScans Cortex 32-stream local AI rules engine",
        "ANPR metadata search & 16-channel alarm I/O integration",
      ],
      tr: [
        "Kamera VLAN izolasyonu ve yedeklilik için çift Gigabit NIC",
        "IPScans Cortex 32 akışlı yerel yapay zekâ kural motoru ile doğrulandı",
        "ANPR plaka arama ve 16 kanallı alarm I/O entegrasyonu",
      ],
    },
    compatibleApps: ["cortex", "lpr-pro", "scanner", "sentinel"],
  },
  {
    id: "hk-3e1510p-ei-m",
    slug: "ds-3e1510p-ei-m",
    sku: "DS-3E1510P-EI/M",
    category: "poe-switches",
    series: "Smart PoE",
    visual: "switch-8p",
    priceUsd: 118,
    priceTry: 4250,
    inStock: true,
    featuredRank: 8,
    title: {
      en: "8-Port Gigabit Smart Managed PoE Switch",
      tr: "8 Port Gigabit Akıllı Yönetilebilir PoE Switch",
    },
    subtitle: {
      en: "110 W PoE budget, 300 m extend mode, PoE Watchdog & 6 kV surge protection",
      tr: "110 W PoE bütçesi, 300 m uzak mesafe, PoE Watchdog ve 6 kV aşırı gerilim koruması",
    },
    description: {
      en: "Purpose-built CCTV network switch with automatic PoE Watchdog that reboots unresponsive cameras, port isolation to block broadcast storms, and 6 kV lightning surge protection.",
      tr: "Yanıt vermeyen kameraları otomatik yeniden başlatan PoE Watchdog, yayın fırtınalarını engelleyen port izolasyonu ve 6 kV yıldırım koruması ile CCTV ağları için özel olarak üretilmiştir.",
    },
    specs: {
      resolutionOrChannels: "10 Ports Total (8× Gigabit PoE + 2× Gigabit Uplink)",
      lensOrPorts: "8× 1000M PoE RJ45 · 2× 1000M RJ45 Uplink",
      weatherRating: "Fanless Metal Enclosure · 6 kV Surge Protection",
      poeStandard: "IEEE 802.3af/at · 110 W Total PoE Budget (30 W/port)",
      protocols: "SNMP · LLDP · VLAN · STP/RSTP · Port Isolation · DHCP Snooping",
      aiAnalytics: "Automatic PoE Watchdog & Cable Diagnostics",
      storageOrThroughput: "20 Gbps Switching Capacity · 14.88 Mpps",
      powerConsumption: "Max. 120 W (Full PoE Load)",
      operatingTemp: "-10 °C to +55 °C",
    },
    highlights: {
      en: [
        "300 m long-range PoE transmission mode for distant gate cameras",
        "Auto PoE Watchdog detects & restarts frozen IP cameras",
        "Full LLDP / SNMP topology visibility inside IPscans+",
      ],
      tr: [
        "Uzak bariyer kameraları için 300 m uzun mesafe PoE modu",
        "Donan IP kameraları algılayıp yeniden başlatan PoE Watchdog",
        "IPscans+ içinde tam LLDP / SNMP topoloji görünürlüğü",
      ],
    },
    compatibleApps: ["scanner", "sentinel"],
  },
  {
    id: "hk-3e1526p-ei-m",
    slug: "ds-3e1526p-ei-m",
    sku: "DS-3E1526P-EI/M",
    category: "poe-switches",
    series: "Smart PoE",
    visual: "switch-24p",
    priceUsd: 298,
    priceTry: 10750,
    inStock: true,
    featuredRank: 5,
    badge: { en: "IPscans+ Verified", tr: "IPscans+ Onaylı" },
    title: {
      en: "24-Port Gigabit Smart Managed PoE Switch",
      tr: "24 Port Gigabit Akıllı Yönetilebilir PoE Switch",
    },
    subtitle: {
      en: "370 W high-budget 1U rack switch with 2× Gigabit SFP fiber uplinks",
      tr: "370 W yüksek PoE bütçeli, 2× Gigabit SFP fiber uplink'li 1U rack switch",
    },
    description: {
      en: "Rackmount 24-port Gigabit PoE+ distribution switch delivering 370 W of clean power across 4K ColorVu and ANPR deployments. Dual Gigabit SFP cages link remote guardhouses over fiber.",
      tr: "4K ColorVu ve ANPR kurulumları için 370 W kesintisiz güç sağlayan 24 portlu 1U Gigabit PoE+ dağıtım switch'i. Çift Gigabit SFP yuvası ile uzak güvenlik kulübelerine fiber omurga bağlantısı kurar.",
    },
    specs: {
      resolutionOrChannels: "26 Ports Total (24× Gigabit PoE + 2× Gigabit SFP)",
      lensOrPorts: "24× 1000M PoE+ RJ45 · 2× 1000M SFP Fiber Uplink",
      weatherRating: "1U Rackmount Steel Chassis · 6 kV Surge Protection",
      poeStandard: "IEEE 802.3af/at · 370 W Total PoE Budget",
      protocols: "SNMP v1/v2c · LLDP · 802.1Q VLAN · QoS · Loop Guard",
      aiAnalytics: "PoE Watchdog, Link Aggregation & Port Mirroring",
      storageOrThroughput: "52 Gbps Switching Capacity · 38.69 Mpps",
      powerConsumption: "Max. 400 W (Full PoE Load)",
      operatingTemp: "0 °C to +45 °C",
    },
    highlights: {
      en: [
        "370 W PoE+ power handles 24 cameras including heated ANPR units",
        "802.1Q VLAN & port isolation align with IPScans Sentinel hardening",
        "Real-time MAC/vendor & SNMP telemetry verified in IPscans+",
      ],
      tr: [
        "370 W PoE+ gücüyle ısıtıcılı ANPR dahil 24 kamerayı rahatlıkla besler",
        "802.1Q VLAN ve port izolasyonu IPScans Sentinel sertleştirme ile uyumlu",
        "IPscans+ ile gerçek zamanlı MAC/üretici ve SNMP telemetrisi doğrulandı",
      ],
    },
    compatibleApps: ["scanner", "sentinel"],
  },
  {
    id: "hk-kd8003-ime1-surface",
    slug: "ds-kd8003-ime1-surface",
    sku: "DS-KD8003-IME1/Surface",
    category: "intercom",
    series: "Pro Series",
    visual: "intercom-modular",
    priceUsd: 245,
    priceTry: 8850,
    inStock: true,
    featuredRank: 10,
    title: {
      en: "Modular IP Video Intercom Door Station Kit",
      tr: "Modüler IP Görüntülü İnterkom Kapı İstasyonu Kiti",
    },
    subtitle: {
      en: "2MP 180° fisheye door station with dual lock relays & standard PoE",
      tr: "2MP 180° geniş açılı kamera, çift kapı rölesi ve standart PoE",
    },
    description: {
      en: "Second-generation modular IP video intercom with a 180° horizontal fisheye lens, WDR, noise-suppressed two-way audio, and two independent lock control relays for pedestrian and vehicle gates.",
      tr: "180° yatay balıkgözü kamera, WDR, gürültü engelleyici çift yönlü ses ve yaya/araç kapıları için iki bağımsız kilit rölesine sahip ikinci nesil modüler IP görüntülü interkom istasyonu.",
    },
    specs: {
      resolutionOrChannels: "2 MP HD Fisheye (1920 × 1080 · 180° HFOV)",
      lensOrPorts: "1× RJ45 PoE · 2× Lock Relays · 4× Alarm In · RS-485",
      weatherRating: "IP65 Weatherproof · Surface-Mount Aluminum Frame",
      poeStandard: "IEEE 802.3af Standard PoE / 12 VDC",
      protocols: "SIP · ISAPI · ONVIF · SDK Port 8000 · RTSP",
      aiAnalytics: "Tamper Alarm, Motion Snapshot & Door Contact Status",
      storageOrThroughput: "Dual-Stream RTSP · Expandable up to 8 Sub-Modules",
      powerConsumption: "Max. 10 W",
      operatingTemp: "-40 °C to +55 °C",
    },
    highlights: {
      en: [
        "Standard IEEE 802.3af PoE — no proprietary 2-wire distributor required",
        "RTSP feed integrates cleanly alongside NVR & IPScans Cortex",
        "Modular keypad, card reader, and nametag expansion support",
      ],
      tr: [
        "Standart IEEE 802.3af PoE — ek özel dağıtıcı gerektirmez",
        "RTSP görüntü akışı NVR ve IPScans Cortex ile doğrudan bütünleşir",
        "Modüler şifre paneli, kart okuyucu ve isimlik modülü desteği",
      ],
    },
    compatibleApps: ["scanner", "cortex"],
  },
  {
    id: "hk-k1t671m",
    slug: "ds-k1t671m",
    sku: "DS-K1T671M",
    category: "intercom",
    series: "Pro Series",
    visual: "face-terminal",
    priceUsd: 425,
    priceTry: 15290,
    inStock: true,
    featuredRank: 11,
    badge: { en: "MinMoe AI", tr: "MinMoe AI" },
    title: {
      en: "MinMoe 7\" Face Recognition Access Terminal",
      tr: "MinMoe 7\" Yüz Tanıma ve Geçiş Kontrol Terminali",
    },
    subtitle: {
      en: "0.2 s dual-lens anti-spoofing face recognition + Mifare card & SIP",
      tr: "0.2 sn çift lensli sahtecilik korumalı yüz tanıma + Mifare kart ve SIP",
    },
    description: {
      en: "High-capacity 7-inch LCD touch access terminal combining dual 2MP wide-angle lenses with deep-learning anti-spoofing, Mifare 13.56 MHz card reading, and 50,000-face onboard capacity.",
      tr: "Çift 2MP geniş açılı lens, derin öğrenme tabanlı fotoğraf/video sahtecilik koruması, Mifare 13.56 MHz kart okuyucu ve 50.000 yüz kapasitesini 7 inç dokunmatik ekranda birleştiren profesyonel geçiş terminali.",
    },
    specs: {
      resolutionOrChannels: "7\" IPS Touch Display · Dual 2 MP Wide-Angle Lenses",
      lensOrPorts: "1000M RJ45 · Wiegand · RS-485 · Lock Relay · Exit Button",
      weatherRating: "IP65 Weatherproof (Indoor / Outdoor Turnstile Ready)",
      poeStandard: "12–24 VDC (2 A) · Gigabit Ethernet",
      protocols: "ISAPI · SDK Port 8000 · SIP · EHome 5.0 · Wiegand",
      aiAnalytics: "< 0.2 s Face Recognition · Anti-Spoofing · 50,000 Faces",
      storageOrThroughput: "50,000 Faces · 50,000 Cards · 100,000 Event Logs",
      powerConsumption: "Max. 24 W",
      operatingTemp: "-30 °C to +60 °C",
    },
    highlights: {
      en: [
        "0.2-second recognition from 0.3 m to 3 m with ≥ 99% accuracy",
        "Blocks photo & mobile screen spoofing via dual IR/visible lenses",
        "ISAPI & Port 8000 audit ready for IPscans+ and Sentinel",
      ],
      tr: [
        "0.3 m – 3 m mesafeden %99+ doğrulukla 0.2 saniyede yüz tanıma",
        "Çift IR/görünür lens ile fotoğraf ve telefon ekranı sahteciliğini engeller",
        "IPscans+ ve Sentinel ile ISAPI ve Port 8000 güvenlik denetimine hazır",
      ],
    },
    compatibleApps: ["scanner", "sentinel"],
  },
];

export function localizedField(text: BilingualText, locale: Locale): string {
  return locale === "tr" ? text.tr : text.en;
}

export function getProductById(id: string): HikvisionProduct | undefined {
  return hikvisionCatalog.find((product) => product.id === id);
}

export function getProductBySku(sku: string): HikvisionProduct | undefined {
  const normalized = sku.trim().toUpperCase();
  return hikvisionCatalog.find((product) => product.sku.toUpperCase() === normalized);
}

export function formatHardwarePrice(
  amount: number,
  currency: "TRY" | "USD",
  locale: Locale,
): string {
  const intlLocale = locale === "tr" ? "tr-TR" : "en-US";
  return new Intl.NumberFormat(intlLocale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
