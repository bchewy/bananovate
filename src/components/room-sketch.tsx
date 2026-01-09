"use client";

import type { ScaledMeasurements } from "@/lib/types";

interface RoomSketchProps {
  measurements: ScaledMeasurements;
}

function formatRange(min: number, max: number, unit: string): string {
  const minVal = unit === "m" ? (min / 1000).toFixed(1) : min.toFixed(0);
  const maxVal = unit === "m" ? (max / 1000).toFixed(1) : max.toFixed(0);
  return `${minVal}-${maxVal}${unit}`;
}

function getConfidenceColor(
  confidence: "low" | "medium" | "high"
): string {
  switch (confidence) {
    case "high":
      return "text-green-600";
    case "medium":
      return "text-yellow-600";
    case "low":
      return "text-red-600";
  }
}

export function RoomSketch({
  measurements,
}: RoomSketchProps): React.ReactElement {
  const { walls = [], floorAreaRangeM2, ceilingHeight, layoutType } = measurements;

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
      <h3 className="text-lg font-semibold mb-4 text-zinc-900">Room Estimate</h3>

      <div className="mb-6">
        <div className="flex items-center justify-center h-48 bg-zinc-100 rounded-lg mb-4">
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full max-w-[200px]"
          >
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
            {walls.map((wall, i) => {
              const angle = (i / walls.length) * 2 * Math.PI - Math.PI / 2;
              const x = 100 + Math.cos(angle) * 60;
              const y = 100 + Math.sin(angle) * 60;
              return (
                <text
                  key={wall.id}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  className="text-xs fill-zinc-600"
                >
                  {formatRange(
                    wall.lengthRangeMm.min,
                    wall.lengthRangeMm.max,
                    "m"
                  )}
                </text>
              );
            })}
          </svg>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-zinc-500 text-xs uppercase tracking-wide">Floor Area</span>
            <p className="font-semibold text-zinc-900">
              {floorAreaRangeM2.min.toFixed(1)}-{floorAreaRangeM2.max.toFixed(1)} m²
            </p>
          </div>
          <div>
            <span className="text-zinc-500 text-xs uppercase tracking-wide">Ceiling</span>
            <p className="font-semibold text-zinc-900 capitalize">{ceilingHeight}</p>
          </div>
          <div>
            <span className="text-zinc-500 text-xs uppercase tracking-wide">Layout</span>
            <p className="font-semibold text-zinc-900 capitalize">
              {layoutType.replace("-", " ")}
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-zinc-200 pt-4">
        <h4 className="text-sm font-semibold mb-3 text-zinc-900">Wall Measurements</h4>
        <div className="space-y-2">
          {walls.map((wall) => (
            <div
              key={wall.id}
              className="flex items-center justify-between text-sm"
            >
              <span className="text-zinc-700 font-medium">{wall.id}</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-zinc-900">
                  {formatRange(
                    wall.lengthRangeMm.min,
                    wall.lengthRangeMm.max,
                    "m"
                  )}
                </span>
                <span
                  className={`text-xs font-medium ${getConfidenceColor(wall.confidence)}`}
                >
                  ({wall.confidence})
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
