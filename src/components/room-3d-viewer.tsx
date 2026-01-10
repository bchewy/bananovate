"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { SceneGraph, SceneGraphObject } from "@/lib/scene-graph-builder";

const ASSET_REGISTRY: Record<string, string> = {
  "sofa.compact": "/kaelan/assets/models/canvas_two_section_sofa.glb",
  "sofa.standard": "/kaelan/assets/models/three_section_L_sofa.glb",
  "sofa.luxury": "/kaelan/assets/models/chesterfield_sofa.glb",
  "sofa.lounge": "/kaelan/assets/models/single_seat_lounge_sofa.glb",
  "tv_console.compact":
    "/kaelan/assets/models/2_section_compact_TV_console_medium_height.glb",
  "tv_console.standard":
    "/kaelan/assets/models/rectangle_3_section_TV_console.glb",
  "tv_console.low":
    "/kaelan/assets/models/rectangle_3_section_TV_console_short_legs.glb",
  "coffee_table.small": "/kaelan/assets/models/coffee_table_small.glb",
  "coffee_table.standard": "/kaelan/assets/models/coffee_table_standard.glb",
  "coffee_table.glass": "/kaelan/assets/models/coffee_table_glass.glb",
  "floor_lamp.minimal": "/kaelan/assets/models/floor_lamp_minimal.glb",
  "floor_lamp.arc": "/kaelan/assets/models/floor_lamp_arc.glb",
  "shelving.low": "/kaelan/assets/models/small_shelve.glb",
  "shelving.tall": "/kaelan/assets/models/tall_shelve.glb",
  "shelving.industrial": "/kaelan/assets/models/steel_frame_shelves.glb",
  "side_table.small": "/kaelan/assets/models/side_table_small.glb",
  "side_table.record": "/kaelan/assets/models/side_record_table.glb",
  "rug.small": "/kaelan/assets/models/rug_small.glb",
};

const MODEL_NORMALIZATIONS: Record<
  string,
  { scale: number; rotation: number }
> = {
  "sofa.compact": { scale: 0.028, rotation: -Math.PI / 2 },
  "sofa.standard": { scale: 1.2, rotation: Math.PI },
  "sofa.luxury": { scale: 1.03, rotation: Math.PI },
  "sofa.lounge": { scale: 0.06, rotation: Math.PI },
  "tv_console.compact": { scale: 1.2, rotation: 0 },
  "tv_console.standard": { scale: 0.86, rotation: 0 },
  "tv_console.low": { scale: 0.99, rotation: 0 },
  "coffee_table.small": { scale: 0.00108, rotation: 0 },
  "coffee_table.standard": { scale: 0.2, rotation: 0 },
  "coffee_table.glass": { scale: 0.0009, rotation: 0 },
  "floor_lamp.minimal": { scale: 0.8, rotation: 0 },
  "floor_lamp.arc": { scale: 0.9, rotation: 0 },
  "shelving.low": { scale: 0.13, rotation: 0 },
  "shelving.tall": { scale: 0.22, rotation: 0 },
  "shelving.industrial": { scale: 0.84, rotation: 0 },
  "side_table.small": { scale: 0.14, rotation: 0 },
  "side_table.record": { scale: 1.28, rotation: 0 },
  "rug.small": { scale: 0.37, rotation: 0 },
};

const MATERIAL_LIBRARY: Record<string, THREE.MeshStandardMaterialParameters> = {
  fabric_light: { color: 0xe8dcc4, roughness: 0.9, metalness: 0.0 },
  fabric_dark: { color: 0x4a4a4a, roughness: 0.9, metalness: 0.0 },
  fabric_grey: { color: 0x8c8c8c, roughness: 0.85, metalness: 0.0 },
  fabric_beige: { color: 0xd4c8b0, roughness: 0.9, metalness: 0.0 },
  wood_light: { color: 0xd4a574, roughness: 0.7, metalness: 0.0 },
  wood_dark: { color: 0x6b4423, roughness: 0.6, metalness: 0.0 },
  wood_medium: { color: 0x9b6b3f, roughness: 0.65, metalness: 0.0 },
  wood_oak: { color: 0xc19a6b, roughness: 0.7, metalness: 0.0 },
  metal_black: { color: 0x2c2c2c, roughness: 0.4, metalness: 0.8 },
  metal_brass: { color: 0xb5a642, roughness: 0.3, metalness: 0.9 },
  metal_chrome: { color: 0xc0c0c0, roughness: 0.2, metalness: 1.0 },
  glass_clear: { color: 0xffffff, roughness: 0.0, metalness: 0.0 },
  leather_brown: { color: 0x8b4513, roughness: 0.7, metalness: 0.0 },
  leather_tan: { color: 0xd2b48c, roughness: 0.65, metalness: 0.0 },
  neutral: { color: 0xdddddd, roughness: 0.7, metalness: 0.0 },
  white: { color: 0xffffff, roughness: 0.8, metalness: 0.0 },
};

