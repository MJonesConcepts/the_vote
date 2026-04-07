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
        user: config.email.user,
        pass: config.email.pass,
      },
    })
  : null;

export async function sendVerificationEmail(to: string, verifyUrl: string, displayName?: string) {
  const subject = "Verify your email for The Vote";
  const greeting = displayName ? `Hi ${displayName},` : "Hi there,";
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.5;">
      <p>${greeting}</p>
      <p>Thanks for creating your account. Please verify your email to finish setup.</p>
      <p>
        <a href="${verifyUrl}" style="display:inline-block;padding:10px 16px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:6px;">
          Verify Email
        </a>
      </p>
      <p style="font-size:12px;color:#6b7280;">If you did not create this account, you can ignore this email.</p>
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
