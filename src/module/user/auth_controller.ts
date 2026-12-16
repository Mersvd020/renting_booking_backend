import { prisma } from "../../util/prisma.util.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";

import {
  create_accessToken,
  create_refreshToken,
  hash_refreshToken,
  tokenExpiry,
} from "../../util/token.util.ts";
import { hashCode, generateCode } from "../../util/code.util.ts";
import { sendVerificationCode } from "../../util/mail.util.ts";
import bcryptUtil from "../../util/bcrypt.util.ts";

import type { jwtPayload, userRole } from "../../types/public_Types.ts";
import type {
  LoginRequestInput,
  RegisterInput,
  VerifyEmailInput,
  CompleteRegistrationInput,
  ForgotRequestInput,
  ForgotVerifyInput,
  ForgotResetInput,
} from "./user_validate.ts";

//logic

const CODE_TTL_MS = 10 * 60 * 1000;
const RESET_VERIFIED_TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const buildPayload = (user: {
  id: number;
  email: string;
  role: string;
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
  profilePicture: string | null;
  phoneNumber: string | null;
}): jwtPayload => ({
  id: user.id,
  email: user.email,
  role: user.role as userRole,
  name:
    user.fullName ||
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.email,
  profilePicture: user.profilePicture ?? null,
  phone: user.phoneNumber ?? "",
});

const publicUser = (user: Parameters<typeof buildPayload>[0]) => ({
  id: user.id,
  email: user.email,
  role: user.role,
  name: buildPayload(user).name,
  profilePicture: user.profilePicture ?? null,
  phone: user.phoneNumber ?? "",
});

const issueTokens = async (user: Parameters<typeof buildPayload>[0], res: Response) => {
  const accessToken = create_accessToken(buildPayload(user));
  const refreshToken = create_refreshToken();

  await prisma.refreshToken.upsert({
    where: { userId: user.id },
    update: { refreshToken: hash_refreshToken(refreshToken), expiresAt: tokenExpiry() },
    create: {
      userId: user.id,
      refreshToken: hash_refreshToken(refreshToken),
      expiresAt: tokenExpiry(),
    },
  });

  res.cookie("refreshToken", refreshToken, REFRESH_COOKIE_OPTIONS);
  return { accessToken, refreshToken };
};

const login = async (input: LoginRequestInput, res: Response) => {
  const { email, password } = input;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }
  if (!user.emailVerified) {
    throw new AppError("Email is not verified", 403, "EMAIL_NOT_VERIFIED");
  }

  const valid = await bcryptUtil.compare_Password(password, user.passwordHash);
  if (!valid) throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");

  const { accessToken } = await issueTokens(user, res);
  return { accessToken, user: publicUser(user) };
};

const register = async (input: RegisterInput) => {
  const { email } = input;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing?.passwordHash) {
    throw new AppError("Email is already registered", 409, "EMAIL_ALREADY_EXISTS");
  }

  const code = generateCode();
  const row = await prisma.verificationCode.upsert({
    where: { email_purpose: { email, purpose: "registration" } },
    update: {
      codeHash: hashCode(code),
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
      attempts: 0,
      verifiedAt: null,
    },
    create: {
      email,
      purpose: "registration",
      codeHash: hashCode(code),
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    },
  });

  await sendVerificationCode(email, code, "registration");

  return { tempUserId: row.id };
};

const verifyEmail = async (input: VerifyEmailInput) => {
  const { tempUserId, verificationCode } = input;

  const row = await prisma.verificationCode.findUnique({ where: { id: tempUserId } });
  if (!row || row.purpose !== "registration" || row.expiresAt < new Date()) {
    throw new AppError("verification code is expired or doesnt exists", 400, "EXPIRED_NOTFOUND");
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    throw new AppError("Excessive effort", 429, "EXESSIVE_EFFORT");
  }
  if (row.codeHash !== hashCode(verificationCode)) {
    await prisma.verificationCode.update({
      where: { id: row.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError("verification code isn't valid", 400, "OTP_INVALID");
  }

  const existing = await prisma.user.findUnique({ where: { email: row.email } });
  if (existing?.passwordHash) {
    throw new AppError("Email is already registered", 409, "EMAIL_ALREADY_EXISTS");
  }

  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: { emailVerified: true },
      })
    : await prisma.user.create({
        data: { email: row.email, emailVerified: true, role: "buyer" },
      });

  await prisma.verificationCode.deleteMany({ where: { id: row.id } });

  return { userId: user.id };
};

const completeRegistration = async (input: CompleteRegistrationInput) => {
  const { userId, phoneNumber, password, passwordRepeat } = input;

  if (passwordRepeat !== undefined && passwordRepeat !== password) {
    throw new AppError("Passwords do not match", 400, "PASSWORD_MISMATCH");
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (user.passwordHash) throw new AppError("Registration is already complete", 400, "ALREADY_COMPLETED");

  const phoneOwner = await prisma.user.findUnique({ where: { phoneNumber } });
  if (phoneOwner && phoneOwner.id !== userId) {
    throw new AppError("Phone number is already registered", 409, "PHONE_ALREADY_EXISTS");
  }

  const passwordHash = await bcryptUtil.hash_Password(password);
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { phoneNumber, passwordHash, emailVerified: true },
  });

  return { id: updated.id, email: updated.email };
};

