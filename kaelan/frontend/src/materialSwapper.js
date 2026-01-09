import * as THREE from 'three';

/**
 * Material Swapper for ROOMTHINK
 *
 * Allows runtime material changes on loaded models.
 * This means you can use ONE model file (e.g., sofa_compact.glb)
 * and dynamically change its materials (fabric_light, fabric_dark, leather, etc.)
 *
 * Benefits:
 * - Fewer model files to download
 * - Instant material switching
 * - Smaller asset bundle
 * - Support for Gemini "change this to darker wood" commands
 */

export class MaterialSwapper {
  constructor() {
    this.materialLibrary = this.createMaterialLibrary();
  }

  /**
   * Create a library of reusable materials
   */
  createMaterialLibrary() {
    const library = {};

    // Fabric materials
    library.fabric_light = new THREE.MeshStandardMaterial({
      color: 0xe8dcc4,
      roughness: 0.9,
      metalness: 0.0,
      name: 'fabric_light'
    });

    library.fabric_dark = new THREE.MeshStandardMaterial({
      color: 0x4a4a4a,
      roughness: 0.9,
      metalness: 0.0,
      name: 'fabric_dark'
    });

    library.fabric_grey = new THREE.MeshStandardMaterial({
      color: 0x8c8c8c,
      roughness: 0.85,
      metalness: 0.0,
      name: 'fabric_grey'
    });

    library.fabric_blue = new THREE.MeshStandardMaterial({
      color: 0x4a6fa5,
      roughness: 0.9,
      metalness: 0.0,
      name: 'fabric_blue'
    });

    library.fabric_beige = new THREE.MeshStandardMaterial({
      color: 0xd4c8b0,
      roughness: 0.9,
      metalness: 0.0,
      name: 'fabric_beige'
    });

    // Wood materials
    library.wood_light = new THREE.MeshStandardMaterial({
      color: 0xd4a574,
      roughness: 0.7,
      metalness: 0.0,
      name: 'wood_light'
    });

    library.wood_dark = new THREE.MeshStandardMaterial({
      color: 0x6b4423,
      roughness: 0.6,
      metalness: 0.0,
      name: 'wood_dark'
    });

    library.wood_medium = new THREE.MeshStandardMaterial({
      color: 0x9b6b3f,
      roughness: 0.65,
      metalness: 0.0,
      name: 'wood_medium'
    });

    library.wood_walnut = new THREE.MeshStandardMaterial({
      color: 0x5c4033,
      roughness: 0.6,
      metalness: 0.0,
      name: 'wood_walnut'
    });

    library.wood_oak = new THREE.MeshStandardMaterial({
      color: 0xc19a6b,
      roughness: 0.7,
      metalness: 0.0,
      name: 'wood_oak'
    });

    // Metal materials
    library.metal_black = new THREE.MeshStandardMaterial({
      color: 0x2c2c2c,
      roughness: 0.4,
      metalness: 0.8,
      name: 'metal_black'
    });

    library.metal_brass = new THREE.MeshStandardMaterial({
      color: 0xb5a642,
      roughness: 0.3,
      metalness: 0.9,
      name: 'metal_brass'
    });

    library.metal_chrome = new THREE.MeshStandardMaterial({
      color: 0xc0c0c0,
      roughness: 0.2,
      metalness: 1.0,
      name: 'metal_chrome'
    });

    library.metal_copper = new THREE.MeshStandardMaterial({
      color: 0xb87333,
      roughness: 0.3,
      metalness: 0.9,
      name: 'metal_copper'
    });

    // Glass materials
    library.glass_clear = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.0,
      metalness: 0.0,
      transmission: 0.9,
      transparent: true,
      opacity: 0.5,
      name: 'glass_clear'
    });

    library.glass_tinted = new THREE.MeshPhysicalMaterial({
      color: 0x8b9dc3,
      roughness: 0.0,
      metalness: 0.0,
      transmission: 0.8,
      transparent: true,
      opacity: 0.6,
      name: 'glass_tinted'
    });

    // Leather materials
    library.leather_brown = new THREE.MeshStandardMaterial({
      color: 0x8b4513,
      roughness: 0.7,
      metalness: 0.0,
      name: 'leather_brown'
    });

    library.leather_black = new THREE.MeshStandardMaterial({
      color: 0x1a1a1a,
      roughness: 0.6,
      metalness: 0.0,
      name: 'leather_black'
    });

    library.leather_tan = new THREE.MeshStandardMaterial({
      color: 0xd2b48c,
      roughness: 0.65,
      metalness: 0.0,
      name: 'leather_tan'
    });

    // Neutral materials
    library.neutral = new THREE.MeshStandardMaterial({
      color: 0xdddddd,
      roughness: 0.7,
      metalness: 0.0,
      name: 'neutral'
    });

    library.white = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.0,
      name: 'white'
    });

    library.black = new THREE.MeshStandardMaterial({
      color: 0x1a1a1a,
      roughness: 0.7,
      metalness: 0.0,
      name: 'black'
    });

    return library;
  }

  /**
   * Apply a material to a loaded model
   *
   * @param {THREE.Object3D} model - The loaded glTF model
   * @param {string} materialName - Material ID (e.g., 'fabric_light', 'wood_dark')
   * @param {string} targetMeshName - Optional: only apply to specific mesh name
   */
  applyMaterial(model, materialName, targetMeshName = null) {
    const material = this.materialLibrary[materialName];

    if (!material) {
      console.warn(`Material '${materialName}' not found in library. Using neutral.`);
      return this.applyMaterial(model, 'neutral', targetMeshName);
    }

    model.traverse((child) => {
      if (child.isMesh) {
        // If targetMeshName specified, only apply to that mesh
        if (targetMeshName && child.name !== targetMeshName) {
          return;
        }

        // Apply the material
        child.material = material;

        // Ensure shadows work
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    console.log(`✓ Applied material '${materialName}' to model`);
  }

  /**
   * Apply different materials to different parts of a model
   *
   * Example: Sofa with fabric body and wood legs
   *
   * @param {THREE.Object3D} model
   * @param {Object} materialMap - { meshName: materialName }
   */
  applyMaterialMap(model, materialMap) {
    model.traverse((child) => {
      if (child.isMesh && materialMap[child.name]) {
        const materialName = materialMap[child.name];
        const material = this.materialLibrary[materialName];

        if (material) {
          child.material = material;
          child.castShadow = true;
          child.receiveShadow = true;
          console.log(`✓ Applied '${materialName}' to mesh '${child.name}'`);
        }
      }
    });
  }

  /**
   * Get all available materials
   */
  getAvailableMaterials() {
    return Object.keys(this.materialLibrary);
  }

  /**
   * Get materials by category
   */
  getMaterialsByType(type) {
    const prefix = type.toLowerCase();
    return Object.keys(this.materialLibrary).filter(name =>
      name.startsWith(prefix)
    );
  }

  /**
   * Preview all materials on a model (for debugging)
   */
  previewMaterials(model, container, materialType = null) {
    const materials = materialType
      ? this.getMaterialsByType(materialType)
      : this.getAvailableMaterials();

    console.log(`Available ${materialType || 'all'} materials:`, materials);
  }
}

/**
 * Singleton instance
 */
export const materialSwapper = new MaterialSwapper();
