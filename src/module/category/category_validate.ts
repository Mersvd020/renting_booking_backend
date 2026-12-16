import z from "zod";

export const listCategorySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "DESC" ? "DESC" : "ASC")),
  }),
};

export type ListCategoryQuery = z.infer<typeof listCategorySchema.query>;
