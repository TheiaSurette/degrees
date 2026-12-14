// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { register } from "@convex-dev/better-auth/test";
import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

function setup() {
  const t = convexTest(schema, modules);
  const betterAuth = register(t);
  return { t, betterAuth };
}

async function signIn(
  { t, betterAuth }: ReturnType<typeof setup>,
  handle = "sam",
  emailVerified = true,
) {
  const now = Date.now();
  const { _id: authUserId } = await t.mutation(betterAuth.adapter.create, {
    input: {
      model: "user",
      data: {
        name: "Sam Ortiz",
        email: `${handle}@example.test`,
        emailVerified,
        createdAt: now,
        updatedAt: now,
      },
    },
  });
  const { _id: sessionId } = await t.mutation(betterAuth.adapter.create, {
    input: {
      model: "session",
      data: {
        userId: authUserId,
        token: `fictional-session-${handle}`,
        expiresAt: now + 60 * 60 * 1000,
        createdAt: now,
        updatedAt: now,
      },
    },
  });
  return {
    authUserId,
    caller: t.withIdentity({ subject: authUserId, sessionId }),
  };
}

async function join(fixture: ReturnType<typeof setup>, handle: string) {
  const { authUserId, caller } = await signIn(fixture, handle);
  const id = await fixture.t.run(({ db }) =>
    db.insert("profiles", { authUserId, name: handle, handle }),
  );
  return { caller, id };
}

describe("graph snapshot access", () => {
  it("rejects a signed-out visitor", async () => {
    const { t } = setup();

    await expect(t.query(api.graph.snapshot)).rejects.toThrow(
      "Unauthenticated",
    );
  });

  it("returns the invitation-required result for a signed-in nonmember", async () => {
    const { caller } = await signIn(setup());

    await expect(caller.query(api.graph.snapshot)).resolves.toBeNull();
  });

  it("returns all community profiles and accepted relationships with only public fields", async () => {
    const fixture = setup();
    const { authUserId, caller } = await signIn(fixture);
    const { sam, maya, jules, alex } = await fixture.t.run(async ({ db }) => {
      const sam = await db.insert("profiles", {
        authUserId,
        name: "Sam Ortiz",
        handle: "sam",
        avatarUrl: "https://example.test/sam.png",
      });
      const maya = await db.insert("profiles", {
        authUserId: "maya-sign-in",
        name: "Maya Chen",
        handle: "maya",
      });
      const jules = await db.insert("profiles", {
        authUserId: "jules-sign-in",
        name: "Jules Rivera",
        handle: "jules",
      });
      const alex = await db.insert("profiles", {
        authUserId: "alex-sign-in",
        name: "Alex Morgan",
        handle: "alex",
      });

      await db.insert("relationships", {
        a: maya,
        b: jules,
        labels: ["bandmates"],
      });
      await db.insert("proposals", {
        sender: maya,
        recipient: jules,
        label: "close friends",
      });
      await db.insert("proposals", {
        sender: jules,
        recipient: alex,
        label: "former classmates",
      });
      return { sam, maya, jules, alex };
    });

    const graph = await caller.query(api.graph.snapshot);

    expect(graph).toEqual({
      viewer: sam,
      people: expect.arrayContaining([
        {
          id: sam,
          name: "Sam Ortiz",
          handle: "sam",
          avatarUrl: "https://example.test/sam.png",
        },
        { id: maya, name: "Maya Chen", handle: "maya" },
        { id: jules, name: "Jules Rivera", handle: "jules" },
        { id: alex, name: "Alex Morgan", handle: "alex" },
      ]),
      links: [{ a: maya, b: jules, labels: ["bandmates"] }],
    });
    expect(graph?.people).toHaveLength(4);
  });
});

