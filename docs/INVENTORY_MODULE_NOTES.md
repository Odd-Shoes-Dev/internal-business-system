# Inventory Module — Known Gaps / Future Work

Notes on things found while fixing how products behave when the Inventory
module is activated after a company already has products. Not implemented
yet — recorded here so they don't get lost.

## 1. Filter for "Not tracked" products on the Inventory page

`src/app/dashboard/inventory/page.tsx` lists every product in the company
(see `GET /api/inventory`, which has no `track_inventory` filter), and shows
"Not tracked" / "—" for items that aren't stock-tracked (old products created
before the module was active, or anything not yet converted via the
Products page edit flow).

That's the right default (nothing is hidden), but there's no way to filter
the list down to just those items. For a company with a large catalog,
finding and converting all the untracked ones means scrolling the whole
list.

**Suggested fix:** add a stock-status filter option (alongside the existing
`stockFilter` for low/out of stock) for "Not tracked", using the same
`isTracked()` check already defined in that page.

## 2. No Unit Cost field on the plain Products page

`src/app/dashboard/products/page.tsx` (used to create products before the
Inventory module is active, or for non-inventory product types) has no
Cost / Unit Cost input at all. `cost_price` is hardcoded to `0` in
`emptyForm` and is never exposed in the create/edit modal.

This doesn't matter while Inventory is off — nothing reads `cost_price`
without the module. But if the company later activates Inventory and
converts one of these products to a Stock Item (see the opening-stock
confirmation flow added to this page), the opening cost has to be typed in
from scratch because the product never had a real cost recorded. Products
created via the dedicated "Add Inventory Item" page already collect this
(`unit_cost` → `cost_price`, see `src/app/dashboard/inventory/new/page.tsx`).

**Suggested fix:** add an optional "Unit Cost" field to the Products page
form (not required, since it's unused while Inventory is off), wired to
`cost_price` the same way `inventory/new/page.tsx` does it.
