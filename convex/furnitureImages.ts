import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const getByKey = query({
  args: { furnitureKey: v.string() },
  handler: async (ctx, args) => {
    const image = await ctx.db
      .query("furnitureImages")
      .withIndex("by_key", (q) => q.eq("furnitureKey", args.furnitureKey))
      .first();

    if (!image) return null;

    const url = await ctx.storage.getUrl(image.storageId);
    return { storageId: image.storageId, url };
  },
});

export const getByKeys = query({
  args: { furnitureKeys: v.array(v.string()) },
  handler: async (ctx, args) => {
    const results: Record<string, string | null> = {};

    for (const key of args.furnitureKeys) {
      const image = await ctx.db
        .query("furnitureImages")
        .withIndex("by_key", (q) => q.eq("furnitureKey", key))
        .first();

      if (image) {
        results[key] = await ctx.storage.getUrl(image.storageId);
      } else {
        results[key] = null;
      }
    }

    return results;
  },
});

export const store = mutation({
  args: {
    furnitureKey: v.string(),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    // Check if already exists (avoid duplicates)
    const existing = await ctx.db
      .query("furnitureImages")
      .withIndex("by_key", (q) => q.eq("furnitureKey", args.furnitureKey))
      .first();

    if (existing) {
      return existing._id;
    }

    return await ctx.db.insert("furnitureImages", {
      furnitureKey: args.furnitureKey,
      storageId: args.storageId,
      createdAt: Date.now(),
    });
  },
});