describe("accountless profiles", () => {
  it("requires a member profile before adding a person", async () => {
    const fixture = setup();
    const { caller } = await signIn(fixture);
    const args = { name: "Taylor Morgan" };

    await expect(
      fixture.t.mutation(api.graph.addAccountlessProfile, args),
    ).rejects.toThrow("Unauthenticated");
    await expect(
      caller.mutation(api.graph.addAccountlessProfile, args),
    ).rejects.toThrow("Only members can add people.");
    expect(
      await fixture.t.run(({ db }) => db.query("profiles").collect()),
    ).toEqual([]);
  });

  it("creates separate profiles for the same name with independent relationships", async () => {
    const fixture = setup();
    const { authUserId, caller } = await signIn(fixture);
    const viewer = await fixture.t.run(({ db }) =>
      db.insert("profiles", {
        authUserId,
        name: "Taylor Morgan",
        handle: "taylor",
      }),
    );

    const neighbor = await caller.mutation(api.graph.addAccountlessProfile, {
      name: " Taylor Morgan ",
      relationship: " Neighbors ",
      typeId: "friendship",
    });
    const classmate = await caller.mutation(api.graph.addAccountlessProfile, {
      name: "Taylor Morgan",
      relationship: "Classmates",
    });
    const isolated = await caller.mutation(api.graph.addAccountlessProfile, {
      name: "Taylor Morgan",
    });
    expect(new Set([viewer, neighbor, classmate, isolated]).size).toBe(4);

    const graph = await caller.query(api.graph.snapshot);
    expect(graph?.people).toEqual([
      { id: viewer, name: "Taylor Morgan", handle: "taylor" },
      { id: neighbor, name: "Taylor Morgan", createdBy: viewer },
      { id: classmate, name: "Taylor Morgan", createdBy: viewer },
      { id: isolated, name: "Taylor Morgan", createdBy: viewer },
    ]);
    expect(graph?.viewer).toBe(viewer);
    expect(graph?.links.every((link) => link.unconfirmed)).toBe(true);
    expect(
      graph?.links.map(({ a, b, labels, labelTypes }) => ({
        endpoints: [a, b].sort(),
        labels,
        labelTypes,
      })),
    ).toEqual([
      {
        endpoints: [viewer, neighbor].sort(),
        labels: ["Neighbors"],
        labelTypes: [{ label: "Neighbors", typeId: "friendship" }],
      },
      { endpoints: [viewer, classmate].sort(), labels: ["Classmates"] },
    ]);
  });

  it("leaves the graph unchanged when the name or relationship is invalid", async () => {
    const fixture = setup();
    const { authUserId, caller } = await signIn(fixture);
    const viewer = await fixture.t.run(({ db }) =>
      db.insert("profiles", { authUserId, name: "Sam Ortiz", handle: "sam" }),
    );
    await expect(
      caller.mutation(api.graph.addAccountlessProfile, { name: "  " }),
    ).rejects.toThrow("Enter a display name");
    await expect(
      caller.mutation(api.graph.addAccountlessProfile, {
        name: "Taylor Morgan",
        relationship: "a".repeat(121),
      }),
    ).rejects.toThrow("Keep the relationship");
    expect(await caller.query(api.graph.snapshot)).toEqual({
      viewer,
      people: [{ id: viewer, name: "Sam Ortiz", handle: "sam" }],
      links: [],
    });
  });
});

