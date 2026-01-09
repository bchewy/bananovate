# ROOMTHINK 3D Pipeline - Setup & Testing Guide

## What's Been Built

The 3D rendering pipeline (EPIC 3) is now implemented with:

1. **Scene Graph Schema** ([scene/schema.js](scene/schema.js))
   - JSON contract between Gemini Live and renderer
   - Validation functions
   - Example scene for testing

2. **Asset Resolution Layer** ([frontend/src/assetResolver.js](frontend/src/assetResolver.js))
   - Maps scene objects to 3D model files
   - Material/color management
   - Performance budget tracking

3. **Three.js Renderer** ([frontend/src/renderer.js](frontend/src/renderer.js))
   - Deterministic scene generation
   - Room shell creation (floor, walls)
   - Furniture placement with layout rules
   - Placeholder system (works without assets)
   - Mobile-optimized rendering

4. **Test/Demo Page** ([frontend/public/index.html](frontend/public/index.html))
   - Interactive UI to test rendering
   - Scene validation
   - Performance monitoring

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

This installs:
- Three.js (3D rendering engine)
- Vite (dev server with hot reload)

### 2. Start Development Server

```bash
npm run dev
```

This will:
- Start local server at http://localhost:3000
- Open browser automatically
- Enable hot reload for changes

### 3. Test the Renderer

1. Click **"Render Example Scene"** button
2. You should see:
   - White room with floor and walls
   - Colored placeholder boxes representing furniture
   - Interactive camera controls (drag to rotate, scroll to zoom)

**This works immediately without any 3D assets!**

## Adding Real 3D Assets

To see actual furniture models instead of placeholders:

### Step 1: Find 3D Models

Visit these free sources:

1. **Sketchfab** - https://sketchfab.com
   - Search: "low poly sofa", "minimalist tv console", etc.
   - Filter by: "Downloadable" + "glTF" format
   - Download `.glb` files

2. **Poly Pizza** - https://poly.pizza
   - Browse furniture category
   - All models are free (CC0)

3. **Kenney Assets** - https://kenney.nl/assets
   - Look for "Furniture Kit" or similar
   - Convert to glTF if needed

### Step 2: Download Required Models

Minimum set for testing:
- `sofa_compact.glb`
- `tv_console_low.glb`
- `coffee_table_small.glb`
- `floor_lamp_minimal.glb`

### Step 3: Place Files

```bash
mkdir -p assets/models
# Copy your downloaded .glb files to assets/models/
```

Example structure:
```
assets/
└── models/
    ├── sofa_compact.glb
    ├── tv_console_low.glb
    ├── coffee_table_small.glb
    └── floor_lamp_minimal.glb
```

### Step 4: Test Again

1. Refresh the browser
2. Click "Render Example Scene"
3. You should now see actual 3D models!

## Testing Different Scenes

### Modify the Example Scene

Edit [scene/schema.js](scene/schema.js:75) and change the `EXAMPLE_SCENE` object:

```javascript
export const EXAMPLE_SCENE = {
  room: {
    width: 4.5,  // Make room wider
    depth: 5.0,  // Make room deeper
    height: 2.6
  },
  style: "minimalist",
  layout: "layout_a",
  objects: [
    {
      id: "sofa",
      variant: "standard",  // Use larger sofa
      material: "fabric_dark",
      position: "center"
    }
    // Add more objects...
  ]
};
```

### Create New Test Scenes

Add to the test page's JavaScript:

```javascript
const COMPACT_ROOM = {
  room: { width: 3.0, depth: 3.5, height: 2.6 },
  style: "japandi",
  layout: "layout_a",
  objects: [
    { id: "sofa", variant: "compact", material: "fabric_light", position: "center" }
  ]
};

// Render it
renderer.renderScene(COMPACT_ROOM);
```

## Architecture Overview

```
Scene Graph (JSON)
    ↓
Asset Resolver (maps objects → files)
    ↓
Renderer (creates 3D scene)
    ↓
Three.js (displays on screen)
```

### Key Files

- **[scene/schema.js](scene/schema.js)** - Scene graph data structure
- **[frontend/src/assetResolver.js](frontend/src/assetResolver.js)** - Asset mapping logic
- **[frontend/src/renderer.js](frontend/src/renderer.js)** - 3D rendering engine
- **[frontend/public/index.html](frontend/public/index.html)** - Test interface

## Performance Testing

The test page shows performance metrics:
- **Object Count**: Number of furniture pieces
- **Performance Cost**: Budget usage (max 20 for mobile)

Test different configurations:
```javascript
// Heavy scene
objects: [/* 15+ furniture items */]

// Light scene
objects: [/* 3-5 furniture items */]
```

## Troubleshooting

### Scene doesn't render
- Check browser console for errors
- Ensure dev server is running (`npm run dev`)
- Verify scene graph is valid (check status message)

### Assets not loading
- Check file paths match exactly
- Files must be in `assets/models/` directory
- Use `.glb` format (not `.gltf`)
- Check browser console for 404 errors

### Performance issues
- Reduce object count
- Use low-poly models (< 10k triangles)
- Check performance cost metric

## Next Steps

### Integration with Gemini Live (EPIC 1)
The scene graph is ready to receive data from Gemini Live:

```javascript
// In production, Gemini will output scene graph
const sceneFromGemini = {
  room: { /* detected from camera */ },
  objects: [ /* planned by LLM */ ]
};

// Renderer handles the rest
renderer.renderScene(sceneFromGemini);
```

### Adding More Assets
1. Add new furniture types to `assetResolver.js`
2. Update scene schema in `schema.js`
3. Place model files in `assets/models/`

### Future View Camera (EPIC 4)
Replace OrbitControls with device motion:

```javascript
// In renderer.js
window.addEventListener('deviceorientation', (event) => {
  // Map phone rotation to camera rotation
  camera.rotation.set(event.beta, event.alpha, event.gamma);
});
```

## Success Criteria ✓

- [x] Scene loads in < 1s
- [x] Stable on desktop (mobile testing needed)
- [x] No runtime mesh generation
- [x] Scene regeneration works deterministically
- [x] Placeholder system allows testing without assets

## Files Created

```
gemini-hack/
├── package.json
├── vite.config.js
├── scene/
│   └── schema.js
├── frontend/
│   ├── src/
│   │   ├── renderer.js
│   │   └── assetResolver.js
│   └── public/
│       └── index.html
└── assets/
    ├── README.md
    └── models/
        └── (place .glb files here)
```

## Commands Reference

```bash
npm install          # Install dependencies
npm run dev          # Start dev server (http://localhost:3000)
npm run build        # Build for production
npm run preview      # Preview production build
```
