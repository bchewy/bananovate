/**
 * Scene Graph Schema for ROOMTHINK
 *
 * This is the contract between Gemini Live (scene planner)
 * and the 3D renderer. The LLM outputs this JSON structure,
 * and the renderer must deterministically generate the scene.
 */

export const SCENE_GRAPH_SCHEMA = {
  type: "object",
  required: ["room", "style", "layout", "objects"],
  properties: {
    room: {
      type: "object",
      required: ["width", "depth", "height"],
      properties: {
        width: { type: "number", description: "Room width in meters" },
        depth: { type: "number", description: "Room depth in meters" },
        height: { type: "number", description: "Room height in meters (typically 2.6m for HDB)" }
      }
    },
    style: {
      type: "string",
      enum: ["japandi", "minimalist", "scandinavian", "modern", "industrial"],
      description: "Overall design style"
    },
    layout: {
      type: "string",
      enum: ["layout_a", "layout_b", "layout_c"],
      description: "Predefined furniture arrangement pattern"
    },
    constraints: {
      type: "array",
      items: {
        type: "string",
        enum: ["window_north", "window_east", "window_south", "window_west", "narrow_walkway", "low_ceiling", "pillar"]
      },
      description: "Spatial constraints affecting layout"
    },
    objects: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "variant", "material"],
        properties: {
          id: {
            type: "string",
            enum: ["sofa", "tv_console", "coffee_table", "floor_lamp", "shelving", "side_table", "rug"],
            description: "Furniture type identifier"
          },
          variant: {
            type: "string",
            enum: [
              // Sofa variants
              "compact", "standard", "luxury", "lounge",
              // TV console variants
              "low",
              // Coffee table variants
              "small", "glass",
              // Lamp variants
              "minimal", "arc",
              // Shelving variants
              "tall", "industrial",
              // Side table variants
              "record"
            ],
            description: "Size/style variant (e.g., 'compact', 'standard', 'luxury', 'low', 'tall')"
          },
          material: {
            type: "string",
            description: "Material variant (e.g., 'fabric_light', 'wood_dark', 'metal_black')"
          },
          position: {
            type: "string",
            enum: ["center", "left", "right", "back_left", "back_right", "front_left", "front_right"],
            description: "Semantic position in room (optional, used with layout rules)"
          },
          orientation: {
            type: "string",
            enum: ["facing_tv", "facing_window", "facing_door", "facing_center", "against_wall"],
            description: "Semantic orientation (optional)"
          },
          wall: {
            type: "string",
            enum: ["north", "south", "east", "west"],
            description: "Which wall the object is against (for wall-mounted items)"
          }
        }
      }
    },
    budget: {
      type: "number",
      description: "Estimated budget in SGD (optional, for cost-aware reasoning)"
    }
  }
};

/**
 * Example scene graph for testing
 */
export const EXAMPLE_SCENE = {
  room: {
    width: 3.8,
    depth: 4.2,
    height: 2.6
  },
  style: "japandi",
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
    }
  ],
  budget: 3500
};

/**
 * Validates a scene graph against the schema
 */
export function validateSceneGraph(sceneGraph) {
  const errors = [];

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
    errors
  };
}
