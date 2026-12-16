import express from "express";
const notification_route = express.Router();

import notification_controller from "./notification_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { authenticate } from "../../middleware/authenticate.ts";
import { listNotificationSchema, notificationIdSchema } from "./notification_validate.ts";

notification_route.get(
  "/:userId",
  authenticate,
  validate(listNotificationSchema),
  notification_controller.getNotifications
);
notification_route.put(
  "/:notificationId/read",
  authenticate,
  validate(notificationIdSchema),
  notification_controller.markAsRead
);
notification_route.patch(
  "/:notificationId/read",
  authenticate,
  validate(notificationIdSchema),
  notification_controller.markAsRead
);

export { notification_route };
