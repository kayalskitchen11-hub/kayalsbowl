# kayalsbowl

The Next.js storefront and owner dashboard are exported as a static site. A Supabase Edge Function creates Razorpay orders, verifies payments and reads the dashboard. The browser uses the project's public Supabase key. Payment secrets and database credentials stay in the Edge Function.

## Connect Supabase

1. In Supabase, create or select a project. Enable email/password sign-in and create a **confirmed** owner user under Authentication → Users. Copy that user's ID and email. The dashboard checks both against the confirmed account during sign-in and every orders request.
2. From the repository root, run the Supabase CLI through `npx` if you installed it with npm. Sign in, link your project, then apply the migration and deploy the function.

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   npx supabase functions deploy kayalsbowl --no-verify-jwt --use-api
   ```

   Checkout accepts guest orders, the dashboard verifies owner access with Supabase Auth, and the Razorpay callback verifies its signature. The checkout table has Row Level Security enabled and no browser read or write grants.

3. Add these values in **Supabase → Edge Functions → Secrets**. Supabase already provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions.

   | Secret | Value |
   | --- | --- |
   | `RAZORPAY_KEY_ID` | Razorpay Test Mode key ID |
   | `RAZORPAY_KEY_SECRET` | Matching Razorpay Test Mode key secret |
   | `RAZORPAY_WEBHOOK_SECRET` | A separate secret you choose for the webhook |
   | `DASHBOARD_ADMIN_EMAIL` | Confirmed Supabase owner account email |
   | `DASHBOARD_ADMIN_USER_ID` | User UID of that same confirmed account |
   | `CHECKOUT_ALLOWED_ORIGINS` | Comma-separated browser origins, without trailing slashes. For example `http://localhost:3000,https://kayals-kitchen.closedbrink8.chatgpt.site` |

## Connect Razorpay

1. In Razorpay **Test Mode**, generate the API key pair and confirm that payment capture is set to automatic for this checkout.
2. Add a webhook for the `payment.captured` event. Set its secret to the same value as `RAZORPAY_WEBHOOK_SECRET` in Supabase. Use the endpoint below.

   ```text
   https://YOUR_PROJECT_REF.supabase.co/functions/v1/kayalsbowl/razorpay-webhook
   ```

3. Copy `.env.example` to `.env.local` and enter the Supabase project URL and **publishable key**. For the hosted storefront, use these same public settings when rebuilding the static export, then publish the rebuilt `out/` folder.

   ```sh
   npm ci
   npm run dev
   ```

4. Open [the storefront](http://localhost:3000), choose a pricing card and use Razorpay's test checkout. Open [the owner dashboard](http://localhost:3000/dashboard/) and confirm the order includes the customer details, selected fruits and captured payment. Test a dismissed checkout and confirm a successful payment still reaches the dashboard if the customer closes the browser before confirmation.

Checkout collects a single payment for the first delivery. Weekly and fortnightly selections are delivery preferences. Confirm the prices in `supabase/functions/_shared/catalog.js` before deploying a live build. Deploy the storefront and Edge Function together if the catalogue prices change.

[Razorpay web checkout setup](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps) · [Razorpay webhook setup](https://razorpay.com/docs/webhooks/validate-test) · [Supabase Edge Function secrets](https://supabase.com/docs/guides/functions/secrets)

The owner's direct sign-in page is `/dashboard/`. Customers use guest checkout on the storefront. Dashboard cards use the [React Bits Spotlight Card](https://reactbits.dev/components/spotlight-card) under its [license](public/licenses/react-bits.txt).
