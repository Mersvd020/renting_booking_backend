import z from "zod";

const emailField = z.string().trim().toLowerCase().email({ message: "invalid email" });

const phoneField = z
  .string()
  .trim()
  .min(11)
  .transform((phone) => phone.replace(/^\+98/, "0"))
  .refine((phone) => /^09\d{9}$/.test(phone), { message: "invalid phone number" });

// ───────────── auth ─────────────

export const LoginRequestSchema = {
  body: z.object({
    email: emailField,
    password: z.string().min(1, { message: "password is required" }),
  }),
};

export const registerSchema = {
  body: z.object({
    email: emailField,
  }),
};

export const verifyEmailSchema = {
  body: z.object({
    tempUserId: z.coerce.number().int().positive(),
    verificationCode: z.string().trim().min(4).max(10),
  }),
};

export const completeRegistrationSchema = {
  body: z.object({
    userId: z.coerce.number().int().positive(),
    phoneNumber: phoneField,
    password: z.string().min(6, { message: "password must be at least 6 characters" }),
    passwordRepeat: z.string().optional(),
  }),
};

export const forgotRequestSchema = {
  body: z.object({
    email: emailField,
  }),
};

export const forgotVerifySchema = {
  body: z.object({
    email: emailField,
    code: z.string().trim().min(4).max(10),
  }),
};

export const forgotResetSchema = {
  body: z.object({
    email: emailField,
    password: z.string().min(6, { message: "password must be at least 6 characters" }),
    passwordRepeat: z.string().optional(),
  }),
};

export const refreshSchema = {
  body: z
    .object({
      refreshToken: z.string().min(1).optional(),
    })
    .optional(),
};

// ───────────── users ─────────────

const userIdParams = z.object({ id: z.coerce.number().int().positive() });

export const userIdSchema = {
  params: userIdParams,
};

export const updateProfileSchema = {
  params: userIdParams,
  body: z.object({
    email: emailField.optional(),
    phone: phoneField.optional(),
    phoneNumber: phoneField.optional(),
    firstName: z.string().trim().min(1).optional(),
    lastName: z.string().trim().min(1).optional(),
    fullName: z.string().trim().min(1).optional(),
    address: z.string().trim().optional(),
    buyingHistory: z.unknown().optional(),
    sellingHistory: z.unknown().optional(),
  }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6, { message: "password must be at least 6 characters" }),
    repeatNewPassword: z.string().optional(),
  }),
};

export type LoginRequestInput = z.infer<typeof LoginRequestSchema.body>;
export type RegisterInput = z.infer<typeof registerSchema.body>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema.body>;
export type CompleteRegistrationInput = z.infer<typeof completeRegistrationSchema.body>;
export type ForgotRequestInput = z.infer<typeof forgotRequestSchema.body>;
export type ForgotVerifyInput = z.infer<typeof forgotVerifySchema.body>;
export type ForgotResetInput = z.infer<typeof forgotResetSchema.body>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema.body>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema.body>;
