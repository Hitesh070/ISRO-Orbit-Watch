import { useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';

interface Props {
  simTime: Date;
  playing: boolean;
  speed: number;
  historicalYear: number;
  maxYear: number;
  historicalMode: boolean;
  onTogglePlay: () => void;
  onSpeedChange: (s: number) => void;
  onHistoricalYearChange: (y: number) => void;
  onToggleHistorical: (enabled: boolean) => void;
  onResetLive: () => void;
}

const SPEEDS = [1, 10, 60, 600, 3600];

export default function TimeBar({
  simTime,
  playing,
  speed,
  historicalYear,
  maxYear,
  historicalMode,
  onTogglePlay,
  onSpeedChange,
  onHistoricalYearChange,
  onToggleHistorical,
  onResetLive,
}: Props) {
  const [expanded, setExpanded] = useState(false);

  const dateText = simTime.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeText = simTime.toLocaleTimeString('en-US', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }) + ' UTC';

  return (
    <div className="time-pill-wrap">
      {expanded && (
        <div className="hud-card time-drawer">
          <div className="time-drawer-row">
            <div className="speed-row">
              {SPEEDS.map((s) => (
                <button key={s} className={speed === s ? 'active' : ''} onClick={() => onSpeedChange(s)}>{s}x</button>
              ))}
            </div>
            <button className="live-reset" onClick={onResetLive}><RotateCcw size={11} /> Live</button>
          </div>
          <div className="time-drawer-row">
            <label className="hist-toggle">
              <input type="checkbox" checked={historicalMode} onChange={(e) => onToggleHistorical(e.target.checked)} />
              <span>1975–{maxYear} Launch History ({historicalYear})</span>
            </label>
          </div>
          {historicalMode && (
            <input
              type="range"
              min={1975}
              max={maxYear}
              value={historicalYear}
              onChange={(e) => onHistoricalYearChange(Number(e.target.value))}
              className="hist-slider"
              aria-label="Filter Indian spacecraft launched up to year"
            />
          )}
        </div>
      )}

      <div className="hud-card time-pill">
        <button className="play-circle" onClick={onTogglePlay} title={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <div className="time-readout">
          <strong>{historicalMode ? `1975–${historicalYear}` : dateText}</strong>
          <small>{timeText}{speed !== 1 ? ` · ${speed}x` : ''}</small>
        </div>
        <button className="expand-chevron" onClick={() => setExpanded((v) => !v)} title="Timeline controls">
          {expanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>
    </div>
  );
}
