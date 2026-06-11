import config from "../config/index.js";
import prisma from "../config/database.js";
import { AppError } from "../utils/helpers.js";
import { getMatrixAccessForUser } from "./matrixAuth.service.js";
import jwt from "jsonwebtoken";
import https from "node:https";
import { URL } from "node:url";

type LivekitTokenResponse = {
  url?: string;
  livekit_service_url?: string;
  livekitUrl?: string;
  jwt?: string;
  token?: string;
  access_token?: string;
  roomId?: string;
};

export type CallPreflightStatus = {
  mode: "matrix-livekit" | "direct-livekit";
  ready: boolean;
  message: string;
  issues: string[];
  warnings: string[];
  config: {
    callsEnabled: boolean;
    livekitUrlConfigured: boolean;
    livekitKeyConfigured: boolean;
    livekitSecretConfigured: boolean;
    usingDefaultLivekitKey: boolean;
  };
};

type OpenIdTokenResponse = {
  access_token?: string;
  token_type?: string;
  matrix_server_name?: string;
  expires_in?: number;
  error?: string;
};

type OpenIdTokenAttemptResult =
  | { ok: true; token: OpenIdTokenResponse }
  | { ok: false; error: string; status: number };

type LivekitAuthToken =
  | { label: "openid_token"; token: OpenIdTokenResponse }
  | { label: "access_token"; token: string };

const matrixBaseUrl =
  (config as any).matrix?.baseUrl?.toString().replace(/\/$/, "") ||
  process.env.MATRIX_BASE_URL ||
  "https://matrix.iswi.co.za";
const matrixBaseUrlFallback =
  String(process.env.MATRIX_BASE_URL_FALLBACK || "").trim().replace(/\/$/, "");
const matrixTlsInsecure =
  String(process.env.MATRIX_TLS_INSECURE || "").trim().toLowerCase() === "true";
if (matrixTlsInsecure) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

const matrixRtcUrl =
  (config as any).matrix?.rtcUrl?.toString().replace(/\/$/, "") ||
  process.env.MATRIX_RTC_URL ||
  "https://rtc.iswi.co.za";
const matrixRtcAuthUrl =
  (config as any).matrix?.rtcAuthUrl?.toString().replace(/\/$/, "") ||
  process.env.MATRIX_RTC_AUTH_URL ||
  matrixRtcUrl;
const matrixRtcAuthUrlFallback =
  String(process.env.MATRIX_RTC_AUTH_URL_FALLBACK || "").trim().replace(/\/$/, "");
const matrixOpenIdBaseUrl =
  (config as any).matrix?.openIdBaseUrl?.toString().replace(/\/$/, "") ||
  process.env.MATRIX_OPENID_BASE_URL ||
  matrixBaseUrl;
const matrixOpenIdBaseUrlFallback =
  String(process.env.MATRIX_OPENID_BASE_URL_FALLBACK || "").trim().replace(/\/$/, "");
const matrixRtcAuthMode =
  (config as any).matrix?.rtcAuthMode?.toString() ||
  process.env.MATRIX_RTC_AUTH_MODE ||
  "auto";
const matrixServerName =
  (config as any).matrix?.serverName?.toString() ||
  process.env.MATRIX_SERVER_NAME ||
  new URL(matrixOpenIdBaseUrl).host;
const livekitKey =
  (config as any).matrix?.livekitKey?.toString() || process.env.LIVEKIT_KEY || "matrix-rtc";
const livekitSecret =
  (config as any).matrix?.livekitSecret?.toString() || process.env.LIVEKIT_SECRET || "";
const livekitUrl = String(process.env.LIVEKIT_URL || "").trim();
const livekitTokenTtlSeconds = Number(process.env.LIVEKIT_TOKEN_TTL || 3600);
const useDirectLivekit = matrixRtcAuthMode === "livekit";
const allowDirectLivekitFallback =
  String(process.env.MATRIX_ALLOW_DIRECT_LIVEKIT_FALLBACK || "true").trim().toLowerCase() !==
  "false";
