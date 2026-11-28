'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ModuleGuard } from '@/components/module-guard';
import { useCompany, useModule } from '@/contexts/company-context';
import { DEFAULT_INVENTORY_SETTINGS, type InventorySettings } from '@/lib/inventory/settings';

// Stock Requisitions belongs to the Inventory & Assets module, like Stock Control, but a
// company can also switch it off on its own (Settings > Inventory) without losing the rest
// of the module. The menu link already hides it in both cases; this stops the pages opening
// from a typed or saved address.
export default function RequisitionsLayout({ children }: { children: React.ReactNode }) {
  const { company, loading } = useCompany();
  const hasInventory = useModule('inventory');
  const [settings, setSettings] = useState<InventorySettings>(DEFAULT_INVENTORY_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);

  useEffect(() => {
    if (!company?.id || !hasInventory) {
      setSettingsLoading(false);
      return;
    }
    setSettingsLoading(true);
    fetch(`/api/companies/inventory-settings?company_id=${company.id}`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setSettings(data.data);
      })
      .finally(() => setSettingsLoading(false));
  }, [company?.id, hasInventory]);

  // Wait for the company's modules and settings to load, otherwise the guard flashes "not enabled"
  if (loading || settingsLoading) return null;

  if (hasInventory && !settings.requisitions_enabled) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <h2 className="text-lg font-semibold text-gray-900">Stock Requisitions is turned off</h2>
        <p className="mt-2 text-sm text-gray-600">
          A company admin switched this off in Settings &gt; Inventory. Turn it back on there to use it again.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/dashboard/settings" className="btn-primary">
            Go to Settings
          </Link>
          <Link href="/dashboard" className="btn-secondary">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ModuleGuard
      module="inventory"
      fallback={
        <div className="mx-auto max-w-md rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Stock Requisitions is not on your plan</h2>
          <p className="mt-2 text-sm text-gray-600">
            It comes with the Inventory &amp; Assets module. Add the module from Billing, or contact support.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/dashboard/billing/add-modules" className="btn-primary">
              Add module
            </Link>
            <Link href="/dashboard" className="btn-secondary">
              Back to dashboard
            </Link>
          </div>
        </div>
      }
    >
      {children}
    </ModuleGuard>
  );
}
