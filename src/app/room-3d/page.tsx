"use client";

import { Suspense, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Room3DViewer } from "@/components/room-3d-viewer";
import {
  buildSceneGraph,
  validateSceneGraph,
} from "@/lib/scene-graph-builder";
import type { ScaledMeasurements, StyleId } from "@/lib/types";

function Room3DContent(): React.ReactElement {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionIdParam = searchParams.get("session");

  const session = useQuery(
    api.sessions.get,
    sessionIdParam ? { id: sessionIdParam as Id<"sessions"> } : "skip"
  );

  const sceneGraph = useMemo(() => {
    if (!session?.scaledMeasurements || !session?.selectedStyle) {
      return null;
    }

    const measurements = session.scaledMeasurements as ScaledMeasurements;
    const styleId = session.selectedStyle as StyleId;

    const graph = buildSceneGraph(measurements, styleId);
    const validation = validateSceneGraph(graph);

    if (!validation.valid) {
      console.error("Invalid scene graph:", validation.errors);
      return null;
    }

    return graph;
  }, [session?.scaledMeasurements, session?.selectedStyle]);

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

  if (!sceneGraph) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4">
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
            {sceneGraph.room.depth.toFixed(1)}m • {sceneGraph.style} style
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
