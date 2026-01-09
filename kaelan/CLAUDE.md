# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ROOMTHINK is a Gemini Live–powered renovation copilot for HDB homes. It lets users visualize their future home at real scale before renovating. The current implementation focuses on EPIC 3: the 3D rendering pipeline.

## Commands

```bash
npm run dev      # Start Vite dev server on port 3000 (opens browser automatically)
npm run build    # Production build to dist/
npm run preview  # Preview production build
```

## Architecture

### Data Flow
```
Scene Graph (JSON) → Asset Resolver → Renderer → Three.js Scene
```

1. **Scene Graph** (`scene/schema.js`): JSON contract between Gemini Live (future) and the renderer. Defines room dimensions, style, layout, and furniture objects with semantic positioning.

2. **Asset Resolver** (`frontend/src/assetResolver.js`): Maps scene graph object specs (`id.variant.material`) to actual GLB file paths. Contains performance budgeting for mobile.

3. **Renderer** (`frontend/src/renderer.js`): Three.js-based renderer that takes scene graphs and deterministically generates 3D rooms. Uses GLTFLoader for models, OrbitControls for testing.

4. **Model Normalizer** (`frontend/src/modelNormalizer.js`): Handles scale/rotation corrections per-model since GLB files have varying original scales and orientations.

5. **Material Swapper** (`frontend/src/materialSwapper.js`): Runtime material application library. Single model + dynamic materials = smaller asset bundle.

### Key Files
- `frontend/public/index.html` - Main entry point with scene selector UI
- `scene/testScenes.js` - Pre-built test scenes for various room configurations
- `assets/models/` - GLB model files (see `MODEL_MAPPING.md` for naming conventions)
- `vite.config.js` - Root is `frontend/public`, assets served from project root

### Scene Graph Structure
```javascript
{
  room: { width, depth, height },     // Meters (HDB typically 2.6m height)
  style: "japandi|minimalist|modern|industrial|scandinavian",
  layout: "layout_a|layout_b|layout_c",
  constraints: ["window_north", ...],  // Spatial constraints
  objects: [{
    id: "sofa|tv_console|coffee_table|floor_lamp|shelving|side_table|rug",
    variant: "compact|standard|luxury|...",
    material: "fabric_light|wood_dark|metal_black|...",
    position: "center|back_left|...",   // Semantic positioning
    wall: "north|south|east|west",      // For wall-mounted items
    orientation: "facing_tv|facing_window|..."
  }]
}
```

### Model Normalization
Models require per-asset scale and rotation corrections (defined in `modelNormalizer.js`). When adding new models:
1. Load and measure raw dimensions
2. Add entry to `MODEL_NORMALIZATIONS` with scale factor and Y rotation
3. Floor alignment is automatic (model bottoms placed at Y=0)
