import express from "express";
const blog_route = express.Router();

import blog_controller from "./blog_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { listBlogSchema, blogIdSchema } from "./blog_validate.ts";

blog_route.get("/", validate(listBlogSchema), blog_controller.getAllBlogs);
blog_route.get("/:id", validate(blogIdSchema), blog_controller.getBlog);

export { blog_route };
