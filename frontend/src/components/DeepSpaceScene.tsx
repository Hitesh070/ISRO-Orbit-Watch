import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

interface DeepMission {
  name: string;
  target: string;
  year: string;
  color: number;
  orbitR: number;
  periodDays: number;
  note: string;
}

const MISSIONS: DeepMission[] = [
  { name: 'Aditya-L1', target: 'Sun-Earth L1', year: '2023', color: 0xfb923c, orbitR: 5.7, periodDays: 365.25, note: 'Solar observatory haloing 1.5M km sunward of Earth' },
  { name: 'Chandrayaan-2 & 3', target: 'Lunar Orbit / South Pole', year: '2019 / 2023', color: 0x38bdf8, orbitR: 6.2, periodDays: 365.25, note: 'CH-2 orbiter remains active at the Moon; CH-3 Vikram & Pragyan landed 2023' },
  { name: 'Mangalyaan (MOM)', target: 'Mars Orbit', year: '2013', color: 0xf87171, orbitR: 8.4, periodDays: 687, note: 'India’s first interplanetary spacecraft (operated 8 years at Mars)' },
];

export default function DeepSpaceScene() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [speed, setSpeed] = useState(18);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(42, host.clientWidth / host.clientHeight, 0.1, 180);
    camera.position.set(0, 11, 17);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.minDistance = 4;
    controls.maxDistance = 42;

    scene.add(new THREE.AmbientLight(0x88a8c8, 0.5));
    scene.add(new THREE.PointLight(0xfff3d1, 3, 60));

    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.0, 32, 32), new THREE.MeshBasicMaterial({ color: 0xfde047 })));

    const planets = [
      { r: 2.8, size: 0.11, color: 0x94a3b8, period: 88 },
      { r: 4.2, size: 0.17, color: 0xe6c38a, period: 225 },
      { r: 6.2, size: 0.23, color: 0x38bdf8, period: 365.25 },
      { r: 8.4, size: 0.16, color: 0xf87171, period: 687 },
      { r: 11.8, size: 0.44, color: 0xd9a773, period: 4333 },
    ];

    const actors: { mesh: THREE.Mesh; r: number; period: number }[] = [];
    for (const p of planets) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(p.r - 0.018, p.r + 0.018, 96),
        new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide }),
      );
      ring.rotation.x = Math.PI / 2;
      scene.add(ring);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.size, 20, 20), new THREE.MeshStandardMaterial({ color: p.color }));
      scene.add(mesh);
      actors.push({ mesh, r: p.r, period: p.period });
    }

    const aditya = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
    scene.add(aditya);

    let simDays = 0;
    let lastTs = performance.now();
    let frame = 0;
    const animate = (ts: number) => {
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      simDays += dt * speedRef.current;

      for (const a of actors) {
        const ang = (simDays / a.period) * Math.PI * 2;
        a.mesh.position.set(a.r * Math.cos(ang), 0, a.r * Math.sin(ang));
      }
      const earthAngle = (simDays / 365.25) * Math.PI * 2;
      aditya.position.set(5.65 * Math.cos(earthAngle), 0.06, 5.65 * Math.sin(earthAngle));

      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);

    const ro = new ResizeObserver(() => {
      if (!host.clientWidth || !host.clientHeight) return;
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    });
    ro.observe(host);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div className="deepspace-shell">
      <div className="deepspace-canvas" ref={hostRef} />
      <aside className="hud-card deepspace-card">
        <div className="eyebrow">ISRO DEEP SPACE & PLANETARY MISSIONS</div>
        <h2>Solar System Context</h2>
        <div className="speed-row">
          {[1, 18, 60, 180].map((v) => (
            <button key={v} className={speed === v ? 'active' : ''} onClick={() => setSpeed(v)}>{v} d/s</button>
          ))}
        </div>
        <div className="mission-stack">
          {MISSIONS.map((m) => (
            <div key={m.name} className="deep-mission-row">
              <span className="dot" style={{ background: `#${m.color.toString(16).padStart(6, '0')}` }} />
              <div>
                <strong>{m.name} · {m.year}</strong>
                <small>{m.target}</small>
                <p>{m.note}</p>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
