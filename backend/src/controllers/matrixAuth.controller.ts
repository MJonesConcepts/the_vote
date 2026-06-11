import { Request, Response, NextFunction } from "express";
import {
  getCallPreflightStatus,
  getLivekitSessionForConversation,
} from "../services/matrixCall.service.js";
import { ApiResponse } from "../utils/helpers.js";

export const matrixAuthController = {
  async getCallPreflight(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      if (!userId) return res.status(401).json(ApiResponse.error("Unauthorized"));
      const status = getCallPreflightStatus();
      res.json(ApiResponse.success(status));
    } catch (error) {
      next(error);
    }
  },

  async getCallToken(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      if (!userId) return res.status(401).json(ApiResponse.error("Unauthorized"));
      const conversationId = req.body?.conversationId;
      if (!conversationId) return res.status(400).json(ApiResponse.error("Conversation required"));
      console.info("[memos] Call token requested", { userId, conversationId });
      const token = await getLivekitSessionForConversation(userId, conversationId);
      console.info("[memos] Call token issued", {
        userId,
        conversationId,
        mode: (token as any)?.mode,
        roomId: (token as any)?.roomId,
      });
      res.json(ApiResponse.success(token));
    } catch (error) {
      console.error("[memos] Call token failed", {
        userId: req.user?.userId,
        conversationId: req.body?.conversationId,
        message: error instanceof Error ? error.message : String(error),
      });
      next(error);
    }
  },
};
