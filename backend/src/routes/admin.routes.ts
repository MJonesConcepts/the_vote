import { Router, Request, Response } from "express";
import { authenticate } from "../middleware/auth.js";
import { requireSuperuser } from "../middleware/permissions.js";
import { adminUserService } from "../services/admin-user.service.js";
import { AUTH_ONBOARDING_MODES, describeAuthOnboardingPolicy, getAuthOnboardingPolicy, setAuthOnboardingPolicy } from "../services/auth-onboarding-policy.service.js";
import {
  approveIdentityVerificationCase,
  getAdminIdentityVerificationCase,
  getIdentityEvidenceForAdmin,
  hashAuditValue,
  listAdminIdentityVerificationCases,
  rejectIdentityVerificationCase,
  revokeIdentityVerificationCase,
} from "../services/identity-verification.service.js";
import { ApiResponse, asyncHandler } from "../utils/helpers.js";

const router = Router();

router.use(authenticate, requireSuperuser);

router.get(
  "/auth-onboarding-policy",
  asyncHandler(async (_req: Request, res: Response) => {
    const policy = await getAuthOnboardingPolicy();
    res.json(ApiResponse.success(describeAuthOnboardingPolicy(policy)));
  })
);

router.put(
  "/auth-onboarding-policy",
  asyncHandler(async (req: Request, res: Response) => {
    const mode = req.body?.mode;
    if (!AUTH_ONBOARDING_MODES.includes(mode)) {
      res.status(400).json(ApiResponse.error("Invalid onboarding mode"));
      return;
    }

    const policy = await setAuthOnboardingPolicy({
      mode,
      grandfatherExistingAuthorizedUsers: Boolean(req.body?.grandfatherExistingAuthorizedUsers),
      legacyAuthorizedBefore: req.body?.legacyAuthorizedBefore || null,
    });
    res.json(ApiResponse.success(describeAuthOnboardingPolicy(policy), "Onboarding policy updated"));
  })
);
function requestIpHash(req: Request) {
  return hashAuditValue(req.ip || req.headers["x-forwarded-for"]?.toString());
}

router.get(
  "/identity-verifications",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await listAdminIdentityVerificationCases({
      status: req.query.status?.toString(),
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json(ApiResponse.success(result));
  })
);

router.get(
  "/identity-verifications/:id",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await getAdminIdentityVerificationCase(
      req.params.id,
      req.user!.userId,
      requestIpHash(req)
    );
    res.json(ApiResponse.success(result));
  })
);

router.get(
  "/identity-verifications/:id/evidence/:evidenceId",
  asyncHandler(async (req: Request, res: Response) => {
    const evidence = await getIdentityEvidenceForAdmin(
      req.params.id,
      req.params.evidenceId,
      req.user!.userId,
      requestIpHash(req)
    );
    res.setHeader("Content-Type", evidence.mimeType);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `inline; filename="${evidence.fileName}"`);

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Math.min(Number(match[2]), evidence.sizeBytes - 1) : evidence.sizeBytes - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < evidence.sizeBytes) {
          const chunk = evidence.buffer.subarray(start, end + 1);
          res.status(206);
          res.setHeader("Content-Range", `bytes ${start}-${end}/${evidence.sizeBytes}`);
          res.setHeader("Content-Length", String(chunk.length));
          res.send(chunk);
          return;
        }
      }
      res.status(416);
      res.setHeader("Content-Range", `bytes */${evidence.sizeBytes}`);
      res.end();
      return;
    }

    res.setHeader("Content-Length", String(evidence.sizeBytes));
    res.send(evidence.buffer);
  })
);

router.post(
  "/identity-verifications/:id/approve",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await approveIdentityVerificationCase(
      req.params.id,
      req.user!.userId,
      req.body || {},
      requestIpHash(req)
    );
    res.json(ApiResponse.success(result, "Identity verification approved; authenticator setup still required"));
  })
);

router.post(
  "/identity-verifications/:id/reject",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await rejectIdentityVerificationCase(
      req.params.id,
      req.user!.userId,
      req.body?.reason || req.body?.decisionReason || "",
      requestIpHash(req),
      req.body || {}
    );
    res.json(ApiResponse.success(result, "Identity verification rejected"));
  })
);

router.post(
  "/identity-verifications/:id/revoke",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await revokeIdentityVerificationCase(
      req.params.id,
      req.user!.userId,
      req.body?.reason || req.body?.decisionReason || "",
      requestIpHash(req)
    );
    res.json(ApiResponse.success(result, "Identity verification revoked"));
  })
);

router.get(
  "/users/:identifier/delete-readiness",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await adminUserService.getDeletionReadiness(req.params.identifier);
    res.json(ApiResponse.success(result));
  })
);

router.delete(
  "/users/:identifier",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await adminUserService.deleteReusableTestUser(req.params.identifier, { clerkId: req.user!.userId });
    res.json(ApiResponse.success(result, "User profile reset/deleted"));
  })
);

router.post(
  "/users/:identifier/suspend",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await adminUserService.suspendUser({
      identifier: req.params.identifier,
      reasonKey: req.body?.reasonKey || "",
      otherReason: req.body?.otherReason || "",
      clerkNote: req.body?.clerkNote || "",
      clerkId: req.user!.userId,
    });
    res.json(ApiResponse.success(result, "Suspension email sent and user suspended"));
  })
);
export default router;
