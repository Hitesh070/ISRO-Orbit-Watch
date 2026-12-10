import { loadCatalog, setSecurityHeaders, type ApiRequest, type ApiResponse } from './health.js';

const VALID_ORBITS = new Set(['LEO', 'MEO', 'GEO', 'HEO']);

function firstParam(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  setSecurityHeaders(res);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const q = (firstParam(req.query?.q) ?? '').trim().toLowerCase().slice(0, 80);
  const orbit = firstParam(req.query?.orbit)?.toUpperCase();
  const inOrbitParam = firstParam(req.query?.inOrbit);
  const limitRaw = Number(firstParam(req.query?.limit) ?? '50');
  const offsetRaw = Number(firstParam(req.query?.offset) ?? '0');

  if (orbit && !VALID_ORBITS.has(orbit)) {
    return res.status(400).json({ error: 'Invalid orbit filter. Expected LEO, MEO, GEO, or HEO.' });
  }
  if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 200) {
    return res.status(400).json({ error: 'Invalid limit. Expected integer between 1 and 200.' });
  }
  if (!Number.isInteger(offsetRaw) || offsetRaw < 0) {
    return res.status(400).json({ error: 'Invalid offset. Expected non-negative integer.' });
  }

  try {
    let items = loadCatalog();
    if (orbit) items = items.filter((o) => o.orbitClass === orbit);
    if (inOrbitParam === 'true') items = items.filter((o) => o.inOrbit === true);
    if (inOrbitParam === 'false') items = items.filter((o) => o.inOrbit === false);
    if (q) {
      items = items.filter((o) => {
        const name = String(o.name ?? '').toLowerCase();
        const norad = String(o.noradId ?? '');
        const cospar = String(o.cosparId ?? '').toLowerCase();
        return name.includes(q) || norad.includes(q) || cospar.includes(q);
      });
    }

    const total = items.length;
    const paged = items.slice(offsetRaw, offsetRaw + limitRaw).map(({ omm: _omm, ...rest }) => rest);

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ total, limit: limitRaw, offset: offsetRaw, items: paged });
  } catch {
    return res.status(500).json({ error: 'Failed to query satellite catalog' });
  }
}
