import type { RoomState, ScaledMeasurements } from "./types";

const ROOM_SCAN_SYSTEM_PROMPT = `You are analyzing live video of a room to estimate dimensions. Respond based on what you SEE in the video.

DESCRIBE WHAT YOU SEE:
- "I see a white wall with a window"
- "There's a door on the left side"
- "This looks like a corner"

USER ACTIONS (respond appropriately):
- [USER ACTION: Turning to next wall] → Acknowledge and describe the new wall you see
- [USER ACTION: Finished scanning, ready for door measurement] → Confirm you're ready to calculate
- When user provides door width → Call finalize_measurements immediately

CALL capture_keyframe when you see a clear, well-lit wall view.

WHEN CALLING finalize_measurements:
- Use the door width provided by the user as your scale reference
- Estimate wall lengths based on how many door widths would fit along each wall
- ALL fields are REQUIRED - walls, floorAreaRangeM2, ceilingHeight, layoutType
- Provide YOUR OWN estimates based on what you observed, not example values
- For each wall, estimate lengthRangeMm with min/max based on your confidence
- ceilingHeight: "low" (<2.4m), "standard" (2.4-2.7m), or "high" (>2.7m)
- layoutType: "rectangular", "l-shaped", or "irregular"

Keep responses SHORT - 1-2 sentences max.`;

const ROOM_TOOLS = [
  {
    name: "capture_keyframe",
    description: "Signal to capture current frame as reference for makeover",
    parameters: {
      type: "object",
      properties: {
        perspective: {
          type: "string",
          enum: ["front", "corner", "wide", "detail"],
          description: "Type of shot captured",
        },
        description: {
          type: "string",
          description: "What this angle shows",
        },
      },
      required: ["perspective"],
    },
  },
  {
    name: "update_room_state",
    description: "Update the room geometry estimate",
    parameters: {
      type: "object",
      properties: {
        walls: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              relativeLength: { type: "number" },
              features: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    type: { type: "string", enum: ["door", "window", "opening"] },
                    relativePosition: { type: "number" },
                    relativeWidth: { type: "number" },
                  },
                },
              },
            },
          },
        },
        confidence: { type: "string", enum: ["low", "medium", "high"] },
        notes: { type: "string" },
      },
    },
  },
  {
    name: "set_scale_anchor",
    description: "Set the known measurement for scaling",
    parameters: {
      type: "object",
      properties: {
        anchorType: {
          type: "string",
          enum: ["door_width", "wall_length", "object_a4", "object_card"],
        },
        valueMm: { type: "number" },
        wallId: { type: "string" },
      },
    },
  },
  {
    name: "finalize_measurements",
    description: "Output final scaled measurements",
    parameters: {
      type: "object",
      properties: {
        walls: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              lengthRangeMm: {
                type: "object",
                properties: {
                  min: { type: "number" },
                  max: { type: "number" },
                },
              },
              confidence: { type: "string", enum: ["low", "medium", "high"] },
            },
          },
        },
        floorAreaRangeM2: {
          type: "object",
          properties: {
            min: { type: "number" },
            max: { type: "number" },
          },
        },
        ceilingHeight: { type: "string", enum: ["low", "standard", "high"] },
        layoutType: { type: "string", enum: ["rectangular", "l-shaped", "irregular"] },
      },
    },
  },
];

export interface GeminiLiveCallbacks {
  onOpen: () => void;
  onClose: (reason: string) => void;
  onError: (error: string) => void;
  onAudioData: (audioData: string) => void;
  onTextResponse: (text: string) => void;
  onCaptureKeyframe: (perspective: string, description?: string) => void;
  onRoomStateUpdate: (roomState: RoomState) => void;
  onScaleAnchorSet: (
    anchorType: string,
    valueMm: number,
    wallId?: string
  ) => void;
  onMeasurementsFinalized: (measurements: ScaledMeasurements) => void;
}

export class GeminiLiveClient {
  private ws: WebSocket | null = null;
  private frameInterval: ReturnType<typeof setInterval> | null = null;
  private callbacks: GeminiLiveCallbacks;
  private isConnecting = false;
  private hasConnected = false;
  private pendingText = "";

  constructor(callbacks: GeminiLiveCallbacks) {
    this.callbacks = callbacks;
  }

