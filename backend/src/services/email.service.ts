import { Resend } from "resend";
import config from "../config/index.js";

const resend = config.resendApiKey ? new Resend(config.resendApiKey) : null;

const APP_DEEP_LINK_SCHEME = process.env.APP_DEEP_LINK_SCHEME || "co.iswi_linc.app";
const ANDROID_APP_PACKAGE = process.env.ANDROID_APP_PACKAGE || "co.iswi_linc.app";

function buildAppOpenLink(webUrl: string) {
  try {
    const parsed = new URL(webUrl);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") return webUrl;
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    const fallback = encodeURIComponent(webUrl);
    return `intent://open${path}#Intent;scheme=${APP_DEEP_LINK_SCHEME};package=${ANDROID_APP_PACKAGE};S.browser_fallback_url=${fallback};end`;
  } catch {
    return webUrl;
  }
}
function maskEmail(email: string) {
  const [name = '', domain = ''] = email.split('@');
  if (!domain) return 'unknown';
  const visible = name.slice(0, 2);
  return `${visible}${name.length > 2 ? '***' : '*'}@${domain}`;
}

export async function sendVerificationEmail(to: string, verifyUrl: string, displayName?: string) {
  const subject = "Verify your Iswi profile [Alpha]";
  const greeting = displayName ? `Hi ${displayName},` : "Hi there,";
  const policiesUrl = `${config.frontendUrl.replace(/\/$/, "")}/transparency`;
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 520px; margin: 0 auto; color: #e2e8f0; background-color: #0f172a; padding: 24px; border-radius: 12px;">

      <div style="background-color: #451a03; border: 1px solid #92400e; border-radius: 10px; padding: 16px 20px; margin-bottom: 24px;">
        <p style="margin: 0 0 8px 0; font-weight: bold; font-size: 14px; color: #fbbf24;">ALPHA VERSION</p>
        <p style="margin: 0 0 8px 0; font-size: 13px; color: #fde68a;">You are joining an early alpha test of Iswi. This means:</p>
        <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #fde68a; line-height: 1.8;">
          <li><strong>All data may be wiped</strong> - profiles, posts, votes, and content could be reset at any time.</li>
          <li><strong>The blockchain (Iswi-Linc) may be reset</strong> - the ledger could be cleared for structural improvements.</li>
          <li><strong>Features will break</strong> - bugs and rough edges are expected.</li>
          <li><strong>Nothing here is permanent yet</strong> - do not treat any alpha record as official or legally significant.</li>
        </ul>
        <p style="margin: 10px 0 0 0; font-size: 13px; color: #fde68a;">You will be notified and invited to create a permanent account when production launches.</p>
      </div>

      <p style="margin: 0 0 12px 0;">${greeting}</p>
      <p style="margin: 0 0 20px 0;">Your Iswi alpha account is pending. Click the button below to verify your profile and activate your account.</p>

      <p style="margin: 0 0 24px 0;">
        <a href="${buildAppOpenLink(verifyUrl)}" style="display:inline-block;padding:12px 28px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">
          Verify Iswi Profile
        </a>
      </p>

      <p style="font-size:12px;color:#6b7280;margin:0 0 8px 0;">This link expires in 24 hours. If you did not create an Iswi account, you can safely ignore this email.</p>
      <p style="font-size:11px;color:#4b5563;margin:0;">Iswi NPC - Cape Town, South Africa - <a href="${policiesUrl}" style="color:#4b5563;">Current Policies</a></p>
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
async function sendHtmlEmail(to: string, subject: string, html: string, logLabel: string) {
  if (!resend) {
    console.log(`[email] No RESEND_API_KEY set. ${logLabel} email would be sent to:`, maskEmail(to));
    return;
  }

  const { data, error } = await resend.emails.send({
    from: config.email.from,
    to,
    subject,
    html,
  });

  if (error) {
    console.error(`[email] Resend ${logLabel} failed`, {
      to: maskEmail(to),
      from: config.email.from,
      error,
    });
    throw new Error(`Resend error: ${error.message}`);
  }

  console.log(`[email] ${logLabel} email accepted by Resend`, {
    to: maskEmail(to),
    from: config.email.from,
    id: data?.id,
  });

  return data?.id;
}

export async function sendIdentityVerificationApprovedEmail(to: string, displayName?: string) {
  const frontendBase = config.frontendUrl.replace(/\/$/, "");
  const setupUrl = `${frontendBase}/auth/login?identity=approved`;
  const policiesUrl = `${frontendBase}/transparency`;
  const greeting = displayName ? `Hi ${displayName},` : "Hi there,";
  const subject = "Iswi-Linc identity verification approved";
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 520px; margin: 0 auto; color: #12321d; background-color: #f7fff9; padding: 24px; border-radius: 12px; border: 1px solid #dceae0;">
      <p style="margin: 0 0 12px 0;">${greeting}</p>
      <p style="margin: 0 0 16px 0;">Your Iswi-Linc identity verification has been approved.</p>
      <p style="margin: 0 0 18px 0;">Your account is still protected until you complete the required authenticator/ZKID setup. This keeps civic actions locked until your approved identity is bound to your secure device unlock.</p>
      <p style="margin: 0 0 24px 0;">
        <a href="${buildAppOpenLink(setupUrl)}" style="display:inline-block;padding:12px 28px;background:#30AD08;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">
          Continue Setup
        </a>
      </p>
      <p style="font-size:12px;color:#3c6f4d;margin:0 0 8px 0;">If you did not request verification, contact Iswi support immediately.</p>
      <p style="font-size:11px;color:#4b5563;margin:0;">Iswi-Linc &middot; <a href="${policiesUrl}" style="color:#4b5563;">Current Policies</a></p>
    </div>
  `;

  return sendHtmlEmail(to, subject, html, "identity approval");
}

export async function sendIdentityVerificationRejectedEmail(to: string, reason: string, displayName?: string) {
  const frontendBase = config.frontendUrl.replace(/\/$/, "");
  const retryUrl = `${frontendBase}/auth/login?identity=rejected`;
  const policiesUrl = `${frontendBase}/transparency`;
  const greeting = displayName ? `Hi ${displayName},` : "Hi there,";
  const safeReason = reason.replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char] || char));
  const subject = "Iswi-Linc identity verification needs attention";
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 520px; margin: 0 auto; color: #12321d; background-color: #fffdf7; padding: 24px; border-radius: 12px; border: 1px solid #f2d28a;">
      <p style="margin: 0 0 12px 0;">${greeting}</p>
      <p style="margin: 0 0 16px 0;">We could not approve your Iswi-Linc identity verification yet.</p>
      <div style="background:#fff7db;border:1px solid #f2af0d;border-radius:8px;padding:12px 14px;margin:0 0 18px 0;">
        <p style="margin:0;font-size:14px;"><strong>Reason:</strong> ${safeReason}</p>
      </div>
      <p style="margin: 0 0 18px 0;">You can sign in and submit updated evidence. Civic actions remain locked until verification and authenticator/ZKID setup are complete.</p>
      <p style="margin: 0 0 24px 0;">
        <a href="${buildAppOpenLink(retryUrl)}" style="display:inline-block;padding:12px 28px;background:#30AD08;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">
          Review And Resubmit
        </a>
      </p>
      <p style="font-size:11px;color:#4b5563;margin:0;">Iswi-Linc &middot; <a href="${policiesUrl}" style="color:#4b5563;">Current Policies</a></p>
    </div>
  `;

  return sendHtmlEmail(to, subject, html, "identity rejection");
}

function escapeHtml(value: string) {
  return value.replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char] || char));
}

