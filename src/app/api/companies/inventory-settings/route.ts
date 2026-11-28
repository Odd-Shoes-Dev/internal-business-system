import { NextRequest, NextResponse } from 'next/server';
import {
  getCompanyIdFromRequest,
  requireCompanyAccess,
  requireCompanyAdmin,
  requireSessionUser,
} from '@/lib/provider/route-guards';
import { parseInventorySettings, type InventorySettings } from '@/lib/inventory/settings';
import { getInventorySettingsWithDb, saveInventorySettingsWithDb } from '@/lib/inventory/settings-db';

// GET /api/companies/inventory-settings?company_id= — which Inventory sub-features are on
export async function GET(request: NextRequest) {
  try {
    const { db, user, errorResponse } = await requireSessionUser();
    if (errorResponse || !user) return errorResponse!;

    const companyId = getCompanyIdFromRequest(request);
    if (!companyId) return NextResponse.json({ error: 'company_id is required' }, { status: 400 });

    const accessError = await requireCompanyAccess(user.id, companyId);
    if (accessError) return accessError;

    return NextResponse.json({ data: await getInventorySettingsWithDb(db, companyId) });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT /api/companies/inventory-settings — admins only
export async function PUT(request: NextRequest) {
  try {
    const { db, user, errorResponse } = await requireSessionUser();
    if (errorResponse || !user) return errorResponse!;

    const body = await request.json();
    const companyId = getCompanyIdFromRequest(request, body);
    if (!companyId) return NextResponse.json({ error: 'company_id is required' }, { status: 400 });

    const accessError = await requireCompanyAccess(user.id, companyId);
    if (accessError) return accessError;
    const adminError = await requireCompanyAdmin(user.id, user.role, companyId, 'Only a company owner or admin can change Inventory settings');
    if (adminError) return adminError;

    // A partial patch, not a replace: either shape below only names the one field it's
    // changing, so this merges onto what's already saved instead of resetting the rest to
    // defaults. Supports the newer { settings: {...} } shape and the older flat
    // { require_adjustment_approval } shape (see dashboard/inventory/adjustments/page.tsx).
    const current = await getInventorySettingsWithDb(db, companyId);
    const patch: Partial<InventorySettings> = {};
    const settingsPatch = body.settings && typeof body.settings === 'object' ? body.settings : {};
    if (typeof settingsPatch.requisitions_enabled === 'boolean') patch.requisitions_enabled = settingsPatch.requisitions_enabled;
    if (typeof settingsPatch.require_adjustment_approval === 'boolean') patch.require_adjustment_approval = settingsPatch.require_adjustment_approval;
    if (typeof body.require_adjustment_approval === 'boolean') patch.require_adjustment_approval = body.require_adjustment_approval;

    const settings = parseInventorySettings({ ...current, ...patch });
    await saveInventorySettingsWithDb(db, companyId, settings);
    return NextResponse.json({ data: settings });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
