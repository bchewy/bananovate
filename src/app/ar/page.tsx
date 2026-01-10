"use client";

import { Suspense, useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { SceneGraph, SceneGraphObject } from "@/lib/scene-graph-builder";

// Same asset registry as room-3d-viewer
const ASSET_REGISTRY: Record<string, string> = {
  "sofa.compact": "/kaelan/assets/models/canvas_two_section_sofa.glb",
  "sofa.standard": "/kaelan/assets/models/three_section_L_sofa.glb",
  "sofa.luxury": "/kaelan/assets/models/chesterfield_sofa.glb",
  "sofa.lounge": "/kaelan/assets/models/single_seat_lounge_sofa.glb",
  "tv_console.compact": "/kaelan/assets/models/2_section_compact_TV_console_medium_height.glb",
  "tv_console.standard": "/kaelan/assets/models/rectangle_3_section_TV_console.glb",
  "tv_console.low": "/kaelan/assets/models/rectangle_3_section_TV_console_short_legs.glb",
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

const MODEL_NORMALIZATIONS: Record<string, { scale: number; rotation: number }> = {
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

type ARState = "welcome" | "requesting" | "calibrating" | "viewing" | "error";

// Virtual joystick component for camera movement
function Movepad({ onMove }: { onMove: (dx: number, dy: number) => void }) {
  const padRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0 });

  const handleStart = useCallback(() => {
    if (!padRef.current) return;
    activeRef.current = true;
    const rect = padRef.current.getBoundingClientRect();
    startPosRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }, []);

  const handleMove = useCallback((clientX: number, clientY: number) => {
    if (!activeRef.current || !knobRef.current || !padRef.current) return;

    const rect = padRef.current.getBoundingClientRect();
    const maxRadius = rect.width / 2 - 20;

    let dx = clientX - startPosRef.current.x;
    let dy = clientY - startPosRef.current.y;

    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > maxRadius) {
      dx = (dx / distance) * maxRadius;
      dy = (dy / distance) * maxRadius;
    }

    knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;

    // Normalize to -1 to 1 range
    onMove(dx / maxRadius, dy / maxRadius);
  }, [onMove]);

  const handleEnd = useCallback(() => {
    activeRef.current = false;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
    onMove(0, 0);
  }, [onMove]);

  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      handleStart();
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      handleMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchEnd = () => handleEnd();

    pad.addEventListener('touchstart', onTouchStart, { passive: false });
    pad.addEventListener('touchmove', onTouchMove, { passive: false });
    pad.addEventListener('touchend', onTouchEnd);
    pad.addEventListener('touchcancel', onTouchEnd);

    return () => {
      pad.removeEventListener('touchstart', onTouchStart);
      pad.removeEventListener('touchmove', onTouchMove);
      pad.removeEventListener('touchend', onTouchEnd);
      pad.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [handleStart, handleMove, handleEnd]);

  return (
    <div
      ref={padRef}
      className="w-32 h-32 rounded-full bg-white/20 backdrop-blur-sm border-2 border-white/40 flex items-center justify-center"
      style={{ touchAction: 'none' }}
    >
      <div
        ref={knobRef}
        className="w-14 h-14 rounded-full bg-white/60 shadow-lg transition-transform duration-75"
      />
    </div>
  );
}

