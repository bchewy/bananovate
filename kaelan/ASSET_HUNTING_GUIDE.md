# Quick Asset Hunting Guide

## Fastest Path to Get Testing

### Option 1: Sketchfab (Best Quality)

1. Go to https://sketchfab.com/search?features=downloadable&q=low%20poly%20furniture&sort_by=-likeCount&type=models

2. For each furniture type, search:
   - "low poly sofa minimalist"
   - "low poly tv stand"
   - "low poly coffee table"
   - "low poly floor lamp"

3. Filter:
   - ✓ Downloadable
   - ✓ Free to Download
   - Format: glTF

4. Download as `.glb` (auto-embedded format)

5. Rename files to match expected names:
   - `sofa_compact.glb`
   - `tv_console_low.glb`
   - `coffee_table_small.glb`
   - `floor_lamp_minimal.glb`

6. Place in `assets/models/`

**Recommended Models (Examples):**
- Sofa: https://sketchfab.com/3d-models/low-poly-sofa-f59a86cfab534d3d9f2f9d17f5e1cc6c
- TV Console: https://sketchfab.com/3d-models/lowpoly-tv-stand-94ab6c48e3164929898b8d0937aa2f98
- Coffee Table: https://sketchfab.com/3d-models/low-poly-coffee-table-23b4c89f8e2d4d1bb6f4f1e9c2e3f5b1

### Option 2: Poly Pizza (Fastest)

1. Go to https://poly.pizza/
2. Search "furniture"
3. Download any furniture models
4. All are free (CC0 license)
5. Rename to match expected names
6. Place in `assets/models/`

### Option 3: Use Test Placeholders

The system works without any assets! Colored boxes will appear instead of models.

Just run:
```bash
npm run dev
```

And click "Render Example Scene" - you'll see the room structure immediately.

## Asset Requirements Checklist

### For Each Model:
- [ ] Format: `.glb` (binary glTF)
- [ ] Size: < 1MB per file
- [ ] Polycount: < 10,000 triangles
- [ ] Scale: Real-world meters (sofa should be ~2m wide)
- [ ] Orientation: Front facing +Z axis, Up = +Y
- [ ] License: Free for demo/non-commercial use

### Minimum Set (4 models):
- [ ] `sofa_compact.glb`
- [ ] `tv_console_low.glb`
- [ ] `coffee_table_small.glb`
- [ ] `floor_lamp_minimal.glb`

### Complete Set (13 models):
- [ ] `sofa_compact.glb`
- [ ] `sofa_standard.glb`
- [ ] `tv_console_low.glb`
- [ ] `tv_console_standard.glb`
- [ ] `coffee_table_small.glb`
- [ ] `coffee_table_standard.glb`
- [ ] `coffee_table_glass.glb`
- [ ] `floor_lamp_minimal.glb`
- [ ] `floor_lamp_arc.glb`
- [ ] `shelving_low.glb`
- [ ] `shelving_tall.glb`
- [ ] `side_table_small.glb`
- [ ] `rug_small.glb`

## Quick Testing Workflow

### Without Assets (0 minutes):
```bash
npm run dev
# Click "Render Example Scene"
# See placeholder boxes in 3D room
```

### With 1 Asset (5 minutes):
1. Download any `.glb` furniture model
2. Rename to `sofa_compact.glb`
3. Place in `assets/models/`
4. Refresh browser
5. Click "Render Example Scene"
6. See actual 3D model instead of placeholder!

### With Full Set (30 minutes):
1. Download all 13 models
2. Rename appropriately
3. Place in `assets/models/`
4. Refresh browser
5. Full scene with real furniture!

## If Models Don't Load

### Check File Path:
```bash
ls -la assets/models/
# Should show .glb files
```

### Check Browser Console:
1. Open Developer Tools (F12)
2. Check for 404 errors
3. Verify file names match exactly

### Verify Model Format:
- Use `.glb` NOT `.gltf` (glTF needs separate files)
- Binary format is faster and simpler

### Test Model Scale:
If model is too big or small, edit `assetResolver.js`:

```javascript
// Add scale factor
model.scale.set(0.5, 0.5, 0.5); // Make 50% smaller
```

## Alternative: Google Poly Archive

Some models from the old Google Poly are available:
- https://github.com/googlearchive/poly

## Pro Tips

1. **Start with one model** to test the pipeline
2. Use **Sketchfab previews** to check quality before downloading
3. Prefer **"low poly"** over photorealistic models
4. **Check the scale** - furniture should look right in a 4m × 4m room
5. Test on **mobile browser** to verify performance

## License Notes

For hackathon/demo:
- ✓ CC0 (Public Domain)
- ✓ CC-BY (with attribution)
- ✓ "Free" Sketchfab models (check individual licenses)

For production:
- Need commercial licenses
- Or create custom models
- Or purchase asset packs

## Time Estimates

- **No assets**: 0 min (placeholders work immediately)
- **1 test model**: 5 min
- **Minimum set (4)**: 15 min
- **Complete set (13)**: 30-60 min
- **Custom modeling**: Hours/days (not recommended for hackathon)

## Next Steps After Assets

Once you have models loading:

1. Test different room sizes
2. Test different furniture layouts
3. Verify mobile performance
4. Prepare for Gemini Live integration
5. Test camera-as-viewer illusion

You can iterate on everything else while using placeholders!
