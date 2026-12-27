'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import SubtitleControls, {
  getSubtitleAnimationClass,
  getSubtitleFontStyle,
  getSubtitleWordClass,
  playSubtitleSound,
  type SubtitleAnimation,
  type SubtitleSound,
} from './components/SubtitleControls';
import Starfield from './components/Starfield';
import { getSupabaseBrowserClient, getUserProfile } from '../lib/supabase';
import { getPlanAmountLak, PAYMENT_PROMO_END_DATE } from '../lib/payment-pricing';

type BillingCycle = 'monthly' | 'yearly';

const PROMO_END_DATE = PAYMENT_PROMO_END_DATE;
const PROMO_END_TIMESTAMP = new Date(PROMO_END_DATE).getTime();

interface PaymentSelection {
  name: 'Plus' | 'Pro';
  price: string;
  period: 'ເດືອນ' | 'ປີ';
  billingPeriod: BillingCycle;
  qrPath: string;
}

interface PaymentHistoryEntry {
  id: string;
  reference: string;
  plan: 'plus' | 'pro';
  billing_period: BillingCycle;
  amount_lak: number;
  status: 'pending' | 'approved' | 'cancelled';
  created_at: string;
}

export default function LandingPage() {
  const [showAuth, setShowAuth] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [paymentPlan, setPaymentPlan] = useState<PaymentSelection | null>(null);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  const [email, setEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [selectedSlip, setSelectedSlip] = useState<File | null>(null);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentHistoryEntry[]>([]);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState<string | null>(null);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherSubmitting, setVoucherSubmitting] = useState(false);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [voucherNotice, setVoucherNotice] = useState<string | null>(null);
  const [demoIsPro, setDemoIsPro] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [demoMuted, setDemoMuted] = useState(false);
  const [animation, setAnimation] = useState<SubtitleAnimation>('word');
  const [font, setFont] = useState('TikTok');
  const [highlightColor, setHighlightColor] = useState('#FACC15');
  const [sound, setSound] = useState<SubtitleSound>('off');
  const [demoIndex, setDemoIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(1);
  const demoLines = [
    'ສ້າງຊັບໄຕເຕິລ ພາສາລາວ ໄດ້ງ່າຍໆ',
    'ໃຫ້ທຸກຄລິບ ເຂົ້າເຖິງ ຄົນລາວ',
    'ພ້ອມແລ້ວ ກໍລອງ ເລີຍ',
  ];
  const demoText = demoLines[demoIndex];
  const demoWords = demoText.split(' ');
  const revealTarget = animation === 'type' ? demoText.length : demoWords.length;
  const shownWordCount = animation === 'word' || animation === 'typeword'
    ? visibleCount
    : demoWords.length;
  const isPromoActive = currentTime === null || currentTime < PROMO_END_TIMESTAMP;
  const remainingMilliseconds = currentTime === null
    ? null
    : Math.max(0, PROMO_END_TIMESTAMP - currentTime);
  const countdown = remainingMilliseconds === null
    ? null
    : {
        days: Math.floor(remainingMilliseconds / 86_400_000),
        hours: Math.floor((remainingMilliseconds % 86_400_000) / 3_600_000),
        minutes: Math.floor((remainingMilliseconds % 3_600_000) / 60_000),
        seconds: Math.floor((remainingMilliseconds % 60_000) / 1_000),
      };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDemoIndex((index) => (index + 1) % demoLines.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [demoLines.length]);

  useEffect(() => {
    setVisibleCount(1);
  }, [demoIndex, animation]);

  useEffect(() => {
    let active = true;
    let supabase: ReturnType<typeof getSupabaseBrowserClient>;
    try {
      supabase = getSupabaseBrowserClient();
    } catch (error) {
      const timer = window.setTimeout(() => {
        if (active) setAuthError(error instanceof Error ? error.message : 'Supabase ບໍ່ພ້ອມໃຊ້ງານ');
      }, 0);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    const loadCurrentProfile = async (accessToken: string, userEmail: string | undefined) => {
      try {
        await getUserProfile(accessToken);
        if (active) setAccountEmail(userEmail ?? null);
      } catch (error) {
        if (active) setAuthError(error instanceof Error ? error.message : 'ບໍ່ສາມາດໂຫຼດບັນຊີໄດ້');
      }
    };

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        if (active) setAuthError(error.message);
        return;
      }
      const session = data.session;
      if (session) void loadCurrentProfile(session.access_token, session.user.email);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        if (active) setAccountEmail(null);
        return;
      }
      void loadCurrentProfile(session.access_token, session.user.email);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!accountEmail) {
      setPayments([]);
      setPaymentHistoryError(null);
      setPaymentHistoryLoading(false);
      return () => {
        active = false;
      };
    }

    const loadPayments = async () => {
      setPaymentHistoryLoading(true);
      setPaymentHistoryError(null);
      try {
        const { data, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!data.session) throw new Error('ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່');

        const response = await fetch('/api/payments', {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        });
        const result: { payments?: PaymentHistoryEntry[]; error?: string } = await response.json();
        if (!response.ok) throw new Error(result.error ?? 'ບໍ່ສາມາດໂຫຼດປະຫວັດການຊຳລະໄດ້');
        if (active) setPayments(result.payments ?? []);
      } catch (error) {
        if (active) {
          setPaymentHistoryError(error instanceof Error ? error.message : 'ບໍ່ສາມາດໂຫຼດປະຫວັດການຊຳລະໄດ້');
        }
      } finally {
        if (active) setPaymentHistoryLoading(false);
      }
    };

    void loadPayments();
    return () => {
      active = false;
    };
  }, [accountEmail]);

  useEffect(() => {
    const updateTime = () => setCurrentTime(Date.now());
    updateTime();
    const timer = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const isProgressive = ['word', 'typeword', 'type', 'highlight', 'shake'].includes(animation);
    if (!isProgressive) {
      if (visibleCount !== revealTarget) setVisibleCount(revealTarget);
      return;
    }
    if (visibleCount >= revealTarget) return;
    const timer = window.setTimeout(() => {
      setVisibleCount((count) => count + 1);
      if (animation !== 'type' && !demoMuted) playSubtitleSound(sound);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [animation, demoMuted, revealTarget, sound, visibleCount]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    setAuthNotice(null);

    try {
      const supabase = getSupabaseBrowserClient();
      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: authPassword,
        });
        if (error) throw error;

        if (data.session) {
          await getUserProfile(data.session.access_token);
          setAccountEmail(data.user?.email ?? email);
          setShowAuth(false);
        } else {
          setAuthNotice('ສະໝັກສຳເລັດ ກະລຸນາກວດອີເມວເພື່ອຢືນຢັນບັນຊີ');
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: authPassword,
        });
        if (error) throw error;
        if (!data.session) throw new Error('ບໍ່ພົບ session ຫຼັງເຂົ້າສູ່ລະບົບ');
        await getUserProfile(data.session.access_token);
        setAccountEmail(data.user?.email ?? email);
        setShowAuth(false);
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'ບໍ່ສາມາດຢືນຢັນບັນຊີໄດ້');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const { error } = await getSupabaseBrowserClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'ບໍ່ສາມາດເຂົ້າສູ່ລະບົບດ້ວຍ Google ໄດ້');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const { error } = await getSupabaseBrowserClient().auth.signOut();
      if (error) throw error;
      setAccountEmail(null);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'ອອກຈາກລະບົບບໍ່ສຳເລັດ');
      setShowAuth(true);
    }
  };

  const selectPlan = (name: PaymentSelection['name']) => {
    const plan = name === 'Plus' ? 'plus' : 'pro';
    const price = getPlanAmountLak(plan, billingCycle).toLocaleString('en-US');
    const qrPath = billingCycle === 'yearly'
      ? `/qr/${name.toLowerCase()}-yearly.png.jpeg`
      : `/qr/${name.toLowerCase()}-${isPromoActive ? 'promo' : 'normal'}.png.jpeg`;
    setSelectedSlip(null);
    setPaymentError(null);
    setPaymentNotice(null);
    setPaymentPlan({
      name,
      price,
      period: billingCycle === 'monthly' ? 'ເດືອນ' : 'ປີ',
      billingPeriod: billingCycle,
      qrPath,
    });
  };

  const paymentMessage = paymentPlan
    ? `ສະໝັກ Laosub Ai ${paymentPlan.name} ລາຍ${paymentPlan.period}: ${paymentPlan.price} ກີບ. ຂ້ອຍໄດ້ໂອນເງິນແລ້ວ ແລະກຳລັງສົ່ງສະລິບຢືນຢັນ.`
    : '';

  const submitPaymentSlip = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!paymentPlan || !selectedSlip) {
      setPaymentError('ກະລຸນາເລືອກຮູບສະລິບກ່ອນ');
      return;
    }

    setPaymentSubmitting(true);
    setPaymentError(null);
    setPaymentNotice(null);
    let uploadedPath: string | null = null;
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) {
        setAuthError(null);
        setAuthNotice('ກະລຸນາເຂົ້າສູ່ລະບົບ ແລ້ວກັບມາສົ່ງສະລິບ');
        setShowAuth(true);
        return;
      }

      const extension = selectedSlip.type === 'image/jpeg' ? 'jpg'
        : selectedSlip.type === 'image/png' ? 'png' : 'webp';
      uploadedPath = `${sessionData.session.user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from('slips').upload(uploadedPath, selectedSlip, {
        contentType: selectedSlip.type,
        upsert: false,
      });
      if (uploadError) throw uploadError;

      const response = await fetch('/api/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({
          plan: paymentPlan.name.toLowerCase(),
          billingPeriod: paymentPlan.billingPeriod,
          slipPath: uploadedPath,
        }),
      });
      const result: { payment?: PaymentHistoryEntry; error?: string } = await response.json();
      if (!response.ok || !result.payment) {
        await supabase.storage.from('slips').remove([uploadedPath]);
        uploadedPath = null;
        throw new Error(result.error ?? 'ບັນທຶກສະລິບບໍ່ສຳເລັດ');
      }

      setPayments((current) => [result.payment!, ...current]);
      setPaymentNotice(`ສົ່ງສະລິບສຳເລັດ • ລະຫັດອ້າງອີງ ${result.payment.reference}`);
      setSelectedSlip(null);
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : 'ອັບໂຫຼດສະລິບບໍ່ສຳເລັດ');
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const redeemVoucher = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setVoucherSubmitting(true);
    setVoucherError(null);
    setVoucherNotice(null);
    try {
      const { data, error } = await getSupabaseBrowserClient().auth.getSession();
      if (error) throw error;
      if (!data.session) {
        setAuthError(null);
        setAuthNotice('ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນໃຊ້ລະຫັດ Voucher');
        setShowAuth(true);
        return;
      }

      const response = await fetch('/api/redeem', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ code: voucherCode, userId: data.session.user.id }),
      });
      const result: { profile?: { plan: string; expires_at: string }; error?: string } = await response.json();
      if (!response.ok || !result.profile) {
        throw new Error(result.error ?? 'ເປີດໃຊ້ Voucher ບໍ່ສຳເລັດ');
      }
      await getUserProfile(data.session.access_token);
      setVoucherCode('');
      setVoucherNotice(`ເປີດໃຊ້ແພັກເກດ ${result.profile.plan.toUpperCase()} ສຳເລັດ`);
    } catch (error) {
      setVoucherError(error instanceof Error ? error.message : 'ເປີດໃຊ້ Voucher ບໍ່ສຳເລັດ');
    } finally {
      setVoucherSubmitting(false);
    }
  };

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-[#050508] text-slate-100">
      <Starfield />
      <div className="relative z-10">
      <nav className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#050508]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 px-2.5 py-1 font-black text-white shadow-lg shadow-indigo-950/50">LA</span>
            <span className="text-lg font-bold sm:text-xl">Laosub <span className="text-indigo-400">Ai</span></span>
          </div>
          <div className="hidden md:flex gap-6 text-sm text-slate-300">
            <a href="#features" className="hover:text-white">ຈຸດເດັ່ນ</a>
            <a href="#pricing" className="hover:text-white">ແພັກເກດລາຄາ</a>
            <Link href="/studio" className="text-indigo-400 font-medium">ສະຕູດີໂອ</Link>
          </div>
          <div className="flex items-center gap-3">
            {accountEmail ? (
              <>
                <span className="hidden text-xs text-slate-400 sm:inline">{accountEmail}</span>
                <button onClick={handleSignOut} className="text-sm text-slate-300 hover:text-white cursor-pointer">
                  ອອກຈາກລະບົບ
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  setIsRegister(false);
                  setAuthError(null);
                  setAuthNotice(null);
                  setShowAuth(true);
                }}
                className="text-sm text-slate-300 hover:text-white cursor-pointer"
              >
                ເຂົ້າສູ່ລະບົບ
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setVoucherError(null);
                setVoucherNotice(null);
                setShowVoucherModal(true);
              }}
              className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/20 cursor-pointer sm:text-sm"
            >
              🔑 ໃສ່ລະຫັດ
            </button>
            <Link href="/studio" className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-4 py-2 rounded-xl">
              ທົດລອງໃຊ້ຟຣີ
            </Link>
          </div>
        </div>
      </nav>

      <section className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-20">
        <span className="bg-indigo-950 border border-indigo-800 text-indigo-300 text-xs px-3 py-1 rounded-full">
          ✨ AI ຖອດສຽງພາສາລາວ 100%
        </span>
        <h1 className="text-4xl md:text-6xl font-extrabold mt-6 mb-6 leading-tight">
          ສ້າງຊັບພາສາລາວ <span className="text-indigo-400">ອັດຕະໂນມັດ ໄວໄດ້ທັນໃຈ</span>
        </h1>
        <p className="text-slate-400 text-lg mb-10">
          ປ່ຽນສຽງເວົ້າໃນຄລິບ TikTok, Reels ແລະ YouTube ເປັນຊັບໄຕເຕິລພາສາລາວທີ່ຖືກຕ້ອງ ພ້ອມປັບແຕ່ງຟອນ ແລະ ສະໄຕລ໌ໄດ້ທັນທີ
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <Link href="/studio" className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-8 py-4 rounded-2xl">
            🚀 ເລີ່ມສ້າງຊັບຟຣີດຽວນີ້
          </Link>
          <a href="#pricing" className="bg-slate-900 border border-slate-700 hover:bg-slate-800 px-8 py-4 rounded-2xl font-semibold">
            ເບິ່ງແພັກເກດລາຄາ
          </a>
        </div>
      </section>

      <section id="demo" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="mb-8 text-center">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-400">Interactive demo</span>
          <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">ລອງປັບເບິ່ງໄດ້ເລີຍ</h2>
          <p className="mt-2 text-sm text-slate-400">ປັບສະໄຕລ໌ຊັບ ແລະເບິ່ງຜົນໄດ້ທັນທີ</p>
        </div>
        <div className="flex flex-col items-center gap-6 rounded-3xl border border-slate-800 bg-slate-900/70 p-4 shadow-2xl shadow-black/20 sm:p-6">
          <div className="mx-auto w-full max-w-[280px]">
            <div className="relative aspect-[9/16] overflow-hidden rounded-[2rem] border-[5px] border-slate-800 bg-gradient-to-br from-indigo-950 via-slate-900 to-violet-950 shadow-2xl">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_48%_38%,rgba(129,140,248,0.5),transparent_35%),linear-gradient(150deg,transparent_30%,rgba(11,15,25,0.92)_82%)]" />
              <div className="absolute left-[18%] top-[24%] h-36 w-36 rounded-full bg-violet-500/20 blur-2xl" />
              <div className="absolute bottom-[20%] left-[12%] h-28 w-28 rounded-full bg-cyan-400/15 blur-2xl" />
              <div className="absolute bottom-[19%] left-1/2 h-[48%] w-[62%] -translate-x-1/2 animate-[float_3s_ease-in-out_infinite]">
                <div className="absolute left-1/2 top-0 aspect-square w-[38%] -translate-x-1/2 rounded-full bg-gradient-to-br from-amber-200 via-orange-300 to-rose-300 shadow-[0_0_35px_rgba(251,146,60,0.22)]" />
                <div className="absolute inset-x-[3%] bottom-0 top-[34%] rounded-t-[48%] bg-gradient-to-br from-indigo-400/80 via-violet-500/70 to-slate-800 shadow-[0_0_45px_rgba(99,102,241,0.2)]" />
              </div>
              <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/30 px-3 py-1.5 text-[10px] font-semibold text-white/80 backdrop-blur">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" /> PREVIEW
              </div>
              {!showOriginal && (
                <div className="absolute inset-x-3 bottom-[22%] flex justify-center px-2">
                  <div
                    key={`${demoIndex}-${animation}`}
                    className={`w-[88%] max-w-[88%] whitespace-normal break-words text-center text-xl leading-relaxed drop-shadow-[0_2px_5px_rgba(0,0,0,0.9)] sm:text-2xl ${getSubtitleAnimationClass(animation)}`}
                    style={{
                      ...getSubtitleFontStyle(font),
                      whiteSpace: 'normal',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {animation === 'type' ? (
                      <span style={{ color: highlightColor }}>{demoText.slice(0, visibleCount)}</span>
                    ) : (
                      demoWords.slice(0, shownWordCount).map((word, index) => {
                        const isCurrentWord = index === visibleCount - 1;
                        const extraClass = animation === 'highlight' && isCurrentWord
                          ? 'subtitle-highlight'
                          : animation === 'shake' && isCurrentWord
                            ? 'subtitle-shake'
                            : getSubtitleWordClass(animation);
                        return (
                          <span
                            key={`${demoIndex}-${index}`}
                            className={`inline-block ${extraClass}`}
                            style={{ color: isCurrentWord ? highlightColor : '#fff' }}
                          >
                            {word}{index < shownWordCount - 1 ? ' ' : ''}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
              {!demoIsPro && !showOriginal && (
                <div className="absolute right-3 top-3 rounded-full border border-white/15 bg-black/40 px-2.5 py-1 text-[10px] font-bold tracking-wide text-white/75 backdrop-blur">
                  Laosub Ai
                </div>
              )}
              <div className="absolute inset-x-3 bottom-3 z-20 flex items-end justify-between gap-2">
                <button
                  type="button"
                  aria-label="ກົດຄ້າງເພື່ອເບິ່ງພາບຕົ້ນສະບັບ"
                  aria-pressed={showOriginal}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setShowOriginal(true);
                  }}
                  onPointerUp={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                      event.currentTarget.releasePointerCapture(event.pointerId);
                    }
                    setShowOriginal(false);
                  }}
                  onPointerCancel={() => setShowOriginal(false)}
                  onPointerLeave={() => setShowOriginal(false)}
                  onKeyDown={(event) => {
                    if (event.key === ' ' || event.key === 'Enter') setShowOriginal(true);
                  }}
                  onKeyUp={() => setShowOriginal(false)}
                  onBlur={() => setShowOriginal(false)}
                  onContextMenu={(event) => event.preventDefault()}
                  className="rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-[10px] font-semibold text-white backdrop-blur touch-none"
                >
                  ເບິ່ງຕົ້ນສະບັບ
                </button>
                <button
                  type="button"
                  aria-label={demoMuted ? 'ເປີດສຽງ' : 'ປິດສຽງ'}
                  aria-pressed={demoMuted}
                  onClick={() => setDemoMuted((muted) => !muted)}
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-black/55 text-sm text-white backdrop-blur"
                >
                  {demoMuted ? '🔇' : '🔊'}
                </button>
              </div>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold">ປັບແຕ່ງຕົວຢ່າງ</h3>
                <p className="mt-1 text-xs text-slate-500">ຄລິກເລືອກແບບທີ່ມັກ</p>
              </div>
              <button
                type="button"
                onClick={() => setDemoIsPro((value) => !value)}
                aria-pressed={demoIsPro}
                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  demoIsPro ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200' : 'border-slate-700 text-slate-400'
                }`}
              >
                {demoIsPro ? 'Pro • ຊ່ອນລາຍນ້ຳ' : 'Free • ມີລາຍນ້ຳ'}
              </button>
            </div>
            <SubtitleControls
              animation={animation}
              font={font}
              highlightColor={highlightColor}
              sound={sound}
              muted={demoMuted}
              onAnimationChange={setAnimation}
              onFontChange={setFont}
              onHighlightColorChange={setHighlightColor}
              onSoundChange={setSound}
            />
            <Link
              href="/studio"
              className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white shadow-lg shadow-indigo-950/40 transition hover:bg-indigo-500"
            >
              ລອງສ້າງຊັບຂອງທ່ານ <span className="ml-2">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section id="features" className="max-w-6xl mx-auto px-6 py-16 border-t border-slate-900 grid md:grid-cols-3 gap-6">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="text-3xl mb-3">🎙️</div>
          <h3 className="font-bold text-lg mb-2">ຖອດສຽງພາສາລາວແມ່ນຍຳ</h3>
          <p className="text-slate-400 text-sm">AI ເຂົ້າໃຈສຳນຽງພາສາລາວ ແລະ ຈັດຈັງຫວະເວລາໃຫ້ກົງກັບສຽງເວົ້າອັດຕະໂນມັດ</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="text-3xl mb-3">🎨</div>
          <h3 className="font-bold text-lg mb-2">ສະໄຕລ໌ TikTok & ຟອນລາວ</h3>
          <p className="text-slate-400 text-sm">ເລືອກຟອນ Noto Sans Lao, Phetsarath ພ້ອມຂອບດຳຄົມຊັດ ແລະ ເລື່ອນຕຳແໜ່ງໄດ້</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="text-3xl mb-3">⚡</div>
          <h3 className="font-bold text-lg mb-2">ແກ້ໄຂງ່າຍ ດາວໂຫຼດໄວ</h3>
          <p className="text-slate-400 text-sm">ແກ້ໄຂຄຳຜິດບົນໜ້າເວັບ ແລະ ດາວໂຫຼດໄຟລ໌ .SRT ໄປໃຊ້ກັບ CapCut ໄດ້ເລີຍ</p>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl border-t border-slate-900 px-4 py-16 sm:px-6 sm:py-20">
        <h2 className="mb-6 text-center text-3xl font-bold">ແພັກເກດ Laosub Ai</h2>
        <div className={`mx-auto mb-8 max-w-3xl rounded-2xl border px-4 py-4 text-center ${
          isPromoActive
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
            : 'border-slate-700 bg-slate-900 text-slate-300'
        }`}>
          {isPromoActive ? (
            <>
              <p className="font-semibold">🔥 ໂປຣໂມຊັ່ນຫຼຸດລາຄາພິເສດ ໃກ້ຈະໝົດເວລາແລ້ວ!</p>
              <div className="mt-3 flex items-center justify-center gap-2 font-mono text-xl font-bold sm:gap-4 sm:text-2xl" aria-live="off">
                {[
                  ['ວັນ', countdown?.days],
                  ['ຊົ່ວໂມງ', countdown?.hours],
                  ['ນາທີ', countdown?.minutes],
                  ['ວິນາທີ', countdown?.seconds],
                ].map(([label, value], index) => (
                  <React.Fragment key={label}>
                    {index > 0 && <span className="text-amber-500">:</span>}
                    <span className="flex flex-col items-center">
                      <span>{value === undefined ? '--' : index === 0 ? String(value) : String(value).padStart(2, '0')}</span>
                      <span className="mt-1 font-sans text-[10px] font-medium text-amber-200/70 sm:text-xs">{label}</span>
                    </span>
                  </React.Fragment>
                ))}
              </div>
            </>
          ) : (
            <p className="font-semibold">ແພັກເກດລາຄາມາດຕະຖານ</p>
          )}
        </div>
        <div className="mb-10 flex justify-center">
          <div className="inline-flex rounded-full border border-slate-700 bg-slate-900 p-1" aria-label="ເລືອກຮອບບິນ">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              aria-pressed={billingCycle === 'monthly'}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition cursor-pointer ${
                billingCycle === 'monthly' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              ລາຍເດືອນ (ໂປຣໂມຊັ່ນ 🔥)
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              aria-pressed={billingCycle === 'yearly'}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition cursor-pointer ${
                billingCycle === 'yearly' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              ລາຍປີ (ປະຢັດ 33%)
            </button>
          </div>
        </div>

        <div className="grid items-stretch gap-5 md:grid-cols-3">
          <article className="flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900 p-6">
            <div>
              <h3 className="text-xl font-bold">Free</h3>
              <div className="my-4 text-3xl font-extrabold">0 <span className="text-base font-semibold">ກີບ</span></div>
              <ul className="mb-7 space-y-3 text-sm text-slate-300">
                <li>✅ ຖອດສຽງ 10 ນາທີ / ເດືອນ ≈ 20 ຄລິບ</li>
                <li>✅ ຄວາມຄົມຊັດ 720p</li>
                <li>✅ ມີລາຍນ້ຳ Laosub Ai</li>
              </ul>
            </div>
            <Link href="/studio" className="rounded-xl bg-slate-800 py-3 text-center font-semibold transition hover:bg-slate-700">
              ເລີ່ມໃຊ້ Free
            </Link>
          </article>

          <article className="flex flex-col justify-between rounded-3xl border-2 border-indigo-500/60 bg-[#0D0E12]/85 p-6 shadow-xl shadow-indigo-950/20">
            <div>
              <span className="rounded-full bg-indigo-600 px-2.5 py-1 text-xs font-bold">ແນະນຳ</span>
              <span className="ml-2 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-bold">🔥 ຍອດນິຍົມ</span>
              <h3 className="mt-3 text-xl font-bold">Plus</h3>
              {billingCycle === 'monthly' ? (
                <>
                  <div className="my-3 flex flex-wrap items-baseline gap-x-2">
                    {isPromoActive && <span className="text-lg text-slate-400 line-through">79,000 ກີບ</span>}
                    <span className="text-3xl font-extrabold">{isPromoActive ? '49,000' : '79,000'}</span>
                    <span className="text-sm text-slate-300">ກີບ / ເດືອນ</span>
                  </div>
                  <p className="mb-5 min-h-5 text-xs text-indigo-200">
                    {isPromoActive ? 'ລາຄາໂປຣໂມຊັ່ນມີກຳນົດເວລາ' : 'ລາຄາມາດຕະຖານ'}
                  </p>
                </>
              ) : (
                <>
                  <div className="my-3 text-3xl font-extrabold">390,000 <span className="text-sm font-normal text-slate-300">ກີບ / ປີ</span></div>
                  <p className="mb-5 min-h-5 text-xs text-indigo-200">≈ 32,500 ກີບ ຕໍ່ເດືອນ • ປະຢັດ 33%</p>
                </>
              )}
              <ul className="mb-7 space-y-3 text-sm text-slate-200">
                <li>✅ ຄລິບຍາວສູງສຸດ 5 ນາທີ</li>
                <li>✅ ຖອດສຽງ 150 ນາທີ / ເດືອນ ≈ 300 ຄລິບ</li>
                <li>✅ ຄວາມຄົມຊັດ 1080p</li>
                <li>✅ ບໍ່ມີລາຍນ້ຳ</li>
                <li>✅ ດາວໂຫຼດໄຟລ໌ .SRT</li>
                <li>✅ ຈື່ຈຳສະໄຕລ໌ທີ່ໃຊ້</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => selectPlan('Plus')}
              className="rounded-xl bg-indigo-600 py-3 font-bold transition hover:bg-indigo-500 cursor-pointer"
            >
              ເລືອກແພັກເກດນີ້
            </button>
          </article>

          <article className="flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900 p-6">
            <div>
              <h3 className="text-xl font-bold">Pro</h3>
              {billingCycle === 'monthly' ? (
                <>
                  <div className="my-3 flex flex-wrap items-baseline gap-x-2">
                    {isPromoActive && <span className="text-lg text-slate-400 line-through">169,000 ກີບ</span>}
                    <span className="text-3xl font-extrabold">{isPromoActive ? '129,000' : '169,000'}</span>
                    <span className="text-sm text-slate-300">ກີບ / ເດືອນ</span>
                  </div>
                  <p className="mb-5 min-h-5 text-xs text-slate-400">
                    {isPromoActive ? 'ລາຄາໂປຣໂມຊັ່ນມີກຳນົດເວລາ' : 'ລາຄາມາດຕະຖານ'}
                  </p>
                </>
              ) : (
                <>
                  <div className="my-3 text-3xl font-extrabold">990,000 <span className="text-sm font-normal text-slate-400">ກີບ / ປີ</span></div>
                  <p className="mb-5 min-h-5 text-xs text-slate-400">≈ 82,500 ກີບ ຕໍ່ເດືອນ • ປະຢັດ 33%</p>
                </>
              )}
              <ul className="mb-7 space-y-3 text-sm text-slate-300">
                <li>✅ ຄລິບຍາວສູງສຸດ 10 ນາທີ</li>
                <li>✅ ຖອດສຽງ 400 ນາທີ / ເດືອນ ≈ 800 ຄລິບ</li>
                <li>✅ ຄວາມຄົມຊັດ 1080p</li>
                <li>✅ ບໍ່ມີລາຍນ້ຳ • ດາວໂຫຼດ .SRT</li>
                <li>✅ ຈື່ຈຳສະໄຕລ໌ທີ່ໃຊ້</li>
                <li>✅ ເພີ່ມແຖວຄຳແປ 16 ພາສາ (ອັງກິດ, ຈີນ, ຫວຽດນາມ, ເກົາຫຼີ, ໄທ...)</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => selectPlan('Pro')}
              className="rounded-xl bg-slate-800 py-3 font-semibold transition hover:bg-slate-700 cursor-pointer"
            >
              ເລືອກແພັກເກດນີ້
            </button>
          </article>
        </div>
      </section>

      {accountEmail && (
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="rounded-3xl border border-white/10 bg-[#0D0E12]/90 p-5 sm:p-7">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">ປະຫວັດການຊຳລະ</h2>
                <p className="mt-1 text-sm text-slate-400">ລາຍການສະລິບທີ່ສົ່ງຈາກບັນຊີນີ້</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPaymentHistoryLoading(true);
                  setPaymentHistoryError(null);
                  void getSupabaseBrowserClient().auth.getSession().then(async ({ data, error }) => {
                    if (error) throw error;
                    if (!data.session) throw new Error('ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່');
                    const response = await fetch('/api/payments', {
                      headers: { Authorization: `Bearer ${data.session.access_token}` },
                    });
                    const result: { payments?: PaymentHistoryEntry[]; error?: string } = await response.json();
                    if (!response.ok) throw new Error(result.error ?? 'ໂຫຼດປະຫວັດບໍ່ສຳເລັດ');
                    setPayments(result.payments ?? []);
                    setPaymentHistoryError(null);
                  }).catch((error: unknown) => {
                    setPaymentHistoryError(error instanceof Error ? error.message : 'ໂຫຼດປະຫວັດບໍ່ສຳເລັດ');
                  }).finally(() => {
                    setPaymentHistoryLoading(false);
                  });
                }}
                className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5"
              >
                ຣີເຟຣັດ
              </button>
            </div>
            {paymentHistoryError && <p role="alert" className="mb-4 text-sm text-red-300">{paymentHistoryError}</p>}
            {paymentHistoryLoading ? (
              <p className="py-5 text-sm text-slate-400">ກຳລັງໂຫຼດ...</p>
            ) : payments.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="border-b border-white/10 text-xs text-slate-400">
                    <tr>
                      <th className="px-3 py-3">ລະຫັດອ້າງອີງ</th>
                      <th className="px-3 py-3">ແພັກເກດ</th>
                      <th className="px-3 py-3">ຍອດຊຳລະ</th>
                      <th className="px-3 py-3">ວັນທີ</th>
                      <th className="px-3 py-3">ສະຖານະ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id} className="border-b border-white/5 last:border-0">
                        <td className="px-3 py-3 font-mono font-semibold">{payment.reference}</td>
                        <td className="px-3 py-3">{payment.plan.toUpperCase()} • {payment.billing_period === 'monthly' ? 'ລາຍເດືອນ' : 'ລາຍປີ'}</td>
                        <td className="px-3 py-3">{payment.amount_lak.toLocaleString('en-US')} ກີບ</td>
                        <td className="px-3 py-3">{new Date(payment.created_at).toLocaleDateString('lo-LA')}</td>
                        <td className={`px-3 py-3 font-medium ${
                          payment.status === 'approved' ? 'text-emerald-300'
                            : payment.status === 'cancelled' ? 'text-red-300' : 'text-amber-300'
                        }`}>
                          {payment.status === 'approved' ? 'ອະນຸມັດແລ້ວ'
                            : payment.status === 'cancelled' ? 'ຍົກເລີກ' : 'ກຳລັງກວດສອບ'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-5 text-sm text-slate-500">ຍັງບໍ່ມີປະຫວັດການຊຳລະ</p>
            )}
          </div>
        </section>
      )}

      <footer className="border-t border-white/10 bg-[#0D0E12]/75">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-center sm:flex-row sm:px-6 sm:text-left">
          <p className="text-sm text-slate-400">© 2026 Laosub Ai • ພັດທະນາໂດຍ DSM</p>
          <nav aria-label="ຊ່ອງທາງຕິດຕໍ່" className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="https://www.facebook.com/share/1FRhpNji1s/?mibextid=wwXIfr"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-slate-300 transition hover:border-blue-400/30 hover:bg-blue-500/10 hover:text-white"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/15 text-blue-300" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                  <path d="M13.5 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3V13h2.8v8h3.4Z" />
                </svg>
              </span>
              Facebook: Dosem oudom
            </a>
            <a
              href="https://wa.me/8562091001205"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-slate-300 transition hover:border-emerald-400/30 hover:bg-emerald-500/10 hover:text-white"
            >
              <span aria-hidden="true">💬</span>
              WhatsApp: 020 9100 1205
            </a>
          </nav>
        </div>
      </footer>

      {showAuth && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[60]">
          <form onSubmit={handleAuth} className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-sm space-y-4 relative">
            <button type="button" onClick={() => setShowAuth(false)} className="absolute top-4 right-4 text-slate-400 cursor-pointer">✕</button>
            <h3 className="text-xl font-bold">{isRegister ? 'ສະໝັກສະມາຊິກ' : 'ເຂົ້າສູ່ລະບົບ'}</h3>
            <button
              type="button"
              onClick={() => void handleGoogleAuth()}
              disabled={authLoading}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-100 disabled:cursor-wait disabled:opacity-60"
            >
              <span className="text-lg font-black text-indigo-700">G</span>
              <span className="text-center">
                <span className="block">{authLoading ? 'ກຳລັງເຊື່ອມຕໍ່ Google...' : 'ເຂົ້າສູ່ລະບົບດ້ວຍ Google'}</span>
                <span className="block text-xs font-normal text-slate-500">Continue with Google</span>
              </span>
            </button>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="h-px flex-1 bg-slate-700" />
              ຫຼືໃຊ້ອີເມວ
              <span className="h-px flex-1 bg-slate-700" />
            </div>
            <input type="email" required placeholder="ອີເມວ (Email)" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm" />
            <input type="password" required placeholder="ລະຫັດຜ່ານ (Password)" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm" />
            {authError && <p role="alert" className="text-sm text-red-300">{authError}</p>}
            {authNotice && <p role="status" className="text-sm text-emerald-300">{authNotice}</p>}
            <button type="submit" disabled={authLoading} className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 py-2.5 rounded-xl font-bold cursor-pointer">
              {authLoading
                ? 'ກຳລັງດຳເນີນການ...'
                : isRegister
                  ? 'ສະໝັກສະມາຊິກ'
                  : 'ເຂົ້າສູ່ລະບົບ'}
            </button>
            <p className="text-xs text-center text-slate-400">
              <button type="button" onClick={() => { setIsRegister(!isRegister); setAuthError(null); setAuthNotice(null); }} className="text-indigo-400 underline cursor-pointer">
                {isRegister ? 'ມີບັນຊີແລ້ວ? ເຂົ້າສູ່ລະບົບ' : 'ຍັງບໍ່ມີບັນຊີ? ສະໝັກສະມາຊິກ'}
              </button>
            </p>
          </form>
        </div>
      )}

      {paymentPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-2xl border border-white/10 bg-[#0D0E12] p-5 sm:p-6">
            <button type="button" aria-label="ປິດ" onClick={() => setPaymentPlan(null)} className="absolute right-4 top-4 text-slate-400 hover:text-white">✕</button>
            <h3 className="pr-8 text-lg font-bold">ຊຳລະເງິນສະໝັກແພັກເກດ</h3>
            <p className="text-indigo-300 font-semibold">
              Laosub Ai {paymentPlan.name} • {paymentPlan.price} ກີບ / {paymentPlan.period}
            </p>
            <div className="relative mx-auto aspect-square w-full max-w-64 overflow-hidden rounded-xl bg-white p-3">
              <Image
                src={paymentPlan.qrPath}
                alt={`QR ຊຳລະ Laosub Ai ${paymentPlan.name}`}
                fill
                sizes="256px"
                className="object-contain"
              />
            </div>
            <a
              href={paymentPlan.qrPath}
              download={`laosub-ai-${paymentPlan.name.toLowerCase()}-qr.jpeg`}
              className="block w-full rounded-xl border border-indigo-400/40 bg-indigo-500/10 py-2.5 text-center text-sm font-semibold text-indigo-200 hover:bg-indigo-500/20"
            >
              📥 ບັນທຶກຮູບ QR
            </a>
            <p className="text-sm text-slate-400">
              1. ໂອນ {paymentPlan.price} ກີບ ສຳລັບແພັກເກດ {paymentPlan.name} ລາຍ{paymentPlan.period} ຜ່ານ BCEL One
            </p>
            <form onSubmit={submitPaymentSlip} className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-4">
              <h4 className="font-semibold">2. ອັບໂຫຼດໃບໂອນ BCEL</h4>
              {accountEmail ? (
                <>
                  <label htmlFor="payment-slip" className="block text-xs text-slate-400">
                    ຮູບ JPG, PNG ຫຼື WebP (ບໍ່ເກີນ 10 MB)
                  </label>
                  <input
                    key={paymentNotice ?? 'slip-input'}
                    id="payment-slip"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required={!selectedSlip}
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      setPaymentError(null);
                      if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)) {
                        setSelectedSlip(null);
                        setPaymentError('ຮອງຮັບສະເພາະຮູບ JPG, PNG ຫຼື WebP ຂະໜາດບໍ່ເກີນ 10 MB');
                        event.target.value = '';
                        return;
                      }
                      setSelectedSlip(file);
                    }}
                    className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
                  />
                  {selectedSlip && <p className="truncate text-xs text-slate-400">{selectedSlip.name}</p>}
                  <button
                    type="submit"
                    disabled={paymentSubmitting || !selectedSlip}
                    className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {paymentSubmitting ? 'ກຳລັງສົ່ງສະລິບ...' : 'ສົ່ງສະລິບເພື່ອກວດສອບ'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthNotice('ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນອັບໂຫຼດສະລິບ');
                    setShowAuth(true);
                  }}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
                >
                  ເຂົ້າສູ່ລະບົບເພື່ອອັບໂຫຼດສະລິບ
                </button>
              )}
              {paymentError && <p role="alert" className="text-xs text-red-300">{paymentError}</p>}
              {paymentNotice && <p role="status" className="text-xs text-emerald-300">{paymentNotice}</p>}
            </form>
            <div className="space-y-2 border-t border-white/10 pt-4">
              <p className="text-xs text-slate-500">ຫຼື ຕິດຕໍ່ແອັດມິນຜ່ານ WhatsApp</p>
              <a href={`https://wa.me/8562091001205?text=${encodeURIComponent(paymentMessage)}`} target="_blank" rel="noreferrer" className="block w-full rounded-xl bg-emerald-600 py-3 text-center font-bold text-white hover:bg-emerald-500">
                💬 ສົ່ງສະລິບຜ່ານ WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {showVoucherModal && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form onSubmit={redeemVoucher} className="relative w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0D0E12] p-6">
            <button type="button" aria-label="ປິດ" onClick={() => setShowVoucherModal(false)} className="absolute right-4 top-4 text-slate-400 hover:text-white">✕</button>
            <h3 className="pr-8 text-xl font-bold">🔑 ໃສ່ລະຫັດເປີດໃຊ້ງານ</h3>
            <p className="text-sm text-slate-400">{accountEmail ? `ບັນຊີ: ${accountEmail}` : 'ລະຫັດ Voucher ໃຊ້ໄດ້ຫຼັງເຂົ້າສູ່ລະບົບ'}</p>
            <input
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              required
              value={voucherCode}
              onChange={(event) => {
                setVoucherCode(event.target.value);
                setVoucherError(null);
                setVoucherNotice(null);
              }}
              placeholder="LAO-XXXX-XXXX"
              className="w-full rounded-xl border border-white/10 bg-black px-4 py-3 font-mono outline-none focus:border-indigo-500"
            />
            {voucherError && <p role="alert" className="text-sm text-red-300">{voucherError}</p>}
            {voucherNotice && <p role="status" className="text-sm text-emerald-300">{voucherNotice}</p>}
            <button type="submit" disabled={voucherSubmitting} className="w-full rounded-xl bg-indigo-600 py-3 font-bold hover:bg-indigo-500 disabled:opacity-50">
              {voucherSubmitting ? 'ກຳລັງກວດສອບ...' : 'ເປີດໃຊ້ລະຫັດ'}
            </button>
            <a href="#pricing" onClick={() => setShowVoucherModal(false)} className="block text-center text-sm text-indigo-300 underline underline-offset-2">
              ຍັງບໍ່ມີລະຫັດ? ເບິ່ງແພັກເກດ
            </a>
          </form>
        </div>
      )}
      </div>
    </div>
  );
}