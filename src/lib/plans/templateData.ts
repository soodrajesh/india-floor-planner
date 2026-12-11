import type { RoomType } from "@/lib/types";

/** [type, name, x, y, width, height] in feet. x runs right, y runs down; the road is at the top (y = 0). */
export type RoomDef = [RoomType, string, number, number, number, number];

export interface FloorDef {
  name: string;
  rooms: RoomDef[];
}

export interface TemplateDef {
  id: string;
  name: string;
  description: string;
  /** "flat" fills the current floor; "house" replaces the whole project with its floors. */
  category: "flat" | "house";
  bhk: number;
  /** Shown on cards: "Flat", "Ground floor", "G+1", "G+2". */
  levels: string;
  floors: FloorDef[];
}

/*
 * How these plans are laid out (and what the tests enforce):
 *  - Every bedroom opens onto a passage or lounge; attached baths open into their bedroom.
 *  - A bathroom never opens into a kitchen, pooja or store.
 *  - Kitchen sits beside dining, with utility off the kitchen. The pooja opens off the living area.
 *  - The staircase is in the same place on every floor and opens onto circulation.
 *  - Habitable rooms are at least 9.5 m2 (102 sq ft) and 2.4 m (7.9 ft) wide, kitchens 4.5 m2, baths 1.8 m2 and
 *    1.2 m wide, WCs 1.1 m2 and 0.9 m wide: the usual model bye-law minimums.
 * Local bye-laws, setbacks and Vastu preferences differ, so treat these as starting points, not approved drawings.
 */

const stair = (x: number, y: number, w = 8, h = 10): RoomDef => ["staircase", "Staircase", x, y, w, h];
const passage = (x: number, y: number, w: number, h = 4, name = "Passage"): RoomDef => ["other", name, x, y, w, h];

