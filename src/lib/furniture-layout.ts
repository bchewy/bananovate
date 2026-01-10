import type { FurniturePlacement } from "./types";

// Furniture dimensions in meters [width, depth]
// Must stay in sync with kaelan/frontend/src/assetResolver.js ASSET_DIMENSIONS
export const FURNITURE_DIMENSIONS: Record<string, { w: number; d: number }> = {
  // Sofas
  "sofa.compact": { w: 1.8, d: 0.9 },
  "sofa.standard": { w: 2.4, d: 2.4 }, // L-shaped sectional
  "sofa.luxury": { w: 2.2, d: 1.0 },
  "sofa.lounge": { w: 0.9, d: 0.95 },
  // TV Consoles
  "tv_console.compact": { w: 1.2, d: 0.4 },
  "tv_console.standard": { w: 1.8, d: 0.45 },
  "tv_console.low": { w: 1.8, d: 0.45 },
  // Coffee Tables
  "coffee_table.small": { w: 0.9, d: 0.6 },
  "coffee_table.standard": { w: 1.2, d: 0.7 },
  "coffee_table.glass": { w: 1.1, d: 0.65 },
  // Lamps
  "floor_lamp.minimal": { w: 0.3, d: 0.3 },
  "floor_lamp.arc": { w: 0.4, d: 0.4 },
  // Shelving
  "shelving.low": { w: 1.0, d: 0.35 },
  "shelving.tall": { w: 1.0, d: 0.35 },
  "shelving.industrial": { w: 1.2, d: 0.4 },
  // Side Tables
  "side_table.small": { w: 0.5, d: 0.5 },
  "side_table.record": { w: 0.6, d: 0.5 },
  // Rugs
  "rug.small": { w: 1.5, d: 2.0 },
};

// Minimum clearance between non-overlapping items (meters)
const MIN_CLEARANCE = 0.3;
// Wall offset for items placed against walls
const WALL_OFFSET = 0.3;

interface BoundingBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface WorldPosition {
  x: number;
  z: number;
  width: number;
  depth: number;
}

/**
 * Convert normalized position (-1 to 1) to world position (meters)
 */
function normalizedToWorld(
  normX: number,
  normZ: number,
  roomWidth: number,
  roomDepth: number
): { x: number; z: number } {
  return {
    x: (normX * roomWidth) / 2,
    z: (normZ * roomDepth) / 2,
  };
}

/**
 * Convert world position back to normalized (-1 to 1)
 */
function worldToNormalized(
  worldX: number,
  worldZ: number,
  roomWidth: number,
  roomDepth: number
): { x: number; z: number } {
  return {
    x: (worldX * 2) / roomWidth,
    z: (worldZ * 2) / roomDepth,
  };
}

/**
 * Get furniture dimensions, with fallback for unknown items
 */
function getFurnitureDimensions(
  id: string,
  variant: string
): { w: number; d: number } {
  const key = `${id}.${variant}`;
  return FURNITURE_DIMENSIONS[key] || { w: 1.0, d: 1.0 };
}

/**
 * Get bounding box for a furniture piece in world coordinates
 */
function getBoundingBox(
  furniture: FurniturePlacement,
  roomWidth: number,
  roomDepth: number
): BoundingBox {
  const dims = getFurnitureDimensions(furniture.id, furniture.variant);
  const worldPos = normalizedToWorld(
    furniture.position.x,
    furniture.position.z,
    roomWidth,
    roomDepth
  );

  // Account for rotation (90° rotations swap width/depth)
  const rotation = furniture.rotation || 0;
  const isRotated90 = Math.abs(rotation % 180) > 45 && Math.abs(rotation % 180) < 135;
  const effectiveWidth = isRotated90 ? dims.d : dims.w;
  const effectiveDepth = isRotated90 ? dims.w : dims.d;

  return {
    minX: worldPos.x - effectiveWidth / 2,
    maxX: worldPos.x + effectiveWidth / 2,
    minZ: worldPos.z - effectiveDepth / 2,
    maxZ: worldPos.z + effectiveDepth / 2,
  };
}

