import { Resend } from "resend";
import config from "../config/index.js";

const resend = config.resendApiKey ? new Resend(config.resendApiKey) : null;

function maskEmail(email: string) {
  const [name = '', domain = ''] = email.split('@');
  if (!domain) return 'unknown';
  const visible = name.slice(0, 2);
  return `${visible}${name.length > 2 ? '***' : '*'}@${domain}`;
}

export async function sendVerificationEmail(to: string, verifyUrl: string, displayName?: string) {
  const subject = "Verify your Iswi profile [Alpha]";
  const greeting = displayName ? `Hi ${displayName},` : "Hi there,";
  const text = `${greeting}

Your Iswi alpha account is pending. Open this link to verify your profile and activate your account:

${verifyUrl}

This link expires in 24 hours. If you did not create an Iswi account, you can safely ignore this email.
`;
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 520px; margin: 0 auto; color: #e2e8f0; background-color: #0f172a; padding: 24px; border-radius: 12px;">

      <div style="background-color: #451a03; border: 1px solid #92400e; border-radius: 10px; padding: 16px 20px; margin-bottom: 24px;">
        <p style="margin: 0 0 8px 0; font-weight: bold; font-size: 14px; color: #fbbf24;">⚠ ALPHA VERSION</p>
        <p style="margin: 0 0 8px 0; font-size: 13px; color: #fde68a;">You are joining an early alpha test of Iswi. This means:</p>
        <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #fde68a; line-height: 1.8;">
          <li><strong>All data may be wiped</strong> — profiles, posts, votes, and content could be reset at any time.</li>
          <li><strong>The blockchain (Iswi-Linc) may be reset</strong> — the ledger could be cleared for structural improvements.</li>
          <li><strong>Features will break</strong> — bugs and rough edges are expected.</li>
          <li><strong>Nothing here is permanent yet</strong> — do not treat any alpha record as official or legally significant.</li>
        </ul>
        <p style="margin: 10px 0 0 0; font-size: 13px; color: #fde68a;">You will be notified and invited to create a permanent account when production launches.</p>
      </div>

      <p style="margin: 0 0 12px 0;">${greeting}</p>
      <p style="margin: 0 0 20px 0;">Your Iswi alpha account is pending. Click the button below to verify your profile and activate your account.</p>

      <p style="margin: 0 0 24px 0;">
        <a href="${verifyUrl}" style="display:inline-block;padding:12px 28px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">
          Verify Iswi Profile
        </a>
      </p>

      <p style="font-size:12px;color:#6b7280;margin:0 0 8px 0;">This link expires in 24 hours. If you did not create an Iswi account, you can safely ignore this email.</p>
      <p style="font-size:11px;color:#4b5563;margin:0;">Iswi NPC · Cape Town, South Africa · <a href="https://iswi.co.za/transparency" style="color:#4b5563;">Current Policies</a></p>
    </div>
  `;

  if (!resend) {
    console.log("[email] No RESEND_API_KEY set. Verification link:", verifyUrl);
    return;
  }

  const { data, error } = await resend.emails.send({
    from: config.email.from,
    to,
    subject,
    text,
    html,
  });

  if (error) {
    console.error("[email] Resend verification failed", {
      to: maskEmail(to),
      from: config.email.from,
      error,
    });
    throw new Error(`Resend error: ${error.message}`);
  }

  console.log("[email] Verification email accepted by Resend", {
    to: maskEmail(to),
    from: config.email.from,
    id: data?.id,
  });

  return data?.id;
}
