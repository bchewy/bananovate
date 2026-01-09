import * as THREE from 'three';

/**
 * Model Normalizer for ROOMTHINK
 *
 * Analyzes and normalizes model scales and orientations
 * to ensure consistent sizing and facing directions.
 */

/**
 * Model-specific normalization settings
 * Based on analysis of your actual model files
 */
export const MODEL_NORMALIZATIONS = {
  // Sofas - measured from actual models
  'sofa.compact': {
    scale: 0.028,  // 39m → 1.09m (smaller compact sofa)
    rotation: -Math.PI / 2,  // -90° (270°) - rotate to face forward
    yOffset: 0,
    notes: 'Canvas 2-seater - scaled smaller, rotated -90° to face forward'
  },
  'sofa.standard': {
    scale: 1.20,  // 2.97m → 3.56m (bigger L-shaped sectional)
    rotation: Math.PI,  // 180° - rotate to face forward
    yOffset: 0,
    notes: 'L-shaped sectional - rotated 180° and scaled bigger'
  },
  'sofa.luxury': {
    scale: 1.03,  // 2.13m → 2.2m (slightly bigger for luxury)
    rotation: Math.PI,  // 180° - model faces backward by default
    yOffset: 0,
    notes: 'Chesterfield - rotate to face forward ✓ REFERENCE'
  },
  'sofa.lounge': {
    scale: 0.06,  // 18m → 1.08m (smaller single armchair)
    rotation: Math.PI,  // 180° - rotate to face forward like Chesterfield
    yOffset: 0,
    notes: 'Single armchair - rotated 180° and scaled smaller'
  },

  // TV Consoles - measured
  'tv_console.compact': {
    scale: 1.20,  // 1.25m → 1.50m (bigger compact console)
    rotation: 0,
    yOffset: 0,
    notes: 'Compact 2-section - scaled up to standard TV console size'
  },
  'tv_console.standard': {
    scale: 0.86,  // 2.10m → 1.8m target
    rotation: 0,  // 0° - no rotation, faces forward by default
    yOffset: 0,
    notes: 'Standard 3-section - no rotation needed'
  },
  'tv_console.low': {
    scale: 0.99,  // 1.81m → 1.79m (standard TV console size)
    rotation: 0,  // 0° - no rotation, faces forward by default
    yOffset: 0,
    notes: 'Low profile - no rotation needed'
  },

  // Coffee Tables
  'coffee_table.small': {
    scale: 0.00108,  // 625m → 0.67m (smaller coffee table)
    rotation: 0,
    yOffset: 0,
    notes: 'MASSIVE! 625m wide - scaled much smaller'
  },
  'coffee_table.standard': {
    scale: 0.20,  // 6.08m → 1.2m target (1.2/6.08 = 0.197)
    rotation: 0,
    yOffset: 0,
    notes: 'Measured 6.08m wide - scale to standard coffee table size'
  },
  'coffee_table.glass': {
    scale: 0.00090,  // 1316m → 1.18m (much smaller glass table, more visible)
    rotation: 0,
    yOffset: 0,
    notes: 'HUGE - 1316m original, scaled much smaller but more visible'
  },

  // Lamps - measured
  'floor_lamp.minimal': {
    scale: 0.80,  // Scale to ~1.6m height
    rotation: 0,  // 0° - default front orientation
    yOffset: 0,
    notes: 'Default front orientation'
  },
  'floor_lamp.arc': {
    scale: 0.90,  // 2.00m → 1.8m
    rotation: 0,  // 0° - default front orientation
    yOffset: 0,
    notes: 'Measured 2.00m height, default front orientation'
  },

  // Shelving
  'shelving.low': {
    scale: 0.13,  // 7.07m → 0.9m target (0.9/7.07 = 0.127)
    rotation: 0,  // 0° - side faces forward, let wall rotation handle orientation
    yOffset: 0,
    notes: 'Measured 7.07m height - 0° so side faces forward'
  },
  'shelving.tall': {
    scale: 0.22,  // 8.18m → 1.8m (1.8/8.18 = 0.22)
    rotation: 0,  // 0° - side faces forward, let wall rotation handle orientation
    yOffset: 0,
    notes: 'WAY too tall - 8.18m! Scaling to 1.8m, 0° so side faces forward'
  },
  'shelving.industrial': {
    scale: 0.84,  // 2.14m → 1.8m target (1.8/2.14 = 0.84)
    rotation: 0,  // 0° - side faces forward, let wall rotation handle orientation
    yOffset: 0,
    notes: 'Measured 2.14m height - 0° so side faces forward'
  },

  // Side Tables - measured
  'side_table.small': {
    scale: 0.14,  // 3.55m → 0.5m target (0.5/3.55 = 0.141)
    rotation: 0,  // 0° - default front orientation
    yOffset: 0,
    notes: 'Measured 3.55m wide - default front orientation'
  },
  'side_table.record': {
    scale: 1.28,  // 0.47m → 0.6m target (0.6/0.47 = 1.28)
    rotation: 0,  // 0° - default front orientation
    yOffset: 0,
    notes: 'Measured 0.47m - default front orientation'
  },

  // Rugs
  'rug.small': {
    scale: 0.37,  // 4.07m → 1.5m (1.5/4.07 = 0.37)
    rotation: 0,
    yOffset: 0,
    notes: 'Too big - 4.07m wide'
  }
};

