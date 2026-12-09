import { describe, expect, it } from 'vitest';
import healthHandler, { type ApiRequest, type ApiResponse } from '../../../api/health';
import satellitesHandler from '../../../api/satellites';
import passesHandler from '../../../api/passes';

function mockReq(method: string, query: Record<string, string> = {}): ApiRequest {
  return { method, query } as unknown as ApiRequest;
}

function mockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    setHeader: (k: string, v: string) => { headers[k] = v; },
    status: (code: number) => { statusCode = code; return res; },
    json: (data: unknown) => { body = data; },
  } as unknown as ApiResponse;
  return { res, getStatus: () => statusCode, getBody: () => body as Record<string, unknown>, headers };
}

describe('Serverless API Handlers', () => {
  it('GET /api/health returns catalog counts and security headers', () => {
    const m = mockRes();
    healthHandler(mockReq('GET'), m.res);
    expect(m.getStatus()).toBe(200);
    expect(m.getBody().status).toBe('ok');
    expect(m.getBody().catalogCount).toBeGreaterThanOrEqual(137);
    expect(m.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(m.headers['X-Frame-Options']).toBe('DENY');
  });

  it('POST /api/health returns 405 Method Not Allowed', () => {
    const m = mockRes();
    healthHandler(mockReq('POST'), m.res);
    expect(m.getStatus()).toBe(405);
  });

  it('GET /api/satellites filters by query and validates parameters', () => {
    const ok = mockRes();
    satellitesHandler(mockReq('GET', { q: 'ASTROSAT', limit: '10' }), ok.res);
    expect(ok.getStatus()).toBe(200);
    expect((ok.getBody().items as unknown[]).length).toBe(1);

    const badOrbit = mockRes();
    satellitesHandler(mockReq('GET', { orbit: 'INVALID' }), badOrbit.res);
    expect(badOrbit.getStatus()).toBe(400);

    const badLimit = mockRes();
    satellitesHandler(mockReq('GET', { limit: '999' }), badLimit.res);
    expect(badLimit.getStatus()).toBe(400);
  });

  it('GET /api/passes computes passes for ASTROSAT and rejects invalid inputs', () => {
    const ok = mockRes();
    passesHandler(mockReq('GET', { noradId: '40930', hours: '48' }), ok.res);
    expect(ok.getStatus()).toBe(200);
    expect((ok.getBody().passes as unknown[]).length).toBeGreaterThan(0);

    const missing = mockRes();
    passesHandler(mockReq('GET', { noradId: '99999999' }), missing.res);
    expect(missing.getStatus()).toBe(404);

    const badLat = mockRes();
    passesHandler(mockReq('GET', { noradId: '40930', lat: '200' }), badLat.res);
    expect(badLat.getStatus()).toBe(400);
  });
});
