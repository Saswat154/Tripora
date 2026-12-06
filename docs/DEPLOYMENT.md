# Deployment & Free-Tier Production Limits

## Recommended Initial Deployment Stack

1. **Source Control**: GitHub monorepo (`tripora/`).
2. **Backend API Hosting**: Render Web Service (`backend/`), Node 20+, build `npm install && npm run build`, start `npm start`.
3. **Frontend Hosting**: Render Web Service (`frontend/`) or Vercel, build `npm install && npm run build`, start `npm start`.
4. **Database**: MongoDB Atlas M0 (Free Tier, Replica Set enabled by default — supports multi-document ACID transactions).
5. **Media Storage**: Cloudinary Free Tier.
6. **Email**: Resend Free Tier.
7. **Payments**: Razorpay Test Mode first, then Live Mode after KYC.

## Free-Tier Limitations & Commercial Upgrade Requirements

> **Important:** Free tiers are strictly for development, staging, and initial validation. Do **not** launch commercial production traffic on free tiers.

| Service | Free-Tier Limitation | Commercial Production Upgrade Required |
| --- | --- | --- |
| **Render Free Web Service** | Spins down after 15 min of inactivity (cold starts of 30–60s break Razorpay webhooks and inventory hold timers), 512 MB RAM, limited bandwidth, background workers sleep. | Upgrade to Render Starter/Standard (always-on) for API + dedicated Background Worker for `inventoryHoldCleanup` & notifications, or deploy on AWS ECS / Fly.io. |
| **MongoDB Atlas M0** | 512 MB storage, shared CPU/RAM, max 500 connections, no automated point-in-time recovery backups, throttled IOPS under concurrent booking load. | Upgrade to **M10+ Dedicated Cluster** with automated continuous backups, VPC peering, and connection pooling. |
| **Cloudinary Free** | 25 monthly credits (storage + transformations + bandwidth). High-res tour galleries quickly exhaust bandwidth credits. | Upgrade to **Cloudinary Plus/Advanced** and enable signed upload presets + responsive `f_auto,q_auto` delivery. |
| **Resend Free** | 100 emails/day, 3,000 emails/month, single domain limit. | Upgrade to **Resend Pro** with verified SPF/DKIM/DMARC domain for booking confirmations and OTP/reset emails. |
| **Razorpay Test Mode** | Simulated payments only; no real settlement or Route/X payouts. | Complete business KYC, switch to Live API keys, configure webhook secret on HTTPS endpoint, and enable Razorpay Route/X for automated vendor payouts. |

## Environment Variables Checklist

### Backend (`backend/.env`)
- `NODE_ENV`, `PORT`, `MONGODB_URI`, `CORS_ORIGIN`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_DAYS`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `RESEND_API_KEY`, `EMAIL_FROM`, `FRONTEND_URL`
- `DEFAULT_COMMISSION_BPS` (e.g. `1000` = 10.00%), `HOLD_DURATION_MINUTES` (e.g. `15`)

### Frontend (`frontend/.env.local`)
- `NEXT_PUBLIC_API_URL` (e.g. `http://localhost:5000/api/v1`)
- `NEXT_PUBLIC_RAZORPAY_KEY_ID`
- `NEXT_PUBLIC_APP_NAME=Tripora`
