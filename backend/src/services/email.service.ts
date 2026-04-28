import nodemailer from "nodemailer";
import config from "../config/index.js";

const hasSmtpConfig =
  Boolean(config.email.host) &&
  Boolean(config.email.user) &&
  Boolean(config.email.pass);

const transport = hasSmtpConfig
  ? nodemailer.createTransport({
      host: config.email.host,
      port: config.email.port,
      secure: config.email.port === 465,
      auth: {
        type: 'login',
        user: config.email.user,
        pass: config.email.pass,
      },
      tls: {
        rejectUnauthorized: false,
      },
    })
  : null;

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

  if (!transport) {
    console.log("[email] Verification link:", verifyUrl);
    return;
  }

  await transport.sendMail({
    from: config.email.from,
    to,
    subject,
    html,
  });
}
