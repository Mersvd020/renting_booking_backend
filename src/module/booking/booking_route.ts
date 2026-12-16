import express from "express";
const booking_route = express.Router();

import booking_controller from "./booking_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { authenticate } from "../../middleware/authenticate.ts";
import {
  createBookingSchema,
  listBookingsSchema,
  bookingIdSchema,
} from "./booking_validate.ts";

booking_route.post(
  "/",
  authenticate,
  validate(createBookingSchema),
  booking_controller.postBooking
);
booking_route.get(
  "/",
  authenticate,
  validate(listBookingsSchema),
  booking_controller.getAllBookings
);
booking_route.get(
  "/:id",
  authenticate,
  validate(bookingIdSchema),
  booking_controller.getBookingById
);
booking_route.delete(
  "/:id",
  authenticate,
  validate(bookingIdSchema),
  booking_controller.removeBooking
);
booking_route.post(
  "/:id/continue",
  authenticate,
  validate(bookingIdSchema),
  booking_controller.confirmBooking
);
booking_route.post(
  "/:id/cancel",
  authenticate,
  validate(bookingIdSchema),
  booking_controller.cancelBookingCtrl
);

export { booking_route };
