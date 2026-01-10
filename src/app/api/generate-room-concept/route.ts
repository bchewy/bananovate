import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import type {
  RoomConcept,
  RoomState,
  ScaledMeasurements,
  FurnitureCategory,
  MaterialType,
} from "@/lib/types";
import {
  mapWallsToCardinal,
  calculateRoomDimensions,
} from "@/lib/wall-feature-utils";
import { validateAndFixLayout } from "@/lib/furniture-layout";

// Valid furniture categories and their variants (must match 3D assets)
const VALID_FURNITURE: Record<FurnitureCategory, string[]> = {
  sofa: ["compact", "standard", "luxury", "lounge"],
  tv_console: ["compact", "standard", "low"],
  coffee_table: ["small", "standard", "glass"],
  floor_lamp: ["minimal", "arc"],
  shelving: ["low", "tall", "industrial"],
  side_table: ["small", "record"],
  rug: ["small"],
};

// Furniture dimensions in meters [width, depth] - from kaelan/assetResolver.js
// Used to inform AI placement and post-process collision detection
const FURNITURE_DIMENSIONS: Record<string, { w: number; d: number }> = {
  // Sofas
  "sofa.compact": { w: 1.8, d: 0.9 },
  "sofa.standard": { w: 2.4, d: 2.4 }, // L-shaped sectional
  "sofa.luxury": { w: 2.2, d: 1.0 },
  "sofa.lounge": { w: 0.9, d: 0.95 },
  // TV Consoles
  "tv_console.compact": { w: 1.2, d: 0.4 },
  "tv_console.standard": { w: 1.8, d: 0.45 },
  "tv_console.low": { w: 1.8, d: 0.45 },
  // Coffee Tables
  "coffee_table.small": { w: 0.9, d: 0.6 },
  "coffee_table.standard": { w: 1.2, d: 0.7 },
  "coffee_table.glass": { w: 1.1, d: 0.65 },
  // Lamps
  "floor_lamp.minimal": { w: 0.3, d: 0.3 },
  "floor_lamp.arc": { w: 0.4, d: 0.4 },
  // Shelving
  "shelving.low": { w: 1.0, d: 0.35 },
  "shelving.tall": { w: 1.0, d: 0.35 },
  "shelving.industrial": { w: 1.2, d: 0.4 },
  // Side Tables
  "side_table.small": { w: 0.5, d: 0.5 },
  "side_table.record": { w: 0.6, d: 0.5 },
  // Rugs
  "rug.small": { w: 1.5, d: 2.0 },
};

const VALID_MATERIALS: MaterialType[] = [
  "fabric_light",
  "fabric_dark",
  "fabric_grey",
  "fabric_beige",
  "wood_light",
  "wood_dark",
  "wood_medium",
  "wood_oak",
  "metal_black",
  "metal_brass",
  "metal_chrome",
  "glass_clear",
  "leather_brown",
  "leather_tan",
  "neutral",
  "white",
];

interface ConceptRequest {
  style: string;
  measurements: ScaledMeasurements;
  roomState?: RoomState;
  referenceImage?: string;
}

function formatFurnitureList(): string {
  return Object.entries(VALID_FURNITURE)
    .map(([category, variants]) => `- ${category}: ${variants.join(", ")}`)
    .join("\n");
}

function formatFurnitureWithDimensions(): string {
  return Object.entries(VALID_FURNITURE)
    .map(([category, variants]) => {
      const variantDetails = variants.map((v) => {
        const dims = FURNITURE_DIMENSIONS[`${category}.${v}`];
        return dims ? `${v} (${dims.w}m × ${dims.d}m)` : v;
      });
      return `- ${category}: ${variantDetails.join(", ")}`;
    })
    .join("\n");
}

function formatMaterialList(): string {
  return VALID_MATERIALS.join(", ");
}

