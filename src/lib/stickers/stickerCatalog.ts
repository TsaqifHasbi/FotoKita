export type StickerCategory = "y2k" | "love" | "mood" | "football";

export interface StickerDef {
  id: string;
  name: string;
  category: StickerCategory;
  svg: string;
}

export const STICKER_CATEGORIES: Array<{ id: "all" | StickerCategory; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "y2k", label: "Y2K & Langit" },
  { id: "love", label: "Cinta & LDR" },
  { id: "mood", label: "Kopi & Mood" },
  { id: "football", label: "Stadion" },
];

const wrap = (inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">${inner}</svg>`;

export const STICKERS: StickerDef[] = [
  // Y2K & Langit
  {
    id: "sparkles",
    name: "Sparkles",
    category: "y2k",
    svg: wrap(
      `<path d="M50 6 L58 40 L92 50 L58 60 L50 94 L42 60 L8 50 L42 40 Z" fill="#fde047" stroke="#d97706" stroke-width="3.5" stroke-linejoin="round"/><path d="M50 18 L54 44 L80 50 L54 56 L50 82 L46 56 L20 50 L46 44 Z" fill="#fef9c3"/><path d="M80 8 L83 18 L93 21 L83 24 L80 34 L77 24 L67 21 L77 18 Z" fill="#ffffff" stroke="#f59e0b" stroke-width="2"/><circle cx="20" cy="24" r="4" fill="#bae6fd" stroke="#0284c7" stroke-width="2"/>`,
    ),
  },
  {
    id: "butterfly",
    name: "Pastel Butterfly",
    category: "y2k",
    svg: wrap(
      `<path d="M48 48 C34 14 8 18 14 44 C18 58 34 58 46 52 Z" fill="#c4b5fd" stroke="#6d28d9" stroke-width="3.5" stroke-linejoin="round"/><path d="M52 48 C66 14 92 18 86 44 C82 58 66 58 54 52 Z" fill="#c4b5fd" stroke="#6d28d9" stroke-width="3.5" stroke-linejoin="round"/><path d="M47 54 C30 58 18 76 28 84 C38 90 48 74 49 60 Z" fill="#f9a8d4" stroke="#6d28d9" stroke-width="3.5" stroke-linejoin="round"/><path d="M53 54 C70 58 82 76 72 84 C62 90 52 74 51 60 Z" fill="#f9a8d4" stroke="#6d28d9" stroke-width="3.5" stroke-linejoin="round"/><circle cx="28" cy="36" r="5" fill="#fef3c7"/><circle cx="72" cy="36" r="5" fill="#fef3c7"/><rect x="47" y="34" width="6" height="36" rx="3" fill="#312e81"/><path d="M48 34 C44 22 36 18 32 20 M52 34 C56 22 64 18 68 20" stroke="#312e81" stroke-width="2.5" stroke-linecap="round" fill="none"/>`,
    ),
  },
  {
    id: "star-holo",
    name: "Holo Chrome Star",
    category: "y2k",
    svg: wrap(
      `<path d="M50 8 L61 35 L90 37 L68 56 L75 86 L50 70 L25 86 L32 56 L10 37 L39 35 Z" fill="#bae6fd" stroke="#0369a1" stroke-width="4" stroke-linejoin="round"/><path d="M50 8 L61 35 L50 52 Z" fill="#e0f2fe"/><path d="M50 52 L90 37 L68 56 Z" fill="#fbcfe8" opacity=".8"/><path d="M50 52 L25 86 L32 56 Z" fill="#c7d2fe" opacity=".85"/><circle cx="50" cy="50" r="7" fill="#ffffff"/>`,
    ),
  },
  {
    id: "planet",
    name: "Y2K Planet",
    category: "y2k",
    svg: wrap(
      `<circle cx="50" cy="50" r="25" fill="#c4b5fd" stroke="#6d28d9" stroke-width="4"/><ellipse cx="50" cy="50" rx="44" ry="12" fill="none" stroke="#f472b6" stroke-width="5" transform="rotate(-20 50 50)"/><circle cx="40" cy="42" r="5" fill="#ede9fe"/><circle cx="60" cy="58" r="4" fill="#ede9fe"/><circle cx="84" cy="20" r="3" fill="#fde047"/>`,
    ),
  },
  {
    id: "cloud",
    name: "Fluffy Cloud",
    category: "y2k",
    svg: wrap(
      `<path d="M24 72 C8 72 6 48 24 46 C26 26 52 20 64 36 C82 32 94 50 82 64 C90 72 78 72 74 72 Z" fill="#ffffff" stroke="#38bdf8" stroke-width="4" stroke-linejoin="round"/><circle cx="40" cy="54" r="3" fill="#0f172a"/><circle cx="60" cy="54" r="3" fill="#0f172a"/><path d="M46 58 Q50 63 54 58" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round" fill="none"/><ellipse cx="34" cy="59" rx="4" ry="2.5" fill="#fda4af"/><ellipse cx="66" cy="59" rx="4" ry="2.5" fill="#fda4af"/>`,
    ),
  },
  {
    id: "rainbow",
    name: "Dreamy Rainbow",
    category: "y2k",
    svg: wrap(
      `<path d="M16 68 A34 34 0 0 1 84 68" fill="none" stroke="#fb7185" stroke-width="8" stroke-linecap="round"/><path d="M24 68 A26 26 0 0 1 76 68" fill="none" stroke="#fde047" stroke-width="8" stroke-linecap="round"/><path d="M32 68 A18 18 0 0 1 68 68" fill="none" stroke="#6ee7b7" stroke-width="8" stroke-linecap="round"/><path d="M40 68 A10 10 0 0 1 60 68" fill="none" stroke="#7dd3fc" stroke-width="7" stroke-linecap="round"/><circle cx="20" cy="70" r="10" fill="#ffffff" stroke="#94a3b8" stroke-width="2.5"/><circle cx="80" cy="70" r="10" fill="#ffffff" stroke="#94a3b8" stroke-width="2.5"/>`,
    ),
  },
  {
    id: "moon",
    name: "Crescent Moon",
    category: "y2k",
    svg: wrap(
      `<path d="M62 16 C38 18 22 38 26 62 C30 82 52 92 74 82 C54 80 42 64 44 44 C46 30 52 22 62 16 Z" fill="#fef08a" stroke="#ca8a04" stroke-width="3.5" stroke-linejoin="round"/><path d="M74 28 L77 36 L85 38 L77 41 L74 49 L71 41 L63 38 L71 36 Z" fill="#fde047" stroke="#ca8a04" stroke-width="2"/>`,
    ),
  },

  // Cinta & LDR
  {
    id: "heart",
    name: "Pastel Heart",
    category: "love",
    svg: wrap(
      `<path d="M50 86 C12 58 8 30 28 20 C40 14 48 22 50 30 C52 22 60 14 72 20 C92 30 88 58 50 86 Z" fill="#fda4af" stroke="#e11d48" stroke-width="4" stroke-linejoin="round"/><ellipse cx="32" cy="33" rx="7" ry="4" fill="#ffffff" opacity=".8" transform="rotate(-32 32 33)"/>`,
    ),
  },
  {
    id: "double-heart",
    name: "Twin Hearts",
    category: "love",
    svg: wrap(
      `<path d="M36 74 C12 56 8 36 22 28 C30 24 36 29 36 35 C36 29 42 24 50 28 C64 36 60 56 36 74 Z" fill="#f43f5e" stroke="#9f1239" stroke-width="3.5" stroke-linejoin="round"/><path d="M64 84 C44 68 40 50 52 44 C58 40 64 45 64 50 C64 45 70 40 76 44 C88 50 84 68 64 84 Z" fill="#fbcfe8" stroke="#db2777" stroke-width="3.5" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: "bow",
    name: "Coquette Bow",
    category: "love",
    svg: wrap(
      `<path d="M50 48 L14 24 C6 42 8 60 16 70 Z" fill="#fbcfe8" stroke="#db2777" stroke-width="4" stroke-linejoin="round"/><path d="M50 48 L86 24 C94 42 92 60 84 70 Z" fill="#fbcfe8" stroke="#db2777" stroke-width="4" stroke-linejoin="round"/><path d="M46 54 L28 84 L39 82 L48 58 Z" fill="#f9a8d4" stroke="#db2777" stroke-width="3.5" stroke-linejoin="round"/><path d="M54 54 L72 84 L61 82 L52 58 Z" fill="#f9a8d4" stroke="#db2777" stroke-width="3.5" stroke-linejoin="round"/><circle cx="50" cy="50" r="10" fill="#f472b6" stroke="#db2777" stroke-width="4"/>`,
    ),
  },
  {
    id: "love-letter",
    name: "Love Letter",
    category: "love",
    svg: wrap(
      `<rect x="12" y="26" width="76" height="52" rx="8" fill="#fff1f2" stroke="#e11d48" stroke-width="4"/><path d="M14 28 L50 56 L86 28" fill="none" stroke="#e11d48" stroke-width="4" stroke-linejoin="round"/><path d="M50 64 C40 56 38 48 44 45 C47 43 49 46 50 48 C51 46 53 43 56 45 C62 48 60 56 50 64 Z" fill="#e11d48"/>`,
    ),
  },
  {
    id: "plane",
    name: "Airplane Pin",
    category: "love",
    svg: wrap(
      `<path d="M10 52 L90 14 L70 86 L50 62 L34 76 L36 56 Z" fill="#e0f2fe" stroke="#0284c7" stroke-width="4" stroke-linejoin="round"/><path d="M90 14 L36 56 L50 62 Z" fill="#7dd3fc" stroke="#0284c7" stroke-width="3" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: "miss-you",
    name: "MISS U Pill",
    category: "love",
    svg: wrap(
      `<rect x="8" y="30" width="84" height="40" rx="20" fill="#0f172a" stroke="#f43f5e" stroke-width="4" transform="rotate(-8 50 50)"/><text x="50" y="56" font-family="Arial,sans-serif" font-weight="900" font-size="18" text-anchor="middle" fill="#fff1f2" transform="rotate(-8 50 50)">MISS U</text>`,
    ),
  },
  {
    id: "flower-daisy",
    name: "Blush Daisy",
    category: "love",
    svg: wrap(
      `<g fill="#ffffff" stroke="#ec4899" stroke-width="3"><circle cx="50" cy="22" r="12"/><circle cx="70" cy="30" r="12"/><circle cx="78" cy="50" r="12"/><circle cx="70" cy="70" r="12"/><circle cx="50" cy="78" r="12"/><circle cx="30" cy="70" r="12"/><circle cx="22" cy="50" r="12"/><circle cx="30" cy="30" r="12"/></g><circle cx="50" cy="50" r="16" fill="#fde047" stroke="#ca8a04" stroke-width="3"/><circle cx="44" cy="48" r="2.2" fill="#0f172a"/><circle cx="56" cy="48" r="2.2" fill="#0f172a"/><path d="M45 54 Q50 58 55 54" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
    ),
  },

  // Kopi & Mood
  {
    id: "camera",
    name: "Retro Camera",
    category: "mood",
    svg: wrap(
      `<rect x="10" y="28" width="80" height="54" rx="10" fill="#f1f5f9" stroke="#334155" stroke-width="4"/><rect x="30" y="18" width="26" height="14" rx="4" fill="#cbd5e1" stroke="#334155" stroke-width="4"/><circle cx="50" cy="55" r="18" fill="#0f172a" stroke="#475569" stroke-width="4"/><circle cx="50" cy="55" r="9" fill="#38bdf8"/><circle cx="78" cy="40" r="4" fill="#f43f5e"/>`,
    ),
  },
  {
    id: "film-roll",
    name: "Film 35mm",
    category: "mood",
    svg: wrap(
      `<rect x="16" y="22" width="44" height="58" rx="6" fill="#facc15" stroke="#1c1917" stroke-width="4"/><rect x="16" y="34" width="44" height="32" fill="#1c1917"/><rect x="28" y="14" width="20" height="10" rx="2" fill="#94a3b8" stroke="#1c1917" stroke-width="3"/><path d="M60 34 H86 V62 H60 Z" fill="#92400e" stroke="#1c1917" stroke-width="3.5"/><rect x="65" y="38" width="6" height="5" fill="#fff"/><rect x="76" y="38" width="6" height="5" fill="#fff"/><rect x="65" y="53" width="6" height="5" fill="#fff"/><rect x="76" y="53" width="6" height="5" fill="#fff"/>`,
    ),
  },
  {
    id: "iced-matcha",
    name: "Iced Matcha",
    category: "mood",
    svg: wrap(
      `<path d="M60 12 L52 38" stroke="#15803d" stroke-width="5" stroke-linecap="round"/><path d="M28 38 L34 86 H66 L72 38 Z" fill="#ecfdf5" stroke="#065f46" stroke-width="4" stroke-linejoin="round"/><path d="M31 54 L34 84 H66 L69 54 Z" fill="#86efac"/><rect x="24" y="32" width="52" height="9" rx="4" fill="#ffffff" stroke="#065f46" stroke-width="3.5"/><rect x="38" y="42" width="11" height="11" rx="2" fill="#d1fae5" stroke="#34d399" stroke-width="2"/><rect x="52" y="45" width="10" height="10" rx="2" fill="#d1fae5" stroke="#34d399" stroke-width="2"/>`,
    ),
  },
  {
    id: "boba",
    name: "Milk Tea Boba",
    category: "mood",
    svg: wrap(
      `<path d="M58 10 L52 34" stroke="#7c3aed" stroke-width="6" stroke-linecap="round"/><path d="M30 34 L36 86 H64 L70 34 Z" fill="#ede9fe" stroke="#5b21b6" stroke-width="4" stroke-linejoin="round"/><path d="M33 48 L36 84 H64 L67 48 Z" fill="#ddd6fe"/><rect x="26" y="29" width="48" height="8" rx="4" fill="#f5d0fe" stroke="#5b21b6" stroke-width="3.5"/><circle cx="42" cy="76" r="4" fill="#1e1b4b"/><circle cx="51" cy="78" r="4" fill="#1e1b4b"/><circle cx="59" cy="75" r="4" fill="#1e1b4b"/><circle cx="46" cy="69" r="3.5" fill="#1e1b4b"/><circle cx="55" cy="70" r="3.5" fill="#1e1b4b"/>`,
    ),
  },
  {
    id: "cherry",
    name: "Sweet Cherry",
    category: "mood",
    svg: wrap(
      `<path d="M30 70 C34 50 46 30 66 14 M70 72 C66 50 62 30 66 14" stroke="#15803d" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M66 14 C76 12 86 18 82 28 C72 28 66 22 66 14 Z" fill="#4ade80" stroke="#15803d" stroke-width="3"/><circle cx="28" cy="74" r="16" fill="#ef4444" stroke="#991b1b" stroke-width="4"/><circle cx="70" cy="76" r="16" fill="#ef4444" stroke="#991b1b" stroke-width="4"/><ellipse cx="22" cy="68" rx="4" ry="3" fill="#ffffff" opacity=".75"/>`,
    ),
  },
  {
    id: "cat-paw",
    name: "Kitty Paw",
    category: "mood",
    svg: wrap(
      `<ellipse cx="50" cy="64" rx="22" ry="18" fill="#ffffff" stroke="#db2777" stroke-width="4"/><ellipse cx="50" cy="66" rx="12" ry="9" fill="#fda4af"/><circle cx="26" cy="40" r="9" fill="#ffffff" stroke="#db2777" stroke-width="3.5"/><circle cx="42" cy="28" r="9" fill="#ffffff" stroke="#db2777" stroke-width="3.5"/><circle cx="58" cy="28" r="9" fill="#ffffff" stroke="#db2777" stroke-width="3.5"/><circle cx="74" cy="40" r="9" fill="#ffffff" stroke="#db2777" stroke-width="3.5"/>`,
    ),
  },
  {
    id: "sunglasses",
    name: "Cool Shades",
    category: "mood",
    svg: wrap(
      `<rect x="10" y="34" width="36" height="26" rx="8" fill="#0f172a" stroke="#334155" stroke-width="4"/><rect x="54" y="34" width="36" height="26" rx="8" fill="#0f172a" stroke="#334155" stroke-width="4"/><path d="M46 43 H54" stroke="#0f172a" stroke-width="5"/><path d="M16 40 L26 40 L18 52 Z" fill="#38bdf8" opacity=".6"/><path d="M60 40 L70 40 L62 52 Z" fill="#38bdf8" opacity=".6"/>`,
    ),
  },
  {
    id: "music",
    name: "Music Note",
    category: "mood",
    svg: wrap(
      `<path d="M38 74 V24 L80 14 V64" fill="none" stroke="#4f46e5" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="30" cy="76" rx="12" ry="9" fill="#818cf8" stroke="#4f46e5" stroke-width="4"/><ellipse cx="72" cy="66" rx="12" ry="9" fill="#818cf8" stroke="#4f46e5" stroke-width="4"/>`,
    ),
  },
  {
    id: "crown",
    name: "Gold Crown",
    category: "mood",
    svg: wrap(
      `<path d="M14 74 L8 30 L32 50 L50 22 L68 50 L92 30 L86 74 Z" fill="#fde047" stroke="#b45309" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="59" r="5" fill="#f43f5e"/><circle cx="30" cy="61" r="4" fill="#38bdf8"/><circle cx="70" cy="61" r="4" fill="#38bdf8"/>`,
    ),
  },
  {
    id: "peace",
    name: "Peace Sign",
    category: "mood",
    svg: wrap(
      `<circle cx="50" cy="50" r="40" fill="#bae6fd" stroke="#0284c7" stroke-width="5"/><path d="M50 10 V90 M50 50 L22 78 M50 50 L78 78" stroke="#0369a1" stroke-width="6" stroke-linecap="round" fill="none"/>`,
    ),
  },
  {
    id: "tape",
    name: "Washi Tape",
    category: "mood",
    svg: wrap(
      `<g transform="rotate(-14 50 50)"><path d="M12 34 L88 34 L84 42 L88 50 L84 58 L88 66 L12 66 L16 58 L12 50 L16 42 Z" fill="#fde68a" stroke="#d97706" stroke-width="3" opacity=".92"/><path d="M26 34 L20 66 M42 34 L36 66 M58 34 L52 66 M74 34 L68 66" stroke="#fbbf24" stroke-width="4"/></g>`,
    ),
  },
  {
    id: "photostrip-stamp",
    name: "Memories Stamp",
    category: "mood",
    svg: wrap(
      `<circle cx="50" cy="50" r="40" fill="#fff7ed" stroke="#c2410c" stroke-width="3.5" stroke-dasharray="6 4"/><circle cx="50" cy="50" r="30" fill="none" stroke="#c2410c" stroke-width="2"/><text x="50" y="45" font-family="Arial,sans-serif" font-weight="900" font-size="13" text-anchor="middle" fill="#9a3412">OUR</text><text x="50" y="61" font-family="Arial,sans-serif" font-weight="900" font-size="12" text-anchor="middle" fill="#c2410c">MEMORIES</text>`,
    ),
  },
  {
    id: "kita",
    name: "KITA! Badge",
    category: "mood",
    svg: wrap(
      `<path d="M50 6 L60 18 L76 12 L78 28 L94 32 L86 46 L96 58 L82 66 L82 82 L66 80 L56 94 L46 82 L30 88 L26 72 L10 66 L18 52 L8 40 L22 32 L24 16 L40 18 Z" fill="#38bdf8" stroke="#0369a1" stroke-width="3" stroke-linejoin="round"/><text x="50" y="58" font-family="Arial,sans-serif" font-weight="900" font-size="22" text-anchor="middle" fill="#ffffff">KITA!</text>`,
    ),
  },

  // Stadion
  {
    id: "football-ball",
    name: "Bola Klasik",
    category: "football",
    svg: wrap(
      `<circle cx="50" cy="50" r="38" fill="#ffffff" stroke="#0f172a" stroke-width="4"/><polygon points="50,34 64,44 58,60 42,60 36,44" fill="#0f172a"/><path d="M50 34 V14 M64 44 L82 36 M58 60 L72 78 M42 60 L28 78 M36 44 L18 36" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>`,
    ),
  },
  {
    id: "trophy",
    name: "Piala Juara",
    category: "football",
    svg: wrap(
      `<path d="M28 24 C12 24 12 46 28 48 M72 24 C88 24 88 46 72 48" fill="none" stroke="#b45309" stroke-width="5" stroke-linecap="round"/><path d="M28 18 H72 L66 52 C64 62 36 62 34 52 Z" fill="#fde047" stroke="#b45309" stroke-width="4" stroke-linejoin="round"/><rect x="45" y="58" width="10" height="16" fill="#facc15" stroke="#b45309" stroke-width="3"/><rect x="32" y="74" width="36" height="12" rx="4" fill="#92400e" stroke="#451a03" stroke-width="3"/><path d="M50 28 L53 36 L61 36 L55 41 L57 49 L50 44 L43 49 L45 41 L39 36 L47 36 Z" fill="#ffffff"/>`,
    ),
  },
  {
    id: "golazo",
    name: "GOL! Badge",
    category: "football",
    svg: wrap(
      `<path d="M50 8 L60 22 L78 14 L78 32 L94 38 L84 52 L92 68 L74 72 L70 90 L52 82 L36 92 L32 74 L14 70 L20 52 L10 36 L28 30 L28 12 L44 20 Z" fill="#ef4444" stroke="#991b1b" stroke-width="3.5" stroke-linejoin="round"/><text x="50" y="57" font-family="Arial,sans-serif" font-weight="900" font-size="22" text-anchor="middle" fill="#fef08a">GOL!</text>`,
    ),
  },
];

export const STICKER_MAP: Record<string, StickerDef> = Object.fromEntries(
  STICKERS.map((s) => [s.id, s]),
);

export function stickerDataUri(id: string): string {
  if (id.startsWith("http://") || id.startsWith("https://") || id.startsWith("/")) {
    return id;
  }
  const s = STICKER_MAP[id];
  if (!s) return "";
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s.svg)}`;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function isHttpUrl(url: string): boolean {
  return url.startsWith("http://") || url.startsWith("https://");
}

function loadImgTag(src: string, useCors: boolean): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    if (useCors) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal memuat gambar."));
    img.src = src;
  });
}

async function fetchAsUntaintedImage(url: string): Promise<HTMLImageElement> {
  const res = await fetch(url, { mode: "cors", cache: "no-store" });
  if (!res.ok) throw new Error("Gagal mengunduh gambar.");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  try {
    return await loadImgTag(objUrl, false);
  } catch (err) {
    URL.revokeObjectURL(objUrl);
    throw err;
  }
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url);
  if (cached) return cached;

  const p = (async () => {
    if (!isHttpUrl(url)) {
      // Relative same-origin paths (/clubs/...), data:, and blob: URLs are untainted natively
      return loadImgTag(url, false);
    }

    try {
      return await loadImgTag(url, true);
    } catch {
      // Retry via CORS fetch -> same-origin blob: URL if cached non-CORS entry blocked <img>
      return fetchAsUntaintedImage(url);
    }
  })();

  imageCache.set(url, p);
  p.catch(() => imageCache.delete(url));
  return p;
}

export function loadSticker(id: string): Promise<HTMLImageElement> {
  return loadImage(stickerDataUri(id));
}
