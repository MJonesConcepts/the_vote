import { Resend } from "resend";
import config from "../config/index.js";

const resend = config.resendApiKey ? new Resend(config.resendApiKey) : null;

export async function sendVerificationEmail(to: string, verifyUrl: string, displayName?: string) {
  const subject = "Verify your Iswi profile";
  const greeting = displayName ? `Hi ${displayName},` : "Hi there,";
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.5; max-width: 480px; margin: 0 auto;">
      <p>${greeting}</p>
      <p>Your Iswi account is pending. Click the button below to verify your profile and activate your account.</p>
      <p>
        <a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">
          Verify Iswi Profile
        </a>
      </p>
      <p style="font-size:12px;color:#6b7280;">This link expires in 24 hours. If you did not create an Iswi account, you can safely ignore this email.</p>
    </div>
  `;

  if (!resend) {
    console.log("[email] No RESEND_API_KEY set. Verification link:", verifyUrl);
    return;
  }

  const { error } = await resend.emails.send({
    from: config.email.from,
    to,
    subject,
    html,
  });

  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
}
