"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Room3DViewer } from "@/components/room-3d-viewer";
import { validateSceneGraph } from "@/lib/scene-graph-builder";
import type { SceneGraph, FloorPoint } from "@/lib/scene-graph-builder";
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

function Room3DContent(): React.ReactElement {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionIdParam = searchParams.get("session");
  const forceRegenerate = searchParams.get("regenerate") === "true";

  const [sceneGraph, setSceneGraph] = useState<SceneGraph | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasRegenerated, setHasRegenerated] = useState(false);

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
            {sceneGraph.room.depth.toFixed(1)}m • {sceneGraph.objects.length} items detected
          </p>
        </div>
        <button
          onClick={() => router.push(`/makeover?session=${sessionIdParam}`)}
          className="rounded-full bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/20"
        >
          Back to Makeover
        </button>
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