/**
 * Check if two bounding boxes overlap (with optional clearance)
 */
function boxesOverlap(a: BoundingBox, b: BoundingBox, clearance = 0): boolean {
  return !(
    a.maxX + clearance < b.minX ||
    a.minX - clearance > b.maxX ||
    a.maxZ + clearance < b.minZ ||
    a.minZ - clearance > b.maxZ
  );
}

/**
 * Check if a bounding box is within room bounds
 */
function isWithinRoom(
  box: BoundingBox,
  roomWidth: number,
  roomDepth: number
): boolean {
  const halfWidth = roomWidth / 2;
  const halfDepth = roomDepth / 2;
  return (
    box.minX >= -halfWidth + WALL_OFFSET &&
    box.maxX <= halfWidth - WALL_OFFSET &&
    box.minZ >= -halfDepth + WALL_OFFSET &&
    box.maxZ <= halfDepth - WALL_OFFSET
  );
}

/**
 * Calculate minimum displacement to separate two overlapping boxes
 */
function calculateSeparation(
  movable: BoundingBox,
  fixed: BoundingBox,
  clearance: number
): { dx: number; dz: number } {
  // Calculate overlap on each axis
  const overlapX = Math.min(
    movable.maxX - fixed.minX + clearance,
    fixed.maxX - movable.minX + clearance
  );
  const overlapZ = Math.min(
    movable.maxZ - fixed.minZ + clearance,
    fixed.maxZ - movable.minZ + clearance
  );

  // Move along the axis with smaller overlap
  if (overlapX < overlapZ) {
    // Move along X
    const centerMovable = (movable.minX + movable.maxX) / 2;
    const centerFixed = (fixed.minX + fixed.maxX) / 2;
    const direction = centerMovable < centerFixed ? -1 : 1;
    return { dx: direction * overlapX, dz: 0 };
  } else {
    // Move along Z
    const centerMovable = (movable.minZ + movable.maxZ) / 2;
    const centerFixed = (fixed.minZ + fixed.maxZ) / 2;
    const direction = centerMovable < centerFixed ? -1 : 1;
    return { dx: 0, dz: direction * overlapZ };
  }
}

/**
 * Items that can overlap with other furniture (e.g., rugs go under things)
 */
const OVERLAPPABLE_ITEMS = ["rug"];

/**
 * Validate and fix furniture layout to prevent overlaps
 * Returns a new array with adjusted positions
 */
