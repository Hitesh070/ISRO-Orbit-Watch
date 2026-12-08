import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ApiRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

export type ApiResponse = ServerResponse & {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

export function setSecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

export function loadCatalog(): Record<string, unknown>[] {
  const candidates = [
    path.resolve(process.cwd(), 'frontend', 'public', 'data', 'isro-objects.json'),
    path.resolve(process.cwd(), 'public', 'data', 'isro-objects.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, unknown>[];
    }
  }
  return [];
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  setSecurityHeaders(res);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const catalog = loadCatalog();
    const inOrbit = catalog.filter((o) => o.inOrbit === true).length;
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    return res.status(200).json({
      status: 'ok',
      service: 'isro-orbit-watch',
      timestampUtc: new Date().toISOString(),
      catalogCount: catalog.length,
      inOrbitCount: inOrbit,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to read catalog status' });
  }
}
