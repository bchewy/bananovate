"use client";

import { useRef, useEffect, useState, useCallback } from "react";

interface CameraViewProps {
  onVideoReady: (video: HTMLVideoElement) => void;
  onError: (error: string) => void;
  isActive: boolean;
}

export function CameraView({
  onVideoReady,
  onError,
  isActive,
}: CameraViewProps): React.ReactElement {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const hasCalledVideoReady = useRef(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const onVideoReadyRef = useRef(onVideoReady);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onVideoReadyRef.current = onVideoReady;
    onErrorRef.current = onError;
  }, [onVideoReady, onError]);

  const startCamera = useCallback(async () => {
    if (streamRef.current) {
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      const msg = "Camera API not available. Make sure you're using HTTPS.";
      setErrorMessage(msg);
      onErrorRef.current(msg);
      setHasPermission(false);
      return;
    }

    const tryGetCamera = async (
      facingMode: "environment" | "user"
    ): Promise<MediaStream> => {
      return navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
    };

    try {
      let stream: MediaStream;

      try {
        stream = await tryGetCamera("environment");
      } catch {
        stream = await tryGetCamera("user");
      }

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        try {
          await videoRef.current.play();
        } catch (playError) {
          console.warn("Autoplay failed, waiting for user interaction", playError);
        }

        setHasPermission(true);
        setErrorMessage(null);

        if (!hasCalledVideoReady.current) {
          hasCalledVideoReady.current = true;
          onVideoReadyRef.current(videoRef.current);
        }
      }
    } catch (err) {
      setHasPermission(false);
      let msg = "Camera error";

      if (err instanceof Error) {
        if (err.name === "NotAllowedError") {
          msg = "Camera permission denied. Please allow camera access in your browser settings.";
        } else if (err.name === "NotFoundError") {
          msg = "No camera found on this device.";
        } else if (err.name === "NotReadableError") {
          msg = "Camera is in use by another app.";
        } else if (err.name === "OverconstrainedError") {
          msg = "Camera doesn't support requested settings.";
        } else if (err.name === "SecurityError") {
          msg = "Camera access blocked. HTTPS is required on mobile devices.";
        } else {
          msg = `Camera error: ${err.message}`;
        }
      }

      setErrorMessage(msg);
      onErrorRef.current(msg);
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isActive) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [isActive, startCamera, stopCamera]);

  const handleVideoClick = async (): Promise<void> => {
    if (videoRef.current && videoRef.current.paused) {
      try {
        await videoRef.current.play();
      } catch (e) {
        console.error("Play failed:", e);
      }
    }
  };

  const handleRetry = useCallback(() => {
    setHasPermission(null);
    setErrorMessage(null);
    streamRef.current = null;
    hasCalledVideoReady.current = false;
    startCamera();
  }, [startCamera]);

  if (hasPermission === false) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-white">
        <div className="text-center p-4">
          <p className="text-lg mb-2">Camera access required</p>
          <p className="text-sm text-zinc-400 mb-4">
            {errorMessage || "Please enable camera permissions in your browser settings"}
          </p>
          <button
            onClick={handleRetry}
            className="rounded-full bg-blue-600 px-6 py-2 text-white"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-black">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={videoRef}
        className="h-full w-full object-cover"
        playsInline
        webkit-playsinline="true"
        muted
        autoPlay
        onClick={handleVideoClick}
      />
      {hasPermission === null && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900">
          <div className="text-white text-center">
            <div className="animate-pulse mb-2">Requesting camera access...</div>
            <p className="text-xs text-zinc-400">
              Tap &quot;Allow&quot; when prompted
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
