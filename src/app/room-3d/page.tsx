"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Room3DViewer } from "@/components/room-3d-viewer";
import { validateSceneGraph } from "@/lib/scene-graph-builder";
import type { SceneGraph, FloorPoint, SceneGraphObject } from "@/lib/scene-graph-builder";
import type { ScaledMeasurements, Keyframe, CustomShape } from "@/lib/types";

interface MakeoverImage {
  keyframeIndex: number;
  imageData?: string;
  storageId?: string;
  imageUrl?: string;
}

function detectCorners(
  points: Array<{ x: number; y: number }>,
  angleThreshold: number = 25
): Array<{ x: number; y: number }> {
  if (points.length < 5) return points;

  const corners: Array<{ x: number; y: number }> = [];
  const windowSize = Math.max(3, Math.floor(points.length / 30));

  corners.push(points[0]);

  for (let i = windowSize; i < points.length - windowSize; i++) {
    const prev = points[i - windowSize];
    const curr = points[i];
    const next = points[i + windowSize];

    const angle1 = Math.atan2(curr.y - prev.y, curr.x - prev.x);
    const angle2 = Math.atan2(next.y - curr.y, next.x - curr.x);

    let angleDiff = Math.abs(angle2 - angle1) * (180 / Math.PI);
    if (angleDiff > 180) angleDiff = 360 - angleDiff;

    if (angleDiff > angleThreshold) {
      const lastCorner = corners[corners.length - 1];
      const dist = Math.sqrt((curr.x - lastCorner.x) ** 2 + (curr.y - lastCorner.y) ** 2);
      if (dist > 15) {
        corners.push(curr);
      }
    }
  }

  if (corners.length < 3) {
    const step = Math.floor(points.length / 4);
    return [
      points[0],
      points[step],
      points[step * 2],
      points[step * 3],
    ].filter(Boolean);
  }

  return corners;
}

function convertCustomShapeToPolygon(
  customShape: CustomShape,
  roomWidth: number,
  roomDepth: number
): FloorPoint[] {
  const { points } = customShape;
  if (points.length < 3) return [];

  const corners = detectCorners(points);
  if (corners.length < 3) return [];

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  for (const p of corners) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }

  const shapeWidth = maxX - minX;
  const shapeHeight = maxY - minY;
  if (shapeWidth === 0 || shapeHeight === 0) return [];

  return corners.map((p) => ({
    x: ((p.x - minX) / shapeWidth - 0.5) * roomWidth,
    z: ((p.y - minY) / shapeHeight - 0.5) * roomDepth,
  }));
}

function generateLShapedPolygon(width: number, depth: number): FloorPoint[] {
  const cutoutRatio = 0.4;
  return [
    { x: -width / 2, z: -depth / 2 },
    { x: width / 2, z: -depth / 2 },
    { x: width / 2, z: depth * cutoutRatio - depth / 2 },
    { x: width * cutoutRatio - width / 2, z: depth * cutoutRatio - depth / 2 },
    { x: width * cutoutRatio - width / 2, z: depth / 2 },
    { x: -width / 2, z: depth / 2 },
  ];
}

function enrichSceneGraphWithFloorPolygon(
  graph: SceneGraph,
  measurements: ScaledMeasurements
): SceneGraph {
  const { width, depth } = graph.room;

  if (measurements.layoutType === "custom" && measurements.customShape) {
    const floorPolygon = convertCustomShapeToPolygon(
      measurements.customShape,
      width,
      depth
    );

    if (floorPolygon.length >= 3) {
      return {
        ...graph,
        room: { ...graph.room, floorPolygon },
      };
    }
  }

  if (measurements.layoutType === "l-shaped") {
    return {
      ...graph,
      room: {
        ...graph.room,
        floorPolygon: generateLShapedPolygon(width, depth),
      },
    };
  }

  return graph;
}

interface ProgressStep {
  step: number;
  status: "processing" | "complete" | "error";
  message: string;
  progress: number;
  glbUrl?: string;
  success?: boolean;
}

const STEP_LABELS = [
  "Analyzing image",
  "Removing background",
  "Background removed",
  "Generating 3D mesh",
  "Applying textures",
  "Optimizing model",
  "Finalizing export",
];

