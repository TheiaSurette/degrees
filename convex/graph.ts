import { ConvexError, v } from "convex/values";
import { profileNameLimit, relationshipLabelLimit } from "../src/lib/graph";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";

async function memberProfile(ctx: QueryCtx) {
  const user = await authComponent.getAuthUser(ctx);
  return ctx.db
    .query("profiles")
    .withIndex("by_auth_user", (q) => q.eq("authUserId", user._id))
    .unique();
}

export const snapshot = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await memberProfile(ctx);
    if (!viewer) return null;
    const [people, links] = await Promise.all([
      ctx.db.query("profiles").collect(),
      ctx.db.query("relationships").collect(),
    ]);
    return {
      viewer: viewer._id,
      people: people.map((p) => ({
        id: p._id,
        name: p.name,
        ...("handle" in p ? { handle: p.handle } : {}),
        ...("avatarUrl" in p && p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
      })),
      links: links.map((e) => ({ a: e.a, b: e.b, labels: e.labels })),
    };
  },
});

export const addAccountlessProfile = mutation({
  args: { name: v.string(), relationship: v.optional(v.string()) },
  returns: v.id("profiles"),
  handler: async (ctx, args) => {
    const viewer = await memberProfile(ctx);
    if (!viewer) throw new ConvexError("Only members can add people.");

    const name = args.name.trim();
    const relationship = args.relationship?.trim();
    if (!name || name.length > profileNameLimit) {
      throw new ConvexError(
        `Enter a display name of 1–${profileNameLimit} characters.`,
      );
    }
    if (relationship && relationship.length > relationshipLabelLimit) {
      throw new ConvexError(
        `Keep the relationship to ${relationshipLabelLimit} characters or fewer.`,
      );
    }

    const id = await ctx.db.insert("profiles", { name, createdBy: viewer._id });
    if (relationship) {
      const [a, b] = [viewer._id, id].sort();
      await ctx.db.insert("relationships", { a, b, labels: [relationship] });
    }
    return id;
  },
});
