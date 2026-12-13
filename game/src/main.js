// Lantern Tide — fish a mountain lake from a lantern-lit dock, dawn to dark.
// Cast with a power meter, let the lure sink to a depth zone, hook what
// lives there, and reel it in against its own habits without snapping the
// line. Sell the catch, upgrade rod, bait and lantern, and keep a log of
// the best of every species. Keyboard and mouse, offline, no assets.
import { makeRng, clamp, lerp } from './rng.js';
import { SPECIES, pickSpecies, rollWeight } from './fish.js';
import { sfx } from './audio.js';

const W = 1280; const H = 720; const SURFACE = 300; const BED = 688;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed') || 7));
const shot = params.get('shot');

const UPGRADES = [
  { id: 'rod', name: 'Rod', levels: ['Bamboo Rod', 'Cedar Rod', 'Carbon Rod', 'Lanternwood Rod'], prices: [0, 40, 120, 300] },
  { id: 'bait', name: 'Bait', levels: ['Worms', 'Glow Grubs', 'Silver Spoon', 'Moon Moth'], prices: [0, 35, 110, 260] },
  { id: 'lamp', name: 'Lantern', levels: ['Candle Lantern', 'Oil Lantern', 'Storm Lantern', 'Dawn Lantern'], prices: [0, 30, 100, 240] },
];

const S = {
  mode: 'title', // title | aim | cast | wait | bite | reel | caught | shop | log | dayend
  t: 0, day: 1, clock: 0.22, // 0 dawn .. 1 deep night; a day of fishing
  money: 12, casts: 0, caught: 0, escaped: 0,
  basket: [], log: {}, upgrades: { rod: 0, bait: 0, lamp: 0 },
  power: 0, powerDir: 1, charging: false,
  bobber: null, lureDepth: 0, waitTimer: 0, biteTimer: 0,
  fish: null, tension: 0, progress: 0, holding: false, fightT: 0,
  lastCatch: null, message: '', messageT: 0,
  weather: 'clear', weatherT: 40,
  ripples: [], particles: [], fireflies: [], swimmers: [],
  shopSel: 0,
};
for (let i = 0; i < 26; i += 1) S.fireflies.push({ x: rng() * W, y: 120 + rng() * 220, p: rng() * 6.28 });
for (let i = 0; i < 14; i += 1) {
  const sp = SPECIES[Math.floor(rng() * 6)];
  S.swimmers.push({ sp, x: rng() * W, depth: sp.depth + (rng() - 0.5) * 0.12, dir: rng() < 0.5 ? -1 : 1, speed: 14 + rng() * 26, p: rng() * 6.28, size: 0.7 + rng() * 0.7 });
}

function say(text) { S.message = text; S.messageT = 3.2; statusEl.textContent = text; }
function dark() { return S.clock > 0.72; }
function rodTip() { return { x: 268, y: 196 }; }

function startCast() {
  S.mode = 'cast'; S.casts += 1;
  const dist = 260 + S.power * 640;
  S.bobber = { x: rodTip().x, y: rodTip().y, tx: rodTip().x + dist, t: 0, landed: false };
  sfx.cast();
}
function landBobber() {
  S.bobber.landed = true; S.mode = 'wait'; S.lureDepth = 0;
  S.waitTimer = 2.2 + rng() * 4.5 - S.upgrades.bait * 0.5;
  ripple(S.bobber.tx, 26); sfx.splash();
  say('The lure sinks... watch the bobber. Press SPACE to lift it early.');
}
function hookFish() {
  const sp = pickSpecies(rng, S.lureDepth, dark(), S.weather === 'rain');
  const kg = rollWeight(rng, sp);
  S.fish = { sp, kg, x: S.bobber.tx, depth: S.lureDepth, burst: 0, burstT: 1 + rng() * 2 };
  S.mode = 'reel'; S.tension = 0.35; S.progress = 0; S.fightT = 0;
  say(`Hooked a ${sp.name}! Hold SPACE to reel, ease off when the line screams.`);
}
function landFish() {
  const { sp, kg } = S.fish;
  const value = Math.round(sp.value * (0.6 + kg / sp.kg[1]));
  const record = !S.log[sp.id] || kg > S.log[sp.id].kg;
  if (record) S.log[sp.id] = { kg, day: S.day };
  S.basket.push({ sp, kg, value });
  S.lastCatch = { sp, kg, value, record };
  S.caught += 1; S.mode = 'caught'; S.fish = null; S.bobber = null;
  ripple(300, 40); sfx.catchIt();
  say(`Caught a ${sp.name}, ${kg.toFixed(2)} kg, worth ${value} coins.`);
}
function loseFish(why) {
  S.escaped += 1; S.mode = 'aim'; S.fish = null; S.bobber = null; S.power = 0;
  if (why === 'snap') sfx.snap();
  say(why === 'snap' ? 'The line snapped! Ease off when tension runs red.' : 'It slipped the hook...');
}
function sellBasket() {
  const total = S.basket.reduce((a, f) => a + f.value, 0);
  if (total > 0) { S.money += total; S.basket = []; sfx.coin(); say(`Sold the basket for ${total} coins.`); }
  return total;
}
function ripple(x, r) { S.ripples.push({ x, r: 4, max: r, a: 0.7 }); }
function spray(x, y, n, color) {
  for (let i = 0; i < n; i += 1) S.particles.push({
    x, y, vx: (rng() - 0.5) * 160, vy: -60 - rng() * 140, life: 0.7, color,
  });
}

