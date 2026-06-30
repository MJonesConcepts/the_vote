import { Request, Response, NextFunction } from "express";
import config from "../config/index.js";
import { zkidService } from "../services/zkid.service.js";
import { getAuthOnboardingPolicy, requiresZkid } from "../services/auth-onboarding-policy.service.js";
import { ApiResponse, AppError } from "../utils/helpers.js";

const disabled = {
  enabled: false,
  reason: "ZKID is not enabled on this environment",
};

function requireZkidEnabled(res: Response) {
  if (config.zkid.enabled) return true;
  res.status(503).json(ApiResponse.success(disabled, "ZKID disabled"));
  return false;
}

export const zkidController = {
  async status(_req: Request, res: Response, next: NextFunction) {
    try {
      console.info("[zkid] Status requested", {
        userAgent: _req.get("user-agent") ?? "",
        forwardedFor: _req.get("x-forwarded-for") ? "present" : "",
      });
      const policy = await getAuthOnboardingPolicy();
      if (!requiresZkid(policy)) {
        res.json(ApiResponse.success({
          ...zkidService.getStatus(),
          enabled: false,
          enrollmentRequired: false,
          reason: "ZKID is not required by the current auth onboarding policy",
        }));
        return;
      }
      res.json(ApiResponse.success(zkidService.getStatus()));
    } catch (error) {
      next(error);
    }
  },

  async deviceCheck(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await zkidService.recordDeviceCheck(req.body, {
        userAgent: req.get("user-agent") ?? undefined,
        forwardedFor: req.get("x-forwarded-for") ?? undefined,
      });
      res.json(ApiResponse.success(result, "ZKID device check recorded"));
    } catch (error) {
      next(error);
    }
  },

  async enrollmentChallenge(req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      const challenge = await zkidService.createEnrollmentChallenge(req.body);
      res.status(201).json(ApiResponse.success(challenge, "ZKID enrollment challenge issued"));
    } catch (error) {
      next(error);
    }
  },

  async enrollmentSubmit(req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      const identity = await zkidService.submitEnrollment(req.body);
      res.status(201).json(ApiResponse.success(identity, "ZKID enrollment accepted"));
    } catch (error) {
      next(error);
    }
  },

  async sessionChallenge(req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      const challenge = await zkidService.createSessionChallenge(req.body.nullifier);
      res.status(201).json(ApiResponse.success(challenge, "ZKID session challenge issued"));
    } catch (error) {
      next(error);
    }
  },

  async sessionVerify(req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      const session = await zkidService.verifySession(req.body);
      res.json(ApiResponse.success(session, "ZKID session verified"));
    } catch (error) {
      next(error);
    }
  },

  async activity(req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      const token = readBearerToken(req);
      const result = await zkidService.recordActivity(token, req.body.lastActivityAt);
      res.json(ApiResponse.success(result, "ZKID session activity recorded"));
    } catch (error) {
      next(error);
    }
  },

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      const token = readBearerToken(req);
      const result = await zkidService.logout(token);
      res.json(ApiResponse.success(result, "ZKID session logged out"));
    } catch (error) {
      next(error);
    }
  },
};

function readBearerToken(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    throw new AppError("ZKID session token is required", 401);
  }
  return authHeader.slice("Bearer ".length).trim();
}
