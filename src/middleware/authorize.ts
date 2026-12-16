import { AppError } from "./response_hanlder.ts";
import type { NextFunction, Request, Response } from "express";

import type { userRole } from "../types/public_Types.ts";

const authorize = (roles: userRole[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const user = req.user;

    if (!user) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }

    if (roles.length && !roles.includes(user.role as userRole)) {
      throw new AppError("you dont have premission", 403, "FORBIDDEN");
    }

    next();
  };
};

export { authorize };