function update(dt) {
  S.t += dt;
  if (S.messageT > 0) S.messageT -= dt;
  if (S.mode !== 'title') S.clock = Math.min(1, S.clock + dt / 420);
  S.weatherT -= dt;
  if (S.weatherT <= 0) {
    S.weather = rng() < 0.35 ? 'rain' : 'clear';
    S.weatherT = 45 + rng() * 60;
    if (S.weather === 'rain') say('Rain moves in — surface fish grow bold.');
  }
  if (S.weather === 'rain' && rng() < dt * 14) { ripple(rng() * W, 12 + rng() * 16); sfx.rainTick(); }
  for (const r of S.ripples) { r.r += dt * 46; r.a -= dt * 0.5; }
  S.ripples = S.ripples.filter((r) => r.a > 0 && r.r < r.max + 30);
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt; }
  S.particles = S.particles.filter((p) => p.life > 0);
  for (const f of S.swimmers) {
    f.x += f.dir * f.speed * dt; f.p += dt * 3;
    if (f.x < 330) f.dir = 1; if (f.x > W - 40) f.dir = -1;
  }
  if (S.clock >= 1 && S.mode !== 'dayend' && S.mode !== 'title') {
    S.mode = 'dayend'; say('Darkness settles. The day is done.');
  }

  if (S.mode === 'aim' && S.charging) {
    S.power += S.powerDir * dt * 1.15;
    if (S.power > 1) { S.power = 1; S.powerDir = -1; }
    if (S.power < 0) { S.power = 0; S.powerDir = 1; }
  } else if (S.mode === 'cast' && S.bobber) {
    S.bobber.t += dt * 1.5;
    const t = Math.min(1, S.bobber.t);
    S.bobber.x = lerp(rodTip().x, S.bobber.tx, t);
    S.bobber.y = lerp(rodTip().y, SURFACE, t) - Math.sin(t * Math.PI) * 130;
    if (t >= 1) landBobber();
  } else if (S.mode === 'wait') {
    // The lure sinks toward the bed; deeper water, different fish.
    const sink = 0.055 + S.upgrades.bait * 0.012;
    S.lureDepth = Math.min(0.97, S.lureDepth + sink * dt);
    S.waitTimer -= dt;
    if (rng() < dt * 0.8) ripple(S.bobber.tx, 16);
    if (S.waitTimer <= 0) {
      S.mode = 'bite'; S.biteTimer = 0.85; sfx.bite();
      ripple(S.bobber.tx, 34); spray(S.bobber.tx, SURFACE, 10, '#cfe8ff');
      say('Bite! Press SPACE now!');
    }
  } else if (S.mode === 'bite') {
    S.biteTimer -= dt;
    if (S.biteTimer <= 0) loseFish('slip');
  } else if (S.mode === 'reel' && S.fish) {
    S.fightT += dt;
    const f = S.fish;
    f.burstT -= dt;
    if (f.burstT <= 0) { // species habit: a sudden answer is needed
      f.burst = f.sp.habit === 'calm' ? 0.35 : 1;
      f.burstT = 1.6 + rng() * 2.2;
      if (f.sp.habit === 'jumper') spray(f.x, SURFACE, 16, '#e8f4ff');
      if (f.sp.habit === 'diver') f.depth = Math.min(0.97, f.depth + 0.16);
      if (f.sp.habit === 'dasher') f.x = Math.min(W - 60, f.x + 70);
    }
    f.burst = Math.max(0, f.burst - dt * 1.4);
    const rodHelp = 1 - S.upgrades.rod * 0.14;
    const pull = f.sp.pull * (0.55 + f.burst * 0.9) * rodHelp;
    if (S.holding) {
      S.tension += dt * (0.34 + pull * 0.5);
      S.progress += dt * (0.16 - pull * 0.045) * (S.tension > 0.85 ? 0.4 : 1);
      if (rng() < dt * 22) sfx.click();
      f.x -= dt * 46;
    } else {
      S.tension -= dt * 0.55;
      S.progress -= dt * 0.03;
      f.x += dt * 26 * pull;
    }
    S.tension = clamp(S.tension, 0, 1.15);
    S.progress = clamp(S.progress, 0, 1);
    f.x = clamp(f.x, 320, W - 50);
    if (rng() < dt * 6) ripple(f.x, 22);
    if (S.tension >= 1.12) loseFish('snap');
    else if (S.progress >= 1 || f.x <= 326) landFish();
  }
}

