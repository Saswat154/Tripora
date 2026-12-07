import { exec } from 'child_process';
import { promisify } from 'util';
import crypto from 'crypto';
import request from 'supertest';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DepartureStatus, HoldStatus, TourStatus } from '@prisma/client';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase, prisma } from '../config/database';
import { env } from '../config/env';
import { runSeed } from '../scripts/seed';
import { cleanupExpiredInventoryHolds } from '../jobs/inventoryHoldCleanup.job';

const execAsync = promisify(exec);
let pg: PGlite;
let socketServer: PGLiteSocketServer;
const app = createApp();

describe('Tripora PostgreSQL + Prisma Marketplace End-to-End Integration', () => {
  beforeAll(async () => {
    pg = new PGlite();
    await pg.waitReady;
    socketServer = new PGLiteSocketServer({
      db: pg,
      host: '127.0.0.1',
      port: 0,
      maxConnections: 25,
    });
    await socketServer.start();
    const databaseUrl = `postgresql://postgres:postgres@${socketServer.getServerConn()}/postgres?sslmode=disable`;
    process.env.DATABASE_URL = databaseUrl;

    await execAsync('npx prisma db push --skip-generate', {
      env: { ...process.env, DATABASE_URL: databaseUrl },
    });

    await connectDatabase(databaseUrl);
    await runSeed();
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (socketServer) await socketServer.stop();
    if (pg) await pg.close();
  });

  it('enforces refresh token rotation and detects token reuse', async () => {
    const reg = await request(app).post('/api/v1/auth/register/customer').send({
      name: 'Rohit Verma',
      email: 'rohit.test@tripora.in',
      phone: '+919988776655',
      password: 'Password@123',
    });
    expect(reg.status).toBe(201);
    const firstRefresh = reg.body.data.refreshToken;
    const verifyToken = reg.body.data.verificationTokenForTest;

    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken });
    expect(verifyRes.status).toBe(200);

    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(rotated.status).toBe(200);
    const secondRefresh = rotated.body.data.refreshToken;
    expect(secondRefresh).not.toBe(firstRefresh);

    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(replay.status).toBe(401);

    const afterReuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: secondRefresh });
    expect(afterReuse.status).toBe(401);
  });

  it('serves both internal and external vendor tours in unified public catalog & blocks cross-vendor IDOR', async () => {
    const pubTours = await request(app).get('/api/v1/tours/public');
    expect(pubTours.status).toBe(200);
    const vendorFlags = pubTours.body.data.map(
      (t: { vendorId: { isInternal: boolean } }) => t.vendorId.isInternal
    );
    expect(vendorFlags).toContain(true);
    expect(vendorFlags).toContain(false);

    const himalayanLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'vendor@himalayan.in',
      password: 'Tripora@2026',
    });
    const himalayanToken = himalayanLogin.body.data.accessToken;

    const malabarVendor = await prisma.vendor.findUnique({ where: { slug: 'malabar-escapes' } });
    const malabarTour = await prisma.tour.findFirst({ where: { vendorId: malabarVendor!.id } });

    const idorAttempt = await request(app)
      .patch(`/api/v1/tours/${malabarTour!.id}`)
      .set('Authorization', `Bearer ${himalayanToken}`)
      .send({ title: 'Hacked Title' });
    expect(idorAttempt.status).toBe(403);
  });

  it('prevents double-booking under simultaneous requests and honors idempotency keys', async () => {
    const customerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'traveler@tripora.in',
      password: 'Tripora@2026',
    });
    const token = customerLogin.body.data.accessToken;

    const tour = await prisma.tour.findFirst({
      where: {
        slug: 'ladakh-trans-himalayan-overland-expedition',
        status: TourStatus.PUBLISHED,
      },
    });
    expect(tour).toBeTruthy();

    const departure = await prisma.tourDeparture.create({
      data: {
        tourId: tour!.id,
        vendorId: tour!.vendorId,
        startDate: new Date(Date.now() + 30 * 86400 * 1000),
        endDate: new Date(Date.now() + 36 * 86400 * 1000),
        totalCapacity: 4,
        confirmedSeats: 0,
        heldSeats: 0,
        adultPricePaise: tour!.adultPricePaise,
        childPricePaise: tour!.childPricePaise,
        status: DepartureStatus.OPEN,
        bookingCutoff: new Date(Date.now() + 28 * 86400 * 1000),
      },
    });

    const buildPayload = (key: string) => ({
      tourId: tour!.id,
      departureId: departure.id,
      adultsCount: 3,
      childrenCount: 0,
      leadContact: { name: 'Ananya', email: 'traveler@tripora.in', phone: '+919900112233' },
      travelers: [
        { fullName: 'Traveler One', age: 29, gender: 'FEMALE' },
        { fullName: 'Traveler Two', age: 30, gender: 'MALE' },
        { fullName: 'Traveler Three', age: 27, gender: 'FEMALE' },
      ],
      selectedAddOnIds: [],
      acceptTerms: true,
      idempotencyKey: key,
    });

    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send(buildPayload('concurrent-key-a')),
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send(buildPayload('concurrent-key-b')),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winningBooking = resA.status === 201 ? resA.body.data : resB.body.data;
    const winningKey = resA.status === 201 ? 'concurrent-key-a' : 'concurrent-key-b';

    const replayRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send(buildPayload(winningKey));
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.id).toBe(winningBooking.id);

    const depAfter = await prisma.tourDeparture.findUnique({ where: { id: departure.id } });
    expect(depAfter!.heldSeats).toBe(3);
    expect(depAfter!.confirmedSeats).toBe(0);
  });

  it('verifies Razorpay webhook idempotently, preserves booking price snapshots, and processes refund + payout rules', async () => {
    const customerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'traveler@tripora.in',
      password: 'Tripora@2026',
    });
    const customerToken = customerLogin.body.data.accessToken;

    const tour = await prisma.tour.findUnique({
      where: { slug: 'ladakh-trans-himalayan-overland-expedition' },
    });
    const departure = await prisma.tourDeparture.findFirst({
      where: { tourId: tour!.id, totalCapacity: 4 },
    });

    const activeBooking = await prisma.booking.findFirst({
      where: { departureId: departure!.id, bookingStatus: 'PENDING' },
    });
    expect(activeBooking).toBeTruthy();

    const orderRes = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId: activeBooking!.id });
    expect(orderRes.status).toBe(201);
    const { razorpayOrderId } = orderRes.body.data;

    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_test_998877',
            order_id: razorpayOrderId,
            method: 'upi',
          },
        },
      },
    });
    const webhookSig = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(webhookBody)
      .digest('hex');

    const badSigRes = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'bad_sig')
      .send(webhookBody);
    expect(badSigRes.status).toBe(401);

    const goodWebhook = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', webhookSig)
      .set('x-razorpay-event-id', 'evt_unique_1001')
      .send(webhookBody);
    expect(goodWebhook.status).toBe(200);
    expect(goodWebhook.body.data.deduplicated).toBe(false);

    const dupWebhook = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', webhookSig)
      .set('x-razorpay-event-id', 'evt_unique_1001')
      .send(webhookBody);
    expect(dupWebhook.status).toBe(200);
    expect(dupWebhook.body.data.deduplicated).toBe(true);

    const confirmedDep = await prisma.tourDeparture.findUnique({ where: { id: departure!.id } });
    expect(confirmedDep!.confirmedSeats).toBe(3);
    expect(confirmedDep!.heldSeats).toBe(0);

    const ledgerEntries = await prisma.commissionLedger.findMany({
      where: { bookingId: activeBooking!.id },
    });
    expect(ledgerEntries).toHaveLength(2);

    const originalTotal = activeBooking!.totalAmountPaise;
    await prisma.tour.update({
      where: { id: tour!.id },
      data: { adultPricePaise: 9999900 },
    });
    const bookingAfterTourEdit = await prisma.booking.findUnique({
      where: { id: activeBooking!.id },
    });
    expect(bookingAfterTourEdit!.totalAmountPaise).toBe(originalTotal);

    const docRes = await request(app)
      .get(`/api/v1/bookings/${activeBooking!.id}/document`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(docRes.status).toBe(200);
    expect(docRes.body.data.bookingReference).toBe(activeBooking!.bookingReference);

    const vendorLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'vendor@himalayan.in',
      password: 'Tripora@2026',
    });
    const vendorToken = vendorLogin.body.data.accessToken;

    const payoutReq = await request(app)
      .post('/api/v1/payouts/vendor/request')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ amountPaise: 500000 });
    expect(payoutReq.status).toBe(201);
    const payoutId = payoutReq.body.data.id;

    const opsLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'ops@tripora.in',
      password: 'Tripora@2026',
    });
    const forbiddenPayout = await request(app)
      .patch(`/api/v1/payouts/${payoutId}/process`)
      .set('Authorization', `Bearer ${opsLogin.body.data.accessToken}`)
      .send({ status: 'COMPLETED', providerPayoutId: 'utr_123' });
    expect(forbiddenPayout.status).toBe(403);

    const superLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@tripora.in',
      password: 'Tripora@2026',
    });
    const superToken = superLogin.body.data.accessToken;

    const missingProvider = await request(app)
      .patch(`/api/v1/payouts/${payoutId}/process`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'COMPLETED' });
    expect(missingProvider.status).toBe(400);

    const completedPayout = await request(app)
      .patch(`/api/v1/payouts/${payoutId}/process`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'COMPLETED', providerPayoutId: 'utr_rzpx_882211' });
    expect(completedPayout.status).toBe(200);
    expect(completedPayout.body.data.status).toBe('COMPLETED');
  });

  it('explicitly releases expired inventory holds via background cleanup worker', async () => {
    const customerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'traveler@tripora.in',
      password: 'Tripora@2026',
    });
    const customerToken = customerLogin.body.data.accessToken;

    const tour = await prisma.tour.findUnique({
      where: { slug: 'royal-rajasthan-heritage-lake-palaces' },
    });
    const departure = await prisma.tourDeparture.create({
      data: {
        tourId: tour!.id,
        vendorId: tour!.vendorId,
        startDate: new Date(Date.now() + 45 * 86400 * 1000),
        endDate: new Date(Date.now() + 50 * 86400 * 1000),
        totalCapacity: 5,
        confirmedSeats: 0,
        heldSeats: 0,
        adultPricePaise: tour!.adultPricePaise,
        childPricePaise: tour!.childPricePaise,
        status: DepartureStatus.OPEN,
        bookingCutoff: new Date(Date.now() + 43 * 86400 * 1000),
      },
    });

    const bRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        tourId: tour!.id,
        departureId: departure.id,
        adultsCount: 2,
        childrenCount: 0,
        leadContact: { name: 'Ananya', email: 'traveler@tripora.in', phone: '+919900112233' },
        travelers: [
          { fullName: 'A1', age: 30, gender: 'FEMALE' },
          { fullName: 'A2', age: 31, gender: 'MALE' },
        ],
        selectedAddOnIds: [],
        acceptTerms: true,
        idempotencyKey: 'expiry-worker-test-key',
      });
    expect(bRes.status).toBe(201);
    const bookingId = bRes.body.data.id;

    await prisma.inventoryHold.update({
      where: { bookingId },
      data: { expiresAt: new Date(Date.now() - 60000) },
    });

    const releasedCount = await cleanupExpiredInventoryHolds();
    expect(releasedCount).toBe(1);

    const depAfter = await prisma.tourDeparture.findUnique({ where: { id: departure.id } });
    expect(depAfter!.heldSeats).toBe(0);

    const holdAfter = await prisma.inventoryHold.findUnique({ where: { bookingId } });
    expect(holdAfter!.status).toBe(HoldStatus.EXPIRED);

    const bookingAfter = await prisma.booking.findUnique({ where: { id: bookingId } });
    expect(bookingAfter!.bookingStatus).toBe('FAILED');
  });
});