const matrixCallsEnabled =
  String(process.env.MATRIX_CALLS_ENABLED || "true")
    .trim()
    .toLowerCase() === "true";
const hasExplicitDirectLivekitConfig = Boolean(livekitSecret && livekitUrl);

const parseJson = async (res: Response) => {
  const text = await res.text();
  try {
    return { ...(JSON.parse(text) || {}), rawText: text };
  } catch {
    return { error: text, rawText: text };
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

const shouldFallbackToDirectLivekit = (reason: string) => {
  if (!hasExplicitDirectLivekitConfig || !allowDirectLivekitFallback) return false;
  const lowered = String(reason || "").toLowerCase();
  return (
    lowered.includes("err_ssl") ||
    lowered.includes("ssl routines") ||
    lowered.includes("sslv3 alert handshake failure") ||
    lowered.includes("tls")
  );
};

const resolveDirectLivekitUrl = () => {
  const raw = String(livekitUrl || matrixRtcUrl).trim();
  if (!raw) return `wss://${new URL(matrixRtcUrl).host}`;
  try {
    const parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (parsed.protocol === "ws:" || parsed.protocol === "wss:") {
      return `${parsed.protocol}//${parsed.host}${parsed.pathname}${parsed.search}`;
    }
    const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    return `${wsProtocol}//${parsed.host}${parsed.pathname}${parsed.search}`;
  } catch {
    return `wss://${new URL(matrixRtcUrl).host}`;
  }
};

const matrixFetch = async (
  url: string,
  init: RequestInit,
  action: string,
  baseUrl?: string,
  fallbackBaseUrl?: string
) => {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (
      baseUrl &&
      fallbackBaseUrl &&
      url.startsWith(baseUrl) &&
      isTlsHandshakeFailure(error)
    ) {
      const fallbackUrl = `${fallbackBaseUrl}${url.slice(baseUrl.length)}`;
      try {
        return await fetch(fallbackUrl, init);
      } catch (fallbackError) {
        throw new AppError(
          `${action} failed (${extractNetworkReason(error)}; fallback ${fallbackBaseUrl} failed: ${extractNetworkReason(
            fallbackError
          )})`,
          502
        );
      }
    }
    throw new AppError(`${action} failed (${extractNetworkReason(error)})`, 502);
  }
};

const postJson = async (url: string, body: unknown, headers: Record<string, string>) => {
  const bodyString = JSON.stringify(body);
  const parsed = new URL(url);
  const options: https.RequestOptions = {
    method: "POST",
    hostname: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 443,
    path: parsed.pathname + parsed.search,
    rejectUnauthorized: !matrixTlsInsecure,
    headers: {
      ...headers,
      "Content-Type": "application/json",
      "Accept": "application/json",
      "Content-Length": Buffer.byteLength(bodyString).toString(),
    },
  };

  return await new Promise<{ status: number; text: string }>((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        resolve({ status: res.statusCode || 0, text: data });
      });
    });
    req.on("error", reject);
    req.write(bodyString);
    req.end();
  });
};

const ensureConversation = async (conversationId: string, userId: string) => {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      OR: [{ initiatorId: userId }, { receiverId: userId }],
    },
    include: {
      initiator: true,
      receiver: true,
    },
  });
  if (!conversation) throw new AppError("Conversation not found", 404);
  return conversation;
};

const createMatrixRoom = async (
  accessToken: string,
  inviteMatrixUserId: string,
  conversationId: string
) => {
  const res = await matrixFetch(`${matrixBaseUrl}/_matrix/client/v3/createRoom`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: `Iswi Memos · ${conversationId}`,
      is_direct: true,
      preset: "private_chat",
      invite: [inviteMatrixUserId],
    }),
  }, "Matrix create room", matrixBaseUrl, matrixBaseUrlFallback);
  const data = await parseJson(res);
  if (!res.ok || !data?.room_id) {
    throw new AppError(data?.error || "Unable to create Matrix room", 400);
  }
  return data.room_id as string;
};

