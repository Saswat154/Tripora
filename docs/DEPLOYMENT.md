# Deployment & Free-Tier Production Limits (Render + PostgreSQL)

## Recommended Initial Deployment Stack

1. **Source Control**: GitHub monorepo (`tripora/`).
2. **Database**: Render Managed PostgreSQL (`tripora-db`, free tier) or Neon / Supabase PostgreSQL (`DATABASE_URL`).
3. **Backend API Hosting**: Render Web Service (`rootDir: backend`), build `npm install --include=dev && npm run build`, start `npm start` (runs `prisma db push --skip-generate && node dist/server.js`).
4. **Frontend Hosting**: Render Web Service (`rootDir: frontend`), build `npm install --include=dev && npm run build`, start `npm start`.
5. **Media & Email & Payments**: Cloudinary Free Tier, Resend Free Tier, Razorpay Test Mode first.

## Free-Tier Limitations & Commercial Upgrade Requirements

> **Important:** Free tiers are strictly for development, staging, and initial validation. Do **not** launch commercial production traffic on free tiers.

| Service | Free-Tier Limitation | Commercial Production Upgrade Required |
| --- | --- | --- |
| **Render Free Web Service** | Spins down after 15 min of inactivity (cold starts of 30–60s break Razorpay webhooks and pause the hold cleanup interval), 512 MB RAM. | Upgrade to Render **Starter/Standard** (always-on) for API + dedicated background worker. |
| **Render Free PostgreSQL** | 1 GB storage, expires after 30 days on Render Free PostgreSQL unless upgraded, no automated backups or high connection limits. | Upgrade to Render **Basic/Pro PostgreSQL** (or Neon/RDS) with automated PITR backups and connection pooling (PgBouncer). |
| **Cloudinary Free** | 25 monthly credits (storage + transformations + bandwidth). | Upgrade to **Cloudinary Plus/Advanced** with `f_auto,q_auto` delivery. |
| **Resend Free** | 100 emails/day, 3,000 emails/month, single domain limit. | Upgrade to **Resend Pro** with verified SPF/DKIM/DMARC domain. |
| **Razorpay Test Mode** | Simulated payments only. | Complete business KYC, switch to Live keys, configure HTTPS webhook, and enable Razorpay Route/X for automated payouts. |

## Environment Variables Checklist

### Backend (`backend/.env` or Render `tripora-api`)
- `NODE_ENV=production`, `PORT`, `DATABASE_URL`, `CORS_ORIGIN`, `FRONTEND_URL`, `COOKIE_SECURE=true`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `RESEND_API_KEY`, `EMAIL_FROM`

### Frontend (`frontend/.env.local` or Render `tripora-web`)
- `NEXT_PUBLIC_API_URL` (e.g. `https://tripora-api.onrender.com/api/v1`)
- `NEXT_PUBLIC_RAZORPAY_KEY_ID`
- `NEXT_PUBLIC_APP_NAME=Tripora`
