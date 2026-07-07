import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { User } from "./types";

const JWT_SECRET = process.env.JWT_SECRET || "controleobra-secret-local";

export interface AuthenticatedRequest extends Request {
  user?: Pick<User, "id" | "name" | "username" | "role" | "active">;
}

export function createToken(user: User) {
  return jwt.sign(
    {
      sub: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      active: user.active,
    },
    JWT_SECRET,
    { expiresIn: "12h" },
  );
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ message: "Sessão inválida. Faça login novamente." });
    return;
  }

  const token = authHeader.replace("Bearer ", "");

  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthenticatedRequest["user"] & {
      sub: string;
    };

    req.user = {
      id: payload.sub,
      name: payload.name,
      username: payload.username,
      role: payload.role,
      active: payload.active,
    };
    next();
  } catch {
    res.status(401).json({ message: "Token expirado ou inválido." });
  }
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== "admin") {
    res.status(403).json({ message: "Apenas administradores podem executar esta ação." });
    return;
  }

  next();
}
