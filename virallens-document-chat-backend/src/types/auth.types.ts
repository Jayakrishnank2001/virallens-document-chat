
import type { Request } from "express";

export interface AuthUserPayload {
  id: string;
  email: string;
  name: string;
  workspaceName: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUserPayload;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface UpdateProfileInput {
  name?: string | undefined;
  email?: string | undefined;
  workspaceName?: string | undefined;
}