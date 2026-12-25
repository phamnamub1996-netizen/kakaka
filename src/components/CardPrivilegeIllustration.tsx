interface CardPrivilegeIllustrationProps {
  illustrationKey: string;
  figureLabel: string;
  caption: string;
}

function CardTodayArtwork() {
  return (
    <svg
      viewBox="0 0 640 240"
      role="img"
      aria-hidden="true"
      className="h-auto w-full"
    >
      <defs>
        <linearGradient id="paperWash1" x1="0" y1="0" x2="640" y2="240" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f6f9f9" />
          <stop offset="100%" stopColor="#ebf4f6" />
        </linearGradient>
        <linearGradient id="cardFace1" x1="170" y1="44" x2="470" y2="196" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#083a56" />
          <stop offset="55%" stopColor="#076a7c" />
          <stop offset="100%" stopColor="#084866" />
        </linearGradient>
        <linearGradient id="goldBar1" x1="205" y1="92" x2="255" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e5c77c" />
          <stop offset="100%" stopColor="#b58934" />
        </linearGradient>
      </defs>

      <rect width="640" height="240" fill="url(#paperWash1)" />

      {/* Subtle architectural horizon arcs */}
      <g fill="none" stroke="#077d8e" strokeOpacity="0.14" strokeWidth="1.2">
        <circle cx="520" cy="40" r="96" />
        <circle cx="520" cy="40" r="134" />
        <circle cx="115" cy="215" r="88" />
      </g>

      {/* Soft ground shadow */}
      <ellipse cx="320" cy="204" rx="142" ry="11" fill="#083a56" fillOpacity="0.1" />

      {/* Back stationery sheet */}
      <rect
        x="154"
        y="56"
        width="284"
        height="136"
        rx="14"
        fill="#fdfcf9"
        stroke="#077d8e"
        strokeOpacity="0.22"
        strokeWidth="1.2"
        transform="rotate(-4 296 124)"
      />

      {/* Stylized member card */}
      <rect
        x="184"
        y="42"
        width="278"
        height="148"
        rx="16"
        fill="url(#cardFace1)"
        stroke="#b58934"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />

      {/* Fine embossed curves inside card */}
      <path
        d="M362 42 C398 86, 412 142, 462 162"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.14"
        strokeWidth="1.2"
      />
      <path
        d="M392 42 C416 74, 434 114, 462 132"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.1"
        strokeWidth="1.2"
      />

      {/* Gold EMV chip motif */}
      <rect x="212" y="92" width="38" height="28" rx="5" fill="url(#goldBar1)" />
      <path
        d="M212 106 H250 M225 92 V120 M237 92 V120"
        stroke="#6d4f13"
        strokeOpacity="0.45"
        strokeWidth="1"
      />

      {/* Abstract card number lines (pure vector, no text overlay) */}
      <g stroke="#ffffff" strokeLinecap="round">
        <line x1="212" y1="68" x2="262" y2="68" strokeOpacity="0.82" strokeWidth="3.2" />
        <line x1="212" y1="142" x2="252" y2="142" strokeOpacity="0.48" strokeWidth="2.4" />
        <line x1="266" y1="142" x2="306" y2="142" strokeOpacity="0.48" strokeWidth="2.4" />
        <line x1="320" y1="142" x2="360" y2="142" strokeOpacity="0.48" strokeWidth="2.4" />
        <line x1="212" y1="164" x2="294" y2="164" strokeOpacity="0.65" strokeWidth="2.6" />
      </g>

      {/* Gold crest circle */}
      <circle cx="420" cy="74" r="14" fill="none" stroke="#e5c77c" strokeOpacity="0.7" strokeWidth="1.4" />
      <circle cx="420" cy="74" r="5" fill="#e5c77c" fillOpacity="0.85" />
    </svg>
  );
}

