import { Request, Response, NextFunction } from "express";
import { v2 as cloudinary } from 'cloudinary';
import { communityService } from "../services/community.service.js";
import { ApiResponse, AppError } from "../utils/helpers.js";
import config from "../config/index.js";

cloudinary.config({
  cloud_name: config.cloudinary.cloudName,
  api_key:    config.cloudinary.apiKey,
  api_secret: config.cloudinary.apiSecret,
});

const p = (n: unknown, def = 1) => Math.max(1, parseInt(String(n ?? def), 10) || def);

export const communityController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await communityService.list(req.user?.userId, p(req.query.page), p(req.query.limit, 20));
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (e) { next(e); }
  },

  async getMine(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.getMine(req.user!.userId);
      res.json(ApiResponse.success(data));
    } catch (e) { next(e); }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.getById(req.params.id, req.user?.userId);
      res.json(ApiResponse.success(data));
    } catch (e) { next(e); }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.create(req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(data, "Community created"));
    } catch (e) { next(e); }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.update(req.params.id, req.user!.userId, req.body);
      res.json(ApiResponse.success(data, "Community updated"));
    } catch (e) { next(e); }
  },

  async uploadCover(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file) throw new AppError('No file uploaded', 400);
      const result = await new Promise<any>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder: 'iswi/community-covers', transformation: [{ width: 1600, height: 400, crop: 'fill', gravity: 'auto' }, { quality: 'auto:good' }] },
          (err, res) => err ? reject(err) : resolve(res)
        );
        stream.end(req.file!.buffer);
      });
      const data = await communityService.update(req.params.id, req.user!.userId, { coverImage: result.secure_url });
      res.json(ApiResponse.success(data, "Cover updated"));
    } catch (e) { console.error('[community.uploadCover]', e); next(e); }
  },

  async inviteUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const { userIds } = req.body;
      if (!Array.isArray(userIds) || userIds.length === 0)
        throw new AppError('userIds array is required', 400);
      const result = await communityService.inviteUsers(req.params.id, req.user!.userId, userIds);
      res.json(ApiResponse.success(result, 'Invites sent'));
    } catch (e) { next(e); }
  },

  async deleteCommunity(req: Request, res: Response, next: NextFunction) {
    try {
      await communityService.delete(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, "Community deleted"));
    } catch (e) { next(e); }
  },

  async join(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await communityService.join(req.params.id, req.user!.userId, req.body.inviteCode);
      res.json(ApiResponse.success(result, result?.status === "PENDING" ? "Membership request pending approval" : "Joined community"));
    } catch (e) { next(e); }
  },

  async leave(req: Request, res: Response, next: NextFunction) {
    try {
      await communityService.leave(req.params.id, req.user!.userId);
      res.json(ApiResponse.success(null, "Left community"));
    } catch (e) { next(e); }
  },

  async getMembers(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await communityService.getMembers(req.params.id, req.user!.userId, p(req.query.page), p(req.query.limit, 30));
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (e) { next(e); }
  },

  async updateMemberRole(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.updateMemberRole(req.params.id, req.user!.userId, req.params.userId, req.body.role);
      res.json(ApiResponse.success(data, "Role updated"));
    } catch (e) { next(e); }
  },

  async updateMemberStatus(req: Request, res: Response, next: NextFunction) {
    try {
      await communityService.updateMemberStatus(req.params.id, req.user!.userId, req.params.userId, req.body.status);
      res.json(ApiResponse.success(null, "Membership status updated"));
    } catch (e) { next(e); }
  },

  async updatePrimerSuperuser(req: Request, res: Response, next: NextFunction) {
    try {
      const targetUserId = req.body.userId ? String(req.body.userId) : null;
      const data = await communityService.updatePrimerSuperuser(req.params.id, req.user!.userId, targetUserId);
      res.json(ApiResponse.success(data, targetUserId ? "Clerk updated" : "Clerk removed"));
    } catch (e) { next(e); }
  },

  async removeMember(req: Request, res: Response, next: NextFunction) {
    try {
      await communityService.removeMember(req.params.id, req.user!.userId, req.params.userId);
      res.json(ApiResponse.success(null, "Member removed"));
    } catch (e) { next(e); }
  },

  async getPosts(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await communityService.getPosts(req.params.id, req.user!.userId, p(req.query.page), p(req.query.limit, 20));
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (e) { next(e); }
  },

  async createPost(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.createPost(req.params.id, req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(data, "Post created"));
    } catch (e) { next(e); }
  },

  async getPrimers(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await communityService.getPrimers(req.params.id, req.user!.userId, p(req.query.page), p(req.query.limit, 20));
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (e) { next(e); }
  },

  async createPrimer(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.createPrimer(req.params.id, req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(data, "Primer created"));
    } catch (e) { next(e); }
  },

  async getDrafts(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await communityService.getDrafts(req.params.id, req.user!.userId, p(req.query.page), p(req.query.limit, 20));
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (e) { next(e); }
  },

  async createDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.createDraft(req.params.id, req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(data, "Draft created"));
    } catch (e) { next(e); }
  },

  async promoteDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await communityService.promoteDraftAndRecord(req.params.id, req.user!.userId, req.params.draftId);
      res.status(201).json(ApiResponse.success(data, "Draft promoted to proposition"));
    } catch (e) { next(e); }
  },

  async getPropositions(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await communityService.getPropositions(req.params.id, req.user!.userId, p(req.query.page), p(req.query.limit, 20));
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (e) { next(e); }
  },
};
