# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Bananovate (RoomThink)** is an AI-powered room measurement and interior design visualization platform. Users scan their room with a phone camera, extract geometry via Gemini Live API, select a design style, and generate AI makeovers with consistent furniture placement across multiple camera angles.

**Tech Stack:** Next.js 16 (App Router), React 19, Convex (BaaS), Google Gemini 2.0/2.5, Three.js, Tailwind CSS 4

## Commands

```bash
npm run dev          # Next.js + Convex in parallel (main development)
npm run dev:next     # Next.js only with Turbopack
npm run dev:convex   # Convex backend only
npm run build        # Deploy Convex + build Next.js
npm run lint         # ESLint
```

### Kaelan 3D Playground (standalone)
```bash
cd kaelan && npm run dev       # Vite dev server (port 3000)
cd kaelan && npm run build     # Production build
node kaelan/scene/testAllModels.js  # Validate 3D models
```

## Architecture

### Data Flow
```
Camera Scan → Gemini Live (WebSocket) → Room State → Convex DB
                    ↓                         ↓
              Tool Calls              Style Selection
              (keyframes)                    ↓
                                    Room Concept (AI)
                                         ↓
                               Makeover Generation (per keyframe)
                                         ↓
                                 Before/After + 3D View
```

### Session Status Transitions
`scanning` → `anchor_pending` → `measured` → `generating` → `complete`

### Directory Structure

**`src/app/`** - Next.js App Router pages
- `/scan` - Camera capture + Gemini Live voice guidance
- `/results` - Measurements display + style picker + generation trigger
- `/makeover` - Before/after viewer + segment editor
- `/room-3d` - Three.js 3D visualization
- `/ar` - AR furniture preview (experimental)
- `/api/` - Backend routes (see API Routes section)

**`src/components/`** - Shared UI
- `panorama-scan.tsx` - 360° room scanning (43KB, most complex)
- `room-3d-viewer.tsx` - Three.js renderer with asset registry
- `segment-editor.tsx` - Image editing with drawing tools
- `room-sketch.tsx` - 2D room visualization

**`src/lib/`** - Core utilities
- `types.ts` - All TypeScript interfaces
- `gemini-live.ts` - WebSocket client for Gemini Live API
- `gemini-connection.ts` - Connection singleton with external state
- `furniture-layout.ts` - Collision detection + layout validation
- `wall-feature-utils.ts` - Wall mapping to cardinal directions

**`src/hooks/`** - React hooks
- `use-gemini-session.ts` - Session + Gemini connection management
- `use-convex-upload.ts` - Base64 → Convex storage upload

**`convex/`** - Backend functions
- `schema.ts` - Database tables (sessions, furnitureImages)
- `sessions.ts` - All session mutations/queries
- `storage.ts` - File upload URL generation
- `_generated/` - Auto-generated (do not edit)

**`kaelan/`** - Standalone Three.js playground (see 3D Pipeline section)

## Core Types

Located in `src/lib/types.ts`:

```typescript
interface Session {
  status: "scanning" | "anchor_pending" | "measured" | "generating" | "complete"
  roomState?: RoomState           // walls, confidence, notes
  scaledMeasurements?: ScaledMeasurements  // wall lengths, floor area, layout type
  keyframes?: Keyframe[]          // captured camera frames
  makeoverImages?: MakeoverImage[]
  roomConcept?: RoomConcept       // furniture placements + colors
}

interface RoomConcept {
  furniture: FurniturePlacement[] // position, rotation, material, variant
  colors: ColorPalette            // wall, floor, ceiling, fabric, wood, metal
  roomDimensions: { widthM, depthM, heightM }
  wallFeatures: { north, south, east, west }  // doors, windows per wall
}

interface FurniturePlacement {
  id: FurnitureCategory    // sofa, tv_console, coffee_table, floor_lamp, shelving, side_table, rug
  variant: string          // compact, standard, luxury, etc.
  material: MaterialType   // fabric_light, wood_dark, metal_black, etc.
  position: { x: number, z: number }  // normalized -1 to 1
  rotation: number         // degrees
  primaryWall?: "north" | "south" | "east" | "west"
}
```

## Convex API

### Mutations
```typescript
api.sessions.create()                      // New session
api.sessions.updateRoomState(id, state)    // From Gemini tool calls
api.sessions.setMeasurements(id, data)     // Sets status → "measured"
api.sessions.addKeyframe(id, keyframe)     // Captured frame
api.sessions.startGeneration(id, style, total)  // Sets status → "generating"
api.sessions.addMakeoverImage(id, idx, storageId)
api.sessions.completeGeneration(id)        // Sets status → "complete"
api.sessions.setRoomConcept(id, concept)
api.storage.generateUploadUrl()            // For file uploads
```

