import type { ProductVisualKind } from "@/content/hikvision-catalog";

interface ProductVisualProps {
  kind: ProductVisualKind;
  sku: string;
  compact?: boolean;
  className?: string;
}

function BlueprintGrid({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`grid-${id}`} width="16" height="16" patternUnits="userSpaceOnUse">
        <path
          d="M 16 0 L 0 0 0 16"
          fill="none"
          stroke="var(--color-line)"
          strokeWidth="0.75"
        />
      </pattern>
      <radialGradient id={`glow-${id}`} cx="50%" cy="46%" r="52%">
        <stop offset="0%" stopColor="var(--color-signal)" stopOpacity="0.16" />
        <stop offset="65%" stopColor="var(--color-signal-cyan)" stopOpacity="0.04" />
        <stop offset="100%" stopColor="var(--color-signal)" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`body-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="var(--color-surface)" />
        <stop offset="100%" stopColor="var(--color-surface-2)" />
      </linearGradient>
      <linearGradient id={`lens-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1b2333" />
        <stop offset="55%" stopColor="#0b0f18" />
        <stop offset="100%" stopColor="#1e3a8a" />
      </linearGradient>
    </defs>
  );
}

export function ProductVisual({ kind, sku, compact = false, className = "" }: ProductVisualProps) {
  const safeId = sku.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();

  return (
    <div
      className={`relative overflow-hidden rounded-[18px] border border-line bg-surface-dim ${
        compact ? "h-16 w-20 shrink-0 rounded-[12px]" : "aspect-[16/10] w-full"
      } ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 320 200"
        className="h-full w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        focusable="false"
      >
        <BlueprintGrid id={safeId} />
        <rect width="320" height="200" fill={`url(#grid-${safeId})`} />
        <rect width="320" height="200" fill={`url(#glow-${safeId})`} />

        {/* Subtle technical corner reticles */}
        {!compact && (
          <g stroke="var(--color-line-2)" strokeWidth="1">
            <path d="M16 26V16h10M294 16h10v10M16 174v10h10M294 184h10v-10" />
          </g>
        )}

        {kind === "bullet" && (
          <g>
            {/* Wall mount bracket */}
            <rect x="46" y="76" width="14" height="58" rx="4" fill={`url(#body-${safeId})`} stroke="var(--color-line-3)" strokeWidth="1.6" />
            <path d="M60 98h36l16-14h14" stroke="var(--color-ink-3)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="96" cy="98" r="6" fill="var(--color-surface)" stroke="var(--color-line-3)" strokeWidth="1.5" />
            {/* Sunshield */}
            <path d="M114 68h118l16 14H114z" fill="var(--color-surface-3)" stroke="var(--color-line-3)" strokeWidth="1.5" strokeLinejoin="round" />
            {/* Main camera cylinder */}
            <rect x="116" y="78" width="114" height="52" rx="10" fill={`url(#body-${safeId})`} stroke="var(--color-ink-3)" strokeWidth="1.8" />
            {/* Front optical bezel */}
            <rect x="218" y="80" width="22" height="48" rx="6" fill="#0d111a" stroke="var(--color-line-3)" strokeWidth="1.5" />
            <ellipse cx="232" cy="104" rx="8" ry="16" fill={`url(#lens-${safeId})`} stroke="var(--color-signal)" strokeWidth="1.4" />
            <ellipse cx="233" cy="99" rx="2.5" ry="5" fill="var(--color-signal-cyan)" opacity="0.65" />
            {/* ColorVu warm light LED */}
            <circle cx="225" cy="117" r="2.5" fill="#f79009" />
            {/* Accent brand stripe */}
            <line x1="132" y1="96" x2="196" y2="96" stroke="var(--color-signal)" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="132" y1="106" x2="176" y2="106" stroke="var(--color-line-2)" strokeWidth="2" strokeLinecap="round" />
            <circle cx="132" cy="118" r="2.5" fill="var(--color-ok)" />
          </g>
        )}

        {kind === "turret" && (
          <g>
            {/* Outer turret base collar */}
            <ellipse cx="160" cy="148" rx="66" ry="16" fill="var(--color-surface-3)" stroke="var(--color-line-3)" strokeWidth="1.5" />
            <path d="M96 146c0-44 28-82 64-82s64 38 64 82" fill={`url(#body-${safeId})`} stroke="var(--color-ink-3)" strokeWidth="1.8" />
            {/* Eyeball sphere */}
            <circle cx="160" cy="106" r="40" fill={`url(#body-${safeId})`} stroke="var(--color-line-3)" strokeWidth="1.6" />
            {/* Dark optical face */}
            <circle cx="160" cy="104" r="26" fill="#0d111a" stroke="var(--color-line-3)" strokeWidth="1.4" />
            <circle cx="160" cy="104" r="15" fill={`url(#lens-${safeId})`} stroke="var(--color-signal)" strokeWidth="1.6" />
            <circle cx="160" cy="104" r="6" fill="#07080b" />
            <circle cx="165" cy="98" r="2.8" fill="var(--color-signal-cyan)" opacity="0.8" />
            {/* Warm supplemental LED + Mic */}
            <circle cx="144" cy="116" r="3" fill="#f79009" />
            <circle cx="176" cy="116" r="2" fill="var(--color-ink-3)" />
            {/* Accent ring */}
            <path d="M126 140h68" stroke="var(--color-signal)" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          </g>
        )}

        {kind === "dome" && (
          <g>
            {/* IK10 metal base */}
            <ellipse cx="160" cy="144" rx="70" ry="18" fill={`url(#body-${safeId})`} stroke="var(--color-ink-3)" strokeWidth="1.8" />
            <ellipse cx="160" cy="138" rx="60" ry="13" fill="var(--color-surface-3)" stroke="var(--color-line-2)" strokeWidth="1.2" />
            {/* Transparent polycarbonate bubble */}
            <path d="M104 136a56 56 0 0 1 112 0" fill="var(--color-signal)" fillOpacity="0.06" stroke="var(--color-ink-3)" strokeWidth="1.6" />
            {/* Inner gimbal & lens */}
            <circle cx="160" cy="114" r="24" fill="#101522" stroke="var(--color-line-3)" strokeWidth="1.4" />
            <circle cx="160" cy="112" r="13" fill={`url(#lens-${safeId})`} stroke="var(--color-signal-cyan)" strokeWidth="1.5" />
            <circle cx="164" cy="107" r="2.5" fill="#ffffff" opacity="0.7" />
            {/* Specular highlight arc on dome glass */}
            <path d="M122 104a42 42 0 0 1 32-24" stroke="var(--color-surface)" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
            {/* Security torx screws */}
            <circle cx="106" cy="143" r="2.2" fill="var(--color-ink-3)" />
            <circle cx="214" cy="143" r="2.2" fill="var(--color-ink-3)" />
          </g>
        )}

        {kind === "anpr-box" && (
          <g>
            {/* Heavy NEMA 4X housing */}
            <path d="M62 60h176l16 14H62z" fill="var(--color-surface-3)" stroke="var(--color-line-3)" strokeWidth="1.5" strokeLinejoin="round" />
            <rect x="64" y="72" width="174" height="66" rx="10" fill={`url(#body-${safeId})`} stroke="var(--color-ink-3)" strokeWidth="1.8" />
            {/* Front optical & IR array face */}
            <rect x="218" y="74" width="26" height="62" rx="6" fill="#0c1018" stroke="var(--color-line-3)" strokeWidth="1.4" />
            <circle cx="231" cy="96" r="11" fill={`url(#lens-${safeId})`} stroke="var(--color-signal)" strokeWidth="1.6" />
            <circle cx="234" cy="92" r="2.5" fill="var(--color-signal-cyan)" />
            {/* Dual high-power ANPR IR illuminators */}
            <circle cx="226" cy="120" r="3.2" fill="#f04438" opacity="0.85" />
            <circle cx="236" cy="120" r="3.2" fill="#f04438" opacity="0.85" />
            {/* Mounting foot */}
            <path d="M128 138v22h42v-22" fill="var(--color-surface-3)" stroke="var(--color-line-3)" strokeWidth="1.5" />
            <rect x="112" y="158" width="74" height="8" rx="3" fill="var(--color-ink-3)" opacity="0.45" />
            {/* Live LPR plate recognition HUD badge */}
            <rect x="82" y="88" width="96" height="24" rx="5" fill="var(--color-signal-soft)" stroke="var(--color-signal)" strokeWidth="1.2" />
            <rect x="82" y="88" width="14" height="24" rx="4" fill="var(--color-signal)" />
            <text x="136" y="104" textAnchor="middle" fill="var(--color-ink)" fontSize="10" fontFamily="monospace" fontWeight="700">
              34 IPS 2026
            </text>
            <circle cx="86" cy="124" r="2.5" fill="var(--color-ok)" />
            <line x1="96" y1="124" x2="156" y2="124" stroke="var(--color-line-2)" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {kind === "anpr-bullet" && (
          <g>
            {/* Bracket */}
            <rect x="44" y="74" width="14" height="60" rx="4" fill={`url(#body-${safeId})`} stroke="var(--color-line-3)" strokeWidth="1.5" />
            <path d="M58 102h34l14-14h12" stroke="var(--color-ink-3)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            {/* Extended varifocal barrel */}
            <rect x="108" y="72" width="136" height="58" rx="10" fill={`url(#body-${safeId})`} stroke="var(--color-ink-3)" strokeWidth="1.8" />
            <path d="M106 64h144l14 12H106z" fill="var(--color-surface-3)" stroke="var(--color-line-3)" strokeWidth="1.4" strokeLinejoin="round" />
            {/* Front lens & IR ring */}
            <rect x="228" y="74" width="22" height="54" rx="5" fill="#0d111a" stroke="var(--color-line-3)" strokeWidth="1.4" />
            <ellipse cx="240" cy="101" rx="7" ry="15" fill={`url(#lens-${safeId})`} stroke="var(--color-signal)" strokeWidth="1.5" />
            {/* Plate tag */}
            <rect x="122" y="88" width="84" height="22" rx="4" fill="var(--color-signal-soft)" stroke="var(--color-signal)" strokeWidth="1.1" />
            <text x="164" y="103" textAnchor="middle" fill="var(--color-ink)" fontSize="9.5" fontFamily="monospace" fontWeight="700">
              ANPR · 50FPS
            </text>
            <circle cx="126" cy="120" r="2.4" fill="var(--color-ok)" />
          </g>
        )}

        {(kind === "nvr-1u" || kind === "nvr-2u") && (
          <g>
            {/* Rack ears */}
            <rect x="34" y={kind === "nvr-2u" ? 64 : 74} width="12" height={kind === "nvr-2u" ? 72 : 52} rx="2" fill="var(--color-surface-3)" stroke="var(--color-line-3)" strokeWidth="1.4" />
            <rect x="274" y={kind === "nvr-2u" ? 64 : 74} width="12" height={kind === "nvr-2u" ? 72 : 52} rx="2" fill="var(--color-surface-3)" stroke="var(--color-line-3)" strokeWidth="1.4" />
            {/* Chassis */}
            <rect
              x="46"
              y={kind === "nvr-2u" ? 62 : 72}
              width="228"
              height={kind === "nvr-2u" ? 76 : 56}
              rx="8"
              fill="#0d111a"
              stroke="var(--color-ink-3)"
              strokeWidth="1.8"
            />
            {/* Front faceplate bevel */}
            <rect
              x="54"
              y={kind === "nvr-2u" ? 70 : 80}
              width="212"
              height={kind === "nvr-2u" ? 60 : 40}
              rx="4"
              fill="#151b28"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1"
            />
            {/* Drive bay vents / indicators */}
            {[0, 1, 2, 3].map((i) => (
              <g key={i} transform={`translate(${66 + i * 32}, ${kind === "nvr-2u" ? 82 : 88})`}>
                <rect width="24" height={kind === "nvr-2u" ? 36 : 24} rx="3" fill="#0b0f18" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                <line x1="5" y1="7" x2="19" y2="7" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
                <line x1="5" y1="12" x2="19" y2="12" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
                <circle cx="19" cy={kind === "nvr-2u" ? 30 : 18} r="2" fill={i < 2 || kind === "nvr-2u" ? "var(--color-ok)" : "var(--color-signal)"} />
              </g>
            ))}
            {/* Status LEDs & USB */}
            <circle cx="212" cy={kind === "nvr-2u" ? 88 : 94} r="3" fill="var(--color-ok)" />
            <circle cx="224" cy={kind === "nvr-2u" ? 88 : 94} r="3" fill="var(--color-signal-cyan)" />
            <circle cx="236" cy={kind === "nvr-2u" ? 88 : 94} r="3" fill="var(--color-signal)" />
            <rect x="208" y={kind === "nvr-2u" ? 104 : 104} width="16" height="7" rx="1.5" fill="#090c12" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
            <rect x="230" y={kind === "nvr-2u" ? 104 : 104} width="24" height="7" rx="3.5" fill="var(--color-signal)" opacity="0.85" />
            {/* Label */}
            <text x="160" y="158" textAnchor="middle" fill="var(--color-ink-3)" fontSize="9.5" fontFamily="monospace">
              {kind === "nvr-2u" ? "32-CH · 4× SATA · DUAL NIC" : "16-CH · 16× PoE · 4K HDMI"}
            </text>
          </g>
        )}

        {(kind === "switch-8p" || kind === "switch-24p") && (
          <g>
            {/* Switch metal chassis */}
            <rect x="38" y="72" width="244" height="56" rx="8" fill="#101521" stroke="var(--color-ink-3)" strokeWidth="1.8" />
            <rect x="46" y="80" width="228" height="40" rx="4" fill="#171d2c" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            {/* Status LED block */}
            <circle cx="58" cy="92" r="2.4" fill="var(--color-ok)" />
            <circle cx="58" cy="102" r="2.4" fill="var(--color-signal-cyan)" />
            <circle cx="58" cy="112" r="2.4" fill="#f79009" />
            {/* RJ45 PoE port array */}
            {kind === "switch-8p"
              ? Array.from({ length: 8 }).map((_, i) => (
                  <g key={i} transform={`translate(${74 + i * 18}, 90)`}>
                    <rect width="13" height="16" rx="2" fill="#090c14" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
                    <circle cx="3.5" cy="3" r="1.3" fill="var(--color-ok)" />
                    <circle cx="9.5" cy="3" r="1.3" fill="#f79009" />
                  </g>
                ))
              : Array.from({ length: 12 }).map((_, i) => (
                  <g key={i} transform={`translate(${72 + i * 13}, 85)`}>
                    <rect width="10" height="12" rx="1.5" fill="#090c14" stroke="rgba(255,255,255,0.26)" strokeWidth="0.9" />
                    <rect y="16" width="10" height="12" rx="1.5" fill="#090c14" stroke="rgba(255,255,255,0.26)" strokeWidth="0.9" />
                    <circle cx="5" cy="3" r="1.1" fill="var(--color-ok)" />
                    <circle cx="5" cy="19" r="1.1" fill="var(--color-signal-cyan)" />
                  </g>
                ))}
            {/* Uplink / SFP ports */}
            <rect x="234" y="89" width="14" height="18" rx="2" fill="#070a10" stroke="var(--color-signal)" strokeWidth="1.2" />
            <rect x="252" y="89" width="14" height="18" rx="2" fill="#070a10" stroke="var(--color-signal-cyan)" strokeWidth="1.2" />
            <text x="160" y="152" textAnchor="middle" fill="var(--color-ink-3)" fontSize="9.5" fontFamily="monospace">
              {kind === "switch-24p" ? "24× PoE+ · 2× SFP · 370W" : "8× PoE+ · 2× GbE · 110W"}
            </text>
          </g>
        )}

        {kind === "intercom-modular" && (
          <g>
            {/* Surface mount frame */}
            <rect x="116" y="26" width="88" height="148" rx="12" fill={`url(#body-${safeId})`} stroke="var(--color-ink-3)" strokeWidth="1.8" />
            <rect x="124" y="34" width="72" height="132" rx="8" fill="#101521" stroke="var(--color-line-2)" strokeWidth="1.2" />
            {/* Fisheye camera module */}
            <circle cx="160" cy="64" r="16" fill={`url(#lens-${safeId})`} stroke="var(--color-signal)" strokeWidth="1.5" />
            <circle cx="160" cy="64" r="6" fill="#07080b" />
            <circle cx="164" cy="59" r="2.2" fill="var(--color-signal-cyan)" />
            {/* Speaker grille */}
            {[0, 1, 2].map((row) => (
              <line
                key={row}
                x1="138"
                y1={96 + row * 6}
                x2="182"
                y2={96 + row * 6}
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            ))}
            {/* Nametag & backlit call button */}
            <rect x="136" y="126" width="48" height="24" rx="5" fill="#1c2436" stroke="var(--color-signal)" strokeWidth="1.2" />
            <circle cx="174" cy="138" r="4" fill="var(--color-signal-cyan)" />
            <line x1="142" y1="138" x2="162" y2="138" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {kind === "face-terminal" && (
          <g>
            {/* Terminal sleek body */}
            <rect x="112" y="22" width="96" height="156" rx="14" fill="#0d111a" stroke="var(--color-ink-3)" strokeWidth="1.8" />
            {/* Dual anti-spoofing cameras at top */}
            <circle cx="148" cy="36" r="4.5" fill={`url(#lens-${safeId})`} stroke="var(--color-signal)" strokeWidth="1.2" />
            <circle cx="172" cy="36" r="4.5" fill={`url(#lens-${safeId})`} stroke="var(--color-signal-cyan)" strokeWidth="1.2" />
            {/* 7-inch IPS screen */}
            <rect x="122" y="48" width="76" height="92" rx="6" fill="#131c30" stroke="var(--color-signal)" strokeOpacity="0.45" strokeWidth="1.2" />
            {/* Face recognition targeting frame */}
            <path d="M142 74v-8h8M178 74v-8h-8M142 106v8h8M178 106v8h-8" stroke="var(--color-signal-cyan)" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="160" cy="86" r="10" stroke="var(--color-signal)" strokeWidth="1.4" />
            <path d="M146 110c3-7 25-7 28 0" stroke="var(--color-signal)" strokeWidth="1.4" strokeLinecap="round" />
            <text x="160" y="130" textAnchor="middle" fill="var(--color-ok)" fontSize="8.5" fontFamily="monospace" fontWeight="700">
              0.2s VERIFIED
            </text>
            {/* Mifare RFID card zone */}
            <rect x="132" y="148" width="56" height="18" rx="4" fill="#171f30" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
            <text x="160" y="160" textAnchor="middle" fill="rgba(255,255,255,0.65)" fontSize="7.5" fontFamily="monospace">
              MIFARE NFC
            </text>
          </g>
        )}
      </svg>

      {!compact && (
        <div className="pointer-events-none absolute bottom-2.5 start-3 rounded-md bg-[var(--surface-glass)] px-2 py-0.5 text-[0.72rem] font-medium tracking-wide text-ink-2 backdrop-blur-md ds-mono">
          {sku}
        </div>
      )}
    </div>
  );
}
