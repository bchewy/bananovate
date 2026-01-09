/**
 * Debug Scene - All Models in a Row
 * For testing scales and orientations
 */

export const DEBUG_ALL_MODELS = {
  room: {
    width: 20.0,
    depth: 8.0,
    height: 2.6
  },
  style: "modern",
  layout: "layout_a",
  constraints: [],
  objects: [
    // Row 1: Sofas
    { id: "sofa", variant: "compact", material: "fabric_light", position: "front_left" },
    { id: "sofa", variant: "luxury", material: "leather_brown", position: "center" },
    { id: "sofa", variant: "lounge", material: "fabric_beige", position: "front_right" },

    // Row 2: Tables and consoles
    { id: "tv_console", variant: "low", material: "wood_light", position: "back_left" },
    { id: "coffee_table", variant: "small", material: "wood_light", position: "back_right" },
    { id: "coffee_table", variant: "glass", material: "glass_clear", position: "center" },

    // Row 3: Accessories
    { id: "floor_lamp", variant: "minimal", material: "metal_black", position: "front_left" },
    { id: "floor_lamp", variant: "arc", material: "metal_brass", position: "front_right" },
    { id: "shelving", variant: "tall", material: "wood_dark", wall: "north" },
    { id: "side_table", variant: "record", material: "wood_walnut", position: "back_left" }
  ],
  budget: 10000,
  note: "All models visible for testing scales and rotations"
};