function TierUpgradeArtwork() {
  return (
    <svg
      viewBox="0 0 640 240"
      role="img"
      aria-hidden="true"
      className="h-auto w-full"
    >
      <defs>
        <linearGradient id="paperWash2" x1="0" y1="0" x2="640" y2="240" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#faf8f3" />
          <stop offset="100%" stopColor="#edf6f8" />
        </linearGradient>
        <linearGradient id="stepDiamond" x1="450" y1="54" x2="538" y2="196" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#083a56" />
          <stop offset="100%" stopColor="#076a7c" />
        </linearGradient>
      </defs>

      <rect width="640" height="240" fill="url(#paperWash2)" />

      {/* Baseline */}
      <line x1="76" y1="198" x2="564" y2="198" stroke="#083a56" strokeOpacity="0.18" strokeWidth="1.4" />

      {/* Ascending trajectory arc */}
      <path
        d="M128 148 C220 132, 344 96, 488 46"
        fill="none"
        stroke="#b58934"
        strokeWidth="1.8"
        strokeDasharray="4 5"
      />
      <polygon points="494,44 482,42 486,52" fill="#b58934" />

      {/* Step 1: Member */}
      <rect x="96" y="152" width="88" height="46" rx="8" fill="#f2eadb" stroke="#c8b18a" strokeWidth="1.2" />
      <circle cx="140" cy="134" r="6" fill="#c8b18a" />

      {/* Step 2: Gold */}
      <rect x="212" y="124" width="88" height="74" rx="8" fill="#f5e6bf" stroke="#b58934" strokeWidth="1.2" />
      <circle cx="256" cy="106" r="6.5" fill="#b58934" />

      {/* Step 3: Platinum */}
      <rect x="328" y="92" width="88" height="106" rx="8" fill="#dff0f3" stroke="#077d8e" strokeWidth="1.2" />
      <circle cx="372" cy="74" r="7" fill="#077d8e" />

      {/* Step 4: Diamond */}
      <rect x="444" y="58" width="94" height="140" rx="8" fill="url(#stepDiamond)" stroke="#b58934" strokeOpacity="0.7" strokeWidth="1.4" />
      {/* Diamond geometric crown */}
      <polygon
        points="491,30 502,42 491,52 480,42"
        fill="#e5c77c"
        stroke="#8d681c"
        strokeWidth="1"
      />

      {/* Minimal structural lines inside bars */}
      <g strokeOpacity="0.3" strokeWidth="1.4" strokeLinecap="round">
        <line x1="116" y1="174" x2="164" y2="174" stroke="#7d643e" />
        <line x1="232" y1="146" x2="280" y2="146" stroke="#85611a" />
        <line x1="348" y1="114" x2="396" y2="114" stroke="#075a68" />
        <line x1="466" y1="84" x2="516" y2="84" stroke="#ffffff" />
        <line x1="466" y1="98" x2="504" y2="98" stroke="#ffffff" />
      </g>
    </svg>
  );
}

function TenureMilestonesArtwork() {
  return (
    <svg
      viewBox="0 0 640 240"
      role="img"
      aria-hidden="true"
      className="h-auto w-full"
    >
      <defs>
        <linearGradient id="paperWash3" x1="0" y1="0" x2="640" y2="240" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5fafb" />
          <stop offset="100%" stopColor="#f7f3e9" />
        </linearGradient>
      </defs>

      <rect width="640" height="240" fill="url(#paperWash3)" />

      {/* Concentric calendar rings */}
      <g fill="none" stroke="#077d8e" strokeOpacity="0.12" strokeWidth="1.2">
        <circle cx="320" cy="120" r="88" />
        <circle cx="320" cy="120" r="144" />
      </g>

      {/* Main horizontal tenure track */}
      <line x1="88" y1="126" x2="552" y2="126" stroke="#083a56" strokeOpacity="0.18" strokeWidth="2" />
      <line x1="88" y1="126" x2="460" y2="126" stroke="#077d8e" strokeWidth="2.5" strokeLinecap="round" />

      {/* Subtle wave connecting the four points */}
      <path
        d="M116 126 C168 86, 200 86, 252 126 C304 166, 336 166, 388 126 C440 86, 472 86, 524 126"
        fill="none"
        stroke="#b58934"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />

      {/* 4 milestone nodes (3 / 6 / 12 / 36) */}
      <g>
        <circle cx="116" cy="126" r="16" fill="#ffffff" stroke="#077d8e" strokeWidth="2" />
        <circle cx="116" cy="126" r="5" fill="#077d8e" />

        <circle cx="252" cy="126" r="19" fill="#ffffff" stroke="#077d8e" strokeWidth="2.2" />
        <circle cx="252" cy="126" r="6.5" fill="#077d8e" />

        <circle cx="388" cy="126" r="22" fill="#fdfcf9" stroke="#b58934" strokeWidth="2.4" />
        <circle cx="388" cy="126" r="8" fill="#b58934" />

        <circle cx="524" cy="126" r="26" fill="#083a56" stroke="#e5c77c" strokeWidth="2.4" />
        <polygon points="524,114 532,126 524,138 516,126" fill="#e5c77c" />
      </g>

      {/* Clean numeric ticks under nodes */}
      <g fill="#466a78" fontFamily="Plus Jakarta Sans, sans-serif" fontSize="12" fontWeight="600" textAnchor="middle">
        <text x="116" y="168">3T</text>
        <text x="252" y="168">6T</text>
        <text x="388" y="168">12T</text>
        <text x="524" y="168" fill="#083a56">36T</text>
      </g>
    </svg>
  );
}

