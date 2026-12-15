'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatCurrency as currencyFormatter, SupportedCurrency } from '@/lib/currency';
import { Button, Card, CardHeader, CardTitle, CardBody, Input, Combobox, Textarea, LoadingSpinner } from '@/components/ui';
import { useCompany } from '@/contexts/company-context';
import { PageHeader } from '@/components/page-header';

interface Invoice {
  id: string;
  invoice_number: string;
  total: number;
  amount_paid: number;
  customer_id: string;
  company_id: string;
  currency?: SupportedCurrency;
  customer: {
    name: string | null;
  } | null;
}

interface BankAccountOption {
  id: string;
  name: string;
  bank_name?: string;
}

export default function RecordPaymentPage() {
  const params = useParams();
  const router = useRouter();
  const { company } = useCompany();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);
  const [bankAccountId, setBankAccountId] = useState('');

  const [formData, setFormData] = useState({
    payment_date: new Date().toISOString().split('T')[0],
    amount: '',
    payment_method: 'bank_transfer',
    reference_number: '',
    notes: '',
  });

  useEffect(() => {
    fetchInvoice();
  }, [params.id]);

  const fetchInvoice = async () => {
    try {
      const response = await fetch(`/api/invoices/${params.id}`, {
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Failed to load invoice');
      }

      const result = await response.json();
      const data = result.data;
      setInvoice({
        id: data.id,
        invoice_number: data.invoice_number,
        total: Number(data.total || 0),
        amount_paid: Number(data.amount_paid || 0),
        customer_id: data.customer_id,
        company_id: data.company_id,
        currency: data.currency,
        customer: data.customers ? { name: data.customers.name } : null,
      });

      const companyId = data.company_id || company?.id;
      const companyQuery = companyId ? `?company_id=${companyId}&active=true` : '?active=true';
      const bankAccountsResponse = await fetch(`/api/bank-accounts${companyQuery}`, {
        credentials: 'include',
      });
      if (bankAccountsResponse.ok) {
        const bankAccountsResult = await bankAccountsResponse.json();
        const accounts = bankAccountsResult.data || [];
        setBankAccounts(accounts);
        const primary = accounts.find((a: any) => a.is_primary) || accounts[0];
        if (primary) {
          setBankAccountId(primary.id);
        }
      }

      // Pre-fill with balance due
      const balanceDue = Number(data.total || 0) - Number(data.amount_paid || 0);
      setFormData((prev) => ({
        ...prev,
        amount: balanceDue.toFixed(2),
      }));
    } catch (error) {
      console.error('Error fetching invoice:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const amount = parseFloat(formData.amount);
      if (isNaN(amount) || amount <= 0) {
        throw new Error('Please enter a valid amount');
      }

      const balanceDue = Number(invoice!.total) - Number(invoice!.amount_paid);
      if (amount > balanceDue) {
        throw new Error(`Amount cannot exceed balance due (${formatCurrency(balanceDue)})`);
      }

      if (formData.payment_method !== 'cash' && bankAccounts.length > 0 && !bankAccountId) {
        throw new Error('Please select which bank account received this payment');
      }

      // Every customer payment, from any screen, goes through /api/receipts - it's what
      // creates the receipt number, posts the ledger entry, and keeps the Bank & Cash page
      // in sync with the account actually chosen.
      const response = await fetch('/api/receipts', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_id: invoice!.company_id,
          customer_id: invoice!.customer_id,
          payment_date: formData.payment_date,
          amount,
          currency: invoice!.currency || 'USD',
          payment_method: formData.payment_method,
          reference_number: formData.reference_number || null,
          notes: formData.notes || null,
          bank_account_id: formData.payment_method !== 'cash' ? bankAccountId || null : null,
          invoice_id: params.id,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Failed to record payment');
      }

      router.push(`/dashboard/invoices/${params.id}`);
    } catch (err: any) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return currencyFormatter(amount, invoice?.currency || 'USD');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Invoice not found</p>
        <Link href="/dashboard/invoices">
          <Button variant="outline" className="mt-4">
            Back to Invoices
          </Button>
        </Link>
      </div>
    );
  }

  const balanceDue = Number(invoice.total) - Number(invoice.amount_paid);

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <PageHeader title="Record Payment" />

      {/* Invoice Summary */}
      <Card className="mb-6">
        <CardBody className="pt-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500">Customer</p>
              <p className="font-medium">{invoice.customer?.name}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Invoice Total</p>
              <p className="font-medium">{formatCurrency(Number(invoice.total))}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Amount Paid</p>
              <p className="font-medium text-green-600">{formatCurrency(Number(invoice.amount_paid))}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Balance Due</p>
              <p className="font-semibold text-red-600">{formatCurrency(balanceDue)}</p>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Payment Form */}
      <Card>
        <CardHeader>
          <CardTitle>Payment Details</CardTitle>
        </CardHeader>
        <CardBody>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Payment Date"
                type="date"
                value={formData.payment_date}
                onChange={(e) => setFormData({ ...formData, payment_date: e.target.value })}
                required
              />

              <Input
                label="Amount"
                type="number"
                step="0.01"
                min="0.01"
                max={balanceDue}
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                required
              />
            </div>

            <Combobox
              label="Payment Method"
              value={formData.payment_method}
              onChange={(value) => setFormData({ ...formData, payment_method: value })}
              options={[
                { value: 'bank_transfer', label: 'Bank Transfer' },
                { value: 'check', label: 'Check' },
                { value: 'cash', label: 'Cash' },
                { value: 'credit_card', label: 'Credit Card' },
                { value: 'stripe', label: 'Stripe' },
                { value: 'other', label: 'Other' },
              ]}
              searchable={false}
              required
            />

            {formData.payment_method !== 'cash' && (
              bankAccounts.length > 0 ? (
                <Combobox
                  label="Bank Account"
                  value={bankAccountId}
                  onChange={setBankAccountId}
                  placeholder="Select account..."
                  options={bankAccounts.map((a) => ({
                    value: a.id,
                    label: a.name,
                    description: a.bank_name || undefined,
                  }))}
                  required
                />
              ) : (
                <p className="text-xs text-gray-500 -mt-1">
                  No bank accounts set up yet — this payment will be recorded against your default cash account.{' '}
                  <Link href="/dashboard/bank" className="text-blueox-primary hover:underline">Set one up</Link>
                </p>
              )
            )}

            <Input
              label="Reference Number"
              placeholder="Check number, transaction ID, etc."
              value={formData.reference_number}
              onChange={(e) => setFormData({ ...formData, reference_number: e.target.value })}
            />

            <Textarea
              label="Notes"
              rows={3}
              placeholder="Optional payment notes..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            />

            <div className="flex gap-3 pt-4">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blueox-primary to-blueox-primary-dark hover:from-blueox-primary-hover hover:to-blueox-primary text-black px-6 py-3 rounded-xl font-semibold transition-all duration-300 shadow-lg hover:shadow-xl hover:scale-[1.02] disabled:opacity-50 disabled:pointer-events-none disabled:hover:scale-100"
              >
                {submitting ? 'Recording...' : 'Record Payment'}
              </button>
              <Link href={`/dashboard/invoices/${params.id}`}>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
