import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  sessions: defineTable({
    status: v.union(
      v.literal("scanning"),
      v.literal("anchor_pending"),
      v.literal("measured"),
      v.literal("generating"),
      v.literal("complete")
    ),
    roomState: v.optional(v.any()),
    scaledMeasurements: v.optional(v.any()),
    keyframes: v.optional(
      v.array(
        v.object({
          perspective: v.string(),
          description: v.optional(v.string()),
          imageData: v.optional(v.string()),
          storageId: v.optional(v.id("_storage")),
          capturedAt: v.number(),
        })
      )
    ),
    selectedStyle: v.optional(v.string()),
    selectedKeyframeIndex: v.optional(v.number()),
    makeoverImageData: v.optional(v.string()),
    makeoverImages: v.optional(
      v.array(
        v.object({
          keyframeIndex: v.number(),
          imageData: v.optional(v.string()),
          storageId: v.optional(v.id("_storage")),
        })
      )
    ),
    generationProgress: v.optional(
      v.object({
        total: v.number(),
        completed: v.number(),
      })
    ),
    sceneGraph: v.optional(v.any()),
    // Room concept for consistent multi-perspective generation
    roomConcept: v.optional(v.any()),
    // Corner perspective generations (NE, NW, SE, SW)
    cornerGenerations: v.optional(
      v.array(
        v.object({
          corner: v.string(),
          storageId: v.id("_storage"),
          generatedAt: v.number(),
        })
      )
    ),
    createdAt: v.number(),
  }),

  furnitureImages: defineTable({
    furnitureKey: v.string(),
    storageId: v.id("_storage"),
    createdAt: v.number(),
  }).index("by_key", ["furnitureKey"]),
});
