import { Request } from "express";

export type userRole = "buyer" | "seller" | "admin";

export const AccountType = {
  buyer: "buyer",
  seller: "seller",
  admin: "admin",
} as const;

export type jwtPayload = {
  id: number;
  email: string;
  role: userRole;
  name: string;
  profilePicture: string | null;
  phone: string;
};

export type tokenType = jwtPayload & {
  userId: number;
};

export interface AuthRequest extends Request {
  user?: tokenType;
}
