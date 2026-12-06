import { z } from 'zod';
import { CouponModel, DiscountType } from './coupon.model';
import { BadRequestError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';

export const createCouponSchema = z.object({
  code: z.string().min(3).max(32),
  description: z.string().max(300).optional(),
  vendorId: z.string().optional(),
  discountType: z.nativeEnum(DiscountType),
  discountValue: z.number().int().min(1),
  maxDiscountPaise: z.number().int().min(0).optional(),
  minOrderPaise: z.number().int().min(0).default(0),
  usageLimit: z.number().int().min(1).optional(),
  validFrom: z.coerce.date(),
  validUntil: z.coerce.date(),
  isActive: z.boolean().default(true),
});

export const updateCouponSchema = createCouponSchema.partial();

export class CouponService {
  async create(userId: string, vendorId: string | undefined, isAdmin: boolean, payload: z.infer<typeof createCouponSchema>) {
    const targetVendorId = isAdmin ? payload.vendorId : vendorId;
    return CouponModel.create({
      ...payload,
      code: payload.code.toUpperCase().trim(),
      vendorId: targetVendorId || undefined,
      createdBy: userId,
    });
  }

  async list(scope: { vendorId?: string; isAdmin: boolean }, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (!scope.isAdmin && scope.vendorId) {
      filter.vendorId = scope.vendorId;
    } else if (query.vendorId) {
      filter.vendorId = query.vendorId;
    }

    const [items, total] = await Promise.all([
      CouponModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      CouponModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async validateAndComputeDiscount(params: {
    code: string;
    vendorId: string;
    grossSubtotalPaise: number;
  }): Promise<{ couponId: string; code: string; discountPaise: number }> {
    const coupon = await CouponModel.findOne({
      code: params.code.toUpperCase().trim(),
      isActive: true,
    });

    if (!coupon) throw new BadRequestError('Invalid or inactive coupon code');

    const now = new Date();
    if (now < coupon.validFrom || now > coupon.validUntil) {
      throw new BadRequestError('Coupon has expired or is not yet active');
    }

    if (coupon.vendorId && coupon.vendorId.toString() !== params.vendorId) {
      throw new BadRequestError('Coupon is not valid for this travel operator');
    }

    if (coupon.usageLimit !== undefined && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestError('Coupon usage limit has been reached');
    }

    if (params.grossSubtotalPaise < coupon.minOrderPaise) {
      throw new BadRequestError(
        `Minimum order of ₹${(coupon.minOrderPaise / 100).toFixed(0)} required for this coupon`
      );
    }

    let discountPaise = 0;
    if (coupon.discountType === DiscountType.PERCENTAGE) {
      discountPaise = Math.floor((params.grossSubtotalPaise * coupon.discountValue) / 10000);
      if (coupon.maxDiscountPaise !== undefined) {
        discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
      }
    } else {
      discountPaise = Math.min(coupon.discountValue, params.grossSubtotalPaise);
    }

    return {
      couponId: coupon._id.toString(),
      code: coupon.code,
      discountPaise,
    };
  }

  async update(couponId: string, payload: Record<string, unknown>) {
    const updated = await CouponModel.findByIdAndUpdate(couponId, { $set: payload }, { new: true });
    if (!updated) throw new NotFoundError('Coupon not found');
    return updated;
  }

  async getById(couponId: string) {
    const coupon = await CouponModel.findById(couponId);
    if (!coupon) throw new NotFoundError('Coupon not found');
    return coupon;
  }
}

export const couponService = new CouponService();
