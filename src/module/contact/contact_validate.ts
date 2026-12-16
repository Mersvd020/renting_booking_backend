import z from "zod";

export const createContactSchema = {
  body: z.object({
    title: z.string().trim().min(1),
    message: z.string().trim().min(1),
  }),
};

export type CreateContactBody = z.infer<typeof createContactSchema.body>;
