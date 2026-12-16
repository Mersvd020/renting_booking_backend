import express from "express";
const contact_route = express.Router();

import contact_controller from "./contact_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { optionalAuthenticate } from "../../middleware/authenticate.ts";
import { createContactSchema } from "./contact_validate.ts";

contact_route.post(
  "/",
  optionalAuthenticate,
  validate(createContactSchema),
  contact_controller.postContactUs
);

export { contact_route };
