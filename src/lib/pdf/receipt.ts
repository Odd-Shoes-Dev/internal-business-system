// Receipt PDF Generation Utility

import { Invoice, InvoiceLine, Customer } from '@/types/database';
import { formatCurrency as currencyFormatter } from '@/lib/currency';

interface CompanyInfo {
  name: string;
  logo_url: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  tax_id: string | null;
  registration_number: string | null;
  duns_number: string | null;
  contacts?: { type: 'email' | 'phone'; label: string; value: string }[];
  website: string | null;
}

interface ReceiptPDFData {
  invoice: Invoice;
  lineItems: InvoiceLine[];
  customer: Customer;
  company: CompanyInfo;
}

interface PaymentReceiptPDFData {
  payment: {
    payment_number: string;
    payment_date: string;
    amount: number;
    currency: string;
    payment_method: string;
    reference_number: string | null;
    notes: string | null;
  };
  applications: Array<{
    amount_applied: number;
    invoice: {
      invoice_number: string;
      invoice_date?: string | null;
      document_type?: string;
    } | null;
  }>;
  customer: Customer;
  company: CompanyInfo;
}

// Renders a receipt directly from a payment record (payments_received), for payments that
// were recorded against an invoice's own balance (Record Payment) or an applied credit,
// rather than through a standalone receipt document. Shows what the payment was applied to
// instead of line items, since a bare payment has no items of its own.
export function generatePaymentReceiptHTML(data: PaymentReceiptPDFData): string {
  const { payment, applications, customer } = data;

  // Matches the invoice's own print design (src/app/dashboard/invoices/[id]/page.tsx
  // handlePrint) - light gray borders, rounded info boxes, status pills - rather than the
  // older navy/green look generateReceiptHTML still uses, so a payment receipt looks like it
  // belongs to the same set of documents as a printed invoice.
  const formatCurrency = (amount: number) => {
    return currencyFormatter(amount, payment.currency as any || 'USD');
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const documentLabel = (documentType?: string) => {
    if (documentType === 'pos_sale') return 'POS Sale';
    if (documentType === 'receipt') return 'Receipt';
    return 'Invoice';
  };

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Receipt ${payment.payment_number}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          color: #111827;
          background: white;
          padding: 40px;
        }
        .header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 30px;
          border-bottom: 2px solid #e5e7eb;
          padding-bottom: 20px;
        }
        .company-section { display: flex; align-items: center; }
        .logo { width: 200px; height: 200px; margin-right: 20px; border-radius: 8px; object-fit: contain; }
        .company-info h1 { font-size: 24px; font-weight: bold; color: #1e3a5f; margin-bottom: 8px; }
        .company-info .address { font-size: 11px; color: #6b7280; margin-bottom: 3px; line-height: 1.5; }
        .receipt-header { text-align: right; }
        .receipt-header h2 { font-size: 28px; font-weight: bold; color: #1e3a5f; margin-bottom: 4px; }
        .receipt-header .number { font-size: 14px; color: #6b7280; }
        .status-badge {
          display: inline-block;
          padding: 4px 12px;
          border-radius: 12px;
          font-size: 11px;
          font-weight: 600;
          text-transform: uppercase;
          margin-top: 8px;
          background: #d1fae5;
          color: #065f46;
        }
        .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 25px 0; }
        .section { border: 1px solid #e5e7eb; border-radius: 8px; padding: 15px; background: #f9fafb; }
        .section h3 { font-size: 12px; font-weight: bold; color: #6b7280; margin-bottom: 10px; text-transform: uppercase; }
        .section p { font-size: 14px; color: #111827; margin-bottom: 4px; }
        .section .label { font-size: 12px; color: #6b7280; }
        .section .value { font-size: 14px; color: #111827; font-weight: 500; }
        .items-table { width: 100%; border-collapse: collapse; margin: 25px 0; }
        .items-table thead { background: #f9fafb; }
        .items-table th { text-align: left; padding: 12px; font-size: 12px; font-weight: bold; color: #6b7280; text-transform: uppercase; border-bottom: 2px solid #e5e7eb; }
        .items-table th.text-right, .items-table td.text-right { text-align: right; }
        .items-table td { padding: 12px; border-bottom: 1px solid #e5e7eb; }
        .totals-section { margin: 30px 0; padding: 20px; border: 2px solid #e5e7eb; border-radius: 8px; display: flex; justify-content: flex-end; }
        .totals-box { min-width: 300px; }
        .total-row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 18px; font-weight: bold; color: #16a34a; }
        .notes-section { margin: 25px 0; padding: 20px; background: #f9fafb; border-radius: 8px; }
        .notes-section h3 { font-size: 12px; font-weight: bold; color: #6b7280; margin-bottom: 10px; text-transform: uppercase; }
        .notes-section p { font-size: 14px; color: #111827; white-space: pre-wrap; }
        .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 11px; color: #6b7280; }
        @media print { body { padding: 20px; } @page { margin: 0.5in; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="company-section">
          ${data.company.logo_url ? `<img src="${data.company.logo_url}" alt="${data.company.name} Logo" class="logo" />` : ''}
          <div class="company-info">
            <h1>${data.company.name}</h1>
            ${data.company.address ? `<p class="address">${data.company.address}</p>` : ''}
            ${data.company.city || data.company.country ? `<p class="address">${[data.company.city, data.company.country].filter(Boolean).join(', ')}</p>` : ''}
            ${data.company.phone ? `<p class="address">Tel: ${data.company.phone}</p>` : ''}
            ${data.company.email ? `<p class="address">Email: ${data.company.email}</p>` : ''}
            ${(data.company.contacts || []).map(c => `<p class="address">${c.label}: ${c.value}</p>`).join('')}
            ${data.company.website ? `<p class="address">Website: ${data.company.website}</p>` : ''}
            ${[data.company.tax_id ? `TIN: ${data.company.tax_id}` : '', data.company.registration_number ? `Reg. No: ${data.company.registration_number}` : '', data.company.duns_number ? `DUNS: ${data.company.duns_number}` : ''].filter(Boolean).map(s => `<p class="address">${s}</p>`).join('')}
          </div>
        </div>
        <div class="receipt-header">
          <h2>RECEIPT</h2>
          <p class="number">#${payment.payment_number}</p>
          <span class="status-badge">Payment Received</span>
        </div>
      </div>

      <div class="details-grid">
        <div class="section">
          <h3>Received From</h3>
          <p><strong>${customer.name}</strong></p>
          ${customer.email ? `<p>${customer.email}</p>` : ''}
          ${customer.phone ? `<p>${customer.phone}</p>` : ''}
          ${customer.address_line1 ? `<p style="margin-top: 8px;">${customer.address_line1}</p>` : ''}
          ${customer.city ? `<p>${[customer.city, customer.state, customer.zip_code].filter(Boolean).join(', ')}</p>` : ''}
        </div>
        <div class="section">
          <h3>Receipt Details</h3>
          <p><span class="label">Payment Date:</span> <span class="value">${formatDate(payment.payment_date)}</span></p>
          <p><span class="label">Payment Method:</span> <span class="value" style="text-transform: capitalize;">${payment.payment_method.replace('_', ' ')}</span></p>
          ${payment.reference_number ? `<p><span class="label">Reference:</span> <span class="value">${payment.reference_number}</span></p>` : ''}
        </div>
      </div>

      <table class="items-table">
        <thead>
          <tr>
            <th>Applied To</th>
            <th>Document #</th>
            <th>Date</th>
            <th class="text-right">Amount Applied</th>
          </tr>
        </thead>
        <tbody>
          ${applications.length > 0 ? applications.map(app => `
            <tr>
              <td>${app.invoice ? documentLabel(app.invoice.document_type) : 'Unapplied credit'}</td>
              <td>${app.invoice?.invoice_number || '-'}</td>
              <td>${app.invoice?.invoice_date ? formatDate(app.invoice.invoice_date) : '-'}</td>
              <td class="text-right">${formatCurrency(Number(app.amount_applied))}</td>
            </tr>
          `).join('') : `
            <tr><td colspan="4">Not yet applied to an invoice</td></tr>
          `}
        </tbody>
      </table>

      <div class="totals-section">
        <div class="totals-box">
          <div class="total-row">
            <span>Amount Received</span>
            <span>${formatCurrency(Number(payment.amount))}</span>
          </div>
        </div>
      </div>

      ${payment.notes ? `
      <div class="notes-section">
        <h3>Notes</h3>
        <p>${payment.notes}</p>
      </div>
      ` : ''}

      <div class="footer">
        <p>This is a computer-generated document. No signature required.</p>
        <p>Generated on ${new Date().toLocaleString()}</p>
      </div>
    </body>
    </html>
  `;
}

export function generateReceiptHTML(data: ReceiptPDFData): string {
  const { invoice, lineItems, customer } = data;

  const formatCurrency = (amount: number) => {
    return currencyFormatter(amount, invoice.currency as any || 'USD');
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const formatTime = (date: string) => {
    return new Date(date).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Receipt ${invoice.receipt_number}</title>
      <style>
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          font-size: 14px;
          color: #333;
          line-height: 1.5;
        }
        .receipt {
          max-width: 800px;
          margin: 0 auto;
          padding: 40px;
          background: white;
        }
        .header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 40px;
          padding-bottom: 20px;
          border-bottom: 2px solid #1e3a5f;
        }
        .logo-section {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .logo {
          width: 200px;
          height: 200px;
        }
        .company-info {
          flex: 1;
        }
        .company-name {
          font-size: 24px;
          font-weight: 700;
          color: #1e3a5f;
          margin-bottom: 4px;
        }
        .company-details {
          font-size: 11px;
          color: #666;
          line-height: 1.4;
        }
        .company-details p {
          margin: 2px 0;
        }
        .receipt-title {
          text-align: right;
        }
        .receipt-title h1 {
          font-size: 32px;
          color: #1e3a5f;
          margin-bottom: 4px;
        }
        .receipt-number {
          font-size: 16px;
          color: #666;
        }
        .paid-stamp {
          display: inline-block;
          padding: 8px 20px;
          background: #d1fae5;
          color: #152a45;
          font-weight: 700;
          font-size: 16px;
          border-radius: 6px;
          border: 2px solid #1e3a5f;
          margin-top: 8px;
        }
        .payment-received-box {
          background: #d1fae5;
          border-left: 4px solid #1e3a5f;
          padding: 20px;
          margin-bottom: 30px;
          border-radius: 6px;
        }
        .payment-received-box h3 {
          color: #152a45;
          font-size: 16px;
          margin-bottom: 12px;
        }
        .payment-details-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 12px;
        }
        .payment-detail-item {
          display: flex;
          justify-content: space-between;
        }
        .payment-detail-item .label {
          color: #1e3a5f;
          font-weight: 600;
        }
        .payment-detail-item .value {
          color: #152a45;
        }
        .info-section {
          display: flex;
          justify-content: space-between;
          margin-bottom: 30px;
        }
        .info-block h3 {
          font-size: 12px;
          color: #999;
          text-transform: uppercase;
          letter-spacing: 1px;
          margin-bottom: 8px;
        }
        .info-block p {
          margin-bottom: 4px;
        }
        .info-block strong {
          color: #1e3a5f;
        }
        .dates-block {
          text-align: right;
        }
        .dates-block .date-row {
          display: flex;
          justify-content: flex-end;
          gap: 20px;
          margin-bottom: 4px;
        }
        .dates-block .label {
          color: #999;
          min-width: 120px;
        }
        .dates-block .value {
          min-width: 140px;
          text-align: right;
        }
        .items-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 30px;
        }
        .items-table th {
          background: #1e3a5f;
          color: white;
          padding: 12px;
          text-align: left;
          font-weight: 600;
        }
        .items-table th:last-child,
        .items-table td:last-child {
          text-align: right;
        }
        .items-table td {
          padding: 12px;
          border-bottom: 1px solid #eee;
        }
        .items-table tr:nth-child(even) {
          background: #f0fdf4;
        }
        .totals-section {
          display: flex;
          justify-content: flex-end;
          margin-bottom: 30px;
        }
        .totals-table {
          width: 300px;
        }
        .totals-row {
          display: flex;
          justify-content: space-between;
          padding: 8px 0;
          border-bottom: 1px solid #eee;
        }
        .totals-row.grand-total {
          font-size: 18px;
          font-weight: 700;
          color: #1e3a5f;
          border-bottom: 2px solid #1e3a5f;
          padding-top: 12px;
        }
        .totals-row.amount-paid {
          font-size: 20px;
          font-weight: 700;
          color: #1e3a5f;
          background: #d1fae5;
          padding: 12px;
          margin-top: 8px;
          border-radius: 6px;
        }
        .notes {
          margin-top: 30px;
          padding-top: 20px;
          border-top: 1px solid #eee;
        }
        .notes h3 {
          font-size: 14px;
          color: #1e3a5f;
          margin-bottom: 8px;
        }
        .notes p {
          color: #666;
        }
        .footer {
          margin-top: 40px;
          text-align: center;
          color: #999;
          font-size: 12px;
        }
        .signature-section {
          margin-top: 40px;
          padding-top: 20px;
          border-top: 1px solid #eee;
          display: flex;
          justify-content: space-between;
        }
        .signature-box {
          width: 45%;
          text-align: center;
        }
        .signature-line {
          border-top: 2px solid #333;
          margin-top: 60px;
          padding-top: 8px;
          font-size: 12px;
          color: #666;
        }
        @media print {
          body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          .receipt { padding: 20px; }
        }
      </style>
    </head>
    <body>
      <div class="receipt">
        <div class="header">
          <div class="logo-section">
            ${data.company.logo_url ? `<img src="${data.company.logo_url}" alt="${data.company.name}" class="logo">` : ''}
            <div class="company-info">
              <div class="company-name">${data.company.name}</div>
              <div class="company-details">
                ${data.company.address ? `<p>${data.company.address}</p>` : ''}
                ${data.company.city || data.company.country ? `<p>${[data.company.city, data.company.country].filter(Boolean).join(', ')}</p>` : ''}
                ${data.company.phone ? `<p>Tel: ${data.company.phone}</p>` : ''}
                ${data.company.email ? `<p>Email: ${data.company.email}</p>` : ''}
                ${(data.company.contacts || []).map(c => `<p>${c.label}: ${c.value}</p>`).join('')}
                ${data.company.website ? `<p>Website: ${data.company.website}</p>` : ''}
                ${[data.company.tax_id ? `TIN: ${data.company.tax_id}` : '', data.company.registration_number ? `Reg. No: ${data.company.registration_number}` : '', data.company.duns_number ? `DUNS: ${data.company.duns_number}` : ''].filter(Boolean).map(s => `<p>${s}</p>`).join('')}
              </div>
            </div>
          </div>
          <div class="receipt-title">
            <h1>RECEIPT</h1>
            <p class="receipt-number">${invoice.receipt_number}</p>
            <span class="paid-stamp">✓ PAID IN FULL</span>
          </div>
        </div>

        <div class="payment-received-box">
          <h3>✓ Payment Received</h3>
          <div class="payment-details-grid">
            <div class="payment-detail-item">
              <span class="label">Amount Paid:</span>
              <span class="value">${formatCurrency(Number(invoice.amount_paid || invoice.total))}</span>
            </div>
            <div class="payment-detail-item">
              <span class="label">Payment Date:</span>
              <span class="value">${formatDate(invoice.created_at)}</span>
            </div>
            <div class="payment-detail-item">
              <span class="label">Payment Method:</span>
              <span class="value">${invoice.payment_terms ? 'Bank Transfer' : 'Cash'}</span>
            </div>
            <div class="payment-detail-item">
              <span class="label">Transaction ID:</span>
              <span class="value">${invoice.receipt_number}</span>
            </div>
          </div>
        </div>

        <div class="info-section">
          <div class="info-block">
            <h3>Received From</h3>
            <p><strong>${customer.name}</strong></p>
            ${customer.address_line1 ? `<p>${customer.address_line1}</p>` : ''}
            ${customer.address_line2 ? `<p>${customer.address_line2}</p>` : ''}
            ${customer.city || customer.state || customer.zip_code ? 
              `<p>${[customer.city, customer.state, customer.zip_code].filter(Boolean).join(', ')}</p>` : ''}
            ${customer.email ? `<p>${customer.email}</p>` : ''}
            ${customer.phone ? `<p>${customer.phone}</p>` : ''}
          </div>
          <div class="info-block dates-block">
            <div class="date-row">
              <span class="label">Receipt Date:</span>
              <span class="value">${formatDate(invoice.invoice_date)}</span>
            </div>
            <div class="date-row">
              <span class="label">Receipt Time:</span>
              <span class="value">${formatTime(invoice.created_at)}</span>
            </div>
            ${invoice.invoice_number ? `
            <div class="date-row">
              <span class="label">Related Invoice:</span>
              <span class="value">${invoice.invoice_number}</span>
            </div>
            ` : ''}
          </div>
        </div>

        <div class="info-block" style="margin-bottom: 20px;">
          <h3>Received By</h3>
          <p><strong>${data.company.name}</strong></p>
          ${data.company.address ? `<p>${data.company.address}</p>` : ''}
          ${data.company.city || data.company.country ? `<p>${[data.company.city, data.company.country].filter(Boolean).join(', ')}</p>` : ''}
          ${data.company.phone ? `<p>Tel: ${data.company.phone}</p>` : ''}
        </div>

        <table class="items-table">
          <thead>
            <tr>
              <th style="width: 50%">Description</th>
              <th style="width: 15%">Quantity</th>
              <th style="width: 20%">Unit Price</th>
              <th style="width: 15%">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${lineItems.map(item => `
              <tr>
                <td>${item.description}</td>
                <td>${item.quantity}</td>
                <td>${formatCurrency(Number(item.unit_price))}</td>
                <td>${formatCurrency(Number(item.line_total))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="totals-section">
          <div class="totals-table">
            <div class="totals-row">
              <span>Subtotal</span>
              <span>${formatCurrency(Number(invoice.subtotal))}</span>
            </div>
            ${Number(invoice.discount_amount) > 0 ? `
            <div class="totals-row">
              <span>Discount</span>
              <span>-${formatCurrency(Number(invoice.discount_amount))}</span>
            </div>
            ` : ''}
            <div class="totals-row">
              <span>Tax</span>
              <span>${formatCurrency(Number(invoice.tax_amount))}</span>
            </div>
            <div class="totals-row grand-total">
              <span>Total</span>
              <span>${formatCurrency(Number(invoice.total))}</span>
            </div>
            <div class="totals-row amount-paid">
              <span>✓ Amount Paid</span>
              <span>${formatCurrency(Number(invoice.amount_paid || invoice.total))}</span>
            </div>
            <div class="totals-row" style="font-weight: 600; color: #1e3a5f;">
              <span>Balance Due</span>
              <span>${formatCurrency(0)}</span>
            </div>
          </div>
        </div>

        ${invoice.notes ? `
        <div class="notes">
          <h3>Notes</h3>
          <p>${invoice.notes}</p>
        </div>
        ` : ''}

        <div class="signature-section">
          <div class="signature-box">
            <div class="signature-line">
              Customer Signature
            </div>
          </div>
          <div class="signature-box">
            <div class="signature-line">
              Authorized Signature<br>
              <strong>${data.company.name}</strong>
            </div>
          </div>
        </div>

        <div class="footer">
          <p>Thank you for your payment!</p>
          <p style="margin-top: 8px;">${data.company.name}${data.company.address ? ' • ' + data.company.address : ''}${data.company.city ? ', ' + data.company.city : ''}</p>
          ${data.company.phone || data.company.email || data.company.website ? `<p>${[data.company.phone ? 'Tel: ' + data.company.phone : '', data.company.email ? 'Email: ' + data.company.email : '', data.company.website].filter(Boolean).join(' • ')}</p>` : ''}
          ${[data.company.tax_id ? `TIN: ${data.company.tax_id}` : '', data.company.registration_number ? `Reg. No: ${data.company.registration_number}` : '', data.company.duns_number ? `DUNS: ${data.company.duns_number}` : ''].filter(Boolean).map(s => `<p>${s}</p>`).join('')}
          <p style="margin-top: 12px; color: #666; font-size: 11px;">
            This is an official receipt for accounting purposes.
          </p>
        </div>
      </div>
    </body>
    </html>
  `;
}
