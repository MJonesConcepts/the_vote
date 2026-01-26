import { Request, Response, NextFunction } from "express";
import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import { ApiResponse, AppError } from "../utils/helpers.js";
import config from "../config/index.js";

cloudinary.config({
  cloud_name: config.cloudinary.cloudName,
  api_key: config.cloudinary.apiKey,
  api_secret: config.cloudinary.apiSecret,
});

const storage = multer.memoryStorage();

const MAX_FLOOR_UPLOAD_BYTES = 1024 * 1024 * 1024; // 1GB

const makeUpload = (type: "image" | "video" | "mixed") =>
  multer({
    storage,
    limits: { fileSize: MAX_FLOOR_UPLOAD_BYTES },
    fileFilter: (req, file, cb) => {
      const isImage = file.mimetype.startsWith("image/");
      const isVideo = file.mimetype.startsWith("video/");
      const allowed =
        type === "mixed" ? isImage || isVideo : type === "image" ? isImage : isVideo;
      if (!allowed) {
        cb(new AppError("Invalid file type", 400) as any);
        return;
      }
      cb(null, true);
    },
  });

const uploadToCloudinary = (
  file: Express.Multer.File,
  folder: string,
  resourceType: "image" | "video" | "auto"
) =>
  new Promise<{ url: string; mediaType: string }>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
        public_id: `floor_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(error || new Error("Upload failed"));
          return;
        }
        resolve({ url: result.secure_url, mediaType: file.mimetype });
      }
    );

    uploadStream.end(file.buffer);
  });

export const channelAvatarUpload = makeUpload("image").single("file");
export const videoUpload = makeUpload("video").single("file");
export const thumbnailUpload = makeUpload("image").single("file");

export async function uploadChannelAvatar(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) throw new AppError("No file uploaded", 400);
    const upload = await uploadToCloudinary(req.file, "the-vote/floor/channels", "image");
    res.json(ApiResponse.success(upload, "Avatar uploaded"));
  } catch (error) {
    next(error);
  }
}

export async function uploadVideoMedia(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) throw new AppError("No file uploaded", 400);
    const upload = await uploadToCloudinary(req.file, "the-vote/floor/videos", "video");
    res.json(ApiResponse.success(upload, "Video uploaded"));
  } catch (error) {
    next(error);
  }
}

export async function uploadVideoThumbnail(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) throw new AppError("No file uploaded", 400);
    const upload = await uploadToCloudinary(req.file, "the-vote/floor/thumbnails", "image");
    res.json(ApiResponse.success(upload, "Thumbnail uploaded"));
  } catch (error) {
    next(error);
  }
}
