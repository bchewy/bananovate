"use client";

import { useState } from "react";
import type { ScaledMeasurements } from "@/lib/types";
import { RoomDrawer } from "./room-drawer";

interface RoomSketchProps {
  measurements: ScaledMeasurements;
  onUpdate?: (measurements: ScaledMeasurements) => void;
  editable?: boolean;
}

function formatRange(min: number, max: number): string {
  const minVal = (min / 1000).toFixed(1);
  const maxVal = (max / 1000).toFixed(1);
  return `${minVal}-${maxVal}m`;
}

function getConfidenceColor(confidence: "low" | "medium" | "high"): string {
  switch (confidence) {
    case "high":
      return "text-green-600";
    case "medium":
      return "text-yellow-600";
    case "low":
      return "text-red-600";
  }
}

const CEILING_OPTIONS: Array<{ value: ScaledMeasurements["ceilingHeight"]; label: string }> = [
  { value: "low", label: "Low (<2.4m)" },
  { value: "standard", label: "Standard (2.4-2.7m)" },
  { value: "high", label: "High (>2.7m)" },
];

const LAYOUT_OPTIONS: Array<{ value: ScaledMeasurements["layoutType"]; label: string }> = [
  { value: "rectangular", label: "Rectangular" },
  { value: "l-shaped", label: "L-Shaped" },
  { value: "irregular", label: "Irregular" },
  { value: "custom", label: "Draw" },
];

