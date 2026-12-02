import { MediaType } from "../constants/enums.constants";

export const MAX_MEDIA_FILES = 6;
export const MAX_UPLOAD_TOTAL_SIZE = 60 * 1024 * 1024;

export const MEDIA_RULES: Record<
  MediaType,
  {
    mimeTypes: string[];
    maxSize: number;
    process: boolean;
  }
> = {
  image: {
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
    maxSize: 5 * 1024 * 1024, // Clients compress larger originals before uploading.
    process: true,
  },
  video: {
    mimeTypes: ["video/mp4"],
    maxSize: 50 * 1024 * 1024, // 50MB
    process: false,
  },
  file: {
    mimeTypes: ["application/pdf"],
    maxSize: 10 * 1024 * 1024, // 10MB
    process: false,
  },
};
