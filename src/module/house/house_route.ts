import express from "express";
const house_route = express.Router();

import house_controller from "./house_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { authenticate, optionalAuthenticate } from "../../middleware/authenticate.ts";
import { authorize } from "../../middleware/authorize.ts";
import { housePhoto_Uploader } from "../../util/file.util.ts";
import {
  listHouseSchema,
  listSellerHouseSchema,
  houseIdSchema,
  createHouseSchema,
  updateHouseSchema,
  houseAvailabilitySchema,
  listHouseCommentsSchema,
} from "./house_validate.ts";

house_route.get(
  "/seller/user",
  authenticate,
  authorize(["seller", "admin"]),
  validate(listSellerHouseSchema),
  house_controller.getSellerHouses
);
house_route.post(
  "/upload/photos/:id",
  authenticate,
  housePhoto_Uploader.array("photos", 10),
  validate(houseIdSchema),
  house_controller.uploadHousePhotos
);
house_route.get(
  "/",
  optionalAuthenticate,
  validate(listHouseSchema),
  house_controller.getAllHouses
);
house_route.get(
  "/:id/availability",
  optionalAuthenticate,
  validate(houseAvailabilitySchema),
  house_controller.getHouseAvailability
);
house_route.get(
  "/:id/comments",
  validate(listHouseCommentsSchema),
  house_controller.getHouseComments
);
house_route.get(
  "/:id",
  optionalAuthenticate,
  validate(houseIdSchema),
  house_controller.getHouseById
);
house_route.post(
  "/",
  authenticate,
  authorize(["seller", "admin"]),
  validate(createHouseSchema),
  house_controller.postHouse
);
house_route.put(
  "/:id",
  authenticate,
  validate(updateHouseSchema),
  house_controller.editHouse
);
house_route.delete(
  "/:id",
  authenticate,
  validate(houseIdSchema),
  house_controller.removeHouse
);

export { house_route };
