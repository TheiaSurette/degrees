import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export default defineSchema({
  profiles: defineTable(
    v.union(
      v.object({
        authUserId: v.string(),
        name: v.string(),
        handle: v.string(),
        avatarUrl: v.optional(v.string()),
      }),
      v.object({
        name: v.string(),
        createdBy: v.id("profiles"),
      }),
    ),
  )
    .index("by_auth_user", ["authUserId"])
    .index("by_handle", ["handle"]),
  invitations: defineTable({
    email: v.string(),
    tokenHash: v.string(),
    inviter: v.optional(v.id("profiles")),
    profile: v.optional(v.id("profiles")),
    expiresAt: v.number(),
    state: v.union(
      v.literal("pending"),
      v.literal("redeemed"),
      v.literal("revoked"),
    ),
  })
    .index("by_token", ["tokenHash"])
    .index("by_profile_and_state", ["profile", "state"]),
  relationships: defineTable({
    a: v.id("profiles"),
    b: v.id("profiles"),
    labels: v.array(v.string()),
    labelTypes: v.optional(
      v.array(v.object({ label: v.string(), typeId: v.string() })),
    ),
  })
    .index("by_pair", ["a", "b"])
    .index("by_b", ["b"]),
  proposals: defineTable({
    sender: v.id("profiles"),
    recipient: v.id("profiles"),
    label: v.string(),
    typeId: v.optional(v.string()),
  })
    .index("by_recipient", ["recipient"])
    .index("by_sender", ["sender"])
    .index("by_sender_and_recipient", ["sender", "recipient"]),
});
