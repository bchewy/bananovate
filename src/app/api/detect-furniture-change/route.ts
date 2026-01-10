import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import type { RoomConcept, FurnitureCategory } from "@/lib/types";

interface DetectChangeRequest {
  beforeImageBase64: string;
  afterImageBase64: string;
  roomConcept: RoomConcept;
  editPrompt: string;
}

interface FurnitureChange {
  action: "removed" | "replaced" | "modified" | "none";
  furnitureId?: FurnitureCategory;
  description: string;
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
    const {
      beforeImageBase64,
      afterImageBase64,
      roomConcept,
      editPrompt,
    }: DetectChangeRequest = await req.json();

    console.log("[DetectChange API] Analyzing edit:", editPrompt);

    const ai = new GoogleGenAI({ apiKey });

    const furnitureList = roomConcept.furniture
      .map((f) => `- ${f.id} (${f.variant})`)
      .join("\n");

    const prompt = `Compare these two room images and identify what furniture changed.

EDIT INSTRUCTION GIVEN: "${editPrompt}"

FURNITURE THAT WAS IN THE ROOM:
${furnitureList}

Analyze the difference between the before and after images. Determine:
1. Was any furniture REMOVED entirely?
2. Was any furniture REPLACED with something else?
3. Was any furniture just MODIFIED (color change, etc)?

Return ONLY valid JSON (no markdown) in this format:
{
  "action": "removed" | "replaced" | "modified" | "none",
  "furnitureId": "sofa" | "tv_console" | "coffee_table" | "floor_lamp" | "shelving" | "side_table" | "rug" | null,
  "description": "Brief description of what changed"
}

If the edit prompt mentions removing or deleting specific furniture, identify which one.
If furniture was replaced (e.g., "replace sofa with chairs"), identify the original furniture that was removed.`;

    const beforePart = {
      inlineData: { mimeType: "image/jpeg", data: beforeImageBase64 },
    };
    const afterPart = {
      inlineData: { mimeType: "image/jpeg", data: afterImageBase64 },
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: ["BEFORE IMAGE:", beforePart, "AFTER IMAGE:", afterPart, prompt],
    });

    const text = response.candidates?.[0]?.content?.parts?.[0];
    if (!text || !("text" in text) || !text.text) {
      return NextResponse.json({ change: { action: "none", description: "Could not analyze" } });
    }

    let changeData: FurnitureChange;
    try {
      let jsonStr = text.text.trim();
      if (jsonStr.startsWith("```json")) jsonStr = jsonStr.slice(7);
      if (jsonStr.startsWith("```")) jsonStr = jsonStr.slice(3);
      if (jsonStr.endsWith("```")) jsonStr = jsonStr.slice(0, -3);
      changeData = JSON.parse(jsonStr.trim());
    } catch {
      // If parsing fails, try to infer from edit prompt
      const promptLower = editPrompt.toLowerCase();
      if (promptLower.includes("remove") || promptLower.includes("delete") || promptLower.includes("empty")) {
        // Try to detect which furniture was mentioned
        const furnitureTypes: FurnitureCategory[] = ["sofa", "tv_console", "coffee_table", "floor_lamp", "shelving", "side_table", "rug"];
        const mentioned = furnitureTypes.find((f) => promptLower.includes(f.replace("_", " ")) || promptLower.includes(f));
        changeData = {
          action: "removed",
          furnitureId: mentioned,
          description: `Detected removal based on prompt: ${editPrompt}`,
        };
      } else {
        changeData = { action: "none", description: "Could not parse response" };
      }
    }

    console.log("[DetectChange API] Detected:", changeData);

    return NextResponse.json({ change: changeData });
  } catch (error) {
    console.error("[DetectChange API] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to detect changes" },
      { status: 500 }
    );
  }
}
