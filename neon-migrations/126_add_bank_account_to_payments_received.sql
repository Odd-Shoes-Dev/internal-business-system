-- Migration 126: let a customer payment record which real bank/cash account it landed in
--
-- payments_received only ever had deposit_to_account_id, a ledger (accounts) row - not a
-- link to a real bank_accounts row. That's why recording a customer payment never kept the
-- Bank & Cash page in sync (no bank_transactions row), unlike paying an invoice directly,
-- which already resolved a real bank account correctly. bank_account_id is optional: a cash
-- payment with no specific account still works exactly as before, falling back to the
-- generic ledger account for the payment method.

ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS bank_account_id UUID REFERENCES bank_accounts(id);
