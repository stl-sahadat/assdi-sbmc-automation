import { prisma } from './prisma';

export async function logAudit(params: {
  actorUserId?: string | null;
  action: string;
  entityName: string;
  entityId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
  ipAddress?: string | null;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: params.actorUserId ?? null,
        action: params.action,
        entityName: params.entityName,
        entityId: params.entityId ?? null,
        oldValues: params.oldValues !== undefined ? JSON.stringify(params.oldValues) : null,
        newValues: params.newValues !== undefined ? JSON.stringify(params.newValues) : null,
        ipAddress: params.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}

export async function getSystemThreshold(key: string, defaultValue: number): Promise<number> {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key } });
    if (!setting) return defaultValue;
    const parsed = Number(setting.value);
    return Number.isFinite(parsed) ? parsed : defaultValue;
  } catch {
    return defaultValue;
  }
}

export async function createInAppNotification(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  linkUrl?: string;
}) {
  try {
    await prisma.notification.create({
      data: {
        userId: params.userId,
        type: params.type,
        title: params.title,
        body: params.body,
        linkUrl: params.linkUrl ?? null,
      },
    });
  } catch (err) {
    console.error('Notification creation error:', err);
  }
}

export async function logEmailDispatch(params: {
  recipientEmail?: string | null;
  recipientName?: string | null;
  subject: string;
  bodyPreview: string;
  triggerType: string;
}) {
  if (!params.recipientEmail) return;
  try {
    // Separate email dispatch log (never claims delivered/read falsely; records SENT/QUEUED cleanly)
    await prisma.emailLog.create({
      data: {
        recipientEmail: params.recipientEmail,
        recipientName: params.recipientName ?? null,
        subject: params.subject,
        bodyPreview: params.bodyPreview.slice(0, 240),
        triggerType: params.triggerType,
        status: 'SENT',
      },
    });
  } catch (err) {
    console.error('Email log error:', err);
  }
}
