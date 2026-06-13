import { Router } from "express";
import { zkidController } from "../controllers/zkid.controller.js";
import {
  validate,
  zkidActivitySchema,
  zkidDeviceCheckSchema,
  zkidEnrollmentChallengeSchema,
  zkidEnrollmentSubmitSchema,
  zkidSessionChallengeSchema,
  zkidSessionVerifySchema,
} from "../middleware/validation.js";

const router = Router();

router.get("/status", zkidController.status);
router.post("/device-check", validate(zkidDeviceCheckSchema), zkidController.deviceCheck);
router.post("/enrollment/challenge", validate(zkidEnrollmentChallengeSchema), zkidController.enrollmentChallenge);
router.post("/enrollment/submit", validate(zkidEnrollmentSubmitSchema), zkidController.enrollmentSubmit);
router.post("/session/challenge", validate(zkidSessionChallengeSchema), zkidController.sessionChallenge);
router.post("/session/verify", validate(zkidSessionVerifySchema), zkidController.sessionVerify);
router.post("/session/activity", validate(zkidActivitySchema), zkidController.activity);
router.post("/logout", zkidController.logout);

export default router;
