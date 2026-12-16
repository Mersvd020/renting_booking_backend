import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import { getHousePhotoUrl, deleteHousePhotoFile } from "../../util/file.util.ts";
import type {
  ListHouseQuery,
  CreateHouseBody,
  UpdateHouseBody,
  HouseAvailabilityQuery,
  ListHouseCommentsQuery,
} from "./house_validate.ts";

//logic

const YARD_DISPLAY: Record<string, string> = {
  PrivateYard: "Private yard",
  SharedYard: "Shared yard",
  Backyard: "Backyard",
  NoYard: "No yard",
};

const yardDisplay = (v: string | null) => (v ? YARD_DISPLAY[v] ?? v : null);

const sellerName = (s: {
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
}) => s.fullName || [s.firstName, s.lastName].filter(Boolean).join(" ").trim() || null;

const discountedPrice = (
  price: number,
  discount: { percentage: number; isActive: boolean; expiresAt: Date | null } | null
) => {
  if (!discount || !discount.isActive) return price;
  if (discount.expiresAt && discount.expiresAt < new Date()) return price;
  return Math.round(price - (price * discount.percentage) / 100);
};

const houseInclude = {
  seller: { select: { id: true, fullName: true, firstName: true, lastName: true } },
  location: { select: { id: true, name: true, lat: true, lng: true } },
  discount: { select: { id: true, percentage: true, isActive: true, expiresAt: true } },
  categories: { include: { category: { select: { id: true, name: true } } } },
  photos: { orderBy: { sortOrder: "asc" } },
  _count: { select: { comments: true, bookings: true } },
} satisfies Prisma.HouseInclude;

type HouseWithRelations = Prisma.HouseGetPayload<{ include: typeof houseInclude }>;

const serializeHouse = (h: HouseWithRelations, favoriteId: number | null) => ({
  id: h.id,
  title: h.title,
  address: h.address,
  photos: h.photos.map((p) => p.url),
  rate: h.rate,
  discounted_price: discountedPrice(h.price, h.discount),
  price: h.price,
  tags: h.propertyType,
  tag_list: h.tags,
  last_updated: h.updatedAt,
  capacity: h.capacity,
  location: h.location?.name ?? h.address,
  location_id: h.locationId,
  lat: h.lat !== null ? Number(h.lat) : null,
  lng: h.lng !== null ? Number(h.lng) : null,
  categories: h.categories.length ? h.categories.map((c) => c.category.name) : null,
  bathrooms: h.bathrooms,
  parking: h.parking,
  rooms: h.rooms,
  yard_type: yardDisplay(h.yardType),
  num_comments: h._count.comments,
  discount_id: h.discountId,
  transaction_type: h.transactionType,
  propertyType: h.propertyType,
  sellerId: h.sellerId,
  sellerName: sellerName(h.seller),
  caption: h.caption,
  bookings: h._count.bookings,
  favoriteId,
  isFavorite: favoriteId !== null,
});

const getFavoriteMap = async (userId: number | undefined, houseIds: number[]) => {
  const map = new Map<number, number>();
  if (!userId || !houseIds.length) return map;

  const favs = await prisma.favorite.findMany({
    where: { userId, houseId: { in: houseIds } },
    select: { id: true, houseId: true },
  });
  for (const f of favs) map.set(f.houseId, f.id);
  return map;
};

const SORT_MAP: Record<string, keyof Prisma.HouseOrderByWithRelationInput> = {
  last_updated: "updatedAt",
  price: "price",
  area: "createdAt",
  created_at: "createdAt",
};

