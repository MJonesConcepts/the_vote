import { Request, Response } from "express";
import { ApiResponse, asyncHandler } from "../utils/helpers.js";
import { videoService } from "../services/video.service.js";

export const createVideo = asyncHandler(async (req: Request, res: Response) => {
  const video = await videoService.create(req.user!.userId, req.body);
  res.json(ApiResponse.success(video, "Video created"));
});

export const listVideos = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, q, category, channelId } = req.query;
  const result = await videoService.list(Number(page), Number(limit), {
    q: typeof q === "string" ? q : undefined,
    category: typeof category === "string" ? category : undefined,
    channelId: typeof channelId === "string" ? channelId : undefined,
  });
  res.json(ApiResponse.paginated(result.data, result.pagination));
});

export const getVideoById = asyncHandler(async (req: Request, res: Response) => {
  const video = await videoService.getById(req.params.id, req.user?.userId);
  res.json(ApiResponse.success(video));
});

export const viewVideo = asyncHandler(async (req: Request, res: Response) => {
  const result = await videoService.view(req.params.id);
  res.json(ApiResponse.success(result));
});

export const yayVideo = asyncHandler(async (req: Request, res: Response) => {
  const result = await videoService.yay(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const removeYayVideo = asyncHandler(async (req: Request, res: Response) => {
  const result = await videoService.removeYay(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const nayVideo = asyncHandler(async (req: Request, res: Response) => {
  const result = await videoService.nay(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const removeNayVideo = asyncHandler(async (req: Request, res: Response) => {
  const result = await videoService.removeNay(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const updateVideo = asyncHandler(async (req: Request, res: Response) => {
  const video = await videoService.update(req.params.id, req.user!.userId, req.body);
  res.json(ApiResponse.success(video, "Video updated"));
});

export const favoriteVideo = asyncHandler(async (req: Request, res: Response) => {
  const result = await videoService.favorite(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const removeFavoriteVideo = asyncHandler(async (req: Request, res: Response) => {
  const result = await videoService.removeFavorite(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const listFavoriteVideos = asyncHandler(async (req: Request, res: Response) => {
  const videos = await videoService.listFavorites(req.user!.userId);
  res.json(ApiResponse.success(videos));
});
