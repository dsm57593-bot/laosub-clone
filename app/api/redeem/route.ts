import { NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseAdminClient } from '../../../lib/supabase-server';

const INVALID_CODE_MESSAGE = 'ລະຫັດບໍ່ຖືກຕ້ອງ ຫຼື ຖືກໃຊ້ງານໄປແລ້ວ';

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນໃຊ້ລະຫັດ' }, { status: 401 });
  }

  let body: { code?: unknown; userId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'ຂໍ້ມູນຄຳຂໍບໍ່ຖືກຕ້ອງ' }, { status: 400 });
  }

  if (typeof body.code !== 'string' || !body.code.trim() || typeof body.userId !== 'string') {
    return NextResponse.json({ error: 'ກະລຸນາກອກລະຫັດເປີດໃຊ້' }, { status: 400 });
  }
  if (body.userId !== user.id) {
    return NextResponse.json({ error: 'ບໍ່ມີສິດໃຊ້ງານບັນຊີນີ້' }, { status: 403 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.rpc('redeem_voucher', {
      p_code: body.code.trim().toUpperCase(),
      p_user_id: user.id,
    });

    if (error) {
      if (error.message.includes('VOUCHER_INVALID')) {
        return NextResponse.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });
      }
      if (error.message.includes('PROFILE_NOT_FOUND')) {
        return NextResponse.json({ error: 'ບໍ່ພົບຂໍ້ມູນສະມາຊິກ' }, { status: 404 });
      }
      throw error;
    }

    const profile = Array.isArray(data) ? data[0] : data;
    if (!profile) throw new Error('Voucher redemption returned no membership profile');

    return NextResponse.json({ profile });
  } catch (error) {
    console.error('Voucher redemption error:', error);
    return NextResponse.json(
      { error: 'ບໍ່ສາມາດເປີດໃຊ້ລະຫັດໄດ້ ກະລຸນາລອງໃໝ່ອີກຄັ້ງ' },
      { status: 500 }
    );
  }
}
