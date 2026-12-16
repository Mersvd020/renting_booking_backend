import z from "zod";

export const listAdminUsersSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sort: z
      .enum(["createdAt", "created_at", "email", "role", "fullName"])
      .optional()
      .default("createdAt"),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
    email: z.string().trim().optional(),
    role: z.enum(["buyer", "seller", "admin"]).optional(),
    membershipDate: z.string().trim().optional(),
    search: z.string().trim().optional(),
  }),
};

export const adminUserIdSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
};

export const updateAdminUserSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
  body: z.object({
    email: z.string().trim().toLowerCase().email().optional(),
    fullName: z.string().trim().min(1).optional(),
    firstName: z.string().trim().min(1).optional(),
    lastName: z.string().trim().min(1).optional(),
    phoneNumber: z.string().trim().min(3).optional(),
    emailVerified: z.boolean().optional(),
    membershipDate: z.string().nullable().optional(),
    profilePicture: z.string().nullable().optional(),
  }),
};

export type ListAdminUsersQuery = z.infer<typeof listAdminUsersSchema.query>;
export type UpdateAdminUserBody = z.infer<typeof updateAdminUserSchema.body>;
