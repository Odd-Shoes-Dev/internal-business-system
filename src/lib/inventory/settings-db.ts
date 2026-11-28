import type { QueryExecutor } from '@/lib/accounting/provider-accounting';
import { parseInventorySettings, type InventorySettings } from '@/lib/inventory/settings';

export async function getInventorySettingsWithDb(q: QueryExecutor, companyId: string): Promise<InventorySettings> {
  const result = await q.query<{ inventory: unknown }>(
    "SELECT settings -> 'inventory' AS inventory FROM companies WHERE id = $1",
    [companyId]
  );
  return parseInventorySettings(result.rows[0]?.inventory);
}

export async function saveInventorySettingsWithDb(
  q: QueryExecutor,
  companyId: string,
  settings: InventorySettings
): Promise<void> {
  await q.query(
    `UPDATE companies
     SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{inventory}', $2::jsonb, true), updated_at = NOW()
     WHERE id = $1`,
    [companyId, JSON.stringify(settings)]
  );
}