describe("adding relationships to existing people", () => {
  it("adds a label to a legacy reversed edge with an accountless profile", async () => {
    const fixture = setup();
    const sam = await join(fixture, "sam");
    const person = await sam.caller.mutation(api.graph.addAccountlessProfile, {
      name: "Taylor Morgan",
    });
    const other = await sam.caller.mutation(api.graph.addAccountlessProfile, {
      name: "Taylor Morgan",
    });
    const [b, a] = [sam.id, person].sort();
    await fixture.t.run(({ db }) =>
      db.insert("relationships", { a, b, labels: ["Neighbors"] }),
    );

    await expect(
      sam.caller.mutation(api.graph.addRelationship, {
        person,
        label: "  Former classmates  ",
        typeId: "friendship",
      }),
    ).resolves.toBe("added");
    await expect(
      sam.caller.mutation(api.graph.addRelationship, {
        person,
        label: "former CLASSMATES",
      }),
    ).rejects.toThrow("already has that description");
    await expect(
      sam.caller.mutation(api.graph.addRelationship, {
        person: other,
        label: "Bandmates",
      }),
    ).resolves.toBe("added");
    const graph = await sam.caller.query(api.graph.snapshot);
    expect(graph?.links).toHaveLength(2);
    expect(graph?.links).toContainEqual({
      a,
      b,
      labels: ["Neighbors", "Former classmates"],
      labelTypes: [{ label: "Former classmates", typeId: "friendship" }],
      unconfirmed: true,
    });
    expect(graph?.links).toContainEqual({
      a: [sam.id, other].sort()[0],
      b: [sam.id, other].sort()[1],
      labels: ["Bandmates"],
      unconfirmed: true,
    });
  });

  it("keeps requests private and out of the graph until the recipient accepts", async () => {
    const fixture = setup();
    const sam = await join(fixture, "sam");
    const alex = await join(fixture, "alex");
    const maya = await join(fixture, "maya");
    const propose = (label: string) =>
      sam.caller.mutation(api.graph.addRelationship, {
        person: alex.id,
        label,
        typeId: "friendship",
      });
    await expect(propose("Choir friends")).resolves.toBe("requested");
    await expect(propose("choir FRIENDS")).rejects.toThrow(
      "already in Relationship requests",
    );
    await expect(
      alex.caller.mutation(api.graph.addRelationship, {
        person: sam.id,
        label: "Choir friends",
      }),
    ).rejects.toThrow("already in Relationship requests");
    const inbox = await alex.caller.query(api.graph.relationshipRequests);
    const [request] = inbox.received;
    expect(request).toMatchObject({
      person: sam.id,
      label: "Choir friends",
      typeId: "friendship",
    });
    expect(await sam.caller.query(api.graph.relationshipRequests)).toEqual({
      received: [],
      sent: [
        {
          id: request.id,
          person: alex.id,
          label: "Choir friends",
          typeId: "friendship",
        },
      ],
    });
    expect(await maya.caller.query(api.graph.relationshipRequests)).toEqual({
      received: [],
      sent: [],
    });
    expect((await alex.caller.query(api.graph.snapshot))?.links).toEqual([]);
    await expect(
      sam.caller.mutation(api.graph.respondToRelationshipRequest, {
        request: request.id,
        response: "accept",
      }),
    ).rejects.toThrow("no longer available");
    await expect(
      maya.caller.mutation(api.graph.respondToRelationshipRequest, {
        request: request.id,
        response: "decline",
      }),
    ).rejects.toThrow("no longer available");
    await alex.caller.mutation(api.graph.respondToRelationshipRequest, {
      request: request.id,
      response: "accept",
    });
    const [a, b] = [alex.id, sam.id].sort();
    expect((await alex.caller.query(api.graph.snapshot))?.links).toEqual([
      {
        a,
        b,
        labels: ["Choir friends"],
        labelTypes: [{ label: "Choir friends", typeId: "friendship" }],
      },
    ]);

    for (const [label, response] of [
      ["Neighbors", "decline"],
      ["Classmates", "withdraw"],
    ] as const) {
      await propose(label);
      const { received } = await alex.caller.query(
        api.graph.relationshipRequests,
      );
      await (response === "decline" ? alex.caller : sam.caller).mutation(
        api.graph.respondToRelationshipRequest,
        { request: received[0].id, response },
      );
    }
    expect(await alex.caller.query(api.graph.relationshipRequests)).toEqual({
      received: [],
      sent: [],
    });
    expect((await alex.caller.query(api.graph.snapshot))?.links).toEqual([
      {
        a,
        b,
        labels: ["Choir friends"],
        labelTypes: [{ label: "Choir friends", typeId: "friendship" }],
      },
    ]);
  });

  it("requires membership, validates the label, and rejects self-links", async () => {
    const fixture = setup();
    const sam = await join(fixture, "sam");
    const { caller } = await signIn(fixture, "visitor");
    await expect(
      caller.mutation(api.graph.addRelationship, {
        person: sam.id,
        label: "Classmates",
      }),
    ).rejects.toThrow("Only members can add relationships");
    await expect(
      sam.caller.mutation(api.graph.addRelationship, {
        person: sam.id,
        label: "Classmates",
      }),
    ).rejects.toThrow("Choose someone else");
    const alex = await join(fixture, "alex");
    await expect(
      sam.caller.mutation(api.graph.addRelationship, {
        person: alex.id,
        label: " ",
      }),
    ).rejects.toThrow("Enter a relationship");
    await expect(
      sam.caller.mutation(api.graph.addRelationship, {
        person: alex.id,
        label: "Neighbors",
        typeId: "unknown-type",
      }),
    ).rejects.toThrow("Choose a relationship type");
    expect(await alex.caller.query(api.graph.relationshipRequests)).toEqual({
      received: [],
      sent: [],
    });
  });
});

