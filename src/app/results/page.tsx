"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { RoomSketch } from "@/components/room-sketch";
import { StylePicker } from "@/components/style-picker";
import { STYLES, type StyleId, type ScaledMeasurements, type Keyframe } from "@/lib/types";

function ResultsContent(): React.ReactElement {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionIdParam = searchParams.get("session");

  const session = useQuery(
    api.sessions.get,
    sessionIdParam ? { id: sessionIdParam as Id<"sessions"> } : "skip"
  );
  const startGeneration = useMutation(api.sessions.startGeneration);
  const addMakeoverImage = useMutation(api.sessions.addMakeoverImage);
  const completeGeneration = useMutation(api.sessions.completeGeneration);

  const [selectedStyle, setSelectedStyle] = useState<StyleId | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState<string>("");

  useEffect(() => {
    if (session?.status === "complete") {
      router.push(`/makeover?session=${sessionIdParam}`);
    }
  }, [session?.status, sessionIdParam, router]);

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

  const measurements = session.scaledMeasurements as ScaledMeasurements | undefined;
  const keyframes = (session.keyframes || []) as Keyframe[];

  const defaultMeasurements: ScaledMeasurements = {
    walls: [],
    floorAreaRangeM2: { min: 0, max: 0 },
    ceilingHeight: "standard",
    layoutType: "rectangular",
  };

  const displayMeasurements = measurements || defaultMeasurements;

  const handleGenerateAllMakeovers = async (): Promise<void> => {
    if (!selectedStyle || !sessionIdParam || keyframes.length === 0) return;

    setIsGenerating(true);
    const styleName = STYLES.find((s) => s.id === selectedStyle)?.name || selectedStyle;
    const roomContext = `${displayMeasurements.layoutType} room, approximately ${displayMeasurements.floorAreaRangeM2.min}-${displayMeasurements.floorAreaRangeM2.max}m², ${displayMeasurements.ceilingHeight} ceilings`;

    try {
      await startGeneration({
        id: sessionIdParam as Id<"sessions">,
        style: selectedStyle,
        totalKeyframes: keyframes.length,
      });

      for (let i = 0; i < keyframes.length; i++) {
        const keyframe = keyframes[i];
        if (!keyframe.imageData) {
          console.warn(`Skipping keyframe ${i} - no image data`);
          continue;
        }

        setGenerationStatus(`Generating makeover ${i + 1} of ${keyframes.length}...`);

        try {
          const response = await fetch("/api/generate-makeover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              imageBase64: keyframe.imageData,
              style: styleName,
              roomContext,
            }),
          });

          const data = await response.json();

          if (data.imageBase64) {
            await addMakeoverImage({
              id: sessionIdParam as Id<"sessions">,
              keyframeIndex: i,
              imageData: data.imageBase64,
            });
          } else {
            console.error(`Failed to generate makeover for keyframe ${i}:`, data.textResponse || data.error);
          }
        } catch (err) {
          console.error(`Error generating makeover for keyframe ${i}:`, err);
        }
      }

      await completeGeneration({ id: sessionIdParam as Id<"sessions"> });
      router.push(`/makeover?session=${sessionIdParam}`);
    } catch (err) {
      console.error("Generation error:", err);
      alert(err instanceof Error ? err.message : "Failed to generate makeovers");
    } finally {
      setIsGenerating(false);
      setGenerationStatus("");
    }
  };

  const progress = session.generationProgress as { total: number; completed: number } | undefined;

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
      <div className="mx-auto max-w-lg p-4">
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Room Analysis
          </h1>
          <p className="text-sm text-zinc-500">
            Review your room measurements and choose a style
          </p>
        </header>

        <div className="space-y-6">
          <RoomSketch measurements={displayMeasurements} />

          <div className="rounded-xl bg-white p-4 shadow-lg dark:bg-zinc-800">
            <h3 className="mb-3 text-lg font-semibold text-zinc-900 dark:text-white">
              Captured Photos ({keyframes.length})
            </h3>
            {keyframes.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {keyframes.map((kf, i) => (
                  <div
                    key={i}
                    className="relative aspect-square overflow-hidden rounded-lg ring-1 ring-zinc-200"
                  >
                    <img
                      src={`data:image/jpeg;base64,${kf.imageData}`}
                      alt={`View ${i + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-0 left-0 right-0 bg-black/50 py-1 text-center text-xs text-white">
                      {kf.perspective}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-zinc-600 mb-4">No photos captured during scan</p>
                <button
                  onClick={() => router.push(`/scan`)}
                  className="rounded-full bg-zinc-200 px-6 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-300"
                >
                  Go Back to Scan
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white p-4 shadow-lg dark:bg-zinc-800">
            <StylePicker
              selectedStyle={selectedStyle}
              onSelect={setSelectedStyle}
            />
          </div>

          {isGenerating && (
            <div className="rounded-xl bg-blue-50 p-4 dark:bg-blue-900/20">
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                <span className="text-blue-700 dark:text-blue-300 font-medium">
                  {generationStatus || "Starting..."}
                </span>
              </div>
              {progress && (
                <div className="mt-3">
                  <div className="h-2 w-full rounded-full bg-blue-200 dark:bg-blue-800">
                    <div
                      className="h-2 rounded-full bg-blue-600 transition-all duration-300"
                      style={{ width: `${(progress.completed / progress.total) * 100}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">
                    {progress.completed} of {progress.total} complete
                  </p>
                </div>
              )}
            </div>
          )}

          <button
            onClick={handleGenerateAllMakeovers}
            disabled={!selectedStyle || isGenerating || keyframes.length === 0}
            className="w-full rounded-full bg-blue-600 py-4 text-base font-semibold text-white transition-colors hover:bg-blue-700 disabled:bg-zinc-400 disabled:cursor-not-allowed shadow-lg"
          >
            {isGenerating
              ? "Generating..."
              : keyframes.length === 0
              ? "No Photos Available"
              : `Generate ${keyframes.length} Makeover${keyframes.length !== 1 ? "s" : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ResultsPage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="animate-pulse text-zinc-500">Loading...</div>
        </div>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}
