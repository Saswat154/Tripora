import { v2 as cloudinary } from 'cloudinary';
import { env } from './env';

export function isCloudinaryConfigured(): boolean {
  return (
    env.CLOUDINARY_CLOUD_NAME !== 'demo' &&
    env.CLOUDINARY_API_KEY !== 'demo' &&
    env.CLOUDINARY_API_SECRET !== 'demo'
  );
}

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

export { cloudinary };
