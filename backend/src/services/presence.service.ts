type PresenceRecord = {
  lastSeenMs: number;
  lat: number;
  lon: number;
};

class PresenceService {
  // Heartbeat-based presence. Intentionally does not depend on Socket.IO
  // so it works reliably behind dev HTTPS setups.
  private readonly seen = new Map<string, PresenceRecord>();
  private readonly onlineWindowMs = 35_000;

  heartbeat(userId: string, lat = 0, lon = 0, nowMs = Date.now()): void {
    const id = String(userId || '').trim();
    if (!id) return;
    const prev = this.seen.get(id);
    this.seen.set(id, {
      lastSeenMs: nowMs,
      // Keep previous coordinates if new ones are 0,0 (private IP / not yet located)
      lat: lat !== 0 ? lat : (prev?.lat ?? 0),
      lon: lon !== 0 ? lon : (prev?.lon ?? 0),
    });
  }

  getOnlineUserIds(nowMs = Date.now()): string[] {
    return this.getOnlineUsers(nowMs).map(u => u.id);
  }

  getOnlineUsers(nowMs = Date.now()): Array<{ id: string; lat: number; lon: number }> {
    const online: Array<{ id: string; lat: number; lon: number }> = [];
    const cutoff = nowMs - this.onlineWindowMs;
    for (const [id, rec] of this.seen.entries()) {
      if (rec.lastSeenMs >= cutoff) {
        online.push({ id, lat: rec.lat, lon: rec.lon });
      } else {
        this.seen.delete(id);
      }
    }
    return online;
  }

  get onlineCount(): number {
    return this.getOnlineUsers().length;
  }
}

export const presenceService = new PresenceService();
