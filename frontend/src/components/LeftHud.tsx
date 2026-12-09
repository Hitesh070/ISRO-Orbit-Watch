import { useMemo, useState } from 'react';
import { ArrowUpRight, Bell, BellRing, ChevronDown, ChevronUp, Crosshair, GitCompareArrows, History, LocateFixed, Search, Sparkles, Star, X } from 'lucide-react';
import { detectCurrentLocation, INDIA_GROUND_STATIONS, pickMilestoneForDate, pickSatelliteOfTheDay } from '../isroData';
import { missionProfile } from '../missionProfiles';
import { computeDistanceKm, computeFootprintRadiusKm, type ConjunctionPair, type PassPrediction } from '../orbit';
import type { IsroObject, OverheadObject, SatellitePosition } from '../types';

interface CompareEntry {
  obj: IsroObject;
  pos: SatellitePosition | null;
}

interface Props {
  objects: IsroObject[];
  query: string;
  onQueryChange: (q: string) => void;
  selectedObj: IsroObject | null;
  selectedPos: SatellitePosition | null;
  upcomingPasses: PassPrediction[];
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  alertNoradIds: Set<number>;
  onTogglePassAlert: (noradId: number) => void;
  compareEntries: CompareEntry[];
  closeApproaches: ConjunctionPair[];
  onComparePair: (idA: number, idB: number) => void;
  onToggleCompare: (noradId: number) => void;
  onClearCompare: () => void;
  onSelectObject: (obj: IsroObject) => void;
  onClearSelection: () => void;
  observer: { lat: number; lon: number; altM: number; label: string };
  onObserverChange: (next: { lat: number; lon: number; altM: number; label: string }) => void;
  overhead: OverheadObject[];
  simTime: Date;
}

