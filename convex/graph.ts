import { ConvexError, v } from "convex/values";
import { profileNameLimit, relationshipLabelLimit } from "../src/lib/graph";
import {
  generalRelationshipType,
  relationshipTypes,
} from "../src/lib/relationship-types";
import type { Id } from "./_generated/dataModel";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { authComponent } from "./auth";

async function memberProfile(ctx: QueryCtx) {
  const user = await authComponent.getAuthUser(ctx);
  return ctx.db
    .query("profiles")
    .withIndex("by_auth_user", (q) => q.eq("authUserId", user._id))
    .unique();
}

function selectedRelationshipType(typeId?: string) {
  if (typeId === undefined || typeId === generalRelationshipType.id)
    return undefined;
  if (!relationshipTypes.some(({ id }) => id === typeId)) {
    throw new ConvexError("Choose a relationship type from the list.");
  }
  return typeId;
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
      links: links.map(({ a, b, labels, labelTypes }) => ({
        a,
        b,
        labels,
        ...(labelTypes ? { labelTypes } : {}),
      })),
    };
  },
});

export const addAccountlessProfile = mutation({
  args: {
    name: v.string(),
    relationship: v.optional(v.string()),
    typeId: v.optional(v.string()),
  },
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

    const typeId = relationship
      ? selectedRelationshipType(args.typeId)
      : undefined;
    const id = await ctx.db.insert("profiles", { name, createdBy: viewer._id });
    if (relationship) {
      const [a, b] = [viewer._id, id].sort();
      await saveRelationshipLabel(
        ctx,
        { a, b, existing: null },
        relationship,
        typeId,
      );
    }
    return id;
  },
});

function relationshipByPair(
  ctx: QueryCtx,
  a: Id<"profiles">,
  b: Id<"profiles">,
) {
  return ctx.db
    .query("relationships")
    .withIndex("by_pair", (q) => q.eq("a", a).eq("b", b))
    .unique();
}

async function findRelationship(
  ctx: QueryCtx,
  first: Id<"profiles">,
  second: Id<"profiles">,
) {
  const [a, b] = [first, second].sort();
  // Older records may store the pair in either direction.
  const existing =
    (await relationshipByPair(ctx, a, b)) ??
    (await relationshipByPair(ctx, b, a));
  return { a, b, existing };
}

function sameLabel(first: string, second: string) {
  return first.trim().toLowerCase() === second.trim().toLowerCase();
}

async function saveRelationshipLabel(
  ctx: MutationCtx,
  { a, b, existing }: Awaited<ReturnType<typeof findRelationship>>,
  label: string,
  typeId?: string,
) {
  if (existing?.labels.some((current) => sameLabel(current, label))) return;
  const descriptions = {
    labels: [...(existing?.labels ?? []), label],
    ...(typeId
      ? { labelTypes: [...(existing?.labelTypes ?? []), { label, typeId }] }
      : {}),
  };

  if (existing) await ctx.db.patch("relationships", existing._id, descriptions);
  else await ctx.db.insert("relationships", { a, b, ...descriptions });
}

export const addRelationship = mutation({
  args: {
    person: v.id("profiles"),
    label: v.string(),
    typeId: v.optional(v.string()),
  },
  returns: v.union(v.literal("added"), v.literal("requested")),
  handler: async (ctx, { person, label: input, typeId: selectedType }) => {
    const viewer = await memberProfile(ctx);
    if (!viewer) throw new ConvexError("Only members can add relationships.");
    if (person === viewer._id) throw new ConvexError("Choose someone else.");

    const label = input.trim();
    if (!label || label.length > relationshipLabelLimit) {
      throw new ConvexError(
        `Enter a relationship of 1–${relationshipLabelLimit} characters.`,
      );
    }
    const target = await ctx.db.get("profiles", person);
    if (!target)
      throw new ConvexError("This person is no longer on the graph.");

    const typeId = selectedRelationshipType(selectedType);
    const pair = await findRelationship(ctx, viewer._id, person);
    if (pair.existing?.labels.some((current) => sameLabel(current, label))) {
      throw new ConvexError("This relationship already has that description.");
    }
    if (!("authUserId" in target)) {
      await saveRelationshipLabel(ctx, pair, label, typeId);
      return "added";
    }

    const requestsBetween = (
      sender: Id<"profiles">,
      recipient: Id<"profiles">,
    ) =>
      ctx.db
        .query("proposals")
        .withIndex("by_sender_and_recipient", (q) =>
          q.eq("sender", sender).eq("recipient", recipient),
        );
    for (const requests of [
      requestsBetween(viewer._id, person),
      requestsBetween(person, viewer._id),
    ]) {
      for await (const request of requests) {
        if (sameLabel(request.label, label)) {
          throw new ConvexError(
            "This description is already in Relationship requests.",
          );
        }
      }
    }
    await ctx.db.insert("proposals", {
      sender: viewer._id,
      recipient: person,
      label,
      ...(typeId ? { typeId } : {}),
    });
    return "requested";
  },
});

export const relationshipRequests = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await memberProfile(ctx);
    if (!viewer)
      throw new ConvexError("Only members can view relationship requests.");
    const [received, sent] = await Promise.all([
      ctx.db
        .query("proposals")
        .withIndex("by_recipient", (q) => q.eq("recipient", viewer._id))
        .take(100),
      ctx.db
        .query("proposals")
        .withIndex("by_sender", (q) => q.eq("sender", viewer._id))
        .take(100),
    ]);
    return {
      received: received.map(({ _id, sender, label, typeId }) => ({
        id: _id,
        person: sender,
        label,
        ...(typeId ? { typeId } : {}),
      })),
      sent: sent.map(({ _id, recipient, label, typeId }) => ({
        id: _id,
        person: recipient,
        label,
        ...(typeId ? { typeId } : {}),
      })),
    };
  },
});

export const respondToRelationshipRequest = mutation({
  args: {
    request: v.id("proposals"),
    response: v.union(
      v.literal("accept"),
      v.literal("decline"),
      v.literal("withdraw"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { request, response }) => {
    const viewer = await memberProfile(ctx);
    if (!viewer)
      throw new ConvexError(
        "Only members can respond to relationship requests.",
      );
    const proposal = await ctx.db.get("proposals", request);
    const authorized =
      response === "withdraw"
        ? proposal?.sender === viewer._id
        : proposal?.recipient === viewer._id;
    if (!proposal || !authorized)
      throw new ConvexError("This request is no longer available to you.");

    if (response === "accept") {
      const sender = await ctx.db.get("profiles", proposal.sender);
      if (!sender || !("authUserId" in sender) || sender._id === viewer._id) {
        throw new ConvexError(
          "This request can no longer be accepted. You can decline it.",
        );
      }
      const pair = await findRelationship(ctx, proposal.sender, viewer._id);
      await saveRelationshipLabel(ctx, pair, proposal.label, proposal.typeId);
    }
    await ctx.db.delete("proposals", request);
    return null;
  },
});