const buildHouseWhere = (q: ListHouseQuery): Prisma.HouseWhereInput => {
  const where: Prisma.HouseWhereInput = {};
  const conditions: Prisma.HouseWhereInput[] = [];

  const tt = q.transactionType ?? q.transaction_type;
  if (tt) where.transactionType = tt;

  const pt = q.propertyType?.trim().toLowerCase();
  if (pt) {
    const normalized = pt === "house" ? "villa" : pt;
    if (["apartment", "villa", "land", "commercial"].includes(normalized)) {
      where.propertyType = normalized as Prisma.EnumPropertyTypeFilter["equals"];
    }
  }

  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    where.price = {
      ...(q.minPrice !== undefined && { gte: q.minPrice }),
      ...(q.maxPrice !== undefined && { lte: q.maxPrice }),
    };
  }

  if (q.search) {
    conditions.push({
      OR: [
        { title: { contains: q.search, mode: "insensitive" } },
        { caption: { contains: q.search, mode: "insensitive" } },
        { address: { contains: q.search, mode: "insensitive" } },
      ],
    });
  }

  if (q.location) {
    const loc = q.location;
    const ors: Prisma.HouseWhereInput[] = [
      { address: { contains: loc, mode: "insensitive" } },
      { location: { name: { contains: loc, mode: "insensitive" } } },
    ];
    if (/^\d+$/.test(loc)) ors.push({ locationId: Number(loc) });
    conditions.push({ OR: ors });
  }

  if (q.category) {
    conditions.push({
      categories: { some: { category: { name: { equals: q.category, mode: "insensitive" } } } },
    });
  }

  if (conditions.length) where.AND = conditions;
  return where;
};