interface RoomColors {
  walls: {
    primary: string;
    secondary?: string | null;
  };
  ceiling: string;
  floor: string;
  accent?: string | null;
}

interface Room3DViewerProps {
  sceneGraph: SceneGraph;
  className?: string;
  roomColors?: RoomColors | null;
  /** When true, shows ceiling and back wall for enclosed mobile view */
  enclosedView?: boolean;
}

export function Room3DViewer({
  sceneGraph,
  className = "",
  roomColors,
  enclosedView = false,
}: Room3DViewerProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const animationIdRef = useRef<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingStatus, setLoadingStatus] = useState("Initializing...");

  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;

    const initScene = (): void => {
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      if (width === 0 || height === 0) {
        requestAnimationFrame(initScene);
        return;
      }

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf5f5f5);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
      camera.position.set(4, 3, 6);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;
      controls.minDistance = 2;
      controls.maxDistance = 15;
      controls.maxPolarAngle = Math.PI / 2;
      controlsRef.current = controls;

      const ambient = new THREE.AmbientLight(0xffffff, 0.6);
      scene.add(ambient);

      const mainLight = new THREE.DirectionalLight(0xffffff, 0.8);
      mainLight.position.set(5, 8, 3);
      mainLight.castShadow = true;
      mainLight.shadow.mapSize.width = 2048;
      mainLight.shadow.mapSize.height = 2048;
      scene.add(mainLight);

      const fillLight = new THREE.DirectionalLight(0xffd7a8, 0.3);
      fillLight.position.set(-5, 5, -5);
      scene.add(fillLight);

      const animate = (): void => {
        animationIdRef.current = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      renderScene(scene, sceneGraph);
    };

    initScene();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0 && cameraRef.current && rendererRef.current) {
          cameraRef.current.aspect = width / height;
          cameraRef.current.updateProjectionMatrix();
          rendererRef.current.setSize(width, height);
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      if (animationIdRef.current) {
        cancelAnimationFrame(animationIdRef.current);
      }
      if (controlsRef.current) {
        controlsRef.current.dispose();
      }
      if (rendererRef.current) {
        rendererRef.current.dispose();
        if (container.contains(rendererRef.current.domElement)) {
          container.removeChild(rendererRef.current.domElement);
        }
      }
    };
  }, []);

  useEffect(() => {
    if (sceneRef.current) {
      clearRoomObjects(sceneRef.current);
      renderScene(sceneRef.current, sceneGraph);
    }
  }, [sceneGraph, roomColors]);

  async function renderScene(
    scene: THREE.Scene,
    graph: SceneGraph
  ): Promise<void> {
    setIsLoading(true);
    setLoadingStatus("Creating room...");

    createRoom(scene, graph.room, roomColors, enclosedView);

    setLoadingStatus("Loading furniture...");
    await placeFurniture(scene, graph);

    setIsLoading(false);
  }

  function clearRoomObjects(scene: THREE.Scene): void {
    const objectsToRemove: THREE.Object3D[] = [];
    scene.traverse((object) => {
      if (object.userData.isRoomObject) {
        objectsToRemove.push(object);
      }
    });
    objectsToRemove.forEach((obj) => scene.remove(obj));
  }

  function createRoom(
    scene: THREE.Scene,
    roomSpec: SceneGraph["room"],
    colors?: RoomColors | null,
    enclosed?: boolean
  ): void {
    const { width, depth, height, floorPolygon } = roomSpec;

    // Parse colors from hex or use defaults
    const floorColor = colors?.floor ? parseInt(colors.floor.replace("#", ""), 16) : 0xe8e4d9;
    const wallColor = colors?.walls?.primary ? parseInt(colors.walls.primary.replace("#", ""), 16) : 0xffffff;
    const ceilingColor = colors?.ceiling ? parseInt(colors.ceiling.replace("#", ""), 16) : 0xfafafa;

    const floorMaterial = new THREE.MeshStandardMaterial({
      color: floorColor,
      roughness: 0.8,
      metalness: 0.0,
    });

    const wallMaterial = new THREE.MeshStandardMaterial({
      color: wallColor,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    // Only add ceiling in enclosed view (mobile future view)
    if (enclosed) {
      const ceilingGeometry = new THREE.PlaneGeometry(width, depth);
      const ceilingMaterial = new THREE.MeshStandardMaterial({
        color: ceilingColor,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      const ceiling = new THREE.Mesh(ceilingGeometry, ceilingMaterial);
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.y = height;
      ceiling.receiveShadow = true;
      ceiling.userData.isRoomObject = true;
      scene.add(ceiling);
    }

    if (floorPolygon && floorPolygon.length >= 3) {
      // Custom floor polygon shape
      const shape = new THREE.Shape();
      shape.moveTo(floorPolygon[0].x, floorPolygon[0].z);
      for (let i = 1; i < floorPolygon.length; i++) {
        shape.lineTo(floorPolygon[i].x, floorPolygon[i].z);
      }
      shape.closePath();

      const floorGeometry = new THREE.ShapeGeometry(shape);
      const floor = new THREE.Mesh(floorGeometry, floorMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0;
      floor.receiveShadow = true;
      floor.userData.isRoomObject = true;
      scene.add(floor);

      // Create walls along the floor polygon edges
      for (let i = 0; i < floorPolygon.length; i++) {
        const p1 = floorPolygon[i];
        const p2 = floorPolygon[(i + 1) % floorPolygon.length];

        const dx = p2.x - p1.x;
        const dz = p2.z - p1.z;
        const wallLength = Math.sqrt(dx * dx + dz * dz);
        if (wallLength < 0.1) continue;

        const vertices = new Float32Array([
          p1.x, 0, p1.z,
          p2.x, 0, p2.z,
          p2.x, height, p2.z,
          p1.x, height, p1.z,
        ]);

        const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

        const wallGeometry = new THREE.BufferGeometry();
        wallGeometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
        wallGeometry.setIndex(new THREE.BufferAttribute(indices, 1));
        wallGeometry.computeVertexNormals();

        const wall = new THREE.Mesh(wallGeometry, wallMaterial);
        wall.receiveShadow = true;
        wall.userData.isRoomObject = true;
        scene.add(wall);
      }
    } else {
      // Standard rectangular room
      const floorGeometry = new THREE.PlaneGeometry(width, depth);
      const floor = new THREE.Mesh(floorGeometry, floorMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0;
      floor.receiveShadow = true;
      floor.userData.isRoomObject = true;
      scene.add(floor);

      // Back wall (only in enclosed view or always for standard room)
      if (enclosed) {
        const backWall = new THREE.Mesh(
          new THREE.PlaneGeometry(width, height),
          wallMaterial
        );
        backWall.position.set(0, height / 2, -depth / 2);
        backWall.receiveShadow = true;
        backWall.userData.isRoomObject = true;
        scene.add(backWall);
      }

      // Left wall
      const leftWall = new THREE.Mesh(
        new THREE.PlaneGeometry(depth, height),
        wallMaterial
      );
      leftWall.position.set(-width / 2, height / 2, 0);
      leftWall.rotation.y = Math.PI / 2;
      leftWall.receiveShadow = true;
      leftWall.userData.isRoomObject = true;
      scene.add(leftWall);

      // Right wall
      const rightWall = new THREE.Mesh(
        new THREE.PlaneGeometry(depth, height),
        wallMaterial
      );
      rightWall.position.set(width / 2, height / 2, 0);
      rightWall.rotation.y = -Math.PI / 2;
      rightWall.receiveShadow = true;
      rightWall.userData.isRoomObject = true;
      scene.add(rightWall);
    }
  }

  async function placeFurniture(
    scene: THREE.Scene,
    graph: SceneGraph
  ): Promise<void> {
    const { objects, room, constraints } = graph;
    const positions = calculatePositions(room, objects, constraints);

    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      const position = positions[i];
      setLoadingStatus(`Loading ${obj.id}...`);

      try {
        await loadAndPlaceObject(scene, obj, position);
      } catch {
        createPlaceholder(scene, obj, position);
      }
    }
  }

  function calculatePositions(
    room: SceneGraph["room"],
    objects: SceneGraphObject[],
    constraints: string[]
  ): Array<{ x: number; z: number; rotation: number }> {
    const { width, depth } = room;

    return objects.map((obj) => {
      let x = 0;
      let z = 0;
      let rotation = 0;

      if (obj.wall) {
        const wallOffset = obj.id === "shelving" ? 0.4 : 0.3;
        switch (obj.wall) {
          case "north":
            z = -depth / 2 + wallOffset;
            break;
          case "south":
            z = depth / 2 - wallOffset;
            rotation = Math.PI;
            break;
          case "east":
            x = width / 2 - wallOffset;
            rotation = -Math.PI / 2;
            break;
          case "west":
            x = -width / 2 + wallOffset;
            rotation = Math.PI / 2;
            break;
        }
      } else if (obj.position) {
        switch (obj.position) {
          case "center":
            x = 0;
            z = 0.5;
            break;
          case "back_left":
            x = -width / 4;
            z = -depth / 4;
            break;
          case "back_right":
            x = width / 4;
            z = -depth / 4;
            break;
          case "front_left":
            x = -width / 4;
            z = depth / 4;
            break;
          case "front_right":
            x = width / 4;
            z = depth / 4;
            break;
        }
      }

      if (obj.orientation === "facing_window") {
        const windowConstraint = constraints.find((c) =>
          c.startsWith("window_")
        );
        if (windowConstraint) {
          const windowSide = windowConstraint.split("_")[1];
          switch (windowSide) {
            case "north":
              rotation = 0;
              break;
            case "south":
              rotation = Math.PI;
              break;
            case "east":
              rotation = -Math.PI / 2;
              break;
            case "west":
              rotation = Math.PI / 2;
              break;
          }
        }
      }

      return { x, z, rotation };
    });
  }

  async function loadAndPlaceObject(
    scene: THREE.Scene,
    objSpec: SceneGraphObject,
    position: { x: number; z: number; rotation: number }
  ): Promise<void> {
    const { id, variant, material, customUrl } = objSpec;
    const assetKey = `${id}.${variant}`;
    const assetPath = customUrl || ASSET_REGISTRY[assetKey];

    if (!assetPath) {
      throw new Error(`No asset found for ${assetKey}`);
    }

    return new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        assetPath,
        (gltf) => {
          const model = gltf.scene;
          model.userData.isRoomObject = true;
          model.userData.objectId = id;

          model.traverse((node) => {
            if ((node as THREE.Mesh).isMesh) {
              (node as THREE.Mesh).castShadow = true;
              (node as THREE.Mesh).receiveShadow = true;
            }
          });

          const normalization = MODEL_NORMALIZATIONS[assetKey];
          if (normalization) {
            model.scale.setScalar(normalization.scale);
            model.rotation.y = normalization.rotation;
          } else {
            // Auto-scale custom/unknown models to fit within reasonable bounds
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            const maxDimension = Math.max(size.x, size.y, size.z);

            // Target size: ~1 meter for the largest dimension
            const targetSize = 1.0;
            if (maxDimension > 0) {
              const autoScale = targetSize / maxDimension;
              model.scale.setScalar(autoScale);
            }
          }

          // For custom models, preserve original materials from the GLB
          // For registered assets, apply material from library
          if (!customUrl) {
            const materialParams = MATERIAL_LIBRARY[material];
            if (materialParams) {
              const mat = new THREE.MeshStandardMaterial(materialParams);
              model.traverse((child) => {
                if ((child as THREE.Mesh).isMesh) {
                  (child as THREE.Mesh).material = mat;
                }
              });
            }
          }

          const box = new THREE.Box3().setFromObject(model);
          const minY = box.min.y;
          if (Math.abs(minY) > 0.01) {
            model.position.y = -minY;
          }

          model.position.x = position.x;
          model.position.z = position.z;
          model.rotation.y += position.rotation;

          scene.add(model);
          resolve();
        },
        undefined,
        reject
      );
    });
  }

  function createPlaceholder(
    scene: THREE.Scene,
    objSpec: SceneGraphObject,
    position: { x: number; z: number; rotation: number }
  ): void {
    const sizes: Record<string, [number, number, number]> = {
      sofa: [1.8, 0.8, 0.9],
      tv_console: [1.2, 0.5, 0.4],
      coffee_table: [1.0, 0.4, 0.6],
      floor_lamp: [0.3, 1.5, 0.3],
      shelving: [1.0, 1.8, 0.3],
      side_table: [0.5, 0.5, 0.5],
      rug: [2.0, 0.02, 3.0],
    };

    const colors: Record<string, number> = {
      sofa: 0x8b7355,
      tv_console: 0x654321,
      coffee_table: 0xdeb887,
      floor_lamp: 0x2c2c2c,
      shelving: 0xa0522d,
      side_table: 0xd2691e,
      rug: 0xbc8f8f,
    };

    const size = sizes[objSpec.id] || [1, 1, 1];
    const color = colors[objSpec.id] || 0x808080;

    const geometry = new THREE.BoxGeometry(...size);
    const material = new THREE.MeshStandardMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);

    mesh.position.set(position.x, size[1] / 2, position.z);
    mesh.rotation.y = position.rotation;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.isRoomObject = true;
    mesh.userData.objectId = objSpec.id;

    scene.add(mesh);
  }

  return (
    <div className={`${className}`} style={{ position: "relative" }}>
      <div
        ref={containerRef}
        className="absolute inset-0"
        style={{ touchAction: "none" }}
      />
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-10">
          <div className="text-center text-white">
            <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-sm">{loadingStatus}</p>
          </div>
        </div>
      )}
      <div className="absolute bottom-4 right-4 text-xs text-zinc-500 bg-white/80 rounded px-2 py-1 z-10">
        Drag to rotate • Scroll to zoom • Right-click to pan
      </div>
    </div>
  );
}
