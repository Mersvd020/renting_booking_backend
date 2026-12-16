import express from "express";
const auth_route = express.Router();

import auth_controller from "./auth_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import {
  LoginRequestSchema,
  registerSchema,
  verifyEmailSchema,
  completeRegistrationSchema,
  forgotRequestSchema,
  forgotVerifySchema,
  forgotResetSchema,
  refreshSchema,
} from "./user_validate.ts";
import { authenticate } from "../../middleware/authenticate.ts";

auth_route.post("/login", validate(LoginRequestSchema), auth_controller.Login_Request);
auth_route.post("/register", validate(registerSchema), auth_controller.Register_Request);
auth_route.post("/verify-email", validate(verifyEmailSchema), auth_controller.Verify_Email);
auth_route.post(
  "/complete-registration",
  validate(completeRegistrationSchema),
  auth_controller.Complete_Registration
);
auth_route.post(
  "/forgot-password/request",
  validate(forgotRequestSchema),
  auth_controller.Forgot_Password_Request
);
auth_route.post(
  "/forgot-password/verify",
  validate(forgotVerifySchema),
  auth_controller.Forgot_Password_Verify
);
auth_route.post(
  "/forgot-password/reset",
  validate(forgotResetSchema),
  auth_controller.Forgot_Password_Reset
);
auth_route.post("/refresh", validate(refreshSchema), auth_controller.Refresh);
auth_route.post("/logout", authenticate, auth_controller.Logout);

export { auth_route };