export async function POST(req: Request): Promise<NextResponse> {
  const apiKey = process.env.GOOGLE_AI_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "GOOGLE_AI_API_KEY not configured" },
      { status: 500 }
    );
  }

  try {
    const { style, measurements, roomState, referenceImage }: ConceptRequest =
      await req.json();

    console.log("[RoomConcept API] Generating concept for style:", style);

    const ai = new GoogleGenAI({ apiKey });

    // Calculate room dimensions from measurements (include floor area for accuracy)
    const dimensions = calculateRoomDimensions({
      walls: measurements.walls,
      floorAreaRangeM2: measurements.floorAreaRangeM2,
      ceilingHeight: measurements.ceilingHeight,
    });

    // Map wall features to cardinal directions
    const wallFeatures = roomState?.walls
      ? mapWallsToCardinal(roomState.walls)
      : { north: [], south: [], east: [], west: [] };

    // Format wall features for prompt
    const wallFeatureDesc = Object.entries(wallFeatures)
      .map(([wall, features]) => {
        if (!features || features.length === 0) {
          return `  * ${wall.charAt(0).toUpperCase() + wall.slice(1)} wall: No doors or windows`;
        }
        return `  * ${wall.charAt(0).toUpperCase() + wall.slice(1)} wall: ${features.map((f) => `${f.type} at position ${Math.round(f.relativePosition * 100)}%`).join(", ")}`;
      })
      .join("\n");

    const prompt = `You are an interior designer creating a furniture layout for a ${style} style room.

ROOM SPECIFICATIONS:
- Dimensions: ${dimensions.widthM.toFixed(1)}m wide (x-axis) × ${dimensions.depthM.toFixed(1)}m deep (z-axis), ${dimensions.heightM.toFixed(1)}m ceiling
- Usable floor area: approximately ${(dimensions.widthM * dimensions.depthM).toFixed(1)} m²
- Layout type: ${measurements.layoutType}
- Wall features:
${wallFeatureDesc}

AVAILABLE FURNITURE WITH DIMENSIONS (width × depth in meters):
${formatFurnitureWithDimensions()}

AVAILABLE MATERIALS:
${formatMaterialList()}

CRITICAL PLACEMENT RULES:
1. NO OVERLAPS - Each piece occupies physical space. Calculate positions so furniture doesn't overlap.
2. WALL CLEARANCE - Items against walls need ~0.3m offset from wall edge. Wall-adjacent x/z should be ±0.7 to ±0.85, NOT ±1.0.
3. WALKWAY SPACE - Leave at least 0.8m clearance between furniture pieces for walking paths.
4. ROOM BOUNDS - All furniture must fit within the room. Consider piece dimensions when placing near edges.
5. TV console should be against a wall (preferably facing main seating)
6. Sofa typically faces TV console or focal point  
7. Coffee table goes in front of sofa with 0.4m gap
8. Floor lamps go in corners or beside seating
9. Rugs go under seating area (can overlap with furniture above it)
10. Side tables go adjacent to seating
11. Shelving goes against walls
12. Don't block doors or openings

POSITION COORDINATES:
- x: -1.0 = west wall, 0 = center, +1.0 = east wall
- z: -1.0 = north wall, 0 = center, +1.0 = south wall
- These are NORMALIZED coordinates. x=-0.8 with room width ${dimensions.widthM.toFixed(1)}m = ${(0.8 * dimensions.widthM / 2).toFixed(2)}m from center toward west.
- Use primaryWall to indicate which wall furniture faces toward or is placed against.

Return ONLY valid JSON (no markdown, no explanation) matching this exact schema:

{
  "version": 1,
  "style": "${style}",
  "furniture": [
    {
      "id": "sofa",
      "variant": "standard",
      "position": { "x": 0, "z": 0.3 },
      "rotation": 0,
      "primaryWall": "south",
      "material": "fabric_grey"
    }
  ],
  "colors": {
    "wallPrimary": "#FFFFFF",
    "wallAccent": null,
    "floor": "#D4A574",
    "ceiling": "#FAFAFA",
    "fabricPrimary": "#8C8C8C",
    "woodTone": "#6B4423",
    "metalTone": "#2C2C2C"
  },
  "layoutNotes": "Brief description of the layout and style choices"
}

Choose 4-6 furniture pieces that work well together for this ${style} style room.`;

    // Build content array
    const contents: (string | { inlineData: { mimeType: string; data: string } })[] = [];

    if (referenceImage) {
      contents.push({
        inlineData: {
          mimeType: "image/jpeg",
          data: referenceImage,
        },
      });
    }
    contents.push(prompt);

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents,
    });

    const text = response.candidates?.[0]?.content?.parts?.[0];
    if (!text || !("text" in text) || !text.text) {
      console.error("[RoomConcept API] No text response from model");
      return NextResponse.json(
        { error: "No response from model" },
        { status: 500 }
      );
    }

    console.log("[RoomConcept API] Raw response:", text.text.slice(0, 500));

    // Parse and validate the response
    let conceptData: Partial<RoomConcept>;
    try {
      // Clean the response (remove markdown code blocks if present)
      let jsonStr = text.text.trim();
      if (jsonStr.startsWith("```json")) {
        jsonStr = jsonStr.slice(7);
      }
      if (jsonStr.startsWith("```")) {
        jsonStr = jsonStr.slice(3);
      }
      if (jsonStr.endsWith("```")) {
        jsonStr = jsonStr.slice(0, -3);
      }
      conceptData = JSON.parse(jsonStr.trim());
    } catch (parseError) {
      console.error("[RoomConcept API] Failed to parse JSON:", parseError);
      return NextResponse.json(
        { error: "Failed to parse concept JSON" },
        { status: 500 }
      );
    }

    // Validate and filter furniture
    const validatedFurniture = (conceptData.furniture || []).filter((f) => {
      const category = f.id as FurnitureCategory;
      const validVariants = VALID_FURNITURE[category];
      if (!validVariants) {
        console.log(`[RoomConcept API] Skipping invalid category: ${f.id}`);
        return false;
      }
      if (!validVariants.includes(f.variant)) {
        console.log(`[RoomConcept API] Skipping invalid variant: ${f.id}.${f.variant}`);
        return false;
      }
      if (!VALID_MATERIALS.includes(f.material as MaterialType)) {
        console.log(`[RoomConcept API] Adjusting invalid material: ${f.material}`);
        f.material = "neutral" as MaterialType;
      }
      return true;
    });

    // Recalculate room dimensions with furniture-aware minimum size
    const finalDimensions = calculateRoomDimensions(
      {
        walls: measurements.walls,
        floorAreaRangeM2: measurements.floorAreaRangeM2,
        ceilingHeight: measurements.ceilingHeight,
      },
      validatedFurniture.map((f) => ({ id: f.id, variant: f.variant }))
    );

    // Run collision detection and fix overlaps
    const { furniture: fixedFurniture, fixes } = validateAndFixLayout(
      validatedFurniture,
      finalDimensions.widthM,
      finalDimensions.depthM
    );

    if (fixes.length > 0) {
      console.log("[RoomConcept API] Layout fixes applied:", fixes);
    }

    // Build final concept
    const roomConcept: RoomConcept = {
      version: 1,
      style,
      furniture: fixedFurniture,
      colors: conceptData.colors || {
        wallPrimary: "#FFFFFF",
        floor: "#D4A574",
        ceiling: "#FAFAFA",
        fabricPrimary: "#8C8C8C",
        woodTone: "#6B4423",
      },
      layoutNotes: conceptData.layoutNotes || "",
      roomDimensions: finalDimensions,
      wallFeatures,
    };

    console.log(
      "[RoomConcept API] Generated concept with",
      roomConcept.furniture.length,
      "furniture pieces,",
      "room size:",
      `${finalDimensions.widthM.toFixed(1)}m x ${finalDimensions.depthM.toFixed(1)}m`
    );

    return NextResponse.json({ roomConcept });
  } catch (error) {
    console.error("[RoomConcept API] Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to generate room concept: ${errorMessage}` },
      { status: 500 }
    );
  }
}
