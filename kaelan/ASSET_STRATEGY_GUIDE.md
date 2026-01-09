# Asset Strategy Guide - Model Types & Material Swapping

## TL;DR - Your Options

You have **three strategies** for handling furniture models and materials. The system now supports ALL of them!

### **Strategy 1: Single Model + Runtime Material Swapping** ⭐ RECOMMENDED
- Download **ONE model per variant** (e.g., just `sofa_compact.glb`)
- Materials change at runtime (fabric_light, fabric_dark, leather, etc.)
- **Pros:** Fewest files, instant material changes, Gemini can swap materials
- **Cons:** Requires realistic materials on models
- **File count:** ~10 models total

### **Strategy 2: Multiple Models Per Material**
- Download **separate model for each material** (e.g., `sofa_compact_fabric.glb`, `sofa_compact_leather.glb`)
- Each model has baked-in materials
- **Pros:** Exact control over each material look
- **Cons:** More files to download, slower loading
- **File count:** ~30+ models

### **Strategy 3: Hybrid** (Best for Hackathon)
- Base variants with runtime materials
- Special cases with dedicated models
- **Example:** One `sofa_compact.glb` for most materials, but a special `sofa_compact_velvet.glb` for luxury variant
- **File count:** ~15 models

---

## Detailed Breakdown

### Strategy 1: Runtime Material Swapping (NEW!)

#### How It Works
```
Download: sofa_compact.glb (one file)
          ↓
Renderer loads it once
          ↓
Material swapper applies:
  - fabric_light
  - fabric_dark
  - leather_brown
  - etc.
```

#### What You Need
Download realistic models with **neutral/white materials**. The system will recolor them.

**File naming:**
```
assets/models/
├── sofa_compact.glb          # Base model (neutral color)
├── sofa_standard.glb         # Larger variant
├── tv_console_low.glb        # Base TV console
├── coffee_table_small.glb
└── floor_lamp_minimal.glb
```

**Supported Materials** (auto-applied):
- `fabric_light`, `fabric_dark`, `fabric_grey`, `fabric_blue`, `fabric_beige`
- `wood_light`, `wood_dark`, `wood_medium`, `wood_walnut`, `wood_oak`
- `leather_brown`, `leather_black`, `leather_tan`
- `metal_black`, `metal_brass`, `metal_chrome`, `metal_copper`
- `glass_clear`, `glass_tinted`

#### Example Scene Graph
```json
{
  "objects": [
    {
      "id": "sofa",
      "variant": "compact",
      "material": "fabric_light"  // Applied at runtime
    },
    {
      "id": "sofa",
      "variant": "compact",
      "material": "leather_brown"  // Same model, different material!
    }
  ]
}
```

#### When Gemini Says "Change that sofa to dark fabric"
```javascript
// Just update the scene graph
sceneGraph.objects[0].material = 'fabric_dark';
renderer.renderScene(sceneGraph);
// Instant material change! ✨
```

#### Best Sources for These Models
- **Sketchfab**: Search "minimalist sofa white" or "neutral sofa"
- Look for models with **clean, single-color materials**
- Avoid heavily textured/patterned models

---

### Strategy 2: Pre-baked Material Models

#### How It Works
```
Download: sofa_compact_fabric_light.glb
Download: sofa_compact_fabric_dark.glb
Download: sofa_compact_leather_brown.glb
(each is a separate file with baked materials)
```

#### File Naming
```
assets/models/
├── sofa_compact_fabric_light.glb
├── sofa_compact_fabric_dark.glb
├── sofa_compact_leather_brown.glb
├── sofa_standard_fabric_light.glb
├── sofa_standard_fabric_dark.glb
└── ... (many more files)
```

#### Pros
- Exact visual control (velvet looks different from fabric)
- Can have completely different geometries
- Good for highly detailed materials

#### Cons
- More download time
- More manual work finding/creating variants
- Harder to add new materials later

---

### Strategy 3: Hybrid (RECOMMENDED FOR HACKATHON)

#### How It Works
Use Strategy 1 (runtime swapping) for most cases, but use dedicated models for special cases.

```
assets/models/
├── sofa_compact.glb              # Base model (handles most materials)
├── sofa_compact_velvet.glb       # Special luxury variant
├── sofa_standard.glb             # Base larger sofa
├── tv_console_low.glb            # Runtime materials
├── coffee_table_glass.glb        # Special glass variant
└── coffee_table_small.glb        # Base wood table
```

#### Example Scene
```json
{
  "objects": [
    {
      "id": "sofa",
      "variant": "compact",
      "material": "fabric_light"  // Uses sofa_compact.glb + runtime material
    },
    {
      "id": "coffee_table",
      "variant": "glass",
      "material": "glass_clear"   // Uses coffee_table_glass.glb (special model)
    }
  ]
}
```

The renderer automatically:
1. Tries to load `sofa_compact_fabric_light.glb` (specific)
2. If not found, loads `sofa_compact.glb` and applies `fabric_light` material

**This gives you flexibility without tons of files!**

---

## Realistic vs Stylized Models

### Realistic Models
**Look for:**
- High detail (but < 50k triangles)
- PBR materials (Physically Based Rendering)
- Proper UV mapping
- Keywords: "realistic", "PBR", "architectural"

**Best for:**
- Client presentations
- Photorealistic renders
- High-end demo

**Examples:**
- Detailed fabric weave on sofas
- Wood grain on tables
- Realistic cushion topology

**Sources:**
- Sketchfab "PBR furniture"
- TurboSquid (some free models)
- CGTrader

### Stylized/Low-Poly Models
**Look for:**
- Clean geometry
- Flat or simple materials
- "Low poly", "minimalist", "stylized"

