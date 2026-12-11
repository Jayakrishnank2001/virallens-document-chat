
import bcrypt from "bcryptjs";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { Types } from "mongoose";

import User, { type IUserDocument } from "../models/user.model.js";
import RevokedToken from "../models/revoked-token.model.js";
import crypto from "node:crypto";
import SignupOtp from "../models/signup-otp.model.js";
import { sendOtpEmail } from "./mail.service.js";

import type {
    AuthUserPayload,
    RegisterInput,
    LoginInput,
    UpdateProfileInput,
} from "../types/auth.types.js";

const BCRYPT_ROUNDS = 10;
const TOKEN_TTL = "7d";
const TOKEN_COOKIE_NAME = "doculens_token";

interface TokenPayload extends JwtPayload {
    sub: string;
    email: string;
}

interface AuthSession {
    token: string;
    user: AuthUserPayload;
}

class AppError extends Error {
    constructor(
        public statusCode: number,
        message: string
    ) {
        super(message);
        this.name = "AppError";
    }
}

class AuthService {
    private get jwtSecret(): string {
        const secret = process.env.JWT_SECRET;

        if (!secret) {
            throw new Error("JWT_SECRET is not configured");
        }

        return secret;
    }

    private publicUser(user: IUserDocument): AuthUserPayload {
        return {
            id: user._id.toString(),
            email: user.email,
            name: user.name,
            workspaceName: user.workspaceName,
        };
    }

    private createSession(user: IUserDocument): AuthSession {
        const token = jwt.sign(
            {
                sub: user._id.toString(),
                email: user.email,
            },
            this.jwtSecret,
            {
                expiresIn: TOKEN_TTL,
            }
        );

        return {
            token,
            user: this.publicUser(user),
        };
    }

    async register(dto: RegisterInput): Promise<AuthSession> {
        const email = dto.email.trim().toLowerCase();

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            throw new AppError(
                409,
                "An account with this email already exists"
            );
        }

        const hashedPassword = await bcrypt.hash(
            dto.password,
            BCRYPT_ROUNDS
        );

