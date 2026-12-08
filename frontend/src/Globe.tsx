import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { INDIA_GROUND_STATIONS } from './isroData';
import { altitudeToEarthRadii, computeFootprintRadiusKm, EARTH_RADIUS_KM, getMoonDirection, getSunDirection } from './orbit';
import type { ColorMode, DisplayOptions, IsroObject, OverheadObject, SatellitePosition } from './types';

interface Props {
  coords: Float32Array;
  ids: Int32Array;
  objectMap: Map<number, IsroObject>;
  selectedPosition: SatellitePosition | null;
  selectedId: number | null;
  orbitTrack: [number, number, number][];
  colorMode: ColorMode;
  displayOptions: DisplayOptions;
  simTime: Date;
  skyMode: boolean;
  observer: { lat: number; lon: number; altM: number; label: string };
  overhead: OverheadObject[];
  onSelect: (noradId: number) => void;
}

const MAX_INSTANCES = 5000;

export function getColorHexForObject(obj: IsroObject | undefined, colorMode: ColorMode): number {
  if (!obj) return 0x38bdf8;
  if (colorMode === 'orbit') {
    if (obj.orbitClass === 'LEO') return 0x38bdf8;
    if (obj.orbitClass === 'MEO') return 0x4ade80;
    if (obj.orbitClass === 'GEO') return 0xfb923c;
    return 0xf472b6;
  }
  if (colorMode === 'purpose') {
    if (obj.purpose === 'Earth Observation') return 0x38bdf8;
    if (obj.purpose === 'Communications') return 0xfb923c;
    if (obj.purpose === 'Navigation') return 0x4ade80;
    if (obj.purpose === 'Space Science') return 0xc084fc;
    return 0xf472b6;
  }
  if (colorMode === 'vehicle') {
    if (obj.vehicleFamily === 'PSLV') return 0x38bdf8;
    if (obj.vehicleFamily === 'GSLV') return 0xfb923c;
    if (obj.vehicleFamily === 'LVM3') return 0xf472b6;
    if (obj.vehicleFamily === 'SSLV') return 0x4ade80;
    if (obj.vehicleFamily === 'SLV / ASLV') return 0xfbbf24;
    return 0x94a3b8;
  }
  const yr = obj.launchDate ? Number(obj.launchDate.slice(0, 4)) : 2020;
  if (yr < 1990) return 0xf472b6;
  if (yr < 2000) return 0xfbbf24;
  if (yr < 2010) return 0x4ade80;
  if (yr < 2020) return 0x38bdf8;
  return 0x22d3ee;
}

function spherePoint(longitude: number, latitude: number, altitudeKm: number): THREE.Vector3 {
  const lon = THREE.MathUtils.degToRad(longitude);
  const lat = THREE.MathUtils.degToRad(latitude);
  const radius = altitudeToEarthRadii(altitudeKm);
  return new THREE.Vector3(radius * Math.cos(lat) * Math.cos(lon), radius * Math.sin(lat), -radius * Math.cos(lat) * Math.sin(lon));
}

function surfaceCirclePoints(lonDeg: number, latDeg: number, radiusKm: number, altKm = 8, segments = 64): THREE.Vector3[] {
  const angularDist = Math.min(Math.PI * 0.48, radiusKm / EARTH_RADIUS_KM);
  const lat1 = THREE.MathUtils.degToRad(latDeg);
  const lon1 = THREE.MathUtils.degToRad(lonDeg);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const bearing = (i / segments) * Math.PI * 2;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(angularDist) +
      Math.cos(lat1) * Math.sin(angularDist) * Math.cos(bearing),
    );
    const lon2 = lon1 + Math.atan2(
      Math.sin(bearing) * Math.sin(angularDist) * Math.cos(lat1),
      Math.cos(angularDist) - Math.sin(lat1) * Math.sin(lat2),
    );
    pts.push(spherePoint(THREE.MathUtils.radToDeg(lon2), THREE.MathUtils.radToDeg(lat2), altKm));
  }
  return pts;
}

