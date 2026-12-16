import z from "zod";

export const listLocationSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "DESC" ? "DESC" : "ASC")),
    search: z.string().trim().min(1).optional(),
  }),
};

export const locationIdSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
};

export type ListLocationQuery = z.infer<typeof listLocationSchema.query>;
