import crypto from "node:crypto";
import config from "../config/index.js";
import prisma from "../config/database.js";
import { AppError } from "../utils/helpers.js";

type MatrixLoginResponse = {
  access_token: string;
  user_id: string;
  device_id?: string;
};

type MatrixRegisterResponse = MatrixLoginResponse & {
  home_server?: string;
};

type MatrixError = {
  errcode?: string;
  error?: string;
  session?: string;
  flows?: Array<{ stages: string[] }>;
};

const matrixBaseUrl =
  (config as any).matrix?.baseUrl?.toString().replace(/\/$/, "") ||
  process.env.MATRIX_BASE_URL ||
  "https://matrix.thevote.mariosonline.site";
const matrixBaseUrlFallback =
  String(process.env.MATRIX_BASE_URL_FALLBACK || "").trim().replace(/\/$/, "");
const matrixTlsInsecure =
  String(process.env.MATRIX_TLS_INSECURE || "").trim().toLowerCase() === "true";
if (matrixTlsInsecure) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

const decodeRegistrationSecret = (value?: string) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  // Support plain secret OR base64-encoded secret.
  try {
    const decoded = Buffer.from(raw, "base64").toString("utf8").trim();
    if (/^[a-f0-9]{64}$/i.test(decoded)) return decoded;
  } catch {
    // fall through and use raw value
  }
  return raw;
};

const matrixUserSecret =
  (config as any).matrix?.userSecret?.toString() ||
  process.env.MATRIX_USER_SECRET ||
  decodeRegistrationSecret(process.env.MATRIX_REGISTRATION_SECRET) ||
  config.jwt.secret.toString();

const matrixDeviceName =
  (config as any).matrix?.deviceName?.toString() ||
  process.env.MATRIX_DEVICE_NAME ||
  "The Vote Memos";

const accessCache = new Map<
  string,
  { accessToken: string; userId: string; deviceId?: string; expiresAt: number }
>();
const tokenMaxAgeMs = 7 * 24 * 60 * 60 * 1000;

const makeMatrixUsername = (userId: string) => `thevote_${userId}`;

const makeMatrixPassword = (userId: string) => {
  return crypto
    .createHmac("sha256", matrixUserSecret)
    .update(userId)
    .digest("hex");
};

const parseMatrixJson = async (res: Response) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
};

const extractNetworkReason = (error: unknown) => {
  const err: any = error;
  const message = String(err?.message || "network request failed").trim();
  const causeMessage = String(err?.cause?.message || "").trim();
  const code = String(err?.cause?.code || err?.code || "").trim();
  const parts = [message];
  if (causeMessage && !message.includes(causeMessage)) parts.push(causeMessage);
  if (code) parts.push(`code=${code}`);
  return parts.filter(Boolean).join("; ");
};

const isTlsHandshakeFailure = (error: unknown) => {
  const detail = extractNetworkReason(error).toLowerCase();
  return (
    detail.includes("err_ssl") ||
    detail.includes("ssl routines") ||
    detail.includes("sslv3 alert handshake failure") ||
    detail.includes("tls")
  );
};

const matrixFetch = async (url: string, init: RequestInit, action: string) => {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (
      matrixBaseUrlFallback &&
      url.startsWith(matrixBaseUrl) &&
      isTlsHandshakeFailure(error)
    ) {
      const fallbackUrl = `${matrixBaseUrlFallback}${url.slice(matrixBaseUrl.length)}`;
      try {
        return await fetch(fallbackUrl, init);
      } catch (fallbackError) {
        throw new AppError(
          `${action} failed (${extractNetworkReason(error)}; fallback ${matrixBaseUrlFallback} failed: ${extractNetworkReason(
            fallbackError
          )})`,
          502
        );
      }
    }
    throw new AppError(`${action} failed (${extractNetworkReason(error)})`, 502);
  }
};

const matrixSharedSecret =
  decodeRegistrationSecret(process.env.MATRIX_REGISTRATION_SECRET) ||
  "";

