import { NextResponse } from "next/server";
import sharp from "sharp";

interface SegmentRequest {
  imageBase64: string;
  points?: Array<{ x: number; y: number; label: 0 | 1 }>; // label: 1 = foreground, 0 = background
  box?: { x1: number; y1: number; x2: number; y2: number }; // Bounding box coordinates
  className?: string; // Optional class name for Roboflow workflow
}

interface SegmentResponse {
  masks: string[]; // base64 encoded mask images
  scores: number[];
}

export async function POST(req: Request): Promise<NextResponse> {
  const roboflowApiKey = process.env.ROBOFLOW_API_KEY || "b6X36VzdOauRjgnIJiAq";

  try {
    const { imageBase64, points, box, className = "object" }: SegmentRequest = await req.json();

    console.log("[SAM API] Starting segmentation with", points?.length || 0, "points", box ? "and box" : "");

    // Get image dimensions
    const imageBuffer = Buffer.from(imageBase64, "base64");
    const metadata = await sharp(imageBuffer).metadata();
    const width = metadata.width || 1024;
    const height = metadata.height || 1024;

    // Call Roboflow Workflow API
    const workflowUrl = "https://serverless.roboflow.com/infer/workflows/kaelan-fws6v/sam-3-launch-use-segment-anything-3-sam-3-with-roboflow";

    // If we have a bounding box, create a mask directly from it (simpler approach)
    if (box) {
      console.log("[SAM API] Creating mask from bounding box:", box);
      const boxMask = await createMaskFromBox(box, width, height);
      return NextResponse.json({
        masks: [boxMask],
        scores: [1.0],
      });
    }

    // Get foreground points for the prompt
    const foregroundPoints = (points || []).filter((p) => p.label === 1);

    // Format parameters for Roboflow SAM workflow
    // The workflow requires className parameter - use furniture-related terms for room detection
    const classNameToUse = className === "object" ? "furniture" : className;

    const promptData: Record<string, unknown> = {
      // Primary parameter name expected by the workflow
      className: classNameToUse,
    };

    // If we have click points, add them as point prompts
    if (foregroundPoints.length > 0) {
      const coords = foregroundPoints.map(p => [p.x, p.y]);
      const labels = foregroundPoints.map(() => 1);
      promptData.point_coords = coords;
      promptData.point_labels = labels;
    }

    // Roboflow Workflows API uses "inputs" for serverless endpoint
    // Try passing className both in inputs and parameters to ensure it's received
    const requestBody = {
      api_key: roboflowApiKey,
      inputs: {
        image: {
          type: "base64",
          value: imageBase64,
        },
        // Some workflows expect parameters as inputs
        className: classNameToUse,
      },
      parameters: promptData,
    };

    console.log("[SAM API] className:", classNameToUse);
    console.log("[SAM API] Request parameters:", JSON.stringify(promptData));
    console.log("[SAM API] Full request structure (truncated image):", JSON.stringify({
      api_key: "[hidden]",
      inputs: { image: "[truncated]", className: classNameToUse },
      parameters: promptData,
    }));

    const response = await fetch(workflowUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[SAM API] Roboflow error:", response.status, errorText);

      // Try alternate API format
      console.log("[SAM API] Trying alternate Roboflow API format...");

      const altResponse = await fetch(
        `https://detect.roboflow.com/infer/workflows/kaelan-fws6v/sam-3-launch-use-segment-anything-3-sam-3-with-roboflow?api_key=${roboflowApiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            inputs: {
              image: {
                type: "base64",
                value: imageBase64,
              },
              className: classNameToUse,
            },
            parameters: promptData,
          }),
        }
      );

      if (!altResponse.ok) {
        const altErrorText = await altResponse.text();
        console.error("[SAM API] Alternate Roboflow error:", altResponse.status, altErrorText);

        // Try third format - with className in inputs only (no parameters object)
        console.log("[SAM API] Trying request with className in inputs only...");
        const minimalResponse = await fetch(workflowUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            api_key: roboflowApiKey,
            inputs: {
              image: {
                type: "base64",
                value: imageBase64,
              },
              className: classNameToUse,
            },
          }),
        });

        if (!minimalResponse.ok) {
          const minimalErrorText = await minimalResponse.text();
          console.error("[SAM API] Minimal request error:", minimalResponse.status, minimalErrorText);

          return NextResponse.json(
            { error: `Roboflow API error: ${response.status} - ${errorText}` },
            { status: 500 }
          );
        }

        const minimalResult = await minimalResponse.json();
        console.log("[SAM API] Request with className in inputs succeeded!");
        return processRoboflowResult(minimalResult, width, height, foregroundPoints);
      }

      const altResult = await altResponse.json();
      return processRoboflowResult(altResult, width, height, foregroundPoints);
    }

    const result = await response.json();
    console.log("[SAM API] Roboflow response:", JSON.stringify(result).slice(0, 500));

    return processRoboflowResult(result, width, height, foregroundPoints);
  } catch (error) {
    console.error("[SAM API] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to segment image: ${errorMessage}` },
      { status: 500 }
    );
  }
}

