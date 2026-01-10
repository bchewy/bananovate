import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import sharp from "sharp";
import type { RoomConcept } from "@/lib/types";

interface VisibleWallFeature {
  id: string;
  description: string;
  position: "left" | "center" | "right" | "far";
  hasWindows: boolean;
  hasDoors: boolean;
  hasProjector: boolean;
  hasPanel: boolean;
  panelDescription?: string;
}

interface RoomFeatureAnalysis {
  visibleWalls: VisibleWallFeature[];
  cameraDirection: string;
  distinctiveFeatures: string[];
}

interface MakeoverV2Request {
  imageBase64: string;
  roomConcept: RoomConcept;
  style: string;
  roomFeatures?: RoomFeatureAnalysis; // Pre-analyzed room features for this specific image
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
      imageBase64,
      roomConcept,
      style,
      roomFeatures,
    }: MakeoverV2Request = await req.json();

    console.log(`[MakeoverV2 API] Generating ${style} style makeover`);

    const ai = new GoogleGenAI({ apiKey });

    // If no room features provided, analyze the image first
    let features: RoomFeatureAnalysis;
    if (roomFeatures) {
      features = roomFeatures;
    } else {
      console.log("[MakeoverV2 API] Analyzing room features...");
      const analysisResponse = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: [
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: imageBase64,
            },
          },
          `Analyze this room photo and identify the distinctive wall features visible.

For each wall visible in the image, identify:
1. What makes it distinctive (wood panels, windows, doors, projector screen, plain wall, etc.)
2. Its position in the camera view (left side, center/straight ahead, right side, far/background)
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
    }
  ],
  "cameraDirection": "Standing near the door, looking toward the windows",
  "distinctiveFeatures": ["striped wood panel wall", "large windows with natural light"]
}`,
        ],
      });

      const analysisText = analysisResponse.candidates?.[0]?.content?.parts?.[0];
      if (analysisText && "text" in analysisText && analysisText.text) {
        let jsonStr = analysisText.text.trim();
        if (jsonStr.startsWith("```json")) jsonStr = jsonStr.slice(7);
        if (jsonStr.startsWith("```")) jsonStr = jsonStr.slice(3);
        if (jsonStr.endsWith("```")) jsonStr = jsonStr.slice(0, -3);
        try {
          features = JSON.parse(jsonStr.trim());
          console.log("[MakeoverV2 API] Found walls:", features.visibleWalls.map(w => w.id).join(", "));
        } catch {
          features = { visibleWalls: [], cameraDirection: "", distinctiveFeatures: [] };
        }
      } else {
        features = { visibleWalls: [], cameraDirection: "", distinctiveFeatures: [] };
      }
    }

    // Build feature-based furniture placement descriptions
    // The key insight: describe furniture relative to VISIBLE FEATURES, not abstract directions
    const buildFeatureBasedPlacements = (): string => {
      const lines: string[] = [];

      // Find the main feature walls
      const panelWall = features.visibleWalls.find(w => w.hasPanel);
      const windowWall = features.visibleWalls.find(w => w.hasWindows);
      const projectorWall = features.visibleWalls.find(w => w.hasProjector);

      for (const f of roomConcept.furniture) {
        const id = f.id.replace("_", " ").toUpperCase();
        const material = f.material.replace(/_/g, " ");

        let placement = "";
        let facing = "";

        if (f.id === "sofa") {
          // Sofa placement relative to visible features
          if (panelWall) {
            placement = `against the ${panelWall.description} (${panelWall.position} side of view)`;
            facing = windowWall
              ? `facing toward the ${windowWall.description}`
              : "facing into the room center";
          } else if (windowWall && windowWall.position !== "center") {
            placement = `against the wall opposite the ${windowWall.description}`;
            facing = `facing the ${windowWall.description}`;
          } else {
            placement = "against a side wall, NOT in the middle of the room";
            facing = "facing toward the room center";
          }
          lines.push(`- ${id}: ${f.variant} style, ${material}, placed ${placement}, ${facing}`);
        } else if (f.id === "tv_console") {
          if (projectorWall) {
            placement = `under or near the ${projectorWall.description}`;
          } else if (windowWall && windowWall.position === "center") {
            placement = "against the wall opposite the windows";
          } else if (panelWall) {
            placement = `against the wall opposite the ${panelWall.description}`;
          } else {
            placement = "against the main focal wall";
          }
          lines.push(`- ${id}: ${f.variant} style, ${material}, placed ${placement}, screen facing the seating area`);
        } else if (f.id === "coffee_table") {
          lines.push(`- ${id}: ${f.variant} style, ${material}, in the center of the seating area (between sofa and TV)`);
        } else if (f.id === "floor_lamp") {
          lines.push(`- ${id}: ${f.variant} style, ${material}, in a corner or beside the sofa`);
        } else if (f.id === "side_table") {
          lines.push(`- ${id}: ${f.variant} style, ${material}, at the end of the sofa`);
        } else if (f.id === "rug") {
          lines.push(`- ${id}: ${f.variant} style, ${material}, under the seating area`);
        } else if (f.id === "shelving") {
          lines.push(`- ${id}: ${f.variant} style, ${material}, against a wall near the seating area`);
        }
      }

      return lines.join("\n");
    };

    const furnitureDescriptions = buildFeatureBasedPlacements();

    // Build description of visible walls to preserve
    const wallPreservation = features.visibleWalls.map(w => {
      let desc = `- ${w.position.toUpperCase()} SIDE: ${w.description}`;
      if (w.hasWindows) desc += " (PRESERVE windows exactly)";
      if (w.hasDoors) desc += " (PRESERVE doors exactly)";
      if (w.hasPanel) desc += " (PRESERVE panels exactly)";
      if (w.hasProjector) desc += " (PRESERVE projector/screen exactly)";
      return desc;
    }).join("\n");

    // Build the prompt using room features
    const prompt = `Transform this room photo into a ${style} interior design.

=== CAMERA POSITION (DO NOT CHANGE) ===
${features.cameraDirection || "Keep the exact same camera angle and perspective"}

=== WALLS VISIBLE IN THIS VIEW (PRESERVE EXACTLY) ===
${wallPreservation || "Preserve all visible wall features, doors, and windows"}

=== FURNITURE TO ADD ===
${furnitureDescriptions}

=== CONSISTENT LAYOUT RULES ===
This is part of a multi-view photoshoot of ONE room. Every view must show:
1. The SAME sofa - always against the same wall feature (e.g., the wood panel wall), facing the same direction
2. The SAME TV console - always against the opposite wall
3. The SAME coffee table - always between sofa and TV
4. Furniture positions should be CONSISTENT - if the sofa is against the panel wall in one view, it's against the panel wall in ALL views

=== STYLE REQUIREMENTS ===
- Style: ${style}
- Wall color: ${roomConcept.colors.wallPrimary}
- Floor: ${roomConcept.colors.floor}
- Main fabric color: ${roomConcept.colors.fabricPrimary}
- Wood tone: ${roomConcept.colors.woodTone}

=== CRITICAL PRESERVATION ===
1. **KEEP** exact camera angle - don't rotate or shift the view
2. **KEEP** all ${features.distinctiveFeatures?.join(", ") || "windows, doors, openings"} in their EXACT positions
3. **KEEP** the room shape, ceiling, and architectural features

Generate a photorealistic interior design image, NOT a 3D render.`;

    console.log("[MakeoverV2 API] Prompt length:", prompt.length);

    // Build content array - just the source image and prompt
    const contents: (string | { inlineData: { mimeType: string; data: string } })[] = [
      {
        inlineData: {
          mimeType: "image/jpeg",
          data: imageBase64,
        },
      },
      prompt,
    ];

    // Retry logic for transient failures (503, 429, etc.)
    let response;
    let lastError: Error | null = null;
    const maxRetries = 3;
    const timeoutMs = 90000; // 90 second timeout per attempt (image gen is slow)
    
    // Helper to add timeout to a promise
    const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> => {
      return Promise.race([
        promise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Request timed out")), ms)
        ),
      ]);
    };
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[MakeoverV2 API] Attempt ${attempt}/${maxRetries}...`);
        
        response = await withTimeout(
          ai.models.generateContent({
            model: "gemini-2.5-flash-image",
            contents,
          }),
          timeoutMs
        );
        
        console.log("[MakeoverV2 API] Got response from Gemini");
        break; // Success, exit retry loop
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        const isRetryable = lastError.message.includes("503") || 
                           lastError.message.includes("429") ||
                           lastError.message.includes("UNAVAILABLE") ||
                           lastError.message.includes("Deadline expired") ||
                           lastError.message.includes("timed out");
        
        if (isRetryable && attempt < maxRetries) {
          const delay = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
          console.log(`[MakeoverV2 API] Retryable error (${lastError.message.slice(0, 50)}), waiting ${delay/1000}s before retry...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          throw lastError;
        }
      }
    }
    
    if (!response) {
      throw lastError || new Error("Failed to get response after retries");
    }

    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) {
      console.error(
        "[MakeoverV2 API] No candidates in response:",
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
          "[MakeoverV2 API] Found image data, size:",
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
        "[MakeoverV2 API] No image in response, text was:",
        textResponse
      );
      return NextResponse.json({
        imageBase64: null,
        textResponse: textResponse || "Image generation not available",
      });
    }

    // Compress the image
    console.log("[MakeoverV2 API] Compressing image...");
    const imageBuffer = Buffer.from(imageData, "base64");
    const compressedBuffer = await sharp(imageBuffer)
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    const compressedBase64 = compressedBuffer.toString("base64");

    console.log(
      "[MakeoverV2 API] Compressed from",
      Math.round(imageData.length / 1024),
      "KB to",
      Math.round(compressedBase64.length / 1024),
      "KB"
    );

    return NextResponse.json({
      imageBase64: compressedBase64,
    });
  } catch (error) {
    console.error("[MakeoverV2 API] Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to generate makeover: ${errorMessage}` },
      { status: 500 }
    );
  }
}