const registerMatrixUserViaSharedSecret = async (
  username: string,
  password: string
): Promise<MatrixRegisterResponse> => {
  const base = `${matrixBaseUrl}/_synapse/admin/v1/register`;

  // Step 1: get nonce
  const nonceRes = await matrixFetch(base, { method: "GET" }, "Matrix nonce request");
  const nonceData = (await parseMatrixJson(nonceRes)) as { nonce?: string } & MatrixError;
  if (!nonceRes.ok || !nonceData?.nonce) {
    throw new AppError(nonceData?.error || "Matrix shared-secret nonce failed", 400);
  }

  // Step 2: POST with HMAC
  // Synapse expects: nonce + \\0 + username + \\0 + password + \\0 + ("admin" | "notadmin")
  // Ref: Synapse shared-secret registration API.
  const admin = "notadmin";
  const mac = crypto
    .createHmac("sha1", matrixSharedSecret)
    .update(`${nonceData.nonce}\0${username}\0${password}\0${admin}`)
    .digest("hex");

  const regRes = await matrixFetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nonce: nonceData.nonce,
      username,
      password,
      admin: false,
      mac,
    }),
  }, "Matrix shared-secret registration");
  const regData = (await parseMatrixJson(regRes)) as MatrixRegisterResponse & MatrixError;
  if (!regRes.ok || !regData?.access_token || !regData?.user_id) {
    throw new AppError(regData?.error || "Matrix shared-secret registration failed", 400);
  }
  return regData;
};

const registerMatrixUser = async (
  username: string,
  password: string
): Promise<MatrixRegisterResponse> => {
  const url = `${matrixBaseUrl}/_matrix/client/v3/register`;
  const attemptRegister = async (session?: string) => {
    const body: any = {
      username,
      password,
      initial_device_display_name: matrixDeviceName,
      auth: { type: "m.login.dummy" },
    };
    if (session) body.auth.session = session;

    const res = await matrixFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }, "Matrix registration");
    const data = (await parseMatrixJson(res)) as MatrixRegisterResponse & MatrixError;
    return { res, data };
  };

  const first = await attemptRegister();
  if (first.res.ok) return first.data;

  if (first.res.status === 401 && first.data.session) {
    const second = await attemptRegister(first.data.session);
    if (second.res.ok) return second.data;
    if (second.data.errcode === "M_USER_IN_USE") {
      throw new AppError("Matrix user exists", 409);
    }
    if (/registration has been disabled/i.test(String(second.data.error || ""))) {
      // Local/dev: allow creating users via Synapse shared-secret registration.
      if (matrixSharedSecret) {
        return await registerMatrixUserViaSharedSecret(username, password);
      }
      throw new AppError(
        "Matrix registration is disabled on the homeserver. Configure MATRIX_USER_SECRET to match the value used in production so existing Matrix users can log in.",
        500
      );
    }
    throw new AppError(second.data.error || "Matrix registration failed", 400);
  }

  if (first.data.errcode === "M_USER_IN_USE") {
    throw new AppError("Matrix user exists", 409);
  }

  if (/registration has been disabled/i.test(String(first.data.error || ""))) {
    if (matrixSharedSecret) {
      return await registerMatrixUserViaSharedSecret(username, password);
    }
    throw new AppError(
      "Matrix registration is disabled on the homeserver. Configure MATRIX_USER_SECRET to match the value used in production so existing Matrix users can log in.",
      500
    );
  }
  throw new AppError(first.data.error || "Matrix registration failed", 400);
};

const loginMatrixUser = async (
  username: string,
  password: string
): Promise<MatrixLoginResponse> => {
  const url = `${matrixBaseUrl}/_matrix/client/v3/login`;
  const attempt = async () => {
    const res = await matrixFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "m.login.password",
        identifier: { type: "m.id.user", user: username },
        password,
        device_display_name: matrixDeviceName,
      }),
    }, "Matrix login");
    const data = (await parseMatrixJson(res)) as MatrixLoginResponse & MatrixError;
    return { res, data };
  };

  let backoffMs = 1000;
  for (let i = 0; i < 5; i++) {
    const { res, data } = await attempt();
    if (res.ok) return data;
    if (res.status === 429) {
      const serverRetryMs = Number((data as any)?.retry_after_ms);
      const waitMs =
        Number.isFinite(serverRetryMs) && serverRetryMs > 0
          ? serverRetryMs
          : backoffMs;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      backoffMs = Math.min(Math.max(backoffMs * 2, waitMs), 30_000);
      continue;
    }
    throw new AppError(data.error || "Matrix login failed", 401);
  }
  throw new AppError("Matrix login rate limited", 429);
};

