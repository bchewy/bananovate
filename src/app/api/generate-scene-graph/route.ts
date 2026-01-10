import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import type { SceneGraph, SceneGraphObject } from "@/lib/scene-graph-builder";
import type { ScaledMeasurements } from "@/lib/types";

interface SceneGraphRequest {
  makeoverImageBase64: string;
  measurements: ScaledMeasurements;
  style: string;
}

const SCENE_GRAPH_PROMPT = `You are analyzing an interior design makeover image to identify furniture for 3D rendering.

Analyze this room and identify furniture items. You MUST ONLY use these exact id+variant combinations (we only have 3D models for these):

AVAILABLE FURNITURE (id.variant):
- sofa.compact (2-seater canvas sofa)
- sofa.standard (3-section L-shaped sofa)
- sofa.luxury (chesterfield sofa)
- sofa.lounge (single seat lounge)
- tv_console.compact (2-section medium height)
- tv_console.standard (3-section rectangle)
- tv_console.low (3-section short legs)
- coffee_table.small
- coffee_table.standard
- coffee_table.glass
- floor_lamp.minimal
- floor_lamp.arc
- shelving.low (small shelf)
- shelving.tall
- shelving.industrial (steel frame)
- side_table.small
- side_table.record
- rug.small

MATERIALS: fabric_light, fabric_dark, fabric_grey, fabric_beige, wood_light, wood_dark, wood_medium, wood_oak, metal_black, metal_brass, metal_chrome, glass_clear, leather_brown, leather_tan, neutral, white

POSITIONS: center, back_left, back_right, front_left, front_right, left_wall, right_wall
WALLS (for wall items): north, south, east, west
ORIENTATIONS: facing_tv, facing_window, facing_door, facing_center

Return ONLY valid JSON:
{
  "objects": [
    {"id": "sofa", "variant": "standard", "material": "fabric_grey", "position": "center", "orientation": "facing_tv"},
    {"id": "tv_console", "variant": "low", "material": "wood_dark", "wall": "north"},
    {"id": "coffee_table", "variant": "small", "material": "wood_light", "position": "center"}
  ],
  "layout": "layout_a",
  "style_detected": "minimalist"
}

CRITICAL: Only use id+variant combinations from the AVAILABLE FURNITURE list above. Skip any furniture that doesn't match.`;

function calculateRoomDimensions(measurements: ScaledMeasurements): {
  width: number;
  depth: number;
  height: number;
} {
  const { walls, layoutType, floorAreaRangeM2, ceilingHeight } = measurements;

  const heightMap: Record<string, number> = {
    low: 2.4,
    standard: 2.6,
    high: 3.0,
  };

  const height = heightMap[ceilingHeight] || 2.6;

  if (walls && walls.length >= 2) {
    const wallLengths = walls.map((w) => {
      const avg = (w.lengthRangeMm.min + w.lengthRangeMm.max) / 2;
      return avg / 1000;
    });

    if (layoutType === "rectangular" && walls.length >= 4) {
      const sortedLengths = [...wallLengths].sort((a, b) => b - a);
      return {
        width: Math.max(3.0, Math.min(sortedLengths[0], 8.0)),
        depth: Math.max(3.0, Math.min(sortedLengths[2] || sortedLengths[1], 8.0)),
        height,
      };
    }

    return {
      width: Math.max(3.0, Math.min(wallLengths[0] || 4.0, 8.0)),
      depth: Math.max(3.0, Math.min(wallLengths[1] || wallLengths[0] || 4.0, 8.0)),
      height,
    };
  }

  if (floorAreaRangeM2) {
    const avgArea = (floorAreaRangeM2.min + floorAreaRangeM2.max) / 2;
    const side = Math.sqrt(avgArea);
    return {
      width: Math.max(3.0, Math.min(side, 8.0)),
      depth: Math.max(3.0, Math.min(side, 8.0)),
      height,
    };
  }

  return { width: 4.0, depth: 4.0, height };
}

