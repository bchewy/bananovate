"use client";

import { useRef, useState, useEffect, useCallback } from "react";

interface Point {
  x: number;
  y: number;
}

interface RoomDrawerProps {
  onComplete: (points: Point[], areaM2: number) => void;
  onCancel: () => void;
  initialScaleMeters?: number;
}

export function RoomDrawer({
  onComplete,
  onCancel,
  initialScaleMeters = 5,
}: RoomDrawerProps): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [scaleMeters, setScaleMeters] = useState(initialScaleMeters);
  const [canvasSize, setCanvasSize] = useState({ width: 300, height: 300 });

  useEffect(() => {
    const updateSize = () => {
      const container = canvasRef.current?.parentElement;
      if (container) {
        const size = Math.min(container.clientWidth - 32, 350);
        setCanvasSize({ width: size, height: size });
      }
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  const getPointFromEvent = useCallback(
    (e: React.MouseEvent | React.TouchEvent): Point | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;

      const rect = canvas.getBoundingClientRect();
      let clientX: number, clientY: number;

      if ("touches" in e) {
        if (e.touches.length === 0) return null;
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      } else {
        clientX = e.clientX;
        clientY = e.clientY;
      }

      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    },
    []
  );

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#f4f4f5";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const gridSize = canvas.width / 10;
    ctx.strokeStyle = "#e4e4e7";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      ctx.beginPath();
      ctx.moveTo(i * gridSize, 0);
      ctx.lineTo(i * gridSize, canvas.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * gridSize);
      ctx.lineTo(canvas.width, i * gridSize);
      ctx.stroke();
    }

    if (points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);

      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }

      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();

      if (points.length > 2) {
        ctx.lineTo(points[0].x, points[0].y);
        ctx.fillStyle = "rgba(59, 130, 246, 0.1)";
        ctx.fill();
      }
    }

    if (points.length > 0) {
      ctx.fillStyle = "#3b82f6";
      ctx.beginPath();
      ctx.arc(points[0].x, points[0].y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [points]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas, canvasSize]);

  const handleStart = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const point = getPointFromEvent(e);
    if (point) {
      setIsDrawing(true);
      setPoints([point]);
    }
  };

  const handleMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    e.preventDefault();

    const point = getPointFromEvent(e);
    if (point) {
      setPoints((prev) => {
        const last = prev[prev.length - 1];
        const dist = Math.sqrt((point.x - last.x) ** 2 + (point.y - last.y) ** 2);
        if (dist > 5) {
          return [...prev, point];
        }
        return prev;
      });
    }
  };

  const handleEnd = () => {
    setIsDrawing(false);
  };

  const calculateArea = (): number => {
    if (points.length < 3) return 0;

    let area = 0;
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length;
      area += points[i].x * points[j].y;
      area -= points[j].x * points[i].y;
    }
    area = Math.abs(area) / 2;

    const pixelsPerMeter = canvasSize.width / scaleMeters;
    const areaM2 = area / (pixelsPerMeter * pixelsPerMeter);

    return Math.round(areaM2 * 10) / 10;
  };

  const handleClear = () => {
    setPoints([]);
  };

  const handleDone = () => {
    if (points.length < 3) return;

    const normalizedPoints = points.map((p) => ({
      x: p.x / canvasSize.width,
      y: p.y / canvasSize.height,
    }));

    onComplete(normalizedPoints, calculateArea());
  };

  const areaM2 = calculateArea();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-zinc-900">Draw Your Room</h4>
        <div className="flex items-center gap-2">
          <label className="text-xs text-zinc-500">Grid scale:</label>
          <select
            value={scaleMeters}
            onChange={(e) => setScaleMeters(Number(e.target.value))}
            className="text-xs border rounded px-2 py-1"
          >
            <option value={3}>3m</option>
            <option value={4}>4m</option>
            <option value={5}>5m</option>
            <option value={6}>6m</option>
            <option value={8}>8m</option>
            <option value={10}>10m</option>
          </select>
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        Draw the outline of your room. Each grid square = {(scaleMeters / 10).toFixed(1)}m
      </p>

      <div className="flex justify-center">
        <canvas
          ref={canvasRef}
          width={canvasSize.width}
          height={canvasSize.height}
          className="border-2 border-zinc-300 rounded-lg touch-none cursor-crosshair"
          onMouseDown={handleStart}
          onMouseMove={handleMove}
          onMouseUp={handleEnd}
          onMouseLeave={handleEnd}
          onTouchStart={handleStart}
          onTouchMove={handleMove}
          onTouchEnd={handleEnd}
        />
      </div>

      {points.length > 2 && (
        <div className="text-center">
          <span className="text-sm text-zinc-600">Estimated area: </span>
          <span className="text-lg font-semibold text-blue-600">{areaM2} m²</span>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={handleClear}
          className="flex-1 px-4 py-2 text-sm bg-zinc-200 text-zinc-700 rounded-lg hover:bg-zinc-300"
        >
          Clear
        </button>
        <button
          onClick={onCancel}
          className="flex-1 px-4 py-2 text-sm bg-zinc-200 text-zinc-700 rounded-lg hover:bg-zinc-300"
        >
          Cancel
        </button>
        <button
          onClick={handleDone}
          disabled={points.length < 3}
          className="flex-1 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-zinc-400"
        >
          Done
        </button>
      </div>
    </div>
  );
}
