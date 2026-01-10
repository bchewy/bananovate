import { ConvexHttpClient } from "convex/browser";
import { NextResponse } from "next/server";
import { api } from "../../../../convex/_generated/api";

interface UploadRequest {
  imageBase64: string;
}

export async function POST(req: Request): Promise<NextResponse> {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

  if (!convexUrl) {
    console.error("[Upload API] NEXT_PUBLIC_CONVEX_URL not set");
    return NextResponse.json({ error: "Convex not configured" }, { status: 500 });
  }

  const convex = new ConvexHttpClient(convexUrl);

  try {
    const { imageBase64 }: UploadRequest = await req.json();

    if (!imageBase64) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

    console.log("[Upload API] Getting upload URL from Convex...");
    const uploadUrl = await convex.mutation(api.storage.generateUploadUrl);
    console.log("[Upload API] Got upload URL:", uploadUrl?.slice(0, 50) + "...");

    const imageBuffer = Buffer.from(imageBase64, "base64");
    console.log("[Upload API] Image size:", Math.round(imageBuffer.length / 1024), "KB");

    console.log("[Upload API] Uploading to Convex storage...");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          "Content-Type": "image/jpeg",
        },
        body: new Uint8Array(imageBuffer),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!uploadResponse.ok) {
        const error = await uploadResponse.text();
        console.error("[Upload API] Upload failed:", uploadResponse.status, error);
        return NextResponse.json(
          { error: `Upload failed: ${uploadResponse.status}` },
          { status: 500 }
        );
      }

      const result = await uploadResponse.json();
      console.log("[Upload API] Upload successful, storageId:", result.storageId);

      return NextResponse.json({ storageId: result.storageId });
    } catch (fetchError) {
      clearTimeout(timeoutId);
      throw fetchError;
    }
  } catch (error) {
    console.error("[Upload API] Error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to upload: ${message}` },
      { status: 500 }
    );
  }
}
