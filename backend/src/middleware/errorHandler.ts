import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/helpers.js';
import config from '../config/index.js';

export const notFound = (req: Request, res: Response, next: NextFunction) => {
  const error = new AppError(`Not found - ${req.originalUrl}`, 404);
  next(error);
};

export const errorHandler = (
  err: Error | AppError,
  req: Request,
  res: Response,
  _next: NextFunction
) => {
  let statusCode = 500;
  let message = 'Internal server error';
  let errors: any = undefined;
  let code: string | undefined;
  let details: any = undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    code = err.code;
    details = err.details;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation error';
  } else if (err.name === 'PrismaClientKnownRequestError') {
    statusCode = 400;
    message = 'Database error';
    
    // Handle specific Prisma errors
    const prismaError = err as any;
    if (prismaError.code === 'P2002') {
      message = 'Duplicate entry - this record already exists';
    } else if (prismaError.code === 'P2025') {
      statusCode = 404;
      message = 'Record not found';
    }
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
  }

  if (config.nodeEnv === 'development' || statusCode >= 500) {
    console.error('Error:', {
      message: err.message,
      name: err.name,
      path: req.originalUrl,
      method: req.method,
      stack: err.stack,
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    errors,
    ...(code ? { code } : {}),
    ...(details ? { details } : {}),
    ...(config.nodeEnv === 'development' && { stack: err.stack }),
  });
};
