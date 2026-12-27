'use client';

import Image from 'next/image';
import { useState } from 'react';

type Voucher = {
  id: string;
  code: string;
  plan: 'plus' | 'pro';
  duration_days: 30 | 365;
  is_used: boolean;
  used_by: string | null;
  used_at: string | null;
  created_at: string;
};

type Payment = {
  id: string;
  user_id: string;
  reference: string;
  plan: 'plus' | 'pro';
  billing_period: 'monthly' | 'yearly';
  amount_lak: number;
  status: 'pending' | 'approved' | 'cancelled';
  slip_path: string;
  slipUrl: string | null;
  created_at: string;
};

type AdminTab = 'payments' | 'vouchers';

export default function AdminPage() {
  const [secret, setSecret] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [revenueLak, setRevenueLak] = useState(0);
  const [activeTab, setActiveTab] = useState<AdminTab>('payments');
  const [selectedSlip, setSelectedSlip] = useState<{ url: string; reference: string } | null>(null);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentActionId, setPaymentActionId] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);
  const [plan, setPlan] = useState<'plus' | 'pro'>('plus');
  const [durationDays, setDurationDays] = useState<30 | 365>(30);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const requestPayments = async (method: 'GET' | 'PATCH', paymentId?: string, action?: 'approve' | 'cancel') => {
    setPaymentsLoading(true);
    setPaymentError(null);
    setPaymentNotice(null);
    try {
      const response = await fetch('/api/admin/payments', {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Secret': secret,
        },
        ...(method === 'PATCH' ? { body: JSON.stringify({ paymentId, action }) } : {}),
      });
      const result: { payments?: Payment[]; revenueLak?: number; result?: { status: Payment['status'] }; error?: string } =
        await response.json();
      if (!response.ok) throw new Error(result.error ?? 'ຄຳຂໍບໍ່ສຳເລັດ');

      if (method === 'GET') {
        setPayments(result.payments ?? []);
        setRevenueLak(result.revenueLak ?? 0);
      } else if (paymentId && action) {
        const status = action === 'approve' ? 'approved' : 'cancelled';
        setPayments((current) => current.map((payment) =>
          payment.id === paymentId ? { ...payment, status } : payment
        ));
        setRevenueLak((current) => {
          if (status !== 'approved') return current;
          const approvedPayment = payments.find((payment) => payment.id === paymentId);
          return current + (approvedPayment?.amount_lak ?? 0);
        });
        setPaymentNotice(status === 'approved' ? 'ອະນຸມັດສະລິບ ແລະເປີດແພັກເກດສຳເລັດ' : 'ຍົກເລີກລາຍການສະລິບສຳເລັດ');
      }
    } catch (requestError) {
      setPaymentError(requestError instanceof Error ? requestError.message : 'ບໍ່ສາມາດເຊື່ອມຕໍ່ API ໄດ້');
    } finally {
      setPaymentsLoading(false);
      setPaymentActionId(null);
    }
  };

  const requestVouchers = async (method: 'GET' | 'POST') => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/vouchers', {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Secret': secret,
        },
        ...(method === 'POST' ? { body: JSON.stringify({ plan, durationDays }) } : {}),
      });
      const result: { vouchers?: Voucher[]; voucher?: Voucher; error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'ຄຳຂໍບໍ່ສຳເລັດ');

      if (method === 'GET') {
        setVouchers(result.vouchers ?? []);
        setIsAuthorized(true);
        void requestPayments('GET');
      } else if (result.voucher) {
        setVouchers((current) => [result.voucher!, ...current]);
        setNotice(`ສ້າງລະຫັດ ${result.voucher.code} ສຳເລັດ`);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'ບໍ່ສາມາດເຊື່ອມຕໍ່ API ໄດ້');
      if (method === 'GET') setIsAuthorized(false);
    } finally {
      setLoading(false);
    }
  };

  const reviewPayment = async (payment: Payment, action: 'approve' | 'cancel') => {
    setPaymentActionId(payment.id);
    await requestPayments('PATCH', payment.id, action);
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setNotice(`ຄັດລອກ ${code} ແລ້ວ`);
    } catch {
      setError('ຄັດລອກບໍ່ສຳເລັດ ກະລຸນາເລືອກແລະຄັດລອກລະຫັດດ້ວຍຕົນເອງ');
    }
  };

  return (
    <main className="min-h-screen bg-[#050508] px-4 py-10 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-2xl font-bold">Laosub Ai • Admin Console</h1>
        <p className="mt-2 text-sm text-slate-400">ໜ້າຈັດການນີ້ຕ້ອງຢືນຢັນດ້ວຍ Admin Secret</p>

        {!isAuthorized ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void requestVouchers('GET');
            }}
            className="mt-8 max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0D0E12] p-6"
          >
            <label className="block space-y-2 text-sm">
              <span>Admin Secret Key</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black px-3 py-2.5 outline-none focus:border-indigo-500"
              />
            </label>
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-600 py-3 font-semibold shadow-lg shadow-indigo-950/40 disabled:opacity-60"
            >
              {loading ? 'ກຳລັງກວດສອບ...' : 'ເຂົ້າໜ້າຈັດການ'}
            </button>
          </form>
        ) : (
          <section className="mt-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D0E12] p-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('payments')}
                  aria-pressed={activeTab === 'payments'}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === 'payments' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-white/5'}`}
                >
                  💳 ກວດສອບໃບໂອນ & ປະຫວັດລາຍຮັບ
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('vouchers')}
                  aria-pressed={activeTab === 'vouchers'}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeTab === 'vouchers' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-white/5'}`}
                >
                  🎟️ ສ້າງລະຫັດ Voucher
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAuthorized(false);
                  setSecret('');
                  setVouchers([]);
                  setPayments([]);
                }}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300"
              >
                ອອກຈາກໜ້າແອັດມິນ
              </button>
            </div>

            {activeTab === 'payments' ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">
                  <div>
                    <p className="text-sm text-emerald-200/70">ລາຍຮັບທີ່ອະນຸມັດແລ້ວ</p>
                    <p className="mt-1 text-3xl font-extrabold text-emerald-300">{revenueLak.toLocaleString('en-US')} <span className="text-base font-semibold">ກີບ (LAK)</span></p>
                  </div>
                  <button
                    type="button"
                    disabled={paymentsLoading}
                    onClick={() => void requestPayments('GET')}
                    className="rounded-xl border border-white/10 px-4 py-2.5 text-sm hover:bg-white/5 disabled:opacity-50"
                  >
                    {paymentsLoading ? 'ກຳລັງໂຫຼດ...' : '↻ ໂຫຼດລາຍການໃໝ່'}
                  </button>
                </div>
                {paymentError && <p role="alert" className="text-sm text-red-300">{paymentError}</p>}
                {paymentNotice && <p role="status" className="text-sm text-emerald-300">{paymentNotice}</p>}
                <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0D0E12]">
                  <table className="w-full min-w-[1000px] text-left text-sm">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="px-4 py-3">ລະຫັດອ້າງອີງ / ລູກຄ້າ</th>
                        <th className="px-4 py-3">ແພັກເກດ</th>
                        <th className="px-4 py-3">ຍອດຊຳລະ</th>
                        <th className="px-4 py-3">ວັນທີ</th>
                        <th className="px-4 py-3">ສະລິບ</th>
                        <th className="px-4 py-3">ສະຖານະ / ຈັດການ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((payment) => (
                        <tr key={payment.id} className="border-b border-white/5 last:border-0">
                          <td className="px-4 py-3">
                            <p className="font-mono font-bold">{payment.reference}</p>
                            <p className="mt-1 text-[10px] text-slate-500">{payment.user_id}</p>
                          </td>
                          <td className="px-4 py-3">{payment.plan.toUpperCase()} • {payment.billing_period === 'monthly' ? 'ລາຍເດືອນ' : 'ລາຍປີ'}</td>
                          <td className="px-4 py-3 font-semibold">{payment.amount_lak.toLocaleString('en-US')} ກີບ</td>
                          <td className="px-4 py-3">{new Date(payment.created_at).toLocaleString('lo-LA')}</td>
                          <td className="px-4 py-3">
                            {payment.slipUrl ? (
                              <button
                                type="button"
                                onClick={() => setSelectedSlip({ url: payment.slipUrl!, reference: payment.reference })}
                                className="rounded-lg border border-indigo-400/30 px-3 py-1.5 text-xs text-indigo-200 hover:bg-indigo-500/10"
                              >
                                ເບິ່ງຮູບ
                              </button>
                            ) : <span className="text-xs text-red-300">ບໍ່ພົບຮູບ</span>}
                          </td>
                          <td className="px-4 py-3">
                            {payment.status === 'pending' ? (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={paymentsLoading}
                                  onClick={() => void reviewPayment(payment, 'approve')}
                                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold hover:bg-emerald-500 disabled:opacity-50"
                                >
                                  {paymentActionId === payment.id ? 'ກຳລັງບັນທຶກ...' : '✅ ອະນຸມັດ'}
                                </button>
                                <button
                                  type="button"
                                  disabled={paymentsLoading}
                                  onClick={() => void reviewPayment(payment, 'cancel')}
                                  className="rounded-lg bg-red-600/80 px-3 py-1.5 text-xs font-bold hover:bg-red-500 disabled:opacity-50"
                                >
                                  ❌ ຍົກເລີກ
                                </button>
                              </div>
                            ) : (
                              <span className={payment.status === 'approved' ? 'text-emerald-300' : 'text-red-300'}>
                                {payment.status === 'approved' ? 'ອະນຸມັດແລ້ວ' : 'ຍົກເລີກແລ້ວ'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {payments.length === 0 && !paymentsLoading && (
                        <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">ຍັງບໍ່ມີລາຍການຊຳລະ</td></tr>
                      )}
                      {paymentsLoading && payments.length === 0 && (
                        <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">ກຳລັງໂຫຼດລາຍການ...</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-white/10 bg-[#0D0E12] p-5">
                  <label className="flex-1 space-y-2 text-sm">
                    <span>ແພັກເກດ</span>
                    <select
                      value={plan}
                      onChange={(event) => setPlan(event.target.value as 'plus' | 'pro')}
                      className="w-full rounded-xl border border-white/10 bg-black px-3 py-2.5"
                    >
                      <option value="plus">Plus</option>
                      <option value="pro">Pro</option>
                    </select>
                  </label>
                  <label className="flex-1 space-y-2 text-sm">
                    <span>ລະຍະເວລາ</span>
                    <select
                      value={durationDays}
                      onChange={(event) => setDurationDays(Number(event.target.value) as 30 | 365)}
                      className="w-full rounded-xl border border-white/10 bg-black px-3 py-2.5"
                    >
                      <option value={30}>30 ວັນ</option>
                      <option value={365}>365 ວັນ</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void requestVouchers('POST')}
                    className="rounded-xl bg-indigo-600 px-5 py-2.5 font-bold shadow-lg shadow-indigo-950/40 disabled:opacity-60"
                  >
                    {loading ? 'ກຳລັງສ້າງ...' : '＋ ສ້າງລະຫັດສຸ່ມ'}
                  </button>
                </div>

                {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
                {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}

                <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0D0E12]">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="px-4 py-3">ລະຫັດ</th>
                        <th className="px-4 py-3">ແພັກເກດ</th>
                        <th className="px-4 py-3">ໄລຍະ</th>
                        <th className="px-4 py-3">ສະຖານະ</th>
                        <th className="px-4 py-3">ວັນທີສ້າງ</th>
                        <th className="px-4 py-3">ຈັດການ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vouchers.map((voucher) => (
                        <tr key={voucher.id} className="border-b border-white/5 last:border-0">
                          <td className="px-4 py-3 font-mono font-bold">{voucher.code}</td>
                          <td className="px-4 py-3 uppercase">{voucher.plan}</td>
                          <td className="px-4 py-3">{voucher.duration_days} ວັນ</td>
                          <td className="px-4 py-3">
                            {voucher.is_used ? `ໃຊ້ແລ້ວ${voucher.used_at ? ` • ${new Date(voucher.used_at).toLocaleDateString('lo-LA')}` : ''}` : 'ຍັງບໍ່ໃຊ້'}
                          </td>
                          <td className="px-4 py-3">{new Date(voucher.created_at).toLocaleDateString('lo-LA')}</td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => void copyCode(voucher.code)}
                              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs hover:bg-white/5"
                            >
                              Copy
                            </button>
                          </td>
                        </tr>
                      ))}
                      {vouchers.length === 0 && (
                        <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">ຍັງບໍ່ມີລະຫັດ</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
      {selectedSlip && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setSelectedSlip(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Payment slip ${selectedSlip.reference}`}
            className="relative h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-white/10 bg-[#0D0E12]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="absolute left-4 top-4 z-10 rounded-lg bg-black/70 px-3 py-2 text-sm font-bold">{selectedSlip.reference}</div>
            <button
              type="button"
              onClick={() => setSelectedSlip(null)}
              aria-label="Close slip preview"
              className="absolute right-4 top-4 z-10 rounded-lg bg-black/70 px-3 py-2 text-white"
            >
              ✕
            </button>
            <Image src={selectedSlip.url} alt={`Payment slip ${selectedSlip.reference}`} fill sizes="90vw" unoptimized className="object-contain p-3" />
          </div>
        </div>
      )}
    </main>
  );
}
