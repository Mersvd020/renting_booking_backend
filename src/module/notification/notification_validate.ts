import z from "zod";

export const listNotificationSchema = {
  params: z.object({ userId: z.coerce.number().int().positive() }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sort: z.enum(["createdAt", "created_at"]).optional().default("createdAt"),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
    isRead: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
  }),
};

export const notificationIdSchema = {
  params: z.object({ notificationId: z.coerce.number().int().positive() }),
};

export type ListNotificationQuery = z.infer<typeof listNotificationSchema.query>;
