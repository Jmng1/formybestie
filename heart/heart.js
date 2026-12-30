// Purple ribbon heart, controlled by app.js through Heart.start() / Heart.stop()
window.Heart = (() => {
const canvas = document.getElementById('heart-canvas');
const ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const W = 968, H = 1036;
const rand = (a, b) => a + Math.random() * (b - a);

function layer(w = W, h = H) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

const PATHS = [
  [0.5,2.0,70, 385,890,340,800,270,690,150,570,85,460,70,350,110,240,200,160,330,120,440,105,515,160,540,250],
  [0.7,2.1,55, 410,895,370,800,345,720,275,610,180,530,120,450,95,360,130,260,230,170,360,135,470,165,515,260,505,350],
  [1.0,1.5,60, 385,850,360,760,355,670,300,560,215,480,130,420,120,340],
  [1.3,1.6,48, 370,800,350,720,290,640,240,590,160,540,100,440,85,320],
  [0.9,2.2,75, 390,860,480,780,610,720,720,640,810,540,890,450,920,350,880,250,780,180,660,180,560,240,500,350],
  [1.4,2.2,55, 390,850,470,730,600,710,720,670,790,590,810,510,890,420,900,320,830,230,730,195,620,230,545,330,540,420],
  [1.8,1.5,55, 340,830,390,770,470,730,590,650,640,590,730,560,830,510,895,420],
  [2.2,1.2,40, 365,730,390,680,470,640,560,610,650,600],
  [2.8,1.8,60, 505,330,480,220,390,160,280,165,215,240,225,320,295,360,360,335,370,290,335,265,305,290,320,315],
  [3.2,1.4,45, 530,240,525,330,495,420,450,480,405,465,400,415,430,385,455,395,440,420],
  [3.3,1.4,55, 840,420,830,310,750,250,660,260,620,320,620,370,650,390],
  [3.6,1.4,60, 890,310,930,370,880,480,790,520,710,520,680,480],
  [3.9,0.8,40, 760,370,720,420,640,450],
  [2.4,1.6,55, 600,700,520,790,490,880,450,915,390,910,340,860,335,800,370,760],
  [3.8,1.0,40, 490,850,470,800,425,790,405,830,420,850,445,840]
];

function spline(p) {
  const pts = [];
  for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], d = pts[i + 2] || c;
    for (let j = 0; j < 20; j++) {
      const t = j / 20;
      out.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const trails = PATHS.map(([start, dur, width, ...p]) => ({ start, dur, width, pts: spline(p), line: 0, body: 0 }));

// Tie every outline point to its closest lines, so each line can float on its own
function bind(list) {
  const tiny = p => {
    const xs = p.filter((_, i) => i % 2 === 0), ys = p.filter((_, i) => i % 2);
    return Math.max(...xs) - Math.min(...xs) < 24 && Math.max(...ys) - Math.min(...ys) < 24;
  };
  return list.filter(p => !tiny(p)).map(p => {
    const verts = [];
    let closest = Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i], y = p[i + 1];
      const near = trails.map((tr, id) => {
        let d = Infinity;
        for (let j = 0; j < tr.pts.length; j += 4)
          d = Math.min(d, (tr.pts[j][0] - x) ** 2 + (tr.pts[j][1] - y) ** 2);
        closest = Math.min(closest, d);
        return [id, 1 / (d + 120) ** 2];
      }).sort((m, n) => n[1] - m[1]).slice(0, 3);
      const sum = near.reduce((m, n) => m + n[1], 0);
      verts.push({ x, y, near: near.map(([id, k]) => [id, k / sum]) });
    }
    const xs = verts.map(v => v.x), ys = verts.map(v => v.y);
    const small = Math.max(...xs) - Math.min(...xs) < 55 && Math.max(...ys) - Math.min(...ys) < 55;
    return closest < (small ? 900 : 2500) ? verts : null; // drop stray blobs far from any line
  }).filter(Boolean);
}
const parts = { ribbon: bind(SHAPES.ribbon), bright: bind(SHAPES.bright), shine: bind(SHAPES.shine) };

let drift = [];
const float = (i, t) => [Math.sin(t * 0.8 + i * 1.9) * 6, Math.sin(t * 0.6 + i * 2.7) * 8];

function fillShapes(c, list, color) {
  c.beginPath();
  for (const verts of list) {
    const pts = verts.map(v => {
      let x = v.x, y = v.y;
      for (const [id, k] of v.near) { x += drift[id][0] * k; y += drift[id][1] * k; }
      return [x, y];
    });
    // curve through the midpoints for smooth edges
    const mid = i => {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    c.moveTo(...mid(pts.length - 1));
    pts.forEach((q, i) => c.quadraticCurveTo(...q, ...mid(i)));
  }
  c.fillStyle = color;
  c.fill('evenodd');
}

const [art, a] = layer();
const [lines, la] = layer();
const [lineMask, lm] = layer();
const [bodyMask, bm] = layer();
const [shown, sh] = layer();
const [stage, st] = layer();
const [bloom, bl] = layer(W / 4, H / 4);

function extend(m, tr, key, time) {
  const q = Math.min(Math.max((time - tr.start) / tr.dur, 0), 1);
  const end = Math.floor(q * q * (3 - 2 * q) * (tr.pts.length - 1));
  if (end <= tr[key]) return;
  m.lineCap = m.lineJoin = 'round';
  m.lineWidth = tr.width + 16;
  m.beginPath();
  for (let i = tr[key]; i <= end; i++) m.lineTo(...tr.pts[i]);
  m.stroke();
  tr[key] = end;
}

function reveal(source, mask) {
  sh.globalCompositeOperation = 'source-over';
  sh.clearRect(0, 0, W, H);
  sh.drawImage(source, 0, 0);
  sh.globalCompositeOperation = 'destination-in';
  sh.drawImage(mask, 0, 0);
  st.drawImage(shown, 0, 0);
}

// 0 to 1 with a gentle start and finish
const ease = v => {
  const q = Math.min(Math.max(v, 0), 1);
  return q * q * (3 - 2 * q);
};

// A soft white streak along one line, fading toward its tail
function streak(tr, id, head, length, strength) {
  const [dx, dy] = drift[id];
  const last = tr.pts.length - 1;
  for (let i = Math.max(head - length, 1); i <= Math.min(head, last); i += 2) {
    const k = 1 - (head - i) / length;
    const soft = Math.sin(Math.PI * Math.min(k, 0.999) ** 1.5);
    const [x1, y1] = tr.pts[Math.max(i - 2, 0)], [x2, y2] = tr.pts[i];
    st.strokeStyle = `rgba(255,248,255,${soft * strength})`;
    st.lineWidth = 2 + 6 * soft;
    st.beginPath();
    st.moveTo(x1 + dx, y1 + dy);
    st.lineTo(x2 + dx, y2 + dy);
    st.stroke();
  }
}

function drawHeart(t) {
  drift = trails.map((_, i) => float(i, t));
  a.clearRect(0, 0, W, H);
  la.clearRect(0, 0, W, H);
  fillShapes(a, parts.ribbon, 'rgba(138,48,214,.82)');
  fillShapes(a, parts.bright, 'rgba(176,82,255,.85)');
  fillShapes(la, parts.shine, 'rgba(232,212,255,.94)');

  for (const tr of trails) {
    extend(lm, tr, 'line', t);
    extend(bm, tr, 'body', t - 0.45);
  }
  st.clearRect(0, 0, W, H);
  if (t <= 6) {
    reveal(art, bodyMask);
    reveal(lines, lineMask);
  }
  if (t > 5) {
    st.globalAlpha = Math.min(t - 5, 1);
    st.drawImage(art, 0, 0);
    st.drawImage(lines, 0, 0);
    st.globalAlpha = 1;
  }

  st.save();
  st.lineCap = 'butt';
  st.globalCompositeOperation = 'lighter';
  trails.forEach((tr, id) => {
    const last = tr.pts.length - 1;
    // glowing tip while the line is first being drawn, easing in and out
    if (tr.line > 0 && tr.line < last)
      streak(tr, id, tr.line, 45, 0.8 * ease(tr.line / 50) * ease((last - tr.line) / 60));

    // slow surges: each starts from the base, fades in, climbs, then fades away
    const age = t - 6 - (id % 7) * 0.7;
    if (age > 0) {
      const up = tr.pts[0][1] >= tr.pts[last][1] ? tr : { pts: [...tr.pts].reverse() };
      const length = Math.round(tr.pts.length * 0.4);
      const phase = (age / 6) % 1;
      const envelope = ease(phase / 0.3) * ease((1 - phase) / 0.35);
      streak(up, id, Math.round(phase * (tr.pts.length + length * 0.6)), length, 0.5 * envelope);
    }
  });
  st.restore();

  bl.clearRect(0, 0, bloom.width, bloom.height);
  bl.filter = 'blur(3px)';
  bl.drawImage(stage, 0, 0, bloom.width, bloom.height);
}

// Soft, cloudy smoke texture built from layered noise
function makeSmoke() {
  const [out, o] = layer(512, 512);
  for (let i = 0; i < 70; i++) {
    const x = rand(0, 512), y = rand(0, 512), r = rand(30, 100);
    // repeat above and below so the texture scrolls without a seam
    for (const yy of [y - 512, y, y + 512]) {
      const g = o.createRadialGradient(x, yy, 0, x, yy, r);
      g.addColorStop(0, 'rgba(178,120,225,.16)');
      g.addColorStop(1, 'rgba(178,120,225,0)');
      o.fillStyle = g;
      o.fillRect(x - r, yy - r, r * 2, r * 2);
    }
  }
  return out;
}
const smoke = [makeSmoke(), makeSmoke()];
// the smoke is pre-drawn, so draw it again when the theme changes
addEventListener('themechange', () => smoke.splice(0, 2, makeSmoke(), makeSmoke()));
const [fog, f] = layer();

function drawFog(t) {
  f.globalCompositeOperation = 'source-over';
  f.clearRect(0, 0, W, H);
  smoke.forEach((s, i) => {
    const y = -((t * (22 + i * 14)) % H);
    const x = Math.sin(t * 0.3 + i * 2) * 60 - 80;
    for (let k = 0; k < 2; k++) {
      f.drawImage(s, x, y + k * H, W + 160, H);
    }
  });
  // fade the smoke toward the edges
  f.globalCompositeOperation = 'destination-in';
  const g = f.createRadialGradient(484, 470, 120, 484, 470, 470);
  g.addColorStop(0, '#000');
  g.addColorStop(1, 'transparent');
  f.fillStyle = g;
  f.fillRect(0, 0, W, H);
}

const bits = Array.from({ length: 55 }, () => ({
  x: rand(60, 910), y: rand(90, 900), r: rand(3, 9), p: rand(0, 6.28), star: Math.random() < 0.4
}));

let w, h, dpr, scale;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  w = canvas.clientWidth; h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  scale = Math.min(w / W, h / H);
}

let start, frame;
function draw(ms) {
  start ??= ms;
  // skip the heavy drawing while the heart is scrolled out of view
  if (!calm && canvas.getBoundingClientRect().bottom < 0) {
    frame = requestAnimationFrame(draw);
    return;
  }
  const t = calm ? 30 : (ms - start) / 1000;
  const fade = Math.min(t / 3.5, 1);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.translate((w - W * scale) / 2, (h - H * scale) / 2);
  ctx.scale(scale, scale);

  ctx.globalAlpha = fade;
  const g = ctx.createRadialGradient(484, 470, 0, 484, 470, 470);
  g.addColorStop(0, 'rgba(100,25,150,.65)');
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  drawFog(t);
  ctx.drawImage(fog, 0, 0);
  ctx.globalAlpha = 1;

  drawHeart(t);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55;
  ctx.drawImage(bloom, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(stage, 0, 0);

  // a thinner veil of smoke drifting in front of the heart
  drawFog(t * 1.4 + 37);
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.45 * fade;
  ctx.drawImage(fog, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  if (t > 3.5) {
    for (const b of bits) {
      const alpha = 0.5 + 0.5 * Math.sin(t * 2 + b.p);
      const y = b.y + Math.sin(t * 0.7 + b.p) * 10;
      ctx.fillStyle = ctx.strokeStyle = b.star
        ? `rgba(245,235,255,${alpha})` : `rgba(180,90,255,${alpha})`;
      ctx.beginPath();
      if (b.star) {
        ctx.moveTo(b.x - b.r, y); ctx.lineTo(b.x + b.r, y);
        ctx.moveTo(b.x, y - b.r); ctx.lineTo(b.x, y + b.r);
        ctx.stroke();
      } else {
        ctx.moveTo(b.x, y - b.r);
        ctx.lineTo(b.x + b.r, y + b.r * 0.4);
        ctx.lineTo(b.x - b.r * 0.6, y + b.r * 0.6);
        ctx.fill();
      }
    }
  }

  if (!calm) frame = requestAnimationFrame(draw);
}

addEventListener('resize', () => {
  resize();
  if (calm && start !== undefined) frame = requestAnimationFrame(draw);
});

function stop() {
  cancelAnimationFrame(frame);
}

// Replays the drawing intro from the beginning
function play() {
  stop();
  start = undefined;
  for (const tr of trails) tr.line = tr.body = 0;
  lm.clearRect(0, 0, W, H);
  bm.clearRect(0, 0, W, H);
  resize();
  frame = requestAnimationFrame(draw);
}

return { start: play, stop };
})();
