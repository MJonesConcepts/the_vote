import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/helpers.js';

export const requireSuperuser = (req: Request, _res: Response, next: NextFunction) => {
  if (req.user?.role !== 'SUPERUSER') {
    throw new AppError('Not authorized', 403);
  }
  next();
};

export const blockSuperuserInteractions = (req: Request, _res: Response, next: NextFunction) => {
  if (req.user?.role === 'SUPERUSER') {
    throw new AppError('Superuser cannot perform this action', 403);
  }
  next();
};
