import z from "zod";

export const listBlogSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(6),
    sort: z.enum(["created_at", "createdAt", "updated_at", "title"]).optional().default("created_at"),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
  }),
};

export const blogIdSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
};

export type ListBlogQuery = z.infer<typeof listBlogSchema.query>;
