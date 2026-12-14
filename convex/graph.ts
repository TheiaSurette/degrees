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

function profileForUser(ctx: QueryCtx, authUserId: string) {
  return ctx.db
    .query("profiles")
    .withIndex("by_auth_user", (q) => q.eq("authUserId", authUserId))
    .unique();
}

async function memberProfile(ctx: QueryCtx) {
  const user = await authComponent.getAuthUser(ctx);
  return profileForUser(ctx, user._id);
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function moderatesClaims(user: { email: string; emailVerified: boolean }) {
  return (
    user.emailVerified &&
    (process.env.DEGREES_MODERATOR_EMAILS ?? "")
      .split(",")
      .map(normalizeEmail)
      .includes(normalizeEmail(user.email))
  );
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
    const user = await authComponent.getAuthUser(ctx);
    const viewer = await profileForUser(ctx, user._id);
    if (!viewer) return null;
    const [people, links] = await Promise.all([
      ctx.db.query("profiles").collect(),
      ctx.db.query("relationships").collect(),
    ]);
    const accountless = new Set(
      people.filter((profile) => "createdBy" in profile).map(({ _id }) => _id),
    );
    return {
      viewer: viewer._id,
      ...(moderatesClaims(user) ? { canModerateClaims: true } : {}),
      people: people.map((p) => ({
        id: p._id,
        name: p.name,
        ...("handle" in p ? { handle: p.handle } : {}),
        ...("avatarUrl" in p && p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
        ...("createdBy" in p ? { createdBy: p.createdBy } : {}),
      })),
      links: links.map(({ a, b, labels, labelTypes }) => ({
        a,
        b,
        labels,
        ...(labelTypes ? { labelTypes } : {}),
        ...(accountless.has(a) || accountless.has(b)
          ? { unconfirmed: true }
          : {}),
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

function relationshipRequestsBetween(
  ctx: QueryCtx,
  sender: Id<"profiles">,
  recipient: Id<"profiles">,
) {
  return ctx.db
    .query("proposals")
    .withIndex("by_sender_and_recipient", (q) =>
      q.eq("sender", sender).eq("recipient", recipient),
    );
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

    for (const requests of [
      relationshipRequestsBetween(ctx, viewer._id, person),
      relationshipRequestsBetween(ctx, person, viewer._id),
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

const claimLifetime = 7 * 24 * 60 * 60 * 1000;

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

async function claimTokenHash(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return toHex(new Uint8Array(digest));
}

export const createProfileClaim = mutation({
  args: { profile: v.id("profiles"), email: v.string() },
  returns: v.string(),
  handler: async (ctx, { profile, email: input }) => {
    const user = await authComponent.getAuthUser(ctx);
    const viewer = await profileForUser(ctx, user._id);
    const target = await ctx.db.get("profiles", profile);
    if (
      !viewer ||
      !target ||
      !("createdBy" in target) ||
      (target.createdBy !== viewer._id && !moderatesClaims(user))
    ) {
      throw new ConvexError(
        "Only the member who added this profile or a moderator can issue a claim link.",
      );
    }

    const email = normalizeEmail(input);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ConvexError(
        "Enter the email address of the person this profile represents.",
      );
    }

    const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
    const previous = ctx.db
      .query("invitations")
      .withIndex("by_profile_and_state", (q) =>
        q.eq("profile", profile).eq("state", "pending"),
      );
    for await (const invite of previous)
      await ctx.db.patch("invitations", invite._id, { state: "revoked" });

    await ctx.db.insert("invitations", {
      email,
      tokenHash: await claimTokenHash(token),
      profile,
      inviter: viewer._id,
      expiresAt: Date.now() + claimLifetime,
      state: "pending",
    });
    return token;
  },
});

async function verifiedClaim(ctx: MutationCtx, token: string) {
  const error =
    "This claim link is unavailable. Check that you opened the latest link and signed in with the invited email.";
  if (!/^[0-9a-f]{64}$/.test(token)) throw new ConvexError(error);
  const user = await authComponent.getAuthUser(ctx);
  const tokenHash = await claimTokenHash(token);
  const invitation = await ctx.db
    .query("invitations")
    .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  if (
    !invitation?.profile ||
    invitation.state !== "pending" ||
    invitation.expiresAt <= Date.now() ||
    !user.emailVerified ||
    invitation.email !== normalizeEmail(user.email)
  )
    throw new ConvexError(error);

  const target = await ctx.db.get("profiles", invitation.profile);
  if (!target || !("createdBy" in target)) throw new ConvexError(error);
  return {
    user,
    invitation,
    target,
    existing: await profileForUser(ctx, user._id),
  };
}

async function claimRelationships(ctx: QueryCtx, profile: Id<"profiles">) {
  const [forward, reverse] = await Promise.all([
    ctx.db
      .query("relationships")
      .withIndex("by_pair", (q) => q.eq("a", profile))
      .collect(),
    ctx.db
      .query("relationships")
      .withIndex("by_b", (q) => q.eq("b", profile))
      .collect(),
  ]);
  return [
    ...new Map(
      [...forward, ...reverse].map((link) => [link._id, link]),
    ).values(),
  ];
}

export const previewProfileClaim = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const { target, existing } = await verifiedClaim(ctx, token);
    const links = await claimRelationships(ctx, target._id);
    const relationships = await Promise.all(
      links.map(async (link) => {
        const other = link.a === target._id ? link.b : link.a;
        const member = await ctx.db.get("profiles", other);
        if (!member || !("handle" in member) || member._id === existing?._id)
          return [];
        return link.labels.map((label) => ({
          link: link._id,
          name: member.name,
          handle: member.handle,
          label,
          typeId: link.labelTypes?.find((entry) => entry.label === label)
            ?.typeId,
        }));
      }),
    );
    return {
      name: target.name,
      member: existing?.name ?? null,
      relationships: relationships.flat(),
    };
  },
});

export const redeemProfileClaim = mutation({
  args: {
    token: v.string(),
    handle: v.optional(v.string()),
    confirmed: v.array(
      v.object({ link: v.id("relationships"), label: v.string() }),
    ),
  },
  returns: v.id("profiles"),
  handler: async (ctx, { token, handle: input, confirmed }) => {
    const { user, target, existing, invitation } = await verifiedClaim(
      ctx,
      token,
    );
    const member = existing?._id ?? target._id;
    if (!existing) {
      const handle = input?.trim().toLowerCase() ?? "";
      if (!/^[a-z0-9][a-z0-9._-]{1,29}$/.test(handle)) {
        throw new ConvexError(
          "Choose a handle of 2–30 letters, numbers, periods, underscores, or hyphens. Start with a letter or number.",
        );
      }
      const taken = await ctx.db
        .query("profiles")
        .withIndex("by_handle", (q) => q.eq("handle", handle))
        .first();
      if (taken)
        throw new ConvexError("That handle is taken. Choose another one.");
      await ctx.db.replace("profiles", target._id, {
        authUserId: user._id,
        name: target.name,
        handle,
      });
    }

    const choices = new Set(
      confirmed.map(({ link, label }) => JSON.stringify([link, label])),
    );
    const links = await claimRelationships(ctx, target._id);
    for (const link of links) await ctx.db.delete("relationships", link._id);
    for (const link of links) {
      const other = link.a === target._id ? link.b : link.a;
      if (other === member || other === target._id) continue;
      const author = await ctx.db.get("profiles", other);
      if (!author) continue;
      for (const label of link.labels) {
        const typeId = link.labelTypes?.find(
          (entry) => entry.label === label,
        )?.typeId;
        const pair = await findRelationship(ctx, member, other);
        if (pair.existing?.labels.some((current) => sameLabel(current, label)))
          continue;
        if (
          !("authUserId" in author) ||
          choices.has(JSON.stringify([link._id, label]))
        ) {
          await saveRelationshipLabel(ctx, pair, label, typeId);
          for (const requests of [
            relationshipRequestsBetween(ctx, other, member),
            relationshipRequestsBetween(ctx, member, other),
          ]) {
            for await (const proposal of requests) {
              if (sameLabel(proposal.label, label))
                await ctx.db.delete("proposals", proposal._id);
            }
          }
          continue;
        }
        const pending = relationshipRequestsBetween(ctx, other, member);
        let exists = false;
        for await (const proposal of pending) {
          if (sameLabel(proposal.label, label)) {
            exists = true;
            break;
          }
        }
        if (!exists)
          await ctx.db.insert("proposals", {
            sender: other,
            recipient: member,
            label,
            typeId,
          });
      }
    }

    if (existing) await ctx.db.delete("profiles", target._id);
    await ctx.db.patch("invitations", invitation._id, { state: "redeemed" });
    return member;
  },
});
