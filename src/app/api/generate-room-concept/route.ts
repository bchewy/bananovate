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
- Dimensions: ${dimensions.widthM.toFixed(1)}m x ${dimensions.depthM.toFixed(1)}m, ${dimensions.heightM.toFixed(1)}m ceiling
- Layout type: ${measurements.layoutType}
- Wall features:
${wallFeatureDesc}

AVAILABLE FURNITURE (you MUST only use these exact categories and variants):
${formatFurnitureList()}

AVAILABLE MATERIALS:
${formatMaterialList()}

FURNITURE PLACEMENT RULES:
- TV console should be against a wall (preferably facing main seating)
- Sofa typically faces TV console or focal point
- Coffee table goes in front of sofa, centered
- Floor lamps go in corners or beside seating
- Rugs should be under seating areas
- Don't block doors or openings
- Side tables go next to seating
- Shelving goes against walls

POSITION COORDINATES:
- x: -1 (west wall) to 1 (east wall)
- z: -1 (north wall) to 1 (south wall)
- Use primaryWall to indicate which wall furniture is against/facing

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

    // Build final concept
    const roomConcept: RoomConcept = {
      version: 1,
      style,
      furniture: validatedFurniture,
      colors: conceptData.colors || {
        wallPrimary: "#FFFFFF",
        floor: "#D4A574",
        ceiling: "#FAFAFA",
        fabricPrimary: "#8C8C8C",
        woodTone: "#6B4423",
      },
      layoutNotes: conceptData.layoutNotes || "",
      roomDimensions: dimensions,
      wallFeatures,
    };

    console.log(
      "[RoomConcept API] Generated concept with",
      roomConcept.furniture.length,
      "furniture pieces"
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
