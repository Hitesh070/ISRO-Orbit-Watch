import type { IsroObject, OmmRecord } from './types';
import { classifyOrbit } from './orbit';

export interface GroundStation {
  id: string;
  name: string;
  city: string;
  latitude: number;
  longitude: number;
  altitudeM: number;
  role: string;
}

export const INDIA_GROUND_STATIONS: GroundStation[] = [
  { id: 'sdsc', name: 'SDSC-SHAR', city: 'Sriharikota, AP', latitude: 13.7199, longitude: 80.2304, altitudeM: 12, role: 'Primary ISRO Orbital Launchport' },
  { id: 'istrac-blr', name: 'ISTRAC HQ', city: 'Bengaluru, KA', latitude: 13.0358, longitude: 77.5150, altitudeM: 920, role: 'Telemetry, Tracking & Command Network' },
  { id: 'nrsc-hyd', name: 'NRSC Shadnagar', city: 'Hyderabad, TS', latitude: 17.0289, longitude: 78.1870, altitudeM: 540, role: 'Earth Observation Downlink Station' },
  { id: 'istrac-lko', name: 'ISTRAC Lucknow', city: 'Lucknow, UP', latitude: 26.9124, longitude: 80.9462, altitudeM: 123, role: 'Northern Ground Tracking Node' },
  { id: 'kula', name: 'Kulasekharapatnam', city: 'Thoothukudi, TN', latitude: 8.3958, longitude: 78.0494, altitudeM: 8, role: 'SSLV & Polar Launch Complex' },
  { id: 'port-blair', name: 'ISTRAC Port Blair', city: 'Andaman & Nicobar', latitude: 11.6234, longitude: 92.7265, altitudeM: 16, role: 'Downrange Launch Telemetry' },
];

export interface IsroMilestone {
  monthDay: string; // MM-DD
  year: number;
  title: string;
  detail: string;
}

export const ISRO_MILESTONES: IsroMilestone[] = [
  { monthDay: '04-19', year: 1975, title: 'Aryabhata', detail: 'India launched its first spacecraft Aryabhata (360 kg).' },
  { monthDay: '07-18', year: 1980, title: 'SLV-3 E2 / Rohini RS-1', detail: 'India achieved indigenous orbital launch capability from Sriharikota.' },
  { monthDay: '09-20', year: 1993, title: 'PSLV-D1', detail: 'Maiden flight of India’s workhorse Polar Satellite Launch Vehicle.' },
  { monthDay: '10-22', year: 2008, title: 'Chandrayaan-1', detail: 'PSLV-C11 launched India’s first lunar orbiter, confirming lunar water ice.' },
  { monthDay: '11-05', year: 2013, title: 'Mangalyaan (MOM)', detail: 'PSLV-C25 launched India’s Mars Orbiter Mission on a 300-day interplanetary cruise.' },
  { monthDay: '09-28', year: 2015, title: 'AstroSat', detail: 'ISRO launched India’s first dedicated multi-wavelength space observatory.' },
  { monthDay: '02-15', year: 2017, title: 'PSLV-C37 (104 Satellites)', detail: 'Cartosat-2D led a record 104-spacecraft single-rocket orbital deployment.' },
  { monthDay: '07-14', year: 2023, title: 'Chandrayaan-3', detail: 'LVM3-M4 launched India’s historic lunar south-pole lander Vikram and rover Pragyan.' },
  { monthDay: '09-02', year: 2023, title: 'Aditya-L1', detail: 'PSLV-C57 launched India’s first solar observatory toward Sun-Earth L1.' },
  { monthDay: '01-01', year: 2024, title: 'XPoSat', detail: 'PSLV-C58 placed India’s X-ray polarimetry mission into low-Earth orbit.' },
  { monthDay: '12-05', year: 2024, title: 'PSLV-C59 / PROBA-3', detail: 'NSIL/ISRO commercial precision formation-flying mission lifted off from SDSC.' },
  { monthDay: '12-30', year: 2024, title: 'SpaDeX (PSLV-C60)', detail: 'ISRO launched twin chaser and target satellites for autonomous orbital docking.' },
];

export function pickMilestoneForDate(date: Date): IsroMilestone {
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const key = `${mm}-${dd}`;
  const exact = ISRO_MILESTONES.find((m) => m.monthDay === key);
  if (exact) return exact;
  const idx = (date.getUTCMonth() * 31 + date.getUTCDate()) % ISRO_MILESTONES.length;
  return ISRO_MILESTONES[idx];
}

export function pickSatelliteOfTheDay(objects: IsroObject[], date: Date): IsroObject | null {
  const candidates = objects.filter((o) => o.inOrbit && o.objectType === 'PAY');
  if (!candidates.length) return null;
  const daySeed = Math.floor(date.getTime() / 86_400_000);
  return candidates[daySeed % candidates.length];
}

