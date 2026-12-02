import { z } from "zod";

const baseUpdateConfigSchema = z.object({
  value: z.string().trim().min(1).max(50).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  expected_updated_at: z.string().datetime().optional(),
});

export const updateConfigSchema = baseUpdateConfigSchema.refine(
  (data) => data.value !== undefined || data.description !== undefined,
  {
    message: "At least one field must be provided",
  }
);

export const keyParamSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{2,79}$/),
});

export const updateConfigWithKeySchema = baseUpdateConfigSchema
  .extend({
    key: z.string().regex(/^[a-z][a-z0-9_]{2,79}$/),
  })
  .refine(
    (data) => data.value !== undefined || data.description !== undefined,
    {
      message: "At least one field must be provided",
    }
  );

export type UpdateConfigInput = z.infer<typeof updateConfigSchema>;
export type KeyParamInput = z.infer<typeof keyParamSchema>;
export type UpdateConfigWithKeyInput = z.infer<typeof updateConfigWithKeySchema>;
