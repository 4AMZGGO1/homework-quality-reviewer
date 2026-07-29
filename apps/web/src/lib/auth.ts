import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db, schema } from "@homework/db";
import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";

const appUrl = process.env.BETTER_AUTH_URL ?? process.env.APP_URL ?? "http://localhost:3000";

export const auth = betterAuth({
  appName: "作业质检",
  baseURL: appUrl,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: false,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: process.env.ALLOW_BOOTSTRAP_SIGNUP !== "true",
    minPasswordLength: 12,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
  },
  user: {
    additionalFields: {
      mustChangePassword: {
        type: "boolean",
        defaultValue: true,
        input: false,
      },
    },
  },
  plugins: [
    admin({
      defaultRole: "user",
      adminRoles: ["admin"],
    }),
  ],
  advanced: {
    cookiePrefix: "homework_review",
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  trustedOrigins: [appUrl],
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": {
        window: 60,
        max: 10,
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
