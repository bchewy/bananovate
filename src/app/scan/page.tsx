"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { CameraView } from "@/components/camera-view";
import { useGeminiSession } from "@/hooks/use-gemini-session";

export default function ScanPage(): React.ReactElement {
  const router = useRouter();
  const {
    sessionId,
    isConnected,
    isConnecting,
    error,
    transcripts,
    keyframes,
    measurements,
    startSession,
    connectGemini,
    resetConnection,
    sendMessage,
    captureKeyframe,
    endSession,
  } = useGeminiSession();

  const [cameraActive, setCameraActive] = useState(false);
  const [anchorInput, setAnchorInput] = useState("");
  const [showAnchorModal, setShowAnchorModal] = useState(false);
  const [scanPhase, setScanPhase] = useState<
    "init" | "scanning" | "anchor" | "finalizing"
  >("init");

  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const measurementsRef = useRef(measurements);
  measurementsRef.current = measurements;

  useEffect(() => {
    startSession();
  }, [startSession]);

  useEffect(() => {
    if (measurements) {
      router.push(`/results?session=${sessionId}`);
    }
  }, [measurements, sessionId, router]);

  const handleVideoReady = useCallback(
    (video: HTMLVideoElement) => {
      videoElementRef.current = video;

      if (sessionId) {
        connectGemini(video);
        setScanPhase("scanning");
      }
    },
    [sessionId, connectGemini]
  );

  const handleStartScan = (): void => {
    setCameraActive(true);
  };

  const handleAnchorSubmit = (): void => {
    const value = parseFloat(anchorInput);
    if (isNaN(value) || value <= 0) return;

    sendMessage(`[DOOR WIDTH: ${value} meters] Calculate and call finalize_measurements now.`);
    setShowAnchorModal(false);
    setScanPhase("finalizing");

    setTimeout(() => {
      if (!measurementsRef.current) {
        console.log("[ScanPage] Timeout waiting for measurements, prompting again");
        sendMessage("Please call finalize_measurements now with your best estimate of the room dimensions based on the door width I provided.");
      }
    }, 8000);
  };

  const handleNextWall = (): void => {
    captureKeyframe("wide", `Wall ${keyframes.length + 1}`);
    sendMessage("[USER ACTION: Captured photo and turning to next wall]");
  };

  const handleDoneScanning = (): void => {
    captureKeyframe("wide", `Final view`);
    sendMessage("[USER ACTION: Finished scanning, ready for door measurement]");
    setShowAnchorModal(true);
    setScanPhase("anchor");
  };

  const handleSkipToResults = (): void => {
    router.push(`/results?session=${sessionId}`);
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
                    <p className="text-sm text-white">Connected to Gemini</p>
                    <p className="text-xs text-zinc-400">Pan slowly around your room...</p>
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
              {scanPhase === "scanning" && (
                <>
                  <div className="flex gap-3">
                    <button
                      onClick={handleNextWall}
                      className="rounded-full bg-blue-600 px-8 py-4 text-base font-semibold text-white shadow-lg"
                    >
                      Next Wall →
                    </button>
                    <button
                      onClick={handleDoneScanning}
                      className="rounded-full bg-green-600 px-8 py-4 text-base font-semibold text-white shadow-lg"
                    >
                      Done ✓
                    </button>
                  </div>
                  {keyframes.length > 0 && (
                    <span className="text-sm text-zinc-300">{keyframes.length} photo{keyframes.length !== 1 ? 's' : ''} captured</span>
                  )}
                </>
              )}
              {scanPhase === "finalizing" && (
                <div className="text-center text-white space-y-3">
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Calculating measurements...</span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    {transcripts.length > 0
                      ? `Last response: "${transcripts[transcripts.length - 1].slice(0, 50)}..."`
                      : "Waiting for AI to process..."}
                  </p>
                  <button
                    onClick={handleSkipToResults}
                    className="rounded-full bg-zinc-700 px-6 py-2 text-sm text-white"
                  >
                    Continue to Results →
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="flex min-h-screen flex-col items-center justify-center p-4">
          <div className="text-center text-white">
            <h1 className="mb-4 text-2xl font-bold">Ready to Scan</h1>
            <p className="mb-8 text-zinc-400">
              Point your camera at the room and slowly pan across each wall
            </p>
            <button
              onClick={handleStartScan}
              disabled={!sessionId}
              className="rounded-full bg-blue-600 px-8 py-3 text-base font-medium text-white disabled:opacity-50"
            >
              {sessionId ? "Start Camera" : "Initializing..."}
            </button>
          </div>
        </div>
      )}

      {showAnchorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6">
            <h2 className="mb-2 text-xl font-bold text-zinc-900">
              Set Scale Anchor
            </h2>
            <p className="mb-4 text-sm text-zinc-500">
              Enter your door width to calibrate measurements
            </p>
            <input
              type="number"
              step="0.01"
              placeholder="Door width in meters (e.g., 0.9)"
              value={anchorInput}
              onChange={(e) => setAnchorInput(e.target.value)}
              className="mb-4 w-full rounded-lg border border-zinc-200 p-3 text-zinc-900"
            />
            <div className="flex gap-3">
              <button
                onClick={() => setShowAnchorModal(false)}
                className="flex-1 rounded-lg border border-zinc-200 py-2 text-zinc-600"
              >
                Cancel
              </button>
              <button
                onClick={handleAnchorSubmit}
                className="flex-1 rounded-lg bg-blue-600 py-2 text-white"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
