# COMPONENTS

## OVERVIEW

9 React components for room scanning, 3D visualization, and image editing.

## FILE SIZE / COMPLEXITY

| Component | Lines | Purpose |
|-----------|-------|---------|
| `panorama-scan.tsx` | ~1200 | Main scanning UI + Gemini Live voice guidance |
| `segment-editor.tsx` | ~650 | Draw masks, edit furniture regions |
| `room-3d-viewer.tsx` | ~550 | Three.js renderer with asset registry |
| `room-sketch.tsx` | ~400 | 2D SVG room visualization |
| `room-drawer.tsx` | ~200 | Canvas drawing utilities |
| `before-after.tsx` | ~150 | Swipe comparison viewer |
| `style-picker.tsx` | ~100 | 3 design style cards |
| `camera-view.tsx` | ~100 | Webcam capture |
| `convex-client-provider.tsx` | ~30 | Convex React provider |

## KEY PATTERNS

### panorama-scan.tsx
- Uses `useGeminiSession` hook for WebSocket connection
- Video streaming at 1 FPS (JPEG, 640px width)
- Voice guidance via `GeminiLiveClient`
- Tool calling triggers `capture_keyframe`, `update_room_state`

### room-3d-viewer.tsx
- Three.js scene with OrbitControls
- GLTFLoader for furniture GLB models
- Asset registry maps `furniture.variant` → GLB path
- Model normalizations for scale/rotation per asset
- Material swapping at runtime

### segment-editor.tsx
- Canvas-based mask drawing
- Brush/eraser tools with size control
- Exports mask as base64 for inpainting API

## PROPS PATTERNS

```typescript
// Most components receive session data
interface Props {
  sessionId: string;
  session: Session;  // From Convex query
  onComplete?: () => void;
}
```

## STATE MANAGEMENT

- No Redux/Zustand — uses Convex real-time queries
- Local state via `useState` for UI interactions
- Session state persisted to Convex on each change

## VISUAL CHANGES

All components use Tailwind CSS 4. For styling changes, check:
- Color palette: `src/lib/types.ts` → `ColorPalette`
- Design styles: Modern Minimal, Cozy Warm, Scandinavian
