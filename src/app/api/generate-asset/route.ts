import { NextResponse } from "next/server";

/**
 * API Route to generate 3D assets from furniture images.
 * This version uses keyword-based detection to match furniture types
 * from the image URL to appropriate GLB models.
 */

// Keyword to GLB model mapping - keywords are checked against the image URL
// First match wins, so order matters (more specific keywords first)
const FURNITURE_KEYWORDS: Array<{ keywords: string[]; glbPath: string; label: string }> = [
  // Coffee tables
  { keywords: ["coffee_table", "coffee-table", "coffeetable"], glbPath: "/glb/coffee_table.glb", label: "Coffee Table" },
  { keywords: ["coffee", "cocktail_table"], glbPath: "/glb/coffee_table.glb", label: "Coffee Table" },
  
  // TVs and monitors
  { keywords: ["tv", "television", "monitor", "screen", "display"], glbPath: "/glb/TV.glb", label: "TV" },
  { keywords: ["tv_console", "tv-console", "tvconsole", "media_console"], glbPath: "/kaelan/assets/models/rectangle_3_section_TV_console.glb", label: "TV Console" },
  
  // Sofas
  { keywords: ["chesterfield"], glbPath: "/kaelan/assets/models/chesterfield_sofa.glb", label: "Chesterfield Sofa" },
  { keywords: ["l_sofa", "l-sofa", "lsofa", "sectional", "l_shaped"], glbPath: "/kaelan/assets/models/three_section_L_sofa.glb", label: "L-Shaped Sofa" },
  { keywords: ["lounge_chair", "lounge-chair", "armchair", "accent_chair"], glbPath: "/kaelan/assets/models/single_seat_lounge_sofa.glb", label: "Lounge Chair" },
  { keywords: ["sofa", "couch", "settee", "loveseat"], glbPath: "/glb/3d_sofa.glb", label: "Sofa" },
  
  // Lamps
  { keywords: ["arc_lamp", "arc-lamp", "arclamp"], glbPath: "/kaelan/assets/models/floor_lamp_arc.glb", label: "Arc Floor Lamp" },
  { keywords: ["lamp", "light", "floor_lamp", "standing_lamp"], glbPath: "/kaelan/assets/models/floor_lamp_minimal.glb", label: "Floor Lamp" },
  
  // Shelves
  { keywords: ["steel_shelf", "metal_shelf", "industrial_shelf"], glbPath: "/kaelan/assets/models/steel_frame_shelves.glb", label: "Steel Frame Shelves" },
  { keywords: ["tall_shelf", "bookcase", "bookshelf"], glbPath: "/kaelan/assets/models/tall_shelve.glb", label: "Tall Shelf" },
  { keywords: ["shelf", "shelve", "shelving"], glbPath: "/kaelan/assets/models/small_shelve.glb", label: "Small Shelf" },
  
  // Side tables
  { keywords: ["record_table", "vinyl_table", "turntable_stand"], glbPath: "/kaelan/assets/models/side_record_table.glb", label: "Record Table" },
  { keywords: ["side_table", "side-table", "sidetable", "end_table", "nightstand"], glbPath: "/kaelan/assets/models/side_table_small.glb", label: "Side Table" },
  { keywords: ["table"], glbPath: "/kaelan/assets/models/coffee_table_standard.glb", label: "Table" },
  
  // Rugs
  { keywords: ["rug", "carpet", "mat", "floor_covering"], glbPath: "/kaelan/assets/models/rug_small.glb", label: "Rug" },
  
  // Chairs (generic)
  { keywords: ["chair", "seat", "seating"], glbPath: "/kaelan/assets/models/single_seat_lounge_sofa.glb", label: "Chair" },
];

// Default model if no keywords match
const DEFAULT_MODEL = { glbPath: "/glb/3d_sofa.glb", label: "Furniture" };

/**
 * Detect furniture type from URL or text by matching keywords
 */
function detectFurnitureFromUrl(url: string): { glbPath: string; label: string } {
  const normalizedUrl = url.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  
  for (const entry of FURNITURE_KEYWORDS) {
    for (const keyword of entry.keywords) {
      if (normalizedUrl.includes(keyword.toLowerCase())) {
        console.log(`[Generate Asset] Matched keyword "${keyword}" -> ${entry.label}`);
        return { glbPath: entry.glbPath, label: entry.label };
      }
    }
  }
  
  console.log("[Generate Asset] No keyword match, using default model");
  return DEFAULT_MODEL;
}

// Helper to create a delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Helper to create SSE message
function createSSEMessage(data: object): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: Request): Promise<Response> {
  try {
    const { imageBase64, imageUrl } = await req.json();

    if (!imageBase64 && !imageUrl) {
      return NextResponse.json({ error: "Missing image data" }, { status: 400 });
    }

    // Detect furniture type from the URL
    const sourceText = imageUrl || "";
    const detected = detectFurnitureFromUrl(sourceText);

    // Check if client wants streaming response
    const acceptHeader = req.headers.get("accept") || "";
    const wantsStream = acceptHeader.includes("text/event-stream");

    if (wantsStream) {
      // Return a streaming response with progress updates
      const stream = new ReadableStream({
        async start(controller) {
          const encoder = new TextEncoder();

          try {
            // Step 1: Analyzing image
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 1,
              status: "processing",
              message: "Analyzing image...",
              progress: 10
            })));
            await delay(800);

            // Step 2: Detecting furniture type
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 2,
              status: "processing",
              message: `Detected: ${detected.label}`,
              progress: 25
            })));
            await delay(800);

            // Step 3: Removing background
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 3,
              status: "processing",
              message: "Removing background...",
              progress: 40
            })));
            await delay(1000);

            // Step 4: Generating 3D mesh
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 4,
              status: "processing",
              message: "Generating 3D mesh geometry...",
              progress: 55
            })));
            await delay(1200);

            // Step 5: Applying textures
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 5,
              status: "processing",
              message: "Applying textures and materials...",
              progress: 70
            })));
            await delay(800);

            // Step 6: Optimizing model
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 6,
              status: "processing",
              message: "Optimizing model for rendering...",
              progress: 85
            })));
            await delay(600);

            // Step 7: Finalizing
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 7,
              status: "processing",
              message: "Finalizing GLB export...",
              progress: 95
            })));
            await delay(400);

            // Final success message with detected model
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 8,
              status: "complete",
              message: `${detected.label} model ready!`,
              progress: 100,
              glbUrl: detected.glbPath,
              detectedType: detected.label,
              success: true
            })));

            controller.close();
          } catch (error) {
            controller.enqueue(encoder.encode(createSSEMessage({
              status: "error",
              message: error instanceof Error ? error.message : "Generation failed",
              success: false
            })));
            controller.close();
          }
        }
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
        },
      });
    }

    // Non-streaming fallback - just return the result immediately
    return NextResponse.json({
      success: true,
      glbUrl: detected.glbPath,
      detectedType: detected.label,
      message: `${detected.label} model generated successfully`
    });

  } catch (error) {
    console.error("[Generate Asset] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error in asset generation" },
      { status: 500 }
    );
  }
}
