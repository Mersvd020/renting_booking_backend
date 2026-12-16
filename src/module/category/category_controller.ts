import { prisma } from "../../util/prisma.util.ts";
import type { Request, Response } from "express";
import { sendSuccess } from "../../middleware/response_hanlder.ts";
import type { ListCategoryQuery } from "./category_validate.ts";

//logic

const listCategories = async (q: ListCategoryQuery) => {
  const { page, limit, order } = q;
  const [categories, total] = await prisma.$transaction([
    prisma.category.findMany({
      orderBy: { name: order === "DESC" ? "desc" : "asc" },
      skip: (page - 1) * limit,
      take: limit,
      select: { id: true, name: true },
    }),
    prisma.category.count(),
  ]);
  return { data: categories, totalCount: total };
};

//controller

const getAllCategory = async (req: Request, res: Response) => {
  const q = res.locals.query as ListCategoryQuery;
  const data = await listCategories(q);
  sendSuccess(res, data, {
    meta: {
      page: q.page,
      limit: q.limit,
      total: data.totalCount,
      totalPage: Math.ceil(data.totalCount / q.limit),
    },
  });
};

export default {
  getAllCategory,
};
