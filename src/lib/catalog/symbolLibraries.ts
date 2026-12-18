export interface FootprintSymbol {
  id: string;
  label: string;
  widthFt: number;
  heightFt: number;
  shape: "rect" | "l";
}

const SIZES: Array<[number, number]> = [
  [8, 8],
  [8, 10],
  [8, 12],
  [10, 10],
  [10, 12],
  [10, 14],
  [12, 12],
  [12, 14],
  [12, 16],
  [14, 12],
  [14, 14],
  [14, 16],
  [12, 20],
  [14, 20],
  [16, 16],
  [16, 20],
];

export const ROOM_FOOTPRINTS: FootprintSymbol[] = [
  ...SIZES.map(([w, h]) => ({
    id: `fp-${w}x${h}`,
    label: `${w}×${h}`,
    widthFt: w,
    heightFt: h,
    shape: "rect" as const,
  })),
  { id: "fp-l-12x16", label: "L 12×16", widthFt: 12, heightFt: 16, shape: "l" },
  { id: "fp-l-14x18", label: "L 14×18", widthFt: 14, heightFt: 18, shape: "l" },
  { id: "fp-l-10x14", label: "L 10×14", widthFt: 10, heightFt: 14, shape: "l" },
];

export const SYMBOL_LIBRARIES = [
  { id: "rooms", name: "Rooms" },
  { id: "doors", name: "Doors" },
  { id: "windows", name: "Windows" },
  { id: "beds", name: "Beds" },
  { id: "living", name: "Living" },
  { id: "dining", name: "Dining" },
  { id: "kitchen", name: "Kitchen" },
  { id: "bath", name: "Bath" },
  { id: "office", name: "Office" },
  { id: "utility", name: "Utility" },
  { id: "lighting", name: "Lighting" },
  { id: "wiring", name: "Wiring" },
  { id: "decor", name: "Decor" },
  { id: "outdoor", name: "Outdoor" },
  { id: "garage", name: "Garage" },
  { id: "indian", name: "Indian" },
  { id: "structural", name: "Structure" },
] as const;