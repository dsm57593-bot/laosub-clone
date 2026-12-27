'use client';

import { createClient, type User } from '@supabase/supabase-js';

export type MembershipPlan = 'free' | 'plus' | 'pro';

export interface UserProfile {
  plan: MembershipPlan;
  expires_at: string | null;
}

let browserClient: ReturnType<typeof createClient> | null = null;

export function getSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error('Supabase ຍັງບໍ່ໄດ້ຕັ້ງຄ່າ NEXT_PUBLIC_SUPABASE_URL ແລະ NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }

  if (!browserClient) browserClient = createClient(url, anonKey);
  return browserClient;
}

export async function getUserProfile(accessToken: string): Promise<UserProfile> {
  const response = await fetch('/api/profile', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const result: { profile?: UserProfile; error?: string } = await response.json();

  if (!response.ok || !result.profile) {
    throw new Error(result.error ?? 'ບໍ່ສາມາດໂຫຼດຂໍ້ມູນສະມາຊິກໄດ້');
  }

  return result.profile;
}

export type { User };
