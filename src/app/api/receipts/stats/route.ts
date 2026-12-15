import { NextRequest, NextResponse } from 'next/server';
import { requireSessionUser } from '@/lib/provider/route-guards';

export async function GET(request: NextRequest) {
  try {
    const { db, user, errorResponse } = await requireSessionUser();
    if (errorResponse || !user) return errorResponse!;

    // Get user's company
    const userCompany = await db.query<{ company_id: string }>(
      `SELECT company_id
       FROM user_companies
       WHERE user_id = $1
       ORDER BY is_primary DESC, joined_at ASC
       LIMIT 1`,
      [user.id]
    );

    if (!userCompany.rowCount) {
      return NextResponse.json({ error: 'No company found for user' }, { status: 403 });
    }

    const companyId = userCompany.rows[0].company_id;

    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get('customer_id');

    const params: any[] = [companyId];
    let whereSql = 'WHERE company_id = $1';

    if (customerId) {
      params.push(customerId);
      whereSql += ` AND customer_id = $${params.length}`;
    }

    // Every real payment - however it was recorded (Record Payment, standalone receipt, or
    // POS) - lands in payments_received, so that's the source of truth for "all receipts",
    // not just the invoices rows that happen to be standalone receipt documents.
    const payments = await db.query<{ amount: number | string; payment_date: string }>(
      `SELECT amount, payment_date
       FROM payments_received
       ${whereSql}`,
      params
    );

    let totalAmount = 0;
    let thisMonthCount = 0;

    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    for (const payment of payments.rows || []) {
      totalAmount += Number(payment.amount) || 0;

      const paymentDate = new Date(payment.payment_date);
      if (paymentDate >= firstDayOfMonth) {
        thisMonthCount++;
      }
    }

    return NextResponse.json({
      totalAmount,
      totalCount: payments.rows?.length || 0,
      thisMonthCount,
    });
  } catch (error) {
    console.error('Error calculating receipts stats:', error);
    return NextResponse.json(
      { error: 'Failed to calculate receipts stats' },
      { status: 500 }
    );
  }
}
