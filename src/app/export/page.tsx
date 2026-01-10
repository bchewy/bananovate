"use client";

import { Suspense, useMemo, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { SceneGraph, SceneGraphObject } from "@/lib/scene-graph-builder";
import {
  getFurnitureInfo,
  formatMaterialName,
  formatPriceRange,
  type SearchUrls,
  type PriceRange,
} from "@/lib/furniture-catalog";

function escapeCSV(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function generateCSV(items: ShoppingItem[]): string {
  const headers = ["Item Name", "Category", "Material", "Price Range", "Shopee Link", "Lazada Link"];
  const rows = items.map((item) => [
    escapeCSV(item.displayName),
    escapeCSV(item.category),
    escapeCSV(item.materialDisplay),
    escapeCSV(item.priceRangeDisplay),
    escapeCSV(item.searchUrls.shopee),
    escapeCSV(item.searchUrls.lazada),
  ]);

  return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

interface ShoppingItem {
  id: string;
  displayName: string;
  category: string;
  material: string;
  materialDisplay: string;
  isCustom: boolean;
  searchUrls: SearchUrls;
  priceRange: PriceRange | null;
  priceRangeDisplay: string;
}

function ShoppingItemCard({ item }: { item: ShoppingItem }): React.ReactElement {
  return (
    <div className="bg-zinc-800 rounded-xl p-4 border border-zinc-700">
      <div className="flex items-start justify-between mb-3">
        <div>
          <h3 className="font-medium text-white">{item.displayName}</h3>
          <p className="text-sm text-zinc-400">
            {item.isCustom ? "Custom furniture" : item.materialDisplay}
          </p>
          <p className="text-sm text-green-400 mt-1">
            {item.priceRangeDisplay}
          </p>
        </div>
        {item.isCustom && (
          <span className="px-2 py-1 bg-purple-900/50 text-purple-300 text-xs rounded-full">
            Custom
          </span>
        )}
      </div>

      <div className="flex gap-2">
        <a
          href={item.searchUrls.shopee}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 py-2 px-4 bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium rounded-lg text-center transition-colors"
        >
          Shopee
        </a>
        <a
          href={item.searchUrls.lazada}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg text-center transition-colors"
        >
          Lazada
        </a>
      </div>
    </div>
  );
}

function ExportContent(): React.ReactElement {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionIdParam = searchParams.get("session");

  const session = useQuery(
    api.sessions.getWithUrls,
    sessionIdParam ? { id: sessionIdParam as Id<"sessions"> } : "skip"
  );

  const shoppingItems: ShoppingItem[] = useMemo(() => {
    if (!session?.sceneGraph) return [];

    const sceneGraph = session.sceneGraph as SceneGraph;

    return sceneGraph.objects.map((obj: SceneGraphObject, index: number) => {
      const info = getFurnitureInfo(
        obj.id,
        obj.variant,
        obj.material,
        obj.customUrl
      );

      return {
        id: `${obj.id}.${obj.variant}-${index}`,
        displayName: info.displayName,
        category: info.category,
        material: obj.material,
        materialDisplay: formatMaterialName(obj.material),
        isCustom: info.isCustom,
        searchUrls: info.searchUrls,
        priceRange: info.priceRange,
        priceRangeDisplay: formatPriceRange(info.priceRange),
      };
    });
  }, [session?.sceneGraph]);

  const groupedItems = useMemo(() => {
    const groups: Record<string, ShoppingItem[]> = {};

    shoppingItems.forEach((item) => {
      if (!groups[item.category]) {
        groups[item.category] = [];
      }
      groups[item.category].push(item);
    });

    return groups;
  }, [shoppingItems]);

  const handleExportCSV = useCallback(() => {
    if (shoppingItems.length === 0) return;

    const csv = generateCSV(shoppingItems);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "shopping-list.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [shoppingItems]);

  if (!sessionIdParam) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-900 p-4">
        <p className="text-zinc-500">No session found</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-900 p-4">
        <div className="animate-pulse text-zinc-500">Loading session...</div>
      </div>
    );
  }

  if (!session.sceneGraph || shoppingItems.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-900 p-4">
        <p className="text-zinc-500 mb-4">No furniture items in your room yet.</p>
        <button
          onClick={() => router.push(`/room-3d?session=${sessionIdParam}`)}
          className="text-blue-400 underline"
        >
          Go to 3D Room View
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-900 text-white">
      <header className="sticky top-0 bg-black/80 backdrop-blur-sm border-b border-zinc-800 p-4 z-10">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Shopping List</h1>
            <p className="text-sm text-zinc-400">
              {shoppingItems.length} item{shoppingItems.length !== 1 ? "s" : ""}{" "}
              from your room
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleExportCSV}
              className="text-sm text-green-400 hover:text-green-300"
            >
              Export CSV
            </button>
            <button
              onClick={() => router.push(`/room-3d?session=${sessionIdParam}`)}
              className="text-sm text-blue-400 hover:text-blue-300"
            >
              Back to 3D View
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 pb-28">
        {Object.entries(groupedItems).map(([category, items]) => (
          <section key={category} className="mb-8">
            <h2 className="text-sm font-semibold text-zinc-500 uppercase tracking-wide mb-3">
              {category}
            </h2>
            <div className="space-y-3">
              {items.map((item) => (
                <ShoppingItemCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        ))}
      </main>

      <footer className="fixed bottom-0 left-0 right-0 bg-black/80 backdrop-blur-sm border-t border-zinc-800 p-4">
        <div className="max-w-2xl mx-auto flex gap-3">
          <button
            onClick={() => router.push(`/room-3d?session=${sessionIdParam}`)}
            className="flex-1 py-3 rounded-full border border-zinc-700 text-white font-medium hover:bg-zinc-800 transition-colors"
          >
            Back to 3D View
          </button>
          <button
            onClick={() => router.push("/")}
            className="flex-1 py-3 rounded-full bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors"
          >
            New Room
          </button>
        </div>
      </footer>
    </div>
  );
}

export default function ExportPage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-900">
          <div className="animate-pulse text-zinc-500">Loading...</div>
        </div>
      }
    >
      <ExportContent />
    </Suspense>
  );
}
