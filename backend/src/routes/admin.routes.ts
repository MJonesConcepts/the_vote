import { Router, Request, Response } from "express";
import { authenticate } from "../middleware/auth.js";
import { requireSuperuser } from "../middleware/permissions.js";
import { adminUserService } from "../services/admin-user.service.js";
import { ApiResponse, asyncHandler } from "../utils/helpers.js";

const router = Router();

router.use(authenticate, requireSuperuser);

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
    const result = await adminUserService.deleteReusableTestUser(req.params.identifier);
    res.json(ApiResponse.success(result, "User profile reset/deleted"));
  })
);

export default router;
