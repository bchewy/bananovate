"use client";

import { STYLES, type StyleId } from "@/lib/types";

interface StylePickerProps {
  selectedStyle: StyleId | null;
  onSelect: (styleId: StyleId) => void;
}

export function StylePicker({
  selectedStyle,
  onSelect,
}: StylePickerProps): React.ReactElement {
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Choose a Style</h3>
      <div className="grid gap-3">
        {STYLES.map((style) => (
          <button
            key={style.id}
            onClick={() => onSelect(style.id)}
            className={`p-4 rounded-xl text-left transition-all ${
              selectedStyle === style.id
                ? "bg-blue-600 text-white ring-2 ring-blue-600 ring-offset-2"
                : "bg-white hover:bg-zinc-50 border border-zinc-200"
            }`}
          >
            <div className={`font-semibold ${selectedStyle === style.id ? "text-white" : "text-zinc-900"}`}>
              {style.name}
            </div>
            <div
              className={`text-sm ${
                selectedStyle === style.id ? "text-blue-100" : "text-zinc-600"
              }`}
            >
              {style.description}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
