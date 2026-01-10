export interface PriceRange {
  min: number;
  max: number;
  currency: string;
}

export interface FurnitureInfo {
  displayName: string;
  category: string;
  searchKeywords: string;
  priceRange: PriceRange;
}

export const FURNITURE_CATALOG: Record<string, FurnitureInfo> = {
  // Sofas
  "sofa.compact": {
    displayName: "Compact 2-Seater Sofa",
    category: "Seating",
    searchKeywords: "2 seater sofa compact fabric",
    priceRange: { min: 300, max: 800, currency: "SGD" },
  },
  "sofa.standard": {
    displayName: "L-Shaped Sectional Sofa",
    category: "Seating",
    searchKeywords: "L shaped sectional sofa 3 seater",
    priceRange: { min: 800, max: 2500, currency: "SGD" },
  },
  "sofa.luxury": {
    displayName: "Chesterfield Sofa",
    category: "Seating",
    searchKeywords: "chesterfield sofa tufted",
    priceRange: { min: 1200, max: 4000, currency: "SGD" },
  },
  "sofa.lounge": {
    displayName: "Single Seat Lounge Chair",
    category: "Seating",
    searchKeywords: "lounge chair single seater accent",
    priceRange: { min: 150, max: 600, currency: "SGD" },
  },

  // TV Consoles
  "tv_console.compact": {
    displayName: "Compact TV Console",
    category: "Storage",
    searchKeywords: "TV console cabinet compact",
    priceRange: { min: 80, max: 300, currency: "SGD" },
  },
  "tv_console.standard": {
    displayName: "Standard TV Console",
    category: "Storage",
    searchKeywords: "TV console cabinet modern",
    priceRange: { min: 150, max: 500, currency: "SGD" },
  },
  "tv_console.low": {
    displayName: "Low Profile TV Console",
    category: "Storage",
    searchKeywords: "TV console low cabinet",
    priceRange: { min: 120, max: 400, currency: "SGD" },
  },

  // Coffee Tables
  "coffee_table.small": {
    displayName: "Small Coffee Table",
    category: "Tables",
    searchKeywords: "coffee table small compact",
    priceRange: { min: 50, max: 200, currency: "SGD" },
  },
  "coffee_table.standard": {
    displayName: "Standard Coffee Table",
    category: "Tables",
    searchKeywords: "coffee table wood living room",
    priceRange: { min: 100, max: 400, currency: "SGD" },
  },
  "coffee_table.glass": {
    displayName: "Glass Coffee Table",
    category: "Tables",
    searchKeywords: "coffee table glass top modern",
    priceRange: { min: 150, max: 500, currency: "SGD" },
  },

  // Floor Lamps
  "floor_lamp.minimal": {
    displayName: "Minimal Floor Lamp",
    category: "Lighting",
    searchKeywords: "floor lamp minimal modern standing",
    priceRange: { min: 40, max: 150, currency: "SGD" },
  },
  "floor_lamp.arc": {
    displayName: "Arc Floor Lamp",
    category: "Lighting",
    searchKeywords: "arc floor lamp curved standing",
    priceRange: { min: 80, max: 300, currency: "SGD" },
  },

  // Shelving
  "shelving.low": {
    displayName: "Low Shelf Unit",
    category: "Storage",
    searchKeywords: "shelf unit low bookshelf",
    priceRange: { min: 60, max: 200, currency: "SGD" },
  },
  "shelving.tall": {
    displayName: "Tall Shelf Unit",
    category: "Storage",
    searchKeywords: "tall bookshelf storage shelf",
    priceRange: { min: 100, max: 400, currency: "SGD" },
  },
  "shelving.industrial": {
    displayName: "Industrial Steel Frame Shelves",
    category: "Storage",
    searchKeywords: "industrial shelf metal frame",
    priceRange: { min: 150, max: 500, currency: "SGD" },
  },

  // Side Tables
  "side_table.small": {
    displayName: "Small Side Table",
    category: "Tables",
    searchKeywords: "side table small accent end table",
    priceRange: { min: 30, max: 120, currency: "SGD" },
  },
  "side_table.record": {
    displayName: "Record Player Side Table",
    category: "Tables",
    searchKeywords: "side table record player stand",
    priceRange: { min: 80, max: 250, currency: "SGD" },
  },

  // Rugs
  "rug.small": {
    displayName: "Small Area Rug",
    category: "Decor",
    searchKeywords: "area rug carpet living room",
    priceRange: { min: 30, max: 150, currency: "SGD" },
  },
};

export interface SearchUrls {
  shopee: string;
  lazada: string;
}

export function generateSearchUrls(
  keywords: string,
  material?: string
): SearchUrls {
  const materialSuffix =
    material && material !== "neutral" ? ` ${material.replace(/_/g, " ")}` : "";
  const searchTerms = `${keywords}${materialSuffix}`;
  const encodedQuery = encodeURIComponent(searchTerms);

  return {
    shopee: `https://shopee.sg/search?keyword=${encodedQuery}`,
    lazada: `https://www.lazada.sg/catalog/?q=${encodedQuery}`,
  };
}

export function getFurnitureInfo(
  id: string,
  variant: string,
  material: string,
  customUrl?: string
): {
  displayName: string;
  category: string;
  isCustom: boolean;
  searchUrls: SearchUrls;
  priceRange: PriceRange | null;
} {
  const key = `${id}.${variant}`;
  const catalogEntry = FURNITURE_CATALOG[key];

  if (customUrl || !catalogEntry) {
    return {
      displayName: "Custom Furniture",
      category: "Custom",
      isCustom: true,
      searchUrls: generateSearchUrls("furniture home decor"),
      priceRange: null,
    };
  }

  return {
    displayName: catalogEntry.displayName,
    category: catalogEntry.category,
    isCustom: false,
    searchUrls: generateSearchUrls(catalogEntry.searchKeywords, material),
    priceRange: catalogEntry.priceRange,
  };
}

export function formatPriceRange(priceRange: PriceRange | null): string {
  if (!priceRange) return "Price varies";
  return `$${priceRange.min} - $${priceRange.max} ${priceRange.currency}`;
}

export function formatMaterialName(material: string): string {
  const materialNames: Record<string, string> = {
    fabric_light: "Light Fabric",
    fabric_dark: "Dark Fabric",
    fabric_grey: "Grey Fabric",
    fabric_beige: "Beige Fabric",
    wood_light: "Light Wood",
    wood_dark: "Dark Wood",
    wood_medium: "Medium Wood",
    wood_oak: "Oak Wood",
    metal_black: "Black Metal",
    metal_brass: "Brass",
    metal_chrome: "Chrome",
    glass_clear: "Clear Glass",
    leather_brown: "Brown Leather",
    leather_tan: "Tan Leather",
    neutral: "Neutral",
    white: "White",
  };

  return materialNames[material] || material.replace(/_/g, " ");
}
