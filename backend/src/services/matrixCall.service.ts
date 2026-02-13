import config from "../config/index.js";
import prisma from "../config/database.js";
import { AppError } from "../utils/helpers.js";
import { getMatrixAccessForUser } from "./matrixAuth.service.js";
import jwt from "jsonwebtoken";
import https from "node:https";
import { URL } from "node:url";

type LivekitTokenResponse = {
  url?: string;
  jwt?: string;
  token?: string;
  roomId?: string;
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
  "https://matrix.thevote.mariosonline.site";

const matrixRtcUrl =
  (config as any).matrix?.rtcUrl?.toString().replace(/\/$/, "") ||
  process.env.MATRIX_RTC_URL ||
  "https://mrtc.thevote.mariosonline.site";
const matrixRtcAuthUrl =
  (config as any).matrix?.rtcAuthUrl?.toString().replace(/\/$/, "") ||
  process.env.MATRIX_RTC_AUTH_URL ||
  matrixRtcUrl;
const matrixOpenIdBaseUrl =
  (config as any).matrix?.openIdBaseUrl?.toString().replace(/\/$/, "") ||
  process.env.MATRIX_OPENID_BASE_URL ||
  matrixBaseUrl;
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
const livekitTokenTtlSeconds = Number(process.env.LIVEKIT_TOKEN_TTL || 3600);

const parseJson = async (res: Response) => {
  const text = await res.text();
  try {
    return { ...(JSON.parse(text) || {}), rawText: text };
  } catch {
    return { error: text, rawText: text };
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
  const res = await fetch(`${matrixBaseUrl}/_matrix/client/v3/createRoom`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: `The Vote Memos · ${conversationId}`,
      is_direct: true,
      preset: "private_chat",
      invite: [inviteMatrixUserId],
    }),
  });
  const data = await parseJson(res);
  if (!res.ok || !data?.room_id) {
    throw new AppError(data?.error || "Unable to create Matrix room", 400);
  }
  return data.room_id as string;
};

const joinMatrixRoom = async (accessToken: string, roomId: string) => {
  const res = await fetch(
    `${matrixBaseUrl}/_matrix/client/v3/join/${encodeURIComponent(roomId)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    }
  );
  if (res.ok) return;
  const data = await parseJson(res);
  if (data?.errcode === "M_UNKNOWN" || data?.errcode === "M_FORBIDDEN") {
    throw new AppError(data?.error || "Unable to join Matrix room", 403);
  }
};

const validateMatrixAccessToken = async (accessToken: string) => {
  const res = await fetch(`${matrixBaseUrl}/_matrix/client/v3/account/whoami`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const data = await parseJson(res);
  if (!res.ok) return { ok: false, status: res.status, data };
  return { ok: Boolean((data as any)?.user_id), status: res.status, data };
};

const requestOpenIdToken = async (
  accessToken: string,
  userId: string
): Promise<OpenIdTokenResponse> => {
  const attempt = async (version: "v3" | "r0"): Promise<OpenIdTokenAttemptResult> => {
    const res = await fetch(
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
      }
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
  const res = await fetch(
    `${matrixOpenIdBaseUrl}/_matrix/federation/v1/openid/userinfo?access_token=${encodeURIComponent(
      openIdToken
    )}`,
    { method: "GET" }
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
    const { status, text } = await postJson(url, body, headers);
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
  const rtcBases = [trimmedRtcAuthUrl];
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

export const getLivekitSessionForConversation = async (
  userId: string,
  conversationId: string
) => {
  const conversation = await ensureConversation(conversationId, userId);
  const otherUserId =
    conversation.initiatorId === userId ? conversation.receiverId : conversation.initiatorId;

  // Ensure both Matrix users exist
  const otherMatrix = await getMatrixAccessForUser(otherUserId);
  let currentMatrix = await getMatrixAccessForUser(userId);
  const currentTokenCheck = await validateMatrixAccessToken(currentMatrix.accessToken);
  if (!currentTokenCheck.ok) {
    currentMatrix = await getMatrixAccessForUser(userId, { forceRefresh: true });
    const refreshedCheck = await validateMatrixAccessToken(currentMatrix.accessToken);
    if (!refreshedCheck.ok) {
      const details =
        (refreshedCheck.data as any)?.error ||
        (refreshedCheck.data as any)?.rawText ||
        `status ${refreshedCheck.status}`;
      throw new AppError(`Matrix access token invalid (${details})`, 401);
    }
  }

  let roomId = conversation.matrixRoomId;
  if (!roomId) {
    roomId = await createMatrixRoom(currentMatrix.accessToken, otherMatrix.userId, conversationId);
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { matrixRoomId: roomId },
    });
  }

  await joinMatrixRoom(currentMatrix.accessToken, roomId);

  let openIdToken: OpenIdTokenResponse | null = null;
  try {
    openIdToken = await requestOpenIdToken(
      currentMatrix.accessToken,
      currentMatrix.userId
    );
    if (openIdToken?.access_token) {
      await validateOpenIdToken(openIdToken.access_token);
    }
  } catch (error) {
    if (error instanceof AppError && [401, 403].includes(error.statusCode)) {
      currentMatrix = await getMatrixAccessForUser(userId, { forceRefresh: true });
      await joinMatrixRoom(currentMatrix.accessToken, roomId);
      openIdToken = await requestOpenIdToken(
        currentMatrix.accessToken,
        currentMatrix.userId
      );
      if (openIdToken?.access_token) {
        await validateOpenIdToken(openIdToken.access_token);
      }
    } else if (matrixRtcAuthMode === "openid") {
      throw error;
    } else {
      // In auto mode, allow fallback to Matrix access token if OpenID validation fails
      openIdToken = null;
    }
  }

  if (matrixRtcAuthMode === "livekit" || livekitSecret) {
    const token = createLivekitJwt(roomId, currentMatrix.userId);
    return {
      url: `wss://${new URL(matrixRtcUrl).host}`,
      token,
      roomId,
    };
  }

  const authTokens: LivekitAuthToken[] = [];
  if (openIdToken?.access_token) {
    authTokens.push({ label: "openid_token", token: openIdToken });
  }
  if (matrixRtcAuthMode !== "openid") {
    // Auto mode fallback: use Matrix access token when OpenID token is unavailable.
    authTokens.push({ label: "access_token", token: currentMatrix.accessToken });
  }
  if (authTokens.length === 0) {
    throw new AppError("OpenID token unavailable for Matrix RTC auth", 400);
  }
  const livekit = await requestLivekitToken(
    authTokens,
    roomId,
    currentMatrix.userId,
    currentMatrix.deviceId
  );
  const token = livekit.jwt || livekit.token;
  if (!token) {
    throw new AppError("LiveKit token missing from response", 400);
  }
  const url = livekit.url || livekit.roomId || `wss://${new URL(matrixRtcUrl).host}`;

  return {
    url,
    token,
    roomId,
  };
};
