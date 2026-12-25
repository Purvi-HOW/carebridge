# CareBridge

Hospital patient-enquiry and appointment platform by Workframe Ventures.
Next.js 14 · Firebase (Firestore + Authentication) · Vercel · WhatsApp Cloud API · Groq AI assistant.

Every enquiry from Meta ads, WhatsApp, QR codes, phone and walk-ins lands in one work queue. It is
routed to the right agent, tracked through four independent statuses (qualification, contact,
appointment, conversion), and traced from first click to the hospital visit.

---

## 1. See it in 1 minute (no accounts needed)

```bash
npm install
npm run preview
```

Open http://localhost:3000 and pick who to sign in as. Everything runs in memory with the demo hospital
(about 50 enquiries). Nothing is saved; restart to start fresh.

---

## 2. Run it on the free plans (about 30 minutes)

Everything below is free: Firebase **Spark** plan (no card), Vercel **Hobby**, Groq **free** plan,
Meta WhatsApp **test number**.

### Step 1 · Create the Firebase project

1. Go to console.firebase.google.com → **Add project** → name it (e.g. `carebridge-demo`). Analytics is not needed.
2. **Build → Firestore Database → Create database** → *Production mode* → location **asia-south1 (Mumbai)**.
   The location can't be changed later, and Mumbai keeps patient data in India.
3. **Build → Authentication → Get started → Email/Password → Enable**.
4. **Project settings → General → Your apps → Web (</>)** → register the app → copy the config values.
5. **Project settings → Service accounts → Generate new private key** → this downloads a JSON file.
   Keep it secret. It is the server's key to your database.
6. Lock the database to the server only: **Firestore → Rules** → paste the contents of `firestore.rules` → **Publish**.

### Step 2 · Configure and seed

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `..._AUTH_DOMAIN`, `..._PROJECT_ID`, `..._APP_ID` | the web app config (step 1.4) |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | `project_id`, `client_email`, `private_key` in the JSON (step 1.5). Keep the quotes and the `\n`s in the key. |
| `GROQ_API_KEY` | console.groq.com → API Keys (optional; without it the assistant uses simple demo replies) |

Then:

```bash
npm install
npm run seed      # creates 8 demo logins + the demo hospital with ~50 enquiries
npm run dev       # http://localhost:3000
```

Demo logins (password `CareBridge@2026`, or your `DEMO_PASSWORD`):

| Email | Role |
|---|---|
| admin@demo.carebridge.in | Admin |
| meera@demo.carebridge.in | Supervisor |
| priya@, arjun@, neha@, ravi@demo.carebridge.in | Agents |
| kiran@demo.carebridge.in | Front desk |
| vikram@demo.carebridge.in | Marketing (read-only, phone numbers masked) |

### Step 3 · Put it online (Vercel Hobby)

1. Push this folder to a **private** GitHub repository.
2. vercel.com → **Add New → Project** → import the repository.
3. Add every variable from `.env.local` under **Environment Variables**. For `FIREBASE_PRIVATE_KEY`, paste the
   key exactly as it appears in the JSON (with `\n`).
4. Deploy. Set `NEXT_PUBLIC_APP_URL` to your `https://….vercel.app` address and redeploy (QR codes use it).
5. Firebase → **Authentication → Settings → Authorized domains** → add your `….vercel.app` domain.

> Vercel Hobby is for non-commercial use. It's fine for building and demos; move to Pro before you charge a hospital.

### Step 4 · Real WhatsApp with Meta's free test number

1. developers.facebook.com → **Create app** → use case *Connect with customers through WhatsApp* → choose a business portfolio.
2. **WhatsApp → API Setup**: note the **Phone number ID**; add your own phone under *To* (the test number only messages numbers you add).
3. Make a permanent token: business.facebook.com → **Settings → System users** → add an admin system user →
   **Generate token** for your app with `whatsapp_business_messaging` and `whatsapp_business_management`.
4. In Vercel set `WHATSAPP_MODE=live`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`
   (any long random text), and `META_APP_SECRET` (App settings → Basic). Redeploy.
5. **WhatsApp → Configuration → Webhook**: callback URL `https://YOUR-APP.vercel.app/api/webhooks/whatsapp`,
   verify token = your `WHATSAPP_VERIFY_TOKEN` → **Verify and save** → subscribe to **messages**.
6. Message the test number from your phone. It appears in the CareBridge inbox, and the assistant replies.

Keep `META_MODE=simulate` until a hospital runs real lead ads; use the **Simulate Meta lead** button meanwhile.

