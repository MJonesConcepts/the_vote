import { Request, Response, NextFunction } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { ApiResponse, AppError } from '../utils/helpers.js';
import config from '../config/index.js';

// Configure Cloudinary
cloudinary.config({
  cloud_name: config.cloudinary.cloudName,
  api_key: config.cloudinary.apiKey,
  api_secret: config.cloudinary.apiSecret,
});

const storage = multer.memoryStorage();

export const memoUpload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB per file
  },
  fileFilter: (req, file, cb) => {
    const allowed =
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('video/') ||
      file.mimetype.startsWith('audio/');
    if (!allowed) {
      cb(new AppError('Only image, video, or audio files are allowed', 400) as any);
      return;
    }
    cb(null, true);
  },
});

const uploadToCloudinary = (file: Express.Multer.File) =>
  new Promise<{ url: string; mediaType: string }>((resolve, reject) => {
    const resourceType = file.mimetype.startsWith('audio/') ? 'video' : 'auto';
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: 'the-vote/memos',
        resource_type: resourceType,
        public_id: `memo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(error || new Error('Upload failed'));
          return;
        }
        resolve({ url: result.secure_url, mediaType: file.mimetype });
      }
    );

    uploadStream.end(file.buffer);
  });

export async function uploadMemoMedia(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (!files.length) {
      throw new AppError('No files uploaded', 400);
    }

    const uploads = await Promise.all(files.map(uploadToCloudinary));
    const mediaUrls = uploads.map((u) => u.url);
    const mediaTypes = uploads.map((u) => u.mediaType);

    res.json(ApiResponse.success({ mediaUrls, mediaTypes }, 'Media uploaded successfully'));
  } catch (error) {
    next(error);
  }
}
