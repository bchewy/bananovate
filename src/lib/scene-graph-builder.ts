export interface FloorPoint {
  x: number;
  z: number;
}

export interface SceneGraphRoom {
  width: number;
  depth: number;
  height: number;
  floorPolygon?: FloorPoint[];
}

export interface SceneGraphObject {
  
  id: string;
  variant: string;
  material: string;
  position?: string;
  orientation?: string;
  wall?: string;
  customUrl?: string;
}

export interface SceneGraph {
  room: SceneGraphRoom;
  style: string;
  layout: string;
  constraints: string[];
  objects: SceneGraphObject[];
  budget?: number;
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
