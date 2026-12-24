'use client';
import { useEffect, useRef, useState } from 'react';

const LOOP = 18; // seconds
const CAR_LEN = 4.7;
const CAR_Z = 0.9; // car lane (in front of the charging post)

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);       // ease-out
const easeIn = (t: number) => Math.pow(Math.min(1, Math.max(0, t)), 2.4);            // ease-in
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Real-time 3D hero (three.js): a physically-based concept EV drives in at dusk, parks at a wooden
 * charging post, plugs in, charges (live % on the screen) and drives off.
 * Model: "Car Concept" by Eric Chadwick / Khronos Group, CC BY 4.0 (credit is shown on the page).
 * Falls back silently to the SVG animation underneath if WebGL or the model cannot load.
 */
export default function Hero3D({ variant = 'hero' }: { variant?: 'hero' | 'card' }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let raf = 0;
    let cleanup = () => {};

    (async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const { RoundedBoxGeometry } = await import('three/examples/jsm/geometries/RoundedBoxGeometry.js');
      if (disposed) return;

      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      } catch { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, variant === 'card' ? 1.5 : 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      el.appendChild(renderer.domElement);

      // ---------- canvas helpers ----------
      const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
      const skyCanvas = (w: number, h: number, mountains: boolean) => {
        const c = mk(w, h), g = c.getContext('2d')!;
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#101a3d'); gr.addColorStop(0.35, '#2d3a78'); gr.addColorStop(0.6, '#7b6a9c'); gr.addColorStop(0.78, '#e59a8c'); gr.addColorStop(0.9, '#f6c192'); gr.addColorStop(1, '#f8d3a6');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        const sun = g.createRadialGradient(w * 0.22, h * 0.86, 0, w * 0.22, h * 0.86, h * 0.35);
        sun.addColorStop(0, 'rgba(255,225,170,.9)'); sun.addColorStop(1, 'rgba(255,225,170,0)');
        g.fillStyle = sun; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,.8)';
        for (let i = 0; i < 90; i++) { g.globalAlpha = Math.random() * 0.7; g.fillRect(Math.random() * w, Math.random() * h * 0.45, 1.4, 1.4); }
        g.globalAlpha = 1;
        if (mountains) {
          const layer = (base: number, amp: number, col: string, seed: number) => {
            g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
            for (let x = 0; x <= w; x += 8) {
              const y = base - amp * (0.55 * Math.abs(Math.sin(x * 0.006 + seed)) + 0.3 * Math.abs(Math.sin(x * 0.017 + seed * 2.3)) + 0.15 * Math.sin(x * 0.05 + seed));
              g.lineTo(x, y);
            }
            g.lineTo(w, h); g.closePath(); g.fill();
          };
          layer(h * 0.78, h * 0.22, '#7d6c9c', 1.2); layer(h * 0.82, h * 0.2, '#4b4a7d', 3.4); layer(h * 0.88, h * 0.16, '#262a52', 5.1);
        }
        return c;
      };
      const woodCanvas = () => {
        const c = mk(256, 512), g = c.getContext('2d')!;
        for (let x = 0; x < 256; x += 16) {
          const l = 34 + Math.random() * 8; g.fillStyle = `hsl(28,45%,${l}%)`; g.fillRect(x, 0, 14, 512);
          g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 14, 0, 2, 512);
          for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(60,30,10,${Math.random() * 0.12})`; g.fillRect(x + Math.random() * 14, Math.random() * 512, 1, 20 + Math.random() * 60); }
        }
        return c;
      };

      // ---------- scene ----------
      const scene = new THREE.Scene();
      const bg = new THREE.CanvasTexture(skyCanvas(2200, 270, true)); bg.colorSpace = THREE.SRGBColorSpace;
      scene.background = new THREE.Color(0x101a3d);
      const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(360, 44), new THREE.MeshBasicMaterial({ map: bg, fog: false, toneMapped: false }));
      backdrop.position.set(0, 20, -95); scene.add(backdrop);
      scene.fog = new THREE.Fog(0x4a4672, 30, 85);

      // environment map for reflections: dusk sky + soft boxes
      const envScene = new THREE.Scene();
      const eq = new THREE.CanvasTexture(skyCanvas(1024, 512, false)); eq.colorSpace = THREE.SRGBColorSpace; eq.mapping = THREE.EquirectangularReflectionMapping;
      envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: eq, side: THREE.BackSide })));
      const box = (w: number, h: number, pos: [number, number, number], col: number, k: number) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
        m.position.set(...pos); m.lookAt(0, 0, 0); envScene.add(m);
      };
      box(30, 6, [0, 28, 0], 0xffffff, 3.2); box(6, 14, [-26, 8, 12], 0xffd9b0, 5); box(6, 14, [26, 6, 14], 0x9ec8ff, 3.5); box(40, 3, [0, 3, -30], 0xffb88a, 3);
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(envScene, 0.02).texture;
      scene.environmentIntensity = 1.0;

      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
      const card = variant === 'card';
      const camBase = card ? new THREE.Vector3(3.3, 1.0, 7.3) : new THREE.Vector3(3.9, 1.05, 11.8), camTarget = card ? new THREE.Vector3(1.35, 0.78, 0.3) : new THREE.Vector3(0.35, 0.85, 0.3);

      // lights
      scene.add(new THREE.HemisphereLight(0x8fa3e6, 0x2a2238, 0.55));
      const sun = new THREE.DirectionalLight(0xffb784, 2.6); sun.position.set(-9, 5, 6); scene.add(sun);
      const rim = new THREE.DirectionalLight(0x6fb4ff, 1.6); rim.position.set(6, 4, -8); scene.add(rim);
      const glowLight = new THREE.PointLight(0x3ab8ff, 0, 7, 1.6); glowLight.position.set(0, 0.25, CAR_Z); scene.add(glowLight);

      // ground + road
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 120), new THREE.MeshStandardMaterial({ color: 0x1b1d2e, roughness: 0.95, metalness: 0 }));
      ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -20); scene.add(ground);
      const road = new THREE.Mesh(new THREE.PlaneGeometry(120, 6.4), new THREE.MeshStandardMaterial({ color: 0x23273a, roughness: 0.38, metalness: 0.25 }));
      road.rotation.x = -Math.PI / 2; road.position.set(0, 0, 0.1); scene.add(road);
      const dashMat = new THREE.MeshBasicMaterial({ color: 0xd9d6cc, transparent: true, opacity: 0.55 });
      for (let i = -30; i < 30; i++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.09), dashMat); d.rotation.x = -Math.PI / 2; d.position.set(i * 3.2, 0.005, -2.7); scene.add(d); }
      const edge = new THREE.MeshBasicMaterial({ color: 0xcfd3dc, transparent: true, opacity: 0.35 });
      for (const z of [-3.05, 3.2]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(120, 0.07), edge); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.004, z); scene.add(l); }

      // charging bay glow outline (pulses while charging)
      const bayShape = new THREE.Shape(); { const w = 2.75, h = 1.25, r = 0.55; bayShape.moveTo(-w + r, -h); bayShape.lineTo(w - r, -h); bayShape.quadraticCurveTo(w, -h, w, -h + r); bayShape.lineTo(w, h - r); bayShape.quadraticCurveTo(w, h, w - r, h); bayShape.lineTo(-w + r, h); bayShape.quadraticCurveTo(-w, h, -w, h - r); bayShape.lineTo(-w, -h + r); bayShape.quadraticCurveTo(-w, -h, -w + r, -h); }
      const bayPts = bayShape.getPoints(80).map((p) => new THREE.Vector3(p.x, 0, -p.y));
      const bayGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bayPts, true), 200, 0.035, 8, true);
      const bayMat = new THREE.MeshBasicMaterial({ color: 0x5fd0ff, transparent: true, opacity: 0 });
      const bay = new THREE.Mesh(bayGeo, bayMat); bay.position.set(0.05, 0.02, CAR_Z); scene.add(bay);
      const bayGlow = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, map: (() => { const c = mk(128, 64), g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 32, 0, 64, 32, 62); gr.addColorStop(0, 'rgba(58,184,255,.55)'); gr.addColorStop(1, 'rgba(58,184,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64); return new THREE.CanvasTexture(c); })() }));
      bayGlow.rotation.x = -Math.PI / 2; bayGlow.position.set(0.05, 0.015, CAR_Z); scene.add(bayGlow);

      // soft contact shadow that follows the car
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.9), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: (() => { const c = mk(128, 64), g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 32, 4, 64, 32, 62); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(0.6, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64); return new THREE.CanvasTexture(c); })() }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, 0.012, CAR_Z); scene.add(shadow);

      // ---------- charging station ----------
      const wood = new THREE.CanvasTexture(woodCanvas()); wood.colorSpace = THREE.SRGBColorSpace; wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
      const woodMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.62, metalness: 0 });
      const neon = new THREE.MeshBasicMaterial({ color: 0x6fd6ff });
      const station = new THREE.Group(); station.position.set(3.3, 0, -1.0); scene.add(station);
      const post = new THREE.Mesh(new RoundedBoxGeometry(0.62, 2.05, 0.4, 4, 0.07), woodMat); post.position.y = 1.025; station.add(post);
      const trim = new THREE.Mesh(new RoundedBoxGeometry(0.68, 2.11, 0.04, 3, 0.02), neon); trim.position.set(0, 1.025, -0.19); station.add(trim);
      for (const x of [-0.33, 0.33]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.018, 2.0, 0.018), neon); s.position.set(x, 1.025, 0.2); station.add(s); }
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.3, 0.16), woodMat.clone()); (wall.material as InstanceType<typeof THREE.MeshStandardMaterial>).map = wood.clone(); (wall.material as InstanceType<typeof THREE.MeshStandardMaterial>).map!.repeat.set(2, 1); (wall.material as InstanceType<typeof THREE.MeshStandardMaterial>).map!.needsUpdate = true;
      wall.position.set(1.05, 1.65, -0.85); station.add(wall);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.34), woodMat); beam.position.set(0.6, 3.38, -0.8); station.add(beam);
      const beamNeon = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 0.03), neon); beamNeon.position.set(0.6, 3.29, -0.62); station.add(beamNeon);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.02, 3.3, 1.2), new THREE.MeshPhysicalMaterial({ color: 0xcfe6ff, transmission: 0.9, roughness: 0.05, transparent: true, opacity: 0.25 })); glass.position.set(-0.95, 1.65, -0.3); station.add(glass);
      // live screen
      const sc = mk(256, 320), sg = sc.getContext('2d')!;
      const screenTex = new THREE.CanvasTexture(sc); screenTex.colorSpace = THREE.SRGBColorSpace;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshBasicMaterial({ map: screenTex })); screen.position.set(0, 1.55, 0.206); station.add(screen);
      let lastScreen = -1;
      const drawScreen = (pct: number, charging: boolean) => {
        const key = Math.round(pct) * 2 + (charging ? 1 : 0);
        if (key === lastScreen) return; lastScreen = key;
        sg.fillStyle = '#0c1630'; sg.fillRect(0, 0, 256, 320);
        sg.fillStyle = '#6fd6ff'; sg.font = '700 22px sans-serif'; sg.textAlign = 'center'; sg.fillText('EV CHARGE PLANNER', 128, 36);
        sg.fillStyle = charging ? '#4ade80' : '#9fb3e8'; sg.font = '800 88px sans-serif'; sg.fillText(charging ? `${Math.round(pct)}%` : '⚡', 128, 150);
        sg.fillStyle = '#26345e'; sg.fillRect(28, 190, 200, 18); sg.fillStyle = '#4ade80'; sg.fillRect(28, 190, charging ? 2 * pct : 0, 18);
        sg.fillStyle = '#e6eeff'; sg.font = '700 24px sans-serif'; sg.fillText(charging ? 'CHARGING' : 'READY', 128, 252);
        sg.fillStyle = '#7e93c8'; sg.font = '500 16px sans-serif'; sg.fillText('Cheapest stop via UCS', 128, 286);
        screenTex.needsUpdate = true;
      };
      drawScreen(0, false);

      // ---------- car ----------
      const carRoot = new THREE.Group(); carRoot.position.z = CAR_Z; scene.add(carRoot);
      const wheels: { pivot: InstanceType<typeof THREE.Group>; r: number }[] = [];
      let port = new THREE.Vector3(1.7, 0.78, 0.9);
      let cable: InstanceType<typeof THREE.Mesh> | null = null;
      let cableIdx = 0;
      const headMats: InstanceType<typeof THREE.MeshStandardMaterial>[] = [];

      const gltf = await new GLTFLoader().loadAsync('/models/car.glb').catch(() => null);
      if (!gltf || disposed) { renderer.dispose(); el.removeChild(renderer.domElement); return; }
      const model = gltf.scene;
      model.traverse((o) => { if (o.name === 'Engine') o.visible = false; });
      model.updateMatrixWorld(true);
      const center = (name: string) => { const o = model.getObjectByName(name); return o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : null; };
      const hood = center('BodyHood'), rear = center('BodyRearPanelsColor1'), roof = center('BodyRoofPanel'), under = center('BodyUnderside');
      if (hood && rear && roof && under) {
        // snap to the nearest world axes (the model is authored on cardinal axes), then rotate so forward=+X, up=+Y
        const snap = (v: InstanceType<typeof THREE.Vector3>, skip?: number) => {
          const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)]; if (skip !== undefined) a[skip] = -1;
          const i = a.indexOf(Math.max(...a)); const r = new THREE.Vector3(); r.setComponent(i, Math.sign(v.getComponent(i)) || 1); return { v: r, i };
        };
        const u = snap(roof.clone().sub(under)); const f = snap(hood.clone().sub(rear), u.i);
        const side = new THREE.Vector3().crossVectors(f.v, u.v);
        model.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.v, u.v, side).transpose());
        (window as unknown as { __axes?: unknown }).__axes = { up: u.v.toArray(), fwd: f.v.toArray() };
      }
      model.updateMatrixWorld(true);
      let bb = new THREE.Box3().setFromObject(model);
      const sc0 = CAR_LEN / (bb.max.x - bb.min.x); model.scale.setScalar(sc0); model.updateMatrixWorld(true);
      bb = new THREE.Box3().setFromObject(model);
      model.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
      carRoot.add(model); carRoot.updateMatrixWorld(true);

      // restyle: graphite-silver paint, brighter clearcoat, glowing lights
      model.traverse((o) => {
        const m = (o as InstanceType<typeof THREE.Mesh>).material as InstanceType<typeof THREE.MeshPhysicalMaterial> | undefined;
        if (!m || !('color' in m)) return;
        const n = m.name || '';
        if (/^Paint/.test(n)) {
          m.color.set(n.startsWith('Paint 1') ? '#b9c1d0' : '#5b6579'); (m as { map: unknown }).map = null;
          m.iridescence = 0; m.metalness = 0.85; m.roughness = 0.3; m.clearcoat = 1; m.clearcoatRoughness = 0.03; m.envMapIntensity = 1.5;
        }
        if (/Headlight|Signallight/.test(n)) { headMats.push(m as never); }
        if (/Glass/.test(n)) { m.envMapIntensity = 1.4; }
      });
      // visible blue sill glow + DRL strips
      const sillGeo = new THREE.BoxGeometry(CAR_LEN * 0.6, 0.025, 0.02);
      for (const z of [-0.93, 0.93]) { const s = new THREE.Mesh(sillGeo, neon); s.position.set(0, 0.2, z); carRoot.add(s); }
      const bodyBox = new THREE.Box3().setFromObject(model);
      port.set(bodyBox.max.x - 0.55, bodyBox.min.y + 0.62, bodyBox.max.z - 0.1);

      // wheels: own pivot at the hub so they spin on their axis
      for (const name of ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR']) {
        const w = model.getObjectByName(name); if (!w) continue;
        const b = new THREE.Box3().setFromObject(w), c = b.getCenter(new THREE.Vector3());
        const pivot = new THREE.Group(); carRoot.worldToLocal(c); pivot.position.copy(c); carRoot.add(pivot); pivot.attach(w);
        wheels.push({ pivot, r: Math.max(0.2, (b.max.y - b.min.y) / 2) });
      }

      // charging cable (revealed progressively)
      const startP = new THREE.Vector3(3.05, 1.05, -0.68);
      const curve = new THREE.CatmullRomCurve3([startP, new THREE.Vector3(2.95, 0.3, -0.1), new THREE.Vector3(2.7, 0.07, 0.7), new THREE.Vector3(2.4, 0.1, 1.6), new THREE.Vector3(port.x + 0.15, port.y - 0.4, port.z + 0.18), port.clone()]);
      const cGeo = new THREE.TubeGeometry(curve, 90, 0.028, 8, false);
      cableIdx = cGeo.index!.count;
      cable = new THREE.Mesh(cGeo, new THREE.MeshStandardMaterial({ color: 0x0c0e16, roughness: 0.4, metalness: 0.2 })); scene.add(cable);
      cable.geometry.setDrawRange(0, 0);
      const pulses = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), new THREE.MeshBasicMaterial({ color: 0x9fe6ff })); m.visible = false; scene.add(m); return m; });
      const plug = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.07), new THREE.MeshStandardMaterial({ color: 0x1b2236, roughness: 0.3, metalness: 0.5 })); plug.position.copy(port); plug.visible = false; scene.add(plug);

      // ---------- sizing ----------
      const resize = () => {
        const w = el.clientWidth || 600, h = el.clientHeight || 500;
        renderer.setSize(w, h, false); camera.aspect = w / h;
        camera.fov = card ? 34 : w / h < 1 ? 42 : 30; camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize); ro.observe(el);

      // ---------- timeline ----------
      let carX = 0, dist = 0, prevX = -14, charge = 0, lastPct = 20;
      const place = (t: number) => {
        const IN_END = 4.6, OUT_START = 13.2, OUT_END = 17.4;
        let x: number;
        if (t < IN_END) x = -15 + 15 * ease(t / IN_END);
        else if (t < OUT_START) x = 0;
        else x = 18 * easeIn((t - OUT_START) / (OUT_END - OUT_START));
        const cableK = clamp01((t - 5.0) / 1.4) * (1 - clamp01((t - 12.4) / 1.4));
        charge = t > 6.4 && t < 12.6 ? clamp01((t - 6.4) / 6.2) : t >= 12.6 ? 1 : 0;
        return { x, cableK, charging: t > 6.4 && t < 12.6 };
      };
      const frame = (t: number, dt: number) => {
        const s = place(t % LOOP);
        carX = s.x; carRoot.position.x = carX; shadow.position.x = carX;
        const dx = carX - prevX; prevX = carX; if (dx > -5 && dx < 5) dist += dx;
        for (const w of wheels) w.pivot.rotation.z = -dist / w.r;
        glowLight.position.x = carX; glowLight.intensity = s.cableK > 0.2 ? 5 * (0.7 + 0.3 * Math.sin(t * 5)) : 0;
        const on = s.cableK > 0.05;
        bayMat.opacity = on ? 0.55 + 0.4 * Math.sin(t * 4) * s.cableK : 0; (bayGlow.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = on ? 0.55 * s.cableK : 0;
        // cable reveal
        cable!.geometry.setDrawRange(0, Math.floor((cableIdx * s.cableK) / 3) * 3);
        plug.visible = s.cableK > 0.97;
        pulses.forEach((p, i) => { p.visible = s.cableK > 0.97 && s.charging; if (p.visible) p.position.copy(curve.getPoint(((t * 0.45 + i / 3) % 1))); });
        const pct = 20 + 60 * charge; lastPct = pct; drawScreen(pct, s.charging || (charge >= 1 && s.cableK > 0.5));
        const moving = Math.abs(dx) / Math.max(dt, 0.001) > 0.8;
        for (const m of headMats) { m.emissiveIntensity = moving ? 3 : 1.4; }
        // gentle camera drift
        camera.position.set(camBase.x + Math.sin(t * 0.25) * 0.35, camBase.y + Math.sin(t * 0.19) * 0.06, camBase.z + Math.cos(t * 0.21) * 0.25);
        camera.lookAt(camTarget);
        renderer.render(scene, camera);
      };

      let visible = true; const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(el);
      const clock = new THREE.Clock();
      if (reduce) { prevX = 0; frame(9, 0.016); }
      else {
        let tt = 0;
        const loop = () => { raf = requestAnimationFrame(loop); const fz = (window as unknown as { __heroT?: number }).__heroT; if (fz !== undefined) { frame(fz, 0.016); return; } const dt = Math.min(clock.getDelta(), 0.1); if (!visible || document.hidden) return; tt += dt; frame(tt, dt); };
        loop();
      }
      setReady(true);
      (window as unknown as { __hero3d?: unknown }).__hero3d = { frame, wheels: wheels.length, port: port.toArray(), lastPct };

      cleanup = () => {
        cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); renderer.dispose(); pmrem.dispose();
        scene.traverse((o) => { const m = o as InstanceType<typeof THREE.Mesh>; if (m.geometry) m.geometry.dispose(); });
        if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      };
    })().catch(() => {});

    return () => { disposed = true; cleanup(); };
  }, []);

  return <div ref={host} style={{ position: 'absolute', inset: 0, opacity: ready ? 1 : 0, transition: 'opacity .8s' }} aria-hidden />;
}
