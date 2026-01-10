"use client";

import { Suspense, useState, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "convex/react";
import dynamic from "next/dynamic";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useConvexUpload } from "@/hooks/use-convex-upload";
import type { Keyframe, ScaledMeasurements } from "@/lib/types";

const PanoramaScan = dynamic(
  () => import("@/components/panorama-scan").then((mod) => mod.PanoramaScan),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-screen items-center justify-center bg-zinc-900">
        <div className="w-12 h-12 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
      </div>
    ),
  }
);

const FALLBACK_MEASUREMENTS: ScaledMeasurements = {
  walls: [
    { id: "wall_1", lengthRangeMm: { min: 3500, max: 4000 }, confidence: "low" },
    { id: "wall_2", lengthRangeMm: { min: 3000, max: 3500 }, confidence: "low" },
    { id: "wall_3", lengthRangeMm: { min: 3500, max: 4000 }, confidence: "low" },
    { id: "wall_4", lengthRangeMm: { min: 3000, max: 3500 }, confidence: "low" },
  ],
  floorAreaRangeM2: { min: 12, max: 15 },
  ceilingHeight: "standard",
  layoutType: "rectangular",
};

function ScanPageContent(): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isDevMode = searchParams.get("dev") === "true";

  const [sessionId, setSessionId] = useState<Id<"sessions"> | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState("");
  const [devKeyframes, setDevKeyframes] = useState<Keyframe[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const createSession = useMutation(api.sessions.create);
  const addKeyframeMutation = useMutation(api.sessions.addKeyframe);
  const setMeasurementsMutation = useMutation(api.sessions.setMeasurements);
  const { uploadImage } = useConvexUpload();

  const initSession = useCallback(async () => {
    if (!sessionId) {
      const id = await createSession();
      setSessionId(id);
      return id;
    }
    return sessionId;
  }, [sessionId, createSession]);

  const handlePanoramaComplete = useCallback(
    async (panoramaBase64: string, photos: string[]) => {
      setIsProcessing(true);
      setProcessingStatus("Creating session...");

      let currentSessionId: Id<"sessions"> | null = null;

      try {
        currentSessionId = await initSession();

        setProcessingStatus("Uploading panorama...");
        const storageId = await uploadImage(panoramaBase64);

        await addKeyframeMutation({
          id: currentSessionId,
          keyframe: {
            perspective: "wide",
            description: "360° panorama scan",
            storageId: storageId as Id<"_storage">,
            capturedAt: Date.now(),
          },
        });

        setProcessingStatus("Analyzing room dimensions...");
        const response = await fetch("/api/analyze-panorama", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ panoramaBase64, photos }),
        });

        let measurements = FALLBACK_MEASUREMENTS;
        if (response.ok) {
          const data = await response.json();
          measurements = data.measurements || FALLBACK_MEASUREMENTS;
          console.log("[Scan] Room analysis:", data.analysis);
        } else {
          console.warn("[Scan] Analysis failed, using fallback measurements");
        }

        setProcessingStatus("Saving measurements...");
        await setMeasurementsMutation({ id: currentSessionId, measurements });

        router.push(`/results?session=${currentSessionId}`);
      } catch (err) {
        console.error("[Scan] Error:", err);
        setProcessingStatus("Error occurred. Redirecting...");

        if (currentSessionId) {
          try {
            await setMeasurementsMutation({
              id: currentSessionId,
              measurements: FALLBACK_MEASUREMENTS,
            });
            router.push(`/results?session=${currentSessionId}`);
          } catch (recoveryErr) {
            console.error("[Scan] Recovery failed:", recoveryErr);
            setProcessingStatus("Something went wrong. Please try again.");
            setIsProcessing(false);
          }
        } else {
          setProcessingStatus("Failed to create session. Please try again.");
          setIsProcessing(false);
        }
      }
    },
    [initSession, uploadImage, addKeyframeMutation, setMeasurementsMutation, router]
  );

  const handleCancel = useCallback(() => {
    router.push("/");
  }, [router]);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const id = await initSession();

    const compressImage = (file: File): Promise<string> => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const maxSize = 1200;
          let { width, height } = img;

          if (width > height && width > maxSize) {
            height = (height * maxSize) / width;
            width = maxSize;
          } else if (height > maxSize) {
            width = (width * maxSize) / height;
            height = maxSize;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas not supported"));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.7).split(",")[1]);
        };
        img.onerror = () => reject(new Error(`Failed to load ${file.name}`));

        const reader = new FileReader();
        reader.onload = (event) => {
          img.src = event.target?.result as string;
        };
        reader.readAsDataURL(file);
      });
    };

    for (const file of Array.from(files)) {
      try {
        const base64 = await compressImage(file);
        const storageId = await uploadImage(base64);

        const keyframe: Keyframe = {
          perspective: "wide",
          description: file.name,
          imageData: base64,
          storageId,
          capturedAt: Date.now(),
        };

        setDevKeyframes((prev) => [...prev, keyframe]);

        await addKeyframeMutation({
          id,
          keyframe: {
            perspective: "wide",
            description: file.name,
            storageId: storageId as Id<"_storage">,
            capturedAt: keyframe.capturedAt,
          },
        });
      } catch (err) {
        console.error(`Error processing ${file.name}:`, err);
      }
    }

    e.target.value = "";
  }, [initSession, uploadImage, addKeyframeMutation]);

  const handleDevContinue = async (): Promise<void> => {
    if (!sessionId || devKeyframes.length === 0) return;

    setIsAnalyzing(true);

    try {
      const response = await fetch("/api/analyze-room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          images: devKeyframes.map((kf) => kf.imageData),
        }),
      });

      let measurements = FALLBACK_MEASUREMENTS;
      if (response.ok) {
        const data = await response.json();
        measurements = data.measurements || FALLBACK_MEASUREMENTS;
      }

      await setMeasurementsMutation({ id: sessionId, measurements });
      router.push(`/results?session=${sessionId}`);
    } catch (err) {
      console.error("Analysis failed:", err);
      await setMeasurementsMutation({ id: sessionId, measurements: FALLBACK_MEASUREMENTS });
      router.push(`/results?session=${sessionId}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const isError = processingStatus.includes("wrong") || processingStatus.includes("Failed");

  if (isProcessing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 bg-zinc-900 text-white">
        <div className="text-center">
          {!isError ? (
            <div className="w-16 h-16 mx-auto mb-6 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
          ) : (
            <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-red-500/20 flex items-center justify-center">
              <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
          )}
          <h2 className="text-xl font-semibold mb-2">{isError ? "Error" : "Processing"}</h2>
          <p className="text-zinc-400">{processingStatus}</p>
          {isError && (
            <button
              onClick={() => {
                setIsProcessing(false);
                setProcessingStatus("");
              }}
              className="mt-6 px-6 py-2 rounded-full bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors"
            >
              Try Again
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isDevMode) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-zinc-900">
        <div className="text-center text-white max-w-md w-full">
          <div className="mb-4 px-3 py-1 bg-yellow-500/20 text-yellow-400 text-xs font-mono rounded-full inline-block">
            DEV MODE
          </div>
          <h1 className="mb-4 text-2xl font-bold">Upload Room Photos</h1>
          <p className="mb-6 text-zinc-400">
            Upload photos of your room to test the makeover flow.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileSelect}
            className="hidden"
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full mb-4 rounded-xl border-2 border-dashed border-zinc-600 p-8 text-zinc-400 hover:border-blue-500 hover:text-blue-400 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className="w-10 h-10 mx-auto mb-2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z"
              />
            </svg>
            Click to upload photos
          </button>

          {devKeyframes.length > 0 && (
            <div className="mb-6">
              <p className="text-sm text-zinc-400 mb-3">
                {devKeyframes.length} photo{devKeyframes.length !== 1 ? "s" : ""} uploaded
              </p>
              <div className="flex gap-2 overflow-x-auto pb-2 justify-center flex-wrap">
                {devKeyframes.map((kf, i) => (
                  <div key={i} className="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg">
                    <img
                      src={`data:image/jpeg;base64,${kf.imageData}`}
                      alt={`Photo ${i + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={handleDevContinue}
            disabled={devKeyframes.length === 0 || isAnalyzing}
            className="w-full rounded-full bg-blue-600 px-8 py-3 text-base font-medium text-white disabled:opacity-50 hover:bg-blue-700 transition-colors"
          >
            {isAnalyzing ? "Analyzing..." : "Analyze & Continue →"}
          </button>

          <button
            onClick={() => router.push("/")}
            className="w-full mt-3 py-3 text-zinc-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return <PanoramaScan onComplete={handlePanoramaComplete} onCancel={handleCancel} />;
}

export default function ScanPage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-900">
          <div className="animate-pulse text-zinc-500">Loading...</div>
        </div>
      }
    >
      <ScanPageContent />
    </Suspense>
  );
}
