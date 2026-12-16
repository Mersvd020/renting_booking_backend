import express from "express";
const comment_route = express.Router();

import comment_controller from "./comment_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { authenticate } from "../../middleware/authenticate.ts";
import { authorize } from "../../middleware/authorize.ts";
import {
  createCommentSchema,
  listCommentsSchema,
  sellerCommentsSchema,
  commentIdSchema,
} from "./comment_validate.ts";

comment_route.post(
  "/",
  authenticate,
  validate(createCommentSchema),
  comment_controller.postComment
);
comment_route.get(
  "/",
  validate(listCommentsSchema),
  comment_controller.getAllComments
);
comment_route.get(
  "/seller/:sellerId",
  authenticate,
  authorize(["seller", "admin"]),
  validate(sellerCommentsSchema),
  comment_controller.getSellerComments
);
comment_route.delete(
  "/:commentId",
  authenticate,
  validate(commentIdSchema),
  comment_controller.removeComment
);

export { comment_route };