---

## 3. The WhatsApp patient assistant (Groq)

- **Answers** timings, branch addresses, which department or doctor to see, and fees, **only from the hospital's
  own data** (Admin → Hospital: OPD hours and phone; doctors and branches from the database).
- **Takes appointment requests**: creates a *Requested* appointment in the right department; staff pick the slot
  and confirm. It never confirms a slot itself.
- **Hands over** to staff when unsure, when asked for a person, or when the patient is upset. The chat shows
  *Assistant paused*, and staff reply as usual. **Take over / Turn on** switches it per chat.
- **Never gives medical advice.** Possible emergencies (chest pain, breathlessness, heavy bleeding, etc.) are
  caught by a fixed check **before** any AI call and get a fixed reply: call 108 or go to the nearest
  emergency department, plus the hospital phone. The chat is then paused and flagged for a call.
- Replies in the patient's language (English, Hindi, Telugu or mixed).
- **Privacy**: only the patient's first name and the chat text go to Groq, never the phone number.
- **Models**: `openai/gpt-oss-120b`, switching to `openai/gpt-oss-20b` automatically when the free plan's limit is hit.
  If Groq is down, nothing is sent and the message waits for staff (logged under Admin → Integrations).
- **Without a Groq key** (or in preview) the assistant uses simple keyword replies, so demos still work.
- **Demo tip**: in any chat, use the dashed box *"Demo: type as the patient…"* to show the assistant replying live.

Groq's free plan allows about 100 requests a day: enough for demos, not for a live hospital. For a pilot, add a
card (Developer plan, pay as you go) or switch to OpenAI GPT-5.4 mini.

---

## 4. Free-plan limits to keep in mind

| Service | Free limit | What it means here |
|---|---|---|
| Firestore (Spark) | 50,000 reads, 20,000 writes a day; 1 GB | Plenty for demos and a small pilot. The app is built to be read-light (see below). |
| Firebase Auth | 50,000 monthly active users | Far more than any hospital's staff |
| Vercel Hobby | 1M function calls, 100 GB transfer a month | Fine; non-commercial use only |
| Groq free | ~100 requests a day per model | ~15 demo chats a day |
| WhatsApp test number | Messages up to 5 numbers you add | Your own phones only |

How reads are kept low: reference lists (doctors, branches, campaigns…) are cached for 30 s; open screens
check one tiny "live" document every 8 seconds and only reload when something changed; Firestore
queries never need composite indexes.

---

## 5. Day-to-day

- **Before each hospital meeting**: Admin → *Reset demo data* (keeps logins).
- **Add real staff**: `npm run add-staff -- --email asha@hospital.in --name "Asha R." --role agent --team "Team A"`
  (prints a password set-up link; roles: admin, supervisor, agent, front_desk, marketing).
- **Look at the data**: Firebase console → Firestore Database.
- **One Firebase project per hospital.** It keeps each hospital's patient data fully separate, and the free plan is per project.

## 6. Going live for a real hospital (checklist)

- [ ] Firebase **Blaze** plan (pay as you go) for daily backups (Firestore → Disaster recovery) and higher limits
- [ ] Vercel **Pro** (commercial use)
- [ ] Hospital's own WhatsApp number verified with Meta, message templates approved (`carebridge_ack`, `_callback`, `_confirmation`, `_directions`, `_reminder`)
- [ ] `ALLOW_SIMULATION=false`, `NEXT_PUBLIC_SHOW_DEMO_LOGINS=false`, delete the demo logins
- [ ] Groq Developer plan or OpenAI GPT-5.4 mini for the assistant, with a monthly spending cap
- [ ] Two-factor login for admins (Firebase Authentication → Sign-in method → Multi-factor)
- [ ] Privacy notice and consent wording approved by the hospital (DPDP Act)

## 7. Where things are

```
src/lib/db/store.ts        storage interface (Firestore, or in-memory for preview)
src/lib/db/firestore.ts    firebase-admin setup
src/lib/db/repo.ts         business rules: routing, duplicates, audit trail, slots, conversion, insights
src/lib/db/seed.ts         demo hospital (~50 enquiries)
src/lib/ai/assistant.ts    WhatsApp assistant (Groq) and its safety rules
src/lib/inbound.ts         every inbound WhatsApp message goes through here
src/lib/actions.ts         everything staff can do, with role checks
src/app/api/webhooks/      Meta lead ads and WhatsApp webhooks
firestore.rules            browsers get no direct database access
```
