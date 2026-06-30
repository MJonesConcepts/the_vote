import { Request, Response, NextFunction } from "express";
import { authService } from "../services/auth.service.js";
import { userService } from "../services/user.service.js";
import { ApiResponse } from "../utils/helpers.js";
import { describeAuthOnboardingPolicy, getAuthOnboardingPolicy } from "../services/auth-onboarding-policy.service.js";

export const authController = {
  async onboardingPolicy(req: Request, res: Response, next: NextFunction) {
    try {
      const policy = await getAuthOnboardingPolicy();
      res.json(ApiResponse.success(describeAuthOnboardingPolicy(policy), "Onboarding policy loaded"));
    } catch (error) {
      next(error);
    }
  },

  async loginPolicy(req: Request, res: Response, next: NextFunction) {
    try {
      const identifier = req.body.emailOrUsername || req.body.email || req.body.username || "";
      const result = await authService.getLoginPolicy(identifier);
      res.json(ApiResponse.success(result, "Login policy loaded"));
    } catch (error) {
      next(error);
    }
  },

  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.register(req.body);
      res.status(201).json(ApiResponse.success(result, "Registration successful"));
    } catch (error) {
      next(error);
    }
  },

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.login(req.body, {
        ip: req.ip,
        userAgent: req.get("user-agent") || undefined,
      });
      res.json(ApiResponse.success(result, "Login successful"));
    } catch (error) {
      next(error);
    }
  },

  async currentZkidSetupToken(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.issueZkidSetupTokenForUser(req.user!.userId);
      res.json(ApiResponse.success(result, "ZKID setup token issued"));
    } catch (error) {
      next(error);
    }
  },
  async zkidSetupToken(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.issueZkidSetupToken(req.body);
      res.json(ApiResponse.success(result, "ZKID setup token issued"));
    } catch (error) {
      next(error);
    }
  },

  async registerMobileDevice(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.registerMobileDevice(req.user!.userId, req.body);
      res.json(ApiResponse.success(result, "Mobile device registered"));
    } catch (error) {
      next(error);
    }
  },

  async createLoginApprovalChallenge(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.createLoginApprovalChallenge(req.body, {
        ip: req.ip,
        userAgent: req.get("user-agent") || undefined,
      });
      res.status(201).json(ApiResponse.success(result, "Login approval challenge created"));
    } catch (error) {
      next(error);
    }
  },

  async getLoginApprovalChallengeStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.getLoginApprovalChallengeStatus(req.params.id);
      res.json(ApiResponse.success(result, "Login approval challenge loaded"));
    } catch (error) {
      next(error);
    }
  },

  async approveLoginApprovalChallenge(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.resolveLoginApprovalChallenge(req.user!.userId, req.params.id, "APPROVED", req.body?.deviceId);
      res.json(ApiResponse.success(result, "Login approval challenge approved"));
    } catch (error) {
      next(error);
    }
  },

  async rejectLoginApprovalChallenge(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.resolveLoginApprovalChallenge(req.user!.userId, req.params.id, "REJECTED", req.body?.deviceId);
      res.json(ApiResponse.success(result, "Login approval challenge rejected"));
    } catch (error) {
      next(error);
    }
  },

  async consumeLoginApprovalChallenge(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.consumeLoginApprovalChallenge(req.params.id);
      res.json(ApiResponse.success(result, "Login approval challenge consumed"));
    } catch (error) {
      next(error);
    }
  },
  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;
      const tokens = await authService.refreshToken(refreshToken);
      res.json(ApiResponse.success(tokens, "Token refreshed"));
    } catch (error) {
      next(error);
    }
  },

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;
      await authService.logout(req.user!.userId, refreshToken);
      res.json(ApiResponse.success(null, "Logged out successfully"));
    } catch (error) {
      next(error);
    }
  },

  async logoutAll(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.logout(req.user!.userId);
      res.json(ApiResponse.success(null, "Logged out from all sessions"));
    } catch (error) {
      next(error);
    }
  },

  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { currentPassword, newPassword } = req.body;
      await authService.changePassword(req.user!.userId, currentPassword, newPassword);
      res.json(ApiResponse.success(null, "Password changed successfully"));
    } catch (error) {
      next(error);
    }
  },

  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email } = req.body;
      await authService.forgotPassword(email);
      res.json(ApiResponse.success(null, "If the email exists, a reset link has been sent"));
    } catch (error) {
      next(error);
    }
  },

  async verifyEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const { token } = req.body;
      const result = await authService.verifyEmail(token);
      res.json(ApiResponse.success(result, "Email verified"));
    } catch (error) {
      next(error);
    }
  },

  async resendVerification(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, emailOrUsername } = req.body;
      const result = await authService.resendVerification(email || emailOrUsername);
      res.json(ApiResponse.success(result, "Verification email sent"));
    } catch (error) {
      next(error);
    }
  },

  async deleteAccount(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.deleteAccount(req.user!.userId);
      res.json(ApiResponse.success(null, "Account deleted"));
    } catch (error) {
      next(error);
    }
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await userService.getById(req.user!.userId);
      res.json(ApiResponse.success(user));
    } catch (error) {
      next(error);
    }
  },
};
