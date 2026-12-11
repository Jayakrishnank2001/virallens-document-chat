import mongoose, { Schema, type Document } from "mongoose";

export interface ISignupOtp extends Document {
  email: string;
  name: string;
  passwordHash: string;
  otpHash: string;
  expiresAt: Date;
  attempts: number;
}

const signupOtpSchema = new Schema<ISignupOtp>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    collection: "signup_otps",
  }
);

// Automatically delete expired OTP records.
signupOtpSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

const SignupOtp = mongoose.model<ISignupOtp>(
  "SignupOtp",
  signupOtpSchema
);

export default SignupOtp;