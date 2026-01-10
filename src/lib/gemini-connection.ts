import { GeminiLiveClient, type GeminiLiveCallbacks } from "./gemini-live";
import type { RoomState, ScaledMeasurements } from "./types";

type AppCallbacks = {
  onTextResponse: (text: string) => void;
  onCaptureKeyframe: (perspective: string, description?: string) => void;
  onRoomStateUpdate: (roomState: RoomState) => void;
  onScaleAnchorSet: (anchorType: string, valueMm: number, wallId?: string) => void;
  onMeasurementsFinalized: (measurements: ScaledMeasurements) => void;
  onError: (error: string) => void;
};

type ConnectionState = {
  client: GeminiLiveClient | null;
  isConnecting: boolean;
  isConnected: boolean;
  hasAttemptedConnection: boolean;
  sessionToken: string | null;
  currentCallbacks: AppCallbacks | null;
};

type ConnectionSnapshot = {
  isConnecting: boolean;
  isConnected: boolean;
};

const state: ConnectionState = {
  client: null,
  isConnecting: false,
  isConnected: false,
  hasAttemptedConnection: false,
  sessionToken: null,
  currentCallbacks: null,
};

let cachedSnapshot: ConnectionSnapshot = {
  isConnecting: false,
  isConnected: false,
};

let subscribers: Set<() => void> = new Set();

function updateSnapshot(): void {
  cachedSnapshot = {
    isConnecting: state.isConnecting,
    isConnected: state.isConnected,
  };
}

function notifySubscribers(): void {
  updateSnapshot();
  subscribers.forEach((fn) => fn());
}

export function subscribe(callback: () => void): () => void {
  subscribers.add(callback);
  return () => subscribers.delete(callback);
}

export function getConnectionState(): ConnectionSnapshot {
  return cachedSnapshot;
}

export function updateCallbacks(callbacks: AppCallbacks): void {
  console.log("[GeminiConnection] Updating callbacks");
  state.currentCallbacks = callbacks;
}

export async function connectToGemini(
  videoElement: HTMLVideoElement,
  callbacks: AppCallbacks
): Promise<boolean> {
  console.log("[GeminiConnection] connectToGemini called", {
    hasAttemptedConnection: state.hasAttemptedConnection,
    isConnecting: state.isConnecting,
    hasClient: !!state.client,
    isConnected: state.isConnected,
  });

  state.currentCallbacks = callbacks;

  if (state.isConnected && state.client) {
    console.log("[GeminiConnection] Already connected, updating callbacks only");
    return true;
  }

  if (state.isConnecting) {
    console.log("[GeminiConnection] Already connecting, updating callbacks");
    return false;
  }

  if (state.hasAttemptedConnection && !state.isConnected) {
    console.log("[GeminiConnection] Previous attempt failed, allowing retry");
    state.hasAttemptedConnection = false;
  }

  if (state.hasAttemptedConnection) {
    console.log("[GeminiConnection] Already attempted and connected");
    return true;
  }

  state.hasAttemptedConnection = true;
  state.isConnecting = true;
  notifySubscribers();

  try {
    console.log("[GeminiConnection] Fetching token...");
    const response = await fetch("/api/gemini-token");
    const { token, error: tokenError } = await response.json();

    if (tokenError) {
      throw new Error(tokenError);
    }

    state.sessionToken = token;

    const geminiCallbacks: GeminiLiveCallbacks = {
      onOpen: () => {
        console.log("[GeminiConnection] Connected");
        state.isConnected = true;
        state.isConnecting = false;
        notifySubscribers();
      },
      onClose: (reason) => {
        console.log("[GeminiConnection] Closed:", reason);
        state.isConnected = false;
        state.hasAttemptedConnection = false;
        notifySubscribers();
      },
      onError: (errorMsg) => {
        console.error("[GeminiConnection] Error:", errorMsg);
        state.isConnecting = false;
        state.currentCallbacks?.onError(errorMsg);
        notifySubscribers();
      },
      onAudioData: () => {},
      onTextResponse: (text) => {
        console.log("[GeminiConnection] Forwarding text, hasCallbacks:", !!state.currentCallbacks);
        if (state.currentCallbacks) {
          state.currentCallbacks.onTextResponse(text);
        } else {
          console.error("[GeminiConnection] No callbacks set!");
        }
      },
      onCaptureKeyframe: (perspective, description) => {
        state.currentCallbacks?.onCaptureKeyframe(perspective, description);
      },
      onRoomStateUpdate: (roomState) => {
        state.currentCallbacks?.onRoomStateUpdate(roomState);
      },
      onScaleAnchorSet: (anchorType, valueMm, wallId) => {
        state.currentCallbacks?.onScaleAnchorSet(anchorType, valueMm, wallId);
      },
      onMeasurementsFinalized: (measurements) => {
        console.log("[GeminiConnection] Forwarding measurements:", JSON.stringify(measurements));
        state.currentCallbacks?.onMeasurementsFinalized(measurements);
      },
    };

    const client = new GeminiLiveClient(geminiCallbacks);
    state.client = client;

    await client.connect(token);
    client.startVideoStream(videoElement);

    return true;
  } catch (err) {
    console.error("[GeminiConnection] Failed:", err);
    state.isConnecting = false;
    state.hasAttemptedConnection = false;
    state.currentCallbacks?.onError(err instanceof Error ? err.message : "Connection failed");
    notifySubscribers();
    return false;
  }
}

export function sendMessage(text: string): void {
  if (state.client) {
    state.client.sendTextMessage(text);
  }
}

export function captureFrame(video: HTMLVideoElement): string | null {
  if (state.client) {
    return state.client.captureCurrentFrame(video);
  }
  return null;
}

export function disconnect(): void {
  console.log("[GeminiConnection] Disconnecting");
  if (state.client) {
    state.client.disconnect();
    state.client = null;
  }
  state.isConnected = false;
  state.isConnecting = false;
  state.hasAttemptedConnection = false;
  state.sessionToken = null;
  state.currentCallbacks = null;
  notifySubscribers();
}

export function resetForRetry(): void {
  console.log("[GeminiConnection] Resetting for retry");
  disconnect();
}

export async function startMicrophone(): Promise<void> {
  if (state.client) {
    await state.client.startMicrophone();
  }
}

export function stopMicrophone(): void {
  if (state.client) {
    state.client.stopMicrophone();
  }
}

export function setMicEnabled(enabled: boolean): void {
  if (state.client) {
    state.client.setMicEnabled(enabled);
  }
}
