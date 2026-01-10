"use client";

import { useState, useRef } from "react";
import { Room3DViewer } from "@/components/room-3d-viewer";
import type { SceneGraph } from "@/lib/scene-graph-builder";
import Link from "next/link";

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
  "Complete"
];

export default function AssetHuntingPage() {
  const [imageUrl, setImageUrl] = useState("");
  const [status, setStatus] = useState<"idle" | "processing" | "success" | "error">("idle");
  const [currentStep, setCurrentStep] = useState<ProgressStep | null>(null);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [generatedGlbUrl, setGeneratedGlbUrl] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Mock scene graph for previewing the single item in a small room
  const previewSceneGraph: SceneGraph = {
    room: { width: 3, depth: 3, height: 2.4 },
    style: "minimalist",
    layout: "layout_a",
    constraints: [],
    objects: generatedGlbUrl ? [
      {
        id: "custom_furniture",
        variant: "generated",
        material: "neutral",
        position: "center",
        customUrl: generatedGlbUrl
      }
    ] : []
  };

  const handleGenerate = async () => {
    if (!imageUrl) return;

    // Reset state
    setStatus("processing");
    setCurrentStep(null);
    setCompletedSteps([]);
    setGeneratedGlbUrl(null);

    // Create abort controller for cancellation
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

      // Check if we got a streaming response
      const contentType = response.headers.get("content-type") || "";

      if (contentType.includes("text/event-stream")) {
        // Handle streaming response
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();

        if (!reader) {
          throw new Error("Failed to read response stream");
        }

        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          // Process complete SSE messages
          const lines = buffer.split("\n\n");
          buffer = lines.pop() || ""; // Keep incomplete message in buffer

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data: ProgressStep = JSON.parse(line.slice(6));
                setCurrentStep(data);

                if (data.step && data.step > 0) {
                  setCompletedSteps(prev => {
                    const newSteps = [...prev];
                    for (let i = 1; i < data.step; i++) {
                      if (!newSteps.includes(i)) {
                        newSteps.push(i);
                      }
                    }
                    return newSteps;
                  });
                }

                if (data.status === "complete" && data.glbUrl) {
                  setGeneratedGlbUrl(data.glbUrl);
                  setStatus("success");
                } else if (data.status === "error") {
                  setStatus("error");
                }
              } catch (e) {
                console.error("Failed to parse SSE message:", e);
              }
            }
          }
        }
      } else {
        // Handle non-streaming JSON response (fallback)
        const data = await response.json();
        setGeneratedGlbUrl(data.glbUrl);
        setStatus("success");
        setCurrentStep({
          step: 8,
          status: "complete",
          message: "3D model generated successfully!",
          progress: 100
        });
      }

    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setStatus("idle");
        return;
      }
      console.error(err);
      setStatus("error");
      setCurrentStep({
        step: 0,
        status: "error",
        message: err instanceof Error ? err.message : "Failed to generate 3D model.",
        progress: 0
      });
    }
  };

  const handleCancel = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setStatus("idle");
    setCurrentStep(null);
    setCompletedSteps([]);
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 p-4 md:p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <Link href="/" className="text-sm text-blue-600 hover:underline mb-2 inline-block">&larr; Back to Home</Link>
            <h1 className="text-3xl font-bold tracking-tight">Asset Hunter</h1>
            <p className="text-zinc-600 dark:text-zinc-400">
              Transform furniture images into 3D models for your room.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Input & Pipeline */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <h2 className="text-lg font-semibold mb-4">Source Image</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Product Image URL
                  </label>
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://example.com/furniture-image.jpg"
                    disabled={status === "processing"}
                    className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm disabled:opacity-50"
                  />
                </div>

                {status === "processing" ? (
                  <button
                    onClick={handleCancel}
                    className="w-full py-3 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 transition-all shadow-lg shadow-red-500/20"
                  >
                    Cancel Generation
                  </button>
                ) : (
                  <button
                    onClick={handleGenerate}
                    disabled={!imageUrl}
                    className="w-full py-3 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-blue-500/20"
                  >
                    Generate 3D Asset
                  </button>
                )}
              </div>
            </div>

            {/* Pipeline Progress */}
            {status !== "idle" && (
              <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
                <h2 className="text-lg font-semibold mb-4">Generation Progress</h2>

                {/* Progress Bar */}
                <div className="mb-6">
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="text-zinc-600 dark:text-zinc-400">
                      {currentStep?.message || "Initializing..."}
                    </span>
                    <span className="font-mono text-zinc-500">
                      {currentStep?.progress || 0}%
                    </span>
                  </div>
                  <div className="h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ease-out ${
                        status === "error"
                          ? "bg-red-500"
                          : status === "success"
                          ? "bg-green-500"
                          : "bg-blue-500"
                      }`}
                      style={{ width: `${currentStep?.progress || 0}%` }}
                    />
                  </div>
                </div>

                {/* Step List */}
                <div className="space-y-2">
                  {STEP_LABELS.slice(0, -1).map((label, index) => {
                    const stepNum = index + 1;
                    const isCompleted = completedSteps.includes(stepNum);
                    const isCurrent = currentStep?.step === stepNum;
                    const isPending = !isCompleted && !isCurrent;

                    return (
                      <div
                        key={stepNum}
                        className={`flex items-center gap-3 p-2 rounded-lg transition-all ${
                          isCurrent
                            ? "bg-blue-50 dark:bg-blue-950/30"
                            : isCompleted
                            ? "bg-green-50 dark:bg-green-950/20"
                            : ""
                        }`}
                      >
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium ${
                          isCompleted
                            ? "bg-green-500 text-white"
                            : isCurrent
                            ? "bg-blue-500 text-white animate-pulse"
                            : "bg-zinc-200 dark:bg-zinc-700 text-zinc-500"
                        }`}>
                          {isCompleted ? (
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          ) : (
                            stepNum
                          )}
                        </div>
                        <span className={`text-sm ${
                          isPending
                            ? "text-zinc-400"
                            : isCompleted
                            ? "text-green-700 dark:text-green-400"
                            : "text-blue-700 dark:text-blue-400 font-medium"
                        }`}>
                          {label}
                        </span>
                        {isCurrent && (
                          <div className="ml-auto">
                            <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Success Message */}
                {status === "success" && (
                  <div className="mt-4 p-3 bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900 rounded-xl">
                    <div className="flex items-center gap-2 text-green-700 dark:text-green-400">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span className="font-medium">3D model ready!</span>
                    </div>
                  </div>
                )}

                {/* Error Message */}
                {status === "error" && currentStep && (
                  <div className="mt-4 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl">
                    <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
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

          {/* Right Column: 3D Preview */}
          <div className="lg:col-span-7">
            <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm h-full flex flex-col min-h-[500px]">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">3D Preview</h2>
                {status === "success" && (
                  <span className="px-2 py-1 bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 text-xs font-bold rounded">GLB READY</span>
                )}
              </div>

              <div className="flex-1 bg-zinc-100 dark:bg-zinc-950 rounded-xl overflow-hidden relative border border-zinc-200 dark:border-zinc-800">
                {generatedGlbUrl ? (
                  <Room3DViewer sceneGraph={previewSceneGraph} className="w-full h-full" />
                ) : status === "processing" ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 p-8 text-center">
                    <div className="w-20 h-20 mb-4 relative">
                      <div className="absolute inset-0 rounded-full border-4 border-zinc-200 dark:border-zinc-700" />
                      <div className="absolute inset-0 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
                      <div className="absolute inset-2 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                        <svg className="w-8 h-8 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                        </svg>
                      </div>
                    </div>
                    <p className="text-sm font-medium">Generating 3D model...</p>
                    <p className="text-xs text-zinc-500 mt-1">This may take a few seconds</p>
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 p-8 text-center">
                    <div className="w-16 h-16 mb-4 rounded-full bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                      </svg>
                    </div>
                    <p className="text-sm">3D model will be rendered here after processing</p>
                  </div>
                )}
              </div>

              {generatedGlbUrl && (
                <div className="mt-6 flex gap-3">
                  <button
                    className="flex-1 py-3 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 rounded-xl font-medium hover:opacity-90 transition-all"
                    onClick={() => alert("Asset saved to library!")}
                  >
                    Add to Scene
                  </button>
                  <a
                    href={generatedGlbUrl}
                    download="furniture.glb"
                    className="px-4 py-3 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white rounded-xl hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-all"
                    title="Download GLB"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