function inferPurpose(name: string): string {
  const n = name.toUpperCase();
  if (n.includes('IRNSS') || n.includes('NVS-')) return 'Navigation';
  if (n.includes('INSAT') || n.includes('GSAT') || n.includes('CMS-')) return 'Communications';
  if (n.includes('CARTOSAT') || n.includes('RESOURCESAT') || n.includes('OCEANSAT') || n.includes('RISAT') || n.includes('EOS-') || n.includes('SARAL') || n.includes('SCATSAT') || n.includes('NISAR')) {
    return 'Earth Observation';
  }
  if (n.includes('ADITYA') || n.includes('ASTROSAT') || n.includes('CHANDRAYAAN') || n.includes('XPOSAT')) return 'Space Science';
  return 'Technology & Other';
}

export async function detectCurrentLocation(): Promise<{ lat: number; lon: number; altM: number; label: string }> {
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 5000,
          maximumAge: 300_000,
        });
      });
      return {
        lat: Number(pos.coords.latitude.toFixed(4)),
        lon: Number(pos.coords.longitude.toFixed(4)),
        altM: Math.round(pos.coords.altitude ?? 100),
        label: 'Current Location',
      };
    } catch {
      // Fall back to approximate IP geolocation when browser/OS location is blocked or unavailable
    }
  }

  const endpoints: { url: string; parse: (d: Record<string, unknown>) => { lat: number; lon: number; label: string } | null }[] = [
    {
      url: 'https://get.geojs.io/v1/ip/geo.json',
      parse: (d) => {
        const lat = Number(d.latitude);
        const lon = Number(d.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const city = typeof d.city === 'string' ? d.city : '';
        const region = typeof d.region === 'string' ? d.region : '';
        return { lat, lon, label: city ? `${city}${region ? `, ${region}` : ''} (IP)` : 'Current Location (IP)' };
      },
    },
    {
      url: 'https://ipapi.co/json/',
      parse: (d) => {
        const lat = Number(d.latitude);
        const lon = Number(d.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const city = typeof d.city === 'string' ? d.city : '';
        const region = typeof d.region_code === 'string' ? d.region_code : '';
        return { lat, lon, label: city ? `${city}${region ? `, ${region}` : ''} (IP)` : 'Current Location (IP)' };
      },
    },
    {
      url: 'https://ipwho.is/',
      parse: (d) => {
        if (d.success === false) return null;
        const lat = Number(d.latitude);
        const lon = Number(d.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const city = typeof d.city === 'string' ? d.city : '';
        const region = typeof d.region_code === 'string' ? d.region_code : '';
        return { lat, lon, label: city ? `${city}${region ? `, ${region}` : ''} (IP)` : 'Current Location (IP)' };
      },
    },
  ];

  for (const ep of endpoints) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(ep.url, { signal: controller.signal });
      if (res.ok) {
        const data = (await res.json()) as Record<string, unknown>;
        const parsed = ep.parse(data);
        if (parsed) {
          return {
            lat: Number(parsed.lat.toFixed(4)),
            lon: Number(parsed.lon.toFixed(4)),
            altM: 100,
            label: parsed.label,
          };
        }
      }
    } catch {
      // Try next IP geolocation provider
    } finally {
      window.clearTimeout(timer);
    }
  }
  throw new Error('Location unavailable');
}

export function convertLegacyOmmToIsroObject(rec: OmmRecord): IsroObject {
  const motion = Number(rec.MEAN_MOTION);
  const periodMin = motion > 0 ? Math.round((1440 / motion) * 10) / 10 : null;
  return {
    id: `NORAD-${rec.NORAD_CAT_ID}`,
    noradId: Number(rec.NORAD_CAT_ID),
    cosparId: rec.OBJECT_ID || null,
    name: rec.OBJECT_NAME,
    owner: rec.OWNER || 'ISRO',
    objectType: (rec.OBJECT_TYPE === 'R/B' || rec.OBJECT_TYPE === 'DEB' ? rec.OBJECT_TYPE : 'PAY'),
    purpose: inferPurpose(rec.OBJECT_NAME),
    orbitClass: classifyOrbit(rec),
    rocket: 'ISRO Launch Vehicle',
    vehicleFamily: 'PSLV',
    launchSite: 'Satish Dhawan Space Centre, Sriharikota',
    launchDate: rec.LAUNCH_DATE ? String(rec.LAUNCH_DATE).slice(0, 10) : null,
    decayDate: null,
    status: 'In orbit',
    inOrbit: true,
    massKg: null,
    size: null,
    spanM: null,
    perigeeKm: null,
    apogeeKm: null,
    inclinationDeg: Number(rec.INCLINATION),
    periodMin,
    omm: rec,
  };
}