const joinMatrixRoom = async (accessToken: string, roomId: string) => {
  const res = await matrixFetch(
    `${matrixBaseUrl}/_matrix/client/v3/join/${encodeURIComponent(roomId)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    },
    "Matrix join room",
    matrixBaseUrl,
    matrixBaseUrlFallback
  );
  if (res.ok) return;
  const data = await parseJson(res);
  if (data?.errcode === "M_UNKNOWN" || data?.errcode === "M_FORBIDDEN") {
    throw new AppError(data?.error || "Unable to join Matrix room", 403);
  }
};

const validateMatrixAccessToken = async (accessToken: string) => {
  const res = await matrixFetch(`${matrixBaseUrl}/_matrix/client/v3/account/whoami`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  }, "Matrix whoami", matrixBaseUrl, matrixBaseUrlFallback);
  const data = await parseJson(res);
  if (!res.ok) return { ok: false, status: res.status, data };
  return { ok: Boolean((data as any)?.user_id), status: res.status, data };
};

const requestOpenIdToken = async (
  accessToken: string,
  userId: string
): Promise<OpenIdTokenResponse> => {
  const attempt = async (version: "v3" | "r0"): Promise<OpenIdTokenAttemptResult> => {
    const res = await matrixFetch(
      `${matrixBaseUrl}/_matrix/client/${version}/user/${encodeURIComponent(
        userId
      )}/openid/request_token`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      },
      `Matrix OpenID token (${version})`,
      matrixBaseUrl,
      matrixBaseUrlFallback
    );
    const data = (await parseJson(res)) as OpenIdTokenResponse & { rawText?: string };
    if (!res.ok || !data?.access_token) {
      const details =
        data?.error ||
        (data?.rawText && data.rawText.trim()) ||
        `status ${res.status}`;
      return { ok: false, error: `${version}: ${details}`, status: res.status };
    }
    return { ok: true, token: data as OpenIdTokenResponse };
  };

  const errors: string[] = [];
  for (const version of ["v3", "r0"] as const) {
    const result = await attempt(version);
    if (result.ok) return result.token;
    errors.push(result.error);
  }

  throw new AppError(
    `OpenID token request failed (${errors.join(" | ")})`,
    400
  );
};

const validateOpenIdToken = async (openIdToken: string) => {
  const res = await matrixFetch(
    `${matrixOpenIdBaseUrl}/_matrix/federation/v1/openid/userinfo?access_token=${encodeURIComponent(
      openIdToken
    )}`,
    { method: "GET" },
    "Matrix OpenID userinfo",
    matrixOpenIdBaseUrl,
    matrixOpenIdBaseUrlFallback
  );
  const data = await parseJson(res);
  if (!res.ok) {
    const details =
      (data as any)?.error ||
      (data as any)?.rawText ||
      `status ${res.status}`;
    throw new AppError(
      `OpenID userinfo failed on ${matrixOpenIdBaseUrl} (${details})`,
      res.status || 400
    );
  }
};

const createLivekitJwt = (roomId: string, userId: string) => {
  if (!livekitSecret) {
    throw new AppError("LIVEKIT_SECRET is not configured", 500);
  }
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: livekitKey,
    sub: userId,
    nbf: now,
    exp: now + livekitTokenTtlSeconds,
    video: {
      room: roomId,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
    },
  };
  return jwt.sign(payload, livekitSecret, { algorithm: "HS256" });
};

const requestLivekitToken = async (
  authTokens: LivekitAuthToken[],
  roomId: string,
  userId: string,
  deviceId?: string
): Promise<LivekitTokenResponse> => {
  const baseBodyV1 = {
    room: roomId,
    device_id: deviceId || userId,
  };

  const attempt = async (
    baseUrl: string,
    path: string,
    authToken: LivekitAuthToken
  ): Promise<{ ok: true; data: LivekitTokenResponse } | { ok: false; error: string }> => {
    const base = `${baseUrl}${path}`;
    const openIdTokenObject =
      authToken.label === "openid_token" ? authToken.token : null;
    const bearer =
      authToken.label === "access_token"
        ? authToken.token
        : authToken.token?.access_token || "";
    const body =
      authToken.label === "openid_token"
        ? {
            ...baseBodyV1,
            openid_token:
              openIdTokenObject && Object.keys(openIdTokenObject).length > 0
                ? {
                    access_token: openIdTokenObject.access_token,
                    expires_in: openIdTokenObject.expires_in,
                    matrix_server_name: openIdTokenObject.matrix_server_name,
                    token_type: openIdTokenObject.token_type,
                  }
                : {
                    access_token: bearer,
                  },
          }
        : { ...baseBodyV1, access_token: bearer };
    const url = base;
    const headers: Record<string, string> = {
      "User-Agent": "Mozilla/5.0 (Linux; x64)",
    };
    if (bearer) {
      headers.Authorization = `Bearer ${bearer}`;
    }
    let status = 0;
    let text = '';
    try {
      const response = await postJson(url, body, headers);
      status = response.status;
      text = response.text;
    } catch (error: any) {
      const networkMessage = String(error?.message || 'network request failed');
      return {
        ok: false,
        error: `LiveKit auth network error (${networkMessage}) [${authToken.label}]`,
      };
    }
    const data = (() => {
      try {
        return { ...(JSON.parse(text) || {}), rawText: text };
      } catch {
        return { error: text, rawText: text };
      }
    })() as LivekitTokenResponse & { error?: string; rawText?: string };
    if (status < 200 || status >= 300) {
      const details =
        data?.error ||
        (data?.rawText && data.rawText.trim()) ||
        `status ${status}`;
      return {
        ok: false,
        error: `LiveKit auth failed (${details}) [${authToken.label}]`,
      };
    }
    return { ok: true, data };
  };

  const trimmedRtcAuthUrl = matrixRtcAuthUrl.replace(/\/$/, "");
  const rtcBases = [trimmedRtcAuthUrl, matrixRtcAuthUrlFallback].filter(
    (v, i, arr) => Boolean(v) && arr.indexOf(v) === i
  );
  const paths = ["/sfu/get"];
  const errors: string[] = [];
    for (const baseUrl of rtcBases) {
      for (const path of paths) {
        for (const authToken of authTokens) {
          const result = await attempt(baseUrl, path, authToken);
          if (result.ok) return result.data;
          errors.push(result.error);
        }
      }
    }

  throw new AppError(errors.filter(Boolean).join(" | ") || "LiveKit auth failed", 400);
};

const buildDirectLivekitSession = (conversationId: string, userId: string) => {
  const roomId = `iswi_conv_${conversationId}`;
  const participantIdentity = `iswi_${userId}`;
  const token = createLivekitJwt(roomId, participantIdentity);
  return {
    url: resolveDirectLivekitUrl(),
    token,
    roomId,
  };
};

const buildMatrixLivekitSession = async (
  conversation: Awaited<ReturnType<typeof ensureConversation>>,
  userId: string
) => {
  const caller = await getMatrixAccessForUser(userId);
  const peerId =
    conversation.initiatorId === userId ? conversation.receiverId : conversation.initiatorId;
  const peer = await getMatrixAccessForUser(peerId);
  let roomId = String(conversation.matrixRoomId || "").trim();

  if (!roomId) {
    roomId = await createMatrixRoom(caller.accessToken, peer.userId, conversation.id);
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { matrixRoomId: roomId },
    });
  }

  const joinIfNeeded = async (accessToken: string) => {
    try {
      await joinMatrixRoom(accessToken, roomId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || "");
      if (!/already|joined/i.test(message)) {
        throw error;
      }
    }
  };

  await joinIfNeeded(caller.accessToken);
  await joinIfNeeded(peer.accessToken);

  const openIdToken = await requestOpenIdToken(caller.accessToken, caller.userId);
  if (openIdToken.access_token) {
    await validateOpenIdToken(openIdToken.access_token);
  }

  const livekit = await requestLivekitToken(
    [
      { label: "openid_token", token: openIdToken },
      { label: "access_token", token: caller.accessToken },
    ],
    roomId,
    caller.userId,
    caller.deviceId
  );
  const token = livekit.jwt || livekit.token || livekit.access_token;
  if (!token) {
    throw new AppError("LiveKit auth did not return a token", 502);
  }

  return {
    url: normalizeLivekitServerUrl(livekit.url || livekit.livekit_service_url || livekit.livekitUrl),
    token,
    roomId,
  };
};

const normalizeLivekitServerUrl = (value?: string | null) => {
  const raw = String(value || "").trim();
  if (!raw) return `wss://${new URL(matrixRtcUrl).host}`;
  try {
    const parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (parsed.protocol === "ws:" || parsed.protocol === "wss:") {
      return `${parsed.protocol}//${parsed.host}${parsed.pathname}${parsed.search}`;
    }
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
      return `${wsProtocol}//${parsed.host}${parsed.pathname}${parsed.search}`;
    }
    return `wss://${new URL(matrixRtcUrl).host}`;
  } catch {
    return `wss://${new URL(matrixRtcUrl).host}`;
  }
};

