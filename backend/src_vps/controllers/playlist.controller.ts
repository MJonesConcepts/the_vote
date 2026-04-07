import { Request, Response, NextFunction } from 'express';
import { playlistService } from '../services/playlist.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class PlaylistController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const playlist = await playlistService.create(req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(playlist, 'Playlist created'));
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const scope = String(req.query.scope || '');
      const isPublic = scope === 'public';

      const data = isPublic
        ? await playlistService.listPublic()
        : await playlistService.listMine(req.user!.userId);

      res.json(ApiResponse.success(data));
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const playlist = await playlistService.getById(req.params.id, req.user?.userId);
      res.json(ApiResponse.success(playlist));
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const playlist = await playlistService.update(req.user!.userId, req.params.id, req.body);
      res.json(ApiResponse.success(playlist, 'Playlist updated'));
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await playlistService.remove(req.user!.userId, req.params.id);
      res.json(ApiResponse.success(result, 'Playlist deleted'));
    } catch (error) {
      next(error);
    }
  }

  async addItem(req: Request, res: Response, next: NextFunction) {
    try {
      const { videoId } = req.body;
      const item = await playlistService.addItem(req.user!.userId, req.params.id, videoId);
      res.json(ApiResponse.success(item, 'Video added'));
    } catch (error) {
      next(error);
    }
  }

  async removeItem(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await playlistService.removeItem(req.user!.userId, req.params.itemId);
      res.json(ApiResponse.success(result, 'Video removed'));
    } catch (error) {
      next(error);
    }
  }

  async reorder(req: Request, res: Response, next: NextFunction) {
    try {
      const { itemIds } = req.body;
      const result = await playlistService.reorderItems(req.user!.userId, req.params.id, itemIds);
      res.json(ApiResponse.success(result, 'Playlist reordered'));
    } catch (error) {
      next(error);
    }
  }
}

export const playlistController = new PlaylistController();
