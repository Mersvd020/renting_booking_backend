import express from "express";
const admin_route = express.Router();

import admin_controller from "./admin_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { authenticate } from "../../middleware/authenticate.ts";
import { authorize } from "../../middleware/authorize.ts";
import {
  listAdminUsersSchema,
  adminUserIdSchema,
  updateAdminUserSchema,
} from "./admin_validate.ts";

admin_route.use(authenticate, authorize(["admin"]));

admin_route.get("/dashboard", admin_controller.getAdminDashboardCtrl);
admin_route.get("/users", validate(listAdminUsersSchema), admin_controller.getAdminUsers);
admin_route.put("/users/:id", validate(updateAdminUserSchema), admin_controller.editAdminUser);
admin_route.put(
  "/users/:id/role",
  validate(adminUserIdSchema),
  admin_controller.promoteRole
);
admin_route.delete(
  "/users/:id",
  validate(adminUserIdSchema),
  admin_controller.removeAdminUser
);

export { admin_route };
