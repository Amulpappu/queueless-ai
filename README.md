<p align="center"><img src=".github/readme/banner.webp" width="100%" alt="QueueLess AI: Skip the queue at the campus café"></p>

<p align="center"><a href="https://queueless-ai-wine.vercel.app"><img src=".github/readme/live.webp" width="290" alt="Open the live site"></a></p>

A mobile-first, bilingual (**Tamil + English**) campus café ordering, kitchen queue, and AI demand forecasting system built with **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (Postgres, Auth, Realtime, RLS) + Razorpay (Test Mode) + Open-Meteo Weather**.

<p align="center"><picture><source media="(max-width: 600px)" srcset=".github/readme/short-phone.webp"><img src=".github/readme/short.webp" width="100%" alt="Students lose their break standing in the café queue. Order from the phone after scanning the café&#x27;s changing QR code. The kitchen sees only paid orders, oldest first. Forecasts what to cook before the next rush."></picture></p>

<h3><picture><source media="(max-width: 600px)" srcset=".github/readme/title-1-phone.webp"><img src=".github/readme/title-1.webp" width="100%" alt="A look inside"></picture></h3>

<p align="center"><img src=".github/readme/look.webp" width="100%" alt="QueueLess AI kitchen forecast and owner dashboard, with demo data"></p>

<h3><picture><source media="(max-width: 600px)" srcset=".github/readme/title-2-phone.webp"><img src=".github/readme/title-2.webp" width="100%" alt="Key Features"></picture></h3>

- **Role-Based Access + Supabase RLS**: `customer`, `counter`, `cook`, `service`, `owner`.
  - Customers sign in with Roll Number (validated format like `RTC2026BCY077`) + Email OTP sent to any email address (one account per roll number).
  - Staff sign in with unique **4-digit PINs** (bcrypt-hashed, no shared passwords), with **30-minute idle auto-logout**, owner **"Log Out All Devices"**, and an append-only `audit_log`.
- **Two Customer Modes**:
  - **Normal Mode (default, anywhere)**: Browse photo menu, live `OPEN/CLOSED` status, queue Rush Meter (`Quiet` / `Moderate` / `Busy` / `Very busy` + `~N min`, or `Closed · opens 08:30` when closed), order history, favourites, private expenses + 80% monthly budget alert. **No cart or order button.**
  - **Order Mode (only at café)**: Unlocked by scanning the rotating café QR or entering the counter's live 6-digit backup code. Creates a **10-minute, single-order session** (timer pauses during payment) and revokes immediately after payment.
- **Rotating QR Proof-of-Presence**:
  - `/qr-display` requires staff/owner login and rotates a 32+ char server-HMAC QR every **60 seconds** (server accepts current + previous window = 60s grace; secret never reaches the browser).
  - Optional browser geolocation within **60 m** of the café (configurable; if location is denied, QR check still applies; re-checked at payment).
  - Rate limit: **max 5 unlock attempts / account / minute**.
- **Payments, Kitchen & Handover**:
  - **Online (UPI via Razorpay Test Mode)**: Idempotent pre-created order ID, locked prices, 10-min stock reservation, server HMAC signature/webhook verification. Delayed bank confirmations show `Payment pending` (never `Failed`).
  - **Cash (`/counter`)**: Counter collects cash first, taps Accept, issues token (`11-Dec #27`) + one-time 4-digit pickup code.
  - **Kitchen (`/kitchen`)**: Only **PAID** orders appear, oldest first, grouped by item, with an **Express** lane for ready-made items (tea, puff, samosa) and red overdue alerts (> 1.5× estimate). Works **offline** with local queue sync.
  - **Service (`/service`) & TV Board (`/board`)**: Pickup verification requires the buyer's one-time 4-digit code. TV board shows big Preparing/Ready tokens with voice call-out (`"Token 27 ready"`).
