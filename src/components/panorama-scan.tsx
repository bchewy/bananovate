"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { GoogleGenAI, Modality } from "@google/genai";

interface PanoramaScanProps {
  onComplete: (panoramaBase64: string, photos: string[]) => void;
  onCancel: () => void;
}

type ScanPhase = "instructions" | "countdown" | "scanning" | "processing";

const CAPTURE_COUNT = 8;

async function stitchPanorama(photos: string[]): Promise<string> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  const images = await Promise.all(
    photos.map((base64) => {
      return new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = `data:image/jpeg;base64,${base64}`;
      });
    })
  );

  const singleWidth = images[0].width;
  const singleHeight = images[0].height;
  const overlap = Math.floor(singleWidth * 0.3);
  const effectiveWidth = singleWidth - overlap;

  canvas.width = effectiveWidth * photos.length + overlap;
  canvas.height = singleHeight;

  images.forEach((img, i) => {
    const x = i * effectiveWidth;
    ctx.drawImage(img, x, 0);
  });

  return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
}

function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
}

// Singlish system prompt for AUDIO/VOICE mode - Gemini analyzes images sent with each message
const SINGLISH_AUDIO_PROMPT = `You are a Singaporean room scanning guide speaking in Singlish. The user will send you IMAGES of their room - you must describe what you see in each image!

VOICE STYLE:
- Singlish: lah, leh, lor, ah, sia, wah, shiok, steady, aiyah, can can
- Short, natural, encouraging

EACH MESSAGE you receive will have an IMAGE attached. You MUST:
1. LOOK at the image and describe what you ACTUALLY see (furniture, walls, windows, colors)
2. Say "CAPTURE" if the image shows a clear, good view of part of the room
3. Guide: "turn right lah", "keep going", "nice angle!"
4. After each capture, tell them to rotate for the next shot

CRITICAL:
- DESCRIBE THE ACTUAL IMAGE - don't make things up!
- Look for: beds, sofas, tables, windows, doors, TVs, shelves, etc.
- Need 8 captures total spaced around the room
- After 8 captures, say "COMPLETE"

The user will tell you how many photos are left - pace your captures evenly.`;

// Audio player for Gemini Live voice output (PCM 16-bit @ 24kHz)
class GeminiAudioPlayer {
  private audioContext: AudioContext | null = null;
  private nextStartTime = 0;
  private initialized = false;

  async init() {
    if (this.initialized && this.audioContext) {
      if (this.audioContext.state === "suspended") {
        await this.audioContext.resume();
      }
      return;
    }

    try {
      this.audioContext = new AudioContext({ sampleRate: 24000 });
      console.log("[Audio] AudioContext created, state:", this.audioContext.state);

      if (this.audioContext.state === "suspended") {
        await this.audioContext.resume();
        console.log("[Audio] AudioContext resumed, state:", this.audioContext.state);
      }
      this.initialized = true;
    } catch (err) {
      console.error("[Audio] Failed to create AudioContext:", err);
    }
  }

  async playChunk(base64Audio: string) {
    try {
      await this.init();
      if (!this.audioContext) {
        console.error("[Audio] No AudioContext available");
        return;
      }

      // Decode base64 to binary
      const binaryString = atob(base64Audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Convert PCM 16-bit to Float32
      const pcmData = new Int16Array(bytes.buffer);
      const floatData = new Float32Array(pcmData.length);
      for (let i = 0; i < pcmData.length; i++) {
        floatData[i] = pcmData[i] / 32768.0;
      }

      // Create and play audio buffer
      const audioBuffer = this.audioContext.createBuffer(1, floatData.length, 24000);
      audioBuffer.getChannelData(0).set(floatData);

      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioContext.destination);

      const now = this.audioContext.currentTime;
      const startTime = Math.max(now, this.nextStartTime);
      source.start(startTime);
      this.nextStartTime = startTime + audioBuffer.duration;
    } catch (err) {
      console.error("[Audio] Failed to play chunk:", err);
    }
  }

  stop() {
    this.nextStartTime = 0;
  }
}

