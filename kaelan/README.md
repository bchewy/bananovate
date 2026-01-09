## `README.md` (Overall Project + Pitch)

```md
# ROOMTHINK
### A Conversational Renovation Copilot for HDB Homes

ROOMTHINK is a Gemini Live–powered renovation copilot that **reasons about space, budget, and lifestyle**, and lets users **step into a future version of their home** before renovating.

This is not an AR furniture placement tool.
It is a **decision-making assistant**.

---

## One-Liner Pitch

> ROOMTHINK is a live, conversational renovation copilot that understands your HDB space, explains design tradeoffs, and lets you experience your future home at real scale before committing.

---

## Problem

Renovating an HDB is:
- Hard to visualize from mood boards
- Expensive when mistakes are discovered late
- Dependent on designers translating vague intent
- Constrained by small spaces and fixed layouts

Existing tools focus on visuals, not reasoning.

---

## Insight

People don’t just want to *see* a new home.
They want to **understand why a design works** for their space and budget.

---

## Solution Overview

ROOMTHINK:
- Uses Gemini Live to see rooms in real time
- Talks to users naturally (voice-first)
- Reasons about constraints and tradeoffs
- Generates a future-state room users can step into
- Supports thoughtful, constrained live edits

---

## Why Gemini Live

ROOMTHINK requires:
- Live camera input
- Live voice interaction
- Multi-turn spatial memory
- Real-time reasoning + explanation

This cannot be done with static prompts or image uploads.

---

## Core Features (Locked Scope)

### 1. Live Room Understanding + Reasoning
- Identify walls, windows, layout
- Explain constraints verbally
- Establish trust and intelligence

### 2. Future View (WOW Moment)
- Quick room scan + calibration
- Generate a full 3D future room
- Camera becomes viewer into virtual space
- No fragile AR overlays

### 3. Conversational Live Edits (Constrained)
- Swap furniture size
- Change materials/colors
- Switch layouts
- Budget-driven adjustments

Edits are intent-driven, not manual.

---

## User Flow

1. Open app → Start Live Renovation
2. Quick room scan (rotate phone)
3. Anchor calibration (tap wall)
4. Describe design intent verbally
5. Enter Future View
6. Ask “what if” questions
7. Export design handoff

---

## Extension (Optional)

### Furniture Image Search Handoff
- Generate furniture list
- Show visually similar real products
- Provide price ranges
- Shareable handoff for designers/contractors

No full e-commerce integration required.

---

## Technical Architecture (High Level)

Phone Camera + Mic
→ Gemini Live (vision + voice reasoning)
→ Semantic Scene Graph (JSON)
→ Asset Resolution
→ 3D Scene Renderer
→ Camera-as-viewer illusion

---

## Non-Goals (Explicit)

- No user authentication
- No exact measurement guarantees
- No full AR occlusion
- No mesh generation via LLM
- No physics simulation

---

## Project Structure (Suggested)

- `/frontend`
  - Camera capture
  - Voice input
  - 3D viewer
- `/scene`
  - Scene graph schema
  - Layout rules
- `/assets`
  - Furniture models
  - Materials
- `/ai`
  - Gemini Live integration
  - Prompting + reasoning logic

---

## Build Epics (Claude-Friendly)

### EPIC 1 — Gemini Live Integration
- Camera stream
- Voice input
- Multi-turn conversation
- Constraint reasoning

### EPIC 2 — Scene Graph & State Machine
- JSON schema
- Scene regeneration
- Edit application logic

### EPIC 3 — 3D Renderer
- Load room shell
- Place furniture
- Material swapping
- Camera mapping

### EPIC 4 — Future View Experience
- Camera → scene transition
- Motion-to-camera mapping
- Stable mobile performance

### EPIC 5 — Design Handoff (Optional)
- Furniture list
- Image search
- Export/share format

---

## Success Criteria (Hackathon)

- Demo runs end-to-end live
- No crashes on mobile
- Gemini reasoning is audible and clear
- Future View feels spatially believable
- Judges understand value without slides

---

## Final Note

This project prioritizes:
- Reasoning over spectacle
- Stability over fragile AR
- Product thinking over raw tech flex

ROOMTHINK is designed to **work**, not just impress.

