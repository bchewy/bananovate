import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import sharp from "sharp";

interface InpaintRequest {
  imageBase64: string;
  prompt: string;
  style: string;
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
    const { imageBase64, prompt, style }: InpaintRequest = await req.json();

    console.log("[Inpaint API] Starting inpainting with prompt:", prompt);

    // Use the original image directly - don't add red overlay
    const originalBuffer = Buffer.from(imageBase64, "base64");

    // Compress original for API
    const compressedOriginal = await sharp(originalBuffer)
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer();
    const originalBase64Compressed = compressedOriginal.toString("base64");

    const ai = new GoogleGenAI({ apiKey });

    // Send original image with text description of the edit
    const editPrompt = `Edit this interior room image.

Style: ${style}

Edit request: ${prompt}

Important requirements:
- Make the requested change to the room
- Keep the overall room layout and perspective exactly the same
- Maintain the same lighting, colors, and atmosphere
- The edit should blend naturally with the rest of the room
- Output a complete room image with the edit applied
- Professional interior design photography quality
- Do NOT add any red tint or color overlay to the image`;

    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: originalBase64Compressed,
      },
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash-exp",
      contents: [editPrompt, imagePart],
      config: {
        responseModalities: ["image", "text"],
      },
    });

    console.log("[Inpaint API] Got response from Gemini");

    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) {
      console.error("[Inpaint API] No candidates in response");
      return NextResponse.json(
        { error: "No response from model" },
        { status: 500 }
      );
    }

    let resultImageData: string | null = null;
    let textResponse: string | null = null;

    for (const part of candidate.content.parts) {
      if ("inlineData" in part && part.inlineData?.data) {
        resultImageData = part.inlineData.data;
        break;
      }
      if ("text" in part && part.text) {
        textResponse = part.text;
      }
    }

    if (!resultImageData) {
      console.error("[Inpaint API] No image in response, text was:", textResponse);
      return NextResponse.json({
        imageBase64: null,
        textResponse: textResponse || "Image generation not available",
      });
    }

    // Compress the result
    const imageBuffer = Buffer.from(resultImageData, "base64");
    const compressedBuffer = await sharp(imageBuffer)
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
    const compressedBase64 = compressedBuffer.toString("base64");

    console.log("[Inpaint API] Success! Image edited");

    return NextResponse.json({
      imageBase64: compressedBase64,
    });
  } catch (error) {
    console.error("[Inpaint API] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to inpaint image: ${errorMessage}` },
      { status: 500 }
    );
  }
}