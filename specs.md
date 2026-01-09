# ROOMTHINK MVP Spec

> Measure a room with Gemini Live API + render a makeover. Bare-bones test build.

## Core Concept

1. User scans room with phone camera (10-20s video)
2. Gemini Live extracts relative geometry in real-time
3. User provides ONE scale anchor (e.g., "my door is 0.9m")
4. System outputs approximate room dimensions as ranges
5. User requests a makeover → image generation renders the redesign

---

## User Flow (MVP)

```
[Landing] → [Start Scan] → [Camera Permission] → [Live Scan w/ Voice Guide]
    ↓
[Enter Anchor] → [Show Room Estimate] → [Pick Style] → [Generate Makeover]
    ↓
[Before/After View]
```

### Screen Breakdown

| Screen | Purpose | Gemini Live Role |
|--------|---------|------------------|
| Landing | Explain concept, start button | None |
| Scan | Video capture, real-time feedback | Active - voice guidance, frame analysis |
| Anchor | User enters known dimension | Confirms anchor received |
| Results | Show room sketch + dimension ranges | Explains what it found |
| Style | Pick makeover style (3 presets max) | None |
| Makeover | Before/after comparison | None (image gen API) |

---

## Technical Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      Next.js Frontend                    │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐  │
│  │ Camera View │  │ WebSocket   │  │ Result Display  │  │
│  │ (getUserMedia)│ │ (Live API)  │  │ (Canvas/SVG)    │  │
│  └─────────────┘  └─────────────┘  └─────────────────┘  │
└─────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│                    Convex Backend                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐  │
│  │ Sessions    │  │ RoomState   │  │ Generated Images│  │
│  └─────────────┘  └─────────────┘  └─────────────────┘  │
└─────────────────────────────────────────────────────────┘
                           │
              ┌────────────┴────────────┐
              ▼                         ▼
     ┌─────────────────┐      ┌─────────────────┐
     │ Gemini Live API │      │ Imagen 3 API    │
     │ (measurement)   │      │ (makeover)      │
     └─────────────────┘      └─────────────────┘
```

---

## Gemini Live Integration

### Session Limits

| Mode | Max Duration | Context Window |
|------|--------------|----------------|
| Audio only | 15 minutes | 128k tokens |
| Audio + Video | **2 minutes** | 128k tokens |

Our 10-20s scan fits comfortably within the 2-minute video limit.

### Connection Setup

Uses raw WebSocket (not SDK) for video streaming. Model processes video at **1 FPS**.

```typescript
// 1. Get ephemeral token from your backend (keeps API key secret)
const { token } = await fetch("/api/gemini-token").then(r => r.json());

// 2. Connect via WebSocket
const ws = new WebSocket(
  `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${token}`
);

// 3. Send setup message on open
ws.onopen = () => {
  ws.send(JSON.stringify({
    setup: {
      model: "models/gemini-2.5-flash-native-audio-preview-12-2025",
      generationConfig: {
        responseModalities: ["AUDIO", "TEXT"],
      },
      systemInstruction: {
        parts: [{ text: ROOM_SCAN_SYSTEM_PROMPT }],
      },
      tools: [{ functionDeclarations: ROOM_TOOLS }],
    },
  }));
};
```

### Sending Video Frames

Capture frames from camera at 1 FPS and send as base64 JPEG:

```typescript
// Capture frame from video element
function captureFrame(video: HTMLVideoElement): string {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(video, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1]; // base64 only
}

// Send frame every 1 second
setInterval(() => {
  const frameData = captureFrame(videoElement);
  ws.send(JSON.stringify({
    realtimeInput: {
      mediaChunks: [{
        mimeType: "image/jpeg",
        data: frameData,
      }],
    },
  }));
}, 1000);
```

### Receiving Messages & Tool Calls

```typescript
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);

  // Tool call from model
  if (msg.toolCall) {
    for (const fc of msg.toolCall.functionCalls) {
      const result = handleToolCall(fc.name, fc.args);
      ws.send(JSON.stringify({
        toolResponse: {
          functionResponses: [{
            id: fc.id,
            name: fc.name,
            response: { result },
          }],
        },
      }));
    }
  }

  // Audio response
  if (msg.serverContent?.modelTurn?.parts) {
    // Handle audio/text parts
  }
};
```

### System Prompt (Room Scanner)

```
You are a room measurement assistant. Guide the user through scanning their room.

