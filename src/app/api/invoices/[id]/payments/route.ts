import { NextRequest, NextResponse } from 'next/server';
import { requireCompanyAccess, requireSessionUser } from '@/lib/provider/route-guards';

// Recording a payment used to POST here, into invoice_payments - a separate, less complete
// mechanism than payments_received (no receipt number, no link from the Receipts screen, and
// originally no tie to the Bank & Cash page either). The invoice's Record Payment page now
// calls /api/receipts directly, the same place every other customer payment goes through.
// GET is kept so old invoice_payments rows recorded before this change stay readable.

// GET /api/invoices/[id]/payments - List payments (invoice_payments table; historical only -
// payments recorded after this change live in payments_received, shown on the invoice itself
// via its own payment_applications, not through this endpoint)
export async function GET(request: NextRequest, context: any) {
  const { params } = context || {};
  const resolvedParams = await params;
  try {
    const { db, user, errorResponse } = await requireSessionUser();
    if (errorResponse || !user) {
      return errorResponse!;
    }

    const invoiceResult = await db.query<{ company_id: string }>(
      'SELECT company_id FROM invoices WHERE id = $1 LIMIT 1',
      [resolvedParams.id]
    );

    const invoice = invoiceResult.rows[0];
    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const companyAccessError = await requireCompanyAccess(user.id, invoice.company_id);
    if (companyAccessError) {
      return companyAccessError;
    }

    const payments = await db.query<any>(
      `SELECT ip.*, ba.name AS bank_account_name
       FROM invoice_payments ip
       LEFT JOIN bank_accounts ba ON ba.id = ip.bank_account_id
       WHERE ip.invoice_id = $1
       ORDER BY ip.payment_date DESC`,
      [resolvedParams.id]
    );

    const data = payments.rows.map((row) => ({
      ...row,
      bank_accounts: row.bank_account_name ? { name: row.bank_account_name } : null,
    }));

    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