export function RoomSketch({
  measurements,
  onUpdate,
  editable = true,
}: RoomSketchProps): React.ReactElement {
  const { walls = [], floorAreaRangeM2, ceilingHeight, layoutType, customShape } = measurements;
  const [editingWall, setEditingWall] = useState<string | null>(null);
  const [editingFloorArea, setEditingFloorArea] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);

  const handleWallUpdate = (wallId: string, minMm: number, maxMm: number) => {
    if (!onUpdate) return;
    const newWalls = walls.map((w) =>
      w.id === wallId
        ? { ...w, lengthRangeMm: { min: minMm, max: maxMm }, confidence: "high" as const }
        : w
    );
    const area = calculateFloorArea(newWalls);
    onUpdate({
      ...measurements,
      walls: newWalls,
      floorAreaRangeM2: area,
    });
    setEditingWall(null);
  };

  const handleFloorAreaUpdate = (minM2: number, maxM2: number) => {
    if (!onUpdate) return;
    onUpdate({
      ...measurements,
      floorAreaRangeM2: { min: minM2, max: maxM2 },
    });
    setEditingFloorArea(false);
  };

  const handleCeilingUpdate = (value: ScaledMeasurements["ceilingHeight"]) => {
    if (!onUpdate) return;
    onUpdate({ ...measurements, ceilingHeight: value });
  };

  const handleLayoutUpdate = (value: ScaledMeasurements["layoutType"]) => {
    if (!onUpdate) return;
    if (value === "custom") {
      setIsDrawing(true);
      return;
    }
    onUpdate({ ...measurements, layoutType: value, customShape: undefined });
  };

  const handleDrawingComplete = (
    points: Array<{ x: number; y: number }>,
    areaM2: number
  ) => {
    if (!onUpdate) return;
    onUpdate({
      ...measurements,
      layoutType: "custom",
      customShape: { points, scaleMeters: 5 },
      floorAreaRangeM2: { min: areaM2 * 0.9, max: areaM2 * 1.1 },
    });
    setIsDrawing(false);
  };

  const calculateFloorArea = (
    wallList: ScaledMeasurements["walls"]
  ): { min: number; max: number } => {
    if (wallList.length < 2) return { min: 10, max: 15 };
    const lengths = wallList.map((w) => ({
      min: w.lengthRangeMm.min / 1000,
      max: w.lengthRangeMm.max / 1000,
    }));
    const width = lengths[0];
    const depth = lengths[1];
    return {
      min: Math.round(width.min * depth.min * 10) / 10,
      max: Math.round(width.max * depth.max * 10) / 10,
    };
  };

  if (!floorAreaRangeM2 || !layoutType) {
    return (
      <div className="rounded-xl bg-white p-6 shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-zinc-900">Room Estimate</h3>
        <p className="text-zinc-600">No measurements available yet.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white p-6 shadow-lg">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-zinc-900">Room Estimate</h3>
        {editable && (
          <span className="text-xs text-blue-600 font-medium">Tap values to edit</span>
        )}
      </div>

      <div className="mb-6">
        {isDrawing ? (
          <RoomDrawer
            onComplete={handleDrawingComplete}
            onCancel={() => setIsDrawing(false)}
          />
        ) : (
          <div className="flex items-center justify-center h-48 bg-zinc-100 rounded-lg mb-4 relative">
            <svg viewBox="0 0 200 200" className="w-full h-full max-w-[200px]">
              {layoutType === "rectangular" && (
                <rect
                  x="30"
                  y="30"
                  width="140"
                  height="140"
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="3"
                />
              )}
              {layoutType === "l-shaped" && (
                <path
                  d="M30,30 L170,30 L170,100 L100,100 L100,170 L30,170 Z"
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="3"
                />
              )}
              {layoutType === "irregular" && (
                <polygon
                  points="30,50 100,30 170,50 170,150 100,170 30,150"
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="3"
                />
              )}
              {layoutType === "custom" && customShape && (
                <polygon
                  points={customShape.points
                    .map((p) => `${p.x * 200},${p.y * 200}`)
                    .join(" ")}
                  fill="rgba(59, 130, 246, 0.1)"
                  stroke="#3b82f6"
                  strokeWidth="3"
                />
              )}
              {layoutType !== "custom" && walls.slice(0, 4).map((wall, i) => {
                const positions = [
                  { x: 100, y: 15 },
                  { x: 185, y: 100 },
                  { x: 100, y: 185 },
                  { x: 15, y: 100 },
                ];
                const pos = positions[i] || { x: 100, y: 100 };
                return (
                  <text
                    key={wall.id}
                    x={pos.x}
                    y={pos.y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className={`text-xs fill-zinc-600 ${editable ? "cursor-pointer hover:fill-blue-600" : ""}`}
                    onClick={() => editable && setEditingWall(wall.id)}
                  >
                    {formatRange(wall.lengthRangeMm.min, wall.lengthRangeMm.max)}
                  </text>
                );
              })}
            </svg>
            {layoutType === "custom" && editable && (
              <button
                onClick={() => setIsDrawing(true)}
                className="absolute bottom-2 right-2 px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
              >
                Redraw
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-zinc-500 text-xs uppercase tracking-wide">Floor Area</span>
            {editingFloorArea ? (
              <FloorAreaEditor
                min={floorAreaRangeM2.min}
                max={floorAreaRangeM2.max}
                onSave={handleFloorAreaUpdate}
                onCancel={() => setEditingFloorArea(false)}
              />
            ) : (
              <p
                className={`font-semibold text-zinc-900 ${editable ? "cursor-pointer hover:text-blue-600" : ""}`}
                onClick={() => editable && setEditingFloorArea(true)}
              >
                {floorAreaRangeM2.min.toFixed(1)}-{floorAreaRangeM2.max.toFixed(1)} m²
              </p>
            )}
          </div>
          <div>
            <span className="text-zinc-500 text-xs uppercase tracking-wide">Ceiling</span>
            {editable ? (
              <select
                value={ceilingHeight}
                onChange={(e) => handleCeilingUpdate(e.target.value as ScaledMeasurements["ceilingHeight"])}
                className="block w-full font-semibold text-zinc-900 bg-transparent border-none p-0 cursor-pointer focus:ring-0"
              >
                {CEILING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <p className="font-semibold text-zinc-900 capitalize">{ceilingHeight}</p>
            )}
          </div>
          <div className="col-span-2">
            <span className="text-zinc-500 text-xs uppercase tracking-wide">Layout</span>
            {editable ? (
              <div className="flex gap-2 mt-1">
                {LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleLayoutUpdate(opt.value)}
                    className={`px-3 py-1 text-xs rounded-full transition-colors ${
                      layoutType === opt.value
                        ? "bg-blue-600 text-white"
                        : "bg-zinc-200 text-zinc-700 hover:bg-zinc-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="font-semibold text-zinc-900 capitalize">
                {layoutType.replace("-", " ")}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-zinc-200 pt-4">
        <h4 className="text-sm font-semibold mb-3 text-zinc-900">Wall Measurements</h4>
        <div className="space-y-2">
          {walls.map((wall) => (
            <div key={wall.id}>
              {editingWall === wall.id ? (
                <WallEditor
                  wall={wall}
                  onSave={(min, max) => handleWallUpdate(wall.id, min, max)}
                  onCancel={() => setEditingWall(null)}
                />
              ) : (
                <div
                  className={`flex items-center justify-between text-sm p-2 rounded-lg ${
                    editable ? "cursor-pointer hover:bg-zinc-100" : ""
                  }`}
                  onClick={() => editable && setEditingWall(wall.id)}
                >
                  <span className="text-zinc-700 font-medium">{wall.id}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-zinc-900">
                      {formatRange(wall.lengthRangeMm.min, wall.lengthRangeMm.max)}
                    </span>
                    <span className={`text-xs font-medium ${getConfidenceColor(wall.confidence)}`}>
                      ({wall.confidence})
                    </span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WallEditor({
  wall,
  onSave,
  onCancel,
}: {
  wall: ScaledMeasurements["walls"][0];
  onSave: (minMm: number, maxMm: number) => void;
  onCancel: () => void;
}) {
  const [minM, setMinM] = useState((wall.lengthRangeMm.min / 1000).toFixed(1));
  const [maxM, setMaxM] = useState((wall.lengthRangeMm.max / 1000).toFixed(1));

  return (
    <div className="p-3 bg-blue-50 rounded-lg">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-sm font-medium text-zinc-700">{wall.id}</span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          step="0.1"
          value={minM}
          onChange={(e) => setMinM(e.target.value)}
          className="w-20 px-2 py-1 text-sm border rounded"
          placeholder="Min"
        />
        <span className="text-zinc-500">-</span>
        <input
          type="number"
          step="0.1"
          value={maxM}
          onChange={(e) => setMaxM(e.target.value)}
          className="w-20 px-2 py-1 text-sm border rounded"
          placeholder="Max"
        />
        <span className="text-sm text-zinc-500">m</span>
      </div>
      <div className="flex gap-2 mt-2">
        <button
          onClick={() => onSave(parseFloat(minM) * 1000, parseFloat(maxM) * 1000)}
          className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Save
        </button>
        <button
          onClick={onCancel}
          className="px-3 py-1 text-xs bg-zinc-200 text-zinc-700 rounded hover:bg-zinc-300"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function FloorAreaEditor({
  min,
  max,
  onSave,
  onCancel,
}: {
  min: number;
  max: number;
  onSave: (minM2: number, maxM2: number) => void;
  onCancel: () => void;
}) {
  const [minVal, setMinVal] = useState(min.toFixed(1));
  const [maxVal, setMaxVal] = useState(max.toFixed(1));

  return (
    <div className="mt-1">
      <div className="flex items-center gap-1">
        <input
          type="number"
          step="0.5"
          value={minVal}
          onChange={(e) => setMinVal(e.target.value)}
          className="w-14 px-1 py-0.5 text-sm border rounded"
        />
        <span className="text-zinc-500">-</span>
        <input
          type="number"
          step="0.5"
          value={maxVal}
          onChange={(e) => setMaxVal(e.target.value)}
          className="w-14 px-1 py-0.5 text-sm border rounded"
        />
        <span className="text-xs text-zinc-500">m²</span>
      </div>
      <div className="flex gap-1 mt-1">
        <button
          onClick={() => onSave(parseFloat(minVal), parseFloat(maxVal))}
          className="px-2 py-0.5 text-xs bg-blue-600 text-white rounded"
        >
          Save
        </button>
        <button
          onClick={onCancel}
          className="px-2 py-0.5 text-xs bg-zinc-200 text-zinc-700 rounded"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
