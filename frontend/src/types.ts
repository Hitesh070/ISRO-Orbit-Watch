export interface OmmRecord {
  OBJECT_ID: string;
  NORAD_CAT_ID: number;
  OBJECT_NAME: string;
  OWNER: string;
  OBJECT_TYPE: string;
  EPOCH: string;
  MEAN_MOTION: number;
  ECCENTRICITY: number;
  INCLINATION: number;
  RA_OF_ASC_NODE: number;
  ARG_OF_PERICENTER: number;
  MEAN_ANOMALY: number;
  MEAN_MOTION_DOT?: number;
  MEAN_MOTION_DDOT?: number;
  BSTAR?: number;
  EPHEMERIS_TYPE?: 0 | '0';
  CLASSIFICATION_TYPE?: 'U' | 'C';
  ELEMENT_SET_NO?: number;
  REV_AT_EPOCH?: number;
  LAUNCH_DATE?: string;
  [key: string]: string | number | undefined;
}

export interface CatalogManifest {
  source: string;
  fetch_time_utc: string;
  satcat_time_utc: string;
  total_objects: number;
  stale_after_hours: number;
  min_element_epoch_utc: string;
  max_element_epoch_utc: string;
}

export type OrbitClass = 'LEO' | 'MEO' | 'GEO' | 'HEO';
export type ObjectKind = 'PAY' | 'R/B' | 'DEB';
export type ColorMode = 'orbit' | 'purpose' | 'vehicle' | 'decade';
export type AppRoute = '/' | '/dashboard' | '/recap' | '/sats';
export type SubView = 'earth' | 'deepspace' | 'sky';

export interface IsroObject {
  id: string;
  noradId: number | null;
  cosparId: string | null;
  name: string;
  owner: string;
  objectType: ObjectKind;
  purpose: string;
  orbitClass: OrbitClass;
  rocket: string;
  vehicleFamily: string;
  launchSite: string;
  launchDate: string | null;
  decayDate: string | null;
  status: string;
  inOrbit: boolean;
  massKg: number | null;
  size: string | null;
  spanM: number | null;
  perigeeKm: number | null;
  apogeeKm: number | null;
  inclinationDeg: number | null;
  periodMin: number | null;
  omm: OmmRecord | null;
}

export interface IsroMeta {
  source: string;
  fetch_time_utc: string;
  in_orbit: number;
  payloads_in_orbit: number;
  launched_to_date: number;
  total_mass_in_orbit_kg: number;
}

export interface RecapEntry {
  id: string;
  noradId: number | null;
  name: string;
  objectType: string;
  purpose?: string;
  rocket: string;
  launchDate: string | null;
  decayDate?: string | null;
  orbitClass?: string;
  status: string;
}

export interface UpcomingLaunch {
  id: string;
  name: string;
  net: string;
  status: string;
  provider: string;
  rocket: string;
  mission: string;
  orbit: string;
  padName: string;
  location: string;
  url: string;
}

export interface IsroRecap {
  fetch_time_utc: string;
  recentLaunches: RecapEntry[];
  recentDecays: RecapEntry[];
  upcomingLaunches: UpcomingLaunch[];
}

export interface SatellitePosition {
  record: OmmRecord;
  latitude: number;
  longitude: number;
  altitudeKm: number;
  speedKmS: number;
  ageHours: number;
  staleElements: boolean;
}

export interface OverheadObject {
  obj: IsroObject;
  elevationDeg: number;
  azimuthDeg: number;
  rangeKm: number;
  altitudeKm: number;
}

export interface DisplayOptions {
  showOrbitLines: boolean;
  showSunMoon: boolean;
  showStations: boolean;
  showNightLights: boolean;
}
