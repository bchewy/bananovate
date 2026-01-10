"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { RoomSketch } from "@/components/room-sketch";
import { StylePicker } from "@/components/style-picker";
import { useConvexUpload } from "@/hooks/use-convex-upload";
import {
  STYLES,
  type StyleId,
  type ScaledMeasurements,
  type Keyframe,
  type RoomConcept,
} from "@/lib/types";

function ResultsContent(): React.ReactElement {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionIdParam = searchParams.get("session");

  const session = useQuery(
    api.sessions.getWithUrls,
    sessionIdParam ? { id: sessionIdParam as Id<"sessions"> } : "skip"
  );
  const startGeneration = useMutation(api.sessions.startGeneration);
  const addMakeoverImage = useMutation(api.sessions.addMakeoverImage);
  const completeGeneration = useMutation(api.sessions.completeGeneration);
  const setMeasurementsMutation = useMutation(api.sessions.setMeasurements);
  const setRoomConceptMutation = useMutation(api.sessions.setRoomConcept);
  const { uploadImage } = useConvexUpload();

  const [selectedStyle, setSelectedStyle] = useState<StyleId | null>(null);
  const [localMeasurements, setLocalMeasurements] = useState<ScaledMeasurements | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState<string>("");

  useEffect(() => {
    if (session?.status === "complete") {
      router.push(`/makeover?session=${sessionIdParam}`);
    }
  }, [session?.status, sessionIdParam, router]);

  useEffect(() => {
    if (session?.scaledMeasurements && !localMeasurements) {
      setLocalMeasurements(session.scaledMeasurements as ScaledMeasurements);
    }
  }, [session?.scaledMeasurements, localMeasurements]);

  const handleMeasurementsUpdate = async (updated: ScaledMeasurements): Promise<void> => {
    setLocalMeasurements(updated);
    if (sessionIdParam) {
      try {
        await setMeasurementsMutation({
          id: sessionIdParam as Id<"sessions">,
          measurements: updated,
        });
      } catch (err) {
        console.error("Failed to save measurements:", err);
      }
    }
  };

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

  const keyframes = (session.keyframes || []) as unknown as Keyframe[];

  const displayMeasurements: ScaledMeasurements = localMeasurements ||
    (session.scaledMeasurements as ScaledMeasurements | undefined) || {
      walls: [],
      floorAreaRangeM2: { min: 0, max: 0 },
      ceilingHeight: "standard",
      layoutType: "rectangular",
    };

  // Helper to fetch image as base64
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

  // Generate makeovers for each keyframe (preserving original angles)
  const handleGenerateMakeovers = async (): Promise<void> => {
    if (!selectedStyle || !sessionIdParam || keyframes.length === 0) return;

    setIsGenerating(true);
    const styleName = STYLES.find((s) => s.id === selectedStyle)?.name || selectedStyle;

    try {
      // Step 1: Generate Room Concept
      setGenerationStatus("Creating room design concept...");
      console.log("[Results] Generating room concept...");

      // Get reference image from first keyframe
      let referenceImage: string | undefined;
      const firstKeyframe = keyframes[0];
      if (firstKeyframe.imageData) {
        referenceImage = firstKeyframe.imageData;
      } else if (firstKeyframe.imageUrl) {
        referenceImage = await fetchImageAsBase64(firstKeyframe.imageUrl);
      }

      const conceptResponse = await fetch("/api/generate-room-concept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          style: styleName,
          measurements: displayMeasurements,
          roomState: session?.roomState,
          referenceImage,
        }),
      });

      const conceptData = await conceptResponse.json();
      if (!conceptData.roomConcept) {
        throw new Error(conceptData.error || "Failed to generate room concept");
      }

      const roomConcept: RoomConcept = conceptData.roomConcept;
      console.log("[Results] Room concept generated:", roomConcept.furniture.length, "furniture pieces");

      // Store concept in session
      await setRoomConceptMutation({
        id: sessionIdParam as Id<"sessions">,
        roomConcept,
      });

      // Step 2: Start generation
      await startGeneration({
        id: sessionIdParam as Id<"sessions">,
        style: selectedStyle,
        totalKeyframes: keyframes.length,
      });

      // Step 3: Generate makeover for each keyframe (preserving original camera angle)
      // Each image is analyzed for its own room features (wood panel wall, windows, etc.)
      // Furniture placement is described relative to these features for consistency

      for (let i = 0; i < keyframes.length; i++) {
        const keyframe = keyframes[i];
        setGenerationStatus(`Transforming photo ${i + 1} of ${keyframes.length}...`);

        try {
          // Get image data for this keyframe
          let imageBase64: string | undefined;
          if (keyframe.imageData) {
            imageBase64 = keyframe.imageData;
          } else if (keyframe.imageUrl) {
            imageBase64 = await fetchImageAsBase64(keyframe.imageUrl);
          }

          if (!imageBase64) {
            console.warn(`[Results] No image available for keyframe ${i}, skipping`);
            continue;
          }

          // Retry wrapper for transient failures
          let data = null;
          let lastError = null;
          const maxClientRetries = 2;
          
          for (let attempt = 1; attempt <= maxClientRetries; attempt++) {
            try {
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 120000); // 2min timeout
              
              const response = await fetch("/api/generate-makeover-v2", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  imageBase64,
                  roomConcept,
                  style: styleName,
                }),
                signal: controller.signal,
              });
              
              clearTimeout(timeoutId);
              data = await response.json();
              
              if (data.error && attempt < maxClientRetries) {
                console.warn(`[Results] Makeover ${i + 1} attempt ${attempt} failed: ${data.error}, retrying...`);
                await new Promise(r => setTimeout(r, 2000 * attempt));
                continue;
              }
              break;
            } catch (fetchErr) {
              lastError = fetchErr;
              if (attempt < maxClientRetries) {
                console.warn(`[Results] Makeover ${i + 1} attempt ${attempt} network error, retrying...`);
                await new Promise(r => setTimeout(r, 2000 * attempt));
              }
            }
          }

          if (data?.imageBase64) {
            console.log(`[Results] Uploading makeover ${i + 1} to storage...`);
            const storageId = await uploadImage(data.imageBase64);

            await addMakeoverImage({
              id: sessionIdParam as Id<"sessions">,
              keyframeIndex: i,
              storageId: storageId as Id<"_storage">,
            });
            console.log(`[Results] Makeover ${i + 1} saved`);
          } else {
            console.error(`Failed to generate makeover ${i + 1}:`, data?.textResponse || data?.error || lastError);
          }
        } catch (err) {
          console.error(`Error generating makeover ${i + 1}:`, err);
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
          <RoomSketch
              measurements={displayMeasurements}
              onUpdate={handleMeasurementsUpdate}
              editable={!isGenerating}
            />

          <div className="rounded-xl bg-white p-4 shadow-lg dark:bg-zinc-800">
            <h3 className="mb-3 text-lg font-semibold text-zinc-900 dark:text-white">
              Captured Photos ({keyframes.length})
            </h3>
            {keyframes.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {keyframes.map((kf, i) => {
                  const imageSrc = kf.imageUrl || (kf.imageData ? `data:image/jpeg;base64,${kf.imageData}` : null);
                  return (
                    <div
                      key={i}
                      className="relative aspect-square overflow-hidden rounded-lg ring-1 ring-zinc-200"
                    >
                      {imageSrc ? (
                        <img
                          src={imageSrc}
                          alt={`View ${i + 1}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full bg-zinc-200 flex items-center justify-center">
                          <span className="text-zinc-400 text-xs">Loading...</span>
                        </div>
                      )}
                      <span className="absolute bottom-0 left-0 right-0 bg-black/50 py-1 text-center text-xs text-white">
                        {kf.perspective}
                      </span>
                    </div>
                  );
                })}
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
            onClick={handleGenerateMakeovers}
            disabled={!selectedStyle || isGenerating || keyframes.length === 0}
            className="w-full rounded-full bg-blue-600 py-4 text-base font-semibold text-white transition-colors hover:bg-blue-700 disabled:bg-zinc-400 disabled:cursor-not-allowed shadow-lg"
          >
            {isGenerating
              ? "Generating..."
              : keyframes.length === 0
              ? "No Photos Available"
              : `Generate ${keyframes.length} Makeover${keyframes.length > 1 ? "s" : ""}`}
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
