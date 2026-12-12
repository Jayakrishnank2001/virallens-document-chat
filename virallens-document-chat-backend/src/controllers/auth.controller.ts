
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import {
    authService,
    TOKEN_COOKIE_NAME,
} from "../services/auth.service.js";

import { type AuthenticatedRequest } from "../types/auth.types.js";

const registerSchema = z.object({
    name: z.string().trim().min(2, "Name must contain at least 2 characters").max(100),
    email: z.string().trim().email("Invalid email address"),
    password: z.string().min(8, "Password must contain at least 8 characters"),
});

const loginSchema = z.object({
    email: z.string().trim().email("Invalid email address"),
    password: z.string().min(1, "Password is required"),
});

const updateProfileSchema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().optional(),
    workspaceName: z.string().trim().min(2).max(100).optional(),
}).refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    { message: "At least one field must be provided" }
);

const startSignupSchema = z.object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: z.string().min(8),
});

const verifySignupSchema = z.object({
    email: z.string().email(),
    otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

const cookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
});

const clearCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
});

export const register = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const dto = registerSchema.parse(req.body);

        const session = await authService.register(dto);

        res.cookie(
            TOKEN_COOKIE_NAME,
            session.token,
            cookieOptions()
        );

        res.status(201).json({
            success: true,
            message: "Account created successfully",
            token: session.token,
            user: session.user,
        });
    } catch (error) {
        next(error);
    }
};

export const login = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const dto = loginSchema.parse(req.body);

        const session = await authService.login(dto);

        res.cookie(
            TOKEN_COOKIE_NAME,
            session.token,
            cookieOptions()
        );

        res.status(200).json({
            success: true,
            message: "Login successful",
            token: session.token,
            user: session.user,
        });
    } catch (error) {
        next(error);
    }
};

export const getMe = (
    req: AuthenticatedRequest,
    res: Response
): void => {
    res.status(200).json({
        success: true,
        user: req.user,
    });
};

export const updateProfile = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const dto = updateProfileSchema.parse(req.body);

        const user = await authService.updateProfile(
            req.user!.id,
            dto
        );

        res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            user,
        });
    } catch (error) {
        next(error);
    }
};

export const logout = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const token =
            req.cookies?.[TOKEN_COOKIE_NAME] ||
            (req.headers.authorization?.startsWith("Bearer ")
                ? req.headers.authorization.slice(7)
                : "");

        if (token) {
            await authService.logout(token);
        }

        res.clearCookie(
            TOKEN_COOKIE_NAME,
            clearCookieOptions()
        );

        res.status(200).json({
            success: true,
            message: "Logged out successfully",
        });
    } catch (error) {
        next(error);
    }
};

export const startSignup = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const data = startSignupSchema.parse(req.body);

        const result = await authService.startSignup(
            data.name,
            data.email,
            data.password
        );

        res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
};

export const verifySignup = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const data = verifySignupSchema.parse(req.body);

        const result = await authService.verifySignup(
            data.email,
            data.otp
        );

        res.cookie(TOKEN_COOKIE_NAME, result.token, cookieOptions());

        res.status(201).json({
            success: true,
            message: "Account created successfully",
            token: result.token,
            user: result.user,
        });
    } catch (error) {
        next(error);
    }
};
