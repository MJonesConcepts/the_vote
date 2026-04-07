import { prisma } from '../models/index.js';
import { ReportRequest } from '../types/index.js';

class ReportService {
  async createReport(reporterId: string, payload: ReportRequest) {
    const report = await prisma.report.create({
      data: {
        reporterId,
        reportedUserId: payload.reportedUserId,
        contentType: payload.contentType,
        contentId: payload.contentId,
        reason: payload.reason,
        description: payload.description,
      },
    });

    return report;
  }
}

export const reportService = new ReportService();
