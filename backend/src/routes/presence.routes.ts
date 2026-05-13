import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth.js';
import { presenceService } from '../services/presence.service.js';

const router = Router();

// ── IP helpers (mirrors nodes.routes.ts) ──────────────────────────────────────

function extractIp(raw: string): string {
  return raw.replace(/^::ffff:/, '').split(',')[0].trim();
}

function isPrivateIp(ip: string): boolean {
  return (
    ip === '127.0.0.1' || ip === '::1' || ip === 'localhost' ||
    ip.startsWith('10.') || ip.startsWith('192.168.') ||
    ip.startsWith('172.16.') || ip.startsWith('172.17.') ||
    ip.startsWith('172.18.') || ip.startsWith('172.31.')
  );
}

async function geolocateIp(ip: string): Promise<{ lat: number; lon: number }> {
  if (!ip || isPrivateIp(ip)) return { lat: 0, lon: 0 };
  try {
    const res = await fetch(
      `http://ip-api.com/json/${ip}?fields=status,lat,lon`,
      { signal: AbortSignal.timeout(3000) }
    );
    const data = await res.json() as { status: string; lat: number; lon: number };
    if (data.status !== 'success') return { lat: 0, lon: 0 };
    return { lat: data.lat ?? 0, lon: data.lon ?? 0 };
  } catch {
    return { lat: 0, lon: 0 };
  }
}

// ── Routes ────────────────────────────────────────────────────────────────────

// POST /api/v1/presence/heartbeat — geolocate user on each heartbeat
router.post('/heartbeat', authenticate, async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  if (userId) {
    const rawIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '';
    const ip    = extractIp(rawIp);
    const geo   = await geolocateIp(ip);
    presenceService.heartbeat(userId, geo.lat, geo.lon);
  }
  res.json({ success: true, data: { ok: true, now: new Date().toISOString() } });
});

// GET /api/v1/presence/online-users — authenticated, returns IDs only
router.get('/online-users', authenticate, (_req: Request, res: Response) => {
  res.json({ success: true, data: { onlineUserIds: presenceService.getOnlineUserIds() } });
});

// GET /api/v1/presence/locations — open, returns online users with lat/lon for CRCG map
router.get('/locations', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      users: presenceService.getOnlineUsers(),
      count: presenceService.onlineCount,
    },
  });
});

export default router;