export default function LeftHud({
  objects,
  query,
  onQueryChange,
  selectedObj,
  selectedPos,
  upcomingPasses,
  favorites,
  onToggleFavorite,
  alertNoradIds,
  onTogglePassAlert,
  compareEntries,
  closeApproaches,
  onComparePair,
  onToggleCompare,
  onClearCompare,
  onSelectObject,
  onClearSelection,
  observer,
  onObserverChange,
  overhead,
  simTime,
}: Props) {
  const [aboveOpen, setAboveOpen] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return objects
      .filter((o) => o.name.toLowerCase().includes(q) || (o.noradId && String(o.noradId).includes(q)) || (o.cosparId && o.cosparId.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [objects, query]);

  const satOfDay = useMemo(() => pickSatelliteOfTheDay(objects, simTime), [objects, simTime]);
  const milestone = useMemo(() => pickMilestoneForDate(simTime), [simTime]);
  const profile = selectedObj ? missionProfile(selectedObj.name) : undefined;

  const requestGeo = async () => {
    setGeoStatus('Locating…');
    try {
      const loc = await detectCurrentLocation();
      setGeoStatus(null);
      onObserverChange(loc);
    } catch {
      setGeoStatus('Location unavailable. Select a preset city.');
    }
  };

  const footprintKm = selectedPos ? computeFootprintRadiusKm(selectedPos.altitudeKm, 10) : null;
  const isComparing = selectedObj?.noradId ? compareEntries.some((c) => c.obj.noradId === selectedObj.noradId) : false;
  const isAlertOn = selectedObj?.noradId ? alertNoradIds.has(selectedObj.noradId) : false;

  return (
    <aside className="left-hud">
      <div className="hud-card search-card">
        <div className="search-input-wrap">
          <Search size={14} />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search satellites (name or NORAD ID)"
            aria-label="Search Indian satellites"
          />
          {query && <button className="icon-clear" onClick={() => onQueryChange('')}><X size={13} /></button>}
        </div>

        {searchMatches.length > 0 && (
          <div className="search-dropdown">
            {searchMatches.map((m) => (
              <button key={m.id} className="search-hit" onClick={() => { onSelectObject(m); onQueryChange(''); }}>
                <span>{m.name}</span>
                <small>{m.noradId ?? m.cosparId} · {m.orbitClass} · {m.status}</small>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="hud-card stack-card">
        <button className="stack-row clickable" onClick={() => setAboveOpen((v) => !v)}>
          <Crosshair size={14} className="cyan-icon" />
          <span>Above me right now</span>
          <span className="pill-count">{overhead.length}</span>
          {aboveOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>

        {aboveOpen && (
          <div className="above-drawer">
            <div className="city-presets">
              {INDIA_GROUND_STATIONS.slice(0, 4).map((st) => (
                <button
                  key={st.id}
                  className={observer.label === st.city ? 'active' : ''}
                  onClick={() => onObserverChange({ lat: st.latitude, lon: st.longitude, altM: st.altitudeM, label: st.city })}
                >
                  {st.city.split(',')[0]}
                </button>
              ))}
              <button onClick={requestGeo} title="Use browser GPS"><LocateFixed size={11} /> GPS</button>
            </div>
            <div className="above-meta">Over {observer.label} ({observer.lat.toFixed(2)}°, {observer.lon.toFixed(2)}°)</div>
            {geoStatus && <div className="geo-status">{geoStatus}</div>}
            <div className="above-list">
              {overhead.length === 0 ? (
                <div className="above-empty">No tracked Indian spacecraft above 10° elevation right now.</div>
              ) : (
                overhead.slice(0, 6).map((item) => (
                  <button key={item.obj.id} className="above-row" onClick={() => onSelectObject(item.obj)}>
                    <strong>{item.obj.name}</strong>
                    <span>{item.elevationDeg.toFixed(0)}° el · {item.altitudeKm.toFixed(0)} km</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {satOfDay && (
          <button className="stack-row clickable border-top" onClick={() => onSelectObject(satOfDay)}>
            <Sparkles size={14} className="amber-icon" />
            <div className="stack-copy">
              <small>SATELLITE OF THE DAY</small>
              <strong>{satOfDay.name}</strong>
            </div>
          </button>
        )}

        <div className="stack-row border-top">
          <History size={14} className="muted-icon" />
          <div className="stack-copy">
            <small>ON THIS DAY</small>
            <strong>{milestone.year} · {milestone.title}</strong>
            <p>{milestone.detail}</p>
          </div>
        </div>
      </div>

      {selectedObj && (
        <div className="hud-card inspector-card">
          <div className="inspector-head">
            <h2>{selectedObj.name}</h2>
            <div className="inspector-actions">
              {selectedObj.noradId && (
                <>
                  <button
                    onClick={() => onTogglePassAlert(selectedObj.noradId!)}
                    title={isAlertOn ? 'Disable pass alert' : 'Notify on next pass'}
                    className={isAlertOn ? 'alert-on' : ''}
                  >
                    {isAlertOn ? <BellRing size={14} /> : <Bell size={14} />}
                  </button>
                  <button
                    onClick={() => onToggleCompare(selectedObj.noradId!)}
                    title={isComparing ? 'Remove from comparison' : 'Pin to compare (up to 3)'}
                    className={isComparing ? 'compare-on' : ''}
                  >
                    <GitCompareArrows size={14} />
                  </button>
                </>
              )}
              <button
                onClick={() => onToggleFavorite(selectedObj.id)}
                title="Star spacecraft"
                className={favorites.has(selectedObj.id) ? 'starred' : ''}
              >
                <Star size={14} />
              </button>
              <button onClick={onClearSelection} title="Close"><X size={14} /></button>
            </div>
          </div>

          <a
            className="mission-cta"
            href={profile?.dataUrl || profile?.missionSource || 'https://www.isro.gov.in/SpacecraftMissions.html'}
            target="_blank"
            rel="noreferrer"
          >
            <span>{profile?.dataUrl ? `Open ${profile.dataLabel}` : 'View ISRO Mission Profile'}</span>
            <ArrowUpRight size={13} />
          </a>

          <dl className="spec-table">
            <div><dt>Object type</dt><dd>{selectedObj.objectType === 'PAY' ? 'Payload' : selectedObj.objectType === 'R/B' ? 'Rocket body' : 'Debris'} · {selectedObj.orbitClass}</dd></div>
            <div><dt>Purpose</dt><dd>{selectedObj.purpose}</dd></div>
            <div><dt>Agency / Owner</dt><dd>{selectedObj.owner} (India)</dd></div>
            <div><dt>NORAD ID</dt><dd>{selectedObj.noradId ?? selectedObj.cosparId ?? '—'}</dd></div>
            <div><dt>Launched</dt><dd>{selectedObj.launchDate ?? '—'}</dd></div>
            <div><dt>Launch site</dt><dd>{selectedObj.launchSite}</dd></div>
            <div><dt>Rocket</dt><dd className="cyan-text">{selectedObj.rocket}</dd></div>
            <div><dt>Mass</dt><dd>{selectedObj.massKg ? `${selectedObj.massKg.toLocaleString()} kg` : '—'}</dd></div>
            <div><dt>Size</dt><dd>{selectedObj.size ?? '—'}</dd></div>
            <div><dt>Span</dt><dd>{selectedObj.spanM ? `${selectedObj.spanM} m` : '—'}</dd></div>
            <div>
              <dt>Perigee × apogee</dt>
              <dd>{selectedObj.perigeeKm != null && selectedObj.apogeeKm != null ? `${Math.round(selectedObj.perigeeKm)} × ${Math.round(selectedObj.apogeeKm)} km` : '—'}</dd>
            </div>
            <div><dt>Inclination</dt><dd>{selectedObj.inclinationDeg != null ? `${selectedObj.inclinationDeg.toFixed(1)}°` : '—'}</dd></div>
            <div><dt>Period</dt><dd>{selectedObj.periodMin != null ? `${selectedObj.periodMin.toFixed(1)} min` : '—'}</dd></div>
            <div><dt>Status</dt><dd className={selectedObj.inOrbit ? 'status-good' : 'status-dim'}>{selectedObj.status}</dd></div>
            {selectedPos && (
              <div><dt>Live Alt / Speed</dt><dd>{selectedPos.altitudeKm.toFixed(1)} km · {selectedPos.speedKmS.toFixed(2)} km/s</dd></div>
            )}
            {footprintKm != null && footprintKm > 0 && (
              <div><dt>10° Footprint</dt><dd>{Math.round(footprintKm).toLocaleString()} km radius</dd></div>
            )}
          </dl>

          {selectedObj.inOrbit && (
            <div className="passes-box">
              <div className="passes-title">
                <span>Next Passes · {observer.label.split(',')[0]}</span>
                <small>≥10° el</small>
              </div>
              {upcomingPasses.length === 0 ? (
                <div className="above-empty">No passes above 10° in next 72h{selectedObj.orbitClass === 'GEO' ? ' (GEO stationary relative to horizon)' : ''}.</div>
              ) : (
                <div className="passes-list">
                  {upcomingPasses.slice(0, 3).map((p, idx) => (
                    <div key={idx} className="pass-row">
                      <span>{p.aos.toISOString().slice(5, 16).replace('T', ' ')} UTC</span>
                      <strong>{p.maxElevationDeg.toFixed(0)}° max · {p.durationMin.toFixed(0)}m</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {profile && (
            <div className="mission-crest">
              <div>
                <small>{profile.imageCredit ?? 'ISRO'} MISSION ARCHIVE</small>
                <strong>{selectedObj.name}</strong>
              </div>
              <span>{profile.launchDate}</span>
            </div>
          )}
        </div>
      )}

      {closeApproaches.length > 0 && (
        <div className="hud-card conjunction-card">
          <div className="compare-head">
            <span><Sparkles size={13} className="amber-icon" /> Close Approaches (&lt;500 km)</span>
          </div>
          <div className="compare-grid">
            {closeApproaches.map((pair) => (
              <button
                key={`${pair.objA.id}-${pair.objB.id}`}
                className="compare-item"
                onClick={() => {
                  if (pair.objA.noradId && pair.objB.noradId) onComparePair(pair.objA.noradId, pair.objB.noradId);
                }}
                title="Click to compare this pair"
              >
                <strong>{pair.objA.name} ↔ {pair.objB.name}</strong>
                <small>{pair.distanceKm.toFixed(1)} km separation</small>
              </button>
            ))}
          </div>
        </div>
      )}

      {compareEntries.length > 0 && (
        <div className="hud-card compare-card">
          <div className="compare-head">
            <span><GitCompareArrows size={13} className="cyan-icon" /> Orbit Compare ({compareEntries.length}/3)</span>
            <button onClick={onClearCompare} title="Clear comparison"><X size={13} /></button>
          </div>
          <div className="compare-grid">
            {compareEntries.map(({ obj, pos }) => (
              <button key={obj.id} className="compare-item" onClick={() => onSelectObject(obj)}>
                <strong>{obj.name}</strong>
                <small>{obj.orbitClass} · {pos ? `${pos.altitudeKm.toFixed(0)} km` : '—'} · {obj.inclinationDeg?.toFixed(1) ?? '—'}°</small>
              </button>
            ))}
          </div>
          {compareEntries.length >= 2 && compareEntries[0].pos && compareEntries[1].pos && (
            <div className="compare-sep">
              3D Separation ({compareEntries[0].obj.name} ↔ {compareEntries[1].obj.name}):{' '}
              <strong>{Math.round(computeDistanceKm(compareEntries[0].pos, compareEntries[1].pos)).toLocaleString()} km</strong>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