        try {
            const user = await User.create({
                name: dto.name.trim(),
                email,
                password: hashedPassword,
                workspaceName: "DocuLens Knowledge Base",
            });

            return this.createSession(user);
        } catch (error) {
            if (
                typeof error === "object" &&
                error !== null &&
                "code" in error &&
                error.code === 11000
            ) {
                throw new AppError(
                    409,
                    "An account with this email already exists"
                );
            }

            throw error;
        }
    }

    async login(dto: LoginInput): Promise<AuthSession> {
        const email = dto.email.trim().toLowerCase();

        const user = await User.findOne({ email }).select("+password");

        if (!user) {
            throw new AppError(401, "Invalid email or password");
        }

        const passwordMatches = await bcrypt.compare(
            dto.password,
            user.password
        );

        if (!passwordMatches) {
            throw new AppError(401, "Invalid email or password");
        }

        return this.createSession(user);
    }

    async verifyToken(token: string): Promise<TokenPayload> {
        let payload: TokenPayload;

        try {
            const decoded = jwt.verify(
                token,
                this.jwtSecret
            );

            if (
                typeof decoded === "string" ||
                !decoded.sub ||
                !Types.ObjectId.isValid(decoded.sub)
            ) {
                throw new Error("Invalid token payload");
            }

            payload = decoded as TokenPayload;
        } catch {
            throw new AppError(401, "Invalid or expired session");
        }

        const revokedToken = await RevokedToken.exists({ token });

        if (revokedToken) {
            throw new AppError(401, "Session has been logged out");
        }

        return payload;
    }

    async getCurrentUser(token: string): Promise<AuthUserPayload> {
        const payload = await this.verifyToken(token);

        const user = await User.findById(payload.sub);

        if (!user) {
            throw new AppError(401, "Invalid or expired session");
        }

        return this.publicUser(user);
    }

    async logout(token: string): Promise<{ success: boolean }> {
        try {
            const payload = jwt.verify(
                token,
                this.jwtSecret
            ) as TokenPayload;

            if (!payload.exp) {
                return { success: true };
            }

            await RevokedToken.updateOne(
                { token },
                {
                    $set: {
                        token,
                        expiresAt: new Date(payload.exp * 1000),
                    },
                },
                { upsert: true }
            );
        } catch {
            // An invalid or expired token does not need revocation.
        }

        return { success: true };
    }

    async updateProfile(
        userId: string,
        dto: UpdateProfileInput
    ): Promise<AuthUserPayload> {
        const updates: Partial<UpdateProfileInput> = {};

        if (dto.name !== undefined) {
            updates.name = dto.name.trim();
        }

        if (dto.workspaceName !== undefined) {
            updates.workspaceName = dto.workspaceName.trim();
        }

        if (dto.email !== undefined) {
            const email = dto.email.trim().toLowerCase();

            const existingUser = await User.findOne({
                email,
                _id: { $ne: userId },
            });

            if (existingUser) {
                throw new AppError(409, "That email is already in use");
            }

            updates.email = email;
        }

        if (Object.keys(updates).length === 0) {
            throw new AppError(400, "Nothing to update");
        }

        try {
            const user = await User.findByIdAndUpdate(
                userId,
                { $set: updates },
                {
                    new: true,
                    runValidators: true,
                }
            );

            if (!user) {
                throw new AppError(401, "User not found");
            }

            return this.publicUser(user);
        } catch (error) {
            if (
                typeof error === "object" &&
                error !== null &&
                "code" in error &&
                error.code === 11000
            ) {
                throw new AppError(409, "That email is already in use");
            }

            throw error;
        }
    }

    async startSignup(
        name: string,
        email: string,
        password: string
    ) {
        const normalizedEmail = email.toLowerCase().trim();

        const existingUser = await User.findOne({
            email: normalizedEmail,
        });

        if (existingUser) {
            throw new AppError(409, "Email is already registered");
        }

        const otp = crypto
            .randomInt(0, 1000000)
            .toString()
            .padStart(6, "0");

        const [passwordHash, otpHash] = await Promise.all([
            bcrypt.hash(password, BCRYPT_ROUNDS),
            bcrypt.hash(otp, BCRYPT_ROUNDS),
        ]);

        await SignupOtp.findOneAndUpdate(
            { email: normalizedEmail },
            {
                name: name.trim(),
                passwordHash,
                otpHash,
                expiresAt: new Date(Date.now() + 10 * 60 * 1000),
                attempts: 0,
            },
            {
                upsert: true,
                new: true,
                runValidators: true,
                setDefaultsOnInsert: true,
            }
        );

        try {
            await sendOtpEmail({
                email: normalizedEmail,
                otp,
            });
        } catch {
            await SignupOtp.deleteOne({ email: normalizedEmail });

            throw new AppError(500, "Unable to send verification email");
        }

        return {
            message: "Verification OTP sent successfully",
        };
    }

    async verifySignup(email: string, otp: string) {
        const normalizedEmail = email.toLowerCase().trim();

        const signupOtp = await SignupOtp.findOne({
            email: normalizedEmail,
        });

        if (!signupOtp) {
            throw new AppError(400, "OTP not found or expired");
        }

        if (signupOtp.expiresAt.getTime() <= Date.now()) {
            await SignupOtp.deleteOne({ _id: signupOtp._id });

            throw new AppError(400, "OTP has expired");
        }

        if (signupOtp.attempts >= 5) {
            await SignupOtp.deleteOne({ _id: signupOtp._id });

            throw new AppError(429, "Too many incorrect OTP attempts");
        }

        const isOtpValid = await bcrypt.compare(
            otp,
            signupOtp.otpHash
        );

        if (!isOtpValid) {
            signupOtp.attempts += 1;
            await signupOtp.save();

            throw new AppError(400, "Invalid OTP");
        }

        const existingUser = await User.findOne({
            email: normalizedEmail,
        });

        if (existingUser) {
            await SignupOtp.deleteOne({ _id: signupOtp._id });

            throw new AppError(409, "Email is already registered");
        }

        const user = await User.create({
            name: signupOtp.name,
            email: normalizedEmail,
            password: signupOtp.passwordHash,
        });

        await SignupOtp.deleteOne({ _id: signupOtp._id });

        return this.createSession(user);
    }
}

export { TOKEN_COOKIE_NAME, AppError };
export const authService = new AuthService();
