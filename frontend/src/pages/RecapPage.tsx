import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, CalendarClock, History, Orbit, Rocket } from 'lucide-react';
import { pickMilestoneForDate } from '../isroData';
import type { IsroObject, IsroRecap } from '../types';

interface Props {
  recap: IsroRecap | null;
  objects: IsroObject[];
  onOpenIn3D: (noradId: number) => void;
}

function countdown(netIso: string, nowMs: number): string {
  const t = Date.parse(netIso);
  if (!Number.isFinite(t)) return 'TBD';
  const diff = t - nowMs;
  const sign = diff >= 0 ? 'T-' : 'T+';
  const sec = Math.abs(diff) / 1000;
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${sign}${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

export default function RecapPage({ recap, objects, onOpenIn3D }: Props) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const milestone = pickMilestoneForDate(now);
  const fallbackLaunches = objects.filter((o) => o.launchDate).slice(0, 10);
  const recentLaunches = recap?.recentLaunches?.length ? recap.recentLaunches : fallbackLaunches;
  const recentDecays = recap?.recentDecays ?? [];
  const upcoming = recap?.upcomingLaunches ?? [];

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <div className="eyebrow">INDIAN ORBITAL ACTIVITY DIGEST</div>
          <h1>Daily Orbit Recap</h1>
          <p>Recent Indian spacecraft reaching orbit, atmospheric re-entries, upcoming ISRO &amp; Indian private launches, and today’s milestone.</p>
        </div>
        {recap && <span className="page-meta">Updated {new Date(recap.fetch_time_utc).toUTCString()}</span>}
      </div>

      <section className="hud-card milestone-banner">
        <History size={18} className="amber-icon" />
        <div>
          <small>ON THIS DAY IN INDIAN SPACEFLIGHT</small>
          <strong>{milestone.year} · {milestone.title}</strong>
          <p>{milestone.detail}</p>
        </div>
      </section>

      <section className="recap-grid">
        <article className="hud-card recap-panel">
          <div className="recap-head"><ArrowUpRight size={15} className="green-icon" /><h2>Recent Indian Objects Placed in Orbit</h2></div>
          <div className="recap-list">
            {recentLaunches.map((item) => (
              <div key={item.id} className="recap-row">
                <div>
                  <strong>{item.name}</strong>
                  <small>{item.launchDate ?? 'Date unknown'} · {item.rocket} · {item.orbitClass ?? 'LEO'}</small>
                </div>
                {item.noradId && (
                  <button className="mini-action" onClick={() => onOpenIn3D(item.noradId!)}><Orbit size={12} /> 3D</button>
                )}
              </div>
            ))}
          </div>
        </article>

        <article className="hud-card recap-panel">
          <div className="recap-head"><ArrowDownRight size={15} className="amber-icon" /><h2>Recent Re-Entries &amp; Decays</h2></div>
          <div className="recap-list">
            {recentDecays.length === 0 ? (
              <p className="empty-copy">No decay records loaded yet. Run `python scripts/refresh_isro_catalog.py` to pull GCAT re-entry dates.</p>
            ) : (
              recentDecays.map((item) => (
                <div key={item.id} className="recap-row">
                  <div>
                    <strong>{item.name}</strong>
                    <small>Decayed {item.decayDate ?? '—'} · Launched {item.launchDate ?? '—'} · {item.rocket}</small>
                  </div>
                  <span className="status-badge">{item.status}</span>
                </div>
              ))
            )}
          </div>
        </article>

        <article className="hud-card recap-panel wide">
          <div className="recap-head"><Rocket size={15} className="cyan-icon" /><h2>Upcoming ISRO &amp; Indian Manifest</h2></div>
          {upcoming.length === 0 ? (
            <p className="empty-copy">No upcoming launches cached yet. Run `python scripts/refresh_isro_catalog.py` to fetch Launch Library 2 manifest.</p>
          ) : (
            <div className="upcoming-grid">
              {upcoming.map((l) => (
                <div key={l.id} className="upcoming-card">
                  <div className="upcoming-top">
                    <span className="status-badge">{l.status} · {l.orbit}</span>
                    <span className="countdown">{countdown(l.net, now.getTime())}</span>
                  </div>
                  <strong>{l.name}</strong>
                  <small><CalendarClock size={11} /> {l.net ? new Date(l.net).toUTCString() : 'NET TBD'} · {l.padName}</small>
                  <p>{l.mission}</p>
                  {l.url && (
                    <a
                      href={l.url.includes('format=json') ? `https://www.google.com/search?q=${encodeURIComponent(`${l.name} ISRO launch`)}` : l.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Mission info <ArrowUpRight size={12} />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </main>
  );
}
