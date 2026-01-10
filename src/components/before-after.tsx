"use client";

import { useState } from "react";

interface BeforeAfterProps {
  beforeImage?: string;
  afterImage?: string;
  beforeUrl?: string;
  afterUrl?: string;
  styleName: string;
}

function getImageSrc(base64?: string, url?: string): string {
  if (url) return url;
  if (base64) return `data:image/jpeg;base64,${base64}`;
  return "";
}

export function BeforeAfter({
  beforeImage,
  afterImage,
  beforeUrl,
  afterUrl,
  styleName,
}: BeforeAfterProps): React.ReactElement {
  const [showAfter, setShowAfter] = useState(true);

  const beforeSrc = getImageSrc(beforeImage, beforeUrl);
  const afterSrc = getImageSrc(afterImage, afterUrl);

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-zinc-900">
        <img
          src={beforeSrc}
          alt="Original room"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            showAfter ? "opacity-0" : "opacity-100"
          }`}
        />
        <img
          src={afterSrc}
          alt={`Room with ${styleName} style`}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            showAfter ? "opacity-100" : "opacity-0"
          }`}
        />

        <div className="absolute top-4 left-4 rounded-full bg-black/50 px-3 py-1 text-sm text-white backdrop-blur-sm">
          {showAfter ? styleName : "Original"}
        </div>
      </div>

      <div className="flex justify-center">
        <div className="inline-flex rounded-full bg-zinc-100 p-1">
          <button
            onClick={() => setShowAfter(false)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              !showAfter
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Before
          </button>
          <button
            onClick={() => setShowAfter(true)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              showAfter
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            After
          </button>
        </div>
      </div>
    </div>
  );
}