const listHouses = async (q: ListHouseQuery, userId?: number, forceSellerId?: number) => {
  const where = buildHouseWhere(q);
  if (forceSellerId !== undefined) where.sellerId = forceSellerId;

  const sortKey = SORT_MAP[q.sort] ?? "updatedAt";
  const orderBy = {
    [sortKey]: q.order === "ASC" ? "asc" : "desc",
  } as Prisma.HouseOrderByWithRelationInput;

  const [houses, total] = await prisma.$transaction([
    prisma.house.findMany({
      where,
      orderBy,
      include: houseInclude,
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.house.count({ where }),
  ]);

  const favMap = await getFavoriteMap(userId, houses.map((h) => h.id));

  return {
    houses: houses.map((h) => serializeHouse(h, favMap.get(h.id) ?? null)),
    totalCount: total,
  };
};

const getHouseDetail = async (id: number, userId?: number) => {
  const house = await prisma.house.findUnique({ where: { id }, include: houseInclude });
  if (!house) throw new AppError("House not found", 404, "HOUSE_NOT_FOUND");

  const favMap = await getFavoriteMap(userId, [house.id]);
  return serializeHouse(house, favMap.get(house.id) ?? null);
};

const resolvePropertyType = (input: CreateHouseBody) => {
  const explicit = input.propertyType ?? input.property_type;
  if (explicit) return explicit;

  const candidates = [...(input.categories ?? []), ...(input.category ? [input.category] : [])];
  for (const c of candidates) {
    const s = c.trim().toLowerCase();
    if (s === "apartment" || s === "villa" || s === "land" || s === "commercial") return s;
    if (s === "house") return "villa";
  }
  return "apartment";
};

const resolveCoords = (input: {
  lat?: number | null;
  lng?: number | null;
  location?: CreateHouseBody["location"];
}) => {
  const locArr = Array.isArray(input.location) ? input.location : [];
  const lat = input.lat ?? locArr[0]?.lat ?? null;
  const lng = input.lng ?? locArr[0]?.lng ?? null;
  return { lat, lng };
};

const ensureReferences = async (locationId?: number, discountId?: number) => {
  if (locationId !== undefined) {
    const loc = await prisma.location.findUnique({ where: { id: locationId } });
    if (!loc) throw new AppError("Location not found", 404, "LOCATION_NOT_FOUND");
  }
  if (discountId !== undefined) {
    const discount = await prisma.discount.findUnique({ where: { id: discountId } });
    if (!discount) throw new AppError("Discount not found", 404, "DISCOUNT_NOT_FOUND");
  }
};

const createHouse = async (input: CreateHouseBody, sellerId: number) => {
  const transactionType =
    input.transaction_type ?? input.transactionType ?? ("reservation" as const);
  const propertyType = resolvePropertyType(input);
  const yardType = input.yard_type ?? input.yardType ?? null;
  const { lat, lng } = resolveCoords(input);

  await ensureReferences(input.locationId, input.discountId);

  const categoryNames = [
    ...new Set(
      [...(input.categories ?? []), ...(input.category ? [input.category] : [])]
        .map((c) => c.trim())
        .filter(Boolean)
    ),
  ];

  const house = await prisma.$transaction(async (tx) => {
    const created = await tx.house.create({
      data: {
        title: input.title,
        caption: input.caption ?? "",
        address: input.address,
        price: input.price,
        capacity: input.capacity ?? 0,
        rooms: input.rooms ?? 0,
        bathrooms: input.bathrooms ?? 0,
        parking: input.parking ?? 0,
        propertyType,
        transactionType,
        yardType,
        tags: input.tags ?? [],
        lat,
        lng,
        sellerId,
        locationId: input.locationId ?? null,
        discountId: input.discountId ?? null,
      },
    });

    for (const name of categoryNames) {
      const cat = await tx.category.upsert({
        where: { name },
        update: {},
        create: { name },
      });
      await tx.houseCategory.create({
        data: { houseId: created.id, categoryId: cat.id },
      });
    }

    return tx.house.findUniqueOrThrow({ where: { id: created.id }, include: houseInclude });
  });

  return serializeHouse(house, null);
};

const assertHouseAccess = async (
  id: number,
  actor: { userId: number; role: string },
  includePhotos = false
) => {
  const house = await prisma.house.findUnique({
    where: { id },
    include: { photos: includePhotos ? true : false },
  });
  if (!house) throw new AppError("House not found", 404, "HOUSE_NOT_FOUND");
  if (house.sellerId !== actor.userId && actor.role !== "admin") {
    throw new AppError("you dont have premission", 403, "FORBIDDEN");
  }
  return house;
};

const updateHouse = async (
  id: number,
  actor: { userId: number; role: string },
  input: UpdateHouseBody
) => {
  await assertHouseAccess(id, actor);
  await ensureReferences(input.locationId, input.discountId);

  const data: Prisma.HouseUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.caption !== undefined) data.caption = input.caption;
  if (input.address !== undefined) data.address = input.address;
  if (input.price !== undefined) data.price = input.price;
  if (input.capacity !== undefined) data.capacity = input.capacity;
  if (input.rooms !== undefined) data.rooms = input.rooms;
  if (input.bathrooms !== undefined) data.bathrooms = input.bathrooms;
  if (input.parking !== undefined) data.parking = input.parking;
  if (input.tags !== undefined) data.tags = input.tags;
  if (input.locationId !== undefined) data.locationId = input.locationId;
  if (input.discountId !== undefined) data.discountId = input.discountId;

  const tt = input.transaction_type ?? input.transactionType;
  if (tt !== undefined) data.transactionType = tt;

  const pt = input.propertyType ?? input.property_type;
  if (pt !== undefined) data.propertyType = pt;

  const yt = input.yard_type ?? input.yardType;
  if (yt !== undefined) data.yardType = yt;

  const { lat, lng } = resolveCoords(input);
  if (input.lat !== undefined || input.lng !== undefined || Array.isArray(input.location)) {
    if (lat !== null) data.lat = lat;
    if (lng !== null) data.lng = lng;
  }

  const categoryNames =
    input.categories !== undefined || input.category !== undefined
      ? [
          ...new Set(
            [...(input.categories ?? []), ...(input.category ? [input.category] : [])]
              .map((c) => c.trim())
              .filter(Boolean)
          ),
        ]
      : undefined;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.house.update({ where: { id }, data });

    if (categoryNames !== undefined) {
      await tx.houseCategory.deleteMany({ where: { houseId: id } });
      for (const name of categoryNames) {
        const cat = await tx.category.upsert({
          where: { name },
          update: {},
          create: { name },
        });
        await tx.houseCategory.create({
          data: { houseId: id, categoryId: cat.id },
        });
      }
    }

    return tx.house.findUniqueOrThrow({ where: { id }, include: houseInclude });
  });

  const favMap = await getFavoriteMap(actor.userId, [id]);
  return serializeHouse(updated, favMap.get(id) ?? null);
};

const deleteHouse = async (id: number, actor: { userId: number; role: string }) => {
  const house = await assertHouseAccess(id, actor, true);

  await prisma.house.delete({ where: { id } });

  const photos = (house as { photos?: { url: string }[] }).photos ?? [];
  await Promise.all(
    photos
      .filter((p) => p.url.startsWith("/uploads/house/"))
      .map((p) => deleteHousePhotoFile(p.url).catch(() => undefined))
  );

  return { id };
};

