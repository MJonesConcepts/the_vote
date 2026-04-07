type PresenceRecord = {
  lastSeenMs: number;
};

class PresenceService {
  // Heartbeat-based presence. This intentionally does not depend on Socket.IO
  // so it works reliably behind dev HTTPS setups.
  private readonly seen = new Map<string, PresenceRecord>();

  // Consider users online if they've heartbeated within this window.
  private readonly onlineWindowMs = 35_000;

  heartbeat(userId: string, nowMs: number = Date.now()): void {
    const id = String(userId || '').trim();
    if (!id) return;
    this.seen.set(id, { lastSeenMs: nowMs });
  }

  getOnlineUserIds(nowMs: number = Date.now()): string[] {
    const online: string[] = [];
    const cutoff = nowMs - this.onlineWindowMs;

    for (const [id, rec] of this.seen.entries()) {
      if (rec.lastSeenMs >= cutoff) online.push(id);
      else this.seen.delete(id); // opportunistic cleanup
    }

    return online;
  }
}

export const presenceService = new PresenceService();

