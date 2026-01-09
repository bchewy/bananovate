/**
 * Test Scenes for ROOMTHINK
 *
 * Various room configurations showcasing different furniture variants
 * and materials. Use these to test your 3D models!
 */

/**
 * Scene 1: Compact Modern Living Room
 * Small HDB room with compact furniture
 */
export const COMPACT_MODERN = {
  room: {
    width: 3.8,
    depth: 4.2,
    height: 2.6
  },
  style: "minimalist",
  layout: "layout_a",
  constraints: ["window_east", "narrow_walkway"],
  objects: [
    {
      id: "sofa",
      variant: "compact",
      material: "fabric_light",
      position: "center",
      orientation: "facing_tv"
    },
    {
      id: "tv_console",
      variant: "low",
      material: "wood_light",
      wall: "north"
    },
    {
      id: "coffee_table",
      variant: "small",
      material: "wood_light",
      position: "center"
    },
    {
      id: "floor_lamp",
      variant: "minimal",
      material: "metal_black",
      position: "back_left"
    },
    {
      id: "rug",
      variant: "small",
      material: "neutral",
      position: "center"
    }
  ],
  budget: 3500
};

/**
 * Scene 2: Luxury Classic Living Room
 * Premium aesthetic with Chesterfield sofa
 */
export const LUXURY_CLASSIC = {
  room: {
    width: 4.5,
    depth: 5.0,
    height: 2.6
  },
  style: "modern",
  layout: "layout_b",
  constraints: ["window_south"],
  objects: [
    {
      id: "sofa",
      variant: "luxury",
      material: "leather_brown",
      position: "center",
      orientation: "facing_tv"
    },
    {
      id: "tv_console",
      variant: "standard",
      material: "wood_dark",
      wall: "north"
    },
    {
      id: "coffee_table",
      variant: "glass",
      material: "glass_clear",
      position: "center"
    },
    {
      id: "floor_lamp",
      variant: "arc",
      material: "metal_brass",
      position: "back_left"
    },
    {
      id: "side_table",
      variant: "record",
      material: "wood_walnut",
      position: "back_right"
    },
    {
      id: "shelving",
      variant: "tall",
      material: "wood_dark",
      wall: "west"
    }
  ],
  budget: 8500
};

/**
 * Scene 3: Industrial Loft Style
 * Modern industrial aesthetic with metal frame shelving
 */
export const INDUSTRIAL_LOFT = {
  room: {
    width: 5.0,
    depth: 5.5,
    height: 2.8
  },
  style: "industrial",
  layout: "layout_c",
  constraints: [],
  objects: [
    {
      id: "sofa",
      variant: "standard",
      material: "fabric_dark",
      position: "center",
      orientation: "facing_tv"
    },
    {
      id: "tv_console",
      variant: "standard",
      material: "wood_medium",
      wall: "north"
    },
    {
      id: "coffee_table",
      variant: "standard",
      material: "wood_dark",
      position: "center"
    },
    {
      id: "shelving",
      variant: "industrial",
      material: "metal_black",
      wall: "east"
    },
    {
      id: "floor_lamp",
      variant: "minimal",
      material: "metal_black",
      position: "back_right"
    },
    {
      id: "side_table",
      variant: "small",
      material: "metal_black",
      position: "front_right"
    }
  ],
  budget: 5500
};

/**
 * Scene 4: Japandi Minimalist
 * Clean, minimal aesthetic with lounge chair
 */
export const JAPANDI_MINIMAL = {
  room: {
    width: 4.0,
    depth: 4.5,
    height: 2.6
  },
  style: "japandi",
  layout: "layout_a",
  constraints: ["window_east"],
  objects: [
    {
      id: "sofa",
      variant: "lounge",
      material: "leather_tan",
      position: "back_left",
      orientation: "facing_window"
    },
    {
      id: "tv_console",
      variant: "low",
      material: "wood_oak",
      wall: "north"
    },
    {
      id: "coffee_table",
      variant: "small",
      material: "wood_light",
      position: "center"
    },
    {
      id: "floor_lamp",
      variant: "minimal",
      material: "white",
      position: "back_right"
    },
    {
      id: "shelving",
      variant: "low",
      material: "wood_light",
      wall: "west"
    },
    {
      id: "rug",
      variant: "small",
      material: "fabric_beige",
      position: "center"
    }
  ],
  budget: 4200
};

