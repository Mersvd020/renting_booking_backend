import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import type { CreateBookingBody, ListBookingsQuery } from "./booking_validate.ts";

//logic

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const toDateString = (d: Date) => d.toISOString().slice(0, 10);

const effectivePrice = (
  price: number,
  discount: { percentage: number; isActive: boolean; expiresAt: Date | null } | null
) => {
  if (!discount || !discount.isActive) return price;
  if (discount.expiresAt && discount.expiresAt < new Date()) return price;
  return Math.round(price - (price * discount.percentage) / 100);
};

const bookingInclude = {
  travelers: true,
  house: {
    select: {
      id: true,
      title: true,
      address: true,
      price: true,
      sellerId: true,
      photos: { orderBy: { sortOrder: "asc" as const }, take: 1, select: { url: true } },
    },
  },
} satisfies Prisma.BookingInclude;

type BookingWithRelations = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

const serializeBooking = (b: BookingWithRelations) => ({
  id: b.id,
  user_id: b.userId,
  houseId: b.houseId,
  reservedDates: [toDateString(b.checkIn), toDateString(b.checkOut)],
  traveler_details: b.travelers.map((t) => ({
    id: t.id,
    firstName: t.firstName,
    lastName: t.lastName,
    gender: t.gender ?? "",
    birthDate: t.birthDate,
    nationalId: t.nationalId,
  })),
  status: b.status,
  sharedEmail: b.sharedEmail,
  sharedMobile: b.sharedMobile,
  totalPrice: b.totalPrice,
  createdAt: b.createdAt,
  updatedAt: b.updatedAt,
  created_at: b.createdAt,
  updated_at: b.updatedAt,
  house: {
    id: b.house.id,
    title: b.house.title,
    address: b.house.address,
    price: b.house.price,
    photos: b.house.photos.map((p) => p.url),
    sellerId: b.house.sellerId,
  },
});

const createBooking = async (userId: number, input: CreateBookingBody) => {
  const house = await prisma.house.findUnique({
    where: { id: input.houseId },
    include: { discount: true },
  });
  if (!house) throw new AppError("House not found", 404, "HOUSE_NOT_FOUND");

  const [checkInStr, checkOutStr] = input.reservedDates;
  const checkIn = new Date(checkInStr);
  const checkOut = new Date(checkOutStr);

  const conflict = await prisma.booking.findFirst({
    where: {
      houseId: house.id,
      status: { in: ["pending", "confirmed"] },
      checkIn: { lt: checkOut },
      checkOut: { gt: checkIn },
    },
    select: { id: true },
  });
  if (conflict) {
    throw new AppError("House is not available for selected dates", 409, "HOUSE_UNAVAILABLE");
  }

  const nights = Math.max(1, Math.ceil((checkOut.getTime() - checkIn.getTime()) / MS_PER_DAY));
  const totalPrice = effectivePrice(house.price, house.discount) * nights;

  const booking = await prisma.booking.create({
    data: {
      userId,
      houseId: house.id,
      checkIn,
      checkOut,
      status: "pending",
      sharedEmail: input.sharedEmail,
      sharedMobile: input.sharedMobile,
      totalPrice,
      travelers: {
        create: input.traveler_details.map((t) => ({
          firstName: t.firstName,
          lastName: t.lastName,
          gender: t.gender ?? null,
          birthDate: t.birthDate,
          nationalId: t.nationalId,
        })),
      },
    },
    include: bookingInclude,
  });

  return serializeBooking(booking);
};

const bookingScopeWhere = (actor: { userId: number; role: string }): Prisma.BookingWhereInput => {
  if (actor.role === "admin") return {};
  if (actor.role === "seller") {
    return {
      OR: [{ userId: actor.userId }, { house: { sellerId: actor.userId } }],
    };
  }
  return { userId: actor.userId };
};