const validateExistingMatrixToken = async (accessToken: string) => {
  const url = `${matrixBaseUrl}/_matrix/client/v3/account/whoami`;
  const res = await matrixFetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  }, "Matrix whoami");
  const data = await parseMatrixJson(res);
  if (!res.ok) return { ok: false, data };
  return { ok: Boolean((data as any)?.user_id), data };
};

export const getMatrixAccessForUser = async (
  userId: string,
  options: { forceRefresh?: boolean } = {}
) => {
  const cached = accessCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      accessToken: cached.accessToken,
      userId: cached.userId,
      deviceId: cached.deviceId,
      homeserver: matrixBaseUrl,
      username: makeMatrixUsername(userId),
    };
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("User not found", 404);

  if (!options.forceRefresh && user.matrixAccessToken && user.matrixUserId) {
    try {
      const check = await validateExistingMatrixToken(user.matrixAccessToken);
      if (check.ok) {
        const cachedUser = {
          accessToken: user.matrixAccessToken,
          userId: user.matrixUserId,
          deviceId: user.matrixDeviceId || undefined,
          expiresAt: Date.now() + 10 * 60 * 1000,
        };
        accessCache.set(userId, cachedUser);
        return {
          accessToken: cachedUser.accessToken,
          userId: cachedUser.userId,
          deviceId: cachedUser.deviceId,
          homeserver: matrixBaseUrl,
          username: makeMatrixUsername(userId),
        };
      }
    } catch {
      // Fall through to credential-based login/register.
    }
  }

  const matrixUsername = makeMatrixUsername(user.id);
  const matrixPassword = makeMatrixPassword(user.id);
  const persistTokens = async (payload: {
    accessToken: string;
    userId: string;
    deviceId?: string;
  }) => {
    accessCache.set(userId, {
      accessToken: payload.accessToken,
      userId: payload.userId,
      deviceId: payload.deviceId,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    await prisma.user.update({
      where: { id: userId },
      data: {
        matrixAccessToken: payload.accessToken,
        matrixUserId: payload.userId,
        matrixDeviceId: payload.deviceId,
        matrixTokenUpdatedAt: new Date(),
      },
    });
  };

  try {
    const login = await loginMatrixUser(matrixUsername, matrixPassword);
    await persistTokens({
      accessToken: login.access_token,
      userId: login.user_id,
      deviceId: login.device_id,
    });
    return {
      accessToken: login.access_token,
      userId: login.user_id,
      deviceId: login.device_id,
      homeserver: matrixBaseUrl,
      username: matrixUsername,
    };
  } catch (error) {
    if (error instanceof AppError && error.statusCode !== 401) {
      throw error;
    }
  }

  try {
    const registered = await registerMatrixUser(matrixUsername, matrixPassword);
    await persistTokens({
      accessToken: registered.access_token,
      userId: registered.user_id,
      deviceId: registered.device_id,
    });
    return {
      accessToken: registered.access_token,
      userId: registered.user_id,
      deviceId: registered.device_id,
      homeserver: matrixBaseUrl,
      username: matrixUsername,
    };
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 409) {
      const login = await loginMatrixUser(matrixUsername, matrixPassword);
      await persistTokens({
        accessToken: login.access_token,
        userId: login.user_id,
        deviceId: login.device_id,
      });
      return {
        accessToken: login.access_token,
        userId: login.user_id,
        deviceId: login.device_id,
        homeserver: matrixBaseUrl,
        username: matrixUsername,
      };
    }
    throw error;
  }
};
