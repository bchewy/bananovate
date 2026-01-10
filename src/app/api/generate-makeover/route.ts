import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import sharp from "sharp";

interface MakeoverRequest {
  imageBase64: string;
  style: string;
  roomContext: string;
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
    const { imageBase64, style, roomContext }: MakeoverRequest =
      await req.json();

    console.log("[Makeover API] Starting generation for style:", style);
    console.log("[Makeover API] Image size:", Math.round(imageBase64.length / 1024), "KB");

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Transform this room into a ${style} interior design style.

Room context: ${roomContext}

Requirements:
- Keep the exact room shape, windows, and door positions
- Replace/update furniture and decor to match the style
- Maintain realistic lighting based on window positions
- Professional interior design photography quality`;

    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: imageBase64,
      },
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [imagePart, prompt],
    });

    console.log("[Makeover API] Got response from Gemini");
    console.log("[Makeover API] Response keys:", Object.keys(response));

    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) {
      console.error("[Makeover API] No candidates in response:", JSON.stringify(response).slice(0, 500));
      return NextResponse.json(
        { error: "No response from model" },
        { status: 500 }
      );
    }

    console.log("[Makeover API] Parts count:", candidate.content.parts.length);

    let imageData: string | null = null;
    let textResponse: string | null = null;

    for (const part of candidate.content.parts) {
      console.log("[Makeover API] Part keys:", Object.keys(part));
      if ("inlineData" in part && part.inlineData?.data) {
        console.log("[Makeover API] Found image data, size:", Math.round(part.inlineData.data.length / 1024), "KB");
        imageData = part.inlineData.data;
        break;
      }
      if ("text" in part && part.text) {
        console.log("[Makeover API] Found text:", part.text.slice(0, 200));
        textResponse = part.text;
      }
    }

    if (!imageData) {
      console.error("[Makeover API] No image in response, text was:", textResponse);
      return NextResponse.json({
        imageBase64: null,
        textResponse: textResponse || "Image generation not available",
      });
    }

    console.log("[Makeover API] Compressing image...");
    const imageBuffer = Buffer.from(imageData, "base64");
    const compressedBuffer = await sharp(imageBuffer)
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    const compressedBase64 = compressedBuffer.toString("base64");
    console.log("[Makeover API] Compressed from", Math.round(imageData.length / 1024), "KB to", Math.round(compressedBase64.length / 1024), "KB");

    console.log("[Makeover API] Success! Returning compressed image");
    return NextResponse.json({ imageBase64: compressedBase64 });
  } catch (error) {
    console.error("[Makeover API] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to generate makeover: ${errorMessage}` },
      { status: 500 }
    );
  }
}
