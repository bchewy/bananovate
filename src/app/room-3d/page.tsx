"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Room3DViewer } from "@/components/room-3d-viewer";
import { validateSceneGraph } from "@/lib/scene-graph-builder";
import type { SceneGraph } from "@/lib/scene-graph-builder";
import type { ScaledMeasurements, Keyframe } from "@/lib/types";

interface MakeoverImage {
  keyframeIndex: number;
  imageData: string;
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
    api.sessions.get,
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

    if (session.sceneGraph && shouldUseCache) {
      const storedGraph = session.sceneGraph as SceneGraph;
      const validation = validateSceneGraph(storedGraph);
      if (validation.valid) {
        console.log("[Room3D] Using stored scene graph");
        setSceneGraph(storedGraph);
        return;
      }
      console.warn("[Room3D] Stored scene graph invalid, regenerating");
    }

    if (forceRegenerate && !hasRegenerated) {
      console.log("[Room3D] Force regenerating scene graph");
      setHasRegenerated(true);
    }

    const measurements = session.scaledMeasurements as ScaledMeasurements | undefined;
    const style = session.selectedStyle;
    const makeoverImages = (session.makeoverImages || []) as MakeoverImage[];
    const keyframes = (session.keyframes || []) as Keyframe[];

    if (!measurements || !style) {
      setError("Missing measurements or style selection");
      return;
    }

    const makeoverImage = makeoverImages[0]?.imageData;
    const keyframeImage = keyframes[0]?.imageData;
    const imageToAnalyze = makeoverImage || keyframeImage;

    if (!imageToAnalyze) {
      setError("No images available for scene analysis");
      return;
    }

    setIsGenerating(true);
    setError(null);

    generateSceneGraph(imageToAnalyze, measurements, style)
      .then(async (graph) => {
        if (graph) {
          const validation = validateSceneGraph(graph);
          if (validation.valid) {
            setSceneGraph(graph);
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
