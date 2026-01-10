"use client";

import { useState, useRef, useCallback, useEffect } from "react";

type DrawMode = "rectangle" | "circle" | "polygon" | "freehand" | "point";

interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Circle {
  cx: number;
  cy: number;
  radius: number;
}

interface Point {
  x: number;
  y: number;
}

export interface FurnitureChange {
  action: "removed" | "replaced" | "modified" | "none";
  furnitureId?: string;
  description: string;
  editPrompt: string;
}

interface SegmentEditorProps {
  imageBase64: string;
  styleName: string;
  onImageUpdate: (newImageBase64: string, change?: FurnitureChange) => void;
  roomConcept?: { furniture: Array<{ id: string; variant: string }> };
}

const DRAW_MODE_LABELS: Record<DrawMode, { label: string; icon: string; hint: string }> = {
  rectangle: { label: "Rectangle", icon: "▢", hint: "Click and drag to draw a rectangle" },
  circle: { label: "Circle", icon: "○", hint: "Click and drag to draw a circle" },
  polygon: { label: "Polygon", icon: "⬡", hint: "Click to add points, double-click to finish" },
  freehand: { label: "Freehand", icon: "✎", hint: "Click and drag to draw freely" },
  point: { label: "AI Select", icon: "◉", hint: "Click on object (left=include, right=exclude)" },
};