During the scan:
- Ask them to pan SLOWLY across each wall
- Identify walls, doors, windows, openings
- Track relative proportions between walls
- Note any obstacles or tight spaces
- When you see a good angle for the makeover, call capture_keyframe
  (aim for 2-3 keyframes: one wide shot, one or two detail angles)

After scanning:
- Ask for a scale anchor (door width, or show A4 paper)
- Call update_room_state with your findings
- Express measurements as RANGES with confidence levels

Be conversational but efficient. This should take <60 seconds total.
```

### Function Calling Schema

```typescript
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
          description: "Type of shot captured"
        },
        description: {
          type: "string",
          description: "What this angle shows"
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
              relativeLength: { type: "number" }, // 1.0 = reference wall
              features: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    type: { enum: ["door", "window", "opening"] },
                    relativePosition: { type: "number" }, // 0-1 along wall
                    relativeWidth: { type: "number" },
                  },
                },
              },
            },
          },
        },
        confidence: { enum: ["low", "medium", "high"] },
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
        anchorType: { enum: ["door_width", "wall_length", "object_a4", "object_card"] },
        valueMm: { type: "number" },
        wallId: { type: "string" }, // which wall this anchor is on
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
              confidence: { enum: ["low", "medium", "high"] },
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
        ceilingHeight: { enum: ["low", "standard", "high"] },
        layoutType: { enum: ["rectangular", "l-shaped", "irregular"] },
      },
    },
  },
];
```

---

## Image Generation (Makeover)

### Approach

Use **Nano Banana** (Gemini's native image generation) which can take an input image and transform it while preserving structure.

| Model | ID | Use Case |
|-------|-----|----------|
| Nano Banana | `gemini-2.5-flash-image` | Fast iteration, MVP |
| Nano Banana Pro | `gemini-3-pro-image-preview` | Higher quality renders |

### Why Nano Banana > Imagen

- **Image-to-image editing** - Takes the captured room photo as input
- **Semantic preservation** - Keeps room shape, windows, doors
- **Same API** - No separate Vertex AI setup needed
- **Conversational** - Can iterate ("make it warmer", "add more plants")

### Generation Code

```typescript
// app/api/generate-makeover/route.ts
import { GoogleGenAI } from "@google/genai";

export async function POST(req: Request) {
  const { imageBase64, style, roomContext } = await req.json();

  const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY });

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: imageBase64,
            },
          },
          {
            text: `Transform this room into a ${style} interior design style.

Room context: ${roomContext}

Requirements:
- Keep the exact room shape, windows, and door positions
- Replace/update furniture and decor to match the style
- Maintain realistic lighting based on window positions
- Professional interior design photography quality`,
          },
        ],
      },
    ],
  });

  const imagePart = response.candidates[0].content.parts.find(
    (p) => p.inlineData
  );

  return Response.json({
    imageBase64: imagePart?.inlineData?.data
  });
}
```

### MVP Styles (pick 3)

1. **Modern Minimal** - Clean lines, neutral palette, minimal furniture
2. **Cozy Warm** - Earth tones, textured fabrics, plants
3. **Scandinavian** - Light wood, white walls, functional simplicity

### Iterative Editing (v2)

Nano Banana supports multi-turn conversations, so users could refine:
```
User: "Make the sofa darker"
User: "Add a plant in the corner"
User: "Change the rug to something more colorful"
```

---

## Data Models (Convex)

### sessions

```typescript
// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  sessions: defineTable({
    status: v.union(
      v.literal("scanning"),
      v.literal("anchor_pending"),
      v.literal("measured"),
      v.literal("generating"),
      v.literal("complete")
    ),
    roomState: v.optional(v.any()), // RoomState from Gemini
    scaledMeasurements: v.optional(v.any()), // Final measurements
    keyframes: v.optional(
      v.array(
        v.object({
          perspective: v.string(), // "front" | "corner" | "wide" | "detail"
          description: v.optional(v.string()),
          imageUrl: v.string(), // Convex storage URL
          capturedAt: v.number(),
        })
      )
    ),
    selectedStyle: v.optional(v.string()),
    selectedKeyframeIndex: v.optional(v.number()), // Which keyframe to render
    makeoverImageUrl: v.optional(v.string()), // Generated result
    createdAt: v.number(),
  }),
});
```

---

## API Routes

### Next.js App Router

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/gemini-token` | GET | Get ephemeral token for Gemini Live |
| `/api/generate-makeover` | POST | Trigger Imagen generation |

