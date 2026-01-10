"use client";

import { useState, useCallback, useRef, useEffect, useSyncExternalStore } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useConvexUpload } from "./use-convex-upload";
import {
  connectToGemini,
  disconnect,
  resetForRetry,
  sendMessage as sendGeminiMessage,
  captureFrame,
  subscribe,
  getConnectionState,
  startMicrophone as startGeminiMic,
  stopMicrophone as stopGeminiMic,
  setMicEnabled as setGeminiMicEnabled,
} from "@/lib/gemini-connection";
import type { RoomState, ScaledMeasurements, Keyframe } from "@/lib/types";

interface UseGeminiSessionReturn {
  sessionId: Id<"sessions"> | null;
  isConnected: boolean;
  isConnecting: boolean;
  error: string | null;
  transcripts: string[];
  keyframes: Keyframe[];
  roomState: RoomState | null;
  measurements: ScaledMeasurements | null;
  isMicEnabled: boolean;
  startSession: () => Promise<void>;
  connectGemini: (videoElement: HTMLVideoElement) => Promise<void>;
  resetConnection: () => void;
  sendMessage: (text: string) => void;
  captureKeyframe: (perspective: string, description?: string) => void;
  endSession: () => void;
  startMicrophone: () => Promise<void>;
  stopMicrophone: () => void;
  toggleMic: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function useGeminiSession(): UseGeminiSessionReturn {
  const [sessionId, setSessionId] = useState<Id<"sessions"> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<string[]>([]);
  const [keyframes, setKeyframes] = useState<Keyframe[]>([]);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [measurements, setMeasurements] = useState<ScaledMeasurements | null>(null);
  const [isMicEnabled, setIsMicEnabled] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  const connectionState = useSyncExternalStore(
    subscribe,
    getConnectionState,
    getConnectionState
  );

  const createSession = useMutation(api.sessions.create);
  const updateRoomState = useMutation(api.sessions.updateRoomState);
  const setMeasurementsMutation = useMutation(api.sessions.setMeasurements);
  const addKeyframeMutation = useMutation(api.sessions.addKeyframe);
  const { uploadImage } = useConvexUpload();

  const startSession = useCallback(async () => {
    try {
      const id = await createSession();
      setSessionId(id);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create session");
    }
  }, [createSession]);

  const captureKeyframeHandler = useCallback(
    async (perspective: string, description?: string) => {
      if (!videoRef.current || !sessionId) return;

      let imageData = captureFrame(videoRef.current);
      if (!imageData) {
        const canvas = document.createElement("canvas");
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(videoRef.current, 0, 0);
        imageData = canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
      }

      const keyframe: Keyframe = {
        perspective: perspective as Keyframe["perspective"],
        description,
        imageData,
        capturedAt: Date.now(),
      };
      setKeyframes((prev) => [...prev, keyframe]);

      try {
        const storageId = await uploadImage(imageData);
        await addKeyframeMutation({
          id: sessionId,
          keyframe: {
            perspective,
            description,
            storageId: storageId as Id<"_storage">,
            capturedAt: keyframe.capturedAt,
          },
        });
      } catch (err) {
        console.error("Failed to upload keyframe:", err);
      }
    },
    [sessionId, addKeyframeMutation, uploadImage]
  );

  const sessionIdRef = useRef(sessionId);
  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  const connectGeminiHandler = useCallback(
    async (videoElement: HTMLVideoElement) => {
      if (!sessionId) {
        setError("No session started");
        return;
      }

      videoRef.current = videoElement;

      const success = await connectToGemini(videoElement, {
        onTextResponse: (text) => {
          console.log("[useGeminiSession] onTextResponse called:", text.slice(0, 50));
          setTranscripts((prev) => {
            console.log("[useGeminiSession] setTranscripts prev:", prev.length);
            return [...prev, text];
          });
        },
        onCaptureKeyframe: (perspective, description) => {
          captureKeyframeHandler(perspective, description);
        },
        onRoomStateUpdate: (state) => {
          setRoomState(state);
          const currentSessionId = sessionIdRef.current;
          if (currentSessionId) {
            updateRoomState({ id: currentSessionId, roomState: state }).catch(
              console.error
            );
          }
        },
        onScaleAnchorSet: () => {},
        onMeasurementsFinalized: (m) => {
          console.log("[useGeminiSession] onMeasurementsFinalized called:", JSON.stringify(m));
          setMeasurements(m);
          const currentSessionId = sessionIdRef.current;
          if (currentSessionId) {
            setMeasurementsMutation({
              id: currentSessionId,
              measurements: m,
            }).catch(console.error);
          }
        },
        onError: (errorMsg) => {
          setError(errorMsg);
        },
      });

      if (!success) {
        console.log("[useGeminiSession] Connection was blocked or failed");
      }
    },
    [
      sessionId,
      captureKeyframeHandler,
      updateRoomState,
      setMeasurementsMutation,
    ]
  );

  const resetConnectionHandler = useCallback(() => {
    resetForRetry();
    setError(null);
  }, []);

  const sendMessageHandler = useCallback((text: string) => {
    sendGeminiMessage(text);
  }, []);

  const endSessionHandler = useCallback(() => {
    disconnect();
    setIsMicEnabled(false);
  }, []);

  const startMicrophoneHandler = useCallback(async () => {
    await startGeminiMic();
    setIsMicEnabled(true);
  }, []);

  const stopMicrophoneHandler = useCallback(() => {
    stopGeminiMic();
    setIsMicEnabled(false);
  }, []);

  const toggleMicHandler = useCallback(() => {
    if (isMicEnabled) {
      setGeminiMicEnabled(false);
      setIsMicEnabled(false);
    } else {
      setGeminiMicEnabled(true);
      setIsMicEnabled(true);
    }
  }, [isMicEnabled]);

  return {
    sessionId,
    isConnected: connectionState.isConnected,
    isConnecting: connectionState.isConnecting,
    error,
    transcripts,
    keyframes,
    roomState,
    measurements,
    isMicEnabled,
    startSession,
    connectGemini: connectGeminiHandler,
    resetConnection: resetConnectionHandler,
    sendMessage: sendMessageHandler,
    captureKeyframe: captureKeyframeHandler,
    endSession: endSessionHandler,
    startMicrophone: startMicrophoneHandler,
    stopMicrophone: stopMicrophoneHandler,
    toggleMic: toggleMicHandler,
    videoRef,
  };
}
