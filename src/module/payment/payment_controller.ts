import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import { requestPayment, verifyPayment } from "../../util/zarinpal.util.ts";
import type {
  CreatePaymentBody,
  ListPaymentsQuery,
  PaymentCallbackQuery,
} from "./payment_validate.ts";

//logic

const toDateString = (d: Date) => d.toISOString().slice(0, 10);

const serializePayment = (p: {
  id: number;
  userId: number;
  bookingId: number;
  amount: number;
  description: string;
  status: string;
  paymentUrl: string | null;
  transactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: p.id,
  userId: p.userId,
  bookingId: p.bookingId,
  amount: p.amount,
  description: p.description,
  status: p.status,
  paymentUrl: p.paymentUrl,
  transactionId: p.transactionId,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});

const paymentBookingInclude = {
  travelers: true,
  house: {
    select: {
      id: true,
      title: true,
      sellerId: true,
      seller: { select: { fullName: true, firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.BookingInclude;

type PaymentWithBooking = Prisma.PaymentGetPayload<{
  include: { booking: { include: typeof paymentBookingInclude } };
}>;

const sellerName = (s: {
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
}) => s.fullName || [s.firstName, s.lastName].filter(Boolean).join(" ").trim() || null;

const serializePaymentWithBooking = (p: PaymentWithBooking) => ({
  ...serializePayment(p),
  booking: {
    id: p.booking.id,
    houseId: p.booking.houseId,
    reservedDates: [toDateString(p.booking.checkIn), toDateString(p.booking.checkOut)],
    traveler_details: p.booking.travelers.map((t) => ({
      firstName: t.firstName,
      lastName: t.lastName,
      gender: t.gender ?? "",
      birthDate: t.birthDate,
      nationalId: t.nationalId,
    })),
    status: p.booking.status,
    sharedEmail: p.booking.sharedEmail,
    sharedMobile: p.booking.sharedMobile,
    createdAt: p.booking.createdAt,
    house: {
      id: p.booking.house.id,
      title: p.booking.house.title,
      sellerId: p.booking.house.sellerId,
      sellerName: sellerName(p.booking.house.seller),
    },
  },
});

const createPayment = async (
  actor: { userId: number; role: string },
  input: CreatePaymentBody
) => {
  const booking = await prisma.booking.findUnique({ where: { id: input.bookingId } });
  if (!booking) throw new AppError("Booking not found", 404, "BOOKING_NOT_FOUND");
  if (booking.userId !== actor.userId && actor.role !== "admin") {
    throw new AppError("you dont have premission", 403, "FORBIDDEN");
  }
  if (booking.status === "cancelled") {
    throw new AppError("Booking is cancelled", 400, "BOOKING_CANCELLED");
  }

  const amount = input.amount > 0 ? input.amount : booking.totalPrice;
  if (amount <= 0) throw new AppError("Invalid payment amount", 400, "INVALID_AMOUNT");

  const user = await prisma.user.findUnique({ where: { id: actor.userId } });
  const description = input.description || "Booking payment";
  const callbackUrl =
    input.callbackUrl || `${process.env.BASE_URL ?? "http://localhost:4000"}/api/payments/callback`;

  const payment = await prisma.payment.create({
    data: {
      userId: actor.userId,
      bookingId: booking.id,
      amount,
      description,
      status: "pending",
    },
  });

  try {
    const result = await requestPayment({
      amount,
      callbackUrl,
      description,
      phoneNumber: user?.phoneNumber ?? undefined,
    });

    await prisma.payment.update({
      where: { id: payment.id },
      data: { paymentUrl: result.paymentUrl, authority: result.authority },
    });

    return {
      paymentId: payment.id,
      paymentUrl: result.paymentUrl,
      authority: result.authority,
    };
  } catch (err) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "failed" },
    });
    throw err;
  }
};

const listPayments = async (
  actor: { userId: number; role: string },
  q: ListPaymentsQuery
) => {
  const where: Prisma.PaymentWhereInput = {};
  if (actor.role !== "admin") where.userId = actor.userId;
  if (q.status) where.status = q.status;

  const SORT_MAP: Record<string, keyof Prisma.PaymentOrderByWithRelationInput> = {
    createdAt: "createdAt",
    created_at: "createdAt",
    amount: "amount",
    status: "status",
  };
  const orderBy = {
    [SORT_MAP[q.sort] ?? "createdAt"]: q.order === "ASC" ? "asc" : "desc",
  } as Prisma.PaymentOrderByWithRelationInput;

  const [payments, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      orderBy,
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    payments: payments.map(serializePayment),
    totalCount: total,
    currentPage: q.page,
    totalPages: Math.ceil(total / q.limit),
  };
};

const listSellerPayments = async (
  actor: { userId: number; role: string },
  q: ListPaymentsQuery
) => {
  const where: Prisma.PaymentWhereInput = {};
  if (actor.role !== "admin") {
    where.booking = { house: { sellerId: actor.userId } };
  }
  if (q.status) where.status = q.status;

  const SORT_MAP: Record<string, keyof Prisma.PaymentOrderByWithRelationInput> = {
    createdAt: "createdAt",
    created_at: "createdAt",
    amount: "amount",
    status: "status",
  };
  const orderBy = {
    [SORT_MAP[q.sort] ?? "createdAt"]: q.order === "ASC" ? "asc" : "desc",
  } as Prisma.PaymentOrderByWithRelationInput;

  const [payments, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      orderBy,
      include: { booking: { include: paymentBookingInclude } },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    payments: payments.map(serializePaymentWithBooking),
    totalCount: total,
    currentPage: q.page,
    totalPages: Math.ceil(total / q.limit),
  };
};

const frontendOrigin = () => {
  const raw = process.env.FRONTEND_URL?.split(",")[0]?.trim();
  return raw || "http://localhost:3000";
};

const handleCallback = async (q: PaymentCallbackQuery) => {
  const payment = await prisma.payment.findUnique({ where: { authority: q.Authority } });
  if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");

  const redirect = (status: string) =>
    `${frontendOrigin()}/dashboard?payment=${status}&bookingId=${payment.bookingId}`;

  if (payment.status !== "pending") {
    return { redirectUrl: redirect(payment.status === "completed" ? "success" : "failed") };
  }

  if (q.Status !== "OK") {
    await prisma.$transaction([
      prisma.payment.update({ where: { id: payment.id }, data: { status: "failed" } }),
      prisma.booking.updateMany({
        where: { id: payment.bookingId, status: "pending" },
        data: { status: "cancelled" },
      }),
    ]);
    return { redirectUrl: redirect("failed") };
  }

  const verification = await verifyPayment(payment.amount, q.Authority);

  if (!verification.verified) {
    await prisma.$transaction([
      prisma.payment.update({ where: { id: payment.id }, data: { status: "failed" } }),
      prisma.booking.updateMany({
        where: { id: payment.bookingId, status: "pending" },
        data: { status: "cancelled" },
      }),
    ]);
    return { redirectUrl: redirect("failed") };
  }

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: payment.id },
      data: { status: "completed", transactionId: verification.refId },
    }),
    prisma.booking.updateMany({
      where: { id: payment.bookingId, status: "pending" },
      data: { status: "confirmed" },
    }),
  ]);

  return { redirectUrl: redirect("success") };
};

//controller

const postPayment = async (req: Request, res: Response) => {
  const body = req.body as CreatePaymentBody;
  const data = await createPayment(req.user!, body);
  sendSuccess(res, data, { statusCode: 201, message: "Payment created successfully" });
};

const getMyPayments = async (req: Request, res: Response) => {
  const q = res.locals.query as ListPaymentsQuery;
  const data = await listPayments(req.user!, q);
  sendSuccess(res, data);
};

const getSellerPayments = async (req: Request, res: Response) => {
  const q = res.locals.query as ListPaymentsQuery;
  const data = await listSellerPayments(req.user!, q);
  sendSuccess(res, data);
};

const getPaymentCallback = async (req: Request, res: Response) => {
  const q = res.locals.query as PaymentCallbackQuery;
  const { redirectUrl } = await handleCallback(q);
  res.redirect(redirectUrl);
};

export default {
  postPayment,
  getMyPayments,
  getSellerPayments,
  getPaymentCallback,
};