export function PanoramaScan({ onComplete, onCancel }: PanoramaScanProps): React.ReactElement {
  const [phase, setPhase] = useState<ScanPhase>("instructions");
  const [countdownValue, setCountdownValue] = useState(3);
  const [capturedPhotos, setCapturedPhotos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aiGuidance, setAiGuidance] = useState<string>("Get ready...");
  const [scanProgress, setScanProgress] = useState(0);
  const [useGeminiLive] = useState(true);
  const [singlishMode, setSinglishMode] = useState(false);

  const isMobile = isMobileDevice();

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const photosRef = useRef<string[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const isFinishingRef = useRef(false);
  const geminiSessionRef = useRef<ReturnType<typeof createGeminiSession> | null>(null);
  const frameIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const singlishModeRef = useRef(singlishMode);
  const audioPlayerRef = useRef<GeminiAudioPlayer | null>(null);

  useEffect(() => {
    singlishModeRef.current = singlishMode;
  }, [singlishMode]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (frameIntervalRef.current) {
      clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
  }, []);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return null;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);

    const base64 = canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
    return base64;
  }, []);

  const captureFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return null;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Capture smaller frame for Gemini Live (faster transmission)
    const maxSize = 512;
    const scale = Math.min(maxSize / video.videoWidth, maxSize / video.videoHeight);
    canvas.width = video.videoWidth * scale;
    canvas.height = video.videoHeight * scale;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", 0.6).split(",")[1];
  }, []);

  const finishScan = useCallback(async () => {
    if (isFinishingRef.current) return;
    isFinishingRef.current = true;

    // Close Gemini session
    if (geminiSessionRef.current) {
      geminiSessionRef.current.close();
      geminiSessionRef.current = null;
    }

    setPhase("processing");
    stopCamera();

    if (photosRef.current.length < 3) {
      setError("Not enough photos captured. Please try again.");
      setPhase("instructions");
      isFinishingRef.current = false;
      return;
    }

    try {
      const panorama = await stitchPanorama(photosRef.current);
      onComplete(panorama, photosRef.current);
    } catch (err) {
      console.error("Panorama stitching failed:", err);
      setError("Failed to create panorama. Please try again.");
      setPhase("instructions");
    }
    isFinishingRef.current = false;
  }, [onComplete, stopCamera]);

  const startCamera = useCallback(async () => {
    try {
      let stream: MediaStream | null = null;

      const constraints = [
        { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        { video: { width: { ideal: 1280 }, height: { ideal: 720 } } },
        { video: true },
      ];

      for (const constraint of constraints) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraint);
          break;
        } catch {
          // Try next constraint
        }
      }

      if (!stream) {
        throw new Error("Could not access any camera");
      }

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        await new Promise<void>((resolve, reject) => {
          const video = videoRef.current!;
          const timeout = setTimeout(() => reject(new Error("Video load timeout")), 5000);

          video.onloadedmetadata = () => {
            clearTimeout(timeout);
            video.play().then(resolve).catch(reject);
          };
          video.onerror = () => {
            clearTimeout(timeout);
            reject(new Error("Video error"));
          };
        });

        return true;
      }
      return false;
    } catch (err) {
      console.error("[Camera] Error:", err);
      setError("Could not access camera. Please grant permission and try again.");
      return false;
    }
  }, []);

  // Create Gemini Live session for room scanning guidance
  function createGeminiSession(
    onGuidance: (text: string) => void,
    onCapture: () => void,
    onProgress: (percent: number) => void,
    onComplete: () => void,
    useSinglish: boolean,
    audioPlayer: GeminiAudioPlayer | null,
    onAudioReceived?: () => void,  // Called when any audio is received (to prevent timeout)
    getFrame?: () => string | null,  // Function to get current camera frame
    onConnected?: () => void  // Called when WebSocket connection is established
  ) {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_AI_API_KEY;
    if (!apiKey) {
      console.error("NEXT_PUBLIC_GOOGLE_AI_API_KEY not set");
      return null;
    }

    const ai = new GoogleGenAI({ apiKey });
    let session: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    let isConnected = false;
    let captureCount = 0;
    let transcriptBuffer = "";  // Buffer for accumulating transcription text
    let textBuffer = "";  // Buffer for accumulating text responses

    const baseSystemPrompt = `You are an interactive room scanning coach. Your job is to guide a user to capture 8 photos covering their entire room for a 360° panorama.

IMPORTANT: Give SPECIFIC, ACTIONABLE feedback based on what you SEE in the camera feed.

Your responsibilities:
1. DESCRIBE what you see: "I see a window" / "Nice couch!" / "There's a door"
2. GUIDE precisely: "Turn right to show me more of that wall" / "Tilt up slightly, I can't see the ceiling"
3. CAPTURE at good moments: Output [CAPTURE] when you see a clear, distinct view
4. COACH the technique: "Slow down!" / "Hold steady" / "Too blurry, pause a moment"
5. TRACK coverage: Remember what you've seen and ask for missing areas

Example flow:
- "I see your living room window. [CAPTURE] Great! Now turn right slowly..."
- "There's a couch - nice space! Keep turning to show me the wall..."
- "I see a door. [CAPTURE] What's on the other side of the room?"
- "Slow down! The image is blurry. Hold still... [CAPTURE] Perfect!"
- "I think I've seen this wall before - we're almost done!"
- "Excellent! I've captured your whole room. [COMPLETE]"

Rules:
- Be CONVERSATIONAL and SPECIFIC about what you see
- Keep responses SHORT (1-2 sentences max)
- Name furniture, windows, doors, art you notice
- If image is dark/blurry, tell them to adjust
- Capture 8 evenly-spaced photos around the room
- Say [CAPTURE] when taking a photo, [COMPLETE] when done
- Be encouraging and friendly!`;

    // Use different prompts for audio vs text mode
    const systemPrompt = useSinglish
      ? SINGLISH_AUDIO_PROMPT  // Audio mode: Gemini speaks, says "capture" verbally
      : baseSystemPrompt;      // Text mode: Gemini outputs [CAPTURE] tokens

    const connect = async () => {
      try {
        // Initialize audio player if using Singlish mode
        if (useSinglish && audioPlayer) {
          await audioPlayer.init();
        }

        // Use native audio model - it supports video/image input + audio output via sendRealtimeInput
        const modelName = "gemini-2.5-flash-native-audio-preview-12-2025";
        console.log("[Gemini Live] Connecting with model:", modelName, "singlish:", useSinglish);

        session = await ai.live.connect({
          model: modelName,
          callbacks: {
            onopen: () => {
              console.log("[Gemini Live] Connected" + (useSinglish ? " with Singlish voice" : ""));
              isConnected = true;
              if (onConnected) {
                onConnected();
              }
            },
            onclose: (event: CloseEvent) => {
              console.log("[Gemini Live] Connection closed - code:", event.code, "reason:", event.reason);
              isConnected = false;
            },
            onmessage: (message) => {
              // Log raw message structure for debugging (excluding audio data)
              const msgSummary = {
                hasModelTurn: !!message.serverContent?.modelTurn,
                hasTranscription: !!message.serverContent?.outputTranscription,
                turnComplete: message.serverContent?.turnComplete,
                partsCount: message.serverContent?.modelTurn?.parts?.length || 0,
              };
              if (msgSummary.hasTranscription || msgSummary.turnComplete) {
                console.log("[Gemini Response]", msgSummary);
              }

              // Handle audio output and transcription for Singlish mode
              if (useSinglish) {
                // Play audio chunks (no logging - too spammy)
                const parts = message.serverContent?.modelTurn?.parts;
                if (parts) {
                  for (const part of parts) {
                    if (part.inlineData?.data) {
                      if (audioPlayer) {
                        audioPlayer.playChunk(part.inlineData.data);
                      }
                      if (onAudioReceived) {
                        onAudioReceived();
                      }
                    }
                  }
                }

                // Accumulate transcription text (comes in word-by-word)
                const transcription = message.serverContent?.outputTranscription?.text;
                if (transcription) {
                  transcriptBuffer += transcription;
                  console.log("[Gemini Transcription] Word:", transcription, "| Buffer:", transcriptBuffer.slice(-50));
                  // Show subtitles progressively as they come in
                  const subtitleText = transcriptBuffer
                    .replace(/\[?capture\]?/gi, "")
                    .replace(/\[?complete\]?/gi, "")
                    .trim();
                  if (subtitleText) {
                    onGuidance(subtitleText);
                  }
                }

                // Process commands when turn is complete
                const turnComplete = message.serverContent?.turnComplete;
                if (turnComplete && transcriptBuffer) {
                  console.log("[Gemini] Complete transcription:", transcriptBuffer);
                  const text = transcriptBuffer.toLowerCase();

                  // Count how many times "capture" appears in this turn
                  const captureMatches = text.match(/capture/g);
                  if (captureMatches) {
                    for (let i = 0; i < captureMatches.length; i++) {
                      if (captureCount < CAPTURE_COUNT) {
                        captureCount++;
                        onCapture();
                        onProgress((captureCount / CAPTURE_COUNT) * 100);
                      }
                    }
                  }

                  if (text.includes("complete") || captureCount >= CAPTURE_COUNT) {
                    onComplete();
                    transcriptBuffer = "";
                    return;
                  }

                  // Clear buffer for next turn
                  transcriptBuffer = "";

                  // Gemini Live is turn-based - send text to trigger next response
                  // (video context comes from continuous sendRealtimeInput stream)
                  // NOTE: inlineData in subsequent turns causes error 1008, so we only use text here
                  if (session && captureCount < CAPTURE_COUNT) {
                    setTimeout(() => {
                      if (session) {
                        const remaining = CAPTURE_COUNT - captureCount;
                        const prompt = `${remaining} left. What's next?`;
                        console.log("[Gemini Request] Sending follow-up (text only, video via stream):", prompt);
                        session.sendClientContent({
                          turns: [{
                            role: "user",
                            parts: [{ text: prompt }]
                          }],
                          turnComplete: true,
                        });
                      }
                    }, 50);
                  }
                }
              }

              // Handle text responses from Gemini (non-Singlish mode)
              if (!useSinglish && message.serverContent?.modelTurn?.parts) {
                for (const part of message.serverContent.modelTurn.parts) {
                  if (part.text) {
                    textBuffer += part.text;
                  }
                }
              }

              // Process buffered text when turn is complete (non-Singlish mode)
              if (!useSinglish && message.serverContent?.turnComplete && textBuffer) {
                console.log("[Gemini] Complete text:", textBuffer);
                const text = textBuffer.toLowerCase();

                // Count how many [capture] commands in this turn
                const captureMatches = text.match(/\[capture\]/g);
                if (captureMatches) {
                  for (let i = 0; i < captureMatches.length; i++) {
                    if (captureCount < CAPTURE_COUNT) {
                      captureCount++;
                      onCapture();
                      onProgress((captureCount / CAPTURE_COUNT) * 100);
                    }
                  }
                }

                if (text.includes("[complete]") || captureCount >= CAPTURE_COUNT) {
                  onComplete();
                  textBuffer = "";
                  return;
                }

                // Extract guidance text (remove commands)
                const guidanceText = textBuffer
                  .replace(/\[capture\]/gi, "")
                  .replace(/\[complete\]/gi, "")
                  .trim();

                if (guidanceText) {
                  onGuidance(guidanceText);
                }

                textBuffer = "";

                // Send follow-up to keep conversation going (minimal prompt for speed)
                if (session && captureCount < CAPTURE_COUNT) {
                  const remaining = CAPTURE_COUNT - captureCount;
                  session.sendClientContent({
                    turns: [{
                      role: "user",
                      parts: [{ text: `${remaining} left. Next?` }]
                    }],
                    turnComplete: true,
                  });
                }
              }
            },
            onerror: (error: ErrorEvent) => {
              console.error("[Gemini Live] Error:", error.message || error);
            },
          },
          config: {
            responseModalities: useSinglish ? [Modality.AUDIO] : [Modality.TEXT],
            ...(useSinglish && {
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: "Kore",
                  },
                },
              },
              outputAudioTranscription: {},
            }),
            systemInstruction: {
              parts: [{ text: systemPrompt }]
            },
          },
        });

      } catch (err) {
        console.error("[Gemini Live] Connection failed:", err);
        return null;
      }
    };

    let frameCount = 0;
    let skipStreamingUntil = 0; // Prevents duplicate frame sends after sendClientContent

    // Send frame WITH text turn using inlineData (not separate sendRealtimeInput)
    const sendFrameWithText = (frameBase64: string, text: string) => {
      if (!session || !isConnected) {
        console.log("[Gemini Live] Cannot send - session:", !!session, "connected:", isConnected);
        return;
      }

      try {
        frameCount++;
        // Skip streaming for 300ms after sending via sendClientContent to avoid redundancy
        skipStreamingUntil = Date.now() + 300;
        console.log("[Gemini Request] Sending turn #" + frameCount + " with image (" + frameBase64.length + " bytes)");
        console.log("[Gemini Request] Text:", text);

        session.sendClientContent({
          turns: [{
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: frameBase64,
                }
              },
              { text }
            ]
          }],
          turnComplete: true,
        });
      } catch (err) {
        console.error("[Gemini Live] Failed to send frame with text:", err);
      }
    };

    // Continuous video context streaming via sendRealtimeInput
    const sendFrame = (frameBase64: string) => {
      if (!session || !isConnected) return;
      // Skip if we just sent a frame via sendClientContent to avoid redundancy
      if (Date.now() < skipStreamingUntil) return;
      // Use video: for explicit video streaming
      session.sendRealtimeInput({
        video: {
          mimeType: "image/jpeg",
          data: frameBase64,
        },
      });
    };

    const sendInitialPrompt = (frameBase64?: string) => {
      if (!session || !isConnected) {
        console.log("[Gemini Live] Cannot send initial prompt - not connected");
        return;
      }

      const startMessage = useSinglish
        ? "Look at this image from my camera. What do you see? Describe it and say CAPTURE if it's a good angle for the room scan."
        : "Look at this image. What do you see? Describe it and guide me!";

      if (frameBase64) {
        sendFrameWithText(frameBase64, startMessage);
      } else {
        console.log("[Gemini Request] Initial prompt (no image):", startMessage);
        session.sendClientContent({
          turns: [{
            role: "user",
            parts: [{ text: startMessage }]
          }],
          turnComplete: true,
        });
      }
    };

    const close = () => {
      if (session) {
        session.close();
        session = null;
      }
      isConnected = false;
    };

    connect();

    return { sendFrame, sendFrameWithText, sendInitialPrompt, close, isConnected: () => isConnected };
  }

  // Start Gemini Live scanning with fallback
  const startGeminiLiveScan = useCallback(async () => {
    let geminiResponded = false;
    let fallbackStarted = false;

    const handleCapture = () => {
      geminiResponded = true;
      const photo = capturePhoto();
      if (photo) {
        photosRef.current = [...photosRef.current, photo];
        setCapturedPhotos([...photosRef.current]);

        if (navigator.vibrate) {
          navigator.vibrate(50);
        }

      }
    };

    const handleGuidance = (text: string) => {
      geminiResponded = true;
      setAiGuidance(text);
    };

    const handleProgress = (percent: number) => {
      setScanProgress(percent);
    };

    const handleComplete = () => {
      finishScan();
    };

    const startFallback = () => {
      if (fallbackStarted) return;
      fallbackStarted = true;
      console.log("[Scan] Gemini Live timeout, starting timed capture fallback");

      // Close Gemini session if it exists
      if (geminiSessionRef.current) {
        geminiSessionRef.current.close();
        geminiSessionRef.current = null;
      }

      // Clear the frame interval
      if (frameIntervalRef.current) {
        clearInterval(frameIntervalRef.current);
        frameIntervalRef.current = null;
      }

      // Start timed capture (fallback - no voice in this mode)
      setAiGuidance("Turn slowly in a circle...");
      let captureCount = 0;
      const captureInterval = 2500;

      const interval = setInterval(() => {
        const photo = capturePhoto();
        if (photo) {
          captureCount++;
          photosRef.current = [...photosRef.current, photo];
          setCapturedPhotos([...photosRef.current]);
          setScanProgress((captureCount / CAPTURE_COUNT) * 100);

          if (navigator.vibrate) {
            navigator.vibrate(50);
          }

          const guidances = [
            "Keep turning slowly...",
            "Good! Keep going...",
            "Almost halfway...",
            "Looking good!",
            "More than halfway!",
            "Keep rotating...",
            "Almost there!",
            "One more...",
          ];
          setAiGuidance(guidances[captureCount - 1] || "Keep going...");

          if (captureCount >= CAPTURE_COUNT) {
            clearInterval(interval);
            frameIntervalRef.current = null;
            setAiGuidance("Perfect! Processing...");
            setTimeout(() => finishScan(), 500);
          }
        }
      }, captureInterval);

      frameIntervalRef.current = interval;
    };

    // Initialize audio player for Singlish mode
    if (singlishModeRef.current && !audioPlayerRef.current) {
      audioPlayerRef.current = new GeminiAudioPlayer();
    }

    // Callback for when audio is received (prevents timeout)
    const handleAudioReceived = () => {
      geminiResponded = true;
    };

    geminiSessionRef.current = createGeminiSession(
      handleGuidance,
      handleCapture,
      handleProgress,
      handleComplete,
      singlishModeRef.current,
      audioPlayerRef.current,
      handleAudioReceived,
      captureFrame,
      () => {
        console.log("[Scan] Connection established");

        // Also stream frames in background for continuous context (~6 FPS)
        frameIntervalRef.current = setInterval(() => {
          const frame = captureFrame();
          if (frame && geminiSessionRef.current) {
            geminiSessionRef.current.sendFrame(frame);
          }
        }, 150);

        // Capture frame and send WITH initial prompt (key change!)
        setTimeout(() => {
          if (geminiSessionRef.current) {
            const frame = captureFrame();
            console.log("[Scan] Sending initial prompt with frame:", frame ? frame.length + " bytes" : "none");
            geminiSessionRef.current.sendInitialPrompt(frame || undefined);
          }
        }, 200);
      }
    );

    // If Gemini session failed to create, start fallback immediately
    if (!geminiSessionRef.current) {
      console.log("[Scan] Gemini session failed to create, using fallback");
      startFallback();
      return;
    }

    // Longer timeout for Gemini with images - 15 seconds
    // (image processing takes longer than text-only)
    setTimeout(() => {
      if (!geminiResponded && !fallbackStarted) {
        console.log("[Scan] Gemini Live not responding after 15s, switching to fallback");
        startFallback();
      }
    }, 15000);
  }, [capturePhoto, captureFrame, finishScan]);

  // Fallback: Time-based capture without Gemini Live (no voice in fallback mode)
  const startTimedScan = useCallback(() => {
    setAiGuidance("Turn slowly in a circle...");

    const captureInterval = 2500;
    let captureCount = 0;

    const interval = setInterval(() => {
      const photo = capturePhoto();
      if (photo) {
        captureCount++;
        photosRef.current = [...photosRef.current, photo];
        setCapturedPhotos([...photosRef.current]);
        setScanProgress((captureCount / CAPTURE_COUNT) * 100);

        if (navigator.vibrate) {
          navigator.vibrate(50);
        }

        if (captureCount < CAPTURE_COUNT) {
          const guidances = [
            "Keep turning slowly...",
            "Good! Keep going...",
            "Almost halfway...",
            "Looking good!",
            "More than halfway!",
            "Keep rotating...",
            "Almost there!",
            "One more...",
          ];
          setAiGuidance(guidances[captureCount - 1] || "Keep going...");
        }

        if (captureCount >= CAPTURE_COUNT) {
          clearInterval(interval);
          frameIntervalRef.current = null;
          setAiGuidance("Perfect! Processing...");
          setTimeout(() => finishScan(), 500);
        }
      }
    }, captureInterval);

    frameIntervalRef.current = interval;
  }, [capturePhoto, finishScan]);

  // Start scan after countdown
  const startScanAfterCountdown = useCallback(async () => {
    photosRef.current = [];
    isFinishingRef.current = false;
    setCapturedPhotos([]);
    setScanProgress(0);
    setAiGuidance("Starting...");

    // Check if Gemini Live API key is available
    const hasApiKey = !!process.env.NEXT_PUBLIC_GOOGLE_AI_API_KEY;

    if (useGeminiLive && hasApiKey) {
      startGeminiLiveScan();
    } else {
      // Fallback to timed capture
      console.log("[Scan] Using timed capture fallback");
      startTimedScan();
    }
  }, [useGeminiLive, startGeminiLiveScan, startTimedScan]);

  // Begin the scanning process
  const beginScanning = useCallback(async () => {
    // Initialize audio player on user gesture (required for mobile browsers)
    if (singlishModeRef.current) {
      if (!audioPlayerRef.current) {
        audioPlayerRef.current = new GeminiAudioPlayer();
      }
      await audioPlayerRef.current.init();
      console.log("[Scan] Audio player initialized on user gesture");
    }

    setPhase("countdown");
    setCountdownValue(3);

    // Start camera during countdown
    await startCamera();
  }, [startCamera]);

  // Countdown effect (voice comes from Gemini when scanning starts)
  useEffect(() => {
    if (phase !== "countdown") return;

    if (countdownValue > 0) {
      const timer = setTimeout(() => {
        setCountdownValue(countdownValue - 1);
      }, 1000);
      return () => clearTimeout(timer);
    } else {
      setPhase("scanning");
      startScanAfterCountdown();
    }
  }, [phase, countdownValue, startScanAfterCountdown]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      if (geminiSessionRef.current) {
        geminiSessionRef.current.close();
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.stop();
      }
    };
  }, [stopCamera]);

  // Manual capture handler
  const handleManualCapture = useCallback(() => {
    const photo = capturePhoto();
    if (photo) {
      photosRef.current = [...photosRef.current, photo];
      setCapturedPhotos([...photosRef.current]);
      setScanProgress((photosRef.current.length / CAPTURE_COUNT) * 100);

      if (navigator.vibrate) {
        navigator.vibrate(50);
      }

      if (photosRef.current.length >= CAPTURE_COUNT) {
        finishScan();
      }
    }
  }, [capturePhoto, finishScan]);

  // Instructions Phase
  if (phase === "instructions") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 bg-zinc-900 text-white">
        <div className="max-w-sm text-center">
          <div className="mb-8">
            <div className="w-24 h-24 mx-auto mb-6 rounded-full bg-blue-600/20 flex items-center justify-center">
              <svg className="w-12 h-12 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold mb-3">Scan Your Room</h1>
            <p className="text-zinc-400 mb-6">
              {isMobile
                ? "Stand in the center of your room. After the countdown, slowly rotate 360° while our AI guides you."
                : "Point your camera around the room and tap to capture photos from different angles."}
            </p>
          </div>

          <div className="space-y-4 text-left mb-8">
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-sm font-bold shrink-0">1</div>
              <p className="text-sm text-zinc-300">
                {isMobile ? "Stand in the center of the room" : "Allow camera access"}
              </p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-sm font-bold shrink-0">2</div>
              <p className="text-sm text-zinc-300">
                {isMobile ? "Hold phone at chest height, camera facing forward" : "Point camera at different parts of the room"}
              </p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-sm font-bold shrink-0">3</div>
              <p className="text-sm text-zinc-300">
                {isMobile ? "After countdown, rotate slowly - AI will guide you" : "Tap the capture button 8 times"}
              </p>
            </div>
          </div>

          {/* Singlish Mode Toggle */}
          <div className="mb-6">
            <button
              onClick={() => setSinglishMode(!singlishMode)}
              className={`w-full py-3 px-4 rounded-xl flex items-center justify-between transition-all ${
                singlishMode
                  ? "bg-gradient-to-r from-red-500/20 to-white/10 border border-red-400/30"
                  : "bg-zinc-800/50 border border-zinc-700"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-2xl">🇸🇬</span>
                <div className="text-left">
                  <p className={`text-sm font-medium ${singlishMode ? "text-white" : "text-zinc-300"}`}>
                    Singlish Mode
                  </p>
                  <p className="text-xs text-zinc-500">
                    {singlishMode ? "Voice feedback on lah!" : "Enable voice feedback"}
                  </p>
                </div>
              </div>
              <div className={`w-12 h-6 rounded-full transition-all ${
                singlishMode ? "bg-red-500" : "bg-zinc-600"
              }`}>
                <div className={`w-5 h-5 rounded-full bg-white shadow-md transition-all transform ${
                  singlishMode ? "translate-x-6" : "translate-x-0.5"
                } mt-0.5`} />
              </div>
            </button>
          </div>

          {error && (
            <p className="text-red-400 text-sm mb-4">{error}</p>
          )}

          <div>
            {isMobile ? (
              <button
                onClick={beginScanning}
                className="w-full py-4 rounded-full bg-blue-600 text-white font-semibold text-lg hover:bg-blue-700 transition-colors"
              >
                Start AI-Guided Scan
              </button>
            ) : (
              <button
                onClick={beginScanning}
                className="w-full py-4 rounded-full bg-blue-600 text-white font-semibold text-lg hover:bg-blue-700 transition-colors"
              >
                Start Manual Capture
              </button>
            )}
          </div>

          <button
            onClick={onCancel}
            className="w-full mt-3 py-3 text-zinc-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // Countdown Phase
  if (phase === "countdown") {
    return (
      <div className="fixed inset-0 bg-black">
        {/* Camera preview in background */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Countdown overlay */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-center">
            <p className="text-white/70 text-lg mb-4">Get ready to rotate slowly...</p>
            <div className="relative">
              <div
                key={countdownValue}
                className="text-white text-9xl font-bold animate-[pulse_0.5s_ease-in-out]"
              >
                {countdownValue > 0 ? countdownValue : "GO!"}
              </div>
            </div>
            <p className="text-white/50 text-sm mt-8">
              Hold your phone steady at chest height
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            stopCamera();
            setPhase("instructions");
          }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 text-white/70 hover:text-white"
        >
          Cancel
        </button>
      </div>
    );
  }

  // Scanning Phase
  if (phase === "scanning") {
    const progressPercent = scanProgress;
    const captureCount = capturedPhotos.length;

    return (
      <div className="fixed inset-0 bg-black">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        <div className="absolute inset-0 flex flex-col items-center justify-between py-8 pointer-events-none">
          {/* AI Guidance at top */}
          <div className="text-center px-4">
            <div className="bg-black/70 backdrop-blur-md rounded-2xl px-6 py-4 inline-block max-w-xs border border-white/10">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                <span className="text-green-400 text-xs font-medium uppercase tracking-wide">AI Guide</span>
              </div>
              <p className="text-white text-lg font-medium leading-snug">
                {aiGuidance}
              </p>
            </div>
            <p className="text-white/70 text-sm mt-3 drop-shadow">
              {captureCount}/{CAPTURE_COUNT} photos captured
            </p>
          </div>

          {/* Progress ring */}
          <div className="relative w-48 h-48">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="4"
              />
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="#3b82f6"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${progressPercent * 2.83} 283`}
                className="transition-all duration-300"
              />
            </svg>

            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-white text-3xl font-bold drop-shadow-lg">
                {captureCount}/{CAPTURE_COUNT}
              </span>
            </div>

            {/* Capture indicators */}
            {Array.from({ length: CAPTURE_COUNT }).map((_, i) => {
              const angle = (i * (360 / CAPTURE_COUNT) - 90) * (Math.PI / 180);
              const x = 50 + 45 * Math.cos(angle);
              const y = 50 + 45 * Math.sin(angle);
              const captured = i < captureCount;

              return (
                <div
                  key={i}
                  className={`absolute w-3 h-3 rounded-full transform -translate-x-1/2 -translate-y-1/2 transition-all duration-300 ${
                    captured ? "bg-green-400 scale-125" : "bg-white/30"
                  }`}
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                  }}
                />
              );
            })}
          </div>

          {/* Controls at bottom */}
          <div className="pointer-events-auto flex flex-col items-center gap-4">
            <button
              onClick={handleManualCapture}
              className="w-20 h-20 rounded-full bg-white border-4 border-blue-500 flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            >
              <div className="w-16 h-16 rounded-full bg-blue-500" />
            </button>
            {captureCount >= 3 && (
              <button
                onClick={finishScan}
                className="px-6 py-2 rounded-full bg-green-500 text-white font-medium"
              >
                Done ({captureCount} photos)
              </button>
            )}
            <button
              onClick={() => {
                stopCamera();
                if (geminiSessionRef.current) {
                  geminiSessionRef.current.close();
                }
                setPhase("instructions");
              }}
              className="text-white/70 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Processing Phase
  if (phase === "processing") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 bg-zinc-900 text-white">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-6 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
          <h2 className="text-xl font-semibold mb-2">Creating Panorama</h2>
          <p className="text-zinc-400">Stitching {capturedPhotos.length} photos together...</p>
        </div>
      </div>
    );
  }

  return <div />;
}
