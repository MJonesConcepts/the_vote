import prisma from '../config/database.js';
import { AppError, createPaginationMeta, parsePagination } from '../utils/helpers.js';

type ContactPayload = {
  name: string;
  email?: string | null;
  phone?: string | null;
  label?: string | null;
};

const normalizeField = (value?: string | null) => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length ? trimmed : null;
};

const sanitizeContact = (contact: any) => ({
  id: contact.id,
  name: contact.name,
  email: contact.email ?? null,
  phone: contact.phone ?? null,
  label: contact.label ?? null,
  createdAt: contact.createdAt,
  updatedAt: contact.updatedAt,
});

export class MemoContactsService {
  async listContacts(userId: string, page?: number, limit?: number) {
    const { skip, take, page: currentPage, limit: currentLimit } = parsePagination(page, limit);

    const [contacts, total] = await Promise.all([
      prisma.externalContact.findMany({
        where: { ownerId: userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.externalContact.count({ where: { ownerId: userId } }),
    ]);

    return {
      data: contacts.map(sanitizeContact),
      pagination: createPaginationMeta(total, currentPage, currentLimit),
    };
  }

  async createContact(userId: string, payload: ContactPayload) {
    const name = normalizeField(payload.name);
    const email = normalizeField(payload.email);
    const phone = normalizeField(payload.phone);
    const label = normalizeField(payload.label);

    if (!name) {
      throw new AppError('Name is required', 400);
    }
    if (!email && !phone) {
      throw new AppError('Email or phone is required', 400);
    }

    const existing = await prisma.externalContact.findFirst({
      where: {
        ownerId: userId,
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
    });

    if (existing) {
      return sanitizeContact(existing);
    }

    const contact = await prisma.externalContact.create({
      data: {
        ownerId: userId,
        name,
        email,
        phone,
        label,
      },
    });

    return sanitizeContact(contact);
  }

  async updateContact(userId: string, contactId: string, payload: Partial<ContactPayload>) {
    const existing = await prisma.externalContact.findFirst({
      where: { id: contactId, ownerId: userId },
    });
    if (!existing) {
      throw new AppError('Contact not found', 404);
    }

    const updateData = {
      name:
        payload.name !== undefined ? normalizeField(payload.name) ?? existing.name : existing.name,
      email: payload.email !== undefined ? normalizeField(payload.email) : existing.email,
      phone: payload.phone !== undefined ? normalizeField(payload.phone) : existing.phone,
      label: payload.label !== undefined ? normalizeField(payload.label) : existing.label,
    };

    if (!updateData.email && !updateData.phone) {
      throw new AppError('Email or phone is required', 400);
    }

    const updated = await prisma.externalContact.update({
      where: { id: contactId },
      data: updateData,
    });

    return sanitizeContact(updated);
  }

  async deleteContact(userId: string, contactId: string) {
    const existing = await prisma.externalContact.findFirst({
      where: { id: contactId, ownerId: userId },
    });
    if (!existing) {
      throw new AppError('Contact not found', 404);
    }

    await prisma.externalContact.delete({ where: { id: contactId } });
  }
}

export const memoContactsService = new MemoContactsService();
