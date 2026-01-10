import type { ScaledMeasurements, StyleId } from "./types";

export interface SceneGraphRoom {
  width: number;
  depth: number;
  height: number;
}

export interface SceneGraphObject {
  id: string;
  variant: string;
  material: string;
  position?: string;
  orientation?: string;
  wall?: string;
}

export interface SceneGraph {
  room: SceneGraphRoom;
  style: string;
  layout: string;
  constraints: string[];
  objects: SceneGraphObject[];
  budget?: number;
}

const CEILING_HEIGHT_MAP: Record<string, number> = {
  low: 2.4,
  standard: 2.6,
  high: 3.0,
};

const STYLE_MAP: Record<StyleId, string> = {
  "modern-minimal": "minimalist",
  "cozy-warm": "japandi",
  scandinavian: "scandinavian",
};

const FURNITURE_PRESETS: Record<string, SceneGraphObject[]> = {
  minimalist: [
    {
      id: "sofa",
      variant: "compact",
      material: "fabric_light",
      position: "center",
      orientation: "facing_tv",
    },
    {
      id: "tv_console",
      variant: "low",
      material: "wood_light",
      wall: "north",
    },
    {
      id: "coffee_table",
      variant: "small",
      material: "wood_light",
      position: "center",
    },
    {
      id: "floor_lamp",
      variant: "minimal",
      material: "metal_black",
      position: "back_left",
    },
  ],
  japandi: [
    {
      id: "sofa",
      variant: "lounge",
      material: "fabric_light",
      position: "center",
      orientation: "facing_tv",
    },
    {
      id: "tv_console",
      variant: "low",
      material: "wood_oak",
      wall: "north",
    },
    {
      id: "coffee_table",
      variant: "small",
      material: "wood_light",
      position: "center",
    },
    {
      id: "floor_lamp",
      variant: "minimal",
      material: "white",
      position: "back_right",
    },
    {
      id: "shelving",
      variant: "low",
      material: "wood_light",
      wall: "west",
    },
  ],
  scandinavian: [
    {
      id: "sofa",
      variant: "standard",
      material: "fabric_grey",
      position: "center",
      orientation: "facing_tv",
    },
    {
      id: "tv_console",
      variant: "low",
      material: "wood_light",
      wall: "north",
    },
    {
      id: "coffee_table",
      variant: "small",
      material: "wood_light",
      position: "center",
    },
    {
      id: "floor_lamp",
      variant: "arc",
      material: "metal_chrome",
      position: "back_left",
    },
    {
      id: "rug",
      variant: "small",
      material: "neutral",
      position: "center",
    },
  ],
  modern: [
    {
      id: "sofa",
      variant: "standard",
      material: "fabric_dark",
      position: "center",
      orientation: "facing_tv",
    },
    {
      id: "tv_console",
      variant: "standard",
      material: "wood_dark",
      wall: "north",
    },
    {
      id: "coffee_table",
      variant: "glass",
      material: "glass_clear",
      position: "center",
    },
    {
      id: "floor_lamp",
      variant: "arc",
      material: "metal_black",
      position: "back_left",
    },
    {
      id: "shelving",
      variant: "tall",
      material: "wood_dark",
      wall: "east",
    },
  ],
  industrial: [
    {
      id: "sofa",
      variant: "standard",
      material: "leather_brown",
      position: "center",
      orientation: "facing_tv",
    },
    {
      id: "tv_console",
      variant: "standard",
      material: "wood_medium",
      wall: "north",
    },
    {
      id: "coffee_table",
      variant: "standard",
      material: "wood_dark",
      position: "center",
    },
    {
      id: "shelving",
      variant: "industrial",
      material: "metal_black",
      wall: "east",
    },
    {
      id: "floor_lamp",
      variant: "minimal",
      material: "metal_black",
      position: "back_right",
    },
  ],
};

function calculateRoomDimensions(measurements: ScaledMeasurements): {
  width: number;
  depth: number;
} {
  const { walls, layoutType, floorAreaRangeM2 } = measurements;

  if (walls.length >= 2) {
    const wallLengths = walls.map((w) => {
      const avg = (w.lengthRangeMm.min + w.lengthRangeMm.max) / 2;
      return avg / 1000;
    });

    if (layoutType === "rectangular" && walls.length >= 4) {
      const sortedLengths = [...wallLengths].sort((a, b) => b - a);
      return {
        width: sortedLengths[0],
        depth: sortedLengths[2] || sortedLengths[1],
      };
    }

    return {
      width: wallLengths[0] || 4.0,
      depth: wallLengths[1] || wallLengths[0] || 4.0,
    };
  }

  const avgArea = (floorAreaRangeM2.min + floorAreaRangeM2.max) / 2;
  const side = Math.sqrt(avgArea);
  return { width: side, depth: side };
}

function getConstraintsFromLayout(
  layoutType: ScaledMeasurements["layoutType"]
): string[] {
  const constraints: string[] = [];

  if (layoutType === "l-shaped") {
    constraints.push("narrow_walkway");
  }

  constraints.push("window_east");

  return constraints;
}

export function buildSceneGraph(
  measurements: ScaledMeasurements,
  styleId: StyleId
): SceneGraph {
  const { width, depth } = calculateRoomDimensions(measurements);
  const height = CEILING_HEIGHT_MAP[measurements.ceilingHeight] || 2.6;

  const kaelanStyle = STYLE_MAP[styleId] || "minimalist";

  const furniture = FURNITURE_PRESETS[kaelanStyle] || FURNITURE_PRESETS.minimalist;

  const constraints = getConstraintsFromLayout(measurements.layoutType);

  return {
    room: {
      width: Math.max(3.0, Math.min(width, 8.0)),
      depth: Math.max(3.0, Math.min(depth, 8.0)),
      height,
    },
    style: kaelanStyle,
    layout: "layout_a",
    constraints,
    objects: furniture,
    budget: 5000,
  };
}

export function validateSceneGraph(sceneGraph: SceneGraph): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!sceneGraph.room) {
    errors.push("Missing required field: room");
  } else {
    if (!sceneGraph.room.width || sceneGraph.room.width <= 0) {
      errors.push("Invalid room.width");
    }
    if (!sceneGraph.room.depth || sceneGraph.room.depth <= 0) {
      errors.push("Invalid room.depth");
    }
    if (!sceneGraph.room.height || sceneGraph.room.height <= 0) {
      errors.push("Invalid room.height");
    }
  }

  if (!sceneGraph.style) {
    errors.push("Missing required field: style");
  }

  if (!sceneGraph.layout) {
    errors.push("Missing required field: layout");
  }

  if (!Array.isArray(sceneGraph.objects)) {
    errors.push("Missing or invalid field: objects (must be array)");
  } else {
    sceneGraph.objects.forEach((obj, index) => {
      if (!obj.id) {
        errors.push(`Object ${index}: missing id`);
      }
      if (!obj.variant) {
        errors.push(`Object ${index}: missing variant`);
      }
      if (!obj.material) {
        errors.push(`Object ${index}: missing material`);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
