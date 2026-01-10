import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import sharp from "sharp";

interface FurnitureImageRequest {
  displayName: string;
  material: string;
  searchKeywords: string;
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
    const { displayName, material, searchKeywords }: FurnitureImageRequest =
      await req.json();

    console.log("[Furniture Image API] Generating image for:", displayName);

    const ai = new GoogleGenAI({ apiKey });

    const materialDescription = material
      .replace(/_/g, " ")
      .replace(/neutral/i, "natural");

    const prompt = `Professional product photo of a ${displayName} with ${materialDescription} finish.

Style requirements:
- Clean white or light grey background
- Professional studio lighting with soft shadows
- E-commerce product photography style
- High quality, photorealistic
- Single piece of furniture, centered
- 3/4 angle view showing depth and details

Keywords for reference: ${searchKeywords}`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [prompt],
    });

    console.log("[Furniture Image API] Got response from Gemini");

    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) {
      console.error(
        "[Furniture Image API] No candidates in response:",
        JSON.stringify(response).slice(0, 500)
      );
      return NextResponse.json(
        { error: "No response from model" },
        { status: 500 }
      );
    }

    let imageData: string | null = null;
    let textResponse: string | null = null;

    for (const part of candidate.content.parts) {
      if ("inlineData" in part && part.inlineData?.data) {
        console.log(
          "[Furniture Image API] Found image data, size:",
          Math.round(part.inlineData.data.length / 1024),
          "KB"
        );
        imageData = part.inlineData.data;
        break;
      }
      if ("text" in part && part.text) {
        textResponse = part.text;
      }
    }

    if (!imageData) {
      console.error(
        "[Furniture Image API] No image in response, text was:",
        textResponse
      );
      return NextResponse.json(
        { error: textResponse || "Image generation not available" },
        { status: 500 }
      );
    }

    // Compress and resize to thumbnail size
    console.log("[Furniture Image API] Compressing image...");
    const imageBuffer = Buffer.from(imageData, "base64");
    const compressedBuffer = await sharp(imageBuffer)
      .resize(256, 256, { fit: "cover" })
      .jpeg({ quality: 85 })
      .toBuffer();
    const compressedBase64 = compressedBuffer.toString("base64");
    console.log(
      "[Furniture Image API] Compressed from",
      Math.round(imageData.length / 1024),
      "KB to",
      Math.round(compressedBase64.length / 1024),
      "KB"
    );

    return NextResponse.json({ imageBase64: compressedBase64 });
  } catch (error) {
    console.error("[Furniture Image API] Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to generate furniture image: ${errorMessage}` },
      { status: 500 }
    );
  }
}