describe("profile claims", () => {
  it("keeps the accountless node, confirms only selected links, and sends the rest to requests", async () => {
    const fixture = setup();
    const creator = await signIn(fixture, "maya");
    const colleague = await signIn(fixture, "jules");
    const claimant = await signIn(fixture, "alex");
    const impostor = await signIn(fixture, "same-name");
    const [maya, jules] = await fixture.t.run(async ({ db }) => [
      await db.insert("profiles", {
        authUserId: creator.authUserId,
        name: "Maya Chen",
        handle: "maya",
      }),
      await db.insert("profiles", {
        authUserId: colleague.authUserId,
        name: "Jules Rivera",
        handle: "jules",
      }),
    ]);
    const alex = await creator.caller.mutation(
      api.graph.addAccountlessProfile,
      {
        name: "Alex Morgan",
        relationship: "Classmates",
        typeId: "friendship",
      },
    );
    await expect(
      colleague.caller.mutation(api.graph.addRelationship, {
        person: alex,
        label: "Former coworkers",
        typeId: "work",
      }),
    ).resolves.toBe("added");
    const before = await creator.caller.query(api.graph.snapshot);
    expect(before?.people.find(({ id }) => id === alex)?.createdBy).toBe(maya);
    expect(before?.links).toHaveLength(2);
    expect(before?.links.every((link) => link.unconfirmed)).toBe(true);
    await expect(
      colleague.caller.mutation(api.graph.createProfileClaim, {
        profile: alex,
        email: "alex@example.test",
      }),
    ).rejects.toThrow("Only the member who added");

    const old = await creator.caller.mutation(api.graph.createProfileClaim, {
      profile: alex,
      email: "alex@example.test",
    });
    const token = await creator.caller.mutation(api.graph.createProfileClaim, {
      profile: alex,
      email: " Alex@example.test ",
    });
    await expect(
      claimant.caller.mutation(api.graph.previewProfileClaim, { token: old }),
    ).rejects.toThrow("claim link is unavailable");
    await expect(
      impostor.caller.mutation(api.graph.previewProfileClaim, { token }),
    ).rejects.toThrow("claim link is unavailable");
    await expect(
      impostor.caller.mutation(api.graph.redeemProfileClaim, {
        token,
        handle: "impostor",
        confirmed: [],
      }),
    ).rejects.toThrow("claim link is unavailable");

    const preview = await claimant.caller.mutation(
      api.graph.previewProfileClaim,
      { token },
    );
    expect(preview).toMatchObject({ name: "Alex Morgan", member: null });
    expect(preview.relationships.map(({ label }) => label)).toEqual(
      expect.arrayContaining(["Classmates", "Former coworkers"]),
    );
    await expect(
      claimant.caller.mutation(api.graph.redeemProfileClaim, {
        token,
        handle: "jules",
        confirmed: [],
      }),
    ).rejects.toThrow("handle is taken");
    const classmates = preview.relationships.find(
      ({ label }) => label === "Classmates",
    )!;
    await expect(
      claimant.caller.mutation(api.graph.redeemProfileClaim, {
        token,
        handle: "alex",
        confirmed: [{ link: classmates.link, label: classmates.label }],
      }),
    ).resolves.toBe(alex);

    const after = await claimant.caller.query(api.graph.snapshot);
    expect(after?.viewer).toBe(alex);
    expect(after?.people.find(({ id }) => id === alex)).toEqual({
      id: alex,
      name: "Alex Morgan",
      handle: "alex",
    });
    expect(after?.links).toEqual([
      {
        a: [alex, maya].sort()[0],
        b: [alex, maya].sort()[1],
        labels: ["Classmates"],
        labelTypes: [{ label: "Classmates", typeId: "friendship" }],
      },
    ]);
    const requests = await claimant.caller.query(
      api.graph.relationshipRequests,
    );
    expect(requests.received).toMatchObject([
      { person: jules, label: "Former coworkers", typeId: "work" },
    ]);
    expect(
      (await colleague.caller.query(api.graph.relationshipRequests)).sent,
    ).toMatchObject([{ person: alex }]);
    await expect(
      claimant.caller.mutation(api.graph.redeemProfileClaim, {
        token,
        handle: "alex",
        confirmed: [],
      }),
    ).rejects.toThrow("claim link is unavailable");
  });

  it("merges into the existing member, preserves confirmed descriptions, and removes self-links", async () => {
    const fixture = setup();
    const creator = await signIn(fixture, "maya");
    const claimant = await signIn(fixture, "alex");
    const [maya, alex] = await fixture.t.run(async ({ db }) => [
      await db.insert("profiles", {
        authUserId: creator.authUserId,
        name: "Maya Chen",
        handle: "maya",
      }),
      await db.insert("profiles", {
        authUserId: claimant.authUserId,
        name: "Alex A.",
        handle: "alex",
      }),
    ]);
    const placeholder = await creator.caller.mutation(
      api.graph.addAccountlessProfile,
      {
        name: "Alex Morgan",
        relationship: "Classmates",
      },
    );
    await claimant.caller.mutation(api.graph.addRelationship, {
      person: placeholder,
      label: "An old placeholder",
    });
    await fixture.t.run(({ db }) => {
      const [a, b] = [alex, maya].sort();
      return db.insert("relationships", {
        a,
        b,
        labels: ["classmates", "Neighbors"],
      });
    });
    const token = await creator.caller.mutation(api.graph.createProfileClaim, {
      profile: placeholder,
      email: "alex@example.test",
    });
    expect(
      await claimant.caller.mutation(api.graph.previewProfileClaim, { token }),
    ).toMatchObject({
      member: "Alex A.",
      relationships: [{ label: "Classmates" }],
    });
    expect(
      await claimant.caller.mutation(api.graph.redeemProfileClaim, {
        token,
        confirmed: [],
      }),
    ).toBe(alex);
    const graph = await claimant.caller.query(api.graph.snapshot);
    expect(graph?.people.map(({ id }) => id)).not.toContain(placeholder);
    expect(graph?.links).toMatchObject([
      { labels: ["classmates", "Neighbors"] },
    ]);
    expect(
      (await claimant.caller.query(api.graph.relationshipRequests)).received,
    ).toEqual([]);
  });
});

it("allows a verified moderator to issue a claim link and rejects an unverified recipient", async () => {
  const fixture = setup();
  const creator = await join(fixture, "maya");
  const moderator = await join(fixture, "moderator");
  const unverified = await signIn(fixture, "alex", false);
  const profile = await creator.caller.mutation(
    api.graph.addAccountlessProfile,
    {
      name: "Alex Morgan",
    },
  );
  vi.stubEnv("DEGREES_MODERATOR_EMAILS", " moderator@example.test ");
  try {
    expect(await moderator.caller.query(api.graph.snapshot)).toMatchObject({
      canModerateClaims: true,
    });
    const token = await moderator.caller.mutation(
      api.graph.createProfileClaim,
      {
        profile,
        email: "alex@example.test",
      },
    );
    await expect(
      unverified.caller.mutation(api.graph.previewProfileClaim, { token }),
    ).rejects.toThrow("claim link is unavailable");
    await fixture.t.run(async ({ db }) => {
      const invite = await db.query("invitations").first();
      expect(invite?.tokenHash).not.toBe(token);
      expect(invite?.profile).toBe(profile);
    });
  } finally {
    vi.unstubAllEnvs();
  }
});
