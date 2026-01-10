"use client";

import Link from "next/link";

export default function Home(): React.ReactElement {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-zinc-50 to-zinc-100 px-4 dark:from-zinc-900 dark:to-black">
      <main className="flex max-w-md flex-col items-center text-center">
        <div className="mb-8">
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 dark:text-white">
            RoomThink
          </h1>
          <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-400">
            Measure your room with AI and visualize makeovers
          </p>
        </div>

        <div className="mb-8 space-y-4 text-left">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300">
              1
            </div>
            <div>
              <p className="font-medium text-zinc-900 dark:text-white">
                Scan your room
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Pan your camera slowly across each wall
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300">
              2
            </div>
            <div>
              <p className="font-medium text-zinc-900 dark:text-white">
                Get measurements
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                AI estimates room dimensions from your scan
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300">
              3
            </div>
            <div>
              <p className="font-medium text-zinc-900 dark:text-white">
                Visualize makeovers
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                See your room transformed with different styles
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          <Link
            href="/scan"
            className="inline-flex h-12 items-center justify-center rounded-full bg-blue-600 px-8 text-base font-medium text-white transition-colors hover:bg-blue-700"
          >
            Start Scanning
          </Link>
          <Link
            href="/asset-hunting"
            className="inline-flex h-12 items-center justify-center rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-8 text-base font-medium text-zinc-900 dark:text-white transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-700"
          >
            Hunt Furniture
          </Link>
        </div>

        <p className="mt-6 text-xs text-zinc-400 dark:text-zinc-500">
          Powered by Gemini Live API
        </p>
      </main>
    </div>
  );
}
