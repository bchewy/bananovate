import type {
  CornerPerspective,
  FurniturePlacement,
  RoomConcept,
  WallFeature,
} from "./types";
import { calculateMinimumRoomSize } from "./furniture-layout";

// Which walls are visible from each corner perspective
export const WALL_VISIBILITY: Record<
  CornerPerspective,
  { visible: ("north" | "south" | "east" | "west")[]; facing: string }
> = {
  NE: { visible: ["west", "south"], facing: "southwest" },
  NW: { visible: ["east", "south"], facing: "southeast" },
  SE: { visible: ["west", "north"], facing: "northwest" },
  SW: { visible: ["east", "north"], facing: "northeast" },
};

// Corner labels for display
export const CORNER_LABELS: Record<CornerPerspective, string> = {
  NE: "Northeast Corner",
  NW: "Northwest Corner",
  SE: "Southeast Corner",
  SW: "Southwest Corner",
};

/**
 * Convert relative position (0-1) to natural language description
 * Accounts for viewing perspective to flip left/right appropriately
 */
export function getPositionDescription(
  relativePosition: number,
  wall: "north" | "south" | "east" | "west",
  perspective: CornerPerspective
): string {
  const viewingFromEast = perspective.includes("E");
  const viewingFromNorth = perspective.startsWith("N");

  // Determine if we need to flip the position description based on viewing angle
  let effectivePosition = relativePosition;

  // For north/south walls: flip if viewing from east side
  if ((wall === "north" || wall === "south") && viewingFromEast) {
    effectivePosition = 1 - relativePosition;
  }
  // For east/west walls: flip if viewing from north side
  if ((wall === "east" || wall === "west") && viewingFromNorth) {
    effectivePosition = 1 - relativePosition;
  }

  if (effectivePosition < 0.2) return "far left side";
  if (effectivePosition < 0.4) return "left of center";
  if (effectivePosition < 0.6) return "centered";
  if (effectivePosition < 0.8) return "right of center";
  return "far right side";
}

/**
 * Convert relative width to natural language description
 */
export function getWidthDescription(relativeWidth: number): string {
  if (relativeWidth < 0.15) return "narrow";
  if (relativeWidth < 0.25) return "standard";
  if (relativeWidth < 0.4) return "wide";
  return "very wide";
}

/**
 * Generate prompt section describing wall features visible from a perspective
 * Returns detailed, imperative descriptions to ensure features appear in generated images
 */
export function generateWallFeaturePrompt(
  wallFeatures: RoomConcept["wallFeatures"],
  perspective: CornerPerspective
): string {
  const { visible } = WALL_VISIBILITY[perspective];
  const descriptions: string[] = [];

  for (const wall of visible) {
    const features = wallFeatures[wall];
    if (!features || features.length === 0) {
      descriptions.push(`${wall.toUpperCase()} WALL: Solid wall with no openings`);
      continue;
    }

    for (const feature of features) {
      const posDesc = getPositionDescription(
        feature.relativePosition,
        wall,
        perspective
      );
      const widthDesc = getWidthDescription(feature.relativeWidth);

      // More emphatic descriptions based on feature type
      if (feature.type === "door") {
        descriptions.push(
          `${wall.toUpperCase()} WALL: **DOOR** - You MUST show a door at the ${posDesc} of this wall. Standard door frame, ${widthDesc} width, floor to ~2m height.`
        );
      } else if (feature.type === "window") {
        descriptions.push(
          `${wall.toUpperCase()} WALL: **WINDOW** - You MUST show a window at the ${posDesc} of this wall. ${widthDesc} width, natural light coming through.`
        );
      } else if (feature.type === "opening") {
        descriptions.push(
          `${wall.toUpperCase()} WALL: **OPENING** - You MUST show an open passageway/archway at the ${posDesc} of this wall.`
        );
      }
    }
  }

  return descriptions.join("\n");
}

/**
 * Generate a room structure description for consistency across perspectives
 */
export function generateRoomStructurePrompt(
  wallFeatures: RoomConcept["wallFeatures"],
  dimensions: { widthM: number; depthM: number; heightM: number }
): string {
  const allFeatures: string[] = [];

  for (const [wall, features] of Object.entries(wallFeatures)) {
    if (features && features.length > 0) {
      for (const f of features) {
        allFeatures.push(`${f.type} on ${wall} wall at ${Math.round(f.relativePosition * 100)}%`);
      }
    }
  }

  return `ROOM STRUCTURE (MUST be consistent in all generated views):
- Floor area: approximately ${(dimensions.widthM * dimensions.depthM).toFixed(0)} square meters
- Room shape: ${dimensions.widthM.toFixed(1)}m wide × ${dimensions.depthM.toFixed(1)}m deep × ${dimensions.heightM.toFixed(1)}m ceiling
- Architectural features: ${allFeatures.length > 0 ? allFeatures.join(", ") : "no doors/windows detected"}

This is a REAL room from photos. The doors, windows, and proportions MUST match exactly.`;
}