  async connect(token: string): Promise<void> {
    if (this.isConnecting || this.hasConnected) {
      console.log("[GeminiLive] Already connecting or connected, skipping");
      return;
    }

    this.isConnecting = true;
    console.log("[GeminiLive] Attempting connection...");

    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${token}`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log("[GeminiLive] WebSocket opened");
        this.isConnecting = false;
        this.hasConnected = true;
        this.sendSetup();
        this.callbacks.onOpen();
      };

      this.ws.onclose = (event) => {
        console.log("[GeminiLive] WebSocket closed:", event.code, event.reason);
        this.isConnecting = false;
        this.callbacks.onClose(`Closed: ${event.code} ${event.reason || "No reason"}`);
      };

      this.ws.onerror = (event) => {
        console.error("[GeminiLive] WebSocket error:", event);
        this.isConnecting = false;
        this.callbacks.onError("WebSocket connection failed");
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(event);
      };
    } catch (err) {
      console.error("[GeminiLive] Connection error:", err);
      this.isConnecting = false;
      this.callbacks.onError(err instanceof Error ? err.message : "Connection failed");
    }
  }

  private sendSetup(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.error("[GeminiLive] Cannot send setup - WebSocket not open");
      return;
    }

    console.log("[GeminiLive] Sending setup...");

    const setup = {
      setup: {
        model: "models/gemini-2.0-flash-exp",
        generationConfig: {
          responseModalities: ["TEXT"],
        },
        systemInstruction: {
          parts: [{ text: ROOM_SCAN_SYSTEM_PROMPT }],
        },
        tools: [{ functionDeclarations: ROOM_TOOLS }],
      },
    };

    console.log("[GeminiLive] Setup payload:", JSON.stringify(setup, null, 2));
    this.ws.send(JSON.stringify(setup));
  }

  private async handleMessage(event: MessageEvent): Promise<void> {
    try {
      let data: string;
      if (event.data instanceof Blob) {
        data = await event.data.text();
      } else {
        data = event.data;
      }

      const msg = JSON.parse(data);
      console.log("[GeminiLive] Received message keys:", Object.keys(msg));
      console.log("[GeminiLive] Full message:", JSON.stringify(msg, null, 2).slice(0, 2000));

      if (msg.setupComplete) {
        console.log("[GeminiLive] Setup complete, sending initial prompt");
        this.sendTextMessage("I'm pointing my camera at the room. Guide me to scan all 4 walls.");
        return;
      }

      if (msg.error) {
        console.error("[GeminiLive] Server error:", msg.error);
        this.callbacks.onError(msg.error.message || "Server error");
        return;
      }

      if (msg.toolCall?.functionCalls) {
        console.log("[GeminiLive] Processing tool calls:", msg.toolCall.functionCalls.length);
        for (const fc of msg.toolCall.functionCalls) {
          this.handleToolCall(fc);
        }
      }

      let textFound = false;

      if (msg.serverContent?.modelTurn?.parts) {
        for (const part of msg.serverContent.modelTurn.parts) {
          if (part.text) {
            this.pendingText += part.text;
          }
          if (part.inlineData?.mimeType?.startsWith("audio/")) {
            this.callbacks.onAudioData(part.inlineData.data);
          }
          if (part.functionCall) {
            console.log("[GeminiLive] Found inline functionCall:", part.functionCall.name);
            this.handleToolCall({
              id: part.functionCall.id || `inline-${Date.now()}`,
              name: part.functionCall.name,
              args: part.functionCall.args || {},
            });
          }
        }
      }

      if (msg.serverContent?.turnComplete && this.pendingText) {
        console.log("[GeminiLive] Turn complete, sending accumulated text:", this.pendingText.slice(0, 100));
        this.callbacks.onTextResponse(this.pendingText.trim());
        this.pendingText = "";
        textFound = true;
      }

      if (msg.candidates?.[0]?.content?.parts) {
        console.log("[GeminiLive] Found candidates format");
        for (const part of msg.candidates[0].content.parts) {
          if (part.text) {
            console.log("[GeminiLive] Candidate text:", part.text.slice(0, 200));
            this.callbacks.onTextResponse(part.text);
            textFound = true;
          }
          if (part.functionCall) {
            console.log("[GeminiLive] Found candidate functionCall:", part.functionCall.name);
            this.handleToolCall({
              id: part.functionCall.id || `candidate-${Date.now()}`,
              name: part.functionCall.name,
              args: part.functionCall.args || {},
            });
          }
        }
      }

      if (msg.text) {
        console.log("[GeminiLive] Direct text field:", msg.text.slice(0, 200));
        this.callbacks.onTextResponse(msg.text);
        textFound = true;
      }

      if (!textFound && !msg.setupComplete && !msg.toolCall && !msg.serverContent?.turnComplete) {
        console.log("[GeminiLive] Unhandled message structure:", Object.keys(msg));
      }
    } catch (err) {
      console.error("[GeminiLive] Failed to parse message:", err);
    }
  }

  private handleToolCall(fc: {
    id: string;
    name: string;
    args: Record<string, unknown>;
  }): void {
    console.log("[GeminiLive] Tool call:", fc.name, JSON.stringify(fc.args));
    let result: string;

    switch (fc.name) {
      case "capture_keyframe":
        this.callbacks.onCaptureKeyframe(
          fc.args.perspective as string,
          fc.args.description as string | undefined
        );
        result = "keyframe_captured";
        break;

      case "update_room_state":
        this.callbacks.onRoomStateUpdate(fc.args as unknown as RoomState);
        result = "room_state_updated";
        break;

      case "set_scale_anchor":
        this.callbacks.onScaleAnchorSet(
          fc.args.anchorType as string,
          fc.args.valueMm as number,
          fc.args.wallId as string | undefined
        );
        result = "scale_anchor_set";
        break;

      case "finalize_measurements": {
        const walls = fc.args.walls;
        const floorAreaRangeM2 = fc.args.floorAreaRangeM2;
        const ceilingHeight = fc.args.ceilingHeight;
        const layoutType = fc.args.layoutType;

        const missingFields: string[] = [];
        if (!walls || !Array.isArray(walls) || walls.length === 0) {
          missingFields.push("walls (array with at least one wall)");
        }
        if (!floorAreaRangeM2 || typeof floorAreaRangeM2 !== "object") {
          missingFields.push("floorAreaRangeM2 (object with min and max)");
        }
        if (!ceilingHeight) {
          missingFields.push("ceilingHeight (low, standard, or high)");
        }
        if (!layoutType) {
          missingFields.push("layoutType (rectangular, l-shaped, or irregular)");
        }

        if (missingFields.length > 0) {
          console.log("[GeminiLive] finalize_measurements missing required fields:", missingFields);
          result = `ERROR: Missing required fields: ${missingFields.join(", ")}. Please call finalize_measurements again with ALL required data based on what you observed in the video and the door width provided.`;
          this.sendToolResponse(fc.id, fc.name, result);
          return;
        }

        const measurements: ScaledMeasurements = {
          walls: walls as ScaledMeasurements["walls"],
          floorAreaRangeM2: floorAreaRangeM2 as ScaledMeasurements["floorAreaRangeM2"],
          ceilingHeight: ceilingHeight as ScaledMeasurements["ceilingHeight"],
          layoutType: layoutType as ScaledMeasurements["layoutType"],
        };

        console.log("[GeminiLive] Finalizing with measurements:", JSON.stringify(measurements));
        this.callbacks.onMeasurementsFinalized(measurements);
        result = "measurements_finalized";
        break;
      }

      default:
        result = "unknown_tool";
    }

    this.sendToolResponse(fc.id, fc.name, result);
  }

  private sendToolResponse(id: string, name: string, result: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    this.ws.send(
      JSON.stringify({
        toolResponse: {
          functionResponses: [
            {
              id,
              name,
              response: { result },
            },
          ],
        },
      })
    );
  }

  startVideoStream(videoElement: HTMLVideoElement): void {
    if (this.frameInterval) {
      clearInterval(this.frameInterval);
    }

    console.log("[GeminiLive] Starting video stream...");
    let frameCount = 0;

    this.frameInterval = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        return;
      }

      const frameData = this.captureFrame(videoElement);
      if (!frameData) {
        console.log("[GeminiLive] Failed to capture frame");
        return;
      }

      frameCount++;
      if (frameCount % 5 === 0) {
        console.log(`[GeminiLive] Sent ${frameCount} frames, last size: ${Math.round(frameData.length / 1024)}KB`);
      }

      this.ws.send(
        JSON.stringify({
          realtimeInput: {
            mediaChunks: [
              {
                mimeType: "image/jpeg",
                data: frameData,
              },
            ],
          },
        })
      );
    }, 1000);
  }

  stopVideoStream(): void {
    if (this.frameInterval) {
      clearInterval(this.frameInterval);
      this.frameInterval = null;
    }
  }

  private captureFrame(video: HTMLVideoElement): string | null {
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      console.log("[GeminiLive] Video not ready:", video.videoWidth, "x", video.videoHeight);
      return null;
    }

    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 640 / video.videoWidth);
    canvas.width = video.videoWidth * scale;
    canvas.height = video.videoHeight * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    return dataUrl.split(",")[1];
  }

  captureCurrentFrame(video: HTMLVideoElement): string | null {
    return this.captureFrame(video);
  }

  sendTextMessage(text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    this.ws.send(
      JSON.stringify({
        clientContent: {
          turns: [
            {
              role: "user",
              parts: [{ text }],
            },
          ],
          turnComplete: true,
        },
      })
    );
  }

  disconnect(): void {
    console.log("[GeminiLive] Disconnecting...");
    this.stopVideoStream();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.hasConnected = false;
    this.isConnecting = false;
  }
}
