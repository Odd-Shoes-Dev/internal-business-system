// Inventory module sub-feature toggles, stored per company in companies.settings -> 'inventory'.
// Same pattern as src/lib/pos/settings.ts ('settings' -> 'pos'). Safe to import in the browser.

export interface InventorySettings {
  // Stock Requisitions: a company that just wants stock tracking can switch this off so it
  // doesn't clutter their menu, without losing the rest of the Inventory & Assets module.
  requisitions_enabled: boolean;
  // Whether a stock adjustment needs an approver before it changes quantity/cost. Pre-existing
  // setting (see src/lib/inventory/adjustments.ts); kept here so this is the one place that
  // reads/writes companies.settings -> 'inventory' as a whole.
  require_adjustment_approval: boolean;
}

// Both default to on: companies already relying on either setting today must not lose it
// just because this shared settings object now exists.
export const DEFAULT_INVENTORY_SETTINGS: InventorySettings = {
  requisitions_enabled: true,
  require_adjustment_approval: true,
};

export function parseInventorySettings(raw: unknown): InventorySettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  return {
    requisitions_enabled: value.requisitions_enabled !== false,
    require_adjustment_approval: value.require_adjustment_approval !== false,
  };
}
