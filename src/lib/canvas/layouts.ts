import type { LayoutId, LayoutSpec } from "@/types/photobooth";

export const LAYOUTS: Record<LayoutId, LayoutSpec> = {
  "4-cut": {
    id: "4-cut",
    name: "4-Cut Classic",
    description: "Strip vertikal klasik 4 foto",
    width: 600,
    height: 1800,
    captionArea: 188,
    slots: [0, 1, 2, 3].map((i) => ({ x: 64, y: 64 + i * 398, w: 472, h: 354 })),
  },
  "2x2-grid": {
    id: "2x2-grid",
    name: "2x2 Grid",
    description: "Grid 4 foto potret",
    width: 1000,
    height: 1350,
    captionArea: 220,
    slots: [
      { x: 72, y: 74, w: 404, h: 504 },
      { x: 524, y: 74, w: 404, h: 504 },
      { x: 72, y: 626, w: 404, h: 504 },
      { x: 524, y: 626, w: 404, h: 504 },
    ],
  },
  "3-cut": {
    id: "3-cut",
    name: "3-Cut",
    description: "Strip ringkas 3 foto",
    width: 600,
    height: 1450,
    captionArea: 204,
    slots: [0, 1, 2].map((i) => ({ x: 64, y: 68 + i * 412, w: 472, h: 354 })),
  },
  polaroid: {
    id: "polaroid",
    name: "Polaroid",
    description: "1 foto persegi + caption",
    width: 800,
    height: 980,
    captionArea: 240,
    slots: [{ x: 84, y: 84, w: 632, h: 632 }],
  },
  "ldr-split": {
    id: "ldr-split",
    name: "LDR Duo Split",
    description: "2 foto bersebelahan untuk LDR",
    width: 1080,
    height: 760,
    captionArea: 150,
    slots: [
      { x: 68, y: 64, w: 440, h: 508 },
      { x: 572, y: 64, w: 440, h: 508 },
    ],
  },
};

export const LAYOUT_LIST: LayoutSpec[] = [
  LAYOUTS["4-cut"],
  LAYOUTS["2x2-grid"],
  LAYOUTS["3-cut"],
  LAYOUTS.polaroid,
  LAYOUTS["ldr-split"],
];

export function isLayoutId(v: string | null | undefined): v is LayoutId {
  return !!v && v in LAYOUTS;
}
