import express from "express";
const category_route = express.Router();

import category_controller from "./category_controller.ts";
import { validate } from "../../middleware/response_hanlder.ts";
import { listCategorySchema } from "./category_validate.ts";

category_route.get("/", validate(listCategorySchema), category_controller.getAllCategory);

export { category_route };