export function SegmentEditor({
  imageBase64,
  styleName,
  onImageUpdate,
  roomConcept,
}: SegmentEditorProps): React.ReactElement {
  const [drawMode, setDrawMode] = useState<DrawMode>("rectangle");
  const [boundingBox, setBoundingBox] = useState<BoundingBox | null>(null);
  const [circle, setCircle] = useState<Circle | null>(null);
  const [polygonPoints, setPolygonPoints] = useState<Point[]>([]);
  const [freehandPoints, setFreehandPoints] = useState<Point[]>([]);
  const [clickPoints, setClickPoints] = useState<Array<Point & { label: 0 | 1 }>>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState<Point | null>(null);
  const [currentMask, setCurrentMask] = useState<string | null>(null);
  const [isSegmenting, setIsSegmenting] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editPrompt, setEditPrompt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showMaskOverlay, setShowMaskOverlay] = useState(true);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const getImageCoordinates = useCallback((e: React.MouseEvent): Point | null => {
    if (!imageRef.current) return null;

    const rect = imageRef.current.getBoundingClientRect();
    const scaleX = imageRef.current.naturalWidth / rect.width;
    const scaleY = imageRef.current.naturalHeight / rect.height;

    const x = Math.round((e.clientX - rect.left) * scaleX);
    const y = Math.round((e.clientY - rect.top) * scaleY);

    return { x, y };
  }, []);

  const getDisplayCoordinates = useCallback((point: Point): Point | null => {
    if (!imageRef.current) return null;

    const naturalWidth = imageRef.current.naturalWidth || 1;
    const naturalHeight = imageRef.current.naturalHeight || 1;
    const rect = imageRef.current.getBoundingClientRect();

    return {
      x: (point.x / naturalWidth) * rect.width,
      y: (point.y / naturalHeight) * rect.height,
    };
  }, []);

  const clearAllShapes = useCallback(() => {
    setBoundingBox(null);
    setCircle(null);
    setPolygonPoints([]);
    setFreehandPoints([]);
    setClickPoints([]);
    setCurrentMask(null);
    setError(null);
  }, []);

  const generateMaskFromShape = useCallback(async () => {
    if (!imageRef.current) return;

    const width = imageRef.current.naturalWidth;
    const height = imageRef.current.naturalHeight;

    setIsSegmenting(true);
    setError(null);

    try {
      let response: Response;

      if (drawMode === "rectangle" && boundingBox) {
        response = await fetch("/api/segment-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64,
            box: {
              x1: boundingBox.x,
              y1: boundingBox.y,
              x2: boundingBox.x + boundingBox.width,
              y2: boundingBox.y + boundingBox.height,
            },
          }),
        });
      } else if (drawMode === "circle" && circle) {
        // Convert circle to bounding box for API
        response = await fetch("/api/segment-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64,
            box: {
              x1: Math.max(0, circle.cx - circle.radius),
              y1: Math.max(0, circle.cy - circle.radius),
              x2: Math.min(width, circle.cx + circle.radius),
              y2: Math.min(height, circle.cy + circle.radius),
            },
          }),
        });
      } else if ((drawMode === "polygon" && polygonPoints.length >= 3) ||
                 (drawMode === "freehand" && freehandPoints.length >= 3)) {
        const points = drawMode === "polygon" ? polygonPoints : freehandPoints;
        // Create mask from polygon/freehand points using canvas
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Could not get canvas context");

        // Draw white polygon on black background
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.closePath();
        ctx.fill();

        // Create colored overlay
        const colorCanvas = document.createElement("canvas");
        colorCanvas.width = width;
        colorCanvas.height = height;
        const colorCtx = colorCanvas.getContext("2d");
        if (!colorCtx) throw new Error("Could not get canvas context");

        // Draw semi-transparent blue overlay
        colorCtx.fillStyle = "rgba(0, 150, 255, 0.5)";
        colorCtx.beginPath();
        colorCtx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
          colorCtx.lineTo(points[i].x, points[i].y);
        }
        colorCtx.closePath();
        colorCtx.fill();

        const coloredMask = colorCanvas.toDataURL("image/png").split(",")[1];
        setCurrentMask(coloredMask);
        setIsSegmenting(false);
        return;
      } else if (drawMode === "point" && clickPoints.length > 0) {
        response = await fetch("/api/segment-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64,
            points: clickPoints,
          }),
        });
      } else {
        setIsSegmenting(false);
        return;
      }

      const data = await response!.json();

      if (data.error) {
        throw new Error(data.error);
      }

      if (data.masks && data.masks.length > 0) {
        setCurrentMask(data.masks[0]);
      }
    } catch (err) {
      console.error("Segmentation error:", err);
      setError(err instanceof Error ? err.message : "Failed to segment");
    } finally {
      setIsSegmenting(false);
    }
  }, [drawMode, boundingBox, circle, polygonPoints, freehandPoints, clickPoints, imageBase64]);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (isSegmenting || isEditing || currentMask) return;

    const coords = getImageCoordinates(e);
    if (!coords) return;

    if (drawMode === "point") {
      // Left click = foreground (1), right click = background (0)
      const label = e.button === 2 ? 0 : 1;
      setClickPoints(prev => [...prev, { ...coords, label: label as 0 | 1 }]);
      return;
    }

    if (drawMode === "polygon") {
      setPolygonPoints(prev => [...prev, coords]);
      return;
    }

    setIsDrawing(true);
    setDrawStart(coords);

    if (drawMode === "freehand") {
      setFreehandPoints([coords]);
    }
  }, [getImageCoordinates, isSegmenting, isEditing, currentMask, drawMode]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing || !drawStart) return;

    const coords = getImageCoordinates(e);
    if (!coords) return;

    if (drawMode === "rectangle") {
      const x = Math.min(drawStart.x, coords.x);
      const y = Math.min(drawStart.y, coords.y);
      const width = Math.abs(coords.x - drawStart.x);
      const height = Math.abs(coords.y - drawStart.y);
      setBoundingBox({ x, y, width, height });
    } else if (drawMode === "circle") {
      const dx = coords.x - drawStart.x;
      const dy = coords.y - drawStart.y;
      const radius = Math.sqrt(dx * dx + dy * dy);
      setCircle({ cx: drawStart.x, cy: drawStart.y, radius });
    } else if (drawMode === "freehand") {
      setFreehandPoints(prev => [...prev, coords]);
    }
  }, [isDrawing, drawStart, getImageCoordinates, drawMode]);

  const handleMouseUp = useCallback(() => {
    if (!isDrawing) return;

    setIsDrawing(false);
    setDrawStart(null);

    // Check if shape is valid
    if (drawMode === "rectangle" && boundingBox && boundingBox.width >= 10 && boundingBox.height >= 10) {
      generateMaskFromShape();
    } else if (drawMode === "circle" && circle && circle.radius >= 10) {
      generateMaskFromShape();
    } else if (drawMode === "freehand" && freehandPoints.length >= 10) {
      generateMaskFromShape();
    }
  }, [isDrawing, drawMode, boundingBox, circle, freehandPoints, generateMaskFromShape]);

  const handleDoubleClick = useCallback(() => {
    if (drawMode === "polygon" && polygonPoints.length >= 3) {
      generateMaskFromShape();
    }
  }, [drawMode, polygonPoints, generateMaskFromShape]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (drawMode === "point") {
      e.preventDefault();
      const coords = getImageCoordinates(e);
      if (coords) {
        setClickPoints(prev => [...prev, { ...coords, label: 0 }]);
      }
    }
  }, [drawMode, getImageCoordinates]);

  // Generate mask when points are added in point mode
  useEffect(() => {
    if (drawMode === "point" && clickPoints.length > 0 && !isSegmenting) {
      const timer = setTimeout(() => {
        generateMaskFromShape();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [clickPoints, drawMode, generateMaskFromShape, isSegmenting]);

  const handleApplyEdit = async (): Promise<void> => {
    if (!currentMask || !editPrompt.trim()) return;

    setIsEditing(true);
    setError(null);

    try {
      const response = await fetch("/api/inpaint-segment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64,
          maskBase64: currentMask,
          prompt: editPrompt,
          style: styleName,
        }),
      });

      const data = await response.json();

      if (data.error) {
        throw new Error(data.error);
      }

      if (data.imageBase64) {
        // Detect what furniture changed (if roomConcept is provided)
        let furnitureChange: FurnitureChange | undefined;

        if (roomConcept && roomConcept.furniture.length > 0) {
          try {
            const detectResponse = await fetch("/api/detect-furniture-change", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                beforeImageBase64: imageBase64,
                afterImageBase64: data.imageBase64,
                roomConcept,
                editPrompt,
              }),
            });

            const detectData = await detectResponse.json();

            if (detectData.change && detectData.change.action !== "none") {
              furnitureChange = {
                ...detectData.change,
                editPrompt,
              };
              console.log("[SegmentEditor] Detected furniture change:", furnitureChange);
            }
          } catch (detectErr) {
            console.error("Failed to detect furniture change:", detectErr);
            // Continue without change detection - non-critical
          }
        }

        onImageUpdate(data.imageBase64, furnitureChange);
        clearAllShapes();
        setEditPrompt("");
      } else if (data.textResponse) {
        setError(data.textResponse);
      }
    } catch (err) {
      console.error("Inpainting error:", err);
      setError(err instanceof Error ? err.message : "Failed to apply edit");
    } finally {
      setIsEditing(false);
    }
  };

  const handleClearSelection = (): void => {
    clearAllShapes();
    setEditPrompt("");
  };

  // Get display coordinates for shapes (returns pixel values for SVG)
  const getDisplayBox = useCallback((): { x: number; y: number; width: number; height: number } | null => {
    if (!boundingBox || !imageRef.current) return null;

    const naturalWidth = imageRef.current.naturalWidth || 1;
    const naturalHeight = imageRef.current.naturalHeight || 1;
    const rect = imageRef.current.getBoundingClientRect();

    return {
      x: (boundingBox.x / naturalWidth) * rect.width,
      y: (boundingBox.y / naturalHeight) * rect.height,
      width: (boundingBox.width / naturalWidth) * rect.width,
      height: (boundingBox.height / naturalHeight) * rect.height,
    };
  }, [boundingBox]);

  const getDisplayCircle = useCallback((): { cx: number; cy: number; r: number } | null => {
    if (!circle || !imageRef.current) return null;

    const naturalWidth = imageRef.current.naturalWidth || 1;
    const naturalHeight = imageRef.current.naturalHeight || 1;
    const rect = imageRef.current.getBoundingClientRect();

    return {
      cx: (circle.cx / naturalWidth) * rect.width,
      cy: (circle.cy / naturalHeight) * rect.height,
      r: (circle.radius / Math.max(naturalWidth, naturalHeight)) * Math.max(rect.width, rect.height),
    };
  }, [circle]);

  const displayBox = getDisplayBox();
  const displayCircle = getDisplayCircle();

  return (
    <div className="space-y-4">
      {/* Drawing mode selector */}
      <div className="flex gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg overflow-x-auto">
        {(Object.keys(DRAW_MODE_LABELS) as DrawMode[]).map((mode) => (
          <button
            key={mode}
            onClick={() => {
              setDrawMode(mode);
              clearAllShapes();
            }}
            disabled={isSegmenting || isEditing || !!currentMask}
            className={`flex-1 min-w-[60px] px-2 py-2 text-xs font-medium rounded-md transition-colors ${
              drawMode === mode
                ? "bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-sm"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            <span className="block text-lg">{DRAW_MODE_LABELS[mode].icon}</span>
            <span className="block mt-0.5">{DRAW_MODE_LABELS[mode].label}</span>
          </button>
        ))}
      </div>

      {/* Image with drawing overlay */}
      <div
        ref={containerRef}
        className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-zinc-900 select-none"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
      >
        <img
          ref={imageRef}
          src={`data:image/jpeg;base64,${imageBase64}`}
          alt="Room to edit"
          className="h-full w-full object-cover cursor-crosshair"
          draggable={false}
        />

        {/* SVG overlay for shapes */}
        <svg
          ref={svgRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ overflow: "visible" }}
        >
          {/* Rectangle */}
          {displayBox && drawMode === "rectangle" && (
            <rect
              x={displayBox.x}
              y={displayBox.y}
              width={displayBox.width}
              height={displayBox.height}
              fill="rgba(59, 130, 246, 0.2)"
              stroke="rgb(59, 130, 246)"
              strokeWidth="2"
            />
          )}

          {/* Circle */}
          {displayCircle && drawMode === "circle" && (
            <ellipse
              cx={displayCircle.cx}
              cy={displayCircle.cy}
              rx={displayCircle.r}
              ry={displayCircle.r}
              fill="rgba(59, 130, 246, 0.2)"
              stroke="rgb(59, 130, 246)"
              strokeWidth="2"
            />
          )}

          {/* Polygon points */}
          {polygonPoints.length > 0 && drawMode === "polygon" && (
            <>
              <polygon
                points={polygonPoints
                  .map((p) => {
                    const dp = getDisplayCoordinates(p);
                    return dp ? `${dp.x},${dp.y}` : "";
                  })
                  .join(" ")}
                fill="rgba(59, 130, 246, 0.2)"
                stroke="rgb(59, 130, 246)"
                strokeWidth="2"
              />
              {polygonPoints.map((p, i) => {
                const dp = getDisplayCoordinates(p);
                return dp ? (
                  <circle
                    key={i}
                    cx={dp.x}
                    cy={dp.y}
                    r="4"
                    fill="white"
                    stroke="rgb(59, 130, 246)"
                    strokeWidth="2"
                  />
                ) : null;
              })}
            </>
          )}

          {/* Freehand path */}
          {freehandPoints.length > 1 && drawMode === "freehand" && (
            <path
              d={
                "M " +
                freehandPoints
                  .map((p) => {
                    const dp = getDisplayCoordinates(p);
                    return dp ? `${dp.x} ${dp.y}` : "";
                  })
                  .join(" L ") +
                " Z"
              }
              fill="rgba(59, 130, 246, 0.2)"
              stroke="rgb(59, 130, 246)"
              strokeWidth="2"
            />
          )}

          {/* Click points for AI select */}
          {clickPoints.map((p, i) => {
            const dp = getDisplayCoordinates(p);
            return dp ? (
              <g key={i}>
                <circle
                  cx={dp.x}
                  cy={dp.y}
                  r="8"
                  fill={p.label === 1 ? "rgb(34, 197, 94)" : "rgb(239, 68, 68)"}
                  stroke="white"
                  strokeWidth="2"
                />
                <text
                  x={dp.x}
                  y={dp.y + 4}
                  textAnchor="middle"
                  fill="white"
                  fontSize="10"
                  fontWeight="bold"
                >
                  {p.label === 1 ? "+" : "-"}
                </text>
              </g>
            ) : null;
          })}
        </svg>

        {/* Mask overlay */}
        {currentMask && showMaskOverlay && (
          <img
            src={`data:image/png;base64,${currentMask}`}
            alt="Selection mask"
            className="absolute inset-0 h-full w-full object-cover pointer-events-none"
          />
        )}

        {/* Loading overlay */}
        {(isSegmenting || isEditing) && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <div className="text-center text-white">
              <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-sm">
                {isSegmenting ? "Detecting segment..." : "Applying edit..."}
              </p>
            </div>
          </div>
        )}

        {/* Instructions badge */}
        <div className="absolute top-4 left-4 rounded-full bg-black/60 px-3 py-1.5 text-xs text-white backdrop-blur-sm">
          {currentMask
            ? "Selected area highlighted"
            : DRAW_MODE_LABELS[drawMode].hint}
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-3">
        {/* Mask toggle and clear */}
        {currentMask && (
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
              <input
                type="checkbox"
                checked={showMaskOverlay}
                onChange={(e) => setShowMaskOverlay(e.target.checked)}
                className="rounded"
              />
              Show selection overlay
            </label>
            <button
              onClick={handleClearSelection}
              className="text-sm text-red-600 hover:text-red-700"
            >
              Clear selection
            </button>
          </div>
        )}

        {/* Clear points button for point mode */}
        {drawMode === "point" && clickPoints.length > 0 && !currentMask && (
          <button
            onClick={() => setClickPoints([])}
            className="text-sm text-zinc-500 hover:text-zinc-700"
          >
            Clear points ({clickPoints.length})
          </button>
        )}

        {/* Edit prompt */}
        {currentMask && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              What would you like to change?
            </label>
            <textarea
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              placeholder="e.g., Replace this sofa with a modern gray sectional"
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 p-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white"
              rows={2}
              disabled={isEditing}
            />
            <button
              onClick={handleApplyEdit}
              disabled={!editPrompt.trim() || isEditing}
              className="w-full rounded-full bg-blue-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:bg-zinc-400 disabled:cursor-not-allowed"
            >
              {isEditing ? "Applying Edit..." : "Apply Edit"}
            </button>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div className="rounded-lg bg-red-50 dark:bg-red-900/20 p-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {/* Help text */}
        <div className="text-xs text-zinc-500 dark:text-zinc-400 space-y-1">
          <p>{DRAW_MODE_LABELS[drawMode].hint}</p>
          {drawMode === "point" && (
            <p className="text-green-600 dark:text-green-400">
              Green (+) = include area | Red (-) = exclude area (right-click)
            </p>
          )}
        </div>
      </div>
    </div>
  );
}