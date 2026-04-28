import { Router, Request, Response } from "express";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as GitHubStrategy } from "passport-github2";
import { findOrCreateOAuthUser } from "../services/oauth.service.js";
import config from "../config/index.js";

const router = Router();

const FRONTEND_URL = config.frontendUrl.replace(/\/$/, "");
const API_BASE = `${process.env.API_BASE_URL || `http://localhost:${config.port}`}/api/${config.apiVersion}`;

// ── Google ─────────────────────────────────────────────────────────────────

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: `${API_BASE}/auth/oauth/google/callback`,
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value ?? null;
          const avatar = profile.photos?.[0]?.value ?? null;
          const result = await findOrCreateOAuthUser({
            provider: "google",
            providerId: profile.id,
            email,
            displayName: profile.displayName || email?.split("@")[0] || "User",
            avatar,
          });
          done(null, result as any);
        } catch (err) {
          done(err as Error);
        }
      }
    )
  );

  router.get(
    "/google",
    passport.authenticate("google", { scope: ["profile", "email"], session: false })
  );

  router.get(
    "/google/callback",
    passport.authenticate("google", { session: false, failureRedirect: `${FRONTEND_URL}/auth/login?error=oauth` }),
    (req: Request, res: Response) => {
      const { accessToken, refreshToken } = req.user as any;
      res.redirect(
        `${FRONTEND_URL}/auth/oauth-callback?accessToken=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}`
      );
    }
  );
}

// ── GitHub ─────────────────────────────────────────────────────────────────

if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackURL: `${API_BASE}/auth/oauth/github/callback`,
        scope: ["user:email"],
      },
      async (_accessToken: string, _refreshToken: string, profile: any, done: any) => {
        try {
          const email =
            profile.emails?.find((e: any) => e.primary)?.value ??
            profile.emails?.[0]?.value ??
            null;
          const avatar = profile.photos?.[0]?.value ?? null;
          const result = await findOrCreateOAuthUser({
            provider: "github",
            providerId: String(profile.id),
            email,
            displayName: profile.displayName || profile.username || "User",
            avatar,
          });
          done(null, result as any);
        } catch (err) {
          done(err as Error);
        }
      }
    )
  );

  router.get("/github", passport.authenticate("github", { session: false }));

  router.get(
    "/github/callback",
    passport.authenticate("github", { session: false, failureRedirect: `${FRONTEND_URL}/auth/login?error=oauth` }),
    (req: Request, res: Response) => {
      const { accessToken, refreshToken } = req.user as any;
      res.redirect(
        `${FRONTEND_URL}/auth/oauth-callback?accessToken=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}`
      );
    }
  );
}

export default router;
