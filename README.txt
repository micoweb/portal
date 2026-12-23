MICOMATE — CENTRAL BUSINESS OS
==============================

This build keeps the existing MICOMATE layout and connects to three independent Supabase projects:
- MICOMATE central: staff, BC stock ledger, recipes, courier order records, expenses, attendance, returns and audit log.
- Books Corner: its existing storefront catalogue and Auth project remain separate.
- Tecwise: its existing storefront catalogue, stock field and Auth project remain separate.

WHAT WAS UPDATED
----------------
- Package recipes now select only Books Corner central Stock Items (`bc_stock_items`). Recipe lines are references to existing stock items; saving or assigning a recipe does not create stock or deduct stock.
- Package recipes support image upload, preview, display and edit through the `recipe-images` Storage bucket.
- Orders can be manually entered, imported from courier Excel, assigned to a saved recipe/worker, and deleted with confirmation.
- Import matching: worker codes are extracted from Description and linked to registered employees. For Books Corner, COD is compared with active Package Recipe selling_price; only one exact price match is auto-assigned. If multiple recipes share the same price, the order remains unassigned for manual review. Tecwise orders are not auto-matched to Books Corner recipes.
- Worker code is matched to an employee when possible. Package assignment never deducts stock.
- Return records no longer ask for a Product field and do not change inventory.
- Stock purchases recorded through stock purchase and Quick Restock are also written to Expenses.
- Overview charts show package sales based on assigned recipe selling prices, recorded cash expenses, and estimated net profit (recipe item cost + non-stock expenses deducted). Charts can filter All / Books Corner / Tecwise. This is an estimate, not audited accounting.
- Select the business before importing courier Excel; manual orders also include a business selector. General/unattributed expenses remain in the combined view.
- Top quick-action bar: Restock, Return, Manual Order, Worker Order and Expense.
- Worker accounts can be created/reset from Employees using Email + Password. Phone remains an employee contact field only; no phone login, SMS, OTP or Twilio is required. Workers are limited by RLS to their own employee row and assigned orders.
- Tecwise stock remains its existing website `products.stock` field. Books Corner central stock is `bc_stock_items` / `bc_stock_movements`.

FILES
-----
- index.html / styles.css / app.js / config.js: portal frontend.
- SUPABASE_SCHEMA.sql: central database schema and migration. Run ONLY in MICOMATE central project.
- supabase/functions/create-worker-account/index.ts: secure Edge Function for worker Auth account creation/reset.

SETUP — IMPORTANT
-----------------
1. BACK UP your MICOMATE central database before applying the SQL.
2. Open the MICOMATE central Supabase SQL Editor. Check that the project URL is `https://jrbojdigifgbxrgldbkt.supabase.co`.
3. If this is an already-running MICOMATE project (as in the current deployment), do NOT rerun SUPABASE_SCHEMA.sql; proceed to the incremental migration in step 4. For a brand-new central project only, first review the owner Auth UUID in SUPABASE_SCHEMA.sql and confirm it belongs to the actual admin before running that full schema. Never run it in Books Corner or Tecwise.
4. Run WORKER_EMAIL_LOGIN_MIGRATION.sql in the MICOMATE central SQL Editor. It adds the employee email column and the minimum service_role table privileges required by the Edge Function.
5. In Supabase Dashboard → Authentication → Sign In / Providers, enable Email provider and disable Email confirmations (the Admin-created accounts are confirmed server-side). Disable Phone provider; no SMS / Twilio is used for worker login.
6. From the project folder, link the CLI: `npx supabase link --project-ref jrbojdigifgbxrgldbkt`.
7. Set/verify the Edge Function secrets in the MICOMATE project (Supabase Dashboard → Edge Functions → Secrets):
   - `SUPABASE_URL` = MICOMATE central project URL
   - `SUPABASE_ANON_KEY` = MICOMATE central publishable/anon key
   - `SUPABASE_SERVICE_ROLE_KEY` = MICOMATE central service-role secret (Edge Function secret ONLY; never place it in config.js or frontend files)
8. Deploy the function from the project folder: `npx supabase functions deploy create-worker-account --project-ref jrbojdigifgbxrgldbkt --use-api`. The `--use-api` option avoids requiring local Docker.
9. Upload index.html, styles.css, app.js and config.js together to your HTTPS host (GitHub Pages is suitable).
10. Sign in to MICOMATE with the existing central admin email/password. The browser config contains publishable keys only; database access is enforced by RLS.
11. In Employees, use Create login and enter each worker email plus a temporary password. The worker signs in using that email and password. Keep phone only as contact information.
12. In Websites, sign in separately to Books Corner and/or Tecwise using the existing admin account if you need those catalogue connections. The external projects remain separate.
13. Add Books Corner Stock Items before building Package Recipes. The `bc_stock_items` list is the recipe ingredient selector.

STORAGE
-------
The SQL creates public-read buckets `recipe-images` (2 MB) and `stock-images` (1 MB). Upload/update/delete is admin-only. Supported formats: JPG, PNG and WebP.

