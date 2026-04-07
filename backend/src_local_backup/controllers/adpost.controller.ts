import { Request, Response } from "express";
import { ApiResponse, asyncHandler } from "../utils/helpers.js";
import { adPostService } from "../services/adpost.service.js";

export const createAdPost = asyncHandler(async (req: Request, res: Response) => {
  const adPost = await adPostService.create(req.user!.userId, req.body);
  res.status(201).json(ApiResponse.success(adPost, "Ad post created"));
});

export const listMyAdPosts = asyncHandler(async (req: Request, res: Response) => {
  const items = await adPostService.listMine(req.user!.userId);
  res.json(ApiResponse.success(items));
});

export const listApprovedAdPosts = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit } = req.query;
  const result = await adPostService.listApproved(Number(page) || 1, Number(limit) || 20);
  res.json(ApiResponse.paginated(result.items, {
    page: Number(page) || 1,
    limit: Number(limit) || 20,
    total: result.total,
    totalPages: Math.ceil(result.total / (Number(limit) || 20)) || 1,
    hasMore: (Number(page) || 1) * (Number(limit) || 20) < result.total,
  }));
});

export const getAdPostById = asyncHandler(async (req: Request, res: Response) => {
  const adPost = await adPostService.getById(req.params.id);
  res.json(ApiResponse.success(adPost));
});

export const approveAdPost = asyncHandler(async (req: Request, res: Response) => {
  const adPost = await adPostService.approve(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(adPost, "Ad post approved"));
});

export const rejectAdPost = asyncHandler(async (req: Request, res: Response) => {
  const adPost = await adPostService.reject(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(adPost, "Ad post rejected"));
});

export const recordAdPostEvent = asyncHandler(async (req: Request, res: Response) => {
  const { type } = req.body as { type: "VIEW" | "CLICK" };
  const result = await adPostService.recordEvent(req.params.id, type, req.user?.userId || null);
  res.json(ApiResponse.success(result));
});

export const updateAdPost = asyncHandler(async (req: Request, res: Response) => {
  const adPost = await adPostService.update(req.params.id, req.user!.userId, req.body);
  res.json(ApiResponse.success(adPost, "Ad post updated"));
});

export const getAdPostAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const days = Number(req.query.days) || 30;
  const result = await adPostService.analytics(req.user!.userId, days);
  res.json(ApiResponse.success(result));
});

export const listAllAdPostsForAdmin = asyncHandler(async (req: Request, res: Response) => {
  const items = await adPostService.listAllForAdmin();
  res.json(ApiResponse.success(items));
});