### Ephemeral Token Generation

```typescript
// app/api/gemini-token/route.ts
import { GoogleGenAI } from "@google/genai";

export async function GET() {
  const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY });

  const response = await ai.apiKey.create({
    expireTime: { seconds: 300 }, // 5 min TTL
    restrictions: {
      model: "models/gemini-2.5-flash-native-audio-preview-12-2025",
    },
  });

  return Response.json({ token: response.apiKey });
}
```

> **Note**: Ephemeral tokens keep your API key server-side while allowing browser WebSocket connections.

### Convex Functions

| Function | Type | Purpose |
|----------|------|---------|
| `sessions.create` | mutation | Start new session |
| `sessions.updateRoomState` | mutation | Store Gemini tool call results |
| `sessions.setMeasurements` | mutation | Store final measurements |
| `sessions.get` | query | Fetch session state |
| `sessions.setMakeover` | mutation | Store generated image URL |

---

## MVP Scope

### In Scope

- [x] Single room scan (one session, no history)
- [x] Manual anchor input only (type door width)
- [x] Voice guidance during scan
- [x] Basic room sketch visualization (rectangles)
- [x] 3 preset styles
- [x] Single makeover generation
- [x] Before/after toggle view
- [x] Mobile-first (portrait orientation)

### Out of Scope (v2+)

- [ ] Object detection in frame (A4 paper auto-detect)
- [ ] Multiple room support
- [ ] Save/load rooms
- [ ] Custom style prompts
- [ ] Furniture placement suggestions
- [ ] AR overlay preview
- [ ] User accounts
- [ ] Sharing/export
- [ ] Measurement editing
- [ ] Desktop layout

---

## File Structure

```
bananovate/
├── src/
│   ├── app/
│   │   ├── page.tsx                 # Landing
│   │   ├── scan/
│   │   │   └── page.tsx             # Camera + Gemini Live
│   │   ├── results/
│   │   │   └── page.tsx             # Measurements + style picker
│   │   ├── makeover/
│   │   │   └── page.tsx             # Before/after view
│   │   └── api/
│   │       ├── gemini-token/
│   │       │   └── route.ts
│   │       └── generate-makeover/
│   │           └── route.ts
│   ├── components/
│   │   ├── camera-view.tsx
│   │   ├── room-sketch.tsx
│   │   ├── style-picker.tsx
│   │   └── before-after.tsx
│   ├── lib/
│   │   └── gemini-live.ts           # Live API client wrapper
│   └── hooks/
│       └── use-gemini-session.ts
├── convex/
│   ├── schema.ts
│   ├── sessions.ts
│   └── _generated/
└── specs.md
```

---

## Dependencies

```bash
npm install @google/genai
```

## Environment Variables

```bash
# .env.local (add these)
GOOGLE_AI_API_KEY=           # For Gemini Live + Imagen (server-side only!)
# NEXT_PUBLIC_CONVEX_URL=    # Already set
# CONVEX_DEPLOYMENT=         # Already set
```

> **Security**: `GOOGLE_AI_API_KEY` must NOT have `NEXT_PUBLIC_` prefix. It stays server-side and gets exchanged for ephemeral tokens.

---

## Success Criteria (MVP Demo)

1. **Scan works** - Can complete a 15-20s room scan with voice guidance
2. **Anchor scales** - Entering door width produces plausible room dimensions
3. **Measurements display** - Shows room sketch with dimension ranges
4. **Makeover generates** - Produces a visually coherent redesign image
5. **End-to-end flow** - User can go from landing → makeover in <3 minutes

---

## Open Questions

1. **Imagen access** - Do we have Vertex AI / Google AI Studio access for Imagen 3?
2. **Video frame capture** - Send frames at 1 FPS or let Gemini Live handle it?
3. **Anchor UX** - Modal input or inline during scan?
4. **Error handling** - What if scan fails? Retry flow?

---

## Next Steps

1. Set up Google AI API key
2. Build camera-view component with getUserMedia
3. Implement Gemini Live WebSocket connection
4. Test basic room scan → tool call flow
5. Add Convex session persistence
6. Integrate Imagen for makeover generation
7. Polish UI for demo