async function processRoboflowResult(
  result: Record<string, unknown>,
  width: number,
  height: number,
  foregroundPoints: Array<{ x: number; y: number }>
): Promise<NextResponse> {
  const masks: string[] = [];
  const scores: number[] = [];

  console.log("[SAM API] ========== PROCESSING RESULT ==========");
  console.log("[SAM API] Result keys:", Object.keys(result));
  console.log("[SAM API] Full result (first 2000 chars):", JSON.stringify(result).slice(0, 2000));

  // Log specific fields that might contain masks
  if (result.outputs) console.log("[SAM API] result.outputs type:", typeof result.outputs, Array.isArray(result.outputs) ? `(array of ${(result.outputs as unknown[]).length})` : "");
  if (result.output) console.log("[SAM API] result.output type:", typeof result.output);
  if (result.predictions) console.log("[SAM API] result.predictions type:", typeof result.predictions, Array.isArray(result.predictions) ? `(array of ${(result.predictions as unknown[]).length})` : "");
  if (result.mask) console.log("[SAM API] result.mask type:", typeof result.mask);
  if (result.masks) console.log("[SAM API] result.masks type:", typeof result.masks);

  // Roboflow workflows can return results in different formats
  // Check for outputs array (workflow format)
  const outputs = (result.outputs || result.output || result) as Record<string, unknown>[];

  console.log("[SAM API] outputs is array:", Array.isArray(outputs));
  if (Array.isArray(outputs)) {
    console.log("[SAM API] Processing", outputs.length, "outputs");
    for (let i = 0; i < outputs.length; i++) {
      const output = outputs[i];
      console.log(`[SAM API] Output ${i} ALL keys:`, Object.keys(output));
      // Log each key's type and first part of value
      for (const key of Object.keys(output)) {
        const val = output[key];
        const valType = typeof val;
        const isObj = val && typeof val === "object";
        const objKeys = isObj ? Object.keys(val as Record<string, unknown>) : [];
        console.log(`[SAM API] Output ${i}.${key}: type=${valType}${isObj ? `, keys=[${objKeys.join(",")}]` : ""}`);
      }

      // Look for mask data in various possible locations
      // Roboflow SAM returns "label_visualization" with nested {type, value} structure
      let maskData = output.mask || output.masks || output.segmentation_mask || output.predictions;

      // Check for Roboflow's nested visualization format
      const labelVis = output.label_visualization as Record<string, unknown> | undefined;
      const segmentationMask = output.segmentation_mask_visualization as Record<string, unknown> | undefined;
      const samMask = output.sam_mask as Record<string, unknown> | undefined;

      if (labelVis?.value && typeof labelVis.value === "string") {
        console.log(`[SAM API] Found label_visualization with value`);
        maskData = labelVis.value;
      } else if (segmentationMask?.value && typeof segmentationMask.value === "string") {
        console.log(`[SAM API] Found segmentation_mask_visualization with value`);
        maskData = segmentationMask.value;
      } else if (samMask?.value && typeof samMask.value === "string") {
        console.log(`[SAM API] Found sam_mask with value`);
        maskData = samMask.value;
      }

      console.log(`[SAM API] Output ${i} maskData found:`, !!maskData, maskData ? `type: ${typeof maskData}` : "");

      if (maskData) {
        if (typeof maskData === "string") {
          // Base64 encoded mask
          const processed = await processMaskForDisplay(maskData, width, height);
          masks.push(processed);
          scores.push(1.0);
        } else if (Array.isArray(maskData)) {
          // Array of masks or predictions
          for (const mask of maskData) {
            if (typeof mask === "string") {
              const processed = await processMaskForDisplay(mask, width, height);
              masks.push(processed);
              scores.push(1.0);
            } else if (mask && typeof mask === "object") {
              // Prediction object with mask property
              const m = mask as Record<string, unknown>;
              const maskStr = m.mask || m.segmentation;
              if (typeof maskStr === "string") {
                const processed = await processMaskForDisplay(maskStr, width, height);
                masks.push(processed);
                scores.push(typeof m.confidence === "number" ? m.confidence : 1.0);
              }
              // Handle polygon points
              if (m.points && Array.isArray(m.points)) {
                const polygonMask = await createMaskFromPolygon(m.points as Array<{ x: number; y: number }>, width, height);
                masks.push(polygonMask);
                scores.push(typeof m.confidence === "number" ? m.confidence : 1.0);
              }
            }
          }
        }
      }

      // Check for predictions array - SAM returns polygon points
      if (output.predictions && Array.isArray(output.predictions)) {
        console.log(`[SAM API] Found ${(output.predictions as unknown[]).length} predictions`);
        for (const pred of output.predictions as Record<string, unknown>[]) {
          console.log(`[SAM API] Prediction keys:`, Object.keys(pred));
          // Check for polygon points (common SAM output)
          if (pred.points && Array.isArray(pred.points)) {
            console.log(`[SAM API] Found polygon with ${(pred.points as unknown[]).length} points`);
            const polygonMask = await createMaskFromPolygon(
              pred.points as Array<{ x: number; y: number }>,
              width,
              height
            );
            masks.push(polygonMask);
            scores.push(typeof pred.confidence === "number" ? pred.confidence : 1.0);
          }
          // Check for mask as base64 in prediction
          if (pred.mask && typeof pred.mask === "string") {
            console.log(`[SAM API] Found mask in prediction`);
            const processed = await processMaskForDisplay(pred.mask as string, width, height);
            masks.push(processed);
            scores.push(typeof pred.confidence === "number" ? pred.confidence : 1.0);
          }
          // Check for segmentation field
          if (pred.segmentation && typeof pred.segmentation === "string") {
            console.log(`[SAM API] Found segmentation in prediction`);
            const processed = await processMaskForDisplay(pred.segmentation as string, width, height);
            masks.push(processed);
            scores.push(typeof pred.confidence === "number" ? pred.confidence : 1.0);
          }
        }
      }
    }
  }

  // If still no masks, check top-level result
  if (masks.length === 0) {
    const topLevelMask = result.mask || result.masks || result.segmentation_mask;
    if (typeof topLevelMask === "string") {
      const processed = await processMaskForDisplay(topLevelMask, width, height);
      masks.push(processed);
      scores.push(1.0);
    }

    // Check for predictions at top level
    if (result.predictions && Array.isArray(result.predictions)) {
      for (const pred of result.predictions as Record<string, unknown>[]) {
        if (pred.points && Array.isArray(pred.points)) {
          const polygonMask = await createMaskFromPolygon(
            pred.points as Array<{ x: number; y: number }>,
            width,
            height
          );
          masks.push(polygonMask);
          scores.push(typeof pred.confidence === "number" ? pred.confidence : 1.0);
        }
      }
    }
  }

  console.log("[SAM API] After processing, masks found:", masks.length);

  // If we have points but no masks, create a simple circular mask around the click point
  if (masks.length === 0 && foregroundPoints.length > 0) {
    console.log("[SAM API] No masks found, creating fallback mask from click point at", foregroundPoints[0]);
    const fallbackMask = await createFallbackMask(foregroundPoints[0], width, height);
    masks.push(fallbackMask);
    scores.push(0.5);
    console.log("[SAM API] Fallback mask created, length:", fallbackMask.length);
  }

  if (masks.length === 0) {
    return NextResponse.json(
      { error: "No masks generated by the model. Try clicking on a different area." },
      { status: 500 }
    );
  }

  console.log("[SAM API] Success! Returning", masks.length, "masks");

  return NextResponse.json({
    masks,
    scores,
  } as SegmentResponse);
}

