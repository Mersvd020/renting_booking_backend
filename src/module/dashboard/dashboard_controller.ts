import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess } from "../../middleware/response_hanlder.ts";

//logic

const bookingWhereForActor = (actor: {
  userId: number;
  role: string;
}): Prisma.BookingWhereInput => {
  if (actor.role === "admin") return {};
  if (actor.role === "seller") return { house: { sellerId: actor.userId } };
  return { userId: actor.userId };
};

const getSummary = async (actor: { userId: number; role: string }) => {
  const houseWhere: Prisma.HouseWhereInput =
    actor.role === "buyer" ? {} : actor.role === "admin" ? {} : { sellerId: actor.userId };

  const bookingWhere = bookingWhereForActor(actor);

  const [houses, bookingCount, conformedBookings, pendingBookings] = await prisma.$transaction([
    prisma.house.count({ where: houseWhere }),
    prisma.booking.count({ where: bookingWhere }),
    prisma.booking.count({ where: { ...bookingWhere, status: "confirmed" } }),
    prisma.booking.count({ where: { ...bookingWhere, status: "pending" } }),
  ]);

  return {
    houses,
    bookings: {
      // Kept with the frontend's exact spelling.
      conformedBookings,
      pendingBookings,
      bookingCount,
    },
  };
};

//controller

const getDashboardSummary = async (req: Request, res: Response) => {
  const data = await getSummary(req.user!);
  sendSuccess(res, data);
};

export default {
  getDashboardSummary,
};
