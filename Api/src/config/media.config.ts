import { MediaType } from "../constants/enums.constants";
import { UPLOAD_POLICY } from "../generated/media-policy";
export { UPLOAD_POLICY } from "../generated/media-policy";

export const MAX_MEDIA_FILES = UPLOAD_POLICY.maxFiles;
export const MAX_UPLOAD_TOTAL_SIZE = UPLOAD_POLICY.maxTotalBytes;

export function maxMediaFilesFor(entityType: string): number {
  const contexts: Readonly<Record<string, { readonly maxFiles: number }>> = UPLOAD_POLICY.contexts;
  return contexts[entityType]?.maxFiles ?? MAX_MEDIA_FILES;
}

export const MEDIA_RULES: Record<
  MediaType,
  {
    mimeTypes: readonly string[];
    maxSize: number;
    process: boolean;
  }
> = {
  image: {
    mimeTypes: UPLOAD_POLICY.image.mimeTypes,
    maxSize: UPLOAD_POLICY.image.maxUploadBytes,
    process: true,
  },
  video: {
    mimeTypes: UPLOAD_POLICY.video.mimeTypes,
    maxSize: UPLOAD_POLICY.video.maxUploadBytes,
    process: false,
  },
  file: {
    mimeTypes: UPLOAD_POLICY.document.mimeTypes,
    maxSize: UPLOAD_POLICY.document.maxUploadBytes,
    process: false,
  },
};
