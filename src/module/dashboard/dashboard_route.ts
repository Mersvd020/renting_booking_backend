import express from "express";
const dashboard_route = express.Router();

import dashboard_controller from "./dashboard_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { authenticate } from "../../middleware/authenticate.ts";
import { authorize } from "../../middleware/authorize.ts";
import { summarySchema } from "./dashboard_validate.ts";

dashboard_route.get(
  "/summary",
  authenticate,
  authorize(["buyer", "seller", "admin"]),
  validate(summarySchema),
  dashboard_controller.getDashboardSummary
);

export { dashboard_route };
