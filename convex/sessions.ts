import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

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
      imageData: v.string(),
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
    imageData: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.id);
    if (!session) throw new Error("Session not found");

    const makeoverImages = session.makeoverImages || [];
    makeoverImages.push({
      keyframeIndex: args.keyframeIndex,
      imageData: args.imageData,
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