- **Kitchen Prep Forecast (`/prep-forecast`, staff-only)**:
  - Saves every order with item, quantity, date, day of week, and rush slot (`Break 10:30`, `Lunch 11:30`, `Break 14:45`, `After College 16:30`).
  - Calculates the 4-week average quantity sold per item × rush slot × day of week, highlights the **Top 5 items for the next rush**, and displays a weekly top-selling items chart (Mon–Sat).
- **AI Forecasting (`/owner` → AI Insights)**:
  - Wait-time prediction calibrated by recent actual prep times.
  - Rush forecast from `data/bell_timetable.csv`, `data/college_calendar.csv`, `data/expected_rush.csv`, 4-week order history (labeled **Demo / Simulated data**), and live **Open-Meteo** weather for Coimbatore (rain boosts tea & snacks demand).
  - Batch prep suggestions, personal `"Your usual?"` combo, slot overload limits, and learned no-show/uncollected rates.

### Kitchen Prep Forecast Flow

```text
Orders -> Sales history -> AI average per item/slot/day -> Prep suggestion -> Kitchen prepares -> Actual sales -> Feedback
```

<h3><picture><source media="(max-width: 600px)" srcset=".github/readme/title-3-phone.webp"><img src=".github/readme/title-3.webp" width="100%" alt="Demo Logins per Role"></picture></h3>

> **Security Note**: Demo PINs are shown on the demo login screen **only in Demo Mode** (when Supabase keys are not set). In production (with real Supabase keys), `npm run seed` generates random 4-digit PINs printed once to the terminal and forces every staff member to set a new personal PIN on first login.

| Role | Route | Access |
| --- | --- | --- |
| **Customer (Student)** | `/` | Click **Sign In** → Instant Demo Sign-In (`Karthik`, `RTC2026BCY077`) or test Roll No + Email OTP |
| **Staff Hub (All Consoles)** | `/staff` | Direct landing page linking QR Display, Kitchen, Prep Forecast, Counter, Service, Board, and Owner |
| **Counter (Cash POS)** | `/counter` | Counter staff PIN (demo PIN shown on login screen in Demo Mode only) |
| **Cook (Kitchen)** | `/kitchen` | Cook staff PIN (demo PIN shown on login screen in Demo Mode only) |
| **Kitchen Prep Forecast** | `/prep-forecast` | Any Staff/Owner PIN (4-week item/slot/day prep plan & weekly chart) |
| **Service Desk** | `/service` | Service staff PIN (demo PIN shown on login screen in Demo Mode only) |
| **Owner + AI Insights** | `/owner` | Owner PIN (demo PIN shown on login screen in Demo Mode only) |
| **Rotating QR Screen** | `/qr-display` | Any Staff/Owner PIN |
| **TV Token Board** | `/board` | Any Staff/Owner PIN |

> **After-Hours Demo Tip**: Café hours are `08:30–18:00` IST (Mon–Sat, excluding holidays in `data/college_calendar.csv`). When closed, the Rush Meter displays `Closed · opens 08:30`. If you are demoing after 6:00 PM IST or on a holiday, sign in to `/owner` → **Café Hours & GPS** → enable **Force Café OPEN**.

<h3><picture><source media="(max-width: 600px)" srcset=".github/readme/title-4-phone.webp"><img src=".github/readme/title-4.webp" width="100%" alt="How to Demo the &quot;Try to Cheat&quot; Cases"></picture></h3>

1. **Old QR Photo (> 120s expired)**
   - On `/`, sign in as a student and tap **Scan Café QR to Order**.
   - Click **Test Old QR Photo** (or paste a code from > 2 minutes ago).
   - **Result**: Server rejects it (`QR code expired or invalid (rotates every 60s)`).
2. **Ordering Outside the Café (> 60m geofence)**
   - Open **Scan Café QR to Order**, toggle **Simulate Outside Café (GPS: 550m Away)**, and enter the live 6-digit code from `/qr-display` or `/counter`.
   - **Result**: Server rejects with distance error (`550m away from café, limit 60m`).