const listBookings = async (
  actor: { userId: number; role: string },
  q: ListBookingsQuery
) => {
  const where: Prisma.BookingWhereInput = {
    AND: [bookingScopeWhere(actor)],
  };
  const conditions = where.AND as Prisma.BookingWhereInput[];

  if (q.status) conditions.push({ status: q.status });
  if (q.search) {
    conditions.push({
      OR: [
        { sharedEmail: { contains: q.search, mode: "insensitive" } },
        { sharedMobile: { contains: q.search, mode: "insensitive" } },
        { house: { title: { contains: q.search, mode: "insensitive" } } },
      ],
    });
  }
  if (q.startDate && q.endDate) {
    conditions.push({
      checkIn: { gte: new Date(q.startDate), lte: new Date(q.endDate) },
    });
  } else if (q.startDate) {
    conditions.push({ checkIn: { gte: new Date(q.startDate) } });
  } else if (q.endDate) {
    conditions.push({ checkOut: { lte: new Date(q.endDate) } });
  }

  const SORT_MAP: Record<string, keyof Prisma.BookingOrderByWithRelationInput> = {
    created_at: "createdAt",
    createdAt: "createdAt",
    updated_at: "updatedAt",
    updatedAt: "updatedAt",
    checkIn: "checkIn",
    totalPrice: "totalPrice",
  };
  const orderBy = {
    [SORT_MAP[q.sort] ?? "createdAt"]: q.order === "ASC" ? "asc" : "desc",
  } as Prisma.BookingOrderByWithRelationInput;

  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      orderBy,
      include: bookingInclude,
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.booking.count({ where }),
  ]);

  return {
    data: bookings.map(serializeBooking),
    totalCount: total,
    currentPage: q.page,
    totalPages: Math.ceil(total / q.limit),
  };
};

const getBookingForActor = async (
  id: number,
  actor: { userId: number; role: string }
) => {
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: bookingInclude,
  });
  if (!booking) throw new AppError("Booking not found", 404, "BOOKING_NOT_FOUND");

  const allowed =
    actor.role === "admin" ||
    booking.userId === actor.userId ||
    booking.house.sellerId === actor.userId;
  if (!allowed) throw new AppError("you dont have premission", 403, "FORBIDDEN");

  return booking;
};

const deleteBooking = async (id: number, actor: { userId: number; role: string }) => {
  await getBookingForActor(id, actor);
  await prisma.booking.delete({ where: { id } });
  return { id };
};

const continueBooking = async (id: number, actor: { userId: number; role: string }) => {
  const booking = await getBookingForActor(id, actor);
  if (booking.status !== "pending") {
    throw new AppError("Booking cannot be confirmed in its current status", 400, "INVALID_STATUS_CHANGE");
  }

  const updated = await prisma.booking.update({
    where: { id },
    data: { status: "confirmed" },
  });
  return { id: updated.id, status: updated.status };
};

const cancelBooking = async (id: number, actor: { userId: number; role: string }) => {
  const booking = await getBookingForActor(id, actor);
  if (!["pending", "confirmed"].includes(booking.status)) {
    throw new AppError("Booking cannot be cancelled in its current status", 400, "INVALID_STATUS_CHANGE");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const b = await tx.booking.update({ where: { id }, data: { status: "cancelled" } });
    await tx.payment.updateMany({
      where: { bookingId: id, status: "pending" },
      data: { status: "failed" },
    });
    return b;
  });

  return { id: updated.id, status: updated.status };
};

//controller

const postBooking = async (req: Request, res: Response) => {
  const body = req.body as CreateBookingBody;
  const data = await createBooking(req.user!.userId, body);
  sendSuccess(res, data, { statusCode: 201, message: "Booking created successfully" });
};

const getAllBookings = async (req: Request, res: Response) => {
  const q = res.locals.query as ListBookingsQuery;
  const data = await listBookings(req.user!, q);
  sendSuccess(res, data);
};

const getBookingById = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const booking = await getBookingForActor(id, req.user!);
  sendSuccess(res, serializeBooking(booking));
};

const removeBooking = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await deleteBooking(id, req.user!);
  sendSuccess(res, data, { message: "Booking deleted successfully" });
};

const confirmBooking = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await continueBooking(id, req.user!);
  sendSuccess(res, data, { message: "Booking confirmed successfully" });
};

const cancelBookingCtrl = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await cancelBooking(id, req.user!);
  sendSuccess(res, data, { message: "Booking cancelled successfully" });
};

export default {
  postBooking,
  getAllBookings,
  getBookingById,
  removeBooking,
  confirmBooking,
  cancelBookingCtrl,
};
