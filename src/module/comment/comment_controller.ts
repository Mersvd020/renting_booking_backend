import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import type {
  CreateCommentBody,
  ListCommentsQuery,
  SellerCommentsQuery,
} from "./comment_validate.ts";

//logic

const STATUS_LABEL: Record<string, string> = {
  pending: "در انتظار",
  approved: "تایید شده",
  rejected: "لغو شده",
};

const recomputeHouseRate = async (houseId: number) => {
  const agg = await prisma.comment.aggregate({
    where: { houseId, status: "approved" },
    _avg: { rating: true },
  });
  const rate = Math.round((agg._avg.rating ?? 0) * 10) / 10;
  await prisma.house.update({ where: { id: houseId }, data: { rate } });
};

const serializePublicComment = (c: {
  id: number;
  houseId: number;
  title: string;
  caption: string;
  rating: number;
  createdAt: Date;
  parentCommentId: number | null;
  user: { firstName: string | null; lastName: string | null; profilePicture: string | null };
  parent: {
    id: number;
    houseId: number;
    title: string;
    caption: string;
    rating: number;
    createdAt: Date;
    parentCommentId: number | null;
    user: { firstName: string | null; lastName: string | null; profilePicture: string | null };
  } | null;
}) => ({
  id: c.id,
  house_id: c.houseId,
  title: c.title,
  caption: c.caption,
  rating: String(c.rating),
  created_at: c.createdAt,
  parent_comment_id: c.parentCommentId,
  user: {
    firstName: c.user.firstName,
    lastName: c.user.lastName,
    profilePicture: c.user.profilePicture,
  },
  parent_comment: c.parent
    ? {
        id: c.parent.id,
        house_id: c.parent.houseId,
        title: c.parent.title,
        caption: c.parent.caption,
        rating: String(c.parent.rating),
        created_at: c.parent.createdAt,
        parent_comment_id: c.parent.parentCommentId,
        user: {
          firstName: c.parent.user.firstName,
          lastName: c.parent.user.lastName,
          profilePicture: c.parent.user.profilePicture,
        },
      }
    : null,
});

const commentInclude = {
  user: { select: { firstName: true, lastName: true, profilePicture: true } },
  parent: {
    include: {
      user: { select: { firstName: true, lastName: true, profilePicture: true } },
    },
  },
} satisfies Prisma.CommentInclude;

const createComment = async (userId: number, input: CreateCommentBody) => {
  const house = await prisma.house.findUnique({
    where: { id: input.house_id },
    select: { id: true },
  });
  if (!house) throw new AppError("House not found", 404, "HOUSE_NOT_FOUND");

  if (input.parent_comment_id !== undefined) {
    const parent = await prisma.comment.findUnique({
      where: { id: input.parent_comment_id },
      select: { id: true, houseId: true },
    });
    if (!parent || parent.houseId !== input.house_id) {
      throw new AppError("Parent comment not found", 404, "COMMENT_NOT_FOUND");
    }
  }

  const comment = await prisma.comment.create({
    data: {
      houseId: input.house_id,
      userId,
      title: input.title,
      caption: input.caption,
      rating: input.rating,
      parentCommentId: input.parent_comment_id ?? null,
    },
  });

  await recomputeHouseRate(input.house_id);

  return {
    id: comment.id,
    house_id: comment.houseId,
    user_id: comment.userId,
    title: comment.title,
    caption: comment.caption,
    rating: comment.rating,
    parent_comment_id: comment.parentCommentId,
    status: comment.status,
    created_at: comment.createdAt,
  };
};

const listComments = async (q: ListCommentsQuery) => {
  const where: Prisma.CommentWhereInput = { status: "approved" };
  if (q.house_id !== undefined) where.houseId = q.house_id;
  if (q.rating !== undefined) where.rating = q.rating;

  const sortKey =
    q.sort === "rating" ? "rating" : "createdAt";
  const orderBy = {
    [sortKey]: q.order === "ASC" ? "asc" : "desc",
  } as Prisma.CommentOrderByWithRelationInput;

  const [comments, total] = await prisma.$transaction([
    prisma.comment.findMany({
      where,
      orderBy,
      include: commentInclude,
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.comment.count({ where }),
  ]);

  return {
    comments: comments.map(serializePublicComment),
    totalCount: total,
    currentPage: q.page,
    totalPages: Math.ceil(total / q.limit),
  };
};

const listSellerComments = async (
  sellerId: number,
  actor: { userId: number; role: string },
  q: SellerCommentsQuery
) => {
  if (sellerId !== actor.userId && actor.role !== "admin") {
    throw new AppError("you dont have premission", 403, "FORBIDDEN");
  }

  const where: Prisma.CommentWhereInput = { house: { sellerId } };
  if (q.rating !== undefined) where.rating = q.rating;

  const sortKey = q.sort === "rating" ? "rating" : "createdAt";
  const orderBy = {
    [sortKey]: q.order === "ASC" ? "asc" : "desc",
  } as Prisma.CommentOrderByWithRelationInput;

  const [comments, total] = await prisma.$transaction([
    prisma.comment.findMany({
      where,
      orderBy,
      include: {
        user: { select: { firstName: true, lastName: true, profilePicture: true } },
        house: { select: { id: true, title: true, address: true } },
      },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.comment.count({ where }),
  ]);

  return {
    comments: comments.map((c) => ({
      id: c.id,
      house_id: c.houseId,
      title: c.title,
      caption: c.caption,
      rating: String(c.rating),
      created_at: c.createdAt,
      parent_comment_id: c.parentCommentId,
      user: {
        firstName: c.user.firstName,
        lastName: c.user.lastName,
        profilePicture: c.user.profilePicture,
      },
      house: { id: c.house.id, title: c.house.title, address: c.house.address },
      status: STATUS_LABEL[c.status] ?? c.status,
    })),
    totalCount: total,
    currentPage: q.page,
    totalPages: Math.ceil(total / q.limit),
  };
};

const deleteComment = async (commentId: number, actor: { userId: number; role: string }) => {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    include: { house: { select: { sellerId: true } } },
  });
  if (!comment) throw new AppError("Comment not found", 404, "COMMENT_NOT_FOUND");

  const allowed =
    comment.userId === actor.userId ||
    comment.house.sellerId === actor.userId ||
    actor.role === "admin";
  if (!allowed) throw new AppError("you dont have premission", 403, "FORBIDDEN");

  await prisma.comment.delete({ where: { id: commentId } });
  await recomputeHouseRate(comment.houseId);
  return { id: commentId };
};

//controller

const postComment = async (req: Request, res: Response) => {
  const body = req.body as CreateCommentBody;
  const data = await createComment(req.user!.userId, body);
  sendSuccess(res, data, { statusCode: 201, message: "Comment created successfully" });
};

const getAllComments = async (req: Request, res: Response) => {
  const q = res.locals.query as ListCommentsQuery;
  const data = await listComments(q);
  sendSuccess(res, data);
};

const getSellerComments = async (req: Request, res: Response) => {
  const sellerId = Number(req.params.sellerId);
  const q = res.locals.query as SellerCommentsQuery;
  const data = await listSellerComments(sellerId, req.user!, q);
  sendSuccess(res, data);
};

const removeComment = async (req: Request, res: Response) => {
  const commentId = Number(req.params.commentId);
  const data = await deleteComment(commentId, req.user!);
  sendSuccess(res, data, { message: "Comment deleted successfully" });
};

export default {
  postComment,
  getAllComments,
  getSellerComments,
  removeComment,
};
