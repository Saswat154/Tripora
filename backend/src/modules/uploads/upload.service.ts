import { cloudinary, isCloudinaryConfigured } from '../../config/cloudinary';
import { BadRequestError } from '../../utils/errors';

export class UploadService {
  async uploadImageBuffer(buffer: Buffer, folder = 'tripora', mimeType = 'image/jpeg') {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestError('Empty file buffer');
    }

    if (!isCloudinaryConfigured()) {
      // Return a safe data URI or deterministic placeholder in local dev when Cloudinary keys are unset
      const base64 = buffer.toString('base64');
      return {
        url: `data:${mimeType};base64,${base64.slice(0, 2048)}`,
        publicId: `local-${Date.now()}`,
        provider: 'local-fallback',
      };
    }

    return new Promise<{ url: string; publicId: string; provider: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'auto',
        },
        (error, result) => {
          if (error || !result) {
            reject(error ?? new Error('Cloudinary upload failed'));
            return;
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            provider: 'cloudinary',
          });
        }
      );
      stream.end(buffer);
    });
  }
}

export const uploadService = new UploadService();