/**
 * Describe furniture position relative to the viewing perspective
 */
export function describeFurniturePosition(
  furniture: FurniturePlacement,
  perspective: CornerPerspective
): string {
  const { x, z } = furniture.position;
  const { visible, facing } = WALL_VISIBILITY[perspective];

  // Determine position in natural language relative to viewing angle
  let positionDesc = "";

  // Determine left-right based on x and perspective
  const isViewingFromEast = perspective.includes("E");
  const effectiveX = isViewingFromEast ? -x : x;

  if (effectiveX < -0.3) {
    positionDesc = "on the left side";
  } else if (effectiveX > 0.3) {
    positionDesc = "on the right side";
  } else {
    positionDesc = "in the center";
  }

  // Determine near-far based on z and perspective
  const isViewingFromNorth = perspective.startsWith("N");
  const effectiveZ = isViewingFromNorth ? -z : z;

  if (effectiveZ < -0.3) {
    positionDesc += ", near the back";
  } else if (effectiveZ > 0.3) {
    positionDesc += ", near the front";
  }

  // Add wall placement if specified
  if (furniture.primaryWall) {
    const wallVisible = visible.includes(furniture.primaryWall);
    if (wallVisible) {
      positionDesc += `, against the ${furniture.primaryWall} wall`;
    } else {
      positionDesc += `, positioned toward the ${furniture.primaryWall} wall (partially visible)`;
    }
  }

  return positionDesc;
}

/**
 * Map wall IDs from scan (wall_1, wall_2, etc.) to cardinal directions
 * This is a heuristic based on typical room scanning patterns
 */
export function mapWallsToCardinal(
  walls: Array<{ id: string; features?: WallFeature[] }>
): RoomConcept["wallFeatures"] {
  const result: RoomConcept["wallFeatures"] = {
    north: [],
    south: [],
    east: [],
    west: [],
  };

  // Simple mapping: assume walls are scanned in order (north, east, south, west)
  // or based on wall count
  const cardinalOrder: ("north" | "east" | "south" | "west")[] = [
    "north",
    "east",
    "south",
    "west",
  ];

  walls.forEach((wall, index) => {
    const cardinal = cardinalOrder[index % 4];
    if (wall.features) {
      result[cardinal] = wall.features;
    }
  });

  return result;
}

/**
 * Calculate room dimensions from scaled measurements
 * Uses actual measured values without artificial caps
 * Optionally enforces minimum size based on furniture that will be placed
 */
export function calculateRoomDimensions(
  measurements: {
    walls: Array<{ lengthRangeMm: { min: number; max: number } }>;
    floorAreaRangeM2?: { min: number; max: number };
    ceilingHeight: "low" | "standard" | "high";
  },
  furniture?: Array<{ id: string; variant: string }>
): { widthM: number; depthM: number; heightM: number } {
  const wallLengths = measurements.walls.map((w) => {
    const avgMm = (w.lengthRangeMm.min + w.lengthRangeMm.max) / 2;
    return avgMm / 1000; // Convert to meters
  });

  // Use actual wall lengths if available, with reasonable fallbacks
  let widthM = wallLengths[0] || 4;
  let depthM = wallLengths[1] || wallLengths[0] || 4;

  // If we have floor area, use it to validate/adjust dimensions
  if (measurements.floorAreaRangeM2) {
    const avgArea = (measurements.floorAreaRangeM2.min + measurements.floorAreaRangeM2.max) / 2;
    const calculatedArea = widthM * depthM;

    // If calculated area is way off from measured, adjust proportionally
    if (calculatedArea > 0 && Math.abs(calculatedArea - avgArea) / avgArea > 0.3) {
      const scaleFactor = Math.sqrt(avgArea / calculatedArea);
      widthM *= scaleFactor;
      depthM *= scaleFactor;
    }
  }

  // Calculate minimum room size based on furniture if provided
  if (furniture && furniture.length > 0) {
    const minSize = calculateMinimumRoomSize(furniture);
    widthM = Math.max(widthM, minSize.minWidth);
    depthM = Math.max(depthM, minSize.minDepth);
  }

  // Apply absolute minimum thresholds (no max caps - rooms can be large)
  widthM = Math.max(3, widthM); // Raised from 2 to 3 for realistic room size
  depthM = Math.max(3, depthM);

  const heightMap = { low: 2.4, standard: 2.6, high: 3.0 };
  const heightM = heightMap[measurements.ceilingHeight] || 2.6;

  return { widthM, depthM, heightM };
}

/**
 * Generate the full furniture prompt section for image generation
 */
export function generateFurniturePrompt(
  furniture: FurniturePlacement[],
  perspective: CornerPerspective
): string {
  return furniture
    .map((f, i) => {
      const posDesc = describeFurniturePosition(f, perspective);
      return `${i + 1}. ${f.id.toUpperCase()} (${f.variant}, ${f.material}): ${posDesc}`;
    })
    .join("\n");
}
