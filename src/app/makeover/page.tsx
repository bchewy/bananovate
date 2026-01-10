"use client";

import { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { BeforeAfter } from "@/components/before-after";
import { STYLES, type Keyframe } from "@/lib/types";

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

  const session = useQuery(
    api.sessions.getWithUrls,
    sessionIdParam ? { id: sessionIdParam as Id<"sessions"> } : "skip"
  );

  if (!sessionIdParam || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="animate-pulse text-zinc-500">Loading...</div>
      </div>
    );
  }

  const keyframes = (session.keyframes || []) as unknown as Keyframe[];
  const makeoverImages = (session.makeoverImages || []) as unknown as MakeoverImage[];
  const styleName =
    STYLES.find((s) => s.id === session.selectedStyle)?.name ||
    session.selectedStyle ||
    "Styled";

  if (makeoverImages.length === 0) {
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

  const currentMakeover = makeoverImages[currentIndex];
  const currentKeyframe = keyframes[currentMakeover?.keyframeIndex ?? 0];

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
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : makeoverImages.length - 1));
  };

  const handleNext = (): void => {
    setCurrentIndex((prev) => (prev < makeoverImages.length - 1 ? prev + 1 : 0));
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
          <BeforeAfter
            beforeImage={currentKeyframe.imageData}
            beforeUrl={currentKeyframe.imageUrl}
            afterImage={currentMakeover.imageData}
            afterUrl={currentMakeover.imageUrl}
            styleName={styleName}
          />

          {makeoverImages.length > 1 && (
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
            View {currentIndex + 1} of {makeoverImages.length}
            {currentKeyframe.perspective && (
              <span className="ml-2">• {currentKeyframe.perspective}</span>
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
