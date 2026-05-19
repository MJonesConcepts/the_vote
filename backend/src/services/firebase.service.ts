import * as admin from 'firebase-admin';

let app: admin.app.App | null = null;

function getApp(): admin.app.App | null {
  if (app) return app;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountJson) return null;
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
        // notification payload ensures Samsung shows something even if our
        // FcmService is killed before onMessageReceived fires
        notification: {
          title: `Incoming ${payload.mode} call`,
          body:  `${payload.callerName} is calling`,
        },
      },
      data: {
        event:          'call:invite',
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
