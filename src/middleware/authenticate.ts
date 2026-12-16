import { verify_accessToken } from "../util/token.util.ts";
import { AppError } from "./response_hanlder.ts";
import type { NextFunction, Request, Response } from "express";

import type { jwtPayload, tokenType } from "../types/public_Types.ts";

const toTokenType = (payload: jwtPayload): tokenType => ({
  userId: payload.id,
  id: payload.id,
  email: payload.email,
  role: payload.role,
  name: payload.name,
  profilePicture: payload.profilePicture ?? null,
  phone: payload.phone,
});

const authenticate = (req: Request, res: Response, next: NextFunction) => {
  const authorization = req.headers["authorization"];
  const [scheme, token] = authorization?.split(" ") ?? [];

  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw new AppError("authentication failed,no token provided", 401, "UNAUTHORIZED");
  }

  const checkToken = verify_accessToken(token) as jwtPayload | null;
  if (!checkToken || !checkToken.id) {
    throw new AppError("the token is expired or invalid", 401, "UNAUTHORIZED");
  }

  req.user = toTokenType(checkToken);
  next();
};

const optionalAuthenticate = (req: Request, _res: Response, next: NextFunction) => {
  const authorization = req.headers.authorization;
  const [scheme, token] = authorization?.split(" ") ?? [];

  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return next();
  }

  try {
    const checkToken = verify_accessToken(token) as jwtPayload | null;
    if (checkToken?.id) req.user = toTokenType(checkToken);
  } catch {}

  return next();
};

export { authenticate, optionalAuthenticate };
