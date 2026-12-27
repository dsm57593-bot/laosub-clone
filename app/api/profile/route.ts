import { NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseAdminClient } from '../../../lib/supabase-server';
import type { MembershipPlan } from '../../../lib/supabase';

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບ' }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data: existingProfile, error } = await supabase
      .from('profiles')
      .select('plan, expires_at')
      .eq('id', user.id)
      .maybeSingle();

    if (error) throw error;
    let profile = existingProfile;
    if (!profile) {
      const { error: insertError } = await supabase
        .from('profiles')
        .insert({ id: user.id, plan: 'free' });

      if (insertError && insertError.code !== '23505') throw insertError;

      const { data: createdProfile, error: lookupError } = await supabase
        .from('profiles')
        .select('plan, expires_at')
        .eq('id', user.id)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (!createdProfile) throw new Error('Profile creation returned no membership profile');
      profile = createdProfile;
    }

    const isExpired = profile.expires_at !== null && Date.parse(profile.expires_at) <= Date.now();
    if (isExpired && profile.plan !== 'free') {
      const { data: updatedProfile, error: updateError } = await supabase
        .from('profiles')
        .update({ plan: 'free', expires_at: null })
        .eq('id', user.id)
        .select('plan, expires_at')
        .single();

      if (updateError) throw updateError;
      return NextResponse.json({ profile: updatedProfile });
    }

    const plan: MembershipPlan = profile.plan === 'plus' || profile.plan === 'pro' ? profile.plan : 'free';
    return NextResponse.json({ profile: { ...profile, plan } });
  } catch (error) {
    console.error('Profile lookup error:', error);
    return NextResponse.json(
      { error: 'ບໍ່ສາມາດໂຫຼດຂໍ້ມູນສະມາຊິກໄດ້' },
      { status: 500 }
    );
  }
}
