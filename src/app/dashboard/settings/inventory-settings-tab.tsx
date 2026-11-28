'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { DEFAULT_INVENTORY_SETTINGS, type InventorySettings } from '@/lib/inventory/settings';

export default function InventorySettingsTab({ companyId }: { companyId: string }) {
  const [settings, setSettings] = useState<InventorySettings>(DEFAULT_INVENTORY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/companies/inventory-settings?company_id=${companyId}`, { credentials: 'include' });
        if (res.ok) setSettings((await res.json()).data);
      } catch {
        toast.error('Failed to load Inventory settings');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [companyId]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/companies/inventory-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ company_id: companyId, settings }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSettings(data.data);
      toast.success('Inventory settings saved');
    } catch (e: any) {
      toast.error(e.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-gray-500">Loading Inventory settings...</div>;
  }

  return (
    <div className="divide-y divide-gray-100">
      <div className="px-8 py-6">
        <h2 className="text-xl font-bold text-black">Inventory</h2>
        <p className="text-sm text-gray-500 mt-1">Turn parts of the Inventory &amp; Assets module on or off for your company.</p>
      </div>

      <section className="px-8 py-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Stock Requisitions</h3>
            <p className="text-sm text-gray-600">
              Let staff request stock and record deliveries against those requests. Turn this off if you only need
              stock tracking, to keep it out of the menu.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={settings.requisitions_enabled}
              onChange={(e) => setSettings((s) => ({ ...s, requisitions_enabled: e.target.checked }))}
            />
            Enabled
          </label>
        </div>
        <div className="flex justify-end">
          <button onClick={save} disabled={saving} className="btn-primary">
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </section>
    </div>
  );
}
