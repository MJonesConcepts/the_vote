import { Request, Response, NextFunction } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { ApiResponse, AppError } from '../utils/helpers.js';
import prisma from '../config/database.js';
import config from '../config/index.js';


// Configure Cloudinary
cloudinary.config({
  cloud_name: config.cloudinary.cloudName,
  api_key: config.cloudinary.apiKey,
  api_secret: config.cloudinary.apiSecret,
});

// Configure multer for memory storage
const storage = multer.memoryStorage();
export const upload = multer({
  storage,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB limit (banners can be large)
  },
  fileFilter: (req, file, cb) => {
    // Accept images only
    if (!file.mimetype.startsWith('image/')) {
      cb(new AppError('Only image files are allowed', 400) as any);
      return;
    }
    cb(null, true);
  },
});

/**
 * Upload avatar
 * POST /api/v1/users/avatar
 */
export async function uploadAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.file) {
      throw new AppError('No file uploaded', 400);
    }

    const userId = req.user!.userId;

    // Upload to Cloudinary
    const result = await new Promise<any>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: 'iswi/avatars',
          public_id: `avatar_${userId}_${Date.now()}`,
          transformation: [
            { width: 400, height: 400, crop: 'fill', gravity: 'face' },
            { quality: 'auto:good' },
          ],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );

      uploadStream.end(req.file!.buffer);
    });

    // Update user avatar in database
    const user = await prisma.user.update({
      where: { id: userId },
      data: { avatar: result.secure_url },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        avatar: true,
        coverImage: true,
        bio: true,
        location: true,
        website: true,
        isVerified: true,
        isPrivate: true,
        createdAt: true,
      },
    });

    res.json(ApiResponse.success(user, 'Avatar uploaded successfully'));
  } catch (error) {
    next(error);
  }
}

/**
 * Upload cover image
 * POST /api/v1/users/profile/cover
 */
export async function uploadCoverImage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.file) {
      throw new AppError('No file uploaded', 400);
    }

    const userId = req.user!.userId;

    const result = await new Promise<any>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: 'iswi/covers',
          public_id: `cover_${userId}_${Date.now()}`,
          transformation: [
            { width: 1600, height: 900, crop: 'fill', gravity: 'auto' },
            { quality: 'auto:good' },
          ],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );

      uploadStream.end(req.file!.buffer);
    });

    const user = await prisma.user.update({
      where: { id: userId },
      data: { coverImage: result.secure_url },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        avatar: true,
        coverImage: true,
        bio: true,
        location: true,
        website: true,
        isVerified: true,
        isPrivate: true,
        createdAt: true,
      },
    });

    res.json(ApiResponse.success(user, 'Cover image uploaded successfully'));
  } catch (error) {
    next(error);
  }
}

/**
 * Remove avatar
 * DELETE /api/v1/users/avatar
 */
export async function removeAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;

    // Update user to remove avatar
    const user = await prisma.user.update({
      where: { id: userId },
      data: { avatar: null },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        avatar: true,
        coverImage: true,
        bio: true,
        location: true,
        website: true,
        isVerified: true,
        isPrivate: true,
        createdAt: true,
      },
    });

    res.json(ApiResponse.success(user, 'Avatar removed successfully'));
  } catch (error) {
    next(error);
  }
}
