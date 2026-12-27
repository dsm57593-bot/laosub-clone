import { NextResponse } from 'next/server';
import { authorizeAdmin } from '../../../../lib/admin-auth';
import { getSupabaseAdminClient } from '../../../../lib/supabase-server';

type PaymentRow = {
  id: string;
  user_id: string;
  reference: string;
  plan: 'plus' | 'pro';
  billing_period: 'monthly' | 'yearly';
  amount_lak: number;
  status: 'pending' | 'approved' | 'cancelled';
  slip_path: string;
  created_at: string;
};

export async function GET(request: Request) {
  const authorizationError = authorizeAdmin(request);
  if (authorizationError) return authorizationError;

  try {
    const supabase = getSupabaseAdminClient();
    const rows: PaymentRow[] = [];
    const pageSize = 250;

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from('payments')
        .select('id, user_id, reference, plan, billing_period, amount_lak, status, slip_path, created_at')
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) throw error;
      rows.push(...(data as PaymentRow[]));
      if (data.length < pageSize) break;
    }

    const payments = await Promise.all(rows.map(async (payment) => {
      const { data, error } = await supabase.storage.from('slips')
        .createSignedUrl(payment.slip_path, 60 * 60);
      if (error) {
        console.error(`Unable to create signed URL for payment ${payment.reference}:`, error);
      }
      return { ...payment, slipUrl: data?.signedUrl ?? null };
    }));
    const revenueLak = rows
      .filter((payment) => payment.status === 'approved')
      .reduce((total, payment) => total + payment.amount_lak, 0);

    return NextResponse.json({ payments, revenueLak });
  } catch (error) {
    console.error('Admin payment listing error:', error);
    return NextResponse.json({ error: 'ບໍ່ສາມາດໂຫຼດລາຍການຊຳລະໄດ້' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const authorizationError = authorizeAdmin(request);
  if (authorizationError) return authorizationError;

  let body: { paymentId?: unknown; action?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'ຂໍ້ມູນຄຳຂໍບໍ່ຖືກຕ້ອງ' }, { status: 400 });
  }

  if (typeof body.paymentId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.paymentId) ||
      (body.action !== 'approve' && body.action !== 'cancel')) {
    return NextResponse.json({ error: 'ລາຍການຊຳລະ ຫຼື ຄຳສັ່ງບໍ່ຖືກຕ້ອງ' }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.rpc('admin_review_payment', {
      p_payment_id: body.paymentId,
      p_action: body.action,
    });

    if (error) {
      if (error.message.includes('PAYMENT_NOT_PENDING')) {
        return NextResponse.json({ error: 'ລາຍການນີ້ຖືກກວດແລ້ວ' }, { status: 409 });
      }
      if (error.message.includes('PAYMENT_NOT_FOUND')) {
        return NextResponse.json({ error: 'ບໍ່ພົບລາຍການຊຳລະ' }, { status: 404 });
      }
      throw error;
    }

    return NextResponse.json({ result: Array.isArray(data) ? data[0] : data });
  } catch (error) {
    console.error('Admin payment review error:', error);
    return NextResponse.json({ error: 'ບັນທຶກຜົນກວດສອບບໍ່ສຳເລັດ' }, { status: 500 });
  }
}
