'use client';
import { useEffect, useRef, useState } from 'react';
import Hero3D from './Hero3D';

const LOOP_MS = 16000;

/**
 * Animated hero: an EV drives in along a mountain road at dusk, parks at a wooden charging station,
 * plugs in and charges (live battery %), then drives away. Pure SVG + CSS (no assets, no network).
 * Optional real media: put a licensed photo at public/hero-ev.jpg or a short clip at public/hero-ev.mp4;
 * they are shown over the illustration automatically when they load.
 */
export default function HeroArt() {
  const [photo, setPhoto] = useState(false);
  const [video, setVideo] = useState(false);
  const pct = useRef<SVGTextElement>(null);
  const bolt = useRef<SVGGElement>(null);
  const status = useRef<SVGTextElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const t0 = performance.now();
    const paint = (p: number) => {
      const charging = p >= 0.3 && p <= 0.7;
      const v = Math.round(20 + Math.min(1, Math.max(0, (p - 0.3) / 0.4)) * 60);
      if (pct.current) { pct.current.textContent = `${v}%`; pct.current.style.opacity = charging ? '1' : '0'; }
      if (bolt.current) bolt.current.style.opacity = charging ? '0' : '1';
      if (status.current) status.current.style.opacity = charging ? '1' : '0';
    };
    if (reduce) { paint(0.5); return; }
    const tick = (now: number) => { paint(((now - t0) % LOOP_MS) / LOOP_MS); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const CABLE = 'M566 252 C528 258 562 338 524 338 C506 338 500 324 503 311';
  return (
    <>
      <svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Animation of an electric car driving to a charging station on a mountain road at dusk and charging">
        <style>{`
          .hv-car{transform:translateX(-205px);animation:hv-drive ${LOOP_MS}ms infinite}
          .hv-wheel{transform-box:fill-box;transform-origin:50% 50%;animation:hv-spin ${LOOP_MS}ms infinite}
          .hv-beam{animation:hv-beam ${LOOP_MS}ms infinite}
          .hv-on{opacity:0;animation:hv-on ${LOOP_MS}ms infinite}
          .hv-cable{stroke-dasharray:1;stroke-dashoffset:1;animation:hv-cable ${LOOP_MS}ms infinite}
          .hv-pulse{animation:hv-pulse 1.6s ease-in-out infinite}
          .hv-sweep{animation:hv-sweep 5.5s ease-in-out infinite}
          .hv-cloud{animation:hv-cloud 70s linear infinite}
          .hv-bird{animation:hv-bird 26s linear infinite}
          .hv-flow{offset-path:path('${CABLE}');animation:hv-flow 1.2s linear infinite}
          @keyframes hv-drive{0%{transform:translateX(-1000px);animation-timing-function:cubic-bezier(.16,.72,.28,1)}24%{transform:translateX(-205px)}72%{transform:translateX(-205px);animation-timing-function:cubic-bezier(.6,0,.9,.45)}96%,100%{transform:translateX(960px)}}
          @keyframes hv-spin{0%{transform:rotate(0);animation-timing-function:cubic-bezier(.16,.72,.28,1)}24%{transform:rotate(1300deg)}72%{transform:rotate(1300deg);animation-timing-function:cubic-bezier(.6,0,.9,.45)}96%,100%{transform:rotate(3300deg)}}
          @keyframes hv-beam{0%,22%{opacity:.85}30%,68%{opacity:.18}76%,96%,100%{opacity:.85}}
          @keyframes hv-on{0%,27%{opacity:0}33%,67%{opacity:1}73%,100%{opacity:0}}
          @keyframes hv-cable{0%,25%{stroke-dashoffset:1}31%,68%{stroke-dashoffset:0}74%,100%{stroke-dashoffset:1}}
          @keyframes hv-pulse{0%,100%{opacity:.55}50%{opacity:1}}
          @keyframes hv-sweep{0%{transform:translateX(-260px)}60%,100%{transform:translateX(560px)}}
          @keyframes hv-cloud{from{transform:translateX(-260px)}to{transform:translateX(1060px)}}
          @keyframes hv-bird{from{transform:translate(-80px,0)}to{transform:translate(900px,-30px)}}
          @keyframes hv-flow{from{offset-distance:0%}to{offset-distance:100%}}
          @media (prefers-reduced-motion:reduce){.hv-car,.hv-wheel,.hv-beam,.hv-cable,.hv-pulse,.hv-sweep,.hv-cloud,.hv-bird,.hv-flow,.hv-on{animation:none}.hv-on{opacity:1}.hv-cable{stroke-dashoffset:0}.hv-beam{opacity:.2}}
        `}</style>
        <defs>
          <linearGradient id="h-sky" gradientUnits="userSpaceOnUse" x1="0" y1="-300" x2="0" y2="340"><stop offset="0" stopColor="#1d2c5e" /><stop offset=".5" stopColor="#4a4f8c" /><stop offset=".75" stopColor="#c58aa0" /><stop offset=".9" stopColor="#f0a98c" /><stop offset="1" stopColor="#f7cfa4" /></linearGradient>
          <linearGradient id="h-m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6c6f9a" /><stop offset="1" stopColor="#9a86a4" /></linearGradient>
          <linearGradient id="h-m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3d4673" /><stop offset="1" stopColor="#6a5f86" /></linearGradient>
          <linearGradient id="h-m3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1f2746" /><stop offset="1" stopColor="#3a3a52" /></linearGradient>
          <linearGradient id="h-road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a3f55" /><stop offset="1" stopColor="#141827" /></linearGradient>
          <linearGradient id="h-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d3d9e6" /><stop offset=".28" stopColor="#98a2b8" /><stop offset=".62" stopColor="#5d667c" /><stop offset="1" stopColor="#2c3345" /></linearGradient>
          <linearGradient id="h-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0f1a38" /><stop offset=".6" stopColor="#38558f" /><stop offset="1" stopColor="#7c9bd0" /></linearGradient>
          <linearGradient id="h-wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#b9885a" /><stop offset=".5" stopColor="#8e6339" /><stop offset="1" stopColor="#a8784a" /></linearGradient>
          <linearGradient id="h-beamg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#dff4ff" stopOpacity=".85" /><stop offset="1" stopColor="#dff4ff" stopOpacity="0" /></linearGradient>
          <radialGradient id="h-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#3ab8ff" stopOpacity=".8" /><stop offset="1" stopColor="#3ab8ff" stopOpacity="0" /></radialGradient>
          <radialGradient id="h-tire" cx=".5" cy=".5" r=".5"><stop offset=".7" stopColor="#0b0d14" /><stop offset="1" stopColor="#1c2030" /></radialGradient>
          <filter id="h-blur"><feGaussianBlur stdDeviation="5" /></filter>
          <filter id="h-neon"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <clipPath id="h-bodyclip"><path d="M268 344 C266 322 282 312 312 308 L382 296 C408 262 444 245 494 243 L582 243 C618 246 648 272 670 296 L702 304 C720 309 726 324 724 344Z" /></clipPath>
        </defs>

        {/* sky, sun glow, stars */}
        <rect x="-1200" y="-600" width="3200" height="1050" fill="url(#h-sky)" />
        <g fill="#fff" opacity=".7">{[[60, 30], [180, 60], [300, 20], [420, 48], [540, 14], [640, 62], [730, 28], [110, 100], [360, 90]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 0.9 : 1.4} />)}</g>
        <circle cx="140" cy="215" r="70" fill="#ffd7a8" opacity=".35" filter="url(#h-blur)" />
        <g className="hv-cloud" opacity=".35"><ellipse cx="0" cy="120" rx="70" ry="9" fill="#f4c9c0" /><ellipse cx="40" cy="112" rx="42" ry="7" fill="#f4c9c0" /></g>
        <g className="hv-bird"><path d="M0 110 q8 -8 16 0 q8 -8 16 0" fill="none" stroke="#2c3350" strokeWidth="1.6" opacity=".6" /></g>

        {/* mountains */}
        <path d="M-1200 250 L-1200 300 L0 300 L0 250 L70 190 L130 225 L210 150 L290 235 L360 185 L440 245 L800 245 L2000 245 L2000 300 L0 300Z" fill="url(#h-m1)" />
        <path d="M0 290 L90 232 L170 270 L260 205 L350 275 L430 230 L520 270 L610 215 L800 290 L2000 290 L2000 340 L-1200 340 L-1200 290 L0 290Z" fill="url(#h-m2)" />
        <path d="M800 70 L800 360 L430 360 C500 330 540 300 600 290 C660 280 700 240 740 170 C760 135 780 100 800 70Z" fill="url(#h-m3)" />
        {/* winding road up the slope */}
        <path d="M470 345 C560 322 640 318 690 296 C735 276 748 245 770 205 C782 183 792 170 800 160 L800 182 C788 198 780 215 768 240 C748 285 712 306 662 324 C610 342 540 350 470 360Z" fill="#2b3046" />
        <path d="M480 352 C570 330 650 326 700 303 C742 283 758 250 780 212 L800 176" fill="none" stroke="#e9e3d2" strokeWidth="1.6" strokeDasharray="10 9" opacity=".7" />
        {[[690, 288], [722, 262], [748, 228], [770, 196]].map(([x, y], i) => <rect key={i} x={x} y={y} width="3" height="9" fill="#e8e8e8" opacity=".75" />)}
        {/* foreground road */}
        <path d="M-1200 316 L0 318 C120 326 260 330 420 338 L800 352 L2000 352 L2000 900 L-1200 900Z" fill="url(#h-road)" />
        <path d="M-1200 340 L2000 372" stroke="#e9e3d2" strokeWidth="1.4" strokeDasharray="26 22" opacity=".35" />

        {/* charging station (right side) */}
        <g transform="translate(470 0)">
          <rect x="52" y="52" width="3" height="272" fill="#cfe6ff" opacity=".35" /><rect x="58" y="52" width="3" height="272" fill="#cfe6ff" opacity=".25" />
          <path d="M60 58 L250 50 L292 70 L292 228 L276 228 L276 82 L246 70 L60 76Z" fill="url(#h-wood)" />
          <rect x="164" y="66" width="86" height="262" fill="#6b4a2c" />
          {Array.from({ length: 11 }).map((_, i) => <rect key={i} x={168 + i * 7.6} y="68" width="3.6" height="258" fill={i % 2 ? '#8f6a42' : '#7a5632'} />)}
          <path d="M262 74 L284 88 L284 232" fill="none" stroke="#3ab8ff" strokeWidth="2.2" filter="url(#h-neon)" /><path d="M64 84 L240 76" stroke="#3ab8ff" strokeWidth="2" filter="url(#h-neon)" />
          <rect x="94" y="116" width="62" height="208" rx="14" fill="url(#h-wood)" stroke="#3ab8ff" strokeWidth="2" filter="url(#h-neon)" />
          <rect x="106" y="132" width="38" height="36" rx="5" fill="#d9ecf5" />
        </g>
        {/* charger screen: bolt when idle, live % while charging */}
        <g ref={bolt} style={{ transition: 'opacity .3s' }}><path d="M595 138 l-7 14 h6 l-2 11 10-16 h-6z" fill="#1f63e6" /></g>
        <text ref={pct} x="595" y="154" textAnchor="middle" fontSize="15" fontWeight="800" fill="#16a34a" style={{ opacity: 0, transition: 'opacity .3s' }}>20%</text>
        <text ref={status} x="595" y="164" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#1f63e6" style={{ opacity: 0, transition: 'opacity .3s' }}>CHARGING</text>
        <g transform="translate(470 0)" fill="#5a3b20" opacity=".8">{Array.from({ length: 12 }).map((_, i) => <circle key={i} cx={112 + (i % 3) * 11} cy={190 + Math.floor(i / 3) * 12} r="2" />)}</g>
        <rect x="560" y="322" width="80" height="8" rx="3" fill="#2a3042" />

        {/* parked-position glow outline (only while charging) */}
        <g className="hv-on">
          <ellipse cx="290" cy="374" rx="290" ry="26" fill="url(#h-glow)" opacity=".7" filter="url(#h-blur)" />
          <path className="hv-pulse" d="M7 366 C7 350 35 344 85 346 L495 352 C535 354 553 366 539 380 C525 394 485 398 435 398 L95 394 C35 392 7 382 7 366Z" fill="none" stroke="#5fd0ff" strokeWidth="3.2" filter="url(#h-neon)" />
        </g>

        {/* the car: translate/wheels/beam animated by CSS */}
        <g className="hv-car">
          <polygon className="hv-beam" points="712,312 1100,262 1100,372" fill="url(#h-beamg)" />
          <ellipse cx="496" cy="372" rx="245" ry="13" fill="#000" opacity=".45" filter="url(#h-blur)" />
          <path d="M268 344 C266 322 282 312 312 308 L382 296 C408 262 444 245 494 243 L582 243 C618 246 648 272 670 296 L702 304 C720 309 726 324 724 344Z" fill="url(#h-body)" />
          {/* roof / glass */}
          <path d="M396 294 C418 268 448 255 492 254 L574 254 C600 257 624 276 642 296Z" fill="url(#h-glass)" />
          <path d="M520 254 L526 296" stroke="#1a2547" strokeWidth="3" />
          <path d="M404 292 C424 272 452 261 488 260" fill="none" stroke="#fff" strokeWidth="1.6" opacity=".4" />
          <path d="M470 276 C476 266 486 264 494 266 L496 290 L462 292Z" fill="#0b1226" opacity=".55" />
          {/* shoulder line, door cuts, handle, mirror */}
          <path d="M318 316 C420 304 560 302 692 311" fill="none" stroke="#f1f5ff" strokeWidth="1.8" opacity=".55" />
          <path d="M318 322 C420 314 560 312 692 320" fill="none" stroke="#1b2133" strokeWidth="1.2" opacity=".5" />
          <path d="M452 296 L450 338 M606 297 L610 338" stroke="#232a3d" strokeWidth="1.3" opacity=".7" />
          <rect x="474" y="310" width="22" height="3.2" rx="1.6" fill="#c9d1e2" /><rect x="560" y="310" width="22" height="3.2" rx="1.6" fill="#c9d1e2" />
          <path d="M640 290 l22 4 -2 7 -20 -3z" fill="#4a5368" />
          {/* wheel arches */}
          <path d="M312 344 a42 42 0 0 1 84 0Z" fill="#0b0d14" /><path d="M592 344 a42 42 0 0 1 84 0Z" fill="#0b0d14" />
          {/* underglow + sill neon */}
          <path d="M276 345 L716 345" stroke="#5fd0ff" strokeWidth="3" filter="url(#h-neon)" />
          {/* front DRL + headlight, rear light */}
          <path d="M700 305 L722 313" stroke="#bff0ff" strokeWidth="5.5" strokeLinecap="round" filter="url(#h-neon)" />
          <path d="M688 306 C704 312 716 319 722 328" fill="none" stroke="#8fe3ff" strokeWidth="2.4" filter="url(#h-neon)" />
          <rect x="268" y="316" width="12" height="5" rx="2.4" fill="#ff4a5c" filter="url(#h-neon)" />
          <path d="M702 330 L722 332" stroke="#10131d" strokeWidth="4" opacity=".6" />
          {/* moving paint reflection */}
          <g clipPath="url(#h-bodyclip)"><g className="hv-sweep"><rect x="260" y="236" width="46" height="120" fill="#fff" opacity=".22" transform="skewX(-24)" /></g></g>
          {/* wheels */}
          {[354, 634].map((x) => (
            <g key={x}>
              <circle cx={x} cy={344} r={36} fill="url(#h-tire)" />
              <circle cx={x} cy={344} r={26} fill="#2c3346" />
              <g className="hv-wheel">
                <circle cx={x} cy={344} r={24} fill="none" stroke="#5fd0ff" strokeWidth="1.6" opacity=".9" />
                {Array.from({ length: 5 }).map((_, k) => <path key={k} d={`M${x} 344 L${x + 22 * Math.cos((k * 2 * Math.PI) / 5)} ${344 + 22 * Math.sin((k * 2 * Math.PI) / 5)}`} stroke="#c3cce0" strokeWidth="4.2" strokeLinecap="round" />)}
                <circle cx={x} cy={344} r={5.5} fill="#e6ebf6" /><circle cx={x + 17} cy={344} r={1.8} fill="#5fd0ff" />
              </g>
            </g>
          ))}
          {/* charge port glow */}
          <circle className="hv-on" cx="499" cy="311" r="9" fill="#3ab8ff" opacity=".5" filter="url(#h-blur)" />
        </g>

        {/* cable + energy flow (while charging) */}
        <path d={CABLE} pathLength={1} fill="none" stroke="#0d101c" strokeWidth="5.5" strokeLinecap="round" className="hv-cable" />
        <path d={CABLE} pathLength={1} fill="none" stroke="#3ab8ff" strokeWidth="1.2" opacity=".7" className="hv-cable" />
        <g className="hv-on">{[0, 0.4, 0.8].map((d) => <circle key={d} className="hv-flow" r="2.6" fill="#8fe3ff" filter="url(#h-neon)" style={{ animationDelay: `${-d}s` }} />)}</g>
      </svg>

      <Hero3D />
      {/* optional real media (licensed): public/hero-ev.mp4 and/or public/hero-ev.jpg */}
      <video src="/hero-ev.mp4" autoPlay muted loop playsInline onCanPlay={() => setVideo(true)} onError={() => setVideo(false)} style={{ opacity: video ? 1 : 0, objectFit: 'cover', transition: 'opacity .4s', pointerEvents: 'none' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/hero-ev.jpg" alt="Electric car charging at a mountain road station" onLoad={() => setPhoto(true)} onError={() => setPhoto(false)} style={{ opacity: photo && !video ? 1 : 0, transition: 'opacity .4s', pointerEvents: 'none' }} />
    </>
  );
}
