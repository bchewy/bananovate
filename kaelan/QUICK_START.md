# ROOMTHINK Quick Start - Get Running in 5 Minutes

## The Fastest Path

### Step 1: Test Without Any Assets (0 minutes)

```bash
npm run dev
```

Browser opens → Click **"Render Example Scene"**

You'll see:
- ✅ White room with floor and walls
- ✅ Colored boxes representing furniture
- ✅ Interactive camera (drag/zoom/rotate)

**This proves the pipeline works!**

---

### Step 2: Add ONE Real Model (5 minutes)

#### Option A: Download from Sketchfab
1. Go to: https://sketchfab.com/3d-models/sofa-b9bc01b1b41b4e7d9b5b6c7e6f5e8f9f (or search "low poly sofa white")
2. Click **Download**
3. Choose **glTF** format → Download
4. Unzip, find the `.glb` file
5. Rename it to `sofa_compact.glb`
6. Move to `assets/models/sofa_compact.glb`

#### Option B: Download from Poly Pizza
1. Go to: https://poly.pizza/
2. Search "sofa" or "couch"
3. Download any sofa model
4. Rename to `sofa_compact.glb`
5. Move to `assets/models/sofa_compact.glb`

#### Test It
```bash
# Refresh your browser (or it auto-reloads)
# Click "Render Example Scene"
```

You should now see:
- ✅ Real 3D sofa model
- ✅ Colored boxes for other furniture
- ✅ Material automatically applied

---

## Understanding Material Swapping

### What Just Happened

Your model file: `sofa_compact.glb`

The system automatically tried these materials on it:
- `fabric_light` (light beige) ← Example scene uses this
- `fabric_dark` (dark grey)
- `leather_brown` (brown leather)
- `wood_light` (for tables)
- ... 20+ more materials

### Try Different Materials

Edit [scene/schema.js](scene/schema.js:75):

```javascript
{
  id: "sofa",
  variant: "compact",
  material: "fabric_dark"  // ← Change this!
}
```

Options:
- `fabric_light` - Light beige
- `fabric_dark` - Dark grey
- `fabric_blue` - Navy blue
- `leather_brown` - Brown leather
- `leather_black` - Black leather
- `leather_tan` - Tan leather

Refresh browser → See instant color change!

---

## Architecture at a Glance

```
Scene Graph (JSON)
  ↓
  {
    id: "sofa",
    variant: "compact",      ← Model file: sofa_compact.glb
    material: "fabric_dark"  ← Color: Applied at runtime
  }
  ↓
Renderer loads: sofa_compact.glb
  ↓
Material Swapper applies: Dark grey fabric
  ↓
Result: Dark sofa in 3D scene! ✨
```

---

## Two Approaches Explained

### ❌ Old Way (NOT Required)
```
Download: sofa_fabric_light.glb
Download: sofa_fabric_dark.glb
Download: sofa_leather_brown.glb
(30+ files for all combinations)
```

### ✅ New Way (Material Swapping)
```
Download: sofa_compact.glb (1 file)
System applies: fabric_light OR fabric_dark OR leather_brown
(Infinite combinations from 1 file!)
```

---

## What Models to Download

### The Golden Rule
**Download realistic models with neutral/white colors**

### Good Model Characteristics
- ✅ Single neutral color (white, light grey, beige)
- ✅ Clean geometry (not super detailed but looks real)
- ✅ Realistic proportions
- ✅ < 50k triangles
- ✅ glTF/GLB format

### Avoid
- ❌ Heavily patterned/textured
- ❌ Multiple baked colors
- ❌ "Game asset" low-poly style (too simple)
- ❌ Extremely high detail (too slow)

### Search Terms That Work
- "minimalist sofa white"
- "scandinavian furniture neutral"
- "modern sofa clean"
- "architectural furniture model"
- "low poly realistic sofa"

---

## Multiple Variants - YES!

You can have multiple sofa models:

```
assets/models/
├── sofa_compact.glb      # Small 2-seater
├── sofa_standard.glb     # Large 3-seater
└── sofa_sectional.glb    # L-shaped
```

Scene graph:
```json
[
  { "id": "sofa", "variant": "compact", "material": "fabric_light" },
  { "id": "sofa", "variant": "standard", "material": "leather_brown" },
  { "id": "sofa", "variant": "sectional", "material": "fabric_dark" }
]
```

**Each variant can use any material!**

---

## Gemini Integration Preview

When user says: **"Make that sofa darker"**

```javascript
// Gemini updates scene graph
sceneGraph.objects[0].material = 'fabric_dark';

// Renderer applies new material
renderer.renderScene(sceneGraph);

// ✨ Instant visual change!
```

