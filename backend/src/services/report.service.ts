import { prisma } from '../models/index.js';
import { ReportRequest } from '../types/index.js';

class ReportService {
  async createReport(reporterId: string, payload: ReportRequest) {
    const report = await prisma.report.create({
      data: {
        reporterId,
        targetId: payload.contentId || payload.reportedUserId,
        targetType: payload.contentType || 'user',
        reason: payload.reason,
      } as any,
    });

    return report;
  }
}

export const reportService = new ReportService();
