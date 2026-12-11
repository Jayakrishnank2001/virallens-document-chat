
import type { RequestHandler } from "express";

import { authService, AppError, TOKEN_COOKIE_NAME } from "../services/auth.service.js";
import type { AuthenticatedRequest } from "../types/auth.types.js";

export const authMiddleware: RequestHandler = async (
  req,
  _res,
  next
) => {
  try {
    const cookieToken = req.cookies?.[TOKEN_COOKIE_NAME];

    // Bearer token is also supported for API clients.
    const authorization = req.headers.authorization;

    const bearerToken = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    const token = cookieToken || bearerToken;

    if (!token) {
      throw new AppError(401, "Missing access token");
    }

    const user = await authService.getCurrentUser(token);

    (req as AuthenticatedRequest).user = user;

    next();
  } catch (error) {
    next(error);
  }
};
