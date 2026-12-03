import { z } from "zod";
import { BUSINESS_STATUS } from "../constants/enums.constants";
import { businessCreateInputSchema } from "../generated/business-contract";

export const createBusinessSchema = businessCreateInputSchema;

export const updateBusinessSchema = createBusinessSchema.partial();

export const adminUpdateBusinessSchema = z.object({
  owner_id: z.string().uuid().nullable().optional(),
  validated: z.boolean().optional(),
  status: z.enum(BUSINESS_STATUS).optional(),
});

export const businessIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const businessCategorySchema = z.object({
  category_id: z.number().int().positive(),
});

export const businessModerationSchema = z.object({
  message: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().max(500).optional()
  ),
});

export const businessRejectSchema = z.object({
  message: z.string().trim().min(1).max(500),
});

export const businessReviewQuerySchema = z.object({
  status: z.enum(BUSINESS_STATUS).optional(),
});

export const businessBatchSchema = z.object({
  ids: z.string().transform((value, ctx) => {
    const ids = [
      ...new Set(
        value
          .split(",")
          .map((item) => Number(item.trim()))
          .filter((item) => Number.isInteger(item) && item > 0)
      ),
    ];

    if (ids.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "ids query param must contain positive integers",
      });
    }

    return ids;
  }),
});

export type BusinessModerationInput = z.infer<typeof businessModerationSchema>;
export type BusinessRejectInput = z.infer<typeof businessRejectSchema>;
export type BusinessCategoryInput = z.infer<typeof businessCategorySchema>;
export type BusinessCreateInput = z.infer<typeof createBusinessSchema>;
export type BusinessUpdateInput = z.infer<typeof updateBusinessSchema>;
export type AdminBusinessUpdateInput = z.infer<typeof adminUpdateBusinessSchema>;
export type BusinessIdInput = z.infer<typeof businessIdSchema>;
export type BusinessBatchInput = z.infer<typeof businessBatchSchema>;
