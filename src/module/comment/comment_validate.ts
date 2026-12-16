import z from "zod";

const optionalNumber = z.preprocess(
  (v) => (v === null || v === "" ? undefined : v),
  z.coerce.number().optional()
);

export const createCommentSchema = {
  body: z.object({
    house_id: z.coerce.number().int().positive(),
    title: z.string().trim().min(1),
    caption: z.string().trim().min(1),
    rating: z.coerce.number().int().min(1).max(5).default(5),
    parent_comment_id: z.preprocess(
      (v) => (v === null || v === "" ? undefined : v),
      z.coerce.number().int().positive().optional()
    ),
  }),
};

export const listCommentsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sort: z.enum(["created_at", "createdAt", "rating"]).optional().default("created_at"),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
    house_id: optionalNumber,
    rating: optionalNumber,
  }),
};

export const sellerCommentsSchema = {
  params: z.object({ sellerId: z.coerce.number().int().positive() }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sort: z.string().trim().optional().default("created_at"),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
    rating: optionalNumber,
  }),
};

export const commentIdSchema = {
  params: z.object({ commentId: z.coerce.number().int().positive() }),
};

export type CreateCommentBody = z.infer<typeof createCommentSchema.body>;
export type ListCommentsQuery = z.infer<typeof listCommentsSchema.query>;
export type SellerCommentsQuery = z.infer<typeof sellerCommentsSchema.query>;
