import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, ROLES } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

export async function GET(req: NextRequest) {
  const { user, error } = await requireRole(req, [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.COORDINATOR,
    ROLES.TEACHER,
    ROLES.RESIDENTIAL_STAFF,
    ROLES.STUDENT,
  ]);
  if (error || !user) return error;

  const entityId = req.nextUrl.searchParams.get('entityId');

  const [features, customFields, settings, history, customValues] = await Promise.all([
    prisma.featureConfiguration.findMany({ orderBy: { category: 'asc' } }),
    prisma.customField.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.systemSetting.findMany({ orderBy: { key: 'asc' } }),
    [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user.role as any)
      ? prisma.configChangeHistory.findMany({
          include: { changedBy: { select: { fullName: true } } },
          orderBy: { changedAt: 'desc' },
          take: 30,
        })
      : Promise.resolve([]),
    entityId
      ? prisma.customFieldValue.findMany({ where: { entityId } })
      : Promise.resolve([]),
  ]);

  return NextResponse.json({ features, customFields, settings, history, customValues });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.COORDINATOR]);
  if (error || !user) return error;

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'toggle_feature') {
      const existing = await prisma.featureConfiguration.findUnique({ where: { featureKey: body.featureKey } });
      if (!existing) return NextResponse.json({ error: 'Feature not found.' }, { status: 404 });

      const updated = await prisma.featureConfiguration.update({
        where: { featureKey: body.featureKey },
        data: { isEnabled: Boolean(body.isEnabled), updatedById: user.id },
      });

      await prisma.configChangeHistory.create({
        data: {
          configType: 'FEATURE',
          configKey: body.featureKey,
          previousVal: String(existing.isEnabled),
          newVal: String(updated.isEnabled),
          changedById: user.id,
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: 'TOGGLE_FEATURE',
        entityName: 'FeatureConfiguration',
        entityId: updated.id,
        oldValues: { isEnabled: existing.isEnabled },
        newValues: { isEnabled: updated.isEnabled },
      });

      return NextResponse.json({ success: true, feature: updated });
    }

    if (action === 'create_custom_field') {
      const field = await prisma.customField.create({
        data: {
          entityType: body.entityType || 'STUDENT',
          fieldKey: String(body.fieldKey).toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          labelEn: body.labelEn,
          labelBn: body.labelBn || body.labelEn,
          fieldType: body.fieldType || 'TEXT',
          isRequired: Boolean(body.isRequired),
          isVisible: true,
          createdById: user.id,
        },
      });
      await prisma.configChangeHistory.create({
        data: {
          configType: 'CUSTOM_FIELD',
          configKey: field.fieldKey,
          newVal: JSON.stringify(field),
          changedById: user.id,
        },
      });
      return NextResponse.json({ success: true, customField: field }, { status: 201 });
    }

    if (action === 'update_setting') {
      const existing = await prisma.systemSetting.findUnique({ where: { key: body.key } });
      const updated = await prisma.systemSetting.upsert({
        where: { key: body.key },
        update: { value: String(body.value) },
        create: { key: body.key, value: String(body.value), description: body.description || '' },
      });
      await prisma.configChangeHistory.create({
        data: {
          configType: 'SYSTEM_SETTING',
          configKey: body.key,
          previousVal: existing?.value || null,
          newVal: String(body.value),
          changedById: user.id,
        },
      });
      return NextResponse.json({ success: true, setting: updated });
    }

    if (action === 'save_custom_values') {
      const entityId = String(body.entityId || '').trim();
      const valuesMap = body.values && typeof body.values === 'object' ? body.values : {};
      if (!entityId) return NextResponse.json({ error: 'entityId is required.' }, { status: 400 });

      for (const [customFieldId, rawVal] of Object.entries(valuesMap)) {
        await prisma.customFieldValue.upsert({
          where: { customFieldId_entityId: { customFieldId, entityId } },
          update: { value: String(rawVal ?? '') },
          create: { customFieldId, entityId, value: String(rawVal ?? '') },
        });
      }
      await logAudit({
        actorUserId: user.id,
        action: 'SAVE_CUSTOM_FIELD_VALUES',
        entityName: 'CustomFieldValue',
        entityId,
        newValues: valuesMap,
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'toggle_custom_field') {
      const updated = await prisma.customField.update({
        where: { id: body.id },
        data: { isVisible: Boolean(body.isVisible) },
      });
      return NextResponse.json({ success: true, customField: updated });
    }

    if (action === 'restore_config') {
      const hist = await prisma.configChangeHistory.findUnique({ where: { id: body.historyId } });
      if (!hist || hist.previousVal === null) {
        return NextResponse.json({ error: 'No previous configuration snapshot available to restore.' }, { status: 400 });
      }
      if (hist.configType === 'FEATURE') {
        await prisma.featureConfiguration.update({
          where: { featureKey: hist.configKey },
          data: { isEnabled: hist.previousVal === 'true', updatedById: user.id },
        });
      } else if (hist.configType === 'SYSTEM_SETTING') {
        await prisma.systemSetting.update({
          where: { key: hist.configKey },
          data: { value: hist.previousVal },
        });
      }
      return NextResponse.json({ success: true, message: 'Previous configuration restored.' });
    }

    return NextResponse.json({ error: 'Unknown feature configuration action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Feature update failed.' }, { status: 400 });
  }
}