// Position options for adding new furniture
const POSITION_OPTIONS = [
  { value: "center", label: "Center" },
  { value: "back_left", label: "Back Left" },
  { value: "back_right", label: "Back Right" },
  { value: "front_left", label: "Front Left" },
  { value: "front_right", label: "Front Right" },
];

function Room3DContent(): React.ReactElement {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionIdParam = searchParams.get("session");
  const forceRegenerate = searchParams.get("regenerate") === "true";

  const [sceneGraph, setSceneGraph] = useState<SceneGraph | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasRegenerated, setHasRegenerated] = useState(false);

  // Asset Hunter State
  const [showAssetHunter, setShowAssetHunter] = useState(false);
  const [assetInputMode, setAssetInputMode] = useState<"url" | "upload">("url");
  const [imageUrl, setImageUrl] = useState("");
  const [assetStatus, setAssetStatus] = useState<"idle" | "processing" | "success" | "error">("idle");
  const [currentStep, setCurrentStep] = useState<ProgressStep | null>(null);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [generatedGlbUrl, setGeneratedGlbUrl] = useState<string | null>(null);
  const [selectedPosition, setSelectedPosition] = useState("center");
  const [isUploadingGlb, setIsUploadingGlb] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const generateUploadUrl = useMutation(api.storage.generateUploadUrl);

  const session = useQuery(
    api.sessions.getWithUrls,
    sessionIdParam ? { id: sessionIdParam as Id<"sessions"> } : "skip"
  );

  const setSceneGraphMutation = useMutation(api.sessions.setSceneGraph);

  const generateSceneGraph = useCallback(async (
    makeoverImage: string,
    measurements: ScaledMeasurements,
    style: string
  ): Promise<SceneGraph | null> => {
    try {
      const response = await fetch("/api/generate-scene-graph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          makeoverImageBase64: makeoverImage,
          measurements,
          style,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to generate scene graph");
      }

      const data = await response.json();
      return data.sceneGraph;
    } catch (err) {
      console.error("[Room3D] Scene graph generation error:", err);
      throw err;
    }
  }, []);

  // Asset Hunter: Generate 3D Asset
  const handleGenerateAsset = async () => {
    if (!imageUrl) return;

    setAssetStatus("processing");
    setCurrentStep(null);
    setCompletedSteps([]);
    setGeneratedGlbUrl(null);

    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch("/api/generate-asset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream"
        },
        body: JSON.stringify({ imageUrl }),
        signal: abortControllerRef.current.signal
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Generation failed");
      }

      const contentType = response.headers.get("content-type") || "";

      if (contentType.includes("text/event-stream")) {
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();

        if (!reader) throw new Error("Failed to read response stream");

        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data: ProgressStep = JSON.parse(line.slice(6));
                setCurrentStep(data);

                if (data.step && data.step > 0) {
                  setCompletedSteps(prev => {
                    const newSteps = [...prev];
                    for (let i = 1; i < data.step; i++) {
                      if (!newSteps.includes(i)) newSteps.push(i);
                    }
                    return newSteps;
                  });
                }

                if (data.status === "complete" && data.glbUrl) {
                  setGeneratedGlbUrl(data.glbUrl);
                  setAssetStatus("success");
                } else if (data.status === "error") {
                  setAssetStatus("error");
                }
              } catch (e) {
                console.error("Failed to parse SSE message:", e);
              }
            }
          }
        }
      } else {
        const data = await response.json();
        setGeneratedGlbUrl(data.glbUrl);
        setAssetStatus("success");
        setCurrentStep({
          step: 8,
          status: "complete",
          message: "3D model generated successfully!",
          progress: 100
        });
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setAssetStatus("idle");
        return;
      }
      console.error(err);
      setAssetStatus("error");
      setCurrentStep({
        step: 0,
        status: "error",
        message: err instanceof Error ? err.message : "Failed to generate 3D model.",
        progress: 0
      });
    }
  };

  const handleCancelGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setAssetStatus("idle");
    setCurrentStep(null);
    setCompletedSteps([]);
  };

  // Handle GLB file upload
  const handleGlbUpload = async (file: File) => {
    if (!file || !file.name.toLowerCase().endsWith(".glb")) {
      setCurrentStep({
        step: 0,
        status: "error",
        message: "Please select a valid .glb file",
        progress: 0,
      });
      setAssetStatus("error");
      return;
    }

    setIsUploadingGlb(true);
    setAssetStatus("processing");
    setCurrentStep({
      step: 1,
      status: "processing",
      message: "Uploading GLB file...",
      progress: 30,
    });

    try {
      // Get upload URL from Convex
      const uploadUrl = await generateUploadUrl();

      // Upload the file
      setCurrentStep({
        step: 2,
        status: "processing",
        message: "Processing 3D model...",
        progress: 60,
      });

      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": "model/gltf-binary" },
        body: file,
      });

      if (!uploadResponse.ok) {
        throw new Error("Failed to upload GLB file");
      }

      const { storageId } = await uploadResponse.json();

      // Create a blob URL for immediate use
      // The blob URL works for the current session
      const blobUrl = URL.createObjectURL(file);

      setCurrentStep({
        step: 3,
        status: "complete",
        message: "GLB model uploaded successfully!",
        progress: 100,
        glbUrl: blobUrl,
      });
      setCompletedSteps([1, 2, 3]);
      setGeneratedGlbUrl(blobUrl);
      setAssetStatus("success");

      // Store the storageId for future reference if needed
      console.log("[GLB Upload] Stored with ID:", storageId);
    } catch (error) {
      console.error("GLB upload error:", error);
      setCurrentStep({
        step: 0,
        status: "error",
        message: error instanceof Error ? error.message : "Upload failed",
        progress: 0,
      });
      setAssetStatus("error");
    } finally {
      setIsUploadingGlb(false);
    }
  };

  // Add generated asset to scene
  const handleAddToScene = async () => {
    if (!generatedGlbUrl || !sceneGraph) return;

    const newObject: SceneGraphObject = {
      id: "custom_furniture",
      variant: "generated",
      material: "neutral",
      position: selectedPosition,
      customUrl: generatedGlbUrl,
    };

    const updatedSceneGraph: SceneGraph = {
      ...sceneGraph,
      objects: [...sceneGraph.objects, newObject],
    };

    setSceneGraph(updatedSceneGraph);

    // Save to session
    if (sessionIdParam) {
      await setSceneGraphMutation({
        id: sessionIdParam as Id<"sessions">,
        sceneGraph: updatedSceneGraph,
      });
    }

    // Reset asset hunter state
    setShowAssetHunter(false);
    setImageUrl("");
    setAssetStatus("idle");
    setCurrentStep(null);
    setCompletedSteps([]);
    setGeneratedGlbUrl(null);
  };

  useEffect(() => {
    if (!session || isGenerating || sceneGraph) return;

    const shouldUseCache = !forceRegenerate || hasRegenerated;

    const measurements = session.scaledMeasurements as ScaledMeasurements | undefined;

    if (session.sceneGraph && shouldUseCache) {
      const storedGraph = session.sceneGraph as SceneGraph;
      const validation = validateSceneGraph(storedGraph);
      if (validation.valid) {
        console.log("[Room3D] Using stored scene graph");
        const enrichedGraph = measurements
          ? enrichSceneGraphWithFloorPolygon(storedGraph, measurements)
          : storedGraph;
        setSceneGraph(enrichedGraph);
        return;
      }
      console.warn("[Room3D] Stored scene graph invalid, regenerating");
    }

    if (forceRegenerate && !hasRegenerated) {
      console.log("[Room3D] Force regenerating scene graph");
      setHasRegenerated(true);
    }

    const style = session.selectedStyle;
    const makeoverImages = (session.makeoverImages || []) as unknown as MakeoverImage[];
    const keyframes = (session.keyframes || []) as unknown as Keyframe[];

    if (!measurements || !style) {
      setError("Missing measurements or style selection");
      return;
    }

    const firstMakeover = makeoverImages[0];
    const firstKeyframe = keyframes[0];

    const hasImage = firstMakeover?.imageData || firstMakeover?.imageUrl ||
                     firstKeyframe?.imageData || firstKeyframe?.imageUrl;

    if (!hasImage) {
      setError("No images available for scene analysis");
      return;
    }

    setIsGenerating(true);
    setError(null);

    const fetchImageAsBase64 = async (url: string): Promise<string> => {
      const response = await fetch(url);
      const blob = await response.blob();
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = (reader.result as string).split(",")[1];
          resolve(base64);
        };
        reader.readAsDataURL(blob);
      });
    };

    const getImageBase64 = async (): Promise<string> => {
      if (firstMakeover?.imageData) return firstMakeover.imageData;
      if (firstMakeover?.imageUrl) return fetchImageAsBase64(firstMakeover.imageUrl);
      if (firstKeyframe?.imageData) return firstKeyframe.imageData;
      if (firstKeyframe?.imageUrl) return fetchImageAsBase64(firstKeyframe.imageUrl);
      throw new Error("No image available");
    };

    getImageBase64()
      .then((imageBase64) => generateSceneGraph(imageBase64, measurements, style))
      .then(async (graph) => {
        if (graph) {
          const validation = validateSceneGraph(graph);
          if (validation.valid) {
            const enrichedGraph = enrichSceneGraphWithFloorPolygon(graph, measurements);
            setSceneGraph(enrichedGraph);
            if (sessionIdParam) {
              await setSceneGraphMutation({
                id: sessionIdParam as Id<"sessions">,
                sceneGraph: graph,
              });
              console.log("[Room3D] Scene graph saved to session");
            }
          } else {
            console.error("[Room3D] Generated scene graph invalid:", validation.errors);
            setError("Generated scene graph is invalid");
          }
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Scene generation failed");
      })
      .finally(() => {
        setIsGenerating(false);
      });
  }, [session, isGenerating, sceneGraph, generateSceneGraph, sessionIdParam, setSceneGraphMutation, forceRegenerate, hasRegenerated]);

  if (!sessionIdParam) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-zinc-500">No session found</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="animate-pulse text-zinc-500">Loading session...</div>
      </div>
    );
  }

  if (isGenerating) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-zinc-900">
        <div className="text-center">
          <div className="mb-4 animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto" />
          <p className="text-white text-lg font-medium mb-2">Analyzing your room...</p>
          <p className="text-zinc-400 text-sm">
            AI is identifying furniture from your makeover image
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-zinc-900">
        <div className="text-center">
          <p className="text-red-400 mb-4">{error}</p>
          <button
            onClick={() => {
              setError(null);
              setSceneGraph(null);
            }}
            className="text-blue-400 underline mr-4"
          >
            Try again
          </button>
          <button
            onClick={() => router.push(`/makeover?session=${sessionIdParam}`)}
            className="text-zinc-400 underline"
          >
            Go back to makeover
          </button>
        </div>
      </div>
    );
  }

  if (!sceneGraph) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-zinc-900">
        <div className="text-center">
          <p className="text-zinc-500 mb-4">
            Unable to generate 3D room. Missing measurements or style selection.
          </p>
          <button
            onClick={() => router.push(`/results?session=${sessionIdParam}`)}
            className="text-blue-600 underline"
          >
            Go back to results
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-zinc-900 flex flex-col overflow-hidden">
      <header className="flex-shrink-0 bg-black/50 backdrop-blur-sm p-4 flex items-center justify-between z-10">
        <div>
          <h1 className="text-xl font-bold text-white">3D Room View</h1>
          <p className="text-sm text-zinc-400">
            {sceneGraph.room.width.toFixed(1)}m ×{" "}
            {sceneGraph.room.depth.toFixed(1)}m • {sceneGraph.objects.length} items
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowAssetHunter(true)}
            className="rounded-full bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Furniture
          </button>
          <button
            onClick={() => router.push(`/export?session=${sessionIdParam}`)}
            className="rounded-full bg-green-600 px-4 py-2 text-sm text-white hover:bg-green-700 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            Shopping List
          </button>
          <button
            onClick={() => router.push(`/makeover?session=${sessionIdParam}`)}
            className="rounded-full bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/20"
          >
            Back to Makeover
          </button>
        </div>
      </header>

      <div className="flex-1 relative min-h-0">
        <Room3DViewer sceneGraph={sceneGraph} className="absolute inset-0" />
      </div>

      <footer className="flex-shrink-0 bg-black/50 backdrop-blur-sm p-4 z-10">
        <div className="flex gap-3 max-w-lg mx-auto">
          <button
            onClick={() => router.push(`/makeover?session=${sessionIdParam}`)}
            className="flex-1 rounded-full border border-zinc-700 py-3 text-base font-medium text-white transition-colors hover:bg-zinc-800"
          >
            View 2D Makeovers
          </button>
          <button
            onClick={() => router.push("/")}
            className="flex-1 rounded-full bg-blue-600 py-3 text-base font-medium text-white transition-colors hover:bg-blue-700"
          >
            New Room
          </button>
        </div>
      </footer>

      {/* Asset Hunter Slide-out Panel */}
      {showAssetHunter && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => {
              if (assetStatus !== "processing") {
                setShowAssetHunter(false);
              }
            }}
          />

          {/* Panel */}
          <div className="absolute right-0 top-0 bottom-0 w-full max-w-md bg-zinc-900 border-l border-zinc-800 shadow-2xl flex flex-col">
            {/* Panel Header */}
            <div className="flex items-center justify-between p-4 border-b border-zinc-800">
              <div>
                <h2 className="text-lg font-semibold text-white">Add Furniture</h2>
                <p className="text-sm text-zinc-400">
                  {assetInputMode === "url" ? "Generate from image URL" : "Upload GLB model"}
                </p>
              </div>
              <button
                onClick={() => {
                  if (assetStatus !== "processing") {
                    setShowAssetHunter(false);
                  }
                }}
                className="p-2 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Panel Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              {/* Tab Buttons */}
              <div className="flex gap-2 p-1 bg-zinc-800 rounded-xl">
                <button
                  onClick={() => {
                    if (assetStatus !== "processing") {
                      setAssetInputMode("url");
                      setAssetStatus("idle");
                      setCurrentStep(null);
                      setCompletedSteps([]);
                      setGeneratedGlbUrl(null);
                    }
                  }}
                  disabled={assetStatus === "processing"}
                  className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${
                    assetInputMode === "url"
                      ? "bg-blue-600 text-white"
                      : "text-zinc-400 hover:text-white hover:bg-zinc-700"
                  } disabled:opacity-50`}
                >
                  Image URL
                </button>
                <button
                  onClick={() => {
                    if (assetStatus !== "processing") {
                      setAssetInputMode("upload");
                      setAssetStatus("idle");
                      setCurrentStep(null);
                      setCompletedSteps([]);
                      setGeneratedGlbUrl(null);
                      setImageUrl("");
                    }
                  }}
                  disabled={assetStatus === "processing"}
                  className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${
                    assetInputMode === "upload"
                      ? "bg-blue-600 text-white"
                      : "text-zinc-400 hover:text-white hover:bg-zinc-700"
                  } disabled:opacity-50`}
                >
                  Upload GLB
                </button>
              </div>

              {/* URL Mode */}
              {assetInputMode === "url" && (
                <>
                  {/* Image URL Input */}
                  <div className="space-y-3">
                    <label className="block text-sm font-medium text-zinc-300">
                      Furniture Image URL
                    </label>
                    <input
                      type="text"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://example.com/coffee_table.jpg"
                      disabled={assetStatus === "processing"}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800 text-white placeholder-zinc-500 focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm disabled:opacity-50"
                    />
                    <p className="text-xs text-zinc-500">
                      Tip: Include furniture type in URL (e.g., sofa, table, lamp) for better detection
                    </p>
                  </div>

                  {/* Generate Button */}
                  {assetStatus === "processing" ? (
                    <button
                      onClick={handleCancelGeneration}
                      className="w-full py-3 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 transition-all"
                    >
                      Cancel Generation
                    </button>
                  ) : (
                    <button
                      onClick={handleGenerateAsset}
                      disabled={!imageUrl || assetStatus === "success"}
                      className="w-full py-3 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                      Generate 3D Model
                    </button>
                  )}
                </>
              )}

              {/* Upload Mode */}
              {assetInputMode === "upload" && (
                <>
                  {/* Hidden file input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".glb"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleGlbUpload(file);
                    }}
                    className="hidden"
                  />

                  {/* Drop Zone */}
                  <div
                    onClick={() => {
                      if (assetStatus !== "processing" && assetStatus !== "success") {
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (assetStatus !== "processing" && assetStatus !== "success") {
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleGlbUpload(file);
                      }
                    }}
                    className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                      assetStatus === "processing" || assetStatus === "success"
                        ? "border-zinc-700 bg-zinc-800/50 opacity-50 cursor-not-allowed"
                        : "border-zinc-600 hover:border-blue-500 hover:bg-zinc-800/50"
                    }`}
                  >
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center">
                        <svg className="w-6 h-6 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-zinc-300">
                          Drop GLB file here or click to browse
                        </p>
                        <p className="text-xs text-zinc-500 mt-1">
                          Supports .glb files only
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Progress Section */}
              {assetStatus !== "idle" && (
                <div className="space-y-4">
                  {/* Progress Bar */}
                  <div>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span className="text-zinc-400">
                        {currentStep?.message || "Initializing..."}
                      </span>
                      <span className="font-mono text-zinc-500">
                        {currentStep?.progress || 0}%
                      </span>
                    </div>
                    <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ease-out ${
                          assetStatus === "error"
                            ? "bg-red-500"
                            : assetStatus === "success"
                            ? "bg-green-500"
                            : "bg-blue-500"
                        }`}
                        style={{ width: `${currentStep?.progress || 0}%` }}
                      />
                    </div>
                  </div>

                  {/* Step List */}
                  <div className="space-y-1.5">
                    {STEP_LABELS.map((label, index) => {
                      const stepNum = index + 1;
                      const isCompleted = completedSteps.includes(stepNum);
                      const isCurrent = currentStep?.step === stepNum;
                      const isPending = !isCompleted && !isCurrent;

                      return (
                        <div
                          key={stepNum}
                          className={`flex items-center gap-3 p-2 rounded-lg transition-all ${
                            isCurrent
                              ? "bg-blue-950/40"
                              : isCompleted
                              ? "bg-green-950/20"
                              : ""
                          }`}
                        >
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-medium ${
                            isCompleted
                              ? "bg-green-500 text-white"
                              : isCurrent
                              ? "bg-blue-500 text-white animate-pulse"
                              : "bg-zinc-700 text-zinc-500"
                          }`}>
                            {isCompleted ? (
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            ) : (
                              stepNum
                            )}
                          </div>
                          <span className={`text-sm ${
                            isPending
                              ? "text-zinc-500"
                              : isCompleted
                              ? "text-green-400"
                              : "text-blue-400 font-medium"
                          }`}>
                            {label}
                          </span>
                          {isCurrent && (
                            <div className="ml-auto">
                              <div className="w-3.5 h-3.5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Success State */}
                  {assetStatus === "success" && generatedGlbUrl && (
                    <div className="space-y-4 pt-2">
                      <div className="p-3 bg-green-950/30 border border-green-900 rounded-xl">
                        <div className="flex items-center gap-2 text-green-400">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span className="font-medium">3D model ready!</span>
                        </div>
                      </div>

                      {/* Position Selector */}
                      <div className="space-y-2">
                        <label className="block text-sm font-medium text-zinc-300">
                          Position in Room
                        </label>
                        <select
                          value={selectedPosition}
                          onChange={(e) => setSelectedPosition(e.target.value)}
                          className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800 text-white focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                        >
                          {POSITION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Add to Scene Button */}
                      <button
                        onClick={handleAddToScene}
                        className="w-full py-3 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 transition-all flex items-center justify-center gap-2"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Add to Scene
                      </button>

                      {/* Generate Another */}
                      <button
                        onClick={() => {
                          setAssetStatus("idle");
                          setCurrentStep(null);
                          setCompletedSteps([]);
                          setGeneratedGlbUrl(null);
                          setImageUrl("");
                        }}
                        className="w-full py-3 border border-zinc-700 text-zinc-300 rounded-xl font-medium hover:bg-zinc-800 transition-all"
                      >
                        Generate Another
                      </button>
                    </div>
                  )}

                  {/* Error State */}
                  {assetStatus === "error" && currentStep && (
                    <div className="p-3 bg-red-950/30 border border-red-900 rounded-xl">
                      <div className="flex items-center gap-2 text-red-400">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span className="font-medium">{currentStep.message}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Room3DPage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-900">
          <div className="animate-pulse text-zinc-500">Loading 3D view...</div>
        </div>
      }
    >
      <Room3DContent />
    </Suspense>
  );
}