COURIER EXCEL COLUMNS
---------------------
waybill_number, order_no, customer_name, customer_phone, customer_secondary_phone, customer_address, customer_email, cod, destination_city, weight, description, remark

The waybill is the duplicate/import key. Worker code is extracted from the description using the `AA00` pattern. Auto recipe matching uses only exact saved recipe names/codes or a complete exact recipe-item name/quantity match. It does not infer a package from COD or worker code.

SECURITY / PRODUCTION NOTES
--------------------------
- Never expose `service_role` or `sb_secret_` keys in config.js, GitHub, browser code or a ZIP deployed to the website.
- The worker account Edge Function is the only component using the service-role secret, and that secret must be stored as a Supabase Edge Function secret. It reuses a legacy phone-auth worker account only when its old Auth phone matches that employee, then migrates it to the supplied email/password; unrelated accounts are not reassigned.
- The owner UUID in the SQL must be checked before running.
- Test with one sample worker and one test order before giving credentials to all workers.
- The portal cannot be live-verified against your Supabase projects from this ZIP build environment. Apply the SQL, deploy the Edge Function and test using your actual account before treating it as production-ready.
- Automatic storefront order sync and courier API integration are not included because complete storefront order schemas / courier API credentials were not provided. Courier Excel import and manual entry are supported.
- Charts are calculated from available MICOMATE order, recipe and expense records. Orders without an assigned recipe are not counted as package sales.


REDESIGN BUILD NOTES
--------------------
- Dark premium theme and compact icon sidebar on desktop; expandable full navigation on hover and mobile drawer on phones.
- Dashboard includes monthly order counts and daily order-volume charts in addition to the existing sales/expense/profit charts.
- Mobile layout, cards, tables, filters, modals and quick actions have responsive styling.
- Fixed the generic required-field check that incorrectly rejected attendance records (attendance has no name/full_name/category field).
- Return form now accepts a return courier charge. Apply REDESIGN_MIGRATION.sql (or the appended migration in SUPABASE_SCHEMA.sql) in MICOMATE central so a database trigger records each non-zero return charge in mimo_expenses automatically.
- This build has not been live-tested against the connected Supabase projects. The SQL migration must be applied before using the new return-charge field.
- Payroll payment workflow, configurable delivery-fee settings, and completed/delivered order-income automation still require the agreed business rules to be connected to the actual order lifecycle. The current mimo_orders schema does not contain an order status or per-order delivery charge column, so the existing records cannot safely determine completed-order income yet. Do not treat the current estimated dashboard profit as audited net profit.


WORKER PAYROLL (CUSTOM PER WORKER)
1. Run PAYROLL_MIGRATION.sql in the CENTRAL MICOMATE Supabase SQL Editor.
2. Deploy the updated frontend files.
3. Open Payroll. Set each worker's Monthly Base, Per Worked Day and Per Order rates. Any combination is supported.
4. Select a month and Generate / Update Payroll. Worked days count unique attendance dates with Present / Worked / Late / Half Day status. Orders count by assigned_employee or matching Worker Code in that month.
5. Mark Paid to create one Worker Salary expense in Finance. Already-paid rows are protected from regeneration and duplicate payment.

COMPLETE BUSINESS OS — FINAL PAYROLL RULES (v3)
------------------------------------------------
Confirmed calculation rules:
1. Actual order profit = COD - recipe component cost - delivery cost - other direct costs.
   - Recipe component cost is calculated from the saved recipe items and their recorded unit costs.
   - Delivery cost uses the separate BC / TW default in `mimo_business_settings`, unless an order-level `delivery_cost` override is set.
   - `other_direct_costs` is an order-level amount; it defaults to zero.
   - If a recipe or any component cost is missing, the order is marked Profit Pending and commission is not guessed.
2. Order commission is based on all orders assigned to the worker during the selected month. It does not wait for Delivered status. Each employee has an individual `commission_rate` percentage. Commission is calculated as max(0, order profit) × employee rate. Cancelled/returned statuses are not currently used as an automatic exclusion because the existing order schema supplied in the project has no status column; if such status fields are added to the central orders table later, exclusion rules must be explicitly mapped.
3. Overtime supports Hourly Rate × Hours or a Fixed Session Amount. Admin creates the session with date, start/end time and method. Only Approved overtime is included in payroll.
4. Salary = Monthly Base + (Worked Days × Daily Rate) + Profit Commission + Approved Overtime + Bonus - Deductions.
5. Worked days count unique attendance dates with Present, Worked, Late or Half Day status. The current attendance form supports Present, Late, Half Day, Absent and Leave.
6. Payroll records can be regenerated while Unpaid. Paid payroll snapshots are preserved and locked. Marking Paid creates one Worker Salary expense through an atomic RPC; repeat payment requests do not create a second expense.