function getConstraintsFromLayout(
  layoutType: ScaledMeasurements["layoutType"]
): string[] {
  const constraints: string[] = [];

  if (layoutType === "l-shaped") {
    constraints.push("narrow_walkway");
  }

  constraints.push("window_east");

  return constraints;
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
    const { makeoverImageBase64, measurements, style }: SceneGraphRequest =
      await req.json();

    console.log("[SceneGraph API] Starting analysis for style:", style);
    console.log("[SceneGraph API] Image size:", Math.round(makeoverImageBase64.length / 1024), "KB");

    const ai = new GoogleGenAI({ apiKey });

    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: makeoverImageBase64,
      },
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [imagePart, SCENE_GRAPH_PROMPT],
    });

    console.log("[SceneGraph API] Got response from Gemini");

    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) {
      console.error("[SceneGraph API] No candidates in response");
      return NextResponse.json(
        { error: "No response from model" },
        { status: 500 }
      );
    }

    let jsonText: string | null = null;
    for (const part of candidate.content.parts) {
      if ("text" in part && part.text) {
        jsonText = part.text;
        break;
      }
    }

    if (!jsonText) {
      console.error("[SceneGraph API] No text response");
      return NextResponse.json(
        { error: "No JSON response from model" },
        { status: 500 }
      );
    }

    console.log("[SceneGraph API] Raw response:", jsonText.slice(0, 500));

    let parsed: { objects: SceneGraphObject[]; layout?: string; style_detected?: string };
    try {
      let cleanJson = jsonText
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();

      const jsonMatch = cleanJson.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleanJson = jsonMatch[0];
      }

      parsed = JSON.parse(cleanJson);
    } catch (parseError) {
      console.error("[SceneGraph API] JSON parse error:", parseError);
      console.error("[SceneGraph API] Full response was:", jsonText);

      parsed = {
        objects: [
          { id: "sofa", variant: "standard", material: "fabric_grey", position: "center" },
          { id: "coffee_table", variant: "standard", material: "wood_light", position: "center" },
        ],
        layout: "layout_a",
        style_detected: style,
      };
      console.log("[SceneGraph API] Using fallback furniture");
    }

    if (!Array.isArray(parsed.objects)) {
      console.error("[SceneGraph API] Invalid objects array");
      return NextResponse.json(
        { error: "Invalid scene graph structure" },
        { status: 500 }
      );
    }

    const VALID_FURNITURE: Record<string, string[]> = {
      sofa: ["compact", "standard", "luxury", "lounge"],
      tv_console: ["compact", "standard", "low"],
      coffee_table: ["small", "standard", "glass"],
      floor_lamp: ["minimal", "arc"],
      shelving: ["low", "tall", "industrial"],
      side_table: ["small", "record"],
      rug: ["small"],
    };

    const validObjects = parsed.objects.filter((obj) => {
      if (!obj.id || !obj.variant || !obj.material) return false;
      const validVariants = VALID_FURNITURE[obj.id];
      if (!validVariants) {
        console.log(`[SceneGraph API] Skipping unknown furniture type: ${obj.id}`);
        return false;
      }
      if (!validVariants.includes(obj.variant)) {
        console.log(`[SceneGraph API] Skipping invalid variant: ${obj.id}.${obj.variant}, valid: ${validVariants.join(", ")}`);
        return false;
      }
      return true;
    });

    console.log("[SceneGraph API] Validated", validObjects.length, "furniture items from", parsed.objects.length, "detected");

    const roomDimensions = calculateRoomDimensions(measurements);
    const constraints = getConstraintsFromLayout(measurements.layoutType);

    const sceneGraph: SceneGraph = {
      room: roomDimensions,
      style: parsed.style_detected || style,
      layout: parsed.layout || "layout_a",
      constraints,
      objects: validObjects,
      budget: 5000,
    };

    console.log("[SceneGraph API] Generated scene graph with", sceneGraph.objects.length, "objects");

    return NextResponse.json({ sceneGraph });
  } catch (error) {
    console.error("[SceneGraph API] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to generate scene graph: ${errorMessage}` },
      { status: 500 }
    );
  }
}
