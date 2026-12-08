import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Orbit, Search } from 'lucide-react';
import type { IsroObject, ObjectKind } from '../types';

interface Props {
  objects: IsroObject[];
  onOpenIn3D: (noradId: number) => void;
}

type SortField = 'launchDate' | 'name' | 'noradId' | 'massKg' | 'inclinationDeg';
const PAGE_SIZE = 50;

export default function CatalogPage({ objects, onOpenIn3D }: Props) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_ORBIT' | 'DECAYED'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ObjectKind>('ALL');
  const [sortBy, setSortBy] = useState<SortField>('launchDate');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return objects.filter((o) => {
      if (statusFilter === 'IN_ORBIT' && !o.inOrbit) return false;
      if (statusFilter === 'DECAYED' && o.inOrbit) return false;
      if (typeFilter !== 'ALL' && o.objectType !== typeFilter) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q)
        || (o.noradId && String(o.noradId).includes(q))
        || o.rocket.toLowerCase().includes(q)
        || o.purpose.toLowerCase().includes(q)
      );
    });
  }, [objects, query, statusFilter, typeFilter]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
      return sortAsc ? cmp : -cmp;
    });
    return arr;
  }, [filtered, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const rows = sorted.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) setSortAsc((p) => !p);
    else {
      setSortBy(field);
      setSortAsc(field === 'name' || field === 'noradId');
    }
    setPage(0);
  };

  const exportCsv = () => {
    const header = 'NORAD_ID,NAME,TYPE,PURPOSE,ORBIT,ROCKET,LAUNCH_DATE,DECAY_DATE,MASS_KG,STATUS\n';
    const body = sorted.map((o) => [
      o.noradId ?? o.cosparId ?? '',
      `"${o.name.replace(/"/g, '""')}"`,
      o.objectType,
      o.purpose,
      o.orbitClass,
      `"${o.rocket.replace(/"/g, '""')}"`,
      o.launchDate ?? '',
      o.decayDate ?? '',
      o.massKg ?? '',
      o.status,
    ].join(',')).join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'isro-indian-satellite-catalog.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <div className="eyebrow">COMPLETE INDIAN SPACECRAFT REGISTRY</div>
          <h1>India Satellite Catalog ({sorted.length.toLocaleString()})</h1>
          <p>Searchable archive of Indian payloads, rocket bodies, and debris from Aryabhata (1975) to current operational missions.</p>
        </div>
        <button className="export-btn" onClick={exportCsv}><Download size={14} /> Export CSV</button>
      </div>

      <div className="catalog-toolbar">
        <div className="hud-card search-box-wide">
          <Search size={14} />
          <input
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(0); }}
            placeholder="Search by name, NORAD ID, rocket (PSLV, LVM3), or purpose..."
            aria-label="Filter Indian satellite catalog"
          />
        </div>
        <div className="chip-row">
          {([
            ['ALL', 'All Status'],
            ['IN_ORBIT', 'In Orbit'],
            ['DECAYED', 'Decayed / Historical'],
          ] as const).map(([key, label]) => (
            <button key={key} className={`filter-chip ${statusFilter === key ? 'on' : ''}`} onClick={() => { setStatusFilter(key); setPage(0); }}>
              {label}
            </button>
          ))}
        </div>
        <div className="chip-row">
          {(['ALL', 'PAY', 'R/B', 'DEB'] as const).map((t) => (
            <button key={t} className={`filter-chip ${typeFilter === t ? 'on' : ''}`} onClick={() => { setTypeFilter(t); setPage(0); }}>
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="hud-card table-card">
        <table className="sat-table">
          <thead>
            <tr>
              <th><button onClick={() => toggleSort('noradId')}>NORAD <ArrowUpDown size={11} /></button></th>
              <th><button onClick={() => toggleSort('name')}>Name <ArrowUpDown size={11} /></button></th>
              <th>Type</th>
              <th>Purpose</th>
              <th>Orbit</th>
              <th>Rocket</th>
              <th><button onClick={() => toggleSort('massKg')}>Mass <ArrowUpDown size={11} /></button></th>
              <th><button onClick={() => toggleSort('inclinationDeg')}>Inc ° <ArrowUpDown size={11} /></button></th>
              <th><button onClick={() => toggleSort('launchDate')}>Launched <ArrowUpDown size={11} /></button></th>
              <th>Status</th>
              <th>3D</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td>{o.noradId ?? o.cosparId ?? '—'}</td>
                <td><strong>{o.name}</strong></td>
                <td>{o.objectType}</td>
                <td>{o.purpose}</td>
                <td>{o.orbitClass}</td>
                <td>{o.rocket}</td>
                <td>{o.massKg ? `${o.massKg.toLocaleString()} kg` : '—'}</td>
                <td>{o.inclinationDeg != null ? `${o.inclinationDeg.toFixed(1)}°` : '—'}</td>
                <td>{o.launchDate ?? '—'}</td>
                <td className={o.inOrbit ? 'status-good' : 'status-dim'}>{o.status}</td>
                <td>
                  {o.inOrbit && o.noradId ? (
                    <button className="mini-action" onClick={() => onOpenIn3D(o.noradId!)}><Orbit size={12} /> View</button>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <span>Page {safePage + 1} of {totalPages}</span>
        <div className="chip-row">
          <button className="filter-chip on" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Prev</button>
          <button className="filter-chip on" disabled={safePage >= totalPages - 1} onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}>Next</button>
        </div>
      </div>
    </main>
  );
}
