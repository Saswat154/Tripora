import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { uploadService } from './upload.service';
import { BadRequestError } from '../../utils/errors';

export class UploadController {
  uploadSingle = asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) {
      throw new BadRequestError('No file uploaded');
    }
    const folder = typeof req.body.folder === 'string' ? req.body.folder : 'tripora';
    const result = await uploadService.uploadImageBuffer(
      req.file.buffer,
      folder,
      req.file.mimetype
    );
    res.status(201).json({ success: true, data: result });
  });
}

export const uploadController = new UploadController();
