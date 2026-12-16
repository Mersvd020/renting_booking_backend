import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import type { ListAdminUsersQuery, UpdateAdminUserBody } from "./admin_validate.ts";

//logic

const serializeAdminUser = (u: {
  id: number;
  role: string;
  membershipDate: string | null;
  email: string;
  phoneNumber: string | null;
  emailVerified: boolean;
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
  profilePicture: string | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: u.id,
  role: u.role,
  membershipDate: u.membershipDate,
  email: u.email,
  phoneNumber: u.phoneNumber,
  emailVerified: u.emailVerified,
  fullName: u.fullName || [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || null,
  firstName: u.firstName,
  lastName: u.lastName,
  profilePicture: u.profilePicture,
  createdAt: u.createdAt,
  updatedAt: u.updatedAt,
});

const getAdminDashboard = async () => {
  const [totalUsers, totalHouses, totalBookings, ratingAgg] = await prisma.$transaction([
    prisma.user.count(),
    prisma.house.count(),
    prisma.booking.count(),
    prisma.house.aggregate({ _avg: { rate: true } }),
  ]);

  return {
    totalUsers,
    totalHouses,
    totalBookings,
    averageRating: Math.round((ratingAgg._avg.rate ?? 0) * 10) / 10,
  };
};

const listAdminUsers = async (q: ListAdminUsersQuery) => {
  const where: Prisma.UserWhereInput = {};
  if (q.email) where.email = { contains: q.email, mode: "insensitive" };
  if (q.role) where.role = q.role;
  if (q.membershipDate) where.membershipDate = { contains: q.membershipDate };
  if (q.search) {
    where.OR = [
      { email: { contains: q.search, mode: "insensitive" } },
      { phoneNumber: { contains: q.search, mode: "insensitive" } },
      { fullName: { contains: q.search, mode: "insensitive" } },
      { firstName: { contains: q.search, mode: "insensitive" } },
      { lastName: { contains: q.search, mode: "insensitive" } },
    ];
  }

  const SORT_MAP: Record<string, keyof Prisma.UserOrderByWithRelationInput> = {
    createdAt: "createdAt",
    created_at: "createdAt",
    email: "email",
    role: "role",
    fullName: "fullName",
  };
  const orderBy = {
    [SORT_MAP[q.sort] ?? "createdAt"]: q.order === "ASC" ? "asc" : "desc",
  } as Prisma.UserOrderByWithRelationInput;

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      orderBy,
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    data: users.map(serializeAdminUser),
    totalCount: total,
    currentPage: q.page,
    totalPages: Math.ceil(total / q.limit),
  };
};

const updateAdminUser = async (id: number, input: UpdateAdminUserBody) => {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

  const data: Prisma.UserUpdateInput = {};

  if (input.email !== undefined && input.email !== user.email) {
    const owner = await prisma.user.findUnique({ where: { email: input.email } });
    if (owner && owner.id !== id) {
      throw new AppError("Email is already registered", 409, "EMAIL_ALREADY_EXISTS");
    }
    data.email = input.email;
  }
  if (input.phoneNumber !== undefined && input.phoneNumber !== user.phoneNumber) {
    const owner = await prisma.user.findUnique({ where: { phoneNumber: input.phoneNumber } });
    if (owner && owner.id !== id) {
      throw new AppError("Phone number is already registered", 409, "PHONE_ALREADY_EXISTS");
    }
    data.phoneNumber = input.phoneNumber;
  }
  if (input.fullName !== undefined) data.fullName = input.fullName;
  if (input.firstName !== undefined) data.firstName = input.firstName;
  if (input.lastName !== undefined) data.lastName = input.lastName;
  if (input.emailVerified !== undefined) data.emailVerified = input.emailVerified;
  if (input.membershipDate !== undefined) data.membershipDate = input.membershipDate;
  if (input.profilePicture !== undefined) data.profilePicture = input.profilePicture;

  const updated = await prisma.user.update({ where: { id }, data });
  return serializeAdminUser(updated);
};

const promoteUserRole = async (id: number) => {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

  const nextRole = user.role === "buyer" ? "seller" : "admin";
  const updated = await prisma.user.update({
    where: { id },
    data: { role: nextRole },
  });
  return serializeAdminUser(updated);
};

const deleteAdminUser = async (id: number, actorId: number) => {
  if (id === actorId) {
    throw new AppError("You cannot delete your own account", 400, "CANNOT_DELETE_SELF");
  }
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

  await prisma.user.delete({ where: { id } });
  return { id };
};

//controller

const getAdminDashboardCtrl = async (_req: Request, res: Response) => {
  const data = await getAdminDashboard();
  sendSuccess(res, data);
};

const getAdminUsers = async (req: Request, res: Response) => {
  const q = res.locals.query as ListAdminUsersQuery;
  const data = await listAdminUsers(q);
  sendSuccess(res, data);
};

const editAdminUser = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const body = req.body as UpdateAdminUserBody;
  const data = await updateAdminUser(id, body);
  sendSuccess(res, data, { message: "User updated successfully" });
};

const promoteRole = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await promoteUserRole(id);
  sendSuccess(res, data, { message: "User role updated successfully" });
};

const removeAdminUser = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await deleteAdminUser(id, req.user!.userId);
  sendSuccess(res, data, { message: "User deleted successfully" });
};

export default {
  getAdminDashboardCtrl,
  getAdminUsers,
  editAdminUser,
  promoteRole,
  removeAdminUser,
};
