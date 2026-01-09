/**
 * Asset Resolution Layer for ROOMTHINK
 *
 * Maps scene graph objects to actual 3D asset paths.
 * Enforces scale consistency, style coherence, and performance budget.
 *
 * This layer sits between the scene graph and the renderer,
 * ensuring that semantic descriptions map to valid assets.
 */

/**
 * Asset registry mapping object specs to actual file paths
 * Updated to match your downloaded models!
 */
export const ASSET_REGISTRY = {
  // Sofas - 4 variants with different styles
  'sofa.compact': '/models/canvas_two_section_sofa.glb',
  'sofa.standard': '/models/three_section_L_sofa.glb',
  'sofa.luxury': '/models/chesterfield_sofa.glb',
  'sofa.lounge': '/models/single_seat_lounge_sofa.glb',

  // TV Consoles - 3 variants
  'tv_console.compact': '/models/2_section_compact_TV_console_medium_height.glb',
  'tv_console.standard': '/models/rectangle_3_section_TV_console.glb',
  'tv_console.low': '/models/rectangle_3_section_TV_console_short_legs.glb',

  // Coffee Tables - 3 variants
  'coffee_table.small': '/models/coffee_table_small.glb',
  'coffee_table.standard': '/models/coffee_table_standard.glb',
  'coffee_table.glass': '/models/coffee_table_glass.glb',

  // Floor Lamps - 2 variants
  'floor_lamp.minimal': '/models/floor_lamp_minimal.glb',
  'floor_lamp.arc': '/models/floor_lamp_arc.glb',

  // Shelving - 3 variants
  'shelving.low': '/models/small_shelve.glb',
  'shelving.tall': '/models/tall_shelve.glb',
  'shelving.industrial': '/models/steel_frame_shelves.glb',

  // Side Tables - 2 variants
  'side_table.small': '/models/side_table_small.glb',
  'side_table.record': '/models/side_record_table.glb',

  // Rugs
  'rug.small': '/models/rug_small.glb'
};

/**
 * Material color overrides for when same model is used with different materials
 */
export const MATERIAL_COLORS = {
  // Fabric colors
  'fabric_light': 0xe8dcc4,
  'fabric_dark': 0x4a4a4a,
  'fabric_grey': 0x8c8c8c,
  'fabric_blue': 0x4a6fa5,

  // Wood finishes
  'wood_light': 0xd4a574,
  'wood_dark': 0x6b4423,
  'wood_medium': 0x9b6b3f,
  'wood_walnut': 0x5c4033,

  // Metal finishes
  'metal_black': 0x2c2c2c,
  'metal_brass': 0xb5a642,
  'metal_chrome': 0xc0c0c0,

  // Glass
  'glass_clear': 0xffffff,
  'glass_tinted': 0x8b9dc3,

  // Leather
  'leather_brown': 0x8b4513,
  'leather_black': 0x1a1a1a,
  'leather_tan': 0xd2b48c
};

/**
 * Known physical dimensions for assets (in meters)
 * Used for layout validation and collision avoidance
 */
export const ASSET_DIMENSIONS = {
  // [width, height, depth]
  // Sofas
  'sofa.compact': [1.8, 0.8, 0.9],      // Canvas 2-seater
  'sofa.standard': [2.4, 0.85, 2.4],    // L-shaped sectional
  'sofa.luxury': [2.2, 0.9, 1.0],       // Chesterfield
  'sofa.lounge': [0.9, 0.85, 0.95],     // Single armchair

  // TV Consoles
  'tv_console.compact': [1.2, 0.6, 0.4],
  'tv_console.standard': [1.8, 0.6, 0.45],
  'tv_console.low': [1.8, 0.45, 0.45],

  // Coffee Tables
  'coffee_table.small': [0.9, 0.4, 0.6],
  'coffee_table.standard': [1.2, 0.45, 0.7],
  'coffee_table.glass': [1.1, 0.4, 0.65],

  // Lamps
  'floor_lamp.minimal': [0.3, 1.6, 0.3],
  'floor_lamp.arc': [0.4, 1.8, 0.4],

  // Shelving
  'shelving.low': [1.0, 0.9, 0.35],
  'shelving.tall': [1.0, 1.8, 0.35],
  'shelving.industrial': [1.2, 1.6, 0.4],

  // Side Tables
  'side_table.small': [0.5, 0.5, 0.5],
  'side_table.record': [0.6, 0.7, 0.5],

  // Rugs
  'rug.small': [1.5, 0.02, 2.0]
};

/**
 * Asset resolution class
 */
export class AssetResolver {
  constructor() {
    this.registry = ASSET_REGISTRY;
    this.materialColors = MATERIAL_COLORS;
    this.dimensions = ASSET_DIMENSIONS;
  }

  /**
   * Resolve an object specification to an asset path
   */
  resolve(objectSpec) {
    const { id, variant, material } = objectSpec;
    const key = `${id}.${variant}.${material}`;

    if (this.registry[key]) {
      return {
        path: this.registry[key],
        materialColor: this.materialColors[material] || null,
        dimensions: this.dimensions[`${id}.${variant}`] || null
      };
    }

    // Try fallback without material
    const fallbackKey = `${id}.${variant}`;
    for (const registryKey in this.registry) {
      if (registryKey.startsWith(fallbackKey)) {
        console.warn(`Asset not found for ${key}, using fallback: ${registryKey}`);
        return {
          path: this.registry[registryKey],
          materialColor: this.materialColors[material] || null,
          dimensions: this.dimensions[fallbackKey] || null
        };
      }
    }

    throw new Error(`No asset found for: ${key}`);
  }

  /**
   * Validate that all objects in a scene graph can be resolved
   */
  validateScene(sceneGraph) {
    const issues = [];

    sceneGraph.objects.forEach((obj, index) => {
      try {
        this.resolve(obj);
      } catch (error) {
        issues.push({
          index,
          object: obj,
          error: error.message
        });
      }
    });

    return {
      valid: issues.length === 0,
      issues
    };
  }

  /**
   * Get all available variants for a given furniture type
   */
  getVariants(furnitureId) {
    const variants = new Set();

    for (const key in this.registry) {
      if (key.startsWith(furnitureId + '.')) {
        const parts = key.split('.');
        if (parts.length >= 2) {
          variants.add(parts[1]);
        }
      }
    }

    return Array.from(variants);
  }

  /**
   * Get all available materials for a given furniture type + variant
   */
  getMaterials(furnitureId, variant) {
    const materials = new Set();
    const prefix = `${furnitureId}.${variant}.`;

    for (const key in this.registry) {
      if (key.startsWith(prefix)) {
        const parts = key.split('.');
        if (parts.length >= 3) {
          materials.add(parts[2]);
        }
      }
    }

    return Array.from(materials);
  }

  /**
   * Calculate total performance cost of a scene
   * (simple heuristic based on object count and complexity)
   */
  calculatePerformanceCost(sceneGraph) {
    const costs = {
      sofa: 3,
      tv_console: 2,
      coffee_table: 1,
      floor_lamp: 1,
      shelving: 2,
      side_table: 1,
      rug: 1
    };

    let totalCost = 0;
    sceneGraph.objects.forEach(obj => {
      totalCost += costs[obj.id] || 1;
    });

    return {
      cost: totalCost,
      budget: 20, // Max recommended objects for mobile
      withinBudget: totalCost <= 20,
      percentage: (totalCost / 20) * 100
    };
  }
}

/**
 * Singleton instance
 */
export const assetResolver = new AssetResolver();
