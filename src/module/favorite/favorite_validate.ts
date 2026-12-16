import z from "zod";

const optionalNumber = z.preprocess(
  (v) => (v === null || v === "" ? undefined : v),
  z.coerce.number().optional()
);

export const createFavoriteSchema = {
  body: z.object({
    house_id: z.coerce.number().int().positive(),
    user_id: z.coerce.number().int().positive().optional(),
  }),
};

export const favoriteIdSchema = {
  params: z.object({ favoriteId: z.coerce.number().int().positive() }),
};

export const listUserFavoritesSchema = {
  params: z.object({ userId: z.coerce.number().int().positive() }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sort: z.string().trim().optional().default("createdAt"),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
    propertyType: z.string().trim().optional(),
    location: z.string().trim().optional(),
    minPrice: optionalNumber,
    maxPrice: optionalNumber,
  }),
};

export type CreateFavoriteBody = z.infer<typeof createFavoriteSchema.body>;
export type ListUserFavoritesQuery = z.infer<typeof listUserFavoritesSchema.query>;
