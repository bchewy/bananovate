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