const addHousePhotos = async (
  id: number,
  actor: { userId: number; role: string },
  files: Express.Multer.File[]
) => {
  await assertHouseAccess(id, actor);
  if (!files.length) throw new AppError("photos are required", 400, "FILE_REQUIRED");

  const existingCount = await prisma.housePhoto.count({ where: { houseId: id } });
  const maxSort = await prisma.housePhoto.aggregate({
    where: { houseId: id },
    _max: { sortOrder: true },
  });
  const offset = (maxSort._max.sortOrder ?? -1) + 1;

  const rows = await prisma.$transaction(
    files.map((file, i) =>
      prisma.housePhoto.create({
        data: {
          houseId: id,
          url: getHousePhotoUrl(file),
          sortOrder: offset + i,
          isMain: existingCount === 0 && i === 0,
        },
      })
    )
  );

  return { houseId: id, photos: rows.map((r) => r.url) };
};

const checkAvailability = async (houseId: number, q: HouseAvailabilityQuery) => {
  const house = await prisma.house.findUnique({ where: { id: houseId }, select: { id: true } });
  if (!house) throw new AppError("House not found", 404, "HOUSE_NOT_FOUND");

  const start = new Date(q.startDate);
  const end = new Date(q.endDate);

  const conflict = await prisma.booking.findFirst({
    where: {
      houseId,
      status: { in: ["pending", "confirmed"] },
      checkIn: { lt: end },
      checkOut: { gt: start },
    },
    select: { id: true },
  });

  if (conflict) {
    throw new AppError("House is not available for selected dates", 409, "HOUSE_UNAVAILABLE");
  }

  return { available: true, houseId, startDate: q.startDate, endDate: q.endDate };
};

const listHouseComments = async (houseId: number, q: ListHouseCommentsQuery) => {
  const house = await prisma.house.findUnique({ where: { id: houseId }, select: { id: true } });
  if (!house) throw new AppError("House not found", 404, "HOUSE_NOT_FOUND");

  const where = { houseId };
  const [comments, total] = await prisma.$transaction([
    prisma.comment.findMany({
      where,
      orderBy: { createdAt: q.order === "ASC" ? "asc" : "desc" },
      include: {
        user: { select: { firstName: true, lastName: true, profilePicture: true } },
        parent: {
          include: {
            user: { select: { firstName: true, lastName: true, profilePicture: true } },
          },
        },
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
    })),
    totalCount: total,
  };
};

//controller

const getAllHouses = async (req: Request, res: Response) => {
  const q = res.locals.query as ListHouseQuery;
  const data = await listHouses(q, req.user?.userId);
  sendSuccess(res, data);
};

const getSellerHouses = async (req: Request, res: Response) => {
  const q = res.locals.query as ListHouseQuery;
  const data = await listHouses(q, req.user?.userId, req.user!.userId);
  sendSuccess(res, data);
};

const getHouseById = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await getHouseDetail(id, req.user?.userId);
  sendSuccess(res, data);
};

const getHouseAvailability = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const q = res.locals.query as HouseAvailabilityQuery;
  const data = await checkAvailability(id, q);
  sendSuccess(res, data);
};

const getHouseComments = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const q = res.locals.query as ListHouseCommentsQuery;
  const data = await listHouseComments(id, q);
  sendSuccess(res, data);
};

const postHouse = async (req: Request, res: Response) => {
  const body = req.body as CreateHouseBody;
  const data = await createHouse(body, req.user!.userId);
  sendSuccess(res, data, { statusCode: 201, message: "House created successfully" });
};

const editHouse = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const body = req.body as UpdateHouseBody;
  const data = await updateHouse(id, req.user!, body);
  sendSuccess(res, data, { message: "House updated successfully" });
};

const removeHouse = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const data = await deleteHouse(id, req.user!);
  sendSuccess(res, data, { message: "House deleted successfully" });
};

const uploadHousePhotos = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const data = await addHousePhotos(id, req.user!, files);
  sendSuccess(res, data, { message: "Photos uploaded successfully" });
};

export default {
  getAllHouses,
  getSellerHouses,
  getHouseById,
  getHouseAvailability,
  getHouseComments,
  postHouse,
  editHouse,
  removeHouse,
  uploadHousePhotos,
};
