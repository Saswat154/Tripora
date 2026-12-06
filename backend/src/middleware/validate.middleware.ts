import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { BadRequestError } from '../utils/errors';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          throw new BadRequestError('Validation failed', 'VALIDATION_ERROR', result.error.flatten());
        }
        req.body = result.data;
      }
      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          throw new BadRequestError(
            'Query validation failed',
            'VALIDATION_ERROR',
            result.error.flatten()
          );
        }
        req.query = result.data as Request['query'];
      }
      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          throw new BadRequestError(
            'Route parameter validation failed',
            'VALIDATION_ERROR',
            result.error.flatten()
          );
        }
        req.params = result.data as Request['params'];
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
