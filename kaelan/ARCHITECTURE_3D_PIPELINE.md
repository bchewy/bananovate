ARCHITECTURE_3D_PIPELINE.md

# 3D Generation & Rendering Architecture (ROOMTHINK)

## Purpose
This document defines the **only approved and feasible approach** for 3D generation in ROOMTHINK.

Key principle:
> The LLM (Gemini) is a **scene planner and reasoning engine**, NOT a geometry generator.

We intentionally avoid raw mesh generation, CAD modeling, NeRFs, and text-to-3D APIs for core functionality.

---

## High-Level Architecture

Camera Scan (Phone)
→ Gemini Live (vision + voice reasoning)
→ Semantic Scene Graph (JSON)
→ Asset Resolution (prebuilt 3D models)
→ Scene Assembly (Three.js / Babylon.js)
→ Camera-as-viewer illusion (Future View)

---

## What We Are NOT Doing (Hard Constraints)

These approaches are explicitly out of scope and should NOT be attempted:

- ❌ LLM-generated meshes (OBJ / GLB from text)
- ❌ CAD / parametric modeling (CadQuery, build123d, FreeCAD)
- ❌ Blender Python generation at runtime
- ❌ NeRF / Gaussian Splatting / view synthesis
- ❌ Full AR furniture placement with occlusion
- ❌ Physics-based placement or collision detection

Reason:
- Too fragile
- Too slow
- Too risky for hackathon demo
- Not required for user value

---

## Approved 3D Strategy (Category D)

### 1. Prebuilt 3D Asset Library (Mandatory)

Use a **small, curated set** of furniture assets:
- Format: glTF / GLB
- Low poly
- Known scale
- Consistent orientation
- Mobile/WebGL safe

Asset categories (example):
- sofa (compact / standard)
- tv_console (low)
- coffee_table
- floor_lamp
- shelving (low)

Each asset should support:
- Material swap (wood light/dark, fabric color)
- Scale presets (NOT arbitrary scaling)

---

### 2. Scene Graph (LLM Output Contract)

Gemini Live outputs a **semantic scene graph**, not geometry.

Example schema:

```json
{
  "room": {
    "width": 3.8,
    "depth": 4.2,
    "height": 2.6
  },
  "style": "japandi",
  "layout": "layout_a",
  "constraints": ["window_east", "narrow_walkway"],
  "objects": [
    {
      "id": "sofa",
      "variant": "compact",
      "material": "fabric_light",
      "position": "center",
      "orientation": "facing_tv"
    },
    {
      "id": "tv_console",
      "variant": "low",
      "material": "wood_light",
      "wall": "north"
    }
  ]
}

The renderer must be deterministic given this JSON.

⸻

3. Asset Resolution Layer

Map scene graph → assets:
	•	sofa.compact.fabric_light → /assets/sofa_02.glb
	•	tv_console.low.wood_light → /assets/tv_console_01.glb

This layer enforces:
	•	Scale consistency
	•	Style coherence
	•	Performance budget

⸻

4. Scene Assembly Rules

Hard-coded layout rules:
	•	Furniture snaps to walls or predefined anchors
	•	Minimum walkway clearance
	•	No overlapping objects
	•	No arbitrary rotations

This keeps layouts realistic and stable.

⸻

5. Camera-as-Viewer Illusion (Future View)

Instead of AR overlays:
	•	Replace real camera feed with rendered scene
	•	Phone movement controls virtual camera
	•	Perspective/parallax creates presence illusion

No occlusion required.
No AR tracking required.

⸻

Live Edit Support (Intent-Driven)

Supported edits (via Gemini conversation only):
	•	Swap furniture variant (e.g. compact sofa)
	•	Material / color change
	•	Layout switch (predefined layouts)
	•	Budget-driven downgrade/upgrade

Explicitly NOT supported:
	•	Drag & drop
	•	Free scaling
	•	Manual rotations

⸻

Libraries (Recommended)

Rendering:
	•	Three.js OR Babylon.js (pick one)

Data:
	•	Scene graph JSON schema
	•	Simple state machine for scene updates

Assets:
	•	Local asset pack (preferred)
	•	Optional Sketchfab assets (pre-filtered)

⸻

Success Criteria
	•	Scene loads in <1s
	•	Stable on mobile browser
	•	No runtime mesh generation
	•	Scene regeneration works deterministically

If the scene graph updates correctly, the system is working.

---