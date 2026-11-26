import { WorkCategory } from '../types/work';

export interface FurnitureLetterGroup {
  letter: string;
  items: string[];
}

export const FURNITURE_DIRECTORY: FurnitureLetterGroup[] = [
  {
    letter: 'A',
    items: ['Armchair', 'Armoire'],
  },
  {
    letter: 'B',
    items: [
      'Bar stool',
      'Bassinet',
      'Beach chair',
      'Bean bag chair',
      'Bed',
      'Bed table',
      'Bench',
      'Bentwood rocker',
      'Bergere',
      'Bookcase',
      'Bookshelf',
      'Breakfront',
      'Buffet',
      'Bunk bed',
      'Bureau',
    ],
  },
  {
    letter: 'C',
    items: [
      'Cabinet',
      'Canopy bed',
      "Captain's chair",
      'Card table',
      'Carpet',
      'Cart',
      'Chair',
      'Chaise lounge',
      'Chandelier',
      'Chest',
      'Chest of drawers',
      'China cabinet',
      'Clothes valet',
      'Club chair',
      'Coffee table',
      'Console',
      'Cot',
      'Couch',
      'Cradle',
      'Credenza',
      'Crib',
      'Cubbies',
      'Cupboard',
      'Curio',
      'Curtains',
      'Cushion',
    ],
  },
  {
    letter: 'D',
    items: [
      'Deck chair',
      'Desk',
      'Desk chair',
      'Dining room table',
      "Director's chair",
      'Display cabinet',
      'Divan',
      'Drapery',
      'Drapes',
      'Dresser',
    ],
  },
  {
    letter: 'E',
    items: ['Easel', 'Easy chair', 'End table'],
  },
  {
    letter: 'F',
    items: [
      'Fauteuil',
      'File cabinet',
      'Folding chair',
      'Folding screen',
      'Footrest',
      'Footstool',
      'Four-poster bed',
      'Furnishings',
      'Furniture',
      'Futon',
    ],
  },
  {
    letter: 'G',
    items: [
      'Game table',
      'Garden bench',
      'Gateleg table',
      'Glider rocker',
      'Grandfather clock',
    ],
  },
  {
    letter: 'H',
    items: [
      'Hall tree',
      'Hammock',
      'Hassock',
      'Hat stand',
      'Headboard',
      'Highchair',
      'Hope chest',
      'Hutch',
    ],
  },
  {
    letter: 'I',
    items: ['Island'],
  },
  {
    letter: 'K',
    items: ['Kitchen island'],
  },
  {
    letter: 'L',
    items: [
      'Ladderback chair',
      'Lamp',
      'Lawn chair',
      'Lift chair',
      'Light',
      'Lintel',
      'Lounge chair',
      'Lounger',
      'Love seat',
    ],
  },
  {
    letter: 'M',
    items: ['Mantle', 'Mattress', 'Mirror', 'Murphy bed'],
  },
  {
    letter: 'N',
    items: ['Nightstand'],
  },
  {
    letter: 'O',
    items: ['Office chair', 'Ottoman'],
  },
  {
    letter: 'P',
    items: [
      'Pantry',
      'Park bench',
      'Patio chair',
      'Patio table',
      'Pew',
      'Piano bench',
      'Picnic table',
      'Pillow',
      'Porch swing',
    ],
  },
  {
    letter: 'R',
    items: ['Rack', 'Recliner', 'Rocking chair', 'Room divider', 'Rug'],
  },
  {
    letter: 'S',
    items: [
      'Sconce',
      'Screen',
      'Seat',
      'Secretary',
      'Sectional sofa',
      'Settee',
      'Shelf',
      'Shoji screen',
      'Sideboard',
      'Sleeper sofa',
      'Sofa',
      'Sofabed',
      'Stool',
    ],
  },
  {
    letter: 'T',
    items: [
      'Table',
      'Tansu',
      'Tea cart',
      'Throne',
      'Throw rug',
      'Trundle bed',
      'Tuffet',
    ],
  },
  {
    letter: 'V',
    items: ['Valet', 'Vanity', 'Venetian blinds', 'Vitrine'],
  },
  {
    letter: 'W',
    items: [
      'Wardrobe',
      'Waste basket',
      'Waterbed',
      'Window shades',
      'Windsor chair',
      'Wing chair',
      'Work table',
      'Writing desk',
    ],
  },
];

export const ALL_FURNITURE_TYPES: string[] = FURNITURE_DIRECTORY.flatMap(
  (group) => group.items
);

export function inferCategoryFromFurnitureType(
  term: string
): Exclude<WorkCategory, WorkCategory.All> {
  const lower = term.toLowerCase();

  if (
    lower.includes('sofa') ||
    lower.includes('couch') ||
    lower === 'divan' ||
    lower === 'settee' ||
    lower === 'love seat' ||
    lower === 'futon' ||
    lower === 'chaise lounge'
  ) {
    return WorkCategory.Sofas;
  }

  if (lower.includes('desk') || lower === 'secretary') {
    return WorkCategory.Desks;
  }

  if (
    lower.includes('table') ||
    lower === 'console' ||
    lower.includes('island') ||
    lower === 'nightstand' ||
    lower === 'vanity'
  ) {
    return WorkCategory.Tables;
  }

  if (
    lower.includes('chair') ||
    lower.includes('stool') ||
    lower.includes('bench') ||
    lower.includes('rocker') ||
    lower === 'bergere' ||
    lower === 'fauteuil' ||
    lower === 'recliner' ||
    lower === 'ottoman' ||
    lower === 'hassock' ||
    lower === 'footrest' ||
    lower === 'footstool' ||
    lower === 'seat' ||
    lower === 'pew' ||
    lower === 'throne' ||
    lower === 'tuffet' ||
    lower === 'lounger'
  ) {
    return WorkCategory.Chairs;
  }

  if (
    lower.includes('bed') ||
    lower === 'bassinet' ||
    lower === 'cot' ||
    lower === 'cradle' ||
    lower === 'crib' ||
    lower === 'headboard' ||
    lower === 'mattress' ||
    lower === 'hammock'
  ) {
    return WorkCategory.Beds;
  }

  if (
    lower === 'lamp' ||
    lower === 'light' ||
    lower === 'chandelier' ||
    lower === 'sconce'
  ) {
    return WorkCategory.Lighting;
  }

  if (
    lower.includes('cabinet') ||
    lower === 'armoire' ||
    lower === 'bookcase' ||
    lower === 'bookshelf' ||
    lower === 'breakfront' ||
    lower === 'buffet' ||
    lower === 'bureau' ||
    lower.includes('chest') ||
    lower === 'credenza' ||
    lower === 'cubbies' ||
    lower === 'cupboard' ||
    lower === 'curio' ||
    lower === 'dresser' ||
    lower === 'hutch' ||
    lower === 'pantry' ||
    lower === 'rack' ||
    lower === 'shelf' ||
    lower === 'sideboard' ||
    lower === 'tansu' ||
    lower === 'vitrine' ||
    lower === 'wardrobe' ||
    lower.includes('cart') ||
    lower.includes('valet') ||
    lower === 'hall tree' ||
    lower === 'hat stand'
  ) {
    return WorkCategory.Storage;
  }

  return WorkCategory.Decor;
}
