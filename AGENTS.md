# BANANOVATE KNOWLEDGE BASE

**Generated:** 2026-01-11
**Commit:** 9a808fe
**Branch:** main

## OVERVIEW

AI-powered room scanning + interior design visualization. Next.js 16 + Convex + Gemini Live API + Three.js.

## STRUCTURE

```
bananovate/
├── src/
│   ├── app/           # Next.js App Router (9 pages + 16 API routes)
│   ├── components/    # React components (9 files, panorama-scan.tsx is 43KB)
│   ├── hooks/         # 2 hooks (use-gemini-session, use-convex-upload)
│   └── lib/           # Utilities + types (gemini-live.ts is 704 lines)
├── convex/            # Backend (schema, sessions, storage, furnitureImages)
├── kaelan/            # Standalone Vite/Three.js 3D playground
└── public/            # GLB models, static assets
```

## WHERE TO LOOK

| Task | Location | Notes |
|------|----------|-------|
| Add page | `src/app/{route}/page.tsx` | All pages use "use client" |
| Add API route | `src/app/api/{name}/route.ts` | POST handlers, Gemini integration |
| Modify session flow | `convex/sessions.ts` | Status: scanning→anchor_pending→measured→generating→complete |
| Gemini Live integration | `src/lib/gemini-live.ts` | WebSocket, tool calling |
| 3D rendering | `src/components/room-3d-viewer.tsx` | Three.js, GLB models |
| Furniture models | `public/kaelan/assets/models/` | 18 GLB files |
| Test 3D pipeline | `kaelan/` | `cd kaelan && npm run dev` |

## SESSION STATE MACHINE

```
scanning → anchor_pending → measured → generating → complete
   │           │               │           │
   └───────────┴───────────────┴───────────┴──→ (any state can error)
```

## KEY TYPES (`src/lib/types.ts`)

- `Session` — Full session state with keyframes, measurements, makeovers
- `RoomConcept` — AI-generated furniture layout + color palette
- `FurniturePlacement` — Position/rotation/material for each piece
- `ScaledMeasurements` — Wall dimensions, floor area, layout type

## CONVEX API

```typescript
// Queries
api.sessions.get({ id })
api.sessions.getWithUrls({ id })  // Resolves storage IDs → URLs

// Mutations
api.sessions.create()
api.sessions.updateRoomState(id, roomState)
api.sessions.setMeasurements(id, measurements)
api.sessions.addKeyframe(id, keyframe)
api.sessions.startGeneration(id, style, totalKeyframes)
api.sessions.addMakeoverImage(id, keyframeIndex, storageId)
api.sessions.setRoomConcept(id, roomConcept)
```

## GEMINI LIVE TOOLS

| Tool | Purpose |
|------|---------|
| `capture_keyframe` | Save current camera frame |
| `update_room_state` | Update wall geometry estimates |
| `set_scale_anchor` | Set known measurement (default: 800mm door) |
| `finalize_measurements` | Output scaled dimensions |

## API ROUTES (Key Ones)

| Route | Purpose | Gemini Model |
|-------|---------|--------------|
| `/api/gemini-token` | Ephemeral token for WebSocket | - |
| `/api/generate-room-concept` | Furniture layout JSON | 2.0 Flash |
| `/api/generate-makeover-v2` | Transform room photo | 2.5 Flash Image |
| `/api/segment-image` | Object segmentation | Roboflow SAM |
| `/api/generate-scene-graph` | Extract 3D layout | 2.0 Flash |

## CONVENTIONS

- **Absolute imports**: `@/` maps to `src/`
- **2-space indent**, double quotes, semicolons
- **PascalCase** components, `useX` hooks
- **Convex**: Access via `api.module.function`
- **Images**: Store in Convex storage, reference by `storageId`

## ANTI-PATTERNS (This Project)

- `v.any()` used in Convex schema for flexibility — avoid adding more
- `as unknown as` type assertions exist — fix data shapes at source
- 293 console statements — should use proper logging
- No automated tests — rely on `npm run lint` + manual QA

## COMMANDS

```bash
npm run dev          # Next.js + Convex parallel
npm run dev:next     # Next.js only (port 3000)
npm run dev:convex   # Convex backend only
npm run build        # Deploy Convex + build Next.js
npm run lint         # ESLint

# Kaelan 3D playground
cd kaelan && npm run dev
node kaelan/scene/testAllModels.js  # Validate GLB models
```

## ENVIRONMENT (.env.local)

```
GOOGLE_AI_API_KEY=         # Server-side Gemini
NEXT_PUBLIC_CONVEX_URL=    # Convex deployment
CONVEX_DEPLOYMENT=         # Convex ID
ROBOFLOW_API_KEY=          # Image segmentation (optional)
```

## GOTCHAS

- Gemini Live uses raw WebSocket, not SDK
- Image gen has 3 retries with exponential backoff (2s, 4s, 8s)
- Sharp compresses output to 1024x1024, quality 80
- HDB door width (800mm) is default scale anchor
- `convex/_generated/` is auto-generated — never edit
