import { prisma } from "../../util/prisma.util.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import type { ListLocationQuery } from "./location_validate.ts";

//logic

const serializeLocation = (l: { id: number; name: string; lat: unknown; lng: unknown }) => ({
  id: l.id,
  name: l.name,
  lat: Number(l.lat),
  lng: Number(l.lng),
});

const listLocations = async (q: ListLocationQuery) => {
  const { page, limit, order, search } = q;
  const where = search
    ? { name: { contains: search, mode: "insensitive" as const } }
    : {};

  const [locations, total] = await prisma.$transaction([
    prisma.location.findMany({
      where,
      orderBy: { name: order === "DESC" ? "desc" : "asc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.location.count({ where }),
  ]);

  return { data: locations.map(serializeLocation), totalCount: total };
};

const getLocationById = async (id: number) => {
  const location = await prisma.location.findUnique({ where: { id } });
  if (location) return serializeLocation(location);

  // The detail page also calls this endpoint with a house id expecting lat/lng.
  const house = await prisma.house.findUnique({
    where: { id },
    include: { location: { select: { name: true } } },
  });
  if (house && house.lat !== null && house.lng !== null) {
    return {
      id: house.id,
      name: house.location?.name ?? house.address,
      lat: Number(house.lat),
      lng: Number(house.lng),
    };
  }

  throw new AppError("Location not found", 404, "LOCATION_NOT_FOUND");
};

//controller

const getAllLocation = async (req: Request, res: Response) => {
  const q = res.locals.query as ListLocationQuery;
  const data = await listLocations(q);
  sendSuccess(res, data, {
    meta: {
      page: q.page,
      limit: q.limit,
      total: data.totalCount,
      totalPage: Math.ceil(data.totalCount / q.limit),
    },
  });
};

const getLocation = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await getLocationById(id);
  sendSuccess(res, data);
};

export default {
  getAllLocation,
  getLocation,
};
