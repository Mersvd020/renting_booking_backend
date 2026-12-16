import express from "express";
const location_route = express.Router();

import location_controller from "./location_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { listLocationSchema, locationIdSchema } from "./location_validate.ts";

location_route.get("/", validate(listLocationSchema), location_controller.getAllLocation);
location_route.get("/:id", validate(locationIdSchema), location_controller.getLocation);

export { location_route };
