interface SendOtpEmailParams {
  email: string;
  otp: string;
}

export const sendOtpEmail = async ({
  email,
  otp,
}: SendOtpEmailParams): Promise<void> => {
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;

  // Development fallback
  if (process.env.NODE_ENV !== "production") {
    console.log(`Signup OTP for ${email}: ${otp}`);
  }

  if (!apiKey || !fromEmail) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email service is not configured");
    }

    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [email],
      subject: "Verify your email address",
      html: `
        <div>
          <h2>Email Verification</h2>
          <p>Your verification code is:</p>
          <h1>${otp}</h1>
          <p>This code expires in 10 minutes.</p>
        </div>
      `,
    }),
  });

  if (!response.ok) {
    throw new Error("Failed to send verification email");
  }
};