import { Router, Request, Response } from 'express';
import prisma from '../config/database.js';

const router = Router();

const HEALTHY_MS: Record<string, number> = {
  datacenter: 15 * 60 * 1000,      // 15 min  — server should always be up
  desktop:    3 * 60 * 60 * 1000,  // 3 hours — user may close laptop
  mobile:     3 * 60 * 60 * 1000,  // 3 hours — same as desktop
};
const STALE_NODE_MS = 3 * 24 * 60 * 60 * 1000;

type NodeRow = {
  id: string; nodeId: string; computeType: string; region: string;
  lat: number; lon: number;
  ipPrefix: string; ipAddress: string; version: string; lastSeen: Date; firstSeen: Date;
};

function isHealthy(lastSeen: Date, computeType: string): boolean {
  const threshold = HEALTHY_MS[computeType] ?? HEALTHY_MS.desktop;
  return Date.now() - new Date(lastSeen).getTime() < threshold;
}

function activeNodeCutoff(): Date {
  return new Date(Date.now() - STALE_NODE_MS);
}

function extractIp(raw: string): string {
  return raw.replace(/^::ffff:/, '').split(',')[0].trim();
}

function ipPrefix(raw: string): string {
  const ip = extractIp(raw);
  const parts = ip.split('.');
  if (parts.length >= 4) return `${parts[0]}.${parts[1]}.*.*`;
  return ip.split(':').slice(0, 2).join(':') + ':…';
}

function isPrivateIp(ip: string): boolean {
  return (
    ip === '127.0.0.1' || ip === '::1' || ip === 'localhost' ||
    ip.startsWith('10.') || ip.startsWith('192.168.') ||
    ip.startsWith('172.16.') || ip.startsWith('172.17.') ||
    ip.startsWith('172.18.') || ip.startsWith('172.31.')
  );
}

type GeoResult = { region: string; lat: number; lon: number };

async function geolocateIp(ip: string): Promise<GeoResult> {
  if (!ip || isPrivateIp(ip)) return { region: 'Unknown', lat: 0, lon: 0 };
  try {
    const res = await fetch(
      `http://ip-api.com/json/${ip}?fields=status,country,regionName,countryCode,lat,lon`,
      { signal: AbortSignal.timeout(3000) }
    );
    const data = await res.json() as {
      status: string; country: string; regionName: string;
      countryCode: string; lat: number; lon: number;
    };
    if (data.status !== 'success') return { region: 'Unknown', lat: 0, lon: 0 };
    let region: string;
    if (data.countryCode === 'US') region = `${data.regionName}, USA`;
    else if (data.countryCode === 'CA') region = `${data.regionName}, Canada`;
    else region = data.country || 'Unknown';
    return { region, lat: data.lat ?? 0, lon: data.lon ?? 0 };
  } catch {
    return { region: 'Unknown', lat: 0, lon: 0 };
  }
}

// POST /api/v1/nodes/heartbeat  (no auth — open to all linc nodes)
router.post('/heartbeat', async (req: Request, res: Response) => {
  const { nodeId, computeType, version, region: explicitRegion } = req.body as {
    nodeId: string;
    computeType: string;
    version?: string;
    region?: string;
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

  const rawIp  = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '';
  const ip     = extractIp(rawIp);
  const prefix = ipPrefix(rawIp);

  // Use explicit region if provided (e.g. datacenter nodes), otherwise geolocate
  const geo = explicitRegion
    ? { region: explicitRegion, lat: 0, lon: 0 }
    : await geolocateIp(ip);

  await prisma.node.upsert({
    where:  { nodeId },
    update: { lastSeen: new Date(), ipPrefix: prefix, ipAddress: ip,
              region: geo.region, lat: geo.lat, lon: geo.lon, version: version ?? '1.0.0' },
    create: { nodeId, computeType, ipPrefix: prefix, ipAddress: ip,
              region: geo.region, lat: geo.lat, lon: geo.lon, version: version ?? '1.0.0' },
  });

  res.json({ success: true, data: { ok: true } });
});

// GET /api/v1/nodes/count
router.get('/count', async (_req: Request, res: Response) => {
  const nodes = await prisma.node.findMany({
    where: { lastSeen: { gte: activeNodeCutoff() } },
    select: { lastSeen: true, computeType: true },
  });
  const healthy = nodes.filter((n: { lastSeen: Date; computeType: string }) => isHealthy(n.lastSeen, n.computeType)).length;
  res.json({ success: true, data: { total: nodes.length, online: healthy, offline: nodes.length - healthy } });
});

// GET /api/v1/nodes
router.get('/', async (_req: Request, res: Response) => {
  const nodes = await prisma.node.findMany({
    where: { lastSeen: { gte: activeNodeCutoff() } },
    orderBy: { lastSeen: 'desc' },
  });
  res.json({
    success: true,
    data: nodes.map((n: NodeRow) => ({
      id:          n.id,
      nodeId:      n.nodeId,
      computeType: n.computeType,
      region:      n.region,
      lat:         n.lat,
      lon:         n.lon,
      ipPrefix:    n.ipPrefix,
      ipAddress:   n.ipAddress,
      version:     n.version,
      healthy:     isHealthy(n.lastSeen, n.computeType),
      firstSeen:   n.firstSeen,
      lastSeen:    n.lastSeen,
    })),
  });
});

export default router;
