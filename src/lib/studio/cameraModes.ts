import type {
  CameraModeId,
  FilterId,
  FrameStyle,
  GestureSettings,
  LayoutId,
} from "@/types/photobooth";

export interface CameraModeSpec {
  id: CameraModeId;
  badge: string;
  name: string;
  tagline: string;
  description: string;
  defaultLayout: LayoutId;
  defaultFilter: FilterId;
  defaultBrightness: number;
  defaultContrast: number;
  defaultFrame: Pick<FrameStyle, "type" | "value" | "textColor">;
  defaultCaption: string;
  gesturePreset: Partial<GestureSettings>;
  /** Whether picking this mode opens the Photobooth layout branch step (4x / 3x / 2x2 / 1x). */
  hasPhotoboothBranches: boolean;
}

export const CAMERA_MODES: CameraModeSpec[] = [
  {
    id: "photobooth",
    badge: "MODE UTAMA · BERCABANG",
    name: "Photobooth Strip",
    tagline: "Pilih cabang 4-Cut, 3-Cut, 2x2 Grid, atau Polaroid",
    description:
      "Pengalaman photobooth kertas foto murni tanpa tumpukan efek di layar. Pilih jumlah potret (4x, 3x, 2x2, atau 1x Polaroid), jepret bertahap, lalu hias frame dan stiker.",
    defaultLayout: "4-cut",
    defaultFilter: "original",
    defaultBrightness: 0,
    defaultContrast: 0,
    defaultFrame: {
      type: "solid",
      value: "#ffffff",
      textColor: "#334155",
    },
    defaultCaption: "",
    gesturePreset: {
      enabled: false,
      peaceMode: "shutter",
      facetimeReactions: false,
    },
    hasPhotoboothBranches: true,
  },
  {
    id: "fotokita-blur",
    badge: "TREND 01 · GESTUR PEACE",
    name: "FotoKitaBlur Cam",
    tagline: "Angkat dua jari Peace untuk efek sensor blur estetik real-time",
    description:
      "Kamera khusus tren blur wajah/layar ala Gen-Z. Deteksi gestur Peace menyala otomatis sejak kamera dibuka dengan slider tingkat keburaman langsung di bawah viewfinder.",
    defaultLayout: "polaroid",
    defaultFilter: "cool-matte",
    defaultBrightness: 2,
    defaultContrast: 6,
    defaultFrame: {
      type: "solid",
      value: "#0f172a",
      textColor: "#f8fafc",
    },
    defaultCaption: "BLURRED MOMENTS",
    gesturePreset: {
      enabled: true,
      peaceMode: "blur",
      facetimeReactions: false,
      blurIntensity: 72,
    },
    hasPhotoboothBranches: false,
  },
  {
    id: "facetime-reactions",
    badge: "TREND 02 · 8 EFEK TANGAN",
    name: "FaceTime Reaction Cam",
    tagline: "Hati dua tangan, balon, kembang api, laser & hujan konfeti",
    description:
      "Kamera interaktif dengan 8 reaksi tangan iPhone FaceTime yang ikut terekam ke hasil jepretan. Lengkap dengan tombol pemicu cepat di bawah kamera.",
    defaultLayout: "4-cut",
    defaultFilter: "vivid-pop",
    defaultBrightness: 4,
    defaultContrast: 4,
    defaultFrame: {
      type: "gradient",
      value: "cotton",
      textColor: "#1e293b",
    },
    defaultCaption: "GOOD VIBES ONLY",
    gesturePreset: {
      enabled: true,
      peaceMode: "facetime",
      facetimeReactions: true,
    },
    hasPhotoboothBranches: false,
  },
  {
    id: "y2k-digicam",
    badge: "TREND 03 · 2000s FLASH",
    name: "Y2K Pocket Digicam",
    tagline: "Rona kontras kamera saku digital tahun 2000-an + kotak checker",
    description:
      "Langsung siap jepret dengan warna lampu kilat tajam khas digicam lawas, bingkai catur Y2K, dan cap tanggal digital tanpa perlu meracik filter manual.",
    defaultLayout: "2x2-grid",
    defaultFilter: "y2k-digicam",
    defaultBrightness: 4,
    defaultContrast: 12,
    defaultFrame: {
      type: "pattern",
      value: "checker",
      textColor: "#1e1b4b",
    },
    defaultCaption: "Y2K ARCHIVE",
    gesturePreset: {
      enabled: false,
      peaceMode: "shutter",
      facetimeReactions: false,
    },
    hasPhotoboothBranches: false,
  },
  {
    id: "korean-glow",
    badge: "TREND 04 · SEOUL SELF-STUDIO",
    name: "Korean Soft Studio",
    tagline: "Tone kulit cerah halus ala bilik foto Hongdae & Seongsu",
    description:
      "Pencahayaan lembut pastel biru-putih yang meratakan rona wajah secara natural di format 4-Cut vertikal khas studio foto mandiri Korea.",
    defaultLayout: "4-cut",
    defaultFilter: "korean-glow",
    defaultBrightness: 6,
    defaultContrast: -4,
    defaultFrame: {
      type: "gradient",
      value: "ocean",
      textColor: "#1e3a8a",
    },
    defaultCaption: "SEOUL STUDIO",
    gesturePreset: {
      enabled: false,
      peaceMode: "shutter",
      facetimeReactions: false,
    },
    hasPhotoboothBranches: false,
  },
];

export const CAMERA_MODE_MAP: Record<CameraModeId, CameraModeSpec> = Object.fromEntries(
  CAMERA_MODES.map((m) => [m.id, m]),
) as Record<CameraModeId, CameraModeSpec>;

export function isCameraModeId(v: string | null | undefined): v is CameraModeId {
  return !!v && v in CAMERA_MODE_MAP;
}

export interface PhotoboothBranchOption {
  layoutId: LayoutId;
  cutBadge: string;
  title: string;
  resolutionLabel: string;
  note: string;
}

export const PHOTOBOOTH_BRANCHES: PhotoboothBranchOption[] = [
  {
    layoutId: "4-cut",
    cutBadge: "4X STRIP",
    title: "4-Cut Classic",
    resolutionLabel: "1200 x 3600 px",
    note: "Strip vertikal 4 pose berurutan paling populer.",
  },
  {
    layoutId: "3-cut",
    cutBadge: "3X STRIP",
    title: "3-Cut Compact",
    resolutionLabel: "1200 x 2900 px",
    note: "Strip 3 pose ringkas dengan ruang teks bawah lega.",
  },
  {
    layoutId: "2x2-grid",
    cutBadge: "2X2 GRID",
    title: "2x2 Photo Grid",
    resolutionLabel: "2000 x 2700 px",
    note: "4 foto tersusun dua kolom seimbang untuk feed & cetak lebar.",
  },
  {
    layoutId: "polaroid",
    cutBadge: "1X INSTANT",
    title: "Polaroid Single",
    resolutionLabel: "1600 x 1960 px",
    note: "1 foto persegi instan dengan bingkai bawah tebal.",
  },
  {
    layoutId: "ldr-split",
    cutBadge: "2X SPLIT",
    title: "Duo Side-by-Side",
    resolutionLabel: "2160 x 1520 px",
    note: "2 bingkai kiri-kanan bersebelahan dalam satu kartu.",
  },
];
