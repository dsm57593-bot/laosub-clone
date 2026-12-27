import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorizeAdmin } from '../../../../lib/admin-auth';
import { getSupabaseAdminClient } from '../../../../lib/supabase-server';

type VoucherRow = {
  id: string;
  code: string;
  plan: 'plus' | 'pro';
  duration_days: number;
  is_used: boolean;
  used_by: string | null;
  used_at: string | null;
  created_at: string;
};

export async function GET(request: Request) {
  const authorizationError = authorizeAdmin(request);
  if (authorizationError) return authorizationError;

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('vouchers')
      .select('id, code, plan, duration_days, is_used, used_by, used_at, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ vouchers: data as VoucherRow[] });
  } catch (error) {
    console.error('Admin voucher listing error:', error);
    return NextResponse.json({ error: 'ບໍ່ສາມາດໂຫຼດລາຍການລະຫັດໄດ້' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const authorizationError = authorizeAdmin(request);
  if (authorizationError) return authorizationError;

  let body: { plan?: unknown; durationDays?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'ຂໍ້ມູນຄຳຂໍບໍ່ຖືກຕ້ອງ' }, { status: 400 });
  }

  if ((body.plan !== 'plus' && body.plan !== 'pro') ||
      (body.durationDays !== 30 && body.durationDays !== 365)) {
    return NextResponse.json({ error: 'ກະລຸນາເລືອກແພັກເກດ ແລະລະຍະເວລາໃຫ້ຖືກຕ້ອງ' }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    for (let attempt = 0; attempt < 5; attempt++) {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const randomCharacters = Array.from(randomBytes(12), (byte) => alphabet[byte & 31]).join('');
      const code = `LAO-${randomCharacters.slice(0, 4)}-${randomCharacters.slice(4, 8)}-${randomCharacters.slice(8)}`;
      const { data, error } = await supabase
        .from('vouchers')
        .insert({ code, plan: body.plan, duration_days: body.durationDays })
        .select('id, code, plan, duration_days, is_used, used_by, used_at, created_at')
        .single();

      if (!error) return NextResponse.json({ voucher: data as VoucherRow }, { status: 201 });
      if (error.code !== '23505') throw error;
    }

    throw new Error('Unable to generate a unique voucher after several attempts');
  } catch (error) {
    console.error('Admin voucher creation error:', error);
    return NextResponse.json({ error: 'ບໍ່ສາມາດສ້າງລະຫັດໄດ້' }, { status: 500 });
  }
}