**Best for:**
- Mobile performance
- Fast loading
- Modern aesthetic (Japandi/Scandinavian)

**Examples:**
- IKEA-style renders
- Apple product pages
- Architectural visualizations

**Sources:**
- Poly Pizza
- Kenney Assets
- Sketchfab "low poly"

### My Recommendation
**Stylized-realistic** (like IKEA's AR app):
- Clean geometry
- Realistic proportions
- Simple but nice materials
- 10-30k triangles
- Looks professional, not "gamey"

---

## Multiple Sofa Variants - YES!

You can absolutely have multiple sofa models:

```
assets/models/
├── sofa_compact.glb        # 2-seater, 1.8m wide
├── sofa_standard.glb       # 3-seater, 2.2m wide
├── sofa_sectional.glb      # L-shaped
├── sofa_modern.glb         # Different style
└── sofa_vintage.glb        # Vintage aesthetic
```

Scene graph uses them:
```json
{
  "objects": [
    { "id": "sofa", "variant": "compact", "material": "fabric_light" },
    { "id": "sofa", "variant": "modern", "material": "leather_black" },
    { "id": "sofa", "variant": "vintage", "material": "leather_tan" }
  ]
}
```

### When Gemini Says "Show me different sofa styles"
The system can swap between:
- Different variants (compact → standard → sectional)
- Different materials (fabric → leather)
- Both!

---

## Practical Recommendations

### For Quick Testing (Today)
1. Download **ONE neutral-colored sofa** (Strategy 1)
2. Name it `sofa_compact.glb`
3. Test material swapping immediately
4. Materials change instantly!

**Time: 5 minutes**

### For Demo/Hackathon (This Week)
1. Download **10 base models** (Strategy 1)
   - 2 sofas (compact, standard)
   - 2 TV consoles
   - 2 tables
   - 1 lamp
   - 1 shelving
   - 1 side table
   - 1 rug

2. Use runtime material swapping
3. Add 1-2 special variants if needed (glass table, luxury sofa)

**Time: 30-60 minutes**

### For Production (Future)
- Mix of Strategy 1 and 2
- Custom models for signature pieces
- Full material library
- Professional 3D modeling

---

## Material Swapping in Action

### Example: User asks "Make that sofa darker"

**Before:**
```json
{ "id": "sofa", "variant": "compact", "material": "fabric_light" }
```

**Gemini interprets → Updates scene graph:**
```json
{ "id": "sofa", "variant": "compact", "material": "fabric_dark" }
```

**Renderer:**
1. Keeps the same `sofa_compact.glb` model
2. Applies `fabric_dark` material (darker grey color)
3. Re-renders in < 0.1 seconds

✨ **Instant visual change without reloading any files!**

---

## How to Check Your Model's Materials

When you download a model, open it in a glTF viewer:
- https://gltf-viewer.donmccurdy.com/
- Or use Blender (File → Import → glTF)

**Good models for material swapping:**
- Single material/color
- Named meshes (e.g., "Body", "Legs", "Cushions")
- Clean UV mapping
- White/neutral base color

**Bad models:**
- Heavily textured/patterned
- Many colors baked in
- Complex material setup
- Dirty/worn look (if you want clean aesthetic)

---

## Updated Asset Checklist

### Minimum Set (Strategy 1 - Material Swapping)
- [ ] `sofa_compact.glb` (neutral/white)
- [ ] `tv_console_low.glb` (neutral wood)
- [ ] `coffee_table_small.glb` (neutral wood)
- [ ] `floor_lamp_minimal.glb` (neutral metal)

**Total: 4 files, infinite material combinations**

### Complete Set (Strategy 3 - Hybrid)
- [ ] `sofa_compact.glb` (+ runtime materials)
- [ ] `sofa_standard.glb` (+ runtime materials)
- [ ] `tv_console_low.glb` (+ runtime materials)
- [ ] `tv_console_standard.glb` (+ runtime materials)
- [ ] `coffee_table_small.glb` (+ runtime materials)
- [ ] `coffee_table_glass.glb` (special glass variant)
- [ ] `floor_lamp_minimal.glb` (+ runtime materials)
- [ ] `shelving_low.glb` (+ runtime materials)
- [ ] `side_table_small.glb` (+ runtime materials)
- [ ] `rug_small.glb` (+ runtime materials)

**Total: 10 files, 50+ material/variant combinations**

---

## Testing Material Swapping

After downloading your first model:

1. Place it as `assets/models/sofa_compact.glb`
2. Run `npm run dev`
3. Open browser console
4. You'll see: `✓ Applied material 'fabric_light' to model`
5. Change scene graph material and re-render
6. See instant material change!

---

## Summary Table

| Strategy | Files Needed | Material Changes | Best For | Time Investment |
|----------|--------------|------------------|----------|-----------------|
| Runtime Swapping | ~10 models | Instant | Hackathon, Gemini integration | 30 min |
| Pre-baked | ~30+ models | Reload model | Exact control | 2-3 hours |
| Hybrid | ~15 models | Mix of both | Production | 1 hour |

---

## My Recommendation for You

**Start with Strategy 1 (Runtime Material Swapping)**

1. Download **ONE realistic, neutral-colored sofa**
2. Test it working with material swapping
3. Add more furniture types as needed
4. Keep all models neutral/white colored
5. Let the material system handle colors

**Why:**
- Fastest to set up
- Perfect for Gemini Live integration ("make it darker" = instant change)
- Professional look with minimal files
- Easy to expand later

**You're not locked in to just the assets** - the material system gives you dozens of variations from each model file!