export const TEMPLATE_DEFS: TemplateDef[] = [
  // =================================================================== flats
  {
    id: "1rk-studio",
    name: "1 RK Studio",
    description: "One room with kitchenette, bathroom and balcony. About 350 sq ft.",
    category: "flat",
    bhk: 0,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["living", "Room", 0, 0, 14, 12],
          ["kitchen", "Kitchenette", 14, 0, 7, 8],
          ["bathroom", "Bathroom", 14, 8, 7, 5],
          ["balcony", "Balcony", 0, 12, 14, 3],
        ],
      },
    ],
  },
  {
    id: "1bhk-compact",
    name: "1 BHK Compact",
    description: "Typical urban 1 BHK: foyer, living, kitchen, bedroom with bath, balcony. About 550 sq ft.",
    category: "flat",
    bhk: 1,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["foyer", "Foyer", 0, 0, 5, 4],
          ["living", "Living + Dining", 0, 4, 12, 11],
          ["kitchen", "Kitchen", 12, 4, 9, 8],
          ["bedroom", "Bedroom", 0, 15, 11, 10],
          ["bathroom", "Attached Bath", 11, 15, 5, 5],
          ["balcony", "Balcony", 0, 25, 12, 3],
        ],
      },
    ],
  },
  {
    id: "1bhk-modern",
    name: "1 BHK Modern",
    description: "Open living-dining-kitchen with pooja corner, utility and bedroom balcony. About 700 sq ft.",
    category: "flat",
    bhk: 1,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["foyer", "Foyer", 0, 0, 5, 6],
          ["pooja", "Pooja", 0, 6, 5, 7],
          ["living", "Living + Dining", 5, 0, 15, 13],
          ["kitchen", "Open Kitchen", 20, 0, 9, 9],
          ["utility", "Utility / Wash", 20, 9, 9, 4],
          ["bedroom", "Bedroom", 5, 13, 12, 11],
          ["bathroom", "Bathroom", 17, 13, 5, 7],
          ["balcony", "Balcony", 17, 20, 5, 4],
        ],
      },
    ],
  },
  {
    id: "2bhk-compact",
    name: "2 BHK Compact",
    description: "Space-efficient 2 BHK with a passage to both bedrooms. About 830 sq ft.",
    category: "flat",
    bhk: 2,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["living", "Living + Dining", 0, 0, 18, 11],
          ["kitchen", "Kitchen", 18, 0, 14, 8],
          ["utility", "Utility / Wash", 18, 8, 14, 3],
          passage(0, 11, 32, 4),
          ["master-bedroom", "Master", 0, 15, 12, 11],
          ["bathroom", "Attached Bath", 12, 15, 5, 7],
          ["bathroom", "Common Bath", 17, 15, 5, 6],
          ["bedroom", "Bedroom 2", 22, 15, 10, 11],
          ["balcony", "Balcony", 0, 26, 12, 3],
        ],
      },
    ],
  },
  {
    id: "2bhk-standard",
    name: "2 BHK Standard",
    description: "Foyer, separate dining and kitchen, utility, two bedrooms off a passage. About 1,000 sq ft.",
    category: "flat",
    bhk: 2,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["foyer", "Foyer", 0, 0, 6, 5],
          ["living", "Living", 0, 5, 14, 12],
          ["dining", "Dining", 14, 5, 8, 12],
          ["kitchen", "Kitchen", 22, 5, 10, 9],
          ["utility", "Utility / Wash", 22, 14, 10, 3],
          passage(0, 17, 32, 4),
          ["bedroom", "Bedroom 2", 0, 21, 11, 10],
          ["master-bedroom", "Master", 11, 21, 12, 10],
          ["bathroom", "Attached Bath", 23, 21, 5, 7],
          ["bathroom", "Common Bath", 28, 21, 4, 6],
          ["balcony", "Balcony", 11, 31, 12, 3],
        ],
      },
    ],
  },
  {
    id: "2bhk-modern",
    name: "2 BHK Modern",
    description: "Open kitchen with dining, pooja off the foyer, utility, walk-in dress and two balconies. About 1,100 sq ft.",
    category: "flat",
    bhk: 2,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["foyer", "Foyer", 0, 0, 6, 8],
          ["pooja", "Pooja", 0, 8, 6, 6],
          ["living", "Living", 6, 0, 15, 14],
          ["dining", "Dining", 21, 0, 9, 9],
          ["balcony", "Balcony", 21, 9, 9, 5],
          ["kitchen", "Open Kitchen", 30, 0, 10, 9],
          ["utility", "Utility / Wash", 30, 9, 10, 5],
          passage(0, 14, 40, 4),
          ["master-bedroom", "Master", 0, 18, 13, 14],
          ["bathroom", "Master Bath", 13, 18, 6, 8],
          ["dress", "Dress", 13, 26, 6, 6],
          ["bedroom", "Bedroom 2", 19, 18, 12, 14],
          ["bathroom", "Attached Bath", 31, 18, 6, 7],
          ["balcony", "Bedroom Balcony", 31, 25, 9, 7],
        ],
      },
    ],
  },
  {
    id: "3bhk-family",
    name: "3 BHK Family",
    description: "Foyer, pooja, living and dining, study, three bedrooms off a passage. About 1,500 sq ft.",
    category: "flat",
    bhk: 3,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["foyer", "Foyer", 0, 0, 7, 5],
          ["pooja", "Pooja", 7, 0, 6, 5],
          ["living", "Living", 0, 5, 16, 12],
          ["dining", "Dining", 16, 5, 10, 12],
          ["kitchen", "Kitchen", 26, 5, 10, 9],
          ["utility", "Utility / Wash", 26, 14, 10, 3],
          ["study", "Study", 36, 5, 6, 12],
          passage(0, 17, 42, 4),
          ["bedroom", "Bedroom 2", 0, 21, 11, 12],
          ["bedroom", "Bedroom 3", 11, 21, 11, 12],
          ["bathroom", "Common Bath", 22, 21, 5, 6],
          ["master-bedroom", "Master", 27, 21, 11, 12],
          ["bathroom", "Attached Bath", 38, 21, 4, 7],
          ["balcony", "Balcony", 27, 33, 11, 3],
        ],
      },
    ],
  },
  {
    id: "3bhk-modern",
    name: "3 BHK Modern",
    description: "Open living-dining-kitchen, pooja, home office, utility and three bedrooms with baths. About 1,900 sq ft.",
    category: "flat",
    bhk: 3,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["foyer", "Foyer", 0, 0, 7, 8],
          ["pooja", "Pooja", 0, 8, 7, 8],
          ["living", "Living", 7, 0, 17, 16],
          ["dining", "Dining", 24, 0, 10, 10],
          ["kitchen", "Open Kitchen", 34, 0, 14, 10],
          ["toilet", "Guest WC", 24, 10, 5, 6],
          ["utility", "Utility / Wash", 29, 10, 9, 6],
          ["study", "Home Office", 38, 10, 10, 6],
          passage(0, 16, 48, 4),
          ["master-bedroom", "Master", 0, 20, 14, 14],
          ["bathroom", "Master Bath", 14, 20, 6, 9],
          ["dress", "Walk-in Dress", 14, 29, 6, 5],
          ["bedroom", "Bedroom 2", 20, 20, 11, 14],
          ["bathroom", "Attached Bath", 31, 20, 4, 8],
          ["bedroom", "Bedroom 3", 35, 20, 13, 14],
          ["bathroom", "Attached Bath", 35, 34, 5, 6],
        ],
      },
    ],
  },
  {
    id: "4bhk-luxury-flat",
    name: "4 BHK Luxury Flat",
    description: "Large flat: guest suite beside the living room, pooja, utility, three more suites off a passage. About 2,200 sq ft.",
    category: "flat",
    bhk: 4,
    levels: "Flat",
    floors: [
      {
        name: "Flat",
        rooms: [
          ["foyer", "Foyer", 0, 0, 8, 10],
          ["pooja", "Pooja", 0, 10, 8, 10],
          ["living", "Living", 8, 0, 18, 20],
          ["dining", "Dining", 26, 0, 12, 10],
          ["kitchen", "Kitchen", 38, 0, 14, 10],
          ["bedroom", "Bedroom 4 (Guest)", 26, 10, 12, 10],
          ["bathroom", "Attached Bath", 38, 10, 5, 10],
          ["utility", "Utility / Wash", 43, 10, 9, 10],
          passage(0, 20, 52, 4),
          ["master-bedroom", "Master", 0, 24, 16, 14],
          ["bathroom", "Master Bath", 16, 24, 8, 8],
          ["dress", "Walk-in Dress", 16, 32, 8, 6],
          ["bedroom", "Bedroom 2", 24, 24, 13, 14],
          ["bathroom", "Attached Bath", 37, 24, 5, 8],
          ["bedroom", "Bedroom 3", 42, 24, 10, 14],
          ["bathroom", "Attached Bath", 42, 38, 5, 5],
        ],
      },
    ],
  },

  // ======================================================== 2 BHK independent houses (about 30x40 ft plot)
  {
    id: "2bhk-house-g",
    name: "2 BHK House, Ground Floor",
    description: "Single-storey: car porch, sit-out, pooja, living, kitchen with utility, two bedrooms off a passage. About 1,300 sq ft.",
    category: "house",
    bhk: 2,
    levels: "Ground floor",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "Car Porch", 0, 0, 10, 16],
          ["foyer", "Sit-out / Foyer", 10, 0, 12, 5],
          ["pooja", "Pooja", 22, 0, 10, 5],
          ["living", "Living", 10, 5, 22, 12],
          ["utility", "Utility / Wash", 0, 16, 10, 10],
          ["kitchen", "Kitchen", 10, 17, 10, 9],
          ["dining", "Dining", 20, 17, 8, 9],
          ["toilet", "Common WC", 28, 17, 4, 9],
          passage(0, 26, 32, 4),
          ["master-bedroom", "Master", 0, 30, 13, 11],
          ["bathroom", "Attached Bath", 13, 30, 5, 7],
          ["bedroom", "Bedroom 2", 18, 30, 10, 11],
          ["bathroom", "Attached Bath", 28, 30, 4, 7],
        ],
      },
    ],
  },
  {
    id: "2bhk-house-g1",
    name: "2 BHK House, G+1",
    description: "Parents' bedroom downstairs; master suite, study and family lounge upstairs. About 2,200 sq ft over two floors.",
    category: "house",
    bhk: 2,
    levels: "G+1",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "Car Porch", 0, 0, 10, 16],
          ["foyer", "Sit-out / Foyer", 10, 0, 12, 5],
          ["pooja", "Pooja", 22, 0, 10, 5],
          ["living", "Living", 10, 5, 22, 12],
          stair(2, 16),
          ["kitchen", "Kitchen", 10, 17, 10, 9],
          ["dining", "Dining", 20, 17, 8, 9],
          ["toilet", "Common WC", 28, 17, 4, 9],
          passage(0, 26, 32, 4),
          ["bedroom", "Bedroom 1", 0, 30, 13, 11],
          ["bathroom", "Attached Bath", 13, 30, 5, 7],
          ["utility", "Utility / Wash", 18, 30, 14, 6],
          ["store", "Store", 18, 36, 14, 5],
        ],
      },
      {
        name: "First Floor",
        rooms: [
          stair(2, 16),
          ["living", "Family Lounge", 10, 16, 22, 10],
          ["master-bedroom", "Master", 0, 0, 14, 16],
          ["bathroom", "Master Bath", 14, 0, 6, 8],
          ["dress", "Dress", 14, 8, 6, 8],
          ["balcony", "Balcony", 20, 0, 12, 6],
          ["study", "Study / WFH", 20, 6, 12, 10],
          ["terrace", "Open Terrace", 0, 26, 32, 10],
        ],
      },
    ],
  },
  {
    id: "2bhk-house-g2",
    name: "2 BHK House, G+2",
    description: "Living and home office downstairs, both bedrooms on the first floor, terrace room and solar on top. About 3,300 sq ft.",
    category: "house",
    bhk: 2,
    levels: "G+2",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "Car Porch", 0, 0, 10, 16],
          ["foyer", "Sit-out / Foyer", 10, 0, 12, 5],
          ["pooja", "Pooja", 22, 0, 10, 5],
          ["living", "Living", 10, 5, 22, 12],
          stair(2, 16),
          ["kitchen", "Kitchen", 10, 17, 10, 9],
          ["dining", "Dining", 20, 17, 8, 9],
          ["toilet", "Common WC", 28, 17, 4, 9],
          passage(0, 26, 32, 4),
          ["study", "Home Office", 0, 30, 13, 11],
          ["toilet", "Powder Room", 13, 30, 5, 5],
          ["utility", "Utility / Wash", 18, 30, 14, 6],
          ["store", "Store", 18, 36, 14, 5],
        ],
      },
      {
        name: "First Floor",
        rooms: [
          stair(2, 16),
          ["living", "Family Lounge", 10, 16, 22, 10],
          ["master-bedroom", "Master", 0, 0, 12, 16],
          ["bathroom", "Master Bath", 12, 0, 6, 8],
          ["dress", "Dress", 12, 8, 6, 8],
          ["balcony", "Balcony", 18, 0, 14, 4],
          ["bedroom", "Bedroom 2", 18, 4, 10, 12],
          ["bathroom", "Attached Bath", 28, 4, 4, 12],
          ["terrace", "Open Terrace", 0, 26, 32, 10],
        ],
      },
      {
        name: "Second Floor",
        rooms: [
          stair(2, 16),
          ["other", "Terrace Room", 0, 0, 14, 16],
          ["bathroom", "Attached Bath", 14, 0, 5, 8],
          ["terrace", "Open Terrace", 10, 16, 22, 20],
        ],
      },
    ],
  },

  // ======================================================== 3 BHK independent houses (about 40x50 ft plot)
  {
    id: "3bhk-house-g",
    name: "3 BHK House, Ground Floor",
    description: "Single-storey: porch, sit-out, guest WC, pooja, third bedroom by the living room, store, passage to two more suites. About 1,900 sq ft.",
    category: "house",
    bhk: 3,
    levels: "Ground floor",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "Car Porch", 0, 0, 10, 18],
          ["foyer", "Sit-out / Foyer", 10, 0, 12, 6],
          ["toilet", "Guest WC", 22, 0, 5, 6],
          ["pooja", "Pooja", 27, 0, 7, 6],
          ["bathroom", "Attached Bath", 34, 0, 8, 6],
          ["living", "Living", 10, 6, 20, 14],
          ["bedroom", "Bedroom 3", 30, 6, 12, 14],
          ["store", "Store", 0, 20, 10, 10],
          ["dining", "Dining", 10, 20, 12, 10],
          ["kitchen", "Kitchen", 22, 20, 12, 10],
          ["utility", "Utility / Wash", 34, 20, 8, 10],
          passage(0, 30, 42, 4),
          ["master-bedroom", "Master", 0, 34, 15, 12],
          ["bathroom", "Master Bath", 15, 34, 6, 8],
          ["dress", "Dress", 15, 42, 6, 4],
          ["bedroom", "Bedroom 2", 21, 34, 12, 12],
          ["bathroom", "Attached Bath", 33, 34, 5, 7],
        ],
      },
    ],
  },
  {
    id: "3bhk-house-g1",
    name: "3 BHK House, G+1",
    description: "Parents' room, home office and back garden downstairs; master suite, second bedroom and study upstairs. About 3,500 sq ft.",
    category: "house",
    bhk: 3,
    levels: "G+1",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "Car Porch", 0, 0, 10, 18],
          ["foyer", "Sit-out / Foyer", 10, 0, 12, 6],
          ["toilet", "Guest WC", 22, 0, 5, 6],
          ["pooja", "Pooja", 27, 0, 7, 6],
          ["bathroom", "Attached Bath", 34, 0, 8, 6],
          ["living", "Living", 10, 6, 20, 14],
          ["bedroom", "Bedroom 1", 30, 6, 12, 14],
          stair(2, 20),
          ["dining", "Dining", 10, 20, 12, 10],
          ["kitchen", "Kitchen", 22, 20, 12, 10],
          ["utility", "Utility / Wash", 34, 20, 8, 10],
          passage(0, 30, 42, 4),
          ["study", "Home Office", 0, 34, 13, 12],
          ["store", "Store", 13, 34, 5, 6],
          ["bathroom", "Common Bath", 13, 40, 5, 6],
          ["terrace", "Back Garden", 18, 34, 24, 12],
        ],
      },
      {
        name: "First Floor",
        rooms: [
          stair(2, 20),
          ["living", "Family Lounge", 10, 20, 22, 10],
          ["master-bedroom", "Master", 0, 0, 16, 20],
          ["bathroom", "Master Bath", 16, 0, 6, 10],
          ["dress", "Dress", 16, 10, 6, 10],
          ["balcony", "Balcony", 22, 0, 14, 8],
          ["bedroom", "Bedroom 2", 22, 8, 14, 12],
          ["bathroom", "Attached Bath", 36, 8, 6, 8],
          ["study", "Study / WFH", 32, 20, 10, 10],
          ["bathroom", "Common Bath", 10, 30, 6, 5],
          ["terrace", "Open Terrace", 16, 30, 26, 10],
        ],
      },
    ],
  },
  {
    id: "3bhk-house-g2",
    name: "3 BHK House, G+2",
    description: "Living, office and garden downstairs; master and second bedroom with theatre on the first; third bedroom, gym and roof terrace on top. About 5,000 sq ft.",
    category: "house",
    bhk: 3,
    levels: "G+2",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "Car Porch", 0, 0, 10, 18],
          ["foyer", "Sit-out / Foyer", 10, 0, 12, 6],
          ["toilet", "Guest WC", 22, 0, 5, 6],
          ["pooja", "Pooja", 27, 0, 7, 6],
          ["bathroom", "Attached Bath", 34, 0, 8, 6],
          ["living", "Living", 10, 6, 20, 14],
          ["study", "Home Office", 30, 6, 12, 14],
          stair(2, 20),
          ["dining", "Dining", 10, 20, 12, 10],
          ["kitchen", "Kitchen", 22, 20, 12, 10],
          ["utility", "Utility / Wash", 34, 20, 8, 10],
          passage(0, 30, 42, 4),
          ["store", "Store", 0, 34, 13, 12],
          ["bathroom", "Common Bath", 13, 34, 5, 6],
          ["terrace", "Back Garden", 18, 34, 24, 12],
        ],
      },
      {
        name: "First Floor",
        rooms: [
          stair(2, 20),
          ["living", "Family Lounge", 10, 20, 22, 10],
          ["master-bedroom", "Master", 0, 0, 16, 20],
          ["bathroom", "Master Bath", 16, 0, 6, 10],
          ["dress", "Dress", 16, 10, 6, 10],
          ["balcony", "Balcony", 22, 0, 14, 8],
          ["bedroom", "Bedroom 2", 22, 8, 14, 12],
          ["bathroom", "Attached Bath", 36, 8, 6, 8],
          ["other", "Home Theatre", 32, 20, 10, 10],
          ["bathroom", "Common Bath", 10, 30, 6, 5],
          ["terrace", "Open Terrace", 16, 30, 26, 10],
        ],
      },
      {
        name: "Second Floor",
        rooms: [
          stair(2, 20),
          ["living", "Lounge", 10, 20, 22, 10],
          ["bedroom", "Bedroom 3", 0, 0, 16, 20],
          ["bathroom", "Attached Bath", 16, 0, 6, 10],
          ["dress", "Dress", 16, 10, 6, 10],
          ["balcony", "Balcony", 22, 0, 14, 8],
          ["other", "Gym / Yoga Room", 22, 8, 14, 12],
          ["terrace", "Roof Terrace", 10, 30, 32, 12],
        ],
      },
    ],
  },

  // ======================================================== 4 BHK independent houses (about 60x60 ft plot)
  {
    id: "4bhk-house-g",
    name: "4 BHK House, Ground Floor",
    description: "Single-storey villa: two-car porch, pooja, guest suite by the living room, open kitchen, pantry, three suites off a passage. About 2,900 sq ft.",
    category: "house",
    bhk: 4,
    levels: "Ground floor",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "2-Car Porch", 0, 0, 18, 18],
          ["foyer", "Foyer / Sit-out", 18, 0, 12, 7],
          ["toilet", "Guest WC", 30, 0, 4, 7],
          ["pooja", "Pooja", 34, 0, 8, 7],
          ["bathroom", "Attached Bath", 47, 0, 6, 7],
          ["living", "Living", 18, 7, 20, 16],
          ["bedroom", "Bedroom 4", 38, 7, 15, 16],
          ["store", "Pantry / Store", 8, 23, 10, 12],
          ["dining", "Dining", 18, 23, 14, 12],
          ["kitchen", "Open Kitchen", 32, 23, 12, 12],
          ["utility", "Utility / Wash", 44, 23, 9, 12],
          passage(0, 35, 53, 4),
          ["master-bedroom", "Master", 0, 39, 16, 12],
          ["bathroom", "Master Bath", 16, 39, 7, 8],
          ["dress", "Walk-in Dress", 16, 47, 7, 4],
          ["bedroom", "Bedroom 2", 23, 39, 13, 12],
          ["bathroom", "Attached Bath", 36, 39, 5, 7],
          ["bedroom", "Bedroom 3", 41, 39, 12, 12],
          ["bathroom", "Attached Bath", 36, 46, 5, 5],
        ],
      },
    ],
  },
  {
    id: "4bhk-house-g1",
    name: "4 BHK House, G+1",
    description: "Parents' room, home office and garden downstairs; master, two bedrooms, lounge and terrace upstairs. About 5,000 sq ft.",
    category: "house",
    bhk: 4,
    levels: "G+1",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "2-Car Porch", 0, 0, 18, 18],
          ["foyer", "Foyer / Sit-out", 18, 0, 12, 7],
          ["toilet", "Guest WC", 30, 0, 4, 7],
          ["pooja", "Pooja", 34, 0, 8, 7],
          ["bathroom", "Attached Bath", 47, 0, 6, 7],
          ["living", "Living", 18, 7, 20, 16],
          ["bedroom", "Bedroom 1", 38, 7, 15, 16],
          stair(6, 25),
          ["dining", "Dining", 18, 23, 14, 12],
          ["kitchen", "Open Kitchen", 32, 23, 12, 12],
          ["utility", "Utility / Wash", 44, 23, 9, 12],
          passage(0, 35, 53, 4),
          ["study", "Home Office", 0, 39, 14, 12],
          ["bathroom", "Common Bath", 14, 39, 6, 7],
          ["terrace", "Back Garden", 20, 39, 33, 12],
        ],
      },
      {
        name: "First Floor",
        rooms: [
          stair(6, 25),
          ["living", "Family Lounge", 14, 23, 24, 12],
          ["master-bedroom", "Master", 0, 5, 20, 18],
          ["bathroom", "Master Bath", 20, 5, 7, 9],
          ["dress", "Walk-in Dress", 20, 14, 7, 9],
          ["balcony", "Balcony", 27, 0, 13, 11],
          ["bedroom", "Bedroom 2", 27, 11, 13, 12],
          ["bathroom", "Attached Bath", 40, 11, 5, 8],
          ["bedroom", "Bedroom 3", 38, 23, 13, 12],
          ["bathroom", "Attached Bath", 38, 35, 5, 6],
          ["terrace", "Open Terrace", 14, 35, 24, 12],
        ],
      },
    ],
  },
  {
    id: "4bhk-house-g2",
    name: "4 BHK House, G+2",
    description: "Living and office downstairs; master, second bedroom and theatre on the first; two more bedrooms, gym and roof terrace on top. About 7,500 sq ft.",
    category: "house",
    bhk: 4,
    levels: "G+2",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "2-Car Porch", 0, 0, 18, 18],
          ["foyer", "Foyer / Sit-out", 18, 0, 12, 7],
          ["toilet", "Guest WC", 30, 0, 4, 7],
          ["pooja", "Pooja", 34, 0, 8, 7],
          ["bathroom", "Attached Bath", 47, 0, 6, 7],
          ["living", "Living", 18, 7, 20, 16],
          ["study", "Home Office", 38, 7, 15, 16],
          stair(6, 25),
          ["dining", "Dining", 18, 23, 14, 12],
          ["kitchen", "Open Kitchen", 32, 23, 12, 12],
          ["utility", "Utility / Wash", 44, 23, 9, 12],
          passage(0, 35, 53, 4),
          ["store", "Store", 0, 39, 14, 12],
          ["bathroom", "Common Bath", 14, 39, 6, 7],
          ["terrace", "Back Garden", 20, 39, 33, 12],
        ],
      },
      {
        name: "First Floor",
        rooms: [
          stair(6, 25),
          ["living", "Family Lounge", 14, 23, 24, 12],
          ["master-bedroom", "Master", 0, 5, 20, 18],
          ["bathroom", "Master Bath", 20, 5, 7, 9],
          ["dress", "Walk-in Dress", 20, 14, 7, 9],
          ["balcony", "Balcony", 27, 0, 13, 11],
          ["bedroom", "Bedroom 2", 27, 11, 13, 12],
          ["bathroom", "Attached Bath", 40, 11, 5, 8],
          ["other", "Home Theatre", 38, 23, 13, 12],
          ["bathroom", "Common Bath", 14, 35, 5, 6],
          ["terrace", "Open Terrace", 19, 35, 19, 12],
        ],
      },
      {
        name: "Second Floor",
        rooms: [
          stair(6, 25),
          ["living", "Lounge", 14, 23, 24, 12],
          ["bedroom", "Bedroom 3", 0, 5, 20, 18],
          ["bathroom", "Attached Bath", 20, 5, 7, 9],
          ["dress", "Dress", 20, 14, 7, 9],
          ["balcony", "Balcony", 27, 0, 13, 11],
          ["bedroom", "Bedroom 4", 27, 11, 13, 12],
          ["bathroom", "Attached Bath", 40, 11, 5, 8],
          ["other", "Gym / Yoga Room", 38, 23, 13, 12],
          ["terrace", "Roof Terrace", 14, 35, 37, 12],
        ],
      },
    ],
  },

  // ======================================================== narrow row houses (about 20x40 ft plot)
  {
    id: "2bhk-row-g1",
    name: "2 BHK Row House, G+1",
    description: "For a 20×40 ft plot: bike porch, living, stair, dining-kitchen and utility below; two bedrooms and a lounge above. About 1,200 sq ft.",
    category: "house",
    bhk: 2,
    levels: "G+1",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "Porch / Bike Parking", 0, 0, 17, 8],
          ["living", "Living", 0, 8, 13, 10],
          stair(13, 8, 4, 10),
          ["dining", "Dining", 0, 18, 10, 9],
          ["kitchen", "Kitchen", 10, 18, 7, 9],
          ["bathroom", "Common Bath", 0, 27, 5, 9],
          ["store", "Store", 5, 27, 7, 9],
          ["utility", "Utility / Wash", 12, 27, 5, 9],
        ],
      },
      {
        name: "First Floor",
        rooms: [
          stair(13, 8, 4, 10),
          passage(13, 18, 4, 9, "Landing"),
          ["living", "Family Lounge", 0, 18, 13, 9],
          ["master-bedroom", "Master", 0, 0, 13, 18],
          ["bathroom", "Master Bath", 13, 0, 4, 8],
          ["bedroom", "Bedroom 2", 0, 27, 12, 9],
          ["bathroom", "Attached Bath", 12, 27, 5, 9],
        ],
      },
    ],
  },
  {
    id: "3bhk-row-g2",
    name: "3 BHK Row House, G+2",
    description: "For a 20×40 ft plot built up three floors: living and kitchen below, two bedrooms on the first, third bedroom and terrace on top. About 1,800 sq ft.",
    category: "house",
    bhk: 3,
    levels: "G+2",
    floors: [
      {
        name: "Ground Floor",
        rooms: [
          ["parking", "Porch / Bike Parking", 0, 0, 17, 8],
          ["living", "Living", 0, 8, 13, 10],
          stair(13, 8, 4, 10),
          ["dining", "Dining", 0, 18, 10, 9],
          ["kitchen", "Kitchen", 10, 18, 7, 9],
          ["bathroom", "Common Bath", 0, 27, 5, 9],
          ["store", "Store", 5, 27, 7, 9],
          ["utility", "Utility / Wash", 12, 27, 5, 9],
        ],
      },
      {
        name: "First Floor",
        rooms: [
          stair(13, 8, 4, 10),
          passage(13, 18, 4, 9, "Landing"),
          ["living", "Family Lounge", 0, 18, 13, 9],
          ["master-bedroom", "Master", 0, 0, 13, 18],
          ["bathroom", "Master Bath", 13, 0, 4, 8],
          ["bedroom", "Bedroom 2", 0, 27, 12, 9],
          ["bathroom", "Attached Bath", 12, 27, 5, 9],
        ],
      },
      {
        name: "Second Floor",
        rooms: [
          stair(13, 8, 4, 10),
          passage(13, 18, 4, 9, "Landing"),
          ["bedroom", "Bedroom 3", 0, 0, 13, 18],
          ["bathroom", "Attached Bath", 13, 0, 4, 8],
          ["terrace", "Open Terrace", 0, 18, 13, 18],
        ],
      },
    ],
  },
];