function makeStars(): THREE.Points {
  const count = 2400;
  const coordinates = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const theta = index * Math.PI * (3 - Math.sqrt(5));
    const z = 1 - 2 * ((index + 0.5) / count);
    const radius = 92;
    const radial = Math.sqrt(1 - z * z);
    coordinates.set([radius * radial * Math.cos(theta), radius * z, radius * radial * Math.sin(theta)], index * 3);
    const hue = index % 5 === 0 ? 0xfde68a : index % 3 === 0 ? 0xbae6fd : 0xe2e8f0;
    const tint = new THREE.Color(hue);
    colors.set([tint.r, tint.g, tint.b], index * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(coordinates, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.42, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.88 }));
}

export default function Globe({
  coords,
  ids,
  objectMap,
  selectedPosition,
  selectedId,
  orbitTrack,
  colorMode,
  displayOptions,
  simTime,
  skyMode,
  observer,
  overhead,
  onSelect,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelect);
  const idsRef = useRef<Int32Array>(ids);
  const graphRef = useRef<any>(null);
  const focusedIdRef = useRef<number | null | undefined>(undefined);
  onSelectRef.current = onSelect;
  idsRef.current = ids;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); }
    catch { host.dataset.webglUnavailable = 'true'; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.domElement.className = 'globe-canvas';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(40, host.clientWidth / host.clientHeight, 0.1, 220);
    camera.position.set(0, 0.35, 3.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.65;
    controls.maxDistance = 24;
    controls.rotateSpeed = 0.55;

    scene.add(new THREE.AmbientLight(0x88a8c8, 0.42));
    const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.4);
    sunLight.position.set(12, 3, 14);
    scene.add(sunLight);

    const earthGroup = new THREE.Group();
    earthGroup.rotation.y = -1.35;
    scene.add(earthGroup);

    const loader = new THREE.TextureLoader();
    const day = loader.load('textures/earth_day_4096.jpg');
    day.colorSpace = THREE.SRGBColorSpace;
    const night = loader.load('textures/earth_night_4096.jpg');
    night.colorSpace = THREE.SRGBColorSpace;
    const specular = loader.load('textures/earth_specular_2048.jpg');
    const earthMat = new THREE.MeshPhongMaterial({
      map: day,
      emissiveMap: night,
      emissive: new THREE.Color(0x30291c),
      specularMap: specular,
      specular: new THREE.Color(0x4c6b7a),
      shininess: 16,
    });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), earthMat);
    earthGroup.add(earth);

    const cloudTexture = loader.load('textures/earth_clouds_hd.png');
    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.006, 96, 64),
      new THREE.MeshLambertMaterial({ map: cloudTexture, transparent: true, opacity: 0.12, depthWrite: false, color: 0xe5f4ff }),
    );
    earthGroup.add(clouds);

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.03, 96, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, side: THREE.BackSide }),
    );
    earthGroup.add(atmosphere);
    scene.add(makeStars());

    // Sun + Moon celestial spheres
    const sunGroup = new THREE.Group();
    const sunCore = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 24), new THREE.MeshBasicMaterial({ color: 0xfff3d1 }));
    const sunGlow = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.24, depthWrite: false }),
    );
    sunGroup.add(sunCore, sunGlow);
    scene.add(sunGroup);

    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 }),
    );
    scene.add(moonMesh);

    const swarmGeom = new THREE.SphereGeometry(0.015, 8, 8);
    const swarmMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const swarmMesh = new THREE.InstancedMesh(swarmGeom, swarmMat, MAX_INSTANCES);
    swarmMesh.count = 0;
    swarmMesh.frustumCulled = false;
    earthGroup.add(swarmMesh);

    const stationGroup = new THREE.Group();
    const stationPinGeo = new THREE.SphereGeometry(0.018, 10, 10);
    for (const st of INDIA_GROUND_STATIONS) {
      const pin = new THREE.Mesh(stationPinGeo, new THREE.MeshBasicMaterial({ color: 0x34d399 }));
      pin.position.copy(spherePoint(st.longitude, st.latitude, 15));
      stationGroup.add(pin);
      const ringPts = surfaceCirclePoints(st.longitude, st.latitude, 1750, 10, 48);
      stationGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(ringPts),
          new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.28 }),
        ),
      );
    }
    earthGroup.add(stationGroup);

    const linkGroup = new THREE.Group();
    earthGroup.add(linkGroup);

    const selectedGroup = new THREE.Group();
    earthGroup.add(selectedGroup);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handleClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(swarmMesh, false);
      if (hits.length && typeof hits[0].instanceId === 'number') {
        const noradId = idsRef.current[hits[0].instanceId];
        if (noradId) onSelectRef.current(noradId);
      }
    };
    renderer.domElement.addEventListener('click', handleClick);

    let animationFrame = 0;
    const render = () => {
      controls.update();
      renderer.render(scene, camera);
      animationFrame = window.requestAnimationFrame(render);
    };
    render();

    const resizeObserver = new ResizeObserver(() => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });
    resizeObserver.observe(host);

    graphRef.current = {
      scene, earthGroup, earthMat, renderer, camera, controls,
      swarmMesh, selectedGroup, stationGroup, linkGroup, sunGroup, moonMesh, sunLight,
    };

    return () => {
      graphRef.current = null;
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('click', handleClick);
      controls.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
          object.geometry.dispose();
          const mat = object.material;
          if (Array.isArray(mat)) mat.forEach((item) => item.dispose());
          else mat.dispose();
        }
      });
      [day, night, specular, cloudTexture].forEach((t) => t.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.earthMat.emissive.setHex(displayOptions.showNightLights ? 0x362d1e : 0x05080d);
    graph.stationGroup.visible = displayOptions.showStations;
    graph.linkGroup.visible = displayOptions.showStations;
    graph.sunGroup.visible = displayOptions.showSunMoon;
    graph.moonMesh.visible = displayOptions.showSunMoon;

    const [sx, sy, sz] = getSunDirection(simTime);
    graph.sunLight.position.set(sx * 18, sy * 18, sz * 18);
    graph.sunGroup.position.set(sx * 38, sy * 38, sz * 38);
    const [mx, my, mz] = getMoonDirection(simTime);
    graph.moonMesh.position.set(mx * 24, my * 24, mz * 24);
  }, [displayOptions, simTime]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    if (skyMode) {
      graph.camera.position.set(0.05, 0.25, 1.38);
      graph.controls.minDistance = 1.15;
    } else if (!selectedId) {
      graph.controls.minDistance = 1.65;
    }
  }, [skyMode, selectedId]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const swarmMesh: THREE.InstancedMesh = graph.swarmMesh;
    const count = Math.min(ids.length, MAX_INSTANCES);
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();

    for (let i = 0; i < count; i += 1) {
      dummy.position.set(coords[i * 3], coords[i * 3 + 1], coords[i * 3 + 2]);
      const obj = objectMap.get(ids[i]);
      const isDim = obj && obj.objectType !== 'PAY';
      const isSel = ids[i] === selectedId;
      dummy.scale.setScalar(isSel ? 1.85 : isDim ? 0.65 : 1.05);
      dummy.updateMatrix();
      swarmMesh.setMatrixAt(i, dummy.matrix);

      tmpColor.setHex(isSel ? 0xffffff : getColorHexForObject(obj, colorMode));
      if (isDim && !isSel) tmpColor.multiplyScalar(0.55);
      swarmMesh.setColorAt(i, tmpColor);
    }

    swarmMesh.count = count;
    swarmMesh.instanceMatrix.needsUpdate = true;
    if (swarmMesh.instanceColor) swarmMesh.instanceColor.needsUpdate = true;
    swarmMesh.computeBoundingSphere();
  }, [coords, ids, objectMap, colorMode, selectedId]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const selectedGroup: THREE.Group = graph.selectedGroup;
    while (selectedGroup.children.length) {
      const child = selectedGroup.children[0];
      selectedGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    }

    if (selectedPosition && Number.isFinite(selectedPosition.altitudeKm)) {
      const point = spherePoint(selectedPosition.longitude, selectedPosition.latitude, selectedPosition.altitudeKm);
      const nadir = spherePoint(selectedPosition.longitude, selectedPosition.latitude, 6);
      const reticle = new THREE.Mesh(
        new THREE.RingGeometry(0.052, 0.068, 32),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
      );
      reticle.position.copy(point);
      reticle.lookAt(graph.camera.position);
      selectedGroup.add(reticle);

      // Nadir drop line
      selectedGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([point, nadir]),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }),
        ),
      );

      // Ground sensor footprint cone ring (10 deg elevation mask)
      const footprintKm = computeFootprintRadiusKm(selectedPosition.altitudeKm, 10);
      if (footprintKm > 20) {
        const footprintPts = surfaceCirclePoints(selectedPosition.longitude, selectedPosition.latitude, footprintKm, 12, 64);
        selectedGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(footprintPts),
            new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.52 }),
          ),
        );
      }
    }

    if (displayOptions.showOrbitLines && orbitTrack.length > 1) {
      const path = orbitTrack.map(([lon, lat, altitude]) => spherePoint(lon, lat, altitude));
      selectedGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(path),
          new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.72 }),
        ),
      );
    }
  }, [selectedPosition, orbitTrack, displayOptions.showOrbitLines]);

  // Active telemetry link beams from selected ground station to overhead satellites
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const linkGroup: THREE.Group = graph.linkGroup;
    while (linkGroup.children.length) {
      const child = linkGroup.children[0];
      linkGroup.remove(child);
      if (child instanceof THREE.Line) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    if (!displayOptions.showStations || overhead.length === 0) return;
    const stationPt = spherePoint(observer.lon, observer.lat, observer.altM / 1000 + 12);
    const idToIdx = new Map<number, number>();
    for (let i = 0; i < ids.length; i += 1) idToIdx.set(ids[i], i);

    const targets = overhead.slice(0, 6);
    for (const item of targets) {
      if (!item.obj.noradId) continue;
      const idx = idToIdx.get(item.obj.noradId);
      if (idx === undefined) continue;
      const satPt = new THREE.Vector3(coords[idx * 3], coords[idx * 3 + 1], coords[idx * 3 + 2]);
      const isSel = item.obj.noradId === selectedId;
      linkGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([stationPt, satPt]),
          new THREE.LineBasicMaterial({
            color: isSel ? 0x22d3ee : 0x34d399,
            transparent: true,
            opacity: isSel ? 0.78 : 0.25,
          }),
        ),
      );
    }
  }, [observer, overhead, coords, ids, selectedId, displayOptions.showStations]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || focusedIdRef.current === selectedId) return;
    focusedIdRef.current = selectedId;
    const distance = selectedPosition ? Math.max(3.8, 1 + selectedPosition.altitudeKm / EARTH_RADIUS_KM + 2.4) : 3.8;
    graph.camera.position.setLength(distance);
    graph.controls.minDistance = Math.max(1.65, distance * 0.4);
    graph.controls.maxDistance = Math.max(24, distance * 2.2);
  }, [selectedId, selectedPosition]);

  return (
    <div className="globe-host" ref={hostRef} aria-label="Interactive 3D Earth orbit scene">
      <div className="globe-webgl-warning">WebGL unavailable on this device. Satellite catalog remains accessible.</div>
    </div>
  );
}
