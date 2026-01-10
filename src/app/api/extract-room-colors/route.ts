import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

interface ExtractColorsRequest {
  imageBase64: string;
}

interface RoomColors {
  walls: {
    primary: string; // hex color
    secondary?: string; // hex color for accent walls
  };
  ceiling: string; // hex color
  floor: string; // hex color
  accent?: string; // hex color for decorative elements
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
    const { imageBase64 }: ExtractColorsRequest = await req.json();

    console.log("[Extract Colors API] Analyzing room image for colors");

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Analyze this interior room image and extract the dominant colors for:
1. Walls - the main wall color and any accent wall color if present
2. Ceiling - the ceiling color
3. Floor - the floor color
4. Accent - any prominent accent color used in decor

Return ONLY a valid JSON object in this exact format (no markdown, no explanation):
{
  "walls": {
    "primary": "#hexcolor",
    "secondary": "#hexcolor or null if no accent wall"
  },
  "ceiling": "#hexcolor",
  "floor": "#hexcolor",
  "accent": "#hexcolor or null"
}

Be precise with the hex color values. If the ceiling isn't visible, estimate based on typical interior design for the style shown.`;

    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: imageBase64,
      },
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [imagePart, prompt],
    });

    console.log("[Extract Colors API] Got response from Gemini");

    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) {
      console.error("[Extract Colors API] No candidates in response");
      return NextResponse.json(
        { error: "No response from model" },
        { status: 500 }
      );
    }

    let textResponse: string | null = null;

    for (const part of candidate.content.parts) {
      if ("text" in part && part.text) {
        textResponse = part.text;
        break;
      }
    }

    if (!textResponse) {
      return NextResponse.json(
        { error: "No text response from model" },
        { status: 500 }
      );
    }

    // Parse the JSON response
    // Clean up any markdown formatting that might be present
    let cleanedResponse = textResponse.trim();
    if (cleanedResponse.startsWith("```json")) {
      cleanedResponse = cleanedResponse.slice(7);
    }
    if (cleanedResponse.startsWith("```")) {
      cleanedResponse = cleanedResponse.slice(3);
    }
    if (cleanedResponse.endsWith("```")) {
      cleanedResponse = cleanedResponse.slice(0, -3);
    }
    cleanedResponse = cleanedResponse.trim();

    const colors: RoomColors = JSON.parse(cleanedResponse);

    // Validate hex colors
    const hexRegex = /^#[0-9A-Fa-f]{6}$/;
    if (!hexRegex.test(colors.walls.primary)) {
      throw new Error(`Invalid wall color: ${colors.walls.primary}`);
    }
    if (!hexRegex.test(colors.ceiling)) {
      throw new Error(`Invalid ceiling color: ${colors.ceiling}`);
    }
    if (!hexRegex.test(colors.floor)) {
      throw new Error(`Invalid floor color: ${colors.floor}`);
    }

    console.log("[Extract Colors API] Extracted colors:", colors);

    return NextResponse.json({ colors });
  } catch (error) {
    console.error("[Extract Colors API] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to extract colors: ${errorMessage}` },
      { status: 500 }
    );
  }
}