/**
 * Scene 5: Spacious Family Room
 * Large L-shaped sofa for family gatherings
 */
export const FAMILY_ROOM = {
  room: {
    width: 5.5,
    depth: 6.0,
    height: 2.6
  },
  style: "modern",
  layout: "layout_b",
  constraints: ["window_south"],
  objects: [
    {
      id: "sofa",
      variant: "standard",
      material: "fabric_grey",
      position: "center",
      orientation: "facing_tv"
    },
    {
      id: "tv_console",
      variant: "standard",
      material: "wood_medium",
      wall: "north"
    },
    {
      id: "coffee_table",
      variant: "standard",
      material: "wood_medium",
      position: "center"
    },
    {
      id: "floor_lamp",
      variant: "arc",
      material: "metal_chrome",
      position: "back_left"
    },
    {
      id: "side_table",
      variant: "small",
      material: "wood_medium",
      position: "front_left"
    },
    {
      id: "side_table",
      variant: "small",
      material: "wood_medium",
      position: "front_right"
    },
    {
      id: "shelving",
      variant: "tall",
      material: "wood_medium",
      wall: "east"
    },
    {
      id: "rug",
      variant: "small",
      material: "fabric_grey",
      position: "center"
    }
  ],
  budget: 6800
};

/**
 * Scene 6: Material Showcase
 * Same furniture, different materials - demonstrates material swapping!
 */
export const MATERIAL_SHOWCASE = {
  room: {
    width: 8.0,
    depth: 4.0,
    height: 2.6
  },
  style: "minimalist",
  layout: "layout_a",
  constraints: [],
  objects: [
    // Three compact sofas with different materials
    {
      id: "sofa",
      variant: "compact",
      material: "fabric_light",
      position: "front_left"
    },
    {
      id: "sofa",
      variant: "compact",
      material: "fabric_dark",
      position: "center"
    },
    {
      id: "sofa",
      variant: "compact",
      material: "leather_brown",
      position: "front_right"
    }
  ],
  budget: 5000,
  note: "Showcases material swapping - same model, different materials!"
};

/**
 * Scene 7: Variant Showcase
 * All sofa types in one room
 */
export const SOFA_SHOWROOM = {
  room: {
    width: 10.0,
    depth: 5.0,
    height: 2.8
  },
  style: "modern",
  layout: "layout_a",
  constraints: [],
  objects: [
    {
      id: "sofa",
      variant: "compact",
      material: "fabric_light",
      position: "front_left"
    },
    {
      id: "sofa",
      variant: "lounge",
      material: "leather_tan",
      position: "back_left"
    },
    {
      id: "sofa",
      variant: "luxury",
      material: "leather_brown",
      position: "center"
    },
    {
      id: "sofa",
      variant: "standard",
      material: "fabric_grey",
      position: "front_right"
    },
    {
      id: "coffee_table",
      variant: "small",
      material: "wood_light",
      position: "center"
    }
  ],
  budget: 12000,
  note: "Showcases all 4 sofa variants!"
};

// Import test model scenes
import {
  TEST_ALL_SOFAS,
  TEST_ALL_TABLES,
  TEST_ALL_ACCESSORIES,
  TEST_SINGLE_ROW,
  TEST_ROTATION_GRID
} from './testAllModels.js';

/**
 * Get all test scenes
 */
export const ALL_SCENES = {
  compact_modern: COMPACT_MODERN,
  luxury_classic: LUXURY_CLASSIC,
  industrial_loft: INDUSTRIAL_LOFT,
  japandi_minimal: JAPANDI_MINIMAL,
  family_room: FAMILY_ROOM,
  material_showcase: MATERIAL_SHOWCASE,
  sofa_showroom: SOFA_SHOWROOM,
  // Test scenes for model verification
  test_all_sofas: TEST_ALL_SOFAS,
  test_all_tables: TEST_ALL_TABLES,
  test_all_accessories: TEST_ALL_ACCESSORIES,
  test_single_row: TEST_SINGLE_ROW,
  test_rotation_grid: TEST_ROTATION_GRID
};

/**
 * Get scene by name
 */
export function getScene(sceneName) {
  return ALL_SCENES[sceneName] || COMPACT_MODERN;
}