export const getCallPreflightStatus = (): CallPreflightStatus => {
  const issues: string[] = [];
  const warnings: string[] = [];
  const mode: "matrix-livekit" | "direct-livekit" = useDirectLivekit
    ? "direct-livekit"
    : "matrix-livekit";
  const key = String(livekitKey || "").trim();
  const usingDefaultLivekitKey = key.toLowerCase() === "matrix-rtc";
  const livekitUrlConfigured = Boolean(String(livekitUrl || "").trim());
  const livekitKeyConfigured = Boolean(key);
  const secret = String(livekitSecret || "").trim();
  const livekitSecretConfigured = Boolean(secret);
  const livekitSecretStrong = secret.length >= 8;

  if (!matrixCallsEnabled) {
    issues.push("Calls are disabled (MATRIX_CALLS_ENABLED=false).");
  }
  if (useDirectLivekit) {
    if (!livekitUrlConfigured) {
      issues.push("LIVEKIT_URL is missing.");
    }
    if (!livekitKeyConfigured) {
      issues.push("LIVEKIT_KEY is missing.");
    }
    if (!livekitSecretConfigured) {
      issues.push("LIVEKIT_SECRET is missing.");
    } else if (!livekitSecretStrong) {
      issues.push("LIVEKIT_SECRET appears invalid (too short).");
    }
    if (usingDefaultLivekitKey) {
      issues.push("LIVEKIT_KEY is still the default placeholder (matrix-rtc). Use your real LiveKit API key.");
    }
  } else if (!hasExplicitDirectLivekitConfig) {
    warnings.push("Direct LiveKit fallback is not configured; Matrix RTC auth will be used.");
  }

  const ready = useDirectLivekit
    ? matrixCallsEnabled &&
      livekitUrlConfigured &&
      livekitKeyConfigured &&
      livekitSecretConfigured &&
      livekitSecretStrong &&
      !usingDefaultLivekitKey
    : matrixCallsEnabled;
  const message = ready
    ? "Call preflight passed."
    : `Call preflight failed: ${issues.join(" ")}`;

  return {
    mode,
    ready,
    message,
    issues,
    warnings,
    config: {
      callsEnabled: matrixCallsEnabled,
      livekitUrlConfigured,
      livekitKeyConfigured,
      livekitSecretConfigured,
      usingDefaultLivekitKey,
    },
  };
};

export const getLivekitSessionForConversation = async (
  userId: string,
  conversationId: string
) => {
  let conversation: Awaited<ReturnType<typeof ensureConversation>>;
  try {
    conversation = await ensureConversation(conversationId, userId);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("Unable to resolve conversation for call setup", 500);
  }

  const preflight = getCallPreflightStatus();
  if (!preflight.ready) {
    throw new AppError(preflight.message, 503);
  }
  if (useDirectLivekit) {
    return buildDirectLivekitSession(conversationId, userId);
  }

  try {
    return await buildMatrixLivekitSession(conversation, userId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "");
    if (shouldFallbackToDirectLivekit(message)) {
      return buildDirectLivekitSession(conversationId, userId);
    }
    throw error;
  }
};