export function validateAndFixLayout(
  furniture: FurniturePlacement[],
  roomWidth: number,
  roomDepth: number
): { furniture: FurniturePlacement[]; fixes: string[] } {
  const fixes: string[] = [];
  const result = furniture.map((f) => ({ ...f, position: { ...f.position } }));

  // Sort by priority: larger items first (they're harder to move)
  const sortedIndices = result
    .map((f, i) => ({
      index: i,
      area:
        getFurnitureDimensions(f.id, f.variant).w *
        getFurnitureDimensions(f.id, f.variant).d,
    }))
    .sort((a, b) => b.area - a.area)
    .map((x) => x.index);

  // First pass: ensure all items are within room bounds
  for (const i of sortedIndices) {
    const item = result[i];
    let box = getBoundingBox(item, roomWidth, roomDepth);
    const halfWidth = roomWidth / 2;
    const halfDepth = roomDepth / 2;

    let adjusted = false;

    // Clamp to room bounds
    if (box.minX < -halfWidth + WALL_OFFSET) {
      const shift = -halfWidth + WALL_OFFSET - box.minX;
      item.position.x += (shift * 2) / roomWidth;
      adjusted = true;
    }
    if (box.maxX > halfWidth - WALL_OFFSET) {
      const shift = box.maxX - (halfWidth - WALL_OFFSET);
      item.position.x -= (shift * 2) / roomWidth;
      adjusted = true;
    }
    if (box.minZ < -halfDepth + WALL_OFFSET) {
      const shift = -halfDepth + WALL_OFFSET - box.minZ;
      item.position.z += (shift * 2) / roomDepth;
      adjusted = true;
    }
    if (box.maxZ > halfDepth - WALL_OFFSET) {
      const shift = box.maxZ - (halfDepth - WALL_OFFSET);
      item.position.z -= (shift * 2) / roomDepth;
      adjusted = true;
    }

    if (adjusted) {
      fixes.push(`Moved ${item.id} within room bounds`);
    }
  }

  // Second pass: resolve overlaps between items
  const maxIterations = 10;
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    let hasOverlap = false;

    for (let i = 0; i < result.length; i++) {
      const itemA = result[i];
      // Skip items that can overlap (like rugs)
      if (OVERLAPPABLE_ITEMS.includes(itemA.id)) continue;

      const boxA = getBoundingBox(itemA, roomWidth, roomDepth);

      for (let j = i + 1; j < result.length; j++) {
        const itemB = result[j];
        // Skip if either item can overlap
        if (OVERLAPPABLE_ITEMS.includes(itemB.id)) continue;

        const boxB = getBoundingBox(itemB, roomWidth, roomDepth);

        if (boxesOverlap(boxA, boxB, MIN_CLEARANCE)) {
          hasOverlap = true;

          // Move the smaller item
          const areaA =
            getFurnitureDimensions(itemA.id, itemA.variant).w *
            getFurnitureDimensions(itemA.id, itemA.variant).d;
          const areaB =
            getFurnitureDimensions(itemB.id, itemB.variant).w *
            getFurnitureDimensions(itemB.id, itemB.variant).d;

          const movableIndex = areaA < areaB ? i : j;
          const fixedIndex = areaA < areaB ? j : i;
          const movable = result[movableIndex];
          const fixed = result[fixedIndex];

          const movableBox = getBoundingBox(movable, roomWidth, roomDepth);
          const fixedBox = getBoundingBox(fixed, roomWidth, roomDepth);

          const separation = calculateSeparation(
            movableBox,
            fixedBox,
            MIN_CLEARANCE
          );

          // Apply separation in normalized coordinates
          movable.position.x += (separation.dx * 2) / roomWidth;
          movable.position.z += (separation.dz * 2) / roomDepth;

          // Clamp to valid range
          movable.position.x = Math.max(-0.95, Math.min(0.95, movable.position.x));
          movable.position.z = Math.max(-0.95, Math.min(0.95, movable.position.z));

          if (iteration === 0) {
            fixes.push(
              `Separated ${movable.id} from ${fixed.id} to prevent overlap`
            );
          }
        }
      }
    }

    if (!hasOverlap) break;
  }

  return { furniture: result, fixes };
}

/**
 * Calculate minimum room dimensions needed for a set of furniture
 */
export function calculateMinimumRoomSize(
  furniture: Array<{ id: string; variant: string }>
): { minWidth: number; minDepth: number } {
  let totalFootprint = 0;
  let maxItemWidth = 0;
  let maxItemDepth = 0;

  for (const item of furniture) {
    const dims = getFurnitureDimensions(item.id, item.variant);
    totalFootprint += dims.w * dims.d;
    maxItemWidth = Math.max(maxItemWidth, dims.w);
    maxItemDepth = Math.max(maxItemDepth, dims.d);
  }

  // Estimate minimum dimensions:
  // - Room needs to fit the largest single item with wall clearance
  // - Plus space for walkways between items
  const walkwaySpace = 0.8;
  const wallClearance = WALL_OFFSET * 2;

  // Rough estimate: sqrt of total footprint * 1.5 for spacing
  const sqrtFootprint = Math.sqrt(totalFootprint * 1.8);

  return {
    minWidth: Math.max(
      maxItemWidth + wallClearance + walkwaySpace,
      sqrtFootprint + wallClearance
    ),
    minDepth: Math.max(
      maxItemDepth + wallClearance + walkwaySpace,
      sqrtFootprint + wallClearance
    ),
  };
}
