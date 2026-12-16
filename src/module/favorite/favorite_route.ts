import express from "express";
const favorite_route = express.Router();

import favorite_controller from "./favorite_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { authenticate } from "../../middleware/authenticate.ts";
import {
  createFavoriteSchema,
  favoriteIdSchema,
  listUserFavoritesSchema,
} from "./favorite_validate.ts";

favorite_route.post(
  "/",
  authenticate,
  validate(createFavoriteSchema),
  favorite_controller.postFavorite
);
favorite_route.delete(
  "/:favoriteId",
  authenticate,
  validate(favoriteIdSchema),
  favorite_controller.deleteFavorite
);
favorite_route.get(
  "/user/:userId",
  authenticate,
  validate(listUserFavoritesSchema),
  favorite_controller.getFavoritesByUser
);

export { favorite_route };
