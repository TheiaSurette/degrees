import { query } from "./_generated/server";
import { authComponent } from "./auth";
export const snapshot = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.getAuthUser(ctx);
    const viewer = await ctx.db
      .query("profiles")
      .withIndex("by_auth_user", (q) => q.eq("authUserId", user._id))
      .unique();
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
        handle: p.handle,
        ...(p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
      })),
      links: links.map((e) => ({ a: e.a, b: e.b, labels: e.labels })),
    };
  },
});
