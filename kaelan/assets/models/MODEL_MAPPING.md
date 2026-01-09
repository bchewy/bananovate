# Model Mapping & Organization

## Current Models Analysis

You have 18 models with great variety! Here's the recommended organization:

---

## Sofas (4 variants)

### `sofa_compact.glb` ← `canvas_two_section_sofa.glb`
- **Style:** Modern, canvas fabric
- **Size:** Compact 2-seater
- **Use for:** Small rooms, minimalist style
- **Materials:** fabric_light, fabric_dark, fabric_grey, fabric_beige

### `sofa_standard.glb` ← `three_section_L_sofa.glb`
- **Style:** L-shaped sectional
- **Size:** Large, 3-section
- **Use for:** Family rooms, spacious layouts
- **Materials:** fabric_light, fabric_dark, fabric_blue

### `sofa_luxury.glb` ← `chesterfield_sofa.glb`
- **Style:** Chesterfield (tufted, classic)
- **Size:** Statement piece
- **Use for:** Premium/luxury aesthetic
- **Materials:** leather_brown, leather_black, leather_tan, fabric_dark

### `sofa_lounge.glb` ← `single_seat_lounge_sofa.glb`
- **Style:** Single armchair/lounge
- **Size:** 1-seater
- **Use for:** Reading corner, accent seating
- **Materials:** fabric_light, leather_tan, fabric_beige

---

## TV Consoles (3 variants)

### `tv_console_compact.glb` ← `2_section_compact_TV_console_medium_height.glb`
- **Style:** 2-section, medium height
- **Size:** Compact
- **Use for:** Small TVs, tight spaces
- **Materials:** wood_light, wood_dark, wood_oak

### `tv_console_standard.glb` ← `rectangle_3_section_TV_console.glb`
- **Style:** 3-section rectangle
- **Size:** Standard height
- **Use for:** Most living rooms
- **Materials:** wood_light, wood_dark, wood_medium, wood_walnut

### `tv_console_low.glb` ← `rectangle_3_section_TV_console_short_legs.glb`
- **Style:** Low profile, short legs
- **Size:** Modern low style
- **Use for:** Contemporary/Japanese style
- **Materials:** wood_light, wood_oak, wood_medium

---

## Coffee Tables (3 variants)

### `coffee_table_small.glb` ← Keep name ✓
- **Style:** Small wood table
- **Size:** Compact
- **Use for:** Tight spaces, minimalist
- **Materials:** wood_light, wood_dark, wood_oak

### `coffee_table_standard.glb` ← Keep name ✓
- **Style:** Standard wood table
- **Size:** Medium
- **Use for:** Most living rooms
- **Materials:** wood_light, wood_dark, wood_medium, wood_walnut

### `coffee_table_glass.glb` ← Keep name ✓
- **Style:** Glass top
- **Size:** Modern aesthetic
- **Use for:** Contemporary style
- **Materials:** glass_clear, glass_tinted, metal_chrome (for frame)

---

## Shelving (3 variants)

### `shelving_low.glb` ← `small_shelve.glb`
- **Style:** Small/low shelf
- **Size:** ~0.9m height
- **Use for:** Under-window storage
- **Materials:** wood_light, wood_dark, white

### `shelving_tall.glb` ← `tall_shelve.glb`
- **Style:** Tall bookshelf
- **Size:** ~1.8m height
- **Use for:** Book storage, display
- **Materials:** wood_light, wood_dark, wood_walnut

### `shelving_industrial.glb` ← `steel_frame_shelves.glb`
- **Style:** Steel frame with shelves
- **Size:** Industrial aesthetic
- **Use for:** Modern/industrial style
- **Materials:** metal_black, metal_chrome, wood_dark (for shelves)

---

## Lamps (2 variants)

### `floor_lamp_minimal.glb` ← Keep name ✓
- **Style:** Minimal/modern
- **Size:** Standard height
- **Use for:** Clean aesthetic
- **Materials:** metal_black, metal_brass, metal_chrome, white

### `floor_lamp_arc.glb` ← Keep name ✓
- **Style:** Arching floor lamp
- **Size:** Tall with arc
- **Use for:** Over-sofa lighting
- **Materials:** metal_black, metal_brass, metal_chrome

---

## Side Tables (2 variants)

### `side_table_small.glb` ← Keep name ✓
- **Style:** Simple side table
- **Size:** Small cube
- **Use for:** Bedside, sofa-side
- **Materials:** wood_light, wood_dark, white, black

### `side_table_record.glb` ← `side_record_table.glb`
- **Style:** Record player stand / unique design
- **Size:** Medium
- **Use for:** Statement piece, vinyl storage
- **Materials:** wood_light, wood_dark, wood_walnut

---

## Accessories

### `rug_small.glb` ← Keep name ✓
- **Style:** Small area rug
- **Size:** ~1.5m × 2.0m
- **Use for:** Under coffee table
- **Materials:** neutral, fabric_beige, fabric_grey

---

## Renaming Strategy

### Option 1: Auto-rename (Recommended)
I'll create a script to rename all files to match the scene graph convention.

### Option 2: Symbolic links
Keep original names, create links with standard names.

### Option 3: Update asset resolver
Map current names to scene graph IDs without renaming files.

**I recommend Option 3** - keeps your original file names but maps them properly in code.
