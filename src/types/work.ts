export enum WorkCategory {
  All = 'All',
  Chairs = 'Chairs',
  Tables = 'Tables',
  Sofas = 'Sofas',
  Desks = 'Desks',
  Storage = 'Storage',
  Beds = 'Beds',
  Lighting = 'Lighting',
  Decor = 'Decor',
}

export enum CurrencyCode {
  USD = 'USD',
  EUR = 'EUR',
  MAD = 'MAD',
}

export enum SortOption {
  Featured = 'featured',
  PriceAsc = 'price-asc',
  PriceDesc = 'price-desc',
  NameAsc = 'name-asc',
}

export enum ViewDensity {
  Pure = 'pure',
  Detailed = 'detailed',
}

export interface WorkView {
  id: string;
  label: string;
  imageUrl: string;
}

export interface WorkPiece {
  id: string;
  title: string;
  category: Exclude<WorkCategory, WorkCategory.All>;
  furnitureType?: string;
  price: number;
  imageUrl: string;
  views?: WorkView[];
  dimensions: string;
  materials: string;
  notes: string;
  year: string;
  isCustom?: boolean;
}
