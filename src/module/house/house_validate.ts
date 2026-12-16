import z from "zod";

const compact = (v: string) => v.trim().toLowerCase().replace(/[\s_-]+/g, "");

export const normalizeTransactionType = (value: unknown) => {
  if (typeof value !== "string") return value;
  const s = value.trim().toLowerCase().replace(/[\s_-]+/g, "_");
  if (s === "sell" || s === "for_sale") return "direct_purchase";
  return s;
};

const transactionTypeOptional = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? undefined : normalizeTransactionType(v)),
  z.enum(["reservation", "rental", "mortgage", "direct_purchase"]).optional()
);

const normalizePropertyType = (v: string) => {
  const s = compact(v);
  if (s === "house") return "villa";
  return s;
};

const propertyTypeOptional = z.preprocess(
  (v) =>
    v === undefined || v === null || v === ""
      ? undefined
      : typeof v === "string"
        ? normalizePropertyType(v)
        : v,
  z.enum(["apartment", "villa", "land", "commercial"]).optional()
);

const YARD_MAP: Record<string, string> = {
  privateyard: "PrivateYard",
  sharedyard: "SharedYard",
  backyard: "Backyard",
  noyard: "NoYard",
};

const yardTypeOptional = z.preprocess(
  (v) => {
    if (v === undefined || v === null || v === "") return undefined;
    if (typeof v === "string") return YARD_MAP[compact(v)] ?? v;
    return v;
  },
  z.enum(["PrivateYard", "SharedYard", "Backyard", "NoYard"]).optional()
);

const optionalNumber = z.preprocess(
  (v) => (v === null || v === "" ? undefined : v),
  z.coerce.number().optional()
);

const orderField = z
  .string()
  .optional()
  .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC"));

const baseListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  sort: z.enum(["last_updated", "price", "area", "created_at"]).optional().default("last_updated"),
  order: orderField,
  transactionType: transactionTypeOptional,
  transaction_type: transactionTypeOptional,
  location: z.string().trim().optional(),
  maxPrice: optionalNumber,
  minPrice: optionalNumber,
  search: z.string().trim().optional(),
  propertyType: z.string().trim().optional(),
  category: z.string().trim().optional(),
});

export const listHouseSchema = { query: baseListQuery };

export const listSellerHouseSchema = {
  query: baseListQuery.extend({
    limit: z.coerce.number().int().min(1).max(100).default(6),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
  }),
};

export const houseIdSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
};

const houseBody = z.object({
  title: z.string().trim().min(1),
  price: z.coerce.number().int().min(0),
  capacity: z.coerce.number().int().min(0).optional(),
  transaction_type: transactionTypeOptional,
  transactionType: transactionTypeOptional,
  categories: z.array(z.string().trim().min(1)).optional(),
  propertyType: propertyTypeOptional,
  property_type: propertyTypeOptional,
  category: z.string().trim().min(1).optional(),
  caption: z.string().trim().optional(),
  address: z.string().trim().min(1),
  lat: optionalNumber,
  lng: optionalNumber,
  location: z
    .union([
      z.array(
        z.object({
          lat: optionalNumber,
          lng: optionalNumber,
        })
      ),
      z.string().trim(),
    ])
    .optional(),
  rooms: z.coerce.number().int().min(0).optional(),
  bathrooms: z.coerce.number().int().min(0).optional(),
  parking: z.coerce.number().int().min(0).optional(),
  yard_type: yardTypeOptional,
  yardType: yardTypeOptional,
  tags: z.array(z.string().trim().min(1)).optional(),
  photos: z.unknown().optional(),
  existingPhotos: z.unknown().optional(),
  locationId: z.coerce.number().int().positive().optional(),
  discountId: z.coerce.number().int().positive().optional(),
});

export const createHouseSchema = { body: houseBody };

const updateHouseBody = houseBody.partial().refine((v) => Object.keys(v).length > 0, {
  message: "At least one field must be provided",
});

export const updateHouseSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
  body: updateHouseBody,
};

export const houseAvailabilitySchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: z
    .object({
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD"),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD"),
    })
    .refine((v) => !Number.isNaN(Date.parse(v.startDate)) && !Number.isNaN(Date.parse(v.endDate)), {
      message: "invalid date",
    })
    .refine((v) => new Date(v.endDate) > new Date(v.startDate), {
      message: "endDate must be after startDate",
    }),
};

export const listHouseCommentsSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    order: z
      .string()
      .optional()
      .transform((v) => (v?.toUpperCase() === "ASC" ? "ASC" : "DESC")),
  }),
};

export type ListHouseQuery = z.infer<typeof baseListQuery>;
export type CreateHouseBody = z.infer<typeof houseBody>;
export type UpdateHouseBody = z.infer<typeof updateHouseBody>;
export type HouseAvailabilityQuery = z.infer<typeof houseAvailabilitySchema.query>;
export type ListHouseCommentsQuery = z.infer<typeof listHouseCommentsSchema.query>;
