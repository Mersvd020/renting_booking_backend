import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import bcryptUtil from "../../util/bcrypt.util.ts";
import { getAvatarUrl, deleteAvatarFile } from "../../util/file.util.ts";
import type { UpdateProfileInput, ChangePasswordInput } from "./user_validate.ts";

//logic

const computeAdditionalPercentage = (u: {
  email: string | null;
  phoneNumber: string | null;
  firstName: string | null;
  lastName: string | null;
  profilePicture: string | null;
  address: string | null;
}) => {
  const fields = [u.email, u.phoneNumber, u.firstName, u.lastName, u.profilePicture, u.address];
  const filled = fields.filter((v) => typeof v === "string" && v.trim().length > 0).length;
  return Math.round((filled / fields.length) * 100);
};

const serializeProfile = (u: {
  id: number;
  email: string;
  phoneNumber: string | null;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  profilePicture: string | null;
  address: string | null;
  role: string;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: u.id,
  email: u.email,
  phoneNumber: u.phoneNumber,
  firstName: u.firstName,
  lastName: u.lastName,
  fullName: u.fullName || [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || null,
  profilePicture: u.profilePicture,
  address: u.address,
  role: u.role,
  additionalPercentage: computeAdditionalPercentage(u),
  createdAt: u.createdAt,
  updatedAt: u.updatedAt,
});

const getUserProfile = async (userId: number) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  return serializeProfile(user);
};

const updateUserProfile = async (
  targetId: number,
  actor: { userId: number; role: string },
  input: UpdateProfileInput
) => {
  if (actor.userId !== targetId && actor.role !== "admin") {
    throw new AppError("you dont have premission", 403, "FORBIDDEN");
  }

  const user = await prisma.user.findUnique({ where: { id: targetId } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

  const data: Prisma.UserUpdateInput = {};

  if (input.email !== undefined && input.email !== user.email) {
    const owner = await prisma.user.findUnique({ where: { email: input.email } });
    if (owner && owner.id !== targetId) {
      throw new AppError("Email is already registered", 409, "EMAIL_ALREADY_EXISTS");
    }
    data.email = input.email;
  }

  const phone = input.phone ?? input.phoneNumber;
  if (phone !== undefined && phone !== user.phoneNumber) {
    const owner = await prisma.user.findUnique({ where: { phoneNumber: phone } });
    if (owner && owner.id !== targetId) {
      throw new AppError("Phone number is already registered", 409, "PHONE_ALREADY_EXISTS");
    }
    data.phoneNumber = phone;
  }

  if (input.firstName !== undefined) data.firstName = input.firstName;
  if (input.lastName !== undefined) data.lastName = input.lastName;
  if (input.fullName !== undefined) data.fullName = input.fullName;
  if (input.address !== undefined) data.address = input.address;
  if (input.buyingHistory !== undefined)
    data.buyingHistory = input.buyingHistory as Prisma.InputJsonValue;
  if (input.sellingHistory !== undefined)
    data.sellingHistory = input.sellingHistory as Prisma.InputJsonValue;

  const updated = await prisma.user.update({ where: { id: targetId }, data });
  return serializeProfile(updated);
};

const changePassword = async (
  userId: number,
  input: ChangePasswordInput
) => {
  const { currentPassword, newPassword, repeatNewPassword } = input;

  if (repeatNewPassword !== undefined && repeatNewPassword !== newPassword) {
    throw new AppError("Passwords do not match", 400, "PASSWORD_MISMATCH");
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.passwordHash) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  const valid = await bcryptUtil.compare_Password(currentPassword, user.passwordHash);
  if (!valid) throw new AppError("Current password is incorrect", 400, "INVALID_PASSWORD");

  const passwordHash = await bcryptUtil.hash_Password(newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.deleteMany({ where: { userId } }),
  ]);

  return { changed: true };
};

const uploadProfilePicture = async (userId: number, file: Express.Multer.File) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

  const url = getAvatarUrl(file);
  await prisma.user.update({ where: { id: userId }, data: { profilePicture: url } });

  if (user.profilePicture?.startsWith("/uploads/avatar/")) {
    await deleteAvatarFile(user.profilePicture);
  }

  return { avatarUrl: url, profilePicture: url };
};

//controller

const getUserById = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await getUserProfile(id);
  sendSuccess(res, data);
};

const Update_Profile = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const body = req.body as UpdateProfileInput;
  const data = await updateUserProfile(id, req.user!, body);
  sendSuccess(res, data, { message: "Profile updated successfully" });
};

const Change_Password = async (req: Request, res: Response) => {
  const body = req.body as ChangePasswordInput;
  const data = await changePassword(req.user!.userId, body);
  sendSuccess(res, data, { message: "Password changed successfully" });
};

const Upload_Picture = async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError("picture file is required", 400, "FILE_REQUIRED");
  }
  const data = await uploadProfilePicture(req.user!.userId, req.file);
  sendSuccess(res, data, { message: "Profile picture uploaded successfully" });
};

export default {
  getUserById,
  Update_Profile,
  Change_Password,
  Upload_Picture,
};
