import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

export const create = mutation({
  args: {},
  handler: async (ctx) => {
    const sessionId = await ctx.db.insert("sessions", {
      status: "scanning",
      createdAt: Date.now(),
    });
    return sessionId;
  },
});

export const get = query({
  args: { id: v.id("sessions") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const getWithUrls = query({
  args: { id: v.id("sessions") },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.id);
    if (!session) return null;

    const keyframesWithUrls = await Promise.all(
      (session.keyframes || []).map(async (kf: { storageId?: Id<"_storage">; [key: string]: unknown }) => {
        if (kf.storageId) {
          const url = await ctx.storage.getUrl(kf.storageId);
          return { ...kf, imageUrl: url };
        }
        return kf;
      })
    );

    const makeoverImagesWithUrls = await Promise.all(
      (session.makeoverImages || []).map(async (img: { storageId?: Id<"_storage">; [key: string]: unknown }) => {
        if (img.storageId) {
          const url = await ctx.storage.getUrl(img.storageId);
          return { ...img, imageUrl: url };
        }
        return img;
      })
    );

    const cornerGenerationsWithUrls = await Promise.all(
      (session.cornerGenerations || []).map(async (gen: { storageId?: Id<"_storage">; [key: string]: unknown }) => {
        if (gen.storageId) {
          const url = await ctx.storage.getUrl(gen.storageId);
          return { ...gen, imageUrl: url };
        }
        return gen;
      })
    );

    return {
      ...session,
      keyframes: keyframesWithUrls,
      makeoverImages: makeoverImagesWithUrls,
      cornerGenerations: cornerGenerationsWithUrls,
    };
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("sessions"),
    status: v.union(
      v.literal("scanning"),
      v.literal("anchor_pending"),
      v.literal("measured"),
      v.literal("generating"),
      v.literal("complete")
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { status: args.status });
  },
});

export const updateRoomState = mutation({
  args: {
    id: v.id("sessions"),
    roomState: v.any(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { roomState: args.roomState });
  },
});

export const setMeasurements = mutation({
  args: {
    id: v.id("sessions"),
    measurements: v.any(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      scaledMeasurements: args.measurements,
      status: "measured",
    });
  },
});

export const addKeyframe = mutation({
  args: {
    id: v.id("sessions"),
    keyframe: v.object({
      perspective: v.string(),
      description: v.optional(v.string()),
      storageId: v.id("_storage"),
      capturedAt: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.id);
    if (!session) throw new Error("Session not found");

    const keyframes = session.keyframes || [];
    keyframes.push(args.keyframe);

    await ctx.db.patch(args.id, { keyframes });
  },
});

export const startGeneration = mutation({
  args: {
    id: v.id("sessions"),
    style: v.string(),
    totalKeyframes: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      selectedStyle: args.style,
      status: "generating",
      makeoverImages: [],
      generationProgress: {
        total: args.totalKeyframes,
        completed: 0,
      },
    });
  },
});

export const addMakeoverImage = mutation({
  args: {
    id: v.id("sessions"),
    keyframeIndex: v.number(),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.id);
    if (!session) throw new Error("Session not found");

    const makeoverImages = session.makeoverImages || [];
    makeoverImages.push({
      keyframeIndex: args.keyframeIndex,
      storageId: args.storageId,
    });

    const progress = session.generationProgress || { total: 1, completed: 0 };

    await ctx.db.patch(args.id, {
      makeoverImages,
      generationProgress: {
        total: progress.total,
        completed: progress.completed + 1,
      },
    });
  },
});

export const completeGeneration = mutation({
  args: {
    id: v.id("sessions"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      status: "complete",
    });
  },
});

export const setSceneGraph = mutation({
  args: {
    id: v.id("sessions"),
    sceneGraph: v.any(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      sceneGraph: args.sceneGraph,
    });
  },
});

export const updateMakeoverImage = mutation({
  args: {
    id: v.id("sessions"),
    makeoverIndex: v.number(),
    imageData: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.id);
    if (!session) throw new Error("Session not found");

    const makeoverImages = [...(session.makeoverImages || [])] as Array<{
      keyframeIndex: number;
      imageData: string;
    }>;

    if (args.makeoverIndex < 0 || args.makeoverIndex >= makeoverImages.length) {
      throw new Error("Invalid makeover index");
    }

    makeoverImages[args.makeoverIndex] = {
      ...makeoverImages[args.makeoverIndex],
      imageData: args.imageData,
    };

    await ctx.db.patch(args.id, { makeoverImages });
  },
});

// ============================================
// Room Concept mutations (for consistent 2D generation)
// ============================================

export const setRoomConcept = mutation({
  args: {
    id: v.id("sessions"),
    roomConcept: v.any(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      roomConcept: args.roomConcept,
    });
  },
});

export const startCornerGeneration = mutation({
  args: {
    id: v.id("sessions"),
    style: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      selectedStyle: args.style,
      status: "generating",
      cornerGenerations: [],
      generationProgress: {
        total: 4,
        completed: 0,
      },
    });
  },
});

export const addCornerGeneration = mutation({
  args: {
    id: v.id("sessions"),
    corner: v.string(),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.id);
    if (!session) throw new Error("Session not found");

    const cornerGenerations = (session.cornerGenerations || []) as Array<{
      corner: string;
      storageId: Id<"_storage">;
      generatedAt: number;
    }>;

    cornerGenerations.push({
      corner: args.corner,
      storageId: args.storageId,
      generatedAt: Date.now(),
    });

    const progress = session.generationProgress || { total: 4, completed: 0 };

    await ctx.db.patch(args.id, {
      cornerGenerations,
      generationProgress: {
        total: progress.total,
        completed: progress.completed + 1,
      },
    });
  },
});
