"use client";

import { Suspense, useEffect, useState, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { CameraView } from "@/components/camera-view";
import { useGeminiSession } from "@/hooks/use-gemini-session";
import { useConvexUpload } from "@/hooks/use-convex-upload";
import type { Keyframe, ScaledMeasurements } from "@/lib/types";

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

  const {
    sessionId,
    isConnected,
    isConnecting,
    error,
    transcripts,
    keyframes,
    measurements,
    isMicEnabled,
    startSession,
    connectGemini,
    resetConnection,
    endSession,
    startMicrophone,
    toggleMic,
  } = useGeminiSession();

  const [cameraActive, setCameraActive] = useState(false);
  const [micStarted, setMicStarted] = useState(false);
  const [devKeyframes, setDevKeyframes] = useState<Keyframe[]>([]);
  const [devSessionId, setDevSessionId] = useState<Id<"sessions"> | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);

  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const createSession = useMutation(api.sessions.create);
  const addKeyframeMutation = useMutation(api.sessions.addKeyframe);
  const setMeasurementsMutation = useMutation(api.sessions.setMeasurements);
  const { uploadImage } = useConvexUpload();

  useEffect(() => {
    if (isDevMode) {
      createSession().then(setDevSessionId);
    } else {
      startSession();
    }
  }, [isDevMode, createSession, startSession]);

  useEffect(() => {
    if (measurements && !isDevMode) {
      // Disconnect from Gemini before navigating away
      endSession();
      router.push(`/results?session=${sessionId}`);
    }
  }, [measurements, sessionId, router, endSession, isDevMode]);

  // Cleanup: disconnect from Gemini when component unmounts
  useEffect(() => {
    return () => {
      if (!isDevMode) {
        endSession();
      }
    };
  }, [endSession, isDevMode]);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !devSessionId) return;

    const fileArray = Array.from(files);
    console.log(`[DevMode] Processing ${fileArray.length} files`);

    const compressImage = (file: File, maxSize: number = 1200, quality: number = 0.7): Promise<string> => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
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
            reject(new Error("Failed to get canvas context"));
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          const base64 = dataUrl.split(",")[1];

          const sizeKB = Math.round((base64.length * 3) / 4 / 1024);
          console.log(`[DevMode] Compressed ${file.name}: ${img.width}x${img.height} → ${Math.round(width)}x${Math.round(height)}, ${sizeKB}KB`);

          resolve(base64);
        };
        img.onerror = () => reject(new Error(`Failed to load ${file.name}`));

        const reader = new FileReader();
        reader.onload = (event) => {
          img.src = event.target?.result as string;
        };
        reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
        reader.readAsDataURL(file);
      });
    };

    for (const file of fileArray) {
      try {
        console.log(`[DevMode] Processing file: ${file.name} (${Math.round(file.size / 1024)}KB)`);
        const base64 = await compressImage(file);

        console.log(`[DevMode] Uploading to storage: ${file.name}`);
        const storageId = await uploadImage(base64);
        console.log(`[DevMode] Uploaded with storageId: ${storageId}`);

        const keyframe: Keyframe = {
          perspective: "wide",
          description: file.name,
          imageData: base64,
          storageId,
          capturedAt: Date.now(),
        };

        setDevKeyframes((prev) => {
          console.log(`[DevMode] Adding keyframe, prev count: ${prev.length}`);
          return [...prev, keyframe];
        });

        await addKeyframeMutation({
          id: devSessionId,
          keyframe: {
            perspective: "wide",
            description: file.name,
            storageId: storageId as Id<"_storage">,
            capturedAt: keyframe.capturedAt,
          },
        });
        console.log(`[DevMode] Saved keyframe for: ${file.name}`);
      } catch (err) {
        console.error(`[DevMode] Error processing ${file.name}:`, err);
      }
    }

    e.target.value = "";
  }, [devSessionId, addKeyframeMutation, uploadImage]);

  const handleDevContinue = async (): Promise<void> => {
    if (!devSessionId || devKeyframes.length === 0) return;

    setIsAnalyzing(true);
    setAnalysisResult(null);

    try {
      const response = await fetch("/api/analyze-room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          images: devKeyframes.map((kf) => kf.imageData),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to analyze room");
      }

      const { measurements, analysis } = await response.json();
      console.log("[DevMode] Room analysis:", analysis);
      setAnalysisResult(analysis);

      await setMeasurementsMutation({
        id: devSessionId,
        measurements: measurements || FALLBACK_MEASUREMENTS,
      });

      router.push(`/results?session=${devSessionId}`);
    } catch (err) {
      console.error("[DevMode] Analysis failed, using fallback:", err);
      await setMeasurementsMutation({
        id: devSessionId,
        measurements: FALLBACK_MEASUREMENTS,
      });
      router.push(`/results?session=${devSessionId}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRemoveKeyframe = (index: number): void => {
    setDevKeyframes((prev) => prev.filter((_, i) => i !== index));
  };

  const handleVideoReady = useCallback(
    (video: HTMLVideoElement) => {
      videoElementRef.current = video;

      if (sessionId) {
        connectGemini(video);
      }
    },
    [sessionId, connectGemini]
  );

  const handleStartScan = (): void => {
    setCameraActive(true);
  };

  const handleContinueToResults = (): void => {
    endSession();
    router.push(`/results?session=${sessionId}`);
  };

  const handleMicToggle = async (): Promise<void> => {
    if (!micStarted) {
      await startMicrophone();
      setMicStarted(true);
    } else {
      toggleMic();
    }
  };

  const handleCameraError = useCallback((errorMsg: string) => {
    console.error("Camera error:", errorMsg);
  }, []);

  const handleRetryConnection = (): void => {
    if (videoElementRef.current && sessionId) {
      resetConnection();
      connectGemini(videoElementRef.current);
    }
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-900 p-4">
        <div className="text-center text-white">
          <p className="text-lg mb-4">Error: {error}</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={handleRetryConnection}
              className="rounded-full bg-blue-600 px-6 py-2 text-white"
            >
              Retry Connection
            </button>
            <button
              onClick={() => router.push("/")}
              className="rounded-full bg-zinc-700 px-6 py-2 text-white"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-black">
      {cameraActive ? (
        <>
          <CameraView
            onVideoReady={handleVideoReady}
            onError={handleCameraError}
            isActive={cameraActive}
          />

          <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent p-4">
            <div className="flex items-center justify-between">
              <button
                onClick={() => {
                  endSession();
                  router.push("/");
                }}
                className="rounded-full bg-white/20 px-4 py-2 text-sm text-white backdrop-blur-sm"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                {isConnecting && (
                  <span className="text-sm text-yellow-400">Connecting...</span>
                )}
                {isConnected && (
                  <span className="flex items-center gap-1 text-sm text-green-400">
                    <span className="h-2 w-2 rounded-full bg-green-400" />
                    Live
                  </span>
                )}
                {!isConnecting && !isConnected && (
                  <button
                    onClick={handleRetryConnection}
                    className="text-sm text-red-400 underline"
                  >
                    Disconnected - Tap to retry
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4">
            {keyframes.length > 0 && (
              <div className="mb-4 flex gap-2 overflow-x-auto pb-2">
                {keyframes.map((kf, i) => (
                  <div
                    key={i}
                    className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg"
                  >
                    <img
                      src={`data:image/jpeg;base64,${kf.imageData}`}
                      alt={`Keyframe ${i + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-0 left-0 right-0 bg-black/50 text-center text-xs text-white">
                      {kf.perspective}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="mb-4 min-h-[80px] rounded-lg bg-black/60 p-4 backdrop-blur-sm border border-white/20">
              {transcripts.length > 0 ? (
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center">
                    <span className="text-white text-xs">AI</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-white text-base leading-relaxed">
                      {transcripts[transcripts.length - 1]}
                    </p>
                    <p className="text-zinc-500 text-xs mt-1">
                      {transcripts.length} message{transcripts.length !== 1 ? "s" : ""} received
                    </p>
                  </div>
                </div>
              ) : isConnected ? (
                <div className="flex items-center gap-3 text-zinc-400">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-green-600 flex items-center justify-center">
                    <span className="text-white text-xs">AI</span>
                  </div>
                  <div>
                    <p className="text-sm text-white">AI is analyzing...</p>
                    <p className="text-xs text-zinc-400">Pan slowly - AI will capture walls automatically</p>
                  </div>
                </div>
              ) : isConnecting ? (
                <div className="flex items-center gap-3 text-zinc-400">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-yellow-600 flex items-center justify-center animate-pulse">
                    <span className="text-white text-xs">AI</span>
                  </div>
                  <p className="text-sm">Connecting to AI assistant...</p>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-zinc-400">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-zinc-700 flex items-center justify-center animate-pulse">
                    <span className="text-white text-xs">AI</span>
                  </div>
                  <p className="text-sm">Waiting for connection...</p>
                </div>
              )}
            </div>

            <div className="flex flex-col items-center gap-3">
              <button
                onClick={handleMicToggle}
                disabled={!isConnected}
                className={`w-16 h-16 rounded-full flex items-center justify-center transition-all ${
                  isMicEnabled
                    ? "bg-red-500 animate-pulse"
                    : "bg-blue-600 hover:bg-blue-700"
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="w-8 h-8 text-white"
                >
                  {isMicEnabled ? (
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z"
                    />
                  ) : (
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z"
                    />
                  )}
                </svg>
              </button>
              <p className="text-sm text-zinc-400">
                {isMicEnabled ? "Tap to mute" : "Tap to talk"}
              </p>

              {keyframes.length > 0 && (
                <p className="text-sm text-zinc-300">
                  {keyframes.length} wall{keyframes.length !== 1 ? "s" : ""} captured
                  {keyframes.length >= 4 && " - Processing..."}
                </p>
              )}
              {keyframes.length >= 2 && (
                <button
                  onClick={handleContinueToResults}
                  className="rounded-full bg-zinc-700 px-6 py-2 text-sm text-white hover:bg-zinc-600 transition-colors"
                >
                  Continue to Results →
                </button>
              )}
            </div>
          </div>
        </>
      ) : isDevMode ? (
        <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-zinc-900">
          <div className="text-center text-white max-w-md w-full">
            <div className="mb-4 px-3 py-1 bg-yellow-500/20 text-yellow-400 text-xs font-mono rounded-full inline-block">
              DEV MODE
            </div>
            <h1 className="mb-4 text-2xl font-bold">Upload Room Photos</h1>
            <p className="mb-6 text-zinc-400">
              Upload photos of your room to test the makeover flow without live scanning.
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
              disabled={!devSessionId}
              className="w-full mb-4 rounded-xl border-2 border-dashed border-zinc-600 p-8 text-zinc-400 hover:border-blue-500 hover:text-blue-400 transition-colors disabled:opacity-50"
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
              {devSessionId ? "Click to upload photos" : "Initializing..."}
            </button>

            {devKeyframes.length > 0 && (
              <div className="mb-6">
                <p className="text-sm text-zinc-400 mb-3">
                  {devKeyframes.length} photo{devKeyframes.length !== 1 ? "s" : ""} uploaded
                </p>
                <div className="flex gap-2 overflow-x-auto pb-2 justify-center flex-wrap">
                  {devKeyframes.map((kf, i) => (
                    <div
                      key={i}
                      className="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg group"
                    >
                      <img
                        src={`data:image/jpeg;base64,${kf.imageData}`}
                        alt={`Photo ${i + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        onClick={() => handleRemoveKeyframe(i)}
                        className="absolute top-1 right-1 w-5 h-5 bg-red-500 rounded-full text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={handleDevContinue}
              disabled={devKeyframes.length === 0 || isAnalyzing}
              className="w-full rounded-full bg-blue-600 px-8 py-3 text-base font-medium text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
            >
              {isAnalyzing ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Analyzing room dimensions...
                </span>
              ) : (
                "Analyze & Continue →"
              )}
            </button>

            <p className="mt-6 text-xs text-zinc-500">
              AI will estimate room size from corners, doors & objects
            </p>
          </div>
        </div>
      ) : (
        <div className="flex min-h-screen flex-col items-center justify-center p-4">
          <div className="text-center text-white max-w-sm">
            <h1 className="mb-4 text-2xl font-bold">Voice-Guided Room Scan</h1>
            <p className="mb-2 text-zinc-400">
              AI will speak to guide you through scanning your room.
            </p>
            <p className="mb-8 text-sm text-zinc-500">
              Tap the mic button to talk back and give instructions.
            </p>
            <button
              onClick={handleStartScan}
              disabled={!sessionId}
              className="rounded-full bg-blue-600 px-8 py-3 text-base font-medium text-white disabled:opacity-50"
            >
              {sessionId ? "Start Voice Scan" : "Initializing..."}
            </button>
            <p className="mt-6 text-xs text-zinc-600">
              <a href="/scan?dev=true" className="underline hover:text-zinc-400">
                Dev mode: Upload photos instead
              </a>
            </p>
          </div>
        </div>
      )}
    </div>
  );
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