// ---- drawing -------------------------------------------------------------
function skyColors() {
  const stops = [
    [0.0, '#f7c98b', '#e88ca0'], [0.25, '#a8d4e6', '#e8f0d8'],
    [0.55, '#8fc3dd', '#dfe9c9'], [0.78, '#e8936b', '#7a5a8e'],
    [1.0, '#1c2a4a', '#0e1830'],
  ];
  for (let i = 1; i < stops.length; i += 1) {
    if (S.clock <= stops[i][0]) {
      const t = (S.clock - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      return [mix(stops[i - 1][1], stops[i][1], t), mix(stops[i - 1][2], stops[i][2], t)];
    }
  }
  return [stops.at(-1)[1], stops.at(-1)[2]];
}
function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}
function drawFishShape(x, y, size, dir, sp, alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * size, size); ctx.globalAlpha = alpha;
  ctx.fillStyle = sp.body;
  ctx.beginPath(); ctx.ellipse(0, 0, 26, 11, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = sp.fin;
  ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-40, -13); ctx.lineTo(-40, 13); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(6, -19); ctx.lineTo(12, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(4, 3, 16, 5, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#14202c'; ctx.beginPath(); ctx.arc(17, -3, 3, 0, 6.29); ctx.fill();
  if (sp.night) { ctx.fillStyle = 'rgba(140,255,230,0.9)'; ctx.beginPath(); ctx.arc(-6, 2, 3.4, 0, 6.29); ctx.fill(); }
  ctx.restore();
}
function drawScene() {
  const [top, horizon] = skyColors();
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE);
  sky.addColorStop(0, top); sky.addColorStop(1, horizon);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, SURFACE);
  // sun / moon travelling the day
  const sunX = lerp(180, 1120, S.clock); const sunY = 240 - Math.sin(S.clock * Math.PI) * 170;
  ctx.fillStyle = dark() ? '#e8ecf4' : '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, dark() ? 24 : 34, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,200,0.25)';
  ctx.beginPath(); ctx.arc(sunX, sunY, 58, 0, 6.29); ctx.fill();
  // mountain layers
  for (const [base, amp, col] of [[SURFACE, 150, 'rgba(70,100,120,0.55)'], [SURFACE, 95, 'rgba(46,78,88,0.8)']]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, base);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, base - amp * (0.45 + 0.55 * Math.abs(Math.sin(x * 0.004 + amp))));
    ctx.lineTo(W, base); ctx.closePath(); ctx.fill();
  }
  // pine shore
  ctx.fillStyle = '#23483c';
  for (let x = 330; x < W; x += 34) {
    const h = 34 + 26 * Math.abs(Math.sin(x * 1.7));
    ctx.beginPath(); ctx.moveTo(x, SURFACE); ctx.lineTo(x + 11, SURFACE - h); ctx.lineTo(x + 22, SURFACE); ctx.fill();
  }
  // water: surface sheen, then the cross-section down to the bed
  const water = ctx.createLinearGradient(0, SURFACE, 0, H);
  water.addColorStop(0, dark() ? '#1d4258' : '#3d7d96');
  water.addColorStop(0.45, dark() ? '#14304a' : '#2a5f7c');
  water.addColorStop(1, '#0d2438');
  ctx.fillStyle = water; ctx.fillRect(0, SURFACE, W, H - SURFACE);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(0, SURFACE, W, 3);
  // depth zone hints
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = '12px system-ui';
  for (const [d, label] of [[0.15, 'shallows'], [0.5, 'midwater'], [0.88, 'the deep']]) {
    ctx.fillText(label, W - 86, SURFACE + d * (BED - SURFACE));
  }
  // weeds and bed stones
  ctx.strokeStyle = 'rgba(60,140,90,0.75)'; ctx.lineWidth = 4;
  for (let x = 350; x < W - 30; x += 46) {
    const sway = Math.sin(S.t * 1.3 + x) * 7;
    ctx.beginPath(); ctx.moveTo(x, BED + 22);
    ctx.quadraticCurveTo(x + sway, BED - 40, x + sway * 1.6, BED - 78 - (x % 50)); ctx.stroke();
  }
  ctx.fillStyle = '#33475c';
  for (let x = 320; x < W; x += 58) { ctx.beginPath(); ctx.ellipse(x, BED + 26, 34, 13, 0, 0, 6.29); ctx.fill(); }
  // ambient fish
  for (const f of S.swimmers) {
    const y = SURFACE + f.depth * (BED - SURFACE) + Math.sin(f.p) * 5;
    drawFishShape(f.x, y, f.size, f.dir, f.sp, 0.85);
  }
  for (const r of S.ripples) {
    ctx.strokeStyle = `rgba(220,240,255,${Math.max(0, r.a)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, SURFACE + 4, r.r, r.r * 0.22, 0, 0, 6.29); ctx.stroke();
  }
  drawDock();
  if (S.bobber) drawLine();
  if (S.fish) {
    const y = SURFACE + S.fish.depth * (BED - SURFACE);
    const size = 0.9 + S.fish.kg * 0.16;
    drawFishShape(S.fish.x, y, size, -1, S.fish.sp);
  }
  for (const p of S.particles) { ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 3, 3); }
  if (S.weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,225,255,0.4)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 130; i += 1) {
      const x = ((i * 173 + S.t * 620) % (W + 80)) - 40;
      const y = ((i * 97 + S.t * 900) % H);
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
  }
  if (dark()) for (const f of S.fireflies) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(S.t * 1.6 + f.p));
    ctx.fillStyle = `rgba(255,240,160,${a})`;
    ctx.beginPath(); ctx.arc(f.x + Math.sin(S.t + f.p) * 14, f.y + Math.cos(S.t * 0.8 + f.p) * 8, 2.4, 0, 6.29); ctx.fill();
  }
}
function drawDock() {
  // posts and planks
  ctx.fillStyle = '#5a4030';
  for (const x of [70, 170, 270]) ctx.fillRect(x, 268, 14, 150);
  ctx.fillStyle = '#7a5a3e'; ctx.fillRect(30, 256, 300, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = 44; x < 330; x += 38) ctx.fillRect(x, 256, 3, 16);
  // lantern post with a warm pool of light
  ctx.fillStyle = '#4a3428'; ctx.fillRect(52, 168, 8, 92);
  const glow = 60 + S.upgrades.lamp * 34;
  const g = ctx.createRadialGradient(56, 158, 4, 56, 158, glow);
  g.addColorStop(0, 'rgba(255,205,110,0.75)'); g.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(56, 158, glow, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd98a'; ctx.fillRect(46, 146, 20, 24);
  ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 3; ctx.strokeRect(46, 146, 20, 24);
  // the angler
  const ax = 218; const ay = 256;
  ctx.strokeStyle = '#26313d'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay - 62); ctx.lineTo(ax - 4, ay - 6); ctx.stroke(); // legs
  ctx.beginPath(); ctx.moveTo(ax + 14, ay - 60); ctx.lineTo(ax + 20, ay - 4); ctx.stroke();
  ctx.fillStyle = '#b6543c'; ctx.beginPath(); ctx.ellipse(ax + 4, ay - 84, 21, 30, 0.18, 0, 6.29); ctx.fill(); // coat
  ctx.fillStyle = '#e8b98d'; ctx.beginPath(); ctx.arc(ax + 12, ay - 122, 14, 0, 6.29); ctx.fill(); // head
  ctx.fillStyle = '#e3c26a'; ctx.beginPath(); ctx.ellipse(ax + 12, ay - 132, 26, 7, 0, 0, 6.29); ctx.fill(); // hat brim
  ctx.fillRect(ax - 2, ay - 146, 28, 15);
  // rod, bent by whatever is happening
  const bend = S.mode === 'reel' ? S.tension * 46 : S.charging ? S.power * 22 : 6;
  ctx.strokeStyle = '#3d2c1c'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(ax + 16, ay - 96);
  ctx.quadraticCurveTo(rodTip().x - 24, rodTip().y - 8 + bend * 0.4, rodTip().x, rodTip().y + bend);
  ctx.stroke();
  ctx.strokeStyle = '#26313d'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(ax + 12, ay - 98); ctx.lineTo(ax + 34, ay - 88); ctx.stroke(); // arm
  // crate of the day's basket
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(96, 224, 52, 32);
  ctx.strokeStyle = '#5f472c'; ctx.lineWidth = 3; ctx.strokeRect(96, 224, 52, 32);
  if (S.basket.length) drawFishShape(122, 222, 0.55, 1, S.basket[S.basket.length - 1].sp);
}
function drawLine() {
  const tip = rodTip();
  const bend = S.mode === 'reel' ? S.tension * 46 : 6;
  let end;
  if (S.mode === 'reel' && S.fish) end = { x: S.fish.x + 24, y: SURFACE + S.fish.depth * (BED - SURFACE) };
  else if (S.mode === 'wait' || S.mode === 'bite') end = { x: S.bobber.tx, y: SURFACE + S.lureDepth * (BED - SURFACE) };
  else end = { x: S.bobber.x, y: S.bobber.y };
  ctx.strokeStyle = S.mode === 'reel' && S.tension > 0.85 ? 'rgba(255,120,110,0.95)' : 'rgba(240,248,255,0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y + bend);
  const sag = S.mode === 'reel' ? 4 : 42;
  ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag, end.x, end.y);
  ctx.stroke();
  if (S.mode === 'wait' || S.mode === 'bite') {
    // bobber on the surface, glowing lure below
    const dip = S.mode === 'bite' ? 9 : Math.sin(S.t * 3) * 2.5;
    ctx.fillStyle = '#e84c3d'; ctx.beginPath(); ctx.arc(S.bobber.tx, SURFACE + dip, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(S.bobber.tx, SURFACE + dip - 4, 5, 0, 6.29); ctx.fill();
    const lg = ctx.createRadialGradient(end.x, end.y, 1, end.x, end.y, 30 + S.upgrades.bait * 8);
    lg.addColorStop(0, 'rgba(255,230,150,0.9)'); lg.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(end.x, end.y, 30 + S.upgrades.bait * 8, 0, 6.29); ctx.fill();
    if (S.mode === 'bite') {
      ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 54px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('!', S.bobber.tx, SURFACE - 34); ctx.textAlign = 'left';
    }
  }
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10,24,36,0.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,110,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}
function drawHud() {
  panel(18, 16, 478, 64);
  ctx.fillStyle = '#ffe9bd'; ctx.font = 'bold 21px system-ui';
  const basketValue = S.basket.reduce((a, f) => a + f.value, 0);
  ctx.fillText(`Day ${S.day}   🪙 ${S.money}   🎣 ${S.caught} caught   🧺 ${S.basket.length} (${basketValue}c)`, 36, 44);
  // clock arc
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(456, 48, 17, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  const a = Math.PI + S.clock * Math.PI;
  ctx.beginPath(); ctx.arc(456 + Math.cos(a) * 17, 48 + Math.sin(a) * 17, 5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#cfe3ee'; ctx.font = '15px system-ui';
  ctx.fillText(S.weather === 'rain' ? '🌧 rain — bold surface fish' : dark() ? '🌙 night — glowfish stir' : '☀ fair weather', 36, 68);
  if (S.messageT > 0 && S.message) {
    ctx.font = 'bold 19px system-ui';
    const w = ctx.measureText(S.message).width + 36;
    panel((W - w) / 2, H - 58, w, 42);
    ctx.fillStyle = '#fff3d6'; ctx.textAlign = 'center';
    ctx.fillText(S.message, W / 2, H - 31); ctx.textAlign = 'left';
  }
  ctx.fillStyle = 'rgba(230,242,248,0.85)'; ctx.font = '14px system-ui';
  ctx.fillText('SPACE cast / hook / reel · B shop · L log · ↑↓ choose · Enter buy', 18, H - 14);
}
function drawAim() {
  if (S.mode !== 'aim') return;
  panel(470, 96, 340, 74);
  ctx.fillStyle = '#ffe9bd'; ctx.font = 'bold 17px system-ui';
  ctx.fillText(S.charging ? 'Release to cast!' : 'Hold SPACE to charge the cast', 492, 124);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(492, 136, 296, 18);
  const grad = ctx.createLinearGradient(492, 0, 788, 0);
  grad.addColorStop(0, '#7fd08a'); grad.addColorStop(0.65, '#ffd94d'); grad.addColorStop(1, '#e86a4d');
  ctx.fillStyle = grad; ctx.fillRect(492, 136, 296 * S.power, 18);
}
function drawReel() {
  if (S.mode !== 'reel' || !S.fish) return;
  const f = S.fish;
  panel(430, 84, 420, 108);
  ctx.fillStyle = '#ffe9bd'; ctx.font = 'bold 20px system-ui';
  ctx.fillText(`${f.sp.name} · ${f.kg.toFixed(2)} kg`, 452, 114);
  ctx.font = '14px system-ui'; ctx.fillStyle = '#cfe3ee';
  ctx.fillText(`habit: ${f.sp.habit}${f.burst > 0.25 ? ' — it surges, ease off!' : ''}`, 452, 136);
  // tension bar with safe zone
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(452, 146, 376, 16);
  ctx.fillStyle = 'rgba(127,208,138,0.5)'; ctx.fillRect(452 + 376 * 0.25, 146, 376 * 0.5, 16);
  ctx.fillStyle = S.tension > 0.85 ? '#ff6a5e' : '#ffd94d';
  ctx.fillRect(452, 146, 376 * clamp(S.tension, 0, 1), 16);
  ctx.fillStyle = '#fff'; ctx.font = '12px system-ui'; ctx.fillText('line tension', 452, 176);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(560, 164, 268, 12);
  ctx.fillStyle = '#7fd0e8'; ctx.fillRect(560, 164, 268 * S.progress, 12);
  ctx.fillStyle = '#fff'; ctx.fillText('landed', 776, 176);
}
function drawCatchCard() {
  if (S.mode !== 'caught' || !S.lastCatch) return;
  const c = S.lastCatch;
  panel(830, 120, 400, 240);
  ctx.fillStyle = '#ffe9bd'; ctx.font = 'bold 24px system-ui';
  ctx.fillText('Caught!', 858, 162);
  drawFishShape(1030, 222, 2.1, 1, c.sp);
  ctx.font = 'bold 21px system-ui'; ctx.fillStyle = '#fff3d6';
  ctx.fillText(c.sp.name, 858, 292);
  ctx.font = '17px system-ui'; ctx.fillStyle = '#cfe3ee';
  ctx.fillText(`${c.kg.toFixed(2)} kg · worth ${c.value} coins${c.record ? ' · NEW RECORD!' : ''}`, 858, 320);
  ctx.fillText('SPACE to cast again · B to sell & upgrade', 858, 346);
}
function drawShop() {
  panel(700, 70, 540, 560);
  ctx.fillStyle = '#ffe9bd'; ctx.font = 'bold 26px system-ui';
  ctx.fillText('Dockside Shop', 732, 116);
  ctx.font = '17px system-ui'; ctx.fillStyle = '#cfe3ee';
  const basketValue = S.basket.reduce((a, f) => a + f.value, 0);
  ctx.fillText(`Coins ${S.money} · basket ${S.basket.length} fish worth ${basketValue} (Enter sells first)`, 732, 146);
  UPGRADES.forEach((u, i) => {
    const y = 196 + i * 118; const lvl = S.upgrades[u.id];
    if (i === S.shopSel) { ctx.fillStyle = 'rgba(255,205,110,0.16)'; ctx.beginPath(); ctx.roundRect(724, y - 34, 492, 104, 10); ctx.fill(); }
    ctx.fillStyle = '#fff3d6'; ctx.font = 'bold 20px system-ui';
    ctx.fillText(`${u.name}: ${u.levels[lvl]}`, 740, y);
    ctx.font = '15px system-ui'; ctx.fillStyle = '#cfe3ee';
    const blurb = { rod: 'steadier line, gentler tension', bait: 'faster bites, brighter lure', lamp: 'wider lantern light at night' }[u.id];
    ctx.fillText(blurb, 740, y + 26);
    ctx.fillText(lvl >= 3 ? 'best there is' : `next: ${u.levels[lvl + 1]} — ${u.prices[lvl + 1]} coins`, 740, y + 50);
  });
  ctx.fillStyle = '#cfe3ee'; ctx.font = '15px system-ui';
  ctx.fillText('↑↓ choose · Enter sell + buy · B or Esc back to the dock', 732, 600);
}
function drawLog() {
  panel(700, 70, 540, 560);
  ctx.fillStyle = '#ffe9bd'; ctx.font = 'bold 26px system-ui';
  ctx.fillText("Angler's Log", 732, 116);
  ctx.font = '16px system-ui';
  SPECIES.forEach((sp, i) => {
    const y = 162 + i * 50; const rec = S.log[sp.id];
    drawFishShape(782, y - 6, 0.62, 1, sp, rec ? 1 : 0.25);
    ctx.fillStyle = rec ? '#fff3d6' : 'rgba(200,215,225,0.55)';
    ctx.fillText(rec ? `${sp.name} — best ${rec.kg.toFixed(2)} kg (day ${rec.day})` : `${sp.name} — not yet caught`, 836, y);
  });
  ctx.fillStyle = '#cfe3ee';
  ctx.fillText(`Casts ${S.casts} · caught ${S.caught} · escaped ${S.escaped} · L or Esc to close`, 732, 600);
}
function drawTitle() {
  ctx.fillStyle = 'rgba(8,20,32,0.45)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9bd'; ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('Lantern Tide', W / 2, 240);
  ctx.font = '22px system-ui'; ctx.fillStyle = '#e8f2f8';
  ctx.fillText('Fish the mountain lake from first light to lantern-dark.', W / 2, 292);
  ctx.fillText('Cast far, sink deep, mind the line — every depth keeps its own fish.', W / 2, 324);
  ctx.font = 'bold 24px system-ui'; ctx.fillStyle = '#ffd94d';
  ctx.fillText('Press SPACE to take up the rod', W / 2, 410);
  ctx.font = '16px system-ui'; ctx.fillStyle = '#cfe3ee';
  ctx.fillText('Hold SPACE to charge a cast · press again at the bite · hold to reel, ease off in the red', W / 2, 452);
  ctx.fillText('B shop · L log — sell the basket, upgrade rod, bait and lantern', W / 2, 480);
  ctx.textAlign = 'left';
}
function drawDayEnd() {
  panel(340, 150, 600, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9bd'; ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText(`Day ${S.day} on the lake`, W / 2, 222);
  ctx.font = '19px system-ui'; ctx.fillStyle = '#e8f2f8';
  const basketValue = S.basket.reduce((a, f) => a + f.value, 0);
  ctx.fillText(`Caught ${S.caught} fish · escaped ${S.escaped} · basket worth ${basketValue} coins`, W / 2, 272);
  const best = Object.entries(S.log).sort((a, b) => b[1].kg - a[1].kg)[0];
  if (best) {
    const sp = SPECIES.find((s) => s.id === best[0]);
    drawFishShape(W / 2, 340, 1.7, 1, sp);
    ctx.fillText(`Finest so far: ${sp.name}, ${best[1].kg.toFixed(2)} kg`, W / 2, 402);
  }
  ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 21px system-ui';
  ctx.fillText('SPACE — sell up and fish tomorrow', W / 2, 486);
  ctx.textAlign = 'left';
}
function draw() {
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  drawScene();
  if (S.mode === 'title') drawTitle();
  else {
    drawHud(); drawAim(); drawReel(); drawCatchCard();
    if (S.mode === 'shop') drawShop();
    if (S.mode === 'log') drawLog();
    if (S.mode === 'dayend') drawDayEnd();
  }
}

// ---- input ---------------------------------------------------------------
function press() {
  if (S.mode === 'title') { S.mode = 'aim'; say('Hold SPACE to charge your cast.'); }
  else if (S.mode === 'aim') { S.charging = true; S.power = 0; S.powerDir = 1; }
  else if (S.mode === 'wait') { S.mode = 'aim'; S.bobber = null; say('Reeled the lure back in.'); }
  else if (S.mode === 'bite') hookFish();
  else if (S.mode === 'reel') S.holding = true;
  else if (S.mode === 'caught') { S.mode = 'aim'; S.power = 0; }
  else if (S.mode === 'dayend') {
    sellBasket(); S.day += 1; S.clock = 0.05; S.mode = 'aim';
    say(`Day ${S.day}. The lake is glassy and waiting.`);
  }
}
function release() {
  if (S.mode === 'aim' && S.charging) { S.charging = false; startCast(); }
  S.holding = false;
}
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space') { e.preventDefault(); press(); }
  else if (e.code === 'KeyB' && ['aim', 'caught', 'shop'].includes(S.mode)) S.mode = S.mode === 'shop' ? 'aim' : 'shop';
  else if (e.code === 'KeyL' && ['aim', 'caught', 'log'].includes(S.mode)) S.mode = S.mode === 'log' ? 'aim' : 'log';
  else if (e.code === 'Escape' && ['shop', 'log'].includes(S.mode)) S.mode = 'aim';
  else if (S.mode === 'shop' && e.code === 'ArrowDown') S.shopSel = (S.shopSel + 1) % UPGRADES.length;
  else if (S.mode === 'shop' && e.code === 'ArrowUp') S.shopSel = (S.shopSel + UPGRADES.length - 1) % UPGRADES.length;
  else if (S.mode === 'shop' && e.code === 'Enter') {
    sellBasket();
    const u = UPGRADES[S.shopSel]; const lvl = S.upgrades[u.id];
    if (lvl < 3 && S.money >= u.prices[lvl + 1]) {
      S.money -= u.prices[lvl + 1]; S.upgrades[u.id] += 1; sfx.coin();
      say(`Bought the ${u.levels[lvl + 1]}.`);
    } else if (lvl < 3) say('Not enough coins yet — the lake provides.');
  }
});
addEventListener('keyup', (e) => { if (e.code === 'Space') release(); });
canvas.addEventListener('pointerdown', press);
addEventListener('pointerup', release);
function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
addEventListener('resize', resize); resize();

// ---- screenshot scenes: real game states, seeded, for the dossier --------
if (shot) {
  S.money = 86; S.caught = 9; S.casts = 14;
  S.log = { perch: { kg: 0.94, day: 1 }, trout: { kg: 1.62, day: 1 }, pike: { kg: 3.4, day: 1 } };
  S.basket = [
    { sp: SPECIES[1], kg: 0.8, value: 6 }, { sp: SPECIES[2], kg: 1.7, value: 12 },
    { sp: SPECIES[3], kg: 1.4, value: 17 }, { sp: SPECIES[4], kg: 2.9, value: 28 },
  ];
  if (shot === 'title') { S.mode = 'title'; S.clock = 0.1; }
  if (shot === 'reel') {
    S.mode = 'reel'; S.clock = 0.68;
    S.bobber = { tx: 900, landed: true };
    S.fish = { sp: SPECIES[4], kg: 3.4, x: 880, depth: 0.55, burst: 0.8, burstT: 2 };
    S.tension = 0.72; S.progress = 0.46; spray(880, SURFACE, 22, '#e8f4ff'); ripple(880, 44);
    say('Hooked a Lantern Pike! Hold SPACE to reel, ease off when the line screams.');
  }
  if (shot === 'catch') {
    S.mode = 'caught'; S.clock = 0.3;
    S.lastCatch = { sp: SPECIES[6], kg: 2.35, value: 58, record: true };
    say('Caught a Dawn Koi, 2.35 kg, worth 58 coins.');
  }
  if (shot === 'shop') { S.mode = 'shop'; S.clock = 0.8; S.shopSel = 0; }
  if (shot === 'night') {
    S.mode = 'wait'; S.clock = 0.9; S.weather = 'rain';
    S.bobber = { tx: 940, landed: true }; S.lureDepth = 0.78; S.waitTimer = 99;
    say('The lure sinks... watch the bobber.');
  }
  window.__shotReady = true;
}
window.__game = S; // playtest hook

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!shot) update(dt); else { S.t += dt; }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