export async function sendAccountSuspensionEmail(
  to: string,
  payload: { displayName?: string | null; reasonLabel: string; message: string; clerkNote?: string }
) {
  const frontendBase = config.frontendUrl.replace(/\/$/, "");
  const policiesUrl = `${frontendBase}/transparency`;
  const contactUrl = `${frontendBase}/settings`;
  const greeting = payload.displayName ? `Hi ${escapeHtml(payload.displayName)},` : "Hi there,";
  const subject = "Iswi account suspension notice";
  const safeReason = escapeHtml(payload.reasonLabel);
  const safeMessage = escapeHtml(payload.message);
  const safeClerkNote = payload.clerkNote?.trim() ? escapeHtml(payload.clerkNote.trim()) : "";
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 560px; margin: 0 auto; color: #12321d; background-color: #fffdf7; padding: 24px; border-radius: 12px; border: 1px solid #f2d28a;">
      <p style="margin: 0 0 12px 0;">${greeting}</p>
      <p style="margin: 0 0 16px 0;">Your Iswi account has been suspended pending resolution with the clerk team.</p>
      <div style="background:#fff7db;border:1px solid #f2af0d;border-radius:8px;padding:12px 14px;margin:0 0 18px 0;">
        <p style="margin:0 0 8px 0;font-size:14px;"><strong>Reason:</strong> ${safeReason}</p>
        <p style="margin:0;font-size:14px;">${safeMessage}</p>
      </div>
      ${safeClerkNote ? `<p style="margin: 0 0 18px 0;"><strong>Clerk note:</strong> ${safeClerkNote}</p>` : ""}
      <p style="margin: 0 0 18px 0;">Please contact admin@iswi.co.za so we can review the issue and work toward a resolution that is fair to you and safe for the community.</p>
      <p style="margin: 0 0 24px 0;">
        <a href="${buildAppOpenLink(contactUrl)}" style="display:inline-block;padding:12px 28px;background:#30AD08;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">
          Open Iswi-Linc
        </a>
      </p>
      <p style="font-size:11px;color:#4b5563;margin:0;">Iswi-Linc &middot; <a href="${policiesUrl}" style="color:#4b5563;">Current Policies</a></p>
    </div>
  `;

  return sendHtmlEmail(to, subject, html, "account suspension");
}