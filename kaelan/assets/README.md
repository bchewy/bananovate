# Assets Directory

This directory should contain your 3D furniture models in glTF/GLB format.

## Required Assets

Place these files in the `assets/models/` directory:

### Sofas
- `sofa_compact.glb` - Compact 2-seater sofa (~1.8m width)
- `sofa_standard.glb` - Standard 3-seater sofa (~2.2m width)

### TV Consoles
- `tv_console_low.glb` - Low profile TV console (~1.5m width, 0.5m height)
- `tv_console_standard.glb` - Standard TV console (~1.8m width, 0.6m height)

### Tables
- `coffee_table_small.glb` - Small coffee table (~0.9m × 0.6m)
- `coffee_table_standard.glb` - Standard coffee table (~1.2m × 0.7m)
- `coffee_table_glass.glb` - Glass top coffee table (optional variant)

### Lamps
- `floor_lamp_minimal.glb` - Minimal floor lamp (~1.6m height)
- `floor_lamp_arc.glb` - Arc floor lamp (~1.8m height)

### Storage
- `shelving_low.glb` - Low shelving unit (~0.9m height)
- `shelving_tall.glb` - Tall shelving unit (~1.8m height)

### Accessories
- `side_table_small.glb` - Small side table (~0.5m cube)
- `rug_small.glb` - Small rug (~1.5m × 2.0m)
- `rug_medium.glb` - Medium rug (~2.0m × 3.0m)

## Where to Find Assets

### Free Sources
1. **Sketchfab** (https://sketchfab.com)
   - Search: "low poly furniture"
   - Filter: Downloadable, glTF format
   - License: CC-BY or CC0

2. **Poly Pizza** (https://poly.pizza)
   - Free low-poly 3D models
   - Automatically in glTF format
   - Public domain

3. **Kenney Assets** (https://kenney.nl/assets)
   - Furniture pack
   - Game-ready low-poly models
   - CC0 license

### Requirements
- **Format**: `.glb` (binary glTF) preferred
- **Polycount**: < 10,000 triangles per model
- **Scale**: Real-world meters (1 unit = 1 meter)
- **Orientation**: Front facing +Z, Up = +Y
- **License**: Free for demo/hackathon use

## File Structure

```
assets/
├── models/
│   ├── sofa_compact.glb
│   ├── sofa_standard.glb
│   ├── tv_console_low.glb
│   ├── coffee_table_small.glb
│   └── ...
└── textures/
    └── (optional additional textures)
```

## Testing Without Assets

The renderer will create colored placeholder boxes if assets are missing, so you can test the pipeline immediately. However, for the full experience, you'll need actual 3D models.

## Notes

- Keep file sizes small (< 1MB per model) for mobile performance
- Low-poly models (< 10k triangles) work best for real-time rendering
- Ensure consistent scale across all models
- Test on mobile devices to verify performance
