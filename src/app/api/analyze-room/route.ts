import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import type { ScaledMeasurements } from "@/lib/types";

interface AnalyzeRoomRequest {
  images: string[];
}

const ROOM_ANALYSIS_PROMPT = `You are an expert at estimating room dimensions from photos. Analyze the provided room image(s) to estimate the room's size.

KEY TECHNIQUES FOR ESTIMATION:

1. **CORNER ANALYSIS** (Most Important)
   - Look for visible corners where walls meet
   - Corners reveal depth and room proportions
   - Count how many walls are visible from corners
   - Estimate angles to gauge if room is rectangular or L-shaped

2. **DOOR REFERENCE** (Primary Scale)
   - Standard interior door: 800mm wide, 2000mm tall
   - Main entrance door: 900mm wide, 2100mm tall
   - If you see a door, use it as your primary measurement reference
   - Estimate wall length by "how many door widths fit"

3. **WINDOW REFERENCE**
   - Standard HDB window: ~1200mm wide
   - Sliding door: ~1800-2400mm wide
   - Use as secondary reference

4. **COMMON OBJECTS FOR SCALE**
   - Single bed: ~900mm x 1900mm
   - Double bed: ~1400mm x 1900mm
   - Dining chair: ~450mm wide
   - Standard sofa: ~2000mm long
   - TV (55"): ~1200mm wide

5. **CEILING HEIGHT INDICATORS**
   - Count door heights to ceiling
   - Low: < 2.4m (door nearly touches ceiling)
   - Standard: 2.4-2.7m (small gap above door)
   - High: > 2.7m (significant space above door)

6. **PERSPECTIVE ANALYSIS**
   - Converging lines indicate depth
   - More convergence = deeper room
   - Parallel lines = you're facing the wall straight on

SINGAPORE HDB CONTEXT:
- Typical bedroom: 9-15 sqm (3m x 3m to 4m x 3.5m)
- Typical living room: 15-25 sqm (4m x 4m to 5m x 5m)
- Master bedroom: 12-18 sqm
- Study room: 6-9 sqm

Return your analysis as JSON:
{
  "walls": [
    {"id": "wall_1", "lengthRangeMm": {"min": 3000, "max": 3500}, "confidence": "high", "notes": "Has door, estimated from door width"},
    {"id": "wall_2", "lengthRangeMm": {"min": 3500, "max": 4000}, "confidence": "medium", "notes": "Visible corner, estimated from perspective"},
    {"id": "wall_3", "lengthRangeMm": {"min": 3000, "max": 3500}, "confidence": "medium"},
    {"id": "wall_4", "lengthRangeMm": {"min": 3500, "max": 4000}, "confidence": "low", "notes": "Not directly visible"}
  ],
  "floorAreaRangeM2": {"min": 10, "max": 14},
  "ceilingHeight": "standard",
  "layoutType": "rectangular",
  "analysis": "Brief explanation of how you estimated dimensions"
}

IMPORTANT:
- Be conservative with estimates - give reasonable ranges
- "confidence": "high" if wall is clearly visible with reference objects
- "confidence": "medium" if wall is partially visible or estimated from perspective
- "confidence": "low" if wall is not visible and purely estimated
- layoutType: "rectangular", "l-shaped", or "irregular"
- ceilingHeight: "low", "standard", or "high"

Return ONLY valid JSON, no other text.`;

export async function POST(req: Request): Promise<NextResponse> {
  const apiKey = process.env.GOOGLE_AI_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "GOOGLE_AI_API_KEY not configured" },
      { status: 500 }
    );
  }

  try {
    const { images }: AnalyzeRoomRequest = await req.json();

    if (!images || images.length === 0) {
      return NextResponse.json(
        { error: "No images provided" },
        { status: 400 }
      );
    }

    console.log("[AnalyzeRoom] Analyzing", images.length, "images");

    const ai = new GoogleGenAI({ apiKey });

    const imageParts = images.map((imageData) => ({
      inlineData: {
        mimeType: "image/jpeg",
        data: imageData,
      },
    }));

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [...imageParts, ROOM_ANALYSIS_PROMPT],
    });

    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) {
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

    console.log("[AnalyzeRoom] Raw response:", jsonText.slice(0, 500));

    let parsed: {
      walls: ScaledMeasurements["walls"];
      floorAreaRangeM2: ScaledMeasurements["floorAreaRangeM2"];
      ceilingHeight: ScaledMeasurements["ceilingHeight"];
      layoutType: ScaledMeasurements["layoutType"];
      analysis?: string;
    };

    try {
      const cleanJson = jsonText.replace(/```json\n?|\n?```/g, "").trim();
      parsed = JSON.parse(cleanJson);
    } catch {
      console.error("[AnalyzeRoom] JSON parse error");
      return NextResponse.json(
        { error: "Failed to parse room analysis" },
        { status: 500 }
      );
    }

    const measurements: ScaledMeasurements = {
      walls: parsed.walls || [],
      floorAreaRangeM2: parsed.floorAreaRangeM2 || { min: 10, max: 15 },
      ceilingHeight: parsed.ceilingHeight || "standard",
      layoutType: parsed.layoutType || "rectangular",
    };

    console.log("[AnalyzeRoom] Estimated measurements:", JSON.stringify(measurements));
    console.log("[AnalyzeRoom] Analysis:", parsed.analysis);

    return NextResponse.json({
      measurements,
      analysis: parsed.analysis
    });
  } catch (error) {
    console.error("[AnalyzeRoom] Error:", error);
    return NextResponse.json(
      { error: "Failed to analyze room" },
      { status: 500 }
    );
  }
}
