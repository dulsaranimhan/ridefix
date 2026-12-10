import express from 'express';
import request from 'supertest';
import { actingUserId, requireRole } from './acting-user';
import { createServiceApp } from './create-app';
import type { CurrentUser } from './current-user';

const USER_ID = '950e8400-e29b-41d4-a716-446655440000';
const OTHER_ID = '850e8400-e29b-41d4-a716-446655440000';

function buildApp(user?: CurrentUser) {
  return createServiceApp({ name: 'test' }, (app) => {
    app.use((req, _res, next) => {
      if (user) req.user = user;
      next();
    });
    app.post('/act', express.json(), (req, res) => {
      res.json({
        id: actingUserId(req, 'driver', req.body?.driverId, 'driverId', 'invalid_driver_id'),
      });
    });
    app.get('/providers-only', (req, res) => {
      requireRole(req, 'provider', 'admin');
      res.json({ ok: true });
    });
  });
}

describe('actingUserId', () => {
  it('uses the token user when no ID is sent', async () => {
    const res = await request(buildApp({ id: USER_ID, role: 'driver' }))
      .post('/act')
      .send({});
    expect(res.body).toEqual({ id: USER_ID });
  });

  it('accepts a sent ID that matches the token user', async () => {
    const res = await request(buildApp({ id: USER_ID, role: 'driver' }))
      .post('/act')
      .send({ driverId: USER_ID });
    expect(res.body).toEqual({ id: USER_ID });
  });

  it('refuses a sent ID that belongs to someone else', async () => {
    const res = await request(buildApp({ id: USER_ID, role: 'driver' }))
      .post('/act')
      .send({ driverId: OTHER_ID });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('user_mismatch');
  });

  it('refuses a user with the wrong role', async () => {
    const res = await request(buildApp({ id: USER_ID, role: 'provider' }))
      .post('/act')
      .send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden_role');
  });

  it('falls back to the sent ID when there is no user (transition)', async () => {
    const res = await request(buildApp()).post('/act').send({ driverId: OTHER_ID });
    expect(res.body).toEqual({ id: OTHER_ID });
  });

  it('needs a valid sent ID when there is no user', async () => {
    const res = await request(buildApp()).post('/act').send({ driverId: 'nope' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_driver_id');
  });
});

describe('requireRole', () => {
  it('allows a listed role', async () => {
    const res = await request(buildApp({ id: USER_ID, role: 'admin' })).get('/providers-only');
    expect(res.status).toBe(200);
  });

  it('refuses another role', async () => {
    const res = await request(buildApp({ id: USER_ID, role: 'driver' })).get('/providers-only');
    expect(res.status).toBe(403);
  });
});
