import z from "zod";

export const createPaymentSchema = {
  body: z.object({
    amount: z.coerce.number().int().min(0).default(0),
    description: z.string().trim().optional().default(""),
    callbackUrl: z.string().trim().optional().default(""),
    bookingId: z.coerce.number().int().positive(),
  }),
};

export const listPaymentsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sort: z
      .enum(["createdAt", "created_at", "amount", "status"])
      .optional()
      .default("createdAt"),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
    status: z.enum(["pending", "completed", "failed", "refunded"]).optional(),
  }),
};

export const paymentCallbackSchema = {
  query: z.object({
    Authority: z.string().trim().min(1),
    Status: z.string().trim().min(1),
  }),
};

export type CreatePaymentBody = z.infer<typeof createPaymentSchema.body>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsSchema.query>;
export type PaymentCallbackQuery = z.infer<typeof paymentCallbackSchema.query>;
