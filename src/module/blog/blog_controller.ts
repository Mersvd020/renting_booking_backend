import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import type { ListBlogQuery } from "./blog_validate.ts";

//logic

const listBlogs = async (q: ListBlogQuery) => {
  const sortMap: Record<string, keyof Prisma.BlogOrderByWithRelationInput> = {
    created_at: "createdAt",
    createdAt: "createdAt",
    updated_at: "updatedAt",
    title: "title",
  };
  const orderBy = {
    [sortMap[q.sort] ?? "createdAt"]: q.order === "ASC" ? "asc" : "desc",
  } as Prisma.BlogOrderByWithRelationInput;

  const [blogs, total] = await prisma.$transaction([
    prisma.blog.findMany({
      orderBy,
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.blog.count(),
  ]);

  return {
    data: blogs.map((b) => ({
      id: b.id,
      title: b.title,
      caption: b.caption,
      coverImage: b.coverImage,
      created_at: b.createdAt,
      updated_at: b.updatedAt,
      estimated_reading_time: b.estimatedReadingTime,
    })),
    totalCount: total,
    currentPage: q.page,
    totalPages: Math.ceil(total / q.limit),
  };
};

const getBlogById = async (id: number) => {
  const blog = await prisma.blog.findUnique({ where: { id } });
  if (!blog) throw new AppError("Blog not found", 404, "BLOG_NOT_FOUND");

  return {
    id: blog.id,
    title: blog.title,
    caption: blog.caption,
    content: blog.content,
    coverImage: blog.coverImage,
    created_at: blog.createdAt,
    updated_at: blog.updatedAt,
    estimated_reading_time: blog.estimatedReadingTime,
  };
};

//controller

const getAllBlogs = async (req: Request, res: Response) => {
  const q = res.locals.query as ListBlogQuery;
  const data = await listBlogs(q);
  sendSuccess(res, data);
};

const getBlog = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await getBlogById(id);
  sendSuccess(res, data);
};

export default {
  getAllBlogs,
  getBlog,
};
