// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { register } from "@convex-dev/better-auth/test";
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

function setup() {
  const t = convexTest(schema, modules);
  const betterAuth = register(t);
  return { t, betterAuth };
}

async function signIn({ t, betterAuth }: ReturnType<typeof setup>) {
  const now = Date.now();
  const { _id: authUserId } = await t.mutation(betterAuth.adapter.create, {
    input: {
      model: "user",
      data: {
        name: "Sam Ortiz",
        email: "sam@example.test",
        emailVerified: true,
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
        token: "fictional-session",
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
      { id: neighbor, name: "Taylor Morgan" },
      { id: classmate, name: "Taylor Morgan" },
      { id: isolated, name: "Taylor Morgan" },
    ]);
    expect(graph?.viewer).toBe(viewer);
    expect(
      graph?.links.map(({ a, b, labels }) => ({
        endpoints: [a, b].sort(),
        labels,
      })),
    ).toEqual([
      { endpoints: [viewer, neighbor].sort(), labels: ["Neighbors"] },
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
