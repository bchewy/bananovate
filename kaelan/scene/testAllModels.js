/**
 * Test Scenes - All Models Display
 * For testing scales, rotations, and floor alignment
 */

/**
 * Test 1: All Sofas
 */
export const TEST_ALL_SOFAS = {
  room: {
    width: 12.0,
    depth: 6.0,
    height: 2.6
  },
  style: "modern",
  layout: "layout_a",
  constraints: [],
  objects: [
    // All 4 sofa types in a row
    {
      id: "sofa",
      variant: "compact",
      material: "fabric_light",
      position: "front_left"
    },
    {
      id: "sofa",
      variant: "standard",
      material: "fabric_grey",
      position: "center"
    },
    {
      id: "sofa",
      variant: "luxury",
      material: "leather_brown",
      position: "front_right"
    },
    {
      id: "sofa",
      variant: "lounge",
      material: "leather_tan",
      position: "back_left"
    }
  ],
  budget: 15000,
  note: "All 4 sofa variants for comparison"
};

/**
 * Test 2: All Tables & Consoles
 */
export const TEST_ALL_TABLES = {
  room: {
    width: 10.0,
    depth: 6.0,
    height: 2.6
  },
  style: "modern",
  layout: "layout_a",
  constraints: [],
  objects: [
    // TV Consoles
    {
      id: "tv_console",
      variant: "compact",
      material: "wood_light",
      position: "back_left"
    },
    {
      id: "tv_console",
      variant: "standard",
      material: "wood_medium",
      position: "back_right"
    },
    {
      id: "tv_console",
      variant: "low",
      material: "wood_oak",
      wall: "north"
    },

    // Coffee Tables
    {
      id: "coffee_table",
      variant: "small",
      material: "wood_light",
      position: "front_left"
    },
    {
      id: "coffee_table",
      variant: "standard",
      material: "wood_dark",
      position: "center"
    },
    {
      id: "coffee_table",
      variant: "glass",
      material: "glass_clear",
      position: "front_right"
    }
  ],
  budget: 8000,
  note: "All TV consoles and coffee tables"
};

/**
 * Test 3: All Accessories
 */
export const TEST_ALL_ACCESSORIES = {
  room: {
    width: 8.0,
    depth: 6.0,
    height: 2.6
  },
  style: "modern",
  layout: "layout_a",
  constraints: [],
  objects: [
    // Lamps
    {
      id: "floor_lamp",
      variant: "minimal",
      material: "metal_black",
      position: "front_left"
    },
    {
      id: "floor_lamp",
      variant: "arc",
      material: "metal_brass",
      position: "front_right"
    },

    // Shelving
    {
      id: "shelving",
      variant: "low",
      material: "wood_light",
      position: "back_left"
    },
    {
      id: "shelving",
      variant: "tall",
      material: "wood_dark",
      wall: "north"
    },
    {
      id: "shelving",
      variant: "industrial",
      material: "metal_black",
      wall: "south"
    },

    // Side Tables
    {
      id: "side_table",
      variant: "small",
      material: "wood_light",
      position: "center"
    },
    {
      id: "side_table",
      variant: "record",
      material: "wood_walnut",
      position: "back_right"
    },

    // Rug
    {
      id: "rug",
      variant: "small",
      material: "neutral",
      position: "center"
    }
  ],
  budget: 6000,
  note: "All lamps, shelving, side tables, and rugs"
};

/**
 * Test 4: Single Row - Quick Compare
 */
export const TEST_SINGLE_ROW = {
  room: {
    width: 15.0,
    depth: 4.0,
    height: 2.6
  },
  style: "modern",
  layout: "layout_a",
  constraints: [],
  objects: [
    // One of each major category in a line
    {
      id: "sofa",
      variant: "luxury",
      material: "leather_brown",
      position: "front_left"
    },
    {
      id: "tv_console",
      variant: "standard",
      material: "wood_dark",
      position: "center"
    },
    {
      id: "coffee_table",
      variant: "glass",
      material: "glass_clear",
      position: "front_right"
    },
    {
      id: "floor_lamp",
      variant: "arc",
      material: "metal_brass",
      position: "back_left"
    },
    {
      id: "shelving",
      variant: "tall",
      material: "wood_dark",
      wall: "north"
    },
    {
      id: "side_table",
      variant: "record",
      material: "wood_walnut",
      position: "back_right"
    }
  ],
  budget: 10000,
  note: "One item from each category for quick testing"
};

/**
 * Test 5: Rotation Test - All Facing Same Direction
 */
export const TEST_ROTATION_GRID = {
  room: {
    width: 10.0,
    depth: 8.0,
    height: 2.6
  },
  style: "modern",
  layout: "layout_a",
  constraints: [],
  objects: [
    // Front row - all should face camera
    {
      id: "sofa",
      variant: "compact",
      material: "fabric_light",
      position: "front_left"
    },
    {
      id: "sofa",
      variant: "luxury",
      material: "leather_brown",
      position: "front_right"
    },

    // Middle row
    {
      id: "tv_console",
      variant: "standard",
      material: "wood_dark",
      position: "center"
    },
    {
      id: "coffee_table",
      variant: "glass",
      material: "glass_clear",
      position: "center"
    },

    // Back row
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
    }
  ],
  budget: 8000,
  note: "Grid layout to check if all face same direction"
};
