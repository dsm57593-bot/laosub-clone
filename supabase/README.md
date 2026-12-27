# Supabase membership setup

1. Apply both migrations to the Supabase project:
   - `migrations/20261227000000_membership_vouchers.sql`
   - `migrations/20261227000100_payments.sql`
2. Configure these environment variables for the Next.js app:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only; never expose with a `NEXT_PUBLIC_` prefix)
   - `ADMIN_SECRET_KEY` (server only; use a long, random value)
3. Enable email/password authentication in Supabase Auth. If email confirmation is enabled, users must confirm their address before signing in.
4. Restart the Next.js server after changing environment variables.

The migrations create `profiles`, `vouchers`, and `payments`, insert a Free profile when an Auth user is created, and restrict profile/payment reads to the owning user. The `slips` Storage bucket is private and allows authenticated users to upload only into their own user-ID folder. Voucher redemption and payment review are transactional; the payment review RPC activates the selected plan only when a pending payment is approved. Privileged RPCs and admin APIs are restricted to `service_role` or the server-side admin secret.
