import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { materialSwapper } from './materialSwapper.js';
import { assetResolver } from './assetResolver.js';
import { normalizeModel, analyzeModel, analyzeScene } from './modelNormalizer.js';

/**
 * 3D Scene Renderer for ROOMTHINK
 *
 * Takes a scene graph JSON and deterministically generates
 * a 3D room visualization using Three.js.
 *
 * Architecture principles:
 * - No runtime mesh generation
 * - Asset-based assembly only
 * - Deterministic rendering from scene graph
 * - Mobile-optimized performance
 */
export class RoomRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.loader = new GLTFLoader();
    this.loadedAssets = new Map();

    this.init();
  }

  init() {
    // Create scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf5f5f5);

    // Create camera
    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 100);
    this.camera.position.set(3, 2, 5);
    this.camera.lookAt(0, 0, 0);

    // Create renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Add orbit controls for testing (will be replaced with gyro controls in production)
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 15;
    this.controls.maxPolarAngle = Math.PI / 2;

    // Add lights
    this.setupLighting();

    // Handle window resize
    window.addEventListener('resize', () => this.onResize());

    // Start render loop
    this.animate();

    console.log('✓ RoomRenderer initialized');
  }

  setupLighting() {
    // Ambient light for base illumination
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambient);

    // Main directional light (simulates window light)
    const mainLight = new THREE.DirectionalLight(0xffffff, 0.8);
    mainLight.position.set(5, 8, 3);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.width = 2048;
    mainLight.shadow.mapSize.height = 2048;
    mainLight.shadow.camera.near = 0.5;
    mainLight.shadow.camera.far = 20;
    mainLight.shadow.camera.left = -10;
    mainLight.shadow.camera.right = 10;
    mainLight.shadow.camera.top = 10;
    mainLight.shadow.camera.bottom = -10;
    this.scene.add(mainLight);

    // Fill light
    const fillLight = new THREE.DirectionalLight(0xffd7a8, 0.3);
    fillLight.position.set(-5, 5, -5);
    this.scene.add(fillLight);
  }

  /**
   * Render a complete scene from scene graph
   * @param {Object} sceneGraph - The scene graph JSON
   * @param {Object} roomColors - Optional colors extracted from 2D image
   */
  async renderScene(sceneGraph, roomColors = null) {
    console.log('Rendering scene from graph:', sceneGraph);

    // Clear existing scene objects (keep lights and camera)
    this.clearScene();

    // Create room shell with colors from 2D image
    this.createRoom(sceneGraph.room, roomColors);

    // Load and place furniture
    await this.placeFurniture(sceneGraph);

    console.log('✓ Scene rendered successfully');
  }

  clearScene() {
    const objectsToRemove = [];
    this.scene.traverse((object) => {
      if (object.userData.isRoomObject) {
        objectsToRemove.push(object);
      }
    });
    objectsToRemove.forEach(obj => this.scene.remove(obj));
  }

  createRoom(roomSpec, roomColors = null) {
    const { width, depth, height } = roomSpec;

    // Parse colors from hex or use defaults
    const floorColor = roomColors?.floor ? parseInt(roomColors.floor.replace("#", ""), 16) : 0xe8e4d9;
    const ceilingColor = roomColors?.ceiling ? parseInt(roomColors.ceiling.replace("#", ""), 16) : 0xfafafa;

    // Create floor
    const floorGeometry = new THREE.PlaneGeometry(width, depth);
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: floorColor,
      roughness: 0.8,
      metalness: 0.0
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    floor.userData.isRoomObject = true;
    this.scene.add(floor);

    // Create ceiling
    const ceilingGeometry = new THREE.PlaneGeometry(width, depth);
    const ceilingMaterial = new THREE.MeshStandardMaterial({
      color: ceilingColor,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    const ceiling = new THREE.Mesh(ceilingGeometry, ceilingMaterial);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = height;
    ceiling.receiveShadow = true;
    ceiling.userData.isRoomObject = true;
    this.scene.add(ceiling);

    // Create walls
    this.createWalls(width, depth, height, roomColors);

    console.log(`✓ Room created: ${width}m × ${depth}m × ${height}m`);
  }

  createWalls(width, depth, height, roomColors = null) {
    const wallColor = roomColors?.walls?.primary ? parseInt(roomColors.walls.primary.replace("#", ""), 16) : 0xffffff;

    const wallMaterial = new THREE.MeshStandardMaterial({
      color: wallColor,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide
    });

    // Back wall (North)
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      wallMaterial
    );
    backWall.position.set(0, height / 2, -depth / 2);
    backWall.receiveShadow = true;
    backWall.userData.isRoomObject = true;
    backWall.userData.wallSide = 'north';
    this.scene.add(backWall);

    // Left wall (West)
    const leftWall = new THREE.Mesh(
      new THREE.PlaneGeometry(depth, height),
      wallMaterial
    );
    leftWall.position.set(-width / 2, height / 2, 0);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.receiveShadow = true;
    leftWall.userData.isRoomObject = true;
    leftWall.userData.wallSide = 'west';
    this.scene.add(leftWall);

    // Right wall (East)
    const rightWall = new THREE.Mesh(
      new THREE.PlaneGeometry(depth, height),
      wallMaterial
    );
    rightWall.position.set(width / 2, height / 2, 0);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.receiveShadow = true;
    rightWall.userData.isRoomObject = true;
    rightWall.userData.wallSide = 'east';
    this.scene.add(rightWall);
  }

  async placeFurniture(sceneGraph) {
    const { objects, layout, constraints } = sceneGraph;

    // Calculate layout positions based on room dimensions and layout type
    const positions = this.calculatePositions(sceneGraph.room, layout, objects, constraints);

    // Load and place each furniture piece
    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      const position = positions[i];

      try {
        await this.loadAndPlaceObject(obj, position);
      } catch (error) {
        console.warn(`Could not load asset for ${obj.id}:`, error.message);
        // Create placeholder instead
        this.createPlaceholder(obj, position);
      }
    }
  }

  calculatePositions(room, layout, objects, constraints = []) {
    // Simple layout calculation
    // In production, this would use predefined layout templates
    const positions = [];
    const { width, depth } = room;

    objects.forEach((obj) => {
      let x = 0, z = 0, rotation = 0;

      // Position based on semantic location
      if (obj.wall) {
        // Wall-mounted or against wall
        // Use slightly larger offset for shelving to prevent clipping
        const wallOffset = (obj.id === 'shelving') ? 0.4 : 0.3;

        switch (obj.wall) {
          case 'north':
            z = -depth / 2 + wallOffset;
            break;
          case 'south':
            z = depth / 2 - wallOffset;
            rotation = Math.PI;
            break;
          case 'east':
            x = width / 2 - wallOffset;
            rotation = -Math.PI / 2;
            break;
          case 'west':
            x = -width / 2 + wallOffset;
            rotation = Math.PI / 2;
            break;
        }
      } else if (obj.position) {
        // Semantic positioning
        switch (obj.position) {
          case 'center':
            x = 0;
            z = 0.5;
            break;
          case 'back_left':
            x = -width / 4;
            z = -depth / 4;
            break;
          case 'back_right':
            x = width / 4;
            z = -depth / 4;
            break;
          case 'front_left':
            x = -width / 4;
            z = depth / 4;
            break;
          case 'front_right':
            x = width / 4;
            z = depth / 4;
            break;
        }
      }

      // Orientation adjustments
      if (obj.orientation === 'facing_tv' && obj.id === 'sofa') {
        rotation = 0;
      }

      // Handle facing_window orientation based on window constraint
      if (obj.orientation === 'facing_window') {
        // Check room constraints for window location
        const windowConstraint = constraints.find(c => c.startsWith('window_'));
        if (windowConstraint) {
          const windowSide = windowConstraint.split('_')[1];
          switch (windowSide) {
            case 'north':
              rotation = 0;
              break;
            case 'south':
              rotation = Math.PI;
              break;
            case 'east':
              rotation = -Math.PI / 2;
              break;
            case 'west':
              rotation = Math.PI / 2;
              break;
          }
        }
      }

      positions.push({ x, z, rotation });
    });

    return positions;
  }

  async loadAndPlaceObject(objSpec, position) {
    const { id, variant, material } = objSpec;

    const baseAssetKey = `${id}.${variant}`;

    // Check if base model is already loaded (for material swapping)
    if (this.loadedAssets.has(baseAssetKey)) {
      const model = this.loadedAssets.get(baseAssetKey).clone();
      materialSwapper.applyMaterial(model, material);
      this.positionObject(model, position);
      return;
    }

    // Use asset resolver to get the correct file path
    try {
      const assetInfo = assetResolver.resolve(objSpec);
      const assetPath = assetInfo.path;

      console.log(`Loading asset: ${baseAssetKey} from ${assetPath}`);

      // Load the model
      await this.loadModel(assetPath, baseAssetKey, objSpec, position, true);

      // Apply material to the just-loaded model
      const model = this.scene.children[this.scene.children.length - 1];
      if (model.userData.objectId === id) {
        materialSwapper.applyMaterial(model, material);
      }
    } catch (error) {
      throw new Error(`Could not load asset for ${id}.${variant}: ${error.message}`);
    }
  }

  loadModel(assetPath, cacheKey, objSpec, position, applyMaterial) {
    return new Promise((resolve, reject) => {
      this.loader.load(
        assetPath,
        (gltf) => {
          const model = gltf.scene;
          model.userData.isRoomObject = true;
          model.userData.objectId = objSpec.id;

          // Enable shadows
          model.traverse((node) => {
            if (node.isMesh) {
              node.castShadow = true;
              node.receiveShadow = true;
            }
          });

          // Analyze model dimensions (for debugging)
          const analysis = analyzeModel(model);
          console.log(`📦 Loaded ${cacheKey}:`, {
            width: analysis.width.toFixed(2) + 'm',
            height: analysis.height.toFixed(2) + 'm',
            depth: analysis.depth.toFixed(2) + 'm'
          });

          // Normalize model scale and orientation
          normalizeModel(model, cacheKey);

          // Apply material if using material swapping approach
          if (applyMaterial) {
            materialSwapper.applyMaterial(model, objSpec.material);
          }

          // Cache the loaded asset
          this.loadedAssets.set(cacheKey, model);

          // Position and add to scene
          this.positionObject(model, position);
          resolve();
        },
        undefined,
        (error) => reject(error)
      );
    });
  }

  positionObject(model, position) {
    // Preserve the Y position from floor alignment
    const currentY = model.position.y;
    model.position.set(position.x, currentY, position.z);

    // Apply scene rotation (not model rotation - that's for facing direction)
    if (position.rotation) {
      model.rotation.y += position.rotation;
    }

    this.scene.add(model);
  }

  createPlaceholder(objSpec, position) {
    // Create a simple colored box as placeholder
    const colors = {
      sofa: 0x8b7355,
      tv_console: 0x654321,
      coffee_table: 0xdeb887,
      floor_lamp: 0x2c2c2c,
      shelving: 0xa0522d,
      side_table: 0xd2691e,
      rug: 0xbc8f8f
    };

    const sizes = {
      sofa: [1.8, 0.8, 0.9],
      tv_console: [1.2, 0.5, 0.4],
      coffee_table: [1.0, 0.4, 0.6],
      floor_lamp: [0.3, 1.5, 0.3],
      shelving: [1.0, 1.8, 0.3],
      side_table: [0.5, 0.5, 0.5],
      rug: [2.0, 0.02, 3.0]
    };

    const size = sizes[objSpec.id] || [1, 1, 1];
    const color = colors[objSpec.id] || 0x808080;

    const geometry = new THREE.BoxGeometry(...size);
    const material = new THREE.MeshStandardMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);

    mesh.position.set(position.x, size[1] / 2, position.z);
    mesh.rotation.y = position.rotation || 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.isRoomObject = true;
    mesh.userData.objectId = objSpec.id;
    mesh.userData.isPlaceholder = true;

    this.scene.add(mesh);

    console.log(`✓ Created placeholder for ${objSpec.id}`);
  }

  onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    if (this.controls) {
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.dispose();
    this.controls?.dispose();
    window.removeEventListener('resize', this.onResize);
  }
}
