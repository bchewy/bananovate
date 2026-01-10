import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import type { ScaledMeasurements } from "@/lib/types";

interface AnalyzePanoramaRequest {
  panoramaBase64: string;
  photos?: string[];
}

const ANALYSIS_PROMPT = `You are analyzing a panoramic image of a room taken from the center.

Analyze this panorama and determine:
1. Room shape (rectangular, l-shaped, or irregular)
2. Approximate room dimensions based on typical furniture/door sizes
3. Number of distinct walls visible
4. Ceiling height estimate (low <2.4m, standard 2.4-2.7m, high >2.7m)
5. Notable features (doors, windows, etc.)

Use these reference sizes for estimation:
- Standard door: 0.9m wide, 2.1m tall
- Standard window: 1.2m wide
- Typical couch: 2.0m wide
- Dining chair: 0.45m wide
- Person height reference if visible: ~1.7m

Return ONLY valid JSON in this exact format:
{
  "layoutType": "rectangular" | "l-shaped" | "irregular",
  "dimensions": {
    "widthMin": <number in mm>,
    "widthMax": <number in mm>,
    "depthMin": <number in mm>,
    "depthMax": <number in mm>
  },
  "ceilingHeight": "low" | "standard" | "high",
  "wallCount": <number>,
  "confidence": "low" | "medium" | "high",
  "features": ["window_north", "door_south", etc],
  "notes": "<brief description of room>"
}`;

export async function POST(req: Request): Promise<NextResponse> {
  const apiKey = process.env.GOOGLE_AI_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "GOOGLE_AI_API_KEY not configured" },
      { status: 500 }
    );
  }

  try {
    const { panoramaBase64, photos }: AnalyzePanoramaRequest = await req.json();

    console.log("[Panorama API] Analyzing panorama...");
    console.log("[Panorama API] Panorama size:", Math.round(panoramaBase64.length / 1024), "KB");

    const ai = new GoogleGenAI({ apiKey });

    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: panoramaBase64,
      },
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [imagePart, ANALYSIS_PROMPT],
    });

    console.log("[Panorama API] Got response from Gemini");

    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) {
      console.error("[Panorama API] No candidates in response");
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
      return NextResponse.json(
        { error: "No text response from model" },
        { status: 500 }
      );
    }

    console.log("[Panorama API] Raw response:", jsonText.slice(0, 500));

    interface AnalysisResult {
      layoutType: string;
      dimensions: {
        widthMin: number;
        widthMax: number;
        depthMin: number;
        depthMax: number;
      };
      ceilingHeight: string;
      wallCount: number;
      confidence: string;
      features: string[];
      notes: string;
    }

    let parsed: AnalysisResult;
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
      console.error("[Panorama API] JSON parse error:", parseError);
      parsed = {
        layoutType: "rectangular",
        dimensions: {
          widthMin: 3500,
          widthMax: 4500,
          depthMin: 3500,
          depthMax: 4500,
        },
        ceilingHeight: "standard",
        wallCount: 4,
        confidence: "low",
        features: [],
        notes: "Could not analyze room - using defaults",
      };
    }

    const measurements: ScaledMeasurements = {
      walls: generateWalls(parsed.wallCount, parsed.dimensions),
      floorAreaRangeM2: {
        min: (parsed.dimensions.widthMin * parsed.dimensions.depthMin) / 1000000,
        max: (parsed.dimensions.widthMax * parsed.dimensions.depthMax) / 1000000,
      },
      ceilingHeight: parsed.ceilingHeight as "low" | "standard" | "high",
      layoutType: parsed.layoutType as "rectangular" | "l-shaped" | "irregular",
    };

    console.log("[Panorama API] Generated measurements:", measurements);

    return NextResponse.json({
      measurements,
      analysis: parsed,
    });
  } catch (error) {
    console.error("[Panorama API] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to analyze panorama: ${errorMessage}` },
      { status: 500 }
    );
  }
}

function generateWalls(
  wallCount: number,
  dimensions: { widthMin: number; widthMax: number; depthMin: number; depthMax: number }
): ScaledMeasurements["walls"] {
  const walls: ScaledMeasurements["walls"] = [];

  if (wallCount >= 4) {
    walls.push(
      { id: "north", lengthRangeMm: { min: dimensions.widthMin, max: dimensions.widthMax }, confidence: "medium" },
      { id: "east", lengthRangeMm: { min: dimensions.depthMin, max: dimensions.depthMax }, confidence: "medium" },
      { id: "south", lengthRangeMm: { min: dimensions.widthMin, max: dimensions.widthMax }, confidence: "medium" },
      { id: "west", lengthRangeMm: { min: dimensions.depthMin, max: dimensions.depthMax }, confidence: "medium" }
    );
  } else {
    for (let i = 0; i < wallCount; i++) {
      const isWidth = i % 2 === 0;
      walls.push({
        id: `wall_${i + 1}`,
        lengthRangeMm: {
          min: isWidth ? dimensions.widthMin : dimensions.depthMin,
          max: isWidth ? dimensions.widthMax : dimensions.depthMax,
        },
        confidence: "medium",
      });
    }
  }

  return walls;
}