function HandbookScenariosArtwork() {
  return (
    <svg
      viewBox="0 0 640 240"
      role="img"
      aria-hidden="true"
      className="h-auto w-full"
    >
      <defs>
        <linearGradient id="paperWash4" x1="0" y1="0" x2="640" y2="240" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#faf9f5" />
          <stop offset="100%" stopColor="#eaf5f7" />
        </linearGradient>
      </defs>

      <rect width="640" height="240" fill="url(#paperWash4)" />

      {/* 4 clean architectural vignette tiles representing Stay, Mobility, Booking, Support */}
      {/* Tile 1: Stay (Resort pavilion) */}
      <g transform="translate(64 46)">
        <rect width="114" height="148" rx="14" fill="#ffffff" stroke="#077d8e" strokeOpacity="0.2" strokeWidth="1.2" />
        <path d="M26 94 H88 M34 94 V68 L57 52 L80 68 V94" fill="none" stroke="#083a56" strokeWidth="2" strokeLinejoin="round" />
        <path d="M49 94 V78 H65 V94" fill="#e5f4f6" stroke="#077d8e" strokeWidth="1.6" />
        <circle cx="77" cy="44" r="6" fill="#e5c77c" />
        <line x1="30" y1="114" x2="84" y2="114" stroke="#077d8e" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
        <line x1="40" y1="126" x2="74" y2="126" stroke="#083a56" strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Tile 2: Mobility (Electric vehicle silhouette + route line) */}
      <g transform="translate(198 46)">
        <rect width="114" height="148" rx="14" fill="#ffffff" stroke="#077d8e" strokeOpacity="0.2" strokeWidth="1.2" />
        <path
          d="M24 88 H90 L84 72 C82 67 78 64 72 64 H44 C38 64 34 67 32 72 Z"
          fill="#edf7f9"
          stroke="#083a56"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="38" cy="90" r="6" fill="#083a56" />
        <circle cx="76" cy="90" r="6" fill="#083a56" />
        <path d="M55 44 L49 55 H57 L53 64" fill="none" stroke="#b58934" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="30" y1="114" x2="84" y2="114" stroke="#077d8e" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
        <line x1="40" y1="126" x2="74" y2="126" stroke="#083a56" strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Tile 3: Booking (Calendar / concierge reservation) */}
      <g transform="translate(332 46)">
        <rect width="114" height="148" rx="14" fill="#ffffff" stroke="#077d8e" strokeOpacity="0.2" strokeWidth="1.2" />
        <rect x="30" y="52" width="54" height="44" rx="6" fill="#f7f4eb" stroke="#083a56" strokeWidth="2" />
        <line x1="30" y1="66" x2="84" y2="66" stroke="#083a56" strokeWidth="1.6" />
        <line x1="43" y1="46" x2="43" y2="56" stroke="#083a56" strokeWidth="2" strokeLinecap="round" />
        <line x1="71" y1="46" x2="71" y2="56" stroke="#083a56" strokeWidth="2" strokeLinecap="round" />
        <path d="M48 80 L54 86 L67 73" fill="none" stroke="#077d8e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="30" y1="114" x2="84" y2="114" stroke="#077d8e" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
        <line x1="40" y1="126" x2="74" y2="126" stroke="#083a56" strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Tile 4: Support (Concierge headset / dialogue) */}
      <g transform="translate(466 46)">
        <rect width="114" height="148" rx="14" fill="#083a56" stroke="#b58934" strokeOpacity="0.5" strokeWidth="1.2" />
        <path d="M35 80 V72 C35 59 45 49 57 49 C69 49 79 59 79 72 V80" fill="none" stroke="#e5c77c" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="30" y="74" width="9" height="16" rx="4" fill="#e5c77c" />
        <rect x="75" y="74" width="9" height="16" rx="4" fill="#e5c77c" />
        <path d="M79 88 C79 95 72 99 62 99 H55" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="30" y1="116" x2="84" y2="116" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
        <line x1="40" y1="128" x2="74" y2="128" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function FallbackArtwork() {
  return (
    <svg
      viewBox="0 0 640 220"
      role="img"
      aria-hidden="true"
      className="h-auto w-full"
    >
      <rect width="640" height="220" fill="#f3f8f9" />
      <rect x="248" y="56" width="144" height="108" rx="12" fill="#ffffff" stroke="#077d8e" strokeOpacity="0.3" strokeWidth="1.5" />
      <line x1="320" y1="68" x2="320" y2="152" stroke="#077d8e" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="268" y1="90" x2="306" y2="90" stroke="#083a56" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
      <line x1="268" y1="108" x2="300" y2="108" stroke="#083a56" strokeOpacity="0.22" strokeWidth="2" strokeLinecap="round" />
      <line x1="334" y1="90" x2="372" y2="90" stroke="#b58934" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
      <line x1="334" y1="108" x2="366" y2="108" stroke="#083a56" strokeOpacity="0.22" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const ARTWORK_MAP: Record<string, () => React.JSX.Element> = {
  'card-today': CardTodayArtwork,
  'tier-upgrade': TierUpgradeArtwork,
  'tenure-milestones': TenureMilestonesArtwork,
  'handbook-scenarios': HandbookScenariosArtwork,
};

export default function CardPrivilegeIllustration({
  illustrationKey,
  figureLabel,
  caption,
}: CardPrivilegeIllustrationProps) {
  const Artwork = ARTWORK_MAP[illustrationKey] ?? FallbackArtwork;

  return (
    <figure className="my-6">
      <div className="overflow-hidden rounded-2xl border border-brand/12 bg-[#f7fafb]">
        <Artwork />
      </div>
      <figcaption className="mt-2.5 flex items-baseline gap-2 px-1 text-[12.5px] leading-relaxed font-normal text-muted">
        <span className="shrink-0 font-bold text-brand-deep">
          {figureLabel}.
        </span>
        <span>{caption}</span>
      </figcaption>
    </figure>
  );
}
