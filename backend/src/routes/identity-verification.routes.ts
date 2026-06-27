import { Router, Request, Response } from "express";
import multer from "multer";

import { authenticate } from "../middleware/auth.js";
import {
  createIdentityVouchToken,
  createOrResumeIdentityVerificationCase,
  getIdentityVerificationSummary,
  listIdentityVouchTokens,
  redeemIdentityVouchToken,
  revokeIdentityVouchToken,
  hashAuditValue,
  startIdentityCaptureSession,
  submitIdentityVerificationCase,
  uploadIdentityEvidence,
} from "../services/identity-verification.service.js";
import { ApiResponse, AppError, asyncHandler } from "../utils/helpers.js";

const router = Router();

const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 60 * 1024 * 1024,
    files: 1,
  },
});

function requestIpHash(req: Request) {
  return hashAuditValue(req.ip || req.headers["x-forwarded-for"]?.toString());
}

function requestUserAgentHash(req: Request) {
  return hashAuditValue(req.headers["user-agent"]?.toString());
}

router.use(authenticate);

router.get(
  "/vouch-tokens",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await listIdentityVouchTokens(req.user!.userId);
    res.json(ApiResponse.success(result));
  })
);

router.post(
  "/vouch-tokens",
  asyncHandler(async (req: Request, res: Response) => {
    const targetEmail = req.body?.targetEmail ? String(req.body.targetEmail) : "";
    const result = await createIdentityVouchToken(req.user!.userId, targetEmail);
    res.status(201).json(ApiResponse.success(result, "Vouch token created"));
  })
);

router.post(
  "/vouch-tokens/redeem",
  asyncHandler(async (req: Request, res: Response) => {
    const token = req.body?.token ? String(req.body.token) : "";
    const result = await redeemIdentityVouchToken(req.user!.userId, token);
    res.json(ApiResponse.success(result, "Vouch token redeemed"));
  })
);

router.delete(
  "/vouch-tokens/:id",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await revokeIdentityVouchToken(req.user!.userId, req.params.id);
    res.json(ApiResponse.success(result, "Vouch token revoked"));
  })
);


router.get(
  "/status",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await getIdentityVerificationSummary(req.user!.userId);
    res.json(ApiResponse.success(result));
  })
);

router.post(
  "/cases",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await createOrResumeIdentityVerificationCase(
      req.user!.userId,
      requestIpHash(req)
    );
    res.status(201).json(ApiResponse.success(result, "Identity verification case ready"));
  })
);

router.post(
  "/cases/:id/capture-session",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await startIdentityCaptureSession(req.user!.userId, req.params.id, {
      ipHash: requestIpHash(req),
      userAgentHash: requestUserAgentHash(req),
    });
    res.status(201).json(ApiResponse.success(result, "Live identity capture session started"));
  })
);

router.post(
  "/cases/:id/evidence",
  evidenceUpload.single("evidence"),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) throw new AppError("No evidence file uploaded", 400);
    if (!req.body?.type) throw new AppError("Evidence type is required", 400);

    const result = await uploadIdentityEvidence(req.user!.userId, req.params.id, {
      type: String(req.body.type) as any,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
      actorIpHash: requestIpHash(req),
      captureSessionToken: req.body?.captureSessionToken ? String(req.body.captureSessionToken) : undefined,
      clientCapturedAt: req.body?.clientCapturedAt ? String(req.body.clientCapturedAt) : undefined,
      captureStep: req.body?.captureStep ? String(req.body.captureStep) : undefined,
      userAgentHash: requestUserAgentHash(req),
      clientTimezoneOffsetMinutes:
        req.body?.clientTimezoneOffsetMinutes !== undefined
          ? Number(req.body.clientTimezoneOffsetMinutes)
          : undefined,
    });

    res.status(201).json(ApiResponse.success(result, "Identity evidence uploaded"));
  })
);

router.post(
  "/cases/:id/evidence-json",
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.body?.type) throw new AppError("Evidence type is required", 400);
    if (!req.body?.evidenceBase64) throw new AppError("Evidence content is required", 400);

    const evidenceBase64 = String(req.body.evidenceBase64);
    const buffer = Buffer.from(evidenceBase64, "base64");
    if (!buffer.length) throw new AppError("Evidence content is empty", 400);

    const result = await uploadIdentityEvidence(req.user!.userId, req.params.id, {
      type: String(req.body.type) as any,
      buffer,
      mimeType: req.body?.mimeType ? String(req.body.mimeType) : "application/octet-stream",
      originalName: req.body?.fileName ? String(req.body.fileName) : undefined,
      actorIpHash: requestIpHash(req),
      captureSessionToken: req.body?.captureSessionToken ? String(req.body.captureSessionToken) : undefined,
      clientCapturedAt: req.body?.clientCapturedAt ? String(req.body.clientCapturedAt) : undefined,
      captureStep: req.body?.captureStep ? String(req.body.captureStep) : undefined,
      userAgentHash: requestUserAgentHash(req),
      clientTimezoneOffsetMinutes:
        req.body?.clientTimezoneOffsetMinutes !== undefined
          ? Number(req.body.clientTimezoneOffsetMinutes)
          : undefined,
    });

    res.status(201).json(ApiResponse.success(result, "Identity evidence uploaded"));
  })
);

router.post(
  "/cases/:id/submit",
  asyncHandler(async (req: Request, res: Response) => {
    const result = await submitIdentityVerificationCase(
      req.user!.userId,
      req.params.id,
      requestIpHash(req)
    );
    res.json(ApiResponse.success(result, "Identity verification submitted for review"));
  })
);

export default router;