No model reloading, instant feedback!

---

## Your Next 30 Minutes

### Minute 0-5: First Model
- [ ] Download one sofa (neutral color)
- [ ] Name it `sofa_compact.glb`
- [ ] Place in `assets/models/`
- [ ] Test in browser

### Minute 5-15: Test Materials
- [ ] Edit scene graph material
- [ ] Try: `fabric_dark`, `leather_brown`, etc.
- [ ] See instant color changes
- [ ] Open browser console - see material application logs

### Minute 15-30: Add More Furniture
- [ ] Download TV console (neutral wood)
- [ ] Download coffee table (neutral wood)
- [ ] Name: `tv_console_low.glb`, `coffee_table_small.glb`
- [ ] Test full scene with 3+ real models

### Minute 30+: Customize
- [ ] Change room size
- [ ] Add more furniture types
- [ ] Test different layouts

---

## Troubleshooting

### Model doesn't appear
1. Check filename exactly matches: `sofa_compact.glb`
2. Check location: `assets/models/sofa_compact.glb`
3. Check browser console for errors (F12)
4. Try refreshing hard (Cmd+Shift+R or Ctrl+Shift+R)

### Model is huge/tiny
1. Most glTF models use meters
2. Sofa should be ~2m wide
3. If wrong scale, model might not be in correct units

### Model looks weird
1. Check in glTF viewer first: https://gltf-viewer.donmccurdy.com/
2. Make sure it's a valid glTF file
3. Try a different model

### Materials not applying
1. Check material name matches exactly: `fabric_light` not `fabricLight`
2. Check browser console for material application logs
3. Model might have complex material setup (try different model)

---

## File Naming Reference

| Scene Graph | File Name |
|-------------|-----------|
| `sofa.compact.fabric_light` | `sofa_compact.glb` |
| `sofa.standard.leather_brown` | `sofa_standard.glb` |
| `tv_console.low.wood_dark` | `tv_console_low.glb` |
| `coffee_table.small.wood_light` | `coffee_table_small.glb` |
| `floor_lamp.minimal.metal_black` | `floor_lamp_minimal.glb` |

Pattern: `{id}_{variant}.glb`

Materials are applied at runtime!

---

## Available Materials Cheat Sheet

### Fabrics
- `fabric_light` - Light beige
- `fabric_dark` - Dark grey
- `fabric_grey` - Medium grey
- `fabric_blue` - Navy blue
- `fabric_beige` - Warm beige

### Wood
- `wood_light` - Light oak
- `wood_dark` - Dark walnut
- `wood_medium` - Medium brown
- `wood_walnut` - Rich walnut
- `wood_oak` - Natural oak

### Leather
- `leather_brown` - Brown
- `leather_black` - Black
- `leather_tan` - Tan

### Metal
- `metal_black` - Matte black
- `metal_brass` - Brass/gold
- `metal_chrome` - Chrome/silver
- `metal_copper` - Copper

### Glass
- `glass_clear` - Clear glass
- `glass_tinted` - Tinted blue

See [frontend/src/materialSwapper.js](frontend/src/materialSwapper.js) for details!

---

## Success! ✓

When you see a real 3D sofa in your browser, you've successfully:

- ✅ Built the 3D rendering pipeline
- ✅ Loaded a real 3D asset
- ✅ Applied runtime materials
- ✅ Created an interactive 3D room
- ✅ Set up foundation for Gemini Live integration

**The hard part is done. Now you're just adding more furniture!**

---

## What's Next

1. **More furniture** - Add TV console, tables, lamps
2. **Test on mobile** - Open on phone browser
3. **Custom scenes** - Edit room sizes and layouts
4. **Gemini integration** - Connect to Gemini Live API
5. **Camera controls** - Add device motion for "Future View"

See [NEXT_STEPS.md](NEXT_STEPS.md) for the roadmap!

---

## Need Help?

- **Can't find models?** → See [ASSET_HUNTING_GUIDE.md](ASSET_HUNTING_GUIDE.md)
- **Want more options?** → See [ASSET_STRATEGY_GUIDE.md](ASSET_STRATEGY_GUIDE.md)
- **Setup issues?** → See [SETUP_GUIDE.md](SETUP_GUIDE.md)
- **Architecture details?** → See [ARCHITECTURE_3D_PIPELINE.md](ARCHITECTURE_3D_PIPELINE.md)

---

## The Bottom Line

**You DON'T need multiple versions of each model.**

**One neutral model = unlimited material variations.**

**Download smart, iterate fast!** 🚀