function MobileARContent(): React.ReactElement {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");

  const [state, setState] = useState<ARState>("welcome");
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("Ready");
  const [loadedCount, setLoadedCount] = useState(0);
  const [totalModels, setTotalModels] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Calibration and movement refs
  const calibrationAlphaRef = useRef<number>(0); // Compass heading at calibration
  const isCalibrated = useRef(false);
  const targetRotationRef = useRef({ x: 0, y: 0 }); // Pitch and yaw
  const currentRotationRef = useRef({ x: 0, y: 0 });
  const moveInputRef = useRef({ x: 0, y: 0 });
  const cameraPositionRef = useRef(new THREE.Vector3(0, 1.6, 0));

  const session = useQuery(
    api.sessions.getWithUrls,
    sessionId ? { id: sessionId as Id<"sessions"> } : "skip"
  );

  const sceneGraph = session?.sceneGraph as SceneGraph | undefined;

  // Create walls for the room
  const createWalls = useCallback((
    scene: THREE.Scene,
    width: number,
    depth: number,
    height: number,
    wallColor: string = "#f5f5f0"
  ) => {
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(wallColor),
      side: THREE.DoubleSide,
      roughness: 0.9,
      metalness: 0,
    });

    // North wall (back)
    const northWall = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      wallMaterial
    );
    northWall.position.set(0, height / 2, -depth / 2);
    scene.add(northWall);

    // South wall (front)
    const southWall = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      wallMaterial
    );
    southWall.position.set(0, height / 2, depth / 2);
    southWall.rotation.y = Math.PI;
    scene.add(southWall);

    // East wall (right)
    const eastWall = new THREE.Mesh(
      new THREE.PlaneGeometry(depth, height),
      wallMaterial
    );
    eastWall.position.set(width / 2, height / 2, 0);
    eastWall.rotation.y = -Math.PI / 2;
    scene.add(eastWall);

    // West wall (left)
    const westWall = new THREE.Mesh(
      new THREE.PlaneGeometry(depth, height),
      wallMaterial
    );
    westWall.position.set(-width / 2, height / 2, 0);
    westWall.rotation.y = Math.PI / 2;
    scene.add(westWall);
  }, []);

  // Create ceiling for the room
  const createCeiling = useCallback((
    scene: THREE.Scene,
    width: number,
    depth: number,
    height: number,
    ceilingColor: string = "#ffffff"
  ) => {
    const ceilingMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(ceilingColor),
      side: THREE.DoubleSide,
      roughness: 0.95,
      metalness: 0,
    });

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      ceilingMaterial
    );
    ceiling.position.set(0, height, 0);
    ceiling.rotation.x = Math.PI / 2;
    scene.add(ceiling);
  }, []);

  // Create floor for the room
  const createFloor = useCallback((
    scene: THREE.Scene,
    width: number,
    depth: number,
    floorColor: string = "#e8e4d9"
  ) => {
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(floorColor),
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0,
    });

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      floorMaterial
    );
    floor.position.set(0, 0, 0);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
  }, []);

  // Initialize Three.js scene
  const initScene = useCallback(() => {
    if (!canvasRef.current) return;

    const scene = new THREE.Scene();
    scene.background = null; // Transparent for camera overlay

    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    // Position at center of room, eye level
    camera.position.copy(cameraPositionRef.current);

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      alpha: true,
      antialias: true,
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);

    // Add lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight.position.set(5, 10, 5);
    scene.add(directionalLight);

    // Add fill light from below for better visibility
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.3);
    fillLight.position.set(-3, 2, -3);
    scene.add(fillLight);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
  }, []);

  // Load a single furniture model
  const loadModel = useCallback((
    scene: THREE.Scene,
    obj: SceneGraphObject,
    position: { x: number; z: number; rotation: number }
  ): Promise<void> => {
    return new Promise((resolve) => {
      const assetKey = `${obj.id}.${obj.variant}`;
      const assetPath = ASSET_REGISTRY[assetKey];

      if (!assetPath) {
        // Create placeholder box if no model found
        console.log(`[AR] No model for ${assetKey}, using placeholder`);
        createPlaceholder(scene, obj, position);
        resolve();
        return;
      }

      const loader = new GLTFLoader();
      loader.load(
        assetPath,
        (gltf) => {
          const model = gltf.scene;

          // Apply normalization (scale and rotation)
          const normalization = MODEL_NORMALIZATIONS[assetKey];
          if (normalization) {
            model.scale.setScalar(normalization.scale);
            model.rotation.y = normalization.rotation;
          }

          // Position model on the floor
          const box = new THREE.Box3().setFromObject(model);
          const minY = box.min.y;
          if (Math.abs(minY) > 0.01) {
            model.position.y = -minY;
          }

          model.position.x = position.x;
          model.position.z = position.z;
          model.rotation.y += position.rotation;

          scene.add(model);
          console.log(`[AR] Loaded ${assetKey}`);
          resolve();
        },
        undefined,
        () => {
          console.log(`[AR] Failed to load ${assetKey}, using placeholder`);
          createPlaceholder(scene, obj, position);
          resolve();
        }
      );
    });
  }, []);

  // Create placeholder box for missing models
  const createPlaceholder = (
    scene: THREE.Scene,
    obj: SceneGraphObject,
    position: { x: number; z: number; rotation: number }
  ) => {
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

    const size = sizes[obj.id] || [1, 1, 1];
    const color = colors[obj.id] || 0x808080;

    const geometry = new THREE.BoxGeometry(...size);
    const material = new THREE.MeshStandardMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);

    mesh.position.set(position.x, size[1] / 2, position.z);
    mesh.rotation.y = position.rotation;

    scene.add(mesh);
  };

  // Calculate furniture positions based on scene graph
  const calculatePositions = useCallback((
    room: SceneGraph["room"],
    objects: SceneGraphObject[]
  ): Array<{ x: number; z: number; rotation: number }> => {
    const { width, depth } = room;

    return objects.map((obj) => {
      let x = 0;
      let z = 0;
      let rotation = 0;

      if (obj.wall) {
        const wallOffset = obj.id === "shelving" ? 0.4 : 0.3;
        switch (obj.wall) {
          case "north": z = -depth / 2 + wallOffset; break;
          case "south": z = depth / 2 - wallOffset; rotation = Math.PI; break;
          case "east": x = width / 2 - wallOffset; rotation = -Math.PI / 2; break;
          case "west": x = -width / 2 + wallOffset; rotation = Math.PI / 2; break;
        }
      } else if (obj.position) {
        switch (obj.position) {
          case "center": x = 0; z = 0.5; break;
          case "back_left": x = -width / 4; z = -depth / 4; break;
          case "back_right": x = width / 4; z = -depth / 4; break;
          case "front_left": x = -width / 4; z = depth / 4; break;
          case "front_right": x = width / 4; z = depth / 4; break;
        }
      }

      return { x, z, rotation };
    });
  }, []);

  // Build 3D scene with actual GLB models
  const buildRoom = useCallback(async () => {
    if (!sceneRef.current || !sceneGraph) return;

    const scene = sceneRef.current;
    const { room, objects } = sceneGraph;
    const roomHeight = room.height || 2.8;

    setTotalModels(objects.length);
    setLoadedCount(0);

    // Add floor, walls, and ceiling
    createFloor(scene, room.width, room.depth);
    createWalls(scene, room.width, room.depth, roomHeight);
    createCeiling(scene, room.width, room.depth, roomHeight);

    // Calculate positions for all furniture
    const positions = calculatePositions(room, objects);

    // Load all furniture models
    console.log(`[AR] Loading ${objects.length} furniture items...`);
    for (let i = 0; i < objects.length; i++) {
      setStatusMessage(`Loading ${objects[i].id} (${i + 1}/${objects.length})`);
      await loadModel(scene, objects[i], positions[i]);
      setLoadedCount(i + 1);
    }

    console.log("[AR] Scene built with", scene.children.length, "objects");
  }, [sceneGraph, calculatePositions, loadModel, createFloor, createWalls, createCeiling]);

  // Handle device orientation with smooth interpolation
  // Uses a gravity-aligned approach for proper AR experience
  const handleDeviceOrientation = useCallback((event: DeviceOrientationEvent) => {
    if (!cameraRef.current || !isCalibrated.current) return;

    const alpha = event.alpha || 0; // Compass heading (0-360)
    const beta = event.beta || 0;   // Front-back tilt (-180 to 180, 90 = phone upright)
    const gamma = event.gamma || 0; // Left-right tilt (-90 to 90)

    // Calculate yaw (horizontal rotation) relative to calibration heading
    // When looking at feet during calibration, alpha gives us the "forward" direction
    let yaw = alpha - calibrationAlphaRef.current;
    // Normalize to -180 to 180
    while (yaw > 180) yaw -= 360;
    while (yaw < -180) yaw += 360;

    // Calculate pitch (vertical look angle)
    // beta = 90 means phone is upright (looking at horizon)
    // beta < 90 means phone tilted back (looking up at ceiling)
    // beta > 90 means phone tilted forward (looking down at floor)
    // We want: looking straight = 0, looking up = negative, looking down = positive
    let pitch = beta - 90;

    // Clamp pitch to prevent gimbal issues
    pitch = THREE.MathUtils.clamp(pitch, -85, 85);

    // Account for gamma (phone tilted left/right) affecting the yaw when looking up/down
    // This corrects drift when the phone is tilted sideways
    const gammaCorrection = gamma * Math.sin(THREE.MathUtils.degToRad(beta));
    yaw -= gammaCorrection * 0.5;

    // Set target rotation (in radians)
    targetRotationRef.current = {
      x: THREE.MathUtils.degToRad(pitch),
      y: THREE.MathUtils.degToRad(yaw),
    };
  }, []);

  // Start camera
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoStreamRef.current = stream;
      }
    } catch (err) {
      console.error("Camera error:", err);
      throw new Error("Could not access camera");
    }
  };

  // Request permissions and start AR
  const startAR = async () => {
    setState("requesting");
    setStatusMessage("Requesting permissions...");

    try {
      // Request motion permission (iOS 13+)
      if (
        typeof DeviceOrientationEvent !== "undefined" &&
        typeof (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission === "function"
      ) {
        const permission = await (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission();
        if (permission !== "granted") {
          throw new Error("Motion permission denied");
        }
      }

      // Start camera
      await startCamera();

      // Initialize scene
      initScene();

      // Build room
      await buildRoom();

      // Start listening to device orientation
      window.addEventListener("deviceorientation", handleDeviceOrientation);

      // Get room bounds for movement clamping
      const roomWidth = sceneGraph?.room.width || 5;
      const roomDepth = sceneGraph?.room.depth || 5;
      const moveSpeed = 0.05;
      const smoothingFactor = 0.15; // Higher = smoother but slower response

      // Start render loop with smooth interpolation and movement
      const animate = () => {
        animationFrameRef.current = requestAnimationFrame(animate);
        if (rendererRef.current && sceneRef.current && cameraRef.current) {
          // Smooth camera rotation interpolation (lerp on euler angles)
          currentRotationRef.current.x += (targetRotationRef.current.x - currentRotationRef.current.x) * smoothingFactor;
          currentRotationRef.current.y += (targetRotationRef.current.y - currentRotationRef.current.y) * smoothingFactor;

          // Apply rotation to camera (pitch on X, yaw on Y)
          cameraRef.current.rotation.set(
            currentRotationRef.current.x,
            currentRotationRef.current.y,
            0,
            "YXZ"
          );

          // Handle movepad movement
          const moveX = moveInputRef.current.x;
          const moveY = moveInputRef.current.y;

          if (Math.abs(moveX) > 0.01 || Math.abs(moveY) > 0.01) {
            // Get camera yaw angle for horizontal movement direction
            const yaw = currentRotationRef.current.y;

            // Calculate forward and right vectors based on yaw only (ignore pitch)
            const forward = new THREE.Vector3(
              -Math.sin(yaw),
              0,
              -Math.cos(yaw)
            );
            const right = new THREE.Vector3(
              Math.cos(yaw),
              0,
              -Math.sin(yaw)
            );

            // Calculate movement
            const movement = new THREE.Vector3();
            movement.addScaledVector(forward, -moveY * moveSpeed);
            movement.addScaledVector(right, moveX * moveSpeed);

            // Update position with bounds checking
            cameraPositionRef.current.add(movement);

            // Clamp to room bounds (with padding)
            const padding = 0.3;
            cameraPositionRef.current.x = THREE.MathUtils.clamp(
              cameraPositionRef.current.x,
              -roomWidth / 2 + padding,
              roomWidth / 2 - padding
            );
            cameraPositionRef.current.z = THREE.MathUtils.clamp(
              cameraPositionRef.current.z,
              -roomDepth / 2 + padding,
              roomDepth / 2 - padding
            );

            cameraRef.current.position.copy(cameraPositionRef.current);
          }

          rendererRef.current.render(sceneRef.current, cameraRef.current);
        }
      };
      animate();

      setState("calibrating");
      setStatusMessage("Calibration Required");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start AR");
      setState("error");
    }
  };

  // Handle movepad input
  const handleMoveInput = useCallback((dx: number, dy: number) => {
    moveInputRef.current = { x: dx, y: dy };
  }, []);

  // Calibrate orientation - captures compass heading when looking at feet
  // After calibration, that direction becomes "forward" (north in scene, toward furniture)
  const calibrate = () => {
    const handler = (event: DeviceOrientationEvent) => {
      const alpha = event.alpha || 0;
      const beta = event.beta || 0;

      // Store the compass heading as our "forward" reference
      // This is the direction user is facing when looking at their feet
      calibrationAlphaRef.current = alpha;

      // Initialize rotations to start looking straight ahead (pitch = 0)
      currentRotationRef.current = { x: 0, y: 0 };
      targetRotationRef.current = { x: 0, y: 0 };

      isCalibrated.current = true;
      window.removeEventListener("deviceorientation", handler);

      console.log("[AR] Calibrated - forward heading:", alpha, "beta was:", beta);
    };
    window.addEventListener("deviceorientation", handler, { once: true });

    setState("viewing");
    setStatusMessage("Future View Active");
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (videoStreamRef.current) {
        videoStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      window.removeEventListener("deviceorientation", handleDeviceOrientation);
    };
  }, [handleDeviceOrientation]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      if (cameraRef.current && rendererRef.current) {
        cameraRef.current.aspect = window.innerWidth / window.innerHeight;
        cameraRef.current.updateProjectionMatrix();
        rendererRef.current.setSize(window.innerWidth, window.innerHeight);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (!sessionId) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center p-6">
        <div className="text-center text-white">
          <p className="text-xl mb-4">No session found</p>
          <p className="text-zinc-400 text-sm">Scan a QR code from the 3D Room View</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center">
        <div className="animate-pulse text-white">Loading room...</div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black overflow-hidden touch-none">
      {/* Camera video feed - z-index 1 */}
      <video
        ref={videoRef}
        className="fixed inset-0 w-full h-full object-cover"
        playsInline
        autoPlay
        muted
        style={{
          display: state === "viewing" || state === "calibrating" ? "block" : "none",
          zIndex: 1,
        }}
      />

      {/* 3D Canvas overlay - z-index 2, on top of video */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-full h-full"
        style={{
          display: state === "viewing" || state === "calibrating" ? "block" : "none",
          zIndex: 2,
          pointerEvents: "none",
        }}
      />

      {/* Welcome Screen */}
      {state === "welcome" && (
        <div className="fixed inset-0 bg-gradient-to-br from-purple-600 to-indigo-800 flex flex-col items-center justify-center p-8 text-center text-white">
          <h1 className="text-4xl font-bold mb-4">ROOMTHINK</h1>
          <p className="text-lg opacity-90 mb-2">Future View</p>
          <p className="text-sm opacity-70 mb-8">
            Experience your renovated room at real scale
          </p>
          <div className="bg-white/10 rounded-xl p-4 mb-8 max-w-xs">
            <p className="text-sm">
              Room: {sceneGraph?.room.width.toFixed(1)}m x {sceneGraph?.room.depth.toFixed(1)}m
            </p>
            <p className="text-sm opacity-70">
              {sceneGraph?.objects.length || 0} furniture items
            </p>
          </div>
          <button
            onClick={startAR}
            className="bg-white text-purple-700 font-semibold px-8 py-4 rounded-full text-lg shadow-lg active:scale-95 transition-transform"
          >
            Start AR Experience
          </button>
        </div>
      )}

      {/* Requesting permissions / Loading models */}
      {state === "requesting" && (
        <div className="fixed inset-0 bg-black/80 flex flex-col items-center justify-center p-8 text-center text-white">
          <div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mb-6" />
          <p className="text-lg">{statusMessage}</p>
          {totalModels > 0 && (
            <div className="mt-4 w-64">
              <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 transition-all duration-300"
                  style={{ width: `${(loadedCount / totalModels) * 100}%` }}
                />
              </div>
              <p className="text-xs text-white/60 mt-2">
                {loadedCount} / {totalModels} models loaded
              </p>
            </div>
          )}
        </div>
      )}

      {/* Error */}
      {state === "error" && (
        <div className="fixed inset-0 bg-black flex flex-col items-center justify-center p-8 text-center text-white">
          <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mb-6">
            <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <p className="text-lg text-red-400 mb-2">Error</p>
          <p className="text-sm text-zinc-400 mb-6">{error}</p>
          <button
            onClick={() => setState("welcome")}
            className="bg-purple-600 text-white px-6 py-3 rounded-full"
          >
            Try Again
          </button>
        </div>
      )}

      {/* UI Overlay for calibrating/viewing */}
      {(state === "calibrating" || state === "viewing") && (
        <>
          {/* Top bar */}
          <div className="fixed top-0 left-0 right-0 p-4 bg-gradient-to-b from-black/70 to-transparent">
            <div className="flex items-center justify-between">
              <span className="text-white font-semibold">ROOMTHINK</span>
              <span className="bg-purple-500/80 text-white text-xs px-3 py-1 rounded-full">
                {statusMessage}
              </span>
            </div>
          </div>

          {/* Calibration instructions */}
          {state === "calibrating" && (
            <div className="fixed inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="bg-black/60 rounded-2xl p-6 mx-6 text-center">
                <div className="w-20 h-20 mx-auto mb-4 relative">
                  <div className="absolute inset-0 border-2 border-green-400 rounded-full animate-pulse" />
                  <svg className="w-full h-full text-green-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
                    <path d="M12 18v-6M12 8v.01" strokeLinecap="round" />
                  </svg>
                </div>
                <p className="text-white text-lg font-medium mb-2">Point at Your Feet</p>
                <p className="text-white/70 text-sm">
                  Stand in the center of the room and point your phone straight down at your feet, then tap Set Anchor Point
                </p>
              </div>
            </div>
          )}

          {/* Movepad - bottom left when viewing */}
          {state === "viewing" && (
            <div className="fixed bottom-24 left-6" style={{ zIndex: 10 }}>
              <Movepad onMove={handleMoveInput} />
            </div>
          )}

          {/* Bottom controls */}
          <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/70 to-transparent" style={{ zIndex: 5 }}>
            {state === "calibrating" && (
              <button
                onClick={calibrate}
                className="w-full bg-green-500 text-white font-semibold py-4 rounded-xl active:scale-98 transition-transform"
              >
                Set Anchor Point
              </button>
            )}
            {state === "viewing" && (
              <div className="flex items-center justify-end">
                <button
                  onClick={() => window.location.reload()}
                  className="bg-white/20 text-white font-medium px-6 py-3 rounded-xl border border-white/30"
                >
                  Exit
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function MobileARPage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 bg-black flex items-center justify-center">
          <div className="animate-pulse text-white">Loading...</div>
        </div>
      }
    >
      <MobileARContent />
    </Suspense>
  );
}