import { Request, Response, NextFunction } from "express";
import config from "../config/index.js";
import { ApiResponse } from "../utils/helpers.js";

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
      res.json(
        ApiResponse.success({
          enabled: config.zkid.enabled,
          enrollmentRequired: config.zkid.enrollmentRequired,
          allowPasswordFallback: config.zkid.allowPasswordFallback,
          sessionTtlSeconds: config.zkid.sessionTtlSeconds,
          mobileEnrollmentRequired: true,
          supportedPlatforms: ["android", "ios"],
        })
      );
    } catch (error) {
      next(error);
    }
  },

  async enrollmentChallenge(_req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      res.status(501).json(
        ApiResponse.success(
          { implemented: false },
          "ZKID enrollment challenge is not implemented yet"
        )
      );
    } catch (error) {
      next(error);
    }
  },

  async enrollmentSubmit(_req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      res.status(501).json(
        ApiResponse.success(
          { implemented: false },
          "ZKID enrollment submission is not implemented yet"
        )
      );
    } catch (error) {
      next(error);
    }
  },

  async sessionChallenge(_req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      res.status(501).json(
        ApiResponse.success(
          { implemented: false },
          "ZKID session challenge is not implemented yet"
        )
      );
    } catch (error) {
      next(error);
    }
  },

  async sessionVerify(_req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      res.status(501).json(
        ApiResponse.success(
          { implemented: false },
          "ZKID session verification is not implemented yet"
        )
      );
    } catch (error) {
      next(error);
    }
  },

  async activity(_req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      res.status(501).json(
        ApiResponse.success(
          { implemented: false },
          "ZKID session activity tracking is not implemented yet"
        )
      );
    } catch (error) {
      next(error);
    }
  },

  async logout(_req: Request, res: Response, next: NextFunction) {
    try {
      if (!requireZkidEnabled(res)) return;
      res.status(501).json(
        ApiResponse.success(
          { implemented: false },
          "ZKID logout is not implemented yet"
        )
      );
    } catch (error) {
      next(error);
    }
  },
};