/**
 * Analyze a loaded model's actual dimensions
 */
export function analyzeModel(model) {
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);

  return {
    width: size.x,
    height: size.y,
    depth: size.z,
    center: center,
    boundingBox: box
  };
}

/**
 * Normalize a model's scale, rotation, and position
 */
export function normalizeModel(model, modelKey) {
  const normalization = MODEL_NORMALIZATIONS[modelKey];

  if (!normalization) {
    console.warn(`No normalization found for ${modelKey}`);
    return model;
  }

  // Analyze current dimensions
  const analysis = analyzeModel(model);

  console.log(`Model ${modelKey} original dimensions:`, {
    width: analysis.width.toFixed(2),
    height: analysis.height.toFixed(2),
    depth: analysis.depth.toFixed(2)
  });

  // Apply scale FIRST
  if (normalization.scale !== 1.0) {
    model.scale.set(
      normalization.scale,
      normalization.scale,
      normalization.scale
    );
    console.log(`✓ Scaled ${modelKey} by ${normalization.scale}x`);
  }

  // Apply rotation (Y-axis for facing direction)
  if (normalization.rotation !== 0) {
    model.rotation.y = normalization.rotation;
    console.log(`✓ Rotated ${modelKey} by ${(normalization.rotation * 180 / Math.PI).toFixed(0)}°`);
  }

  // Floor align: place bottom of model at Y=0
  const box = new THREE.Box3().setFromObject(model);
  const minY = box.min.y;

  // Move model up so its bottom is at Y=0
  if (minY < 0) {
    model.position.y = -minY;
    console.log(`✓ Floor-aligned ${modelKey} (raised ${(-minY).toFixed(3)}m)`);
  } else if (minY > 0.01) {
    model.position.y = -minY;
    console.log(`✓ Floor-aligned ${modelKey} (lowered ${minY.toFixed(3)}m)`);
  }

  // Apply custom Y offset if specified (after floor alignment)
  if (normalization.yOffset !== 0) {
    model.position.y += normalization.yOffset;
    console.log(`✓ Custom Y-offset ${modelKey} by ${normalization.yOffset}m`);
  }

  return model;
}

/**
 * Auto-detect and suggest normalization for a model
 * Useful for analyzing new models
 */
export function suggestNormalization(model, modelKey, expectedSize) {
  const analysis = analyzeModel(model);

  // Calculate scale based on expected width
  const suggestedScale = expectedSize.width / analysis.width;

  // Check if model is rotated 90° based on width/depth ratio
  const aspectRatio = analysis.width / analysis.depth;
  let suggestedRotation = 0;

  if (aspectRatio < 0.7 || aspectRatio > 1.3) {
    // Likely needs rotation
    if (analysis.depth > analysis.width * 1.5) {
      suggestedRotation = Math.PI / 2; // 90°
    }
  }

  const suggestion = {
    modelKey,
    currentDimensions: {
      width: analysis.width.toFixed(2),
      height: analysis.height.toFixed(2),
      depth: analysis.depth.toFixed(2)
    },
    expectedDimensions: expectedSize,
    suggestedScale: suggestedScale.toFixed(2),
    suggestedRotation: suggestedRotation,
    suggestedYOffset: -analysis.boundingBox.min.y
  };

  console.log('=== Normalization Suggestion ===');
  console.log(JSON.stringify(suggestion, null, 2));

  return suggestion;
}

/**
 * Batch analyze all models in a scene
 */
export function analyzeScene(scene) {
  const models = [];

  scene.traverse((object) => {
    if (object.userData.isRoomObject && object.userData.objectId) {
      const analysis = analyzeModel(object);
      models.push({
        id: object.userData.objectId,
        dimensions: {
          width: analysis.width.toFixed(2),
          height: analysis.height.toFixed(2),
          depth: analysis.depth.toFixed(2)
        },
        position: {
          x: object.position.x.toFixed(2),
          y: object.position.y.toFixed(2),
          z: object.position.z.toFixed(2)
        },
        rotation: (object.rotation.y * 180 / Math.PI).toFixed(0) + '°'
      });
    }
  });

  console.table(models);
  return models;
}
