import z from "zod";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD");

export const createBookingSchema = {
  body: z.object({
    houseId: z.coerce.number().int().positive(),
    reservedDates: z
      .tuple([dateStr, dateStr])
      .refine(
        ([checkIn, checkOut]) =>
          !Number.isNaN(Date.parse(checkIn)) &&
          !Number.isNaN(Date.parse(checkOut)) &&
          new Date(checkOut) > new Date(checkIn),
        { message: "checkOut must be after checkIn" }
      ),
    traveler_details: z
      .array(
        z.object({
          firstName: z.string().trim().min(1),
          lastName: z.string().trim().min(1),
          gender: z.preprocess(
            (v) => (v === "" || v === null ? undefined : v),
            z.enum(["male", "female"]).optional()
          ),
          birthDate: z.string().trim().min(1),
          nationalId: z.string().trim().min(1),
        })
      )
      .min(1),
    sharedEmail: z.string().trim().email(),
    sharedMobile: z.string().trim().min(3),
  }),
};

export const listBookingsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sort: z
      .enum(["created_at", "createdAt", "updated_at", "updatedAt", "checkIn", "totalPrice"])
      .optional()
      .default("created_at"),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
    status: z.enum(["pending", "confirmed", "cancelled", "completed"]).optional(),
    search: z.string().trim().optional(),
    startDate: dateStr.optional(),
    endDate: dateStr.optional(),
  }),
};

export const bookingIdSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
};

export type CreateBookingBody = z.infer<typeof createBookingSchema.body>;
export type ListBookingsQuery = z.infer<typeof listBookingsSchema.query>;