const forgotPasswordRequest = async (input: ForgotRequestInput) => {
  const { email } = input;
  const user = await prisma.user.findUnique({ where: { email } });

  if (user) {
    const code = generateCode();
    await prisma.verificationCode.upsert({
      where: { email_purpose: { email, purpose: "reset_password" } },
      update: {
        codeHash: hashCode(code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
        attempts: 0,
        verifiedAt: null,
      },
      create: {
        email,
        purpose: "reset_password",
        codeHash: hashCode(code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    });
    await sendVerificationCode(email, code, "reset_password");
  }

  return { sent: true };
};

const forgotPasswordVerify = async (input: ForgotVerifyInput) => {
  const { email, code } = input;

  const row = await prisma.verificationCode.findUnique({
    where: { email_purpose: { email, purpose: "reset_password" } },
  });
  if (!row || row.expiresAt < new Date()) {
    throw new AppError("verification code is expired or doesnt exists", 400, "EXPIRED_NOTFOUND");
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    throw new AppError("Excessive effort", 429, "EXESSIVE_EFFORT");
  }
  if (row.codeHash !== hashCode(code)) {
    await prisma.verificationCode.update({
      where: { id: row.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError("verification code isn't valid", 400, "OTP_INVALID");
  }

  await prisma.verificationCode.update({
    where: { id: row.id },
    data: { verifiedAt: new Date() },
  });

  return { verified: true };
};

const forgotPasswordReset = async (input: ForgotResetInput) => {
  const { email, password, passwordRepeat } = input;

  if (passwordRepeat !== undefined && passwordRepeat !== password) {
    throw new AppError("Passwords do not match", 400, "PASSWORD_MISMATCH");
  }

  const row = await prisma.verificationCode.findUnique({
    where: { email_purpose: { email, purpose: "reset_password" } },
  });
  if (
    !row ||
    !row.verifiedAt ||
    row.verifiedAt.getTime() < Date.now() - RESET_VERIFIED_TTL_MS
  ) {
    throw new AppError("Reset code is not verified or expired", 400, "EXPIRED_NOTFOUND");
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

  const passwordHash = await bcryptUtil.hash_Password(password);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.verificationCode.deleteMany({ where: { id: row.id } }),
    prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
  ]);

  return { reset: true };
};

const refreshAccessToken = async (refreshToken: string) => {
  const hashed = hash_refreshToken(refreshToken);
  const rf = await prisma.refreshToken.findFirst({
    where: { refreshToken: hashed },
    include: { user: true },
  });

  if (!rf || rf.expiresAt.getTime() < Date.now()) {
    throw new AppError("refreshToken isn't valid or expired", 401, "REFRESHTOKEN_INVALID");
  }

  const newRefreshToken = create_refreshToken();
  const accessToken = create_accessToken(buildPayload(rf.user));

  await prisma.refreshToken.update({
    where: { userId: rf.userId },
    data: { refreshToken: hash_refreshToken(newRefreshToken), expiresAt: tokenExpiry() },
  });

  return { accessToken, refreshToken: newRefreshToken, user: publicUser(rf.user) };
};

//controller

const Login_Request = async (req: Request, res: Response) => {
  const body = req.body as LoginRequestInput;
  const data = await login(body, res);
  sendSuccess(res, data, { message: "Login done successfully" });
};

const Register_Request = async (req: Request, res: Response) => {
  const body = req.body as RegisterInput;
  const data = await register(body);
  sendSuccess(res, data, { statusCode: 201, message: "Verification code sent" });
};

const Verify_Email = async (req: Request, res: Response) => {
  const body = req.body as VerifyEmailInput;
  const data = await verifyEmail(body);
  sendSuccess(res, data, { message: "Email verified successfully" });
};

const Complete_Registration = async (req: Request, res: Response) => {
  const body = req.body as CompleteRegistrationInput;
  const data = await completeRegistration(body);
  sendSuccess(res, data, { statusCode: 201, message: "Registration completed successfully" });
};

const Forgot_Password_Request = async (req: Request, res: Response) => {
  const body = req.body as ForgotRequestInput;
  const data = await forgotPasswordRequest(body);
  sendSuccess(res, data, { message: "If the email exists, a reset code has been sent" });
};

const Forgot_Password_Verify = async (req: Request, res: Response) => {
  const body = req.body as ForgotVerifyInput;
  const data = await forgotPasswordVerify(body);
  sendSuccess(res, data, { message: "Code verified successfully" });
};

const Forgot_Password_Reset = async (req: Request, res: Response) => {
  const body = req.body as ForgotResetInput;
  const data = await forgotPasswordReset(body);
  sendSuccess(res, data, { message: "Password reset successfully" });
};

const Refresh = async (req: Request, res: Response) => {
  const tokenFromCookie = req.cookies?.refreshToken as string | undefined;
  const tokenFromBody = (req.body as { refreshToken?: string } | undefined)?.refreshToken;
  const refreshToken = tokenFromCookie || tokenFromBody;

  if (!refreshToken) {
    throw new AppError("Refresh token missing", 401, "REFRESHTOKEN_MISSING");
  }

  const { refreshToken: newRefresh, ...safeData } = await refreshAccessToken(refreshToken);
  res.cookie("refreshToken", newRefresh, REFRESH_COOKIE_OPTIONS);
  sendSuccess(res, safeData);
};

const Logout = async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  await prisma.refreshToken.deleteMany({ where: { userId } });
  res.clearCookie("refreshToken", { ...REFRESH_COOKIE_OPTIONS, maxAge: undefined });
  sendSuccess(res, {}, { message: "Logged out successfully" });
};

export default {
  Login_Request,
  Register_Request,
  Verify_Email,
  Complete_Registration,
  Forgot_Password_Request,
  Forgot_Password_Verify,
  Forgot_Password_Reset,
  Refresh,
  Logout,
};
