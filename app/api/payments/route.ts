import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseAdminClient } from '../../../lib/supabase-server';
import { getPlanAmountLak, type BillingPeriod, type PaidPlan } from '../../../lib/payment-pricing';

const MAX_SLIP_SIZE = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createReference(): string {
  const value = Array.from(randomBytes(6), (byte) => REFERENCE_ALPHABET[byte & 31]).join('');
  return `LS-${value}`;
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບ' }, { status: 401 });

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('payments')
      .select('id, reference, plan, billing_period, amount_lak, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ payments: data });
  } catch (error) {
    console.error('Payment history lookup error:', error);
    return NextResponse.json({ error: 'ບໍ່ສາມາດໂຫຼດປະຫວັດການຊຳລະໄດ້' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບ' }, { status: 401 });

  let body: { plan?: unknown; billingPeriod?: unknown; slipPath?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'ຂໍ້ມູນຄຳຂໍບໍ່ຖືກຕ້ອງ' }, { status: 400 });
  }

  if ((body.plan !== 'plus' && body.plan !== 'pro') ||
      (body.billingPeriod !== 'monthly' && body.billingPeriod !== 'yearly') ||
      typeof body.slipPath !== 'string') {
    return NextResponse.json({ error: 'ກະລຸນາເລືອກແພັກເກດ ແລະອັບໂຫຼດຮູບສະລິບ' }, { status: 400 });
  }

  const plan = body.plan as PaidPlan;
  const billingPeriod = body.billingPeriod as BillingPeriod;
  const filePathPattern = new RegExp(
    `^${user.id}/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.(jpg|png|webp)$`,
    'i'
  );
  if (!filePathPattern.test(body.slipPath)) {
    return NextResponse.json({ error: 'ເສັ້ນທາງຮູບສະລິບບໍ່ຖືກຕ້ອງ' }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data: slip, error: slipError } = await supabase.storage.from('slips').download(body.slipPath);
    if (slipError) {
      return NextResponse.json({ error: 'ບໍ່ພົບຮູບສະລິບ ກະລຸນາອັບໂຫຼດໃໝ່' }, { status: 400 });
    }
    if (!IMAGE_TYPES.has(slip.type) || slip.size === 0 || slip.size > MAX_SLIP_SIZE) {
      await supabase.storage.from('slips').remove([body.slipPath]);
      return NextResponse.json({ error: 'ຮອງຮັບສະເພາະຮູບ JPG, PNG ຫຼື WebP ຂະໜາດບໍ່ເກີນ 10 MB' }, { status: 400 });
    }

    const amountLak = getPlanAmountLak(plan, billingPeriod);
    for (let attempt = 0; attempt < 5; attempt++) {
      const reference = createReference();
      const { data, error } = await supabase
        .from('payments')
        .insert({
          user_id: user.id,
          reference,
          plan,
          billing_period: billingPeriod,
          amount_lak: amountLak,
          slip_path: body.slipPath,
        })
        .select('id, reference, plan, billing_period, amount_lak, status, created_at')
        .single();

      if (!error) return NextResponse.json({ payment: data }, { status: 201 });
      if (error.code !== '23505') {
        await supabase.storage.from('slips').remove([body.slipPath]);
        throw error;
      }
    }

    await supabase.storage.from('slips').remove([body.slipPath]);
    throw new Error('Unable to generate a unique payment reference after several attempts');
  } catch (error) {
    console.error('Payment submission error:', error);
    return NextResponse.json({ error: 'ບັນທຶກການຊຳລະບໍ່ສຳເລັດ ກະລຸນາລອງໃໝ່' }, { status: 500 });
  }
}
