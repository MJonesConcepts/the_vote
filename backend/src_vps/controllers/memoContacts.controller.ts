import { Request, Response, NextFunction } from 'express';
import { memoContactsService } from '../services/memoContacts.service.js';
import { ApiResponse } from '../utils/helpers.js';

export class MemoContactsController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { page, limit } = req.query;
      const result = await memoContactsService.listContacts(
        req.user!.userId,
        Number(page),
        Number(limit)
      );
      res.json(ApiResponse.paginated(result.data, result.pagination));
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const contact = await memoContactsService.createContact(req.user!.userId, req.body);
      res.status(201).json(ApiResponse.success(contact, 'Contact created'));
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const contact = await memoContactsService.updateContact(
        req.user!.userId,
        req.params.id,
        req.body
      );
      res.json(ApiResponse.success(contact, 'Contact updated'));
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await memoContactsService.deleteContact(req.user!.userId, req.params.id);
      res.json(ApiResponse.success(null, 'Contact deleted'));
    } catch (error) {
      next(error);
    }
  }
}

export const memoContactsController = new MemoContactsController();
