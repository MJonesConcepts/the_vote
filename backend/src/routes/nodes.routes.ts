import { Router, Request, Response } from 'express';
import prisma from '../config/database.js';

const router = Router();

const ONLINE_MS = 6 * 60 * 1000; // 6 minutes — heartbeat is every 5 min

function isOnline(lastSeen: Date): boolean {
  return Date.now() - new Date(lastSeen).getTime() < ONLINE_MS;
}

function regionFromTimezone(tz: string): string {
  const continent = (tz ?? '').split('/')[0];
  const map: Record<string, string> = {
    Africa: 'Africa', America: 'Americas', Antarctica: 'Antarctica',
    Asia: 'Asia', Atlantic: 'Atlantic', Australia: 'Oceania',
    Europe: 'Europe', Indian: 'Indian Ocean', Pacific: 'Oceania',
    US: 'Americas', Canada: 'Americas', Arctic: 'Arctic',
  };
  return map[continent] ?? 'Unknown';
}

function ipPrefix(raw: string): string {
  const ip = raw.replace(/^::ffff:/, '').split(',')[0].trim();
  const parts = ip.split('.');
  if (parts.length >= 4) return `${parts[0]}.${parts[1]}.*.*`;
  // IPv6 — show first group only
  return ip.split(':').slice(0, 2).join(':') + ':…';
}

// POST /api/v1/nodes/heartbeat  (no auth — open to all linc nodes)
router.post('/heartbeat', async (req: Request, res: Response) => {
  const { nodeId, computeType, version, timezone } = req.body as {
    nodeId: string;
    computeType: string;
    version?: string;
    timezone?: string;
  };

  if (!nodeId || !computeType) {
    res.status(400).json({ success: false, message: 'nodeId and computeType required' });
    return;
  }

  const allowed = ['mobile', 'desktop', 'datacenter'];
  if (!allowed.includes(computeType)) {
    res.status(400).json({ success: false, message: 'Invalid computeType' });
    return;
  }

  const rawIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '';
  const prefix = ipPrefix(rawIp);
  const region = timezone ? regionFromTimezone(timezone) : 'Unknown';

  await prisma.node.upsert({
    where:  { nodeId },
    update: { lastSeen: new Date(), ipPrefix: prefix, region, version: version ?? '1.0.0' },
    create: { nodeId, computeType, region, ipPrefix: prefix, version: version ?? '1.0.0' },
  });

  res.json({ success: true, data: { ok: true } });
});

// GET /api/v1/nodes/count
router.get('/count', async (_req: Request, res: Response) => {
  const nodes = await prisma.node.findMany({ select: { lastSeen: true } });
  const online  = nodes.filter((n: { lastSeen: Date }) => isOnline(n.lastSeen)).length;
  res.json({ success: true, data: { total: nodes.length, online, offline: nodes.length - online } });
});

// GET /api/v1/nodes
router.get('/', async (_req: Request, res: Response) => {
  const nodes = await prisma.node.findMany({ orderBy: { lastSeen: 'desc' } });
  res.json({
    success: true,
    data: nodes.map((n: { id: string; nodeId: string; computeType: string; region: string; ipPrefix: string; version: string; lastSeen: Date; firstSeen: Date }) => ({
      id:          n.id,
      nodeId:      n.nodeId.slice(0, 8) + '…',  // truncate for privacy
      computeType: n.computeType,
      region:      n.region,
      ipPrefix:    n.ipPrefix,
      version:     n.version,
      online:      isOnline(n.lastSeen),
      firstSeen:   n.firstSeen,
      lastSeen:    n.lastSeen,
    })),
  });
});

export default router;
