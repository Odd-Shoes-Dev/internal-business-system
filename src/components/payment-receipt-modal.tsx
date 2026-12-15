'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { XMarkIcon, PrinterIcon } from '@heroicons/react/24/outline';
import { formatCurrency as currencyFormatter } from '@/lib/currency';
import { generatePaymentReceiptHTML } from '@/lib/pdf/receipt';
import { useCompany } from '@/contexts/company-context';
import type { Customer } from '@/types/database';

interface PaymentApplication {
  id: string;
  amount_applied: number;
  invoice: {
    id: string;
    invoice_number: string;
    invoice_date?: string | null;
    document_type?: string;
  } | null;
}

interface PaymentDetail {
  id: string;
  payment_number: string;
  payment_date: string;
  amount: number;
  currency: string;
  payment_method: string;
  reference_number: string | null;
  notes: string | null;
  customer: Customer | null;
  payment_applications: PaymentApplication[];
}

function documentLabel(documentType?: string) {
  if (documentType === 'pos_sale') return 'POS Sale';
  if (documentType === 'receipt') return 'Receipt';
  return 'Invoice';
}

// Shared "receipt view" for a single payment, regardless of how it was recorded (Record
// Payment on an invoice, a standalone receipt, a POS sale, or a credit application). Every
// payment lands in payments_received, so this is the one place that can always show a
// receipt for it - used from the Receipts list and from an invoice's Payment History.
export function PaymentReceiptModal({ paymentId, onClose }: { paymentId: string | null; onClose: () => void }) {
  const { company } = useCompany();
  const [payment, setPayment] = useState<PaymentDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!paymentId) {
      setPayment(null);
      return;
    }
    setLoading(true);
    fetch(`/api/receipts/${paymentId}`, { credentials: 'include' })
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || 'Failed to load payment');
        setPayment(payload.data);
      })
      .catch((error: any) => {
        toast.error(error.message || 'Failed to load payment');
        onClose();
      })
      .finally(() => setLoading(false));
  }, [paymentId]);

  if (!paymentId) return null;

  const formatCurrency = (amount: number, currency?: string) =>
    currencyFormatter(amount, (currency || payment?.currency || 'USD') as any);

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  const handlePrint = () => {
    if (!payment) return;
    const html = generatePaymentReceiptHTML({
      payment,
      applications: payment.payment_applications,
      customer: payment.customer || ({ name: 'Customer' } as Customer),
      company: {
        name: company?.name || 'Company Name',
        logo_url: company?.logo_url || null,
        email: company?.email || null,
        phone: company?.phone || null,
        address: company?.address || null,
        city: company?.city || null,
        country: company?.country || null,
        tax_id: company?.tax_id || null,
        registration_number: company?.registration_number || null,
        duns_number: company?.duns_number || null,
        website: company?.website || null,
      },
    });

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => printWindow.print(), 250);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900">Payment Receipt</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {loading || !payment ? (
            <div className="py-10 text-center text-gray-500">Loading...</div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{payment.payment_number}</p>
                  <p className="text-2xl font-bold text-gray-900">{formatCurrency(Number(payment.amount))}</p>
                </div>
                <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-semibold bg-green-100 text-green-700 capitalize">
                  {payment.payment_method.replace('_', ' ')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-gray-500">Date</p>
                  <p className="font-medium text-gray-900">{formatDate(payment.payment_date)}</p>
                </div>
                <div>
                  <p className="text-gray-500">Customer</p>
                  <p className="font-medium text-gray-900">{payment.customer?.name || 'Unknown'}</p>
                </div>
                {payment.reference_number && (
                  <div className="col-span-2">
                    <p className="text-gray-500">Reference</p>
                    <p className="font-medium text-gray-900">{payment.reference_number}</p>
                  </div>
                )}
              </div>

              <div>
                <p className="text-sm font-semibold text-gray-700 mb-2">Applied To</p>
                {payment.payment_applications.length === 0 ? (
                  <p className="text-sm text-gray-400">Not yet applied to an invoice</p>
                ) : (
                  <div className="space-y-2">
                    {payment.payment_applications.map((app) => (
                      <div key={app.id} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                        <div>
                          <p className="text-xs text-gray-500">{documentLabel(app.invoice?.document_type)}</p>
                          {app.invoice ? (
                            <Link
                              href={`/dashboard/invoices/${app.invoice.id}`}
                              className="font-medium text-blueox-primary hover:underline"
                            >
                              {app.invoice.invoice_number}
                            </Link>
                          ) : (
                            <p className="font-medium text-gray-900">-</p>
                          )}
                        </div>
                        <p className="font-semibold text-gray-900">{formatCurrency(Number(app.amount_applied))}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {payment.notes && (
                <div>
                  <p className="text-sm font-semibold text-gray-700 mb-1">Notes</p>
                  <p className="text-sm text-gray-600">{payment.notes}</p>
                </div>
              )}

              <button
                onClick={handlePrint}
                className="btn-primary w-full inline-flex items-center justify-center gap-2"
              >
                <PrinterIcon className="w-4 h-4" />
                Print Receipt
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