DATABASE UPDATE ORDER FOR AN EXISTING MICOMATE DATABASE
-------------------------------------------------------
Back up first. Run these SQL files in the CENTRAL MICOMATE project only, in this order:
1. REDESIGN_MIGRATION.sql (if return courier charges have not already been migrated).
2. PAYROLL_MIGRATION.sql (creates the original monthly payroll table and payment RPC).
3. FINAL_PAYROLL_MIGRATION.sql (adds profit commission, per-business delivery settings, overtime, employee targets and worker read policies).
Do NOT run the full SUPABASE_SCHEMA.sql over an already-populated production database unless you have reviewed every statement and verified the owner UUID. Never run central MICOMATE SQL in either external website project.

CONFIGURE DELIVERY DEFAULTS
---------------------------
After migrations, open Finance → Delivery charge settings and enter the actual default delivery charge separately for Books Corner and Tecwise. Defaults are initialized to zero deliberately; no delivery fee was guessed. An order-specific `delivery_cost` value overrides the business default. Ensure recipe component costs are correct before generating payroll; missing costs remain Profit Pending.

WORKER PORTAL / RLS
-------------------
Worker login reads only the linked employee row, assigned orders, own attendance, own overtime and own payroll rows. Worker page does not load admin-only inventory catalogues. Cost inputs and full business expenses are not exposed to worker accounts; workers see their generated payroll commission snapshot.

WORKER LOGIN EDGE FUNCTION TROUBLESHOOTING
------------------------------------------
If the portal says it failed to send a request to the Edge Function:
- Confirm the function is deployed with the exact name `create-worker-account` to the CENTRAL MICOMATE Supabase project.
- Confirm Edge Function secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are set in that same project. The service-role key must remain a server-side secret only.
- Confirm Email provider is enabled, Phone provider is disabled, and the admin is active with role `admin` in `public.profiles`.
- Use a valid worker email address and a password of at least 8 characters. The employee phone number is not used for login.
- Open Edge Functions → create-worker-account → Logs and inspect the exact response. Network/CORS/deployment errors differ from authorization, missing-secret, and profile-link errors.
- Never paste the service-role key into chat, frontend config, or source control.

TEST BEFORE PRODUCTION
----------------------
1. Set BC and TW delivery charges.
2. Verify recipe component unit costs and test a sample COD calculation by hand.
3. Create one test employee, set commission rate and target, and create the worker login.
4. Assign a test order and confirm it appears once in that worker's monthly assigned order count.
5. Verify profit and commission; deliberately test an order with missing cost and confirm Profit Pending.
6. Add an hourly overtime session and a fixed overtime session; confirm Pending sessions do not enter pay until approved.
7. Generate payroll, adjust bonus/deductions, pay once, and verify exactly one Worker Salary expense.
8. Test Worker login and confirm the worker cannot read another employee's attendance, payroll, overtime or orders.

LIMITATIONS TO RESOLVE WITH LIVE DATA
-------------------------------------
- This build environment cannot access or deploy to the user's live Supabase projects. SQL, Edge Function deployment, real Auth login and RLS must be verified in the user's project.
- Existing `mimo_orders` schema in the supplied project did not define a normalized status column. The build therefore counts assigned orders as requested and does not infer Delivered / Cancelled / Returned states.
- Actual profit is only as accurate as recipe costs, delivery settings and order-level other direct costs. Tecwise costs may remain Profit Pending until cost inputs are available in the central recipe/catalog data.
- The existing Worker Account Edge Function is included unchanged. Deployment and secret configuration are required to resolve the reported Edge Function request error; a ZIP alone cannot deploy it.


FINAL WORKER PAYMENT, RECEIPT, PRIVACY AND WAYBILL FEATURES
===========================================================
Run FINAL_WORKER_PAYMENTS_MIGRATION.sql after FINAL_PAYROLL_MIGRATION.sql in the MICOMATE CENTRAL Supabase project only. This adds receipt-backed payroll payments, a private payroll-receipts bucket, worker paysheet and payment-history access, worker waybill entry through a permission-checked RPC, and database-level protection for commission percentages and internal profit columns.

Admin workflow: generate the monthly payroll; open Record payment; enter payment date and optional bank reference; upload the bank receipt (PDF/JPG/PNG, max 8 MB); confirm. The database transaction records one Worker Salary expense, records the receipt metadata, and marks the payroll Paid. If the transaction fails, the uploaded receipt object is removed by the app.

Worker workflow: open Worker Portal to view assigned orders, enter/update a courier waybill for an assigned order, view the paysheet and net commission amount, see Paid status, open the worker's own bank receipt, and print/save the paysheet as PDF. Workers are not given the business profit, commission percentage, or internal profit-pending fields.

Important: apply migrations in this order: PAYROLL_MIGRATION.sql, FINAL_PAYROLL_MIGRATION.sql, then FINAL_WORKER_PAYMENTS_MIGRATION.sql. If using the full SUPABASE_SCHEMA.sql on a fresh central project, still run FINAL_WORKER_PAYMENTS_MIGRATION.sql afterwards. Never run central migrations in the Books Corner or Tecwise site projects.
