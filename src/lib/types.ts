export interface WallFeature {
  type: "door" | "window" | "opening";
  relativePosition: number;
  relativeWidth: number;
}

export interface Wall {
  id: string;
  relativeLength: number;
  features?: WallFeature[];
}

export interface RoomState {
  walls: Wall[];
  confidence: "low" | "medium" | "high";
  notes?: string;
}

export interface ScaledWall {
  id: string;
  lengthRangeMm: {
    min: number;
    max: number;
  };
  confidence: "low" | "medium" | "high";
}

export interface CustomShape {
  points: Array<{ x: number; y: number }>;
  scaleMeters: number;
}

export interface ScaledMeasurements {
  walls: ScaledWall[];
  floorAreaRangeM2: {
    min: number;
    max: number;
  };
  ceilingHeight: "low" | "standard" | "high";
  layoutType: "rectangular" | "l-shaped" | "irregular" | "custom";
  customShape?: CustomShape;
}

export interface Keyframe {
  perspective: "front" | "corner" | "wide" | "detail";
  description?: string;
  imageData?: string;
  storageId?: string;
  imageUrl?: string;
  capturedAt: number;
}

export type SessionStatus =
  | "scanning"
  | "anchor_pending"
  | "measured"
  | "generating"
  | "complete";

export interface Session {
  _id: string;
  status: SessionStatus;
  roomState?: RoomState;
  scaledMeasurements?: ScaledMeasurements;
  keyframes?: Keyframe[];
  selectedStyle?: string;
  selectedKeyframeIndex?: number;
  makeoverImageData?: string;
  createdAt: number;
}

export const STYLES = [
  {
    id: "modern-minimal",
    name: "Modern Minimal",
    description: "Clean lines, neutral palette, minimal furniture",
  },
  {
    id: "cozy-warm",
    name: "Cozy Warm",
    description: "Earth tones, textured fabrics, plants",
  },
  {
    id: "scandinavian",
    name: "Scandinavian",
    description: "Light wood, white walls, functional simplicity",
  },
] as const;

export type StyleId = (typeof STYLES)[number]["id"];

// ============================================
// Room Concept Types (for consistent 2D generation)
// ============================================

export type CornerPerspective = "NE" | "NW" | "SE" | "SW";

export type FurnitureCategory =
  | "sofa"
  | "tv_console"
  | "coffee_table"
  | "floor_lamp"
  | "shelving"
  | "side_table"
  | "rug";

export type FurnitureVariant = {
  sofa: "compact" | "standard" | "luxury" | "lounge";
  tv_console: "compact" | "standard" | "low";
  coffee_table: "small" | "standard" | "glass";
  floor_lamp: "minimal" | "arc";
  shelving: "low" | "tall" | "industrial";
  side_table: "small" | "record";
  rug: "small";
};

export type MaterialType =
  | "fabric_light"
  | "fabric_dark"
  | "fabric_grey"
  | "fabric_beige"
  | "wood_light"
  | "wood_dark"
  | "wood_medium"
  | "wood_oak"
  | "metal_black"
  | "metal_brass"
  | "metal_chrome"
  | "glass_clear"
  | "leather_brown"
  | "leather_tan"
  | "neutral"
  | "white";

export interface FurniturePlacement {
  id: FurnitureCategory;
  variant: string;
  position: {
    x: number; // -1 to 1, where -1 is west wall, 1 is east wall
    z: number; // -1 to 1, where -1 is north wall, 1 is south wall
  };
  rotation: number; // degrees, 0 = facing north
  primaryWall?: "north" | "south" | "east" | "west";
  material: MaterialType;
}

export interface ColorPalette {
  wallPrimary: string; // hex color
  wallAccent?: string; // optional accent wall
  floor: string;
  ceiling: string;
  fabricPrimary: string; // for furniture upholstery
  woodTone: string; // for wood furniture
  metalTone?: string; // for metal accents
}

export interface RoomConcept {
  version: 1;
  style: string;
  furniture: FurniturePlacement[];
  colors: ColorPalette;
  layoutNotes: string;
  roomDimensions: {
    widthM: number;
    depthM: number;
    heightM: number;
  };
  wallFeatures: {
    north: WallFeature[];
    south: WallFeature[];
    east: WallFeature[];
    west: WallFeature[];
  };
}

export interface CornerGeneration {
  corner: CornerPerspective;
  storageId: string;
  imageUrl?: string;
  generatedAt: number;
}
