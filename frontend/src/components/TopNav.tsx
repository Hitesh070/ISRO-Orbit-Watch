import { Orbit } from 'lucide-react';
import type { AppRoute, IsroMeta, SubView } from '../types';

interface Props {
  route: AppRoute;
  subView: SubView;
  meta: IsroMeta | null;
  onNavigate: (route: AppRoute) => void;
  onSubViewChange: (sub: SubView) => void;
}

const NAV_ITEMS: { route: AppRoute; label: string }[] = [
  { route: '/', label: '3D Orbit' },
  { route: '/dashboard', label: 'Dashboard' },
  { route: '/recap', label: 'Daily recap' },
  { route: '/sats', label: 'Satellite catalog' },
];

export default function TopNav({ route, subView, meta, onNavigate, onSubViewChange }: Props) {
  return (
    <header className={`topnav ${route === '/' ? 'floating' : 'solid'}`}>
      <div className="topnav-row">
        <button className="brand-btn" onClick={() => { onNavigate('/'); onSubViewChange('earth'); }}>
          <span className="brand-icon"><Orbit size={16} /></span>
          <span className="brand-title">ISRO <b>Orbit</b></span>
        </button>

        <nav className="topnav-links" aria-label="Primary pages">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.route}
              className={route === item.route ? 'active' : ''}
              onClick={() => onNavigate(item.route)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      {route === '/' && (
        <div className="subnav-row">
          <div className="subnav-tabs" role="tablist" aria-label="3D view mode">
            <button role="tab" aria-selected={subView === 'earth'} className={subView === 'earth' ? 'active' : ''} onClick={() => onSubViewChange('earth')}>
              Earth orbit
            </button>
            <button role="tab" aria-selected={subView === 'deepspace'} className={subView === 'deepspace' ? 'active' : ''} onClick={() => onSubViewChange('deepspace')}>
              Planets &amp; stars
            </button>
            <button role="tab" aria-selected={subView === 'sky'} className={subView === 'sky' ? 'active' : ''} onClick={() => onSubViewChange('sky')}>
              Sky
            </button>
          </div>
          {meta && (
            <div className="subnav-tally">
              {meta.in_orbit.toLocaleString()} objects in orbit · {meta.payloads_in_orbit.toLocaleString()} payloads · {meta.launched_to_date.toLocaleString()} launched to date
            </div>
          )}
        </div>
      )}
    </header>
  );
}
