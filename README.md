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

Checkout collects a single payment for the first delivery. Customers can choose a 2-day trial, weekly delivery or monthly delivery. The 2-day trial begins with the first delivery at the regular first-delivery price. Confirm the prices in `supabase/functions/_shared/catalog.js` before deploying a live build. Deploy the storefront and Edge Function together if the catalogue prices change.

Apply the Supabase migrations before deploying the updated Edge Function and storefront. New checkout forms collect a delivery area and let customers attach an optional OpenStreetMap pin from browser geolocation. Existing fortnightly orders stay readable in the dashboard.

## Connect the Google Sheets API

1. In Google Cloud Console, [enable the Google Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com) in your project. Under **IAM & Admin → Service Accounts**, create a service account and download a JSON key from its **Keys** tab. Spreadsheet access is granted through sharing, so this service account needs no project-wide IAM role. [Google service account credentials](https://developers.google.com/workspace/guides/create-credentials#create_a_service_account)
2. Create a private Google Sheet and share it as **Editor** with the service account’s `client_email`. The spreadsheet ID is between `/d/` and `/edit` in the URL.
3. Set these two values in **Supabase → Edge Functions → Secrets**. Keep the JSON key in server-side secrets.

   | Secret | Value |
   | --- | --- |
   | `GOOGLE_SHEETS_SPREADSHEET_ID` | Spreadsheet ID from step 2 |
   | `GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON` | Entire contents of the downloaded service account JSON key |

4. Apply the Supabase migrations and deploy the updated `kayalsbowl` Edge Function. The first checkout creates the **Kayalsbowl orders** tab automatically. Use filter views to sort the tab while keeping its stored row numbers fixed. If you already created a tab with that name manually, use a fresh spreadsheet for the integration.

Checkout automatically saves the completed form after a short pause, before customers click Pay. Edits to the same checkout update its **Awaiting payment** row. After Razorpay confirms capture, the row shows **Paid**, the capture time and the payment reference. Keep the `payment.captured` webhook enabled so it can retry a failed sheet update. The localhost-only ₹1 test bypasses the order sheet.

## Test a live ₹1 payment locally

Set `RAZORPAY_KEY_ID` (starting with `rzp_live_`) and `RAZORPAY_KEY_SECRET` in `.env.local`. Restart `npm run dev` and open [Pricing & offers](http://localhost:3000/#subscriptions). Choose **Test ₹1 checkout**, fill in sample details and click **Pay ₹1 with Razorpay**. Confirming in Razorpay makes a real ₹1 charge. The payment appears in Razorpay Live Mode without creating a Supabase delivery order. The card and its payment route are available only in local development.

[Razorpay web checkout setup](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps) · [Razorpay webhook setup](https://razorpay.com/docs/webhooks/validate-test) · [Supabase Edge Function secrets](https://supabase.com/docs/guides/functions/secrets)

The owner's direct sign-in page is `/dashboard/`. Customers use guest checkout on the storefront. Dashboard cards use the [React Bits Spotlight Card](https://reactbits.dev/components/spotlight-card) under its [license](public/licenses/react-bits.txt).
