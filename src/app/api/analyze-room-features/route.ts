import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

export interface VisibleWallFeature {
  id: string; // Unique identifier like "wood_panel_wall", "window_wall", "projector_wall"
  description: string; // Natural language description
  position: "left" | "center" | "right" | "far"; // Position in the camera view
  hasWindows: boolean;
  hasDoors: boolean;
  hasProjector: boolean;
  hasPanel: boolean;
  panelDescription?: string; // e.g., "black and brown striped wood panels"
}

export interface RoomFeatureAnalysis {
  visibleWalls: VisibleWallFeature[];
  cameraDirection: string; // e.g., "facing the window wall from near the wood panel wall"
  distinctiveFeatures: string[]; // List of notable features in the room
}

interface AnalyzeRequest {
  imageBase64: string;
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
    const { imageBase64 }: AnalyzeRequest = await req.json();

    console.log("[AnalyzeRoomFeatures API] Analyzing room features...");

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Analyze this room photo and identify the distinctive wall features visible.

For each wall visible in the image, identify:
1. What makes it distinctive (wood panels, windows, doors, projector screen, plain wall, etc.)
2. Its position in the camera view (left side, center/straight ahead, right side)
3. Any special features (type of panels, number of windows, etc.)

Return ONLY valid JSON (no markdown, no explanation) matching this schema:

{
  "visibleWalls": [
    {
      "id": "wood_panel_wall",
      "description": "Wall with black and brown striped wood panels",
      "position": "left",
      "hasWindows": false,
      "hasDoors": false,
      "hasProjector": false,
      "hasPanel": true,
      "panelDescription": "Vertical black and brown striped wood panels"
    },
    {
      "id": "window_wall",
      "description": "Wall with large windows",
      "position": "center",
      "hasWindows": true,
      "hasDoors": false,
      "hasProjector": false,
      "hasPanel": false
    }
  ],
  "cameraDirection": "Standing near the wood panel wall, looking toward the windows",
  "distinctiveFeatures": ["striped wood panel wall", "large windows with natural light", "projector screen"]
}

Be specific about panel colors, window configurations, and other distinctive elements that could identify each wall uniquely.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: imageBase64,
          },
        },
        prompt,
      ],
    });

    const text = response.candidates?.[0]?.content?.parts?.[0];
    if (!text || !("text" in text) || !text.text) {
      console.error("[AnalyzeRoomFeatures API] No text response");
      return NextResponse.json(
        { error: "No response from model" },
        { status: 500 }
      );
    }

    console.log("[AnalyzeRoomFeatures API] Raw response:", text.text.slice(0, 500));

    // Parse JSON
    let analysis: RoomFeatureAnalysis;
    try {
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
      analysis = JSON.parse(jsonStr.trim());
    } catch (parseError) {
      console.error("[AnalyzeRoomFeatures API] Failed to parse JSON:", parseError);
      return NextResponse.json(
        { error: "Failed to parse analysis JSON" },
        { status: 500 }
      );
    }

    console.log(
      "[AnalyzeRoomFeatures API] Found",
      analysis.visibleWalls.length,
      "visible walls"
    );

    return NextResponse.json({ analysis });
  } catch (error) {
    console.error("[AnalyzeRoomFeatures API] Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to analyze room features: ${errorMessage}` },
      { status: 500 }
    );
  }
}
