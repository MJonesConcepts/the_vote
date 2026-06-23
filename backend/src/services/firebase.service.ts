import * as admin from 'firebase-admin';

let app: admin.app.App | null = null;
let warnedMissingServiceAccount = false;

type FirebaseSendResult = 'sent' | 'not_configured' | 'failed';

function getApp(): admin.app.App | null {
  if (app) return app;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountJson) {
    if (!warnedMissingServiceAccount) {
      console.warn('[firebase] FIREBASE_SERVICE_ACCOUNT is not configured; push notifications are disabled.');
      warnedMissingServiceAccount = true;
    }
    return null;
  }
  try {
    const serviceAccount = JSON.parse(serviceAccountJson);
    app = admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  } catch (e) {
    console.error('[firebase] Failed to initialise Admin SDK:', e);
  }
  return app;
}

interface CallPayload {
  callerName:     string;
  callerId:       string;
  conversationId: string;
  mode:           string;
  event?:         string;
}

interface LoginApprovalPayload {
  challengeId: string;
  expiresAt: string;
  title?: string;
  body?: string;
}

export async function sendCallInvitePush(
  fcmToken: string,
  payload:  CallPayload
): Promise<void> {
  const a = getApp();
  if (!a) return; // Firebase not configured — skip silently

  try {
    await admin.messaging(a).send({
      token: fcmToken,
      android: {
        priority: 'high',
        // Data-only — no notification payload. Android always delivers data
        // messages to onMessageReceived() regardless of app state, letting
        // FcmService show the proper CallStyle notification with Answer/Decline.
      },
      data: {
        event:          payload.event ?? 'call:invite',
        callerName:     payload.callerName,
        callerId:       payload.callerId,
        conversationId: payload.conversationId,
        mode:           payload.mode,
      },
    });
  } catch (e: any) {
    // Log but don't throw — real-time socket delivery is the primary path
    console.error('[firebase] sendCallInvitePush failed:', e?.message);
  }
}

export async function sendLoginApprovalPush(
  fcmToken: string,
  payload: LoginApprovalPayload
): Promise<FirebaseSendResult> {
  const a = getApp();
  if (!a) return 'not_configured';

  try {
    await admin.messaging(a).send({
      token: fcmToken,
      android: { priority: 'high' },
      data: {
        event: 'login:approval',
        challengeId: payload.challengeId,
        expiresAt: payload.expiresAt,
        title: payload.title ?? 'Approve new sign-in',
        body: payload.body ?? 'A new device is trying to sign in. Permit it only if this was you.',
      },
    });
    return 'sent';
  } catch (e: any) {
    console.error('[firebase] sendLoginApprovalPush failed:', e?.message);
    return 'failed';
  }
}
