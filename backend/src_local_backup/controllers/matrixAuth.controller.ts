import { Request, Response, NextFunction } from "express";
import { getLivekitSessionForConversation } from "../services/matrixCall.service.js";
import { ApiResponse } from "../utils/helpers.js";

export const matrixAuthController = {
  async getCallToken(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      if (!userId) return res.status(401).json(ApiResponse.error("Unauthorized"));
      const conversationId = req.body?.conversationId;
      if (!conversationId) return res.status(400).json(ApiResponse.error("Conversation required"));
      const token = await getLivekitSessionForConversation(userId, conversationId);
      res.json(ApiResponse.success(token));
    } catch (error) {
      next(error);
    }
  },
};
