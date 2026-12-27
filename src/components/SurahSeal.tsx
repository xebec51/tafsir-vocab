const names: Record<string, string> = {
  "Al-Hijr": "الحِجْر",
  "An-Nahl": "النَّحْل"
};

export default function SurahSeal({ surah }: { surah?: string | null }) {
  const label = surah && names[surah];
  return (
    <div className="surah-seal" aria-hidden="true">
      <svg viewBox="-140 -140 280 280" fill="none" stroke="currentColor" strokeWidth=".9">
        <defs>
          <g id="seal-petal">
            <path d="M0-83 24-105 0-134 -24-105Z" fill="#185348" />
            <path d="M0-89 18-105 0-126 -18-105Z" />
            <path d="M0-94Q-18-109 0-116Q18-109 0-94Z" fill="#be9b56" />
            <path d="M0-97V-112M-4-107L0-102 4-107" stroke="#174339" />
            <path d="M0-83 0-74 15-71 28-82 24-105 0-83Z" fill="#286256" />
            <path d="M6-80 19-94 21-83 15-77Z" />
            <circle cy="-80" r="2" fill="currentColor" />
            <path d="M24-105 33-117 42-103 33-96Z" />
            <circle cx="32" cy="-106" r="2" fill="currentColor" />
          </g>
        </defs>
        <circle r="112" fill="#103e37" />
        {Array.from({ length: 12 }, (_, i) => (
          <use key={i} href="#seal-petal" transform={`rotate(${30 * i})`} />
        ))}
        <circle r="74" strokeWidth="2" fill="#103e37" />
        <circle r="69" />
        <circle r="65" strokeDasharray="1 4" />
        <path d="M-18-43H18M-18 43H18" />
        <path d="M0-47 4-43 0-39 -4-43ZM0 47 4 43 0 39 -4 43Z" fill="currentColor" />
      </svg>
      <span lang="ar" dir="rtl">{label ?? "جزء ١٤"}</span>
    </div>
  );
}
