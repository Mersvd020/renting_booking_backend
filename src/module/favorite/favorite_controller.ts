import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import type { CreateFavoriteBody, ListUserFavoritesQuery } from "./favorite_validate.ts";

//logic

const createFavorite = async (userId: number, input: CreateFavoriteBody) => {
  const house = await prisma.house.findUnique({ where: { id: input.house_id }, select: { id: true } });
  if (!house) throw new AppError("House not found", 404, "HOUSE_NOT_FOUND");

  const favorite = await prisma.favorite.upsert({
    where: { userId_houseId: { userId, houseId: input.house_id } },
    update: {},
    create: { userId, houseId: input.house_id },
  });

  return { id: favorite.id, userId: favorite.userId, houseId: favorite.houseId };
};

const removeFavorite = async (favoriteId: number, actor: { userId: number; role: string }) => {
  const favorite = await prisma.favorite.findUnique({ where: { id: favoriteId } });
  if (!favorite) throw new AppError("Favorite not found", 404, "FAVORITE_NOT_FOUND");
  if (favorite.userId !== actor.userId && actor.role !== "admin") {
    throw new AppError("you dont have premission", 403, "FORBIDDEN");
  }

  await prisma.favorite.delete({ where: { id: favoriteId } });
  return { id: favoriteId };
};

const listUserFavorites = async (
  targetUserId: number,
  actor: { userId: number; role: string },
  q: ListUserFavoritesQuery
) => {
  if (targetUserId !== actor.userId && actor.role !== "admin") {
    throw new AppError("you dont have premission", 403, "FORBIDDEN");
  }

  const houseFilter: Prisma.HouseWhereInput = {};
  if (q.propertyType) {
    const pt = q.propertyType.trim().toLowerCase();
    const normalized = pt === "house" ? "villa" : pt;
    if (["apartment", "villa", "land", "commercial"].includes(normalized)) {
      houseFilter.propertyType = normalized as Prisma.EnumPropertyTypeFilter["equals"];
    }
  }
  if (q.location) {
    houseFilter.OR = [
      { address: { contains: q.location, mode: "insensitive" } },
      { location: { name: { contains: q.location, mode: "insensitive" } } },
    ];
  }
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    houseFilter.price = {
      ...(q.minPrice !== undefined && { gte: q.minPrice }),
      ...(q.maxPrice !== undefined && { lte: q.maxPrice }),
    };
  }

  const where: Prisma.FavoriteWhereInput = {
    userId: targetUserId,
    ...(Object.keys(houseFilter).length ? { house: houseFilter } : {}),
  };

  const [favorites, total] = await prisma.$transaction([
    prisma.favorite.findMany({
      where,
      orderBy: { createdAt: q.order === "ASC" ? "asc" : "desc" },
      include: {
        house: {
          select: {
            id: true,
            title: true,
            address: true,
            price: true,
            photos: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
          },
        },
      },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.favorite.count({ where }),
  ]);

  return {
    data: favorites.map((f) => ({
      id: f.id,
      user_id: f.userId,
      createdAt: f.createdAt,
      house: {
        id: f.house.id,
        title: f.house.title,
        address: f.house.address,
        price: f.house.price,
        photos: f.house.photos.map((p) => p.url),
      },
    })),
    totalCount: total,
    totalPages: Math.ceil(total / q.limit),
    currentPage: q.page,
  };
};

//controller

const postFavorite = async (req: Request, res: Response) => {
  const body = req.body as CreateFavoriteBody;
  const data = await createFavorite(req.user!.userId, body);
  sendSuccess(res, data, { statusCode: 201, message: "Added to favorites" });
};

const deleteFavorite = async (req: Request, res: Response) => {
  const favoriteId = Number(req.params.favoriteId);
  const data = await removeFavorite(favoriteId, req.user!);
  sendSuccess(res, data, { message: "Removed from favorites" });
};

const getFavoritesByUser = async (req: Request, res: Response) => {
  const userId = Number(req.params.userId);
  const q = res.locals.query as ListUserFavoritesQuery;
  const data = await listUserFavorites(userId, req.user!, q);
  sendSuccess(res, data);
};

export default {
  postFavorite,
  deleteFavorite,
  getFavoritesByUser,
};
