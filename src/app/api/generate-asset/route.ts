import { NextResponse } from "next/server";

/**
 * API Route to generate 3D assets from furniture images.
 * This is a hardcoded/simulated version that:
 * 1. Takes an image (URL or Base64)
 * 2. Simulates background removal step
 * 3. Simulates 3D model generation
 * 4. Returns a hardcoded GLB model
 */

// Available hardcoded models to randomly select from
// Primary models from public/glb folder
const PRIMARY_MODELS = [
  "/glb/3d_sofa.glb",
  "/glb/coffee_table.glb",
];

// Fallback models from kaelan assets
const FALLBACK_MODELS = [
  "/kaelan/assets/models/canvas_two_section_sofa.glb",
  "/kaelan/assets/models/chesterfield_sofa.glb",
  "/kaelan/assets/models/coffee_table_glass.glb",
  "/kaelan/assets/models/coffee_table_standard.glb",
  "/kaelan/assets/models/floor_lamp_arc.glb",
  "/kaelan/assets/models/side_table_small.glb",
  "/kaelan/assets/models/single_seat_lounge_sofa.glb",
];

// Combine all available models, prioritizing primary models
const AVAILABLE_MODELS = [...PRIMARY_MODELS, ...FALLBACK_MODELS];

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

            // Step 2: Removing background
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 2,
              status: "processing",
              message: "Removing background...",
              progress: 25
            })));
            await delay(1200);

            // Step 3: Background removed
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 3,
              status: "processing",
              message: "Background removed successfully",
              progress: 40
            })));
            await delay(600);

            // Step 4: Generating 3D mesh
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 4,
              status: "processing",
              message: "Generating 3D mesh geometry...",
              progress: 55
            })));
            await delay(1500);

            // Step 5: Applying textures
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 5,
              status: "processing",
              message: "Applying textures and materials...",
              progress: 70
            })));
            await delay(1000);

            // Step 6: Optimizing model
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 6,
              status: "processing",
              message: "Optimizing model for rendering...",
              progress: 85
            })));
            await delay(800);

            // Step 7: Finalizing
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 7,
              status: "processing",
              message: "Finalizing GLB export...",
              progress: 95
            })));
            await delay(500);

            // Select a random model from available options
            const randomModel = AVAILABLE_MODELS[Math.floor(Math.random() * AVAILABLE_MODELS.length)];

            // Final success message
            controller.enqueue(encoder.encode(createSSEMessage({
              step: 8,
              status: "complete",
              message: "3D model generated successfully!",
              progress: 100,
              glbUrl: randomModel,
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
    const randomModel = AVAILABLE_MODELS[Math.floor(Math.random() * AVAILABLE_MODELS.length)];

    return NextResponse.json({
      success: true,
      glbUrl: randomModel,
      message: "3D model generated successfully (hardcoded demo)"
    });

  } catch (error) {
    console.error("[Generate Asset] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error in asset generation" },
      { status: 500 }
    );
  }
}
