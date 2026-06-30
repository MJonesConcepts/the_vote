import { Router } from "express";
import { authController } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import { validate, registerSchema, loginSchema, refreshTokenSchema, verifyEmailSchema, resendVerificationSchema, mobileDeviceRegistrationSchema, loginApprovalChallengeSchema, loginApprovalResolutionSchema } from "../middleware/validation.js";

const router = Router();

// Register
router.post("/register", validate(registerSchema), authController.register);

// Login
router.post("/login", validate(loginSchema), authController.login);

// Onboarding policy
router.get("/onboarding-policy", authController.onboardingPolicy);

// Login policy
router.post("/login-policy", authController.loginPolicy);

// Password-verified ZKID setup recovery
router.post("/zkid-setup-token", validate(loginSchema), authController.zkidSetupToken);
router.post("/me/zkid-setup-token", authenticate, authController.currentZkidSetupToken);

// Mobile enrolled device registration
router.post("/mobile-devices", authenticate, validate(mobileDeviceRegistrationSchema), authController.registerMobileDevice);

// Desktop/browser login approval flow
router.post("/login-approval-challenges", validate(loginApprovalChallengeSchema), authController.createLoginApprovalChallenge);
router.get("/login-approval-challenges/:id", authController.getLoginApprovalChallengeStatus);
router.post("/login-approval-challenges/:id/approve", authenticate, validate(loginApprovalResolutionSchema), authController.approveLoginApprovalChallenge);
router.post("/login-approval-challenges/:id/reject", authenticate, validate(loginApprovalResolutionSchema), authController.rejectLoginApprovalChallenge);
router.post("/login-approval-challenges/:id/consume", authController.consumeLoginApprovalChallenge);
// Refresh token
router.post("/refresh", validate(refreshTokenSchema), authController.refreshToken);

// Logout
router.post("/logout", authenticate, authController.logout);

// Logout all sessions
router.post("/logout-all", authenticate, authController.logoutAll);

// Change password
router.post("/change-password", authenticate, authController.changePassword);

// Forgot password
router.post("/forgot-password", authController.forgotPassword);

// Verify email
router.post("/verify-email", validate(verifyEmailSchema), authController.verifyEmail);

// Resend verification email
router.post("/resend-verification", validate(resendVerificationSchema), authController.resendVerification);

// Delete account
router.delete("/account", authenticate, authController.deleteAccount);

// Get current user
router.get("/me", authenticate, authController.me);

export default router;