### Queries
```typescript
api.sessions.get({ id })           // Fetch session
api.sessions.getWithUrls({ id })   // Session + resolved storage URLs
api.storage.getImageUrl({ storageId })
```

## API Routes

| Route | Purpose |
|-------|---------|
| `/api/gemini-token` | GET ephemeral token for Gemini Live WebSocket |
| `/api/generate-room-concept` | AI generates furniture layout from style + measurements |
| `/api/generate-makeover-v2` | Transform room photo with consistent furniture (3 retries) |
| `/api/analyze-room` | Estimate room dimensions from photos |
| `/api/analyze-room-features` | Identify distinctive wall features (panels, windows) |
| `/api/segment-image` | Object segmentation via Roboflow SAM API |
| `/api/inpaint-segment` | Edit room images with localized changes |
| `/api/generate-scene-graph` | Extract 3D furniture layout from makeover image |
| `/api/upload-image` | Upload to Convex storage |

**Image Generation Pattern:**
- Uses Gemini 2.5 Flash Image with 90s timeout
- 3-attempt retry with exponential backoff (2s, 4s, 8s)
- Compresses output via Sharp (1024x1024, quality 80)

## Gemini Live Integration

WebSocket connection to `wss://generativelanguage.googleapis.com/ws/...` (not SDK).

**Video streaming:** 1 FPS, base64 JPEG, 640px width
**Audio streaming:** 16kHz PCM from microphone
**Tool calls:**
- `capture_keyframe` - Save current frame as makeover reference
- `update_room_state` - Update geometry estimates
- `set_scale_anchor` - Set known measurement (default: door width 800mm)
- `finalize_measurements` - Output final scaled measurements

## 3D Pipeline (Kaelan)

Deterministic rendering from semantic scene graphs:

```
Scene Graph JSON → Asset Resolver → Model Normalizer → Material Swapper → Three.js
```

**Scene Graph Structure:**
```javascript
{
  room: { width: 3.8, depth: 4.2, height: 2.6 },  // meters
  style: "japandi",  // japandi|minimalist|modern|industrial|scandinavian
  objects: [{
    id: "sofa",
    variant: "compact",
    material: "fabric_light",
    position: "center",
    wall: "north",
    orientation: "facing_tv"
  }]
}
```

**18 GLB Models:** 4 sofas, 3 TV consoles, 3 coffee tables, 2 floor lamps, 3 shelving units, 2 side tables, 1 rug

**Key Files:**
- `kaelan/frontend/src/renderer.js` - Three.js orchestrator
- `kaelan/frontend/src/assetResolver.js` - Maps `sofa.compact` → GLB path
- `kaelan/frontend/src/modelNormalizer.js` - Scale/rotation corrections per model
- `kaelan/scene/testScenes.js` - 7 pre-built test scenes

**Shared with main app:** Asset registry and normalizations are mirrored in `src/components/room-3d-viewer.tsx`

## Key Algorithms

### Furniture Layout Validation (`furniture-layout.ts`)
- `validateAndFixLayout()` - Resolves overlapping furniture
- Converts normalized coords (-1 to 1) to world coords (meters)
- Calculates bounding boxes, separates overlapping items (max 10 iterations)
- Respects room bounds with 0.3m wall clearance

### Wall Feature Mapping (`wall-feature-utils.ts`)
- `mapWallsToCardinal()` - Maps relative walls to N/S/E/W
- `calculateRoomDimensions()` - Estimates width/depth from measurements

## Coding Conventions

- TypeScript strict mode, `@/` alias for `src/`
- 2-space indentation, double quotes, semicolons
- Components: PascalCase; hooks: `useX`
- Route folders: kebab-case (`room-3d`, `makeover`)
- Convex functions accessed via `api.module.function`

## Environment Variables

`.env.local` (git-ignored):
```
GOOGLE_AI_API_KEY=         # Server-side only - Gemini APIs
NEXT_PUBLIC_CONVEX_URL=    # Convex deployment URL
CONVEX_DEPLOYMENT=         # Convex deployment ID
ROBOFLOW_API_KEY=          # For image segmentation (optional)
```

## Error Handling Patterns

- API routes: try/catch → HTTP 500 + `{ error: string }`
- Gemini image gen: 3 retries with exponential backoff
- Mutations: catch errors, log to console, continue operation
- JSON parsing: strip markdown blocks, regex extract `{...}`, fallback defaults

## Testing

No automated test runner. Current approach:
- Manual browser QA
- `npm run lint` for static analysis
- `node kaelan/scene/testAllModels.js` for 3D asset validation
