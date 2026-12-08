import { community } from "../src/community";
import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex, crossDomain } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import { emailOTP } from "better-auth/plugins/email-otp";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import authConfig from "./auth.config";
export const authComponent = createClient<DataModel>(components.betterAuth);
export function createAuth(ctx: GenericCtx<DataModel>) {
  const siteUrl = process.env.SITE_URL!;
  return betterAuth({
    baseURL: process.env.CONVEX_SITE_URL,
    trustedOrigins: [siteUrl],
    database: authComponent.adapter(ctx),
    plugins: [
      crossDomain({ siteUrl }),
      convex({ authConfig }),
      emailOTP({
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp }) {
          const key = process.env.RESEND_API_KEY,
            from = process.env.EMAIL_FROM;
          if (!key || !from)
            throw new Error("Email delivery is not configured.");
          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + key,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from,
              to: email,
              subject: "Your " + community.name + " sign-in code",
              text: "Your sign-in code is " + otp + ".",
            }),
          });
          if (!response.ok) throw new Error("Email delivery failed.");
        },
      }),
    ],
  });
}