3. **Opening `/qr-display` from Class (Unauthenticated)**
   - Sign out and navigate directly to `/qr-display`.
   - **Result**: Blocked by `StaffLoginGate` (401 on `/api/qr/current` without a valid staff/owner PIN session).
4. **Fake Payment Screenshot / Tampered Signature**
   - Unlock Order Mode with the live 6-digit code from `/qr-display` (or `/counter`), add items, tap **Pay via UPI (Razorpay Test)**, then click **Fake Screenshot**.
   - **Result**: Server rejects the tampered HMAC signature (`Payment signature verification failed`). The unpaid order **never** appears on `/kitchen`.
5. **Double Tap During Payment (Idempotency)**
   - Tap **Pay via UPI** twice rapidly on the same cart.
   - **Result**: The pre-generated `idempotencyKey` returns the exact same order ID and Razorpay order ID—never creating two orders or charging twice.
6. **Delayed Bank Confirmation**
   - In the Razorpay Test modal, click **Delayed Bank**.
   - **Result**: Status becomes **`PAYMENT PENDING`** (never `Failed`), visible in the Owner dashboard for auto-resolve or refund.
7. **Reusing a Pickup Code**
   - Complete a paid order, mark it **READY** in `/kitchen`, deliver it using its 4-digit pickup code in `/service` or `/counter`, and try entering the same 4-digit code again.
   - **Result**: Rejected (`No active order matches that pickup code / already delivered`).
8. **Café Device Offline (> 2 min missing heartbeat)**
   - In `/owner` → **Sales & Uncollected**, click **Simulate Offline** on the Café Device card.
   - **Result**: Banner `"Online ordering paused – please use the counter"` appears across the customer app and TV board, and QR unlocks return `503`.

<h3><picture><source media="(max-width: 600px)" srcset=".github/readme/title-5-phone.webp"><img src=".github/readme/title-5.webp" width="100%" alt="For developers"></picture></h3>

<details>
<summary><b>Run Locally</b></summary>

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables (Optional for Demo Mode)
Copy `.env.local.example` to `.env.local`:
```bash
cp .env.local.example .env.local
```
- **Built-in Demo Mode**: If `NEXT_PUBLIC_SUPABASE_URL` is not configured, the app automatically runs in **Demo Mode** with all 15 menu items, CSV timetable/calendar/rush data, **4 weeks of simulated orders**, and instant role switching.
- **Full Supabase Mode**:
  1. Create a Supabase project and run the SQL migrations in order:
     - `supabase/migrations/001_initial_schema.sql`
     - `supabase/migrations/002_rls_policies.sql`
     - `supabase/migrations/003_staff_pin_rotation.sql`
     - `supabase/migrations/004_prep_forecast_fields.sql`
  2. Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `QR_HMAC_SECRET`, `SESSION_SIGNING_SECRET`, and Razorpay Test keys in `.env.local`.
  3. Seed the database (15 menu items, CSV tables, demo accounts with random one-time staff PINs printed once to your terminal, and 4-week simulated orders):
     ```bash
     npm run seed
     ```
     Each staff member is forced to change their one-time PIN on first login. Demo PINs never work when Supabase keys are configured.

> **Production Email OTP Note**: Supabase's built-in email service is strictly rate-limited (intended for development only). Before going live at Rathinam Technical Campus, configure a custom SMTP provider (such as **Resend** or SendGrid) in **Supabase Dashboard → Authentication → SMTP Settings** so all student OTP emails deliver reliably.

### 3. Start the dev server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

</details>

---

<p align="center">
  <a href="https://github.com/Amulpappu"><img src=".github/readme/more.webp" width="290" alt="More projects by Lohith"></a>
  <a href="https://lohith-portfolio-ten.vercel.app"><img src=".github/readme/portfolio.webp" width="290" alt="See my portfolio"></a>
</p>

<p align="center">Built by <b>Lohith K</b>, B.E. CSE (Cyber Security) student at Rathinam Technical Campus. <a href="https://www.linkedin.com/in/lohith-k-b1331a3a8">LinkedIn</a></p>
