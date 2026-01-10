# CONVEX BACKEND

## OVERVIEW

Serverless BaaS with real-time database + file storage. 4 source files, ~450 lines.

## SCHEMA (`schema.ts`)

### sessions table
```typescript
{
  status: "scanning" | "anchor_pending" | "measured" | "generating" | "complete",
  roomState?: any,              // Wall geometry from Gemini
  scaledMeasurements?: any,     // Calibrated dimensions
  keyframes?: Keyframe[],       // Captured camera perspectives
  selectedStyle?: string,       // "modern_minimal" | "cozy_warm" | "scandinavian"
  makeoverImages?: MakeoverImage[],
  generationProgress?: { total: number, completed: number },
  roomConcept?: any,            // AI furniture layout for consistency
  cornerGenerations?: CornerGeneration[],
  createdAt: number
}
```

### furnitureImages table
```typescript
{
  furnitureKey: string,   // Indexed for fast lookup
  storageId: Id<"_storage">,
  createdAt: number
}
```

## API FUNCTIONS

### sessions.ts (15 functions)

| Function | Type | Purpose |
|----------|------|---------|
| `get` | query | Fetch session by ID |
| `getWithUrls` | query | Session + resolved image URLs |
| `create` | mutation | New session (status: scanning) |
| `updateStatus` | mutation | Change session status |
| `updateRoomState` | mutation | Store Gemini room analysis |
| `setMeasurements` | mutation | Store calibrated dimensions |
| `addKeyframe` | mutation | Add captured perspective |
| `startGeneration` | mutation | Init makeover generation |
| `addMakeoverImage` | mutation | Store generated image |
| `completeGeneration` | mutation | Mark session complete |
| `setSceneGraph` | mutation | Store 3D layout data |
| `setRoomConcept` | mutation | Store AI furniture layout |
| `startCornerGeneration` | mutation | Init 4-corner generation |
| `addCornerGeneration` | mutation | Add corner perspective |

### storage.ts (3 functions)

| Function | Type | Purpose |
|----------|------|---------|
| `generateUploadUrl` | mutation | Get temporary upload URL |
| `getImageUrl` | query | Resolve storageId → URL |
| `getMultipleImageUrls` | query | Batch resolve URLs |

### furnitureImages.ts (3 functions)

| Function | Type | Purpose |
|----------|------|---------|
| `getByKey` | query | Fetch by furniture key |
| `getByKeys` | query | Batch fetch multiple |
| `store` | mutation | Store (deduplicates) |

## PATTERNS

- **v.any()** for flexible AI-generated data — trade-off: less type safety
- **Progress tracking** via `generationProgress` object
- **URL resolution** centralized in `getWithUrls()`
- **Deduplication** for furniture images by key

## GOTCHAS

- `_generated/` is auto-generated — never edit
- Arrays mutated by fetch-modify-patch (not incremental)
- Status transitions must be explicit via `updateStatus()`
