import express from "express";
const user_route = express.Router();

import user_controller from "./user_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import {
  userIdSchema,
  updateProfileSchema,
  changePasswordSchema,
} from "./user_validate.ts";
import { authenticate } from "../../middleware/authenticate.ts";
import { avatar_Uploader } from "../../util/file.util.ts";

user_route.put(
  "/change-password",
  authenticate,
  validate(changePasswordSchema),
  user_controller.Change_Password
);
user_route.put(
  "/upload/picture",
  authenticate,
  avatar_Uploader.single("picture"),
  user_controller.Upload_Picture
);
user_route.get(
  "/:id",
  authenticate,
  validate(userIdSchema),
  user_controller.getUserById
);
user_route.put(
  "/:id/profile",
  authenticate,
  validate(updateProfileSchema),
  user_controller.Update_Profile
);

export { user_route };
