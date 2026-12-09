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