// Create mask from bounding box
async function createMaskFromBox(
  box: { x1: number; y1: number; x2: number; y2: number },
  width: number,
  height: number
): Promise<string> {
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="${box.x1}" y="${box.y1}" width="${box.x2 - box.x1}" height="${box.y2 - box.y1}" fill="white" />
    </svg>
  `;

  const maskBuffer = await sharp(Buffer.from(svg))
    .png()
    .toBuffer();

  return processMaskForDisplay(maskBuffer.toString("base64"), width, height);
}

// Create mask from polygon points
async function createMaskFromPolygon(
  points: Array<{ x: number; y: number }>,
  width: number,
  height: number
): Promise<string> {
  // Create SVG path from points
  if (points.length < 3) {
    return createFallbackMask({ x: width / 2, y: height / 2 }, width, height);
  }

  const pathData = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
    .join(" ") + " Z";

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <path d="${pathData}" fill="white" />
    </svg>
  `;

  // Convert SVG to PNG mask
  const maskBuffer = await sharp(Buffer.from(svg))
    .png()
    .toBuffer();

  // Process for display with blue tint
  return processMaskForDisplay(maskBuffer.toString("base64"), width, height);
}

// Create a fallback circular mask around a point
async function createFallbackMask(
  point: { x: number; y: number },
  width: number,
  height: number
): Promise<string> {
  const radius = Math.min(width, height) * 0.15; // 15% of image size

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${point.x}" cy="${point.y}" r="${radius}" fill="white" />
    </svg>
  `;

  const maskBuffer = await sharp(Buffer.from(svg))
    .png()
    .toBuffer();

  return processMaskForDisplay(maskBuffer.toString("base64"), width, height);
}

// Process mask for display with blue tint
async function processMaskForDisplay(
  maskBase64: string,
  targetWidth: number,
  targetHeight: number
): Promise<string> {
  try {
    const maskBuffer = Buffer.from(maskBase64, "base64");

    // Get the mask as grayscale
    const { data } = await sharp(maskBuffer)
      .resize(targetWidth, targetHeight, { fit: "fill" })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Create RGBA buffer with blue/teal tint (less intrusive than red)
    const rgbaBuffer = Buffer.alloc(targetWidth * targetHeight * 4);

    for (let i = 0; i < data.length; i++) {
      const value = data[i];
      const idx = i * 4;

      // Blue/teal tint for mask visualization
      rgbaBuffer[idx] = 0;                          // R
      rgbaBuffer[idx + 1] = value > 128 ? 150 : 0;  // G
      rgbaBuffer[idx + 2] = value > 128 ? 255 : 0;  // B
      rgbaBuffer[idx + 3] = value > 128 ? 120 : 0;  // A (semi-transparent)
    }

    const pngBuffer = await sharp(rgbaBuffer, {
      raw: { width: targetWidth, height: targetHeight, channels: 4 },
    })
      .png()
      .toBuffer();

    return pngBuffer.toString("base64");
  } catch (err) {
    console.error("[SAM API] Error processing mask:", err);
    // Return the original mask if processing fails
    return maskBase64;
  }
}
