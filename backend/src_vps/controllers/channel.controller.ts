import { Request, Response } from "express";
import { ApiResponse, asyncHandler } from "../utils/helpers.js";
import { channelService } from "../services/channel.service.js";
import { videoService } from "../services/video.service.js";

export const createChannel = asyncHandler(async (req: Request, res: Response) => {
  const channel = await channelService.create(req.user!.userId, req.body);
  res.json(ApiResponse.success(channel, "Channel created"));
});

export const listMyChannels = asyncHandler(async (req: Request, res: Response) => {
  const channels = await channelService.listByOwner(req.user!.userId);
  res.json(ApiResponse.success(channels));
});

export const getChannelById = asyncHandler(async (req: Request, res: Response) => {
  const channel = await channelService.getById(req.params.id, req.user?.userId);
  res.json(ApiResponse.success(channel));
});

export const getChannelVideos = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit } = req.query;
  const result = await videoService.listByChannelForUser(
    req.params.id,
    req.user?.userId,
    Number(page),
    Number(limit)
  );
  res.json(ApiResponse.paginated(result.data, result.pagination));
});

export const subscribeChannel = asyncHandler(async (req: Request, res: Response) => {
  await channelService.subscribe(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(null, "Subscribed"));
});

export const unsubscribeChannel = asyncHandler(async (req: Request, res: Response) => {
  await channelService.unsubscribe(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(null, "Unsubscribed"));
});

export const listMySubscriptions = asyncHandler(async (req: Request, res: Response) => {
  const { limit } = req.query;
  const channels = await channelService.listSubscriptions(req.user!.userId, Number(limit) || 20);
  res.json(ApiResponse.success(channels));
});

export const yayChannel = asyncHandler(async (req: Request, res: Response) => {
  const result = await channelService.yay(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const removeYayChannel = asyncHandler(async (req: Request, res: Response) => {
  const result = await channelService.removeYay(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const nayChannel = asyncHandler(async (req: Request, res: Response) => {
  const result = await channelService.nay(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});

export const removeNayChannel = asyncHandler(async (req: Request, res: Response) => {
  const result = await channelService.removeNay(req.params.id, req.user!.userId);
  res.json(ApiResponse.success(result));
});
