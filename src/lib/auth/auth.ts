/**
 * src/lib/auth/auth.ts
 *
 * Better Auth server configuration.
 * This file is SERVER-ONLY — never import in client components.
 *
 * Handles: email/password auth, Google OAuth, session management.
 * Better Auth auto-creates its own user/session/account/verification tables
 * on the first migration run (separate from our app schema tables).
 */

import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";
import { admin, twoFactor, bearer } from "better-auth/plugins";
import * as schema from "@/db/schema";
import { user as userTable, userProfiles, configSystem } from "@/db/schema";
import { eq } from "drizzle-orm";
import * as os from "os";
import {
  VAULTR_SESSION_EXPIRES_IN_SECONDS,
  VAULTR_SESSION_UPDATE_AGE_SECONDS,
} from "@vaultr/core";

// ── Trusted Origins ──────────────────────────────────────────────────────────
const getTrustedOrigins = (): string[] => {
  const origins: string[] = [
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8081",
    ...(process.env.TRUSTED_ORIGINS
      ? process.env.TRUSTED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean)
      : []),
  ];

  // Auto-inject LAN IPs for local development (mobile app connections)
  if (process.env.NODE_ENV !== "production") {
    origins.push("http://localhost:3000");
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        if (net.family === "IPv4" && !net.internal) {
          origins.push(`http://${net.address}:3000`);
          origins.push(`http://${net.address}:8081`);
        }
      }
    }
  }

  return Array.from(new Set(origins));
};

const trustedOriginsArray = getTrustedOrigins();

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      ...schema,
    },
  }),

  plugins: [
    admin(),
    bearer(),
    twoFactor({
      otpOptions: {
        async sendOTP({ user, otp }) {
          // Guard: never log OTP codes in production — this is a 2FA secret
          if (process.env.NODE_ENV !== "production") {
            console.log(`[DEV] Send OTP to ${user.email}: ${otp}`);
          }
          try {
            const { sendTemplatedEmail } = await import("@/lib/emailTemplates");
            await sendTemplatedEmail({
              templateKey: "device_verification",
              to: user.email,
              vars: {
                OTP: otp,
                DEVICE_NAME: "Vaultr Secure Session",
              },
            });
          } catch (err) {
            console.error("Failed to send OTP email:", err);
          }
        },
      },
    }),
  ],

  // ── Email + Password ────────────────────────────────────────────────────────
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    async sendResetPassword({ user, url }) {
      try {
        const { sendTemplatedEmail } = await import("@/lib/emailTemplates");
        await sendTemplatedEmail({
          templateKey: "password_reset",
          to: user.email,
          vars: {
            RESET_URL: url,
            USER_EMAIL: user.email,
          },
        });
      } catch (err) {
        console.error("[BetterAuth] Failed to send reset password email:", err);
        if (process.env.NODE_ENV !== "production") {
          console.log(`[DEV] Password reset link for ${user.email}: ${url}`);
        }
      }
    },
  },

  // ── Email Verification ───────────────────────────────────────────────────────
  emailVerification: {
    async sendVerificationEmail({ user, url }) {
      // Check the admin panel toggle from the database
      const [config] = await db
        .select({ requireEmailVerification: configSystem.requireEmailVerification })
        .from(configSystem)
        .where(eq(configSystem.id, 1))
        .limit(1);

      const required = config?.requireEmailVerification ?? false;

      if (!required) {
        // Toggle OFF: auto-verify the user immediately by marking them as verified
        // so they can sign in right away without any email interaction.
        await db
          .update(userTable)
          .set({ emailVerified: true })
          .where(eq(userTable.id, user.id));
        return;
      }

      // Toggle ON: send the real verification email.
      try {
        const { sendTemplatedEmail } = await import("@/lib/emailTemplates");
        await sendTemplatedEmail({
          templateKey: "email_verification",
          to: user.email,
          vars: {
            VERIFICATION_URL: url,
          },
        });
      } catch (err) {
        console.error("Failed to send verification email:", err);
        if (process.env.NODE_ENV !== "production") {
          console.log(`[DEV] Email verification link for ${user.email}: ${url}`);
        }
      }
    },
  },

  // ── Google OAuth ────────────────────────────────────────────────────────────
  // Leave GOOGLE_CLIENT_ID empty to disable Google sign-in gracefully
  ...(process.env.GOOGLE_CLIENT_ID && {
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      },
    },
  }),

  // ── Session ─────────────────────────────────────────────────────────────────
  session: {
    expiresIn: VAULTR_SESSION_EXPIRES_IN_SECONDS, // 30 days
    updateAge: VAULTR_SESSION_UPDATE_AGE_SECONDS, // refresh token if older than 1 day
    // cookieCache disabled to ensure instant cross-device session revocation
    cookieCache: {
      enabled: false,
    },
  },

  // ── Database Hooks ──────────────────────────────────────────────────────────
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const [[profile], [usr]] = await Promise.all([
            db
              .select({ disabled: userProfiles.disabled })
              .from(userProfiles)
              .where(eq(userProfiles.userId, session.userId))
              .limit(1),
            db
              .select({ banned: userTable.banned })
              .from(userTable)
              .where(eq(userTable.id, session.userId))
              .limit(1),
          ]);
          if (profile?.disabled || usr?.banned) {
            throw new APIError("FORBIDDEN", {
              message: "Account has been disabled",
            });
          }
        },
      },
    },
  },

  // ── Advanced Proxy & Host Configuration ─────────────────────────────────────
  advanced: {
    // Allows Better Auth to trust proxy headers (X-Forwarded-Host, X-Forwarded-Proto)
    // enabling seamless OAuth across localhost, LAN IPs, reverse proxies, and production domains.
    trustedProxyHeaders: true,
  },

  // ── Trusted origins (CORS) ────────────────────────────────────────────────
  trustedOrigins: trustedOriginsArray,
});

export type Session = typeof auth.$Infer.Session;
export type AuthUser = typeof auth.$Infer.Session.user;
