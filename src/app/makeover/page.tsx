"use client";

import { useState, Suspense, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { BeforeAfter } from "@/components/before-after";
import { SegmentEditor, type FurnitureChange } from "@/components/segment-editor";
import { STYLES, type Keyframe, type RoomConcept, type FurnitureCategory } from "@/lib/types";

interface MakeoverImage {
  keyframeIndex: number;
  imageData?: string;
  storageId?: string;
  imageUrl?: string;
}

function MakeoverContent(): React.ReactElement {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionIdParam = searchParams.get("session");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editedImages, setEditedImages] = useState<Record<number, string>>({});
  const [fetchedImages, setFetchedImages] = useState<Record<number, string>>({});
  const [isLoadingImage, setIsLoadingImage] = useState(false);

  const session = useQuery(
    api.sessions.getWithUrls,
    sessionIdParam ? { id: sessionIdParam as Id<"sessions"> } : "skip"
  );
  const updateMakeoverImage = useMutation(api.sessions.updateMakeoverImage);
  const setRoomConcept = useMutation(api.sessions.setRoomConcept);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [regenerationStatus, setRegenerationStatus] = useState<string | null>(null);

  const makeoverImages = (session?.makeoverImages || []) as unknown as MakeoverImage[];
  const roomConcept = session?.roomConcept as RoomConcept | undefined;

  const currentMakeover = makeoverImages[currentIndex];

  // Fetch image from URL if needed
  const fetchImageFromUrl = useCallback(async (url: string): Promise<string> => {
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
  }, []);

  // Fetch image when entering edit mode or when current image changes
  useEffect(() => {
    if (!isEditMode) return;

    const currentItem = currentMakeover;
    if (!currentItem) return;

    const hasEditedImage = editedImages[currentIndex];
    const hasStoredImage = currentItem.imageData;
    const hasFetchedImage = fetchedImages[currentIndex];

    if (hasEditedImage || hasStoredImage || hasFetchedImage) return;

    // Need to fetch from URL
    if (currentItem.imageUrl) {
      setIsLoadingImage(true);
      fetchImageFromUrl(currentItem.imageUrl)
        .then((base64) => {
          setFetchedImages((prev) => ({
            ...prev,
            [currentIndex]: base64,
          }));
        })
        .catch((err) => {
          console.error("Failed to fetch image:", err);
        })
        .finally(() => {
          setIsLoadingImage(false);
        });
    }
  }, [isEditMode, currentIndex, currentMakeover, editedImages, fetchedImages, fetchImageFromUrl]);

  if (!sessionIdParam || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="animate-pulse text-zinc-500">Loading...</div>
      </div>
    );
  }

  const keyframes = (session.keyframes || []) as unknown as Keyframe[];
  const styleName =
    STYLES.find((s) => s.id === session.selectedStyle)?.name ||
    session.selectedStyle ||
    "Styled";

  const totalImages = makeoverImages.length;

  if (totalImages === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4">
        <div className="text-center">
          <div className="mb-4 animate-pulse text-zinc-500">
            {session.status === "generating"
              ? "Generating your makeovers..."
              : "No makeovers available"}
          </div>
          {session.generationProgress && (
            <p className="text-sm text-zinc-400 mb-4">
              {(session.generationProgress as { completed: number; total: number }).completed} of{" "}
              {(session.generationProgress as { completed: number; total: number }).total} complete
            </p>
          )}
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

  // Get reference keyframe
  const currentKeyframe = keyframes[currentMakeover?.keyframeIndex ?? 0];

  // Get the current image (edited > fetched > stored)
  const currentImageData = editedImages[currentIndex] || fetchedImages[currentIndex] || currentMakeover?.imageData;

  // Get current image URL for display
  const currentImageUrl = currentMakeover?.imageUrl;

  // Get current label (perspective from keyframe)
  const currentLabel = currentKeyframe?.perspective;

  if (!currentKeyframe || !currentMakeover) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4">
        <p className="text-zinc-500">Error loading makeover data</p>
        <button
          onClick={() => router.push(`/results?session=${sessionIdParam}`)}
          className="mt-4 text-blue-600 underline"
        >
          Go back to results
        </button>
      </div>
    );
  }

  const handlePrevious = (): void => {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : totalImages - 1));
    setIsEditMode(false);
  };

  const handleNext = (): void => {
    setCurrentIndex((prev) => (prev < totalImages - 1 ? prev + 1 : 0));
    setIsEditMode(false);
  };

  const handleImageUpdate = async (newImageBase64: string, furnitureChange?: FurnitureChange): Promise<void> => {
    // Update local state immediately
    setEditedImages((prev) => ({
      ...prev,
      [currentIndex]: newImageBase64,
    }));

    // Persist to database
    try {
      await updateMakeoverImage({
        id: sessionIdParam as Id<"sessions">,
        makeoverIndex: currentIndex,
        imageData: newImageBase64,
      });
    } catch (err) {
      console.error("Failed to save edited image:", err);
    }

    // If furniture was removed or replaced, update the concept and regenerate other makeovers
    if (furnitureChange && (furnitureChange.action === "removed" || furnitureChange.action === "replaced") && roomConcept) {
      console.log("[Makeover] Furniture change detected:", furnitureChange);

      // Update the RoomConcept to remove the furniture
      if (furnitureChange.furnitureId) {
        const updatedFurniture = roomConcept.furniture.filter(
          (f) => f.id !== furnitureChange.furnitureId as FurnitureCategory
        );

        const updatedConcept: RoomConcept = {
          ...roomConcept,
          furniture: updatedFurniture,
          layoutNotes: `${roomConcept.layoutNotes} (${furnitureChange.furnitureId} removed via edit)`,
        };

        try {
          // Save updated concept
          await setRoomConcept({
            id: sessionIdParam as Id<"sessions">,
            roomConcept: updatedConcept,
          });

          console.log("[Makeover] Updated room concept, removed:", furnitureChange.furnitureId);

          // Regenerate other makeovers with updated concept
          await regenerateOtherMakeovers(updatedConcept);
        } catch (err) {
          console.error("Failed to update room concept:", err);
        }
      }
    }
  };

  const regenerateOtherMakeovers = async (updatedConcept: RoomConcept): Promise<void> => {
    if (makeoverImages.length <= 1) return;

    const otherIndices = makeoverImages
      .map((_, i) => i)
      .filter((i) => i !== currentIndex);

    setIsRegenerating(true);
    setRegenerationStatus(`Regenerating ${otherIndices.length} other view${otherIndices.length > 1 ? "s" : ""}...`);

    try {
      for (let i = 0; i < otherIndices.length; i++) {
        const makeoverIndex = otherIndices[i];
        const makeover = makeoverImages[makeoverIndex];
        const keyframe = keyframes[makeover.keyframeIndex];

        setRegenerationStatus(`Regenerating view ${i + 1}/${otherIndices.length}...`);

        if (!keyframe) continue;

        // Get keyframe image
        const keyframeImageBase64 = keyframe.imageData ||
          (keyframe.imageUrl ? await fetchImageFromUrl(keyframe.imageUrl) : null);

        if (!keyframeImageBase64) continue;

        try {
          const response = await fetch("/api/generate-makeover-v2", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              imageBase64: keyframeImageBase64,
              roomConcept: updatedConcept,
              style: styleName,
            }),
          });

          const data = await response.json();

          if (data.imageBase64) {
            setEditedImages((prev) => ({
              ...prev,
              [makeoverIndex]: data.imageBase64,
            }));

            // Persist to database
            await updateMakeoverImage({
              id: sessionIdParam as Id<"sessions">,
              makeoverIndex,
              imageData: data.imageBase64,
            });
          }
        } catch (err) {
          console.error(`Failed to regenerate makeover ${makeoverIndex}:`, err);
        }
      }

      setRegenerationStatus("All views updated!");
      setTimeout(() => setRegenerationStatus(null), 3000);
    } catch (err) {
      console.error("Failed to regenerate makeovers:", err);
      setRegenerationStatus("Failed to regenerate some views");
    } finally {
      setIsRegenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
      <div className="mx-auto max-w-lg p-4">
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
            Your Makeover
          </h1>
          <p className="text-sm text-zinc-500">
            {styleName} style transformation
          </p>
        </header>

        <div className="space-y-6">
          {/* Mode toggle */}
          <div className="flex justify-center">
            <div className="inline-flex rounded-full bg-zinc-100 p-1">
              <button
                onClick={() => setIsEditMode(false)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  !isEditMode
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                View
              </button>
              <button
                onClick={() => setIsEditMode(true)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  isEditMode
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Edit
              </button>
            </div>
          </div>

          {/* Regeneration status */}
          {(isRegenerating || regenerationStatus) && (
            <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 p-4 text-center">
              {isRegenerating && (
                <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              )}
              <p className="text-sm text-blue-600 dark:text-blue-400">
                {regenerationStatus}
              </p>
            </div>
          )}

          {/* View mode: Before/After comparison */}
          {!isEditMode ? (
            <BeforeAfter
              beforeImage={currentKeyframe?.imageData}
              beforeUrl={currentKeyframe?.imageUrl}
              afterImage={currentImageData}
              afterUrl={currentImageUrl}
              styleName={styleName}
            />
          ) : isLoadingImage ? (
            <div className="aspect-[4/3] w-full flex items-center justify-center bg-zinc-100 dark:bg-zinc-800 rounded-xl">
              <div className="text-center">
                <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                <p className="text-sm text-zinc-500">Loading image...</p>
              </div>
            </div>
          ) : currentImageData ? (
            /* Edit mode: Segment Editor */
            <SegmentEditor
              key={`editor-${currentIndex}-${currentImageData.slice(0, 20)}`}
              imageBase64={currentImageData}
              styleName={styleName}
              onImageUpdate={handleImageUpdate}
              roomConcept={roomConcept}
            />
          ) : (
            <div className="aspect-[4/3] w-full flex items-center justify-center bg-zinc-100 dark:bg-zinc-800 rounded-xl">
              <p className="text-sm text-zinc-500">No image available for editing</p>
            </div>
          )}

          {totalImages > 1 && (
            <div className="flex items-center justify-between">
              <button
                onClick={handlePrevious}
                className="rounded-full bg-zinc-200 p-3 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-300"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div className="flex items-center gap-2">
                {makeoverImages.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentIndex(i)}
                    className={`h-2 w-2 rounded-full transition-colors ${
                      i === currentIndex
                        ? "bg-blue-600"
                        : "bg-zinc-300 hover:bg-zinc-400 dark:bg-zinc-600"
                    }`}
                  />
                ))}
              </div>

              <button
                onClick={handleNext}
                className="rounded-full bg-zinc-200 p-3 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-300"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          )}

          <div className="text-center text-sm text-zinc-500">
            View {currentIndex + 1} of {totalImages}
            {currentLabel && (
              <span className="ml-2">• {currentLabel}</span>
            )}
          </div>

          <button
            onClick={() => router.push(`/room-3d?session=${sessionIdParam}`)}
            className="w-full rounded-full bg-gradient-to-r from-purple-600 to-blue-600 py-4 text-base font-semibold text-white transition-all hover:from-purple-700 hover:to-blue-700 shadow-lg mb-3"
          >
            View in 3D Room
          </button>

          <div className="flex gap-3">
            <button
              onClick={() => router.push(`/results?session=${sessionIdParam}`)}
              className="flex-1 rounded-full border border-zinc-200 py-3 text-base font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300"
            >
              Try Another Style
            </button>
            <button
              onClick={() => router.push("/")}
              className="flex-1 rounded-full bg-blue-600 py-3 text-base font-medium text-white transition-colors hover:bg-blue-700"
            >
              New Room
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MakeoverPage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="animate-pulse text-zinc-500">Loading...</div>
        </div>
      }
    >
      <MakeoverContent />
    </Suspense>
  );
}
