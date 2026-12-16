import express from "express";
const payment_route = express.Router();

import payment_controller from "./payment_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { authenticate } from "../../middleware/authenticate.ts";
import { authorize } from "../../middleware/authorize.ts";
import {
  createPaymentSchema,
  listPaymentsSchema,
  paymentCallbackSchema,
} from "./payment_validate.ts";

payment_route.get(
  "/callback",
  validate(paymentCallbackSchema),
  payment_controller.getPaymentCallback
);
payment_route.get(
  "/seller-houses",
  authenticate,
  authorize(["seller", "admin"]),
  validate(listPaymentsSchema),
  payment_controller.getSellerPayments
);
payment_route.post(
  "/",
  authenticate,
  validate(createPaymentSchema),
  payment_controller.postPayment
);
payment_route.get(
  "/",
  authenticate,
  validate(listPaymentsSchema),
  payment_controller.getMyPayments
);

export { payment_route };
