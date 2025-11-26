/* Two-Cart momentum simulation: accurate impulse collisions (1D)
   - collision detection: when front of A >= back of B
   - collision resolution: instantaneous impulse using restitution e
   - visual compression effect for realism (cosmetic)
   - records data for graphing velocities over time
*/

// DOM
const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d');

const velGraph = document.getElementById('velGraph');
const gctx = velGraph.getContext('2d');

const m1S = document.getElementById('m1'), m2S = document.getElementById('m2');
const v1S = document.getElementById('v1'), v2S = document.getElementById('v2');
const m1Val = document.getElementById('m1Val'), m2Val = document.getElementById('m2Val');
const v1Val = document.getElementById('v1Val'), v2Val = document.getElementById('v2Val');

const typeBtns = Array.from(document.querySelectorAll('.typeBtn'));
const eCustom = document.getElementById('eVal');

const startBtn = document.getElementById('startBtn'), pauseBtn = document.getElementById('pauseBtn'), resetBtn = document.getElementById('resetBtn');
const screenshotBtn = document.getElementById('screenshotBtn');

const pBeforeEl = document.getElementById('pBefore'), pAfterEl = document.getElementById('pAfter'), pDiffEl = document.getElementById('pDiff');
const keChangeEl = document.getElementById('keChange');
const explainEl = document.getElementById('explain');

// UI labels update
[m1S,m2S].forEach(inp => inp.addEventListener('input', ()=> {
  document.getElementById(inp.id + 'Val').textContent = parseFloat(inp.value).toFixed(1);
}));
[v1S,v2S].forEach(inp => inp.addEventListener('input', ()=> {
  document.getElementById(inp.id + 'Val').textContent = parseFloat(inp.value).toFixed(2);
}));

// default restitution
let restitution = parseFloat(eCustom.value) || 0.5;

// choose type buttons
typeBtns.forEach(btn=>{
  btn.addEventListener('click', ()=>{
    typeBtns.forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    const e = parseFloat(btn.dataset.e);
    restitution = e;
    eCustom.value = e.toFixed(2);
  });
});

// allow custom adjustments
eCustom.addEventListener('input', ()=>{
  let val = parseFloat(eCustom.value);
  if (isNaN(val)) val = 0.5;
  val = Math.max(0, Math.min(1, val));
  restitution = val;
  typeBtns.forEach(b=>b.classList.remove('active'));
});

// SIM state
const TRACK_LEFT = -0.8;
const TRACK_RIGHT = 0.8;

let state = {
  m1: parseFloat(m1S.value),
  m2: parseFloat(m2S.value),
  x1: -0.6,
  x2: -0.2,
  v1: parseFloat(v1S.value),
  v2: parseFloat(v2S.value),
  t: 0
};

let running = false;
let lastTime = null;
const FIXED_DT = 0.012;
let dataLog = [];

const cartLength = 0.18;
const massToSize = (m) => 28 + Math.min(70, Math.max(0, (m - 0.2) * 12));

let compression = 0;
let compressDecay = 6.0;

let metrics = {pBefore: null, pAfter: null, keBefore: null, keAfter: null};

// helpers
function simToCanvasX(x){
  const pad = 60;
  const t = (x - TRACK_LEFT) / (TRACK_RIGHT - TRACK_LEFT);
  return pad + t * (canvas.width - pad*2);
}
function kineticEnergy(m, v){ return 0.5 * m * v * v; }
function totalMomentum(m1, v1, m2, v2){ return m1*v1 + m2*v2; }

// reset
function resetSim(){
  state.m1 = parseFloat(m1S.value);
  state.m2 = parseFloat(m2S.value);
  state.x1 = -0.6;
  state.x2 = -0.2;
  state.v1 = parseFloat(v1S.value);
  state.v2 = parseFloat(v2S.value);
  state.t = 0;

  running = false;
  lastTime = null;
  dataLog = [];
  compression = 0;
  metrics = {pBefore: null, pAfter: null, keBefore: null, keAfter: null};
  explainEl.textContent = 'Run the simulation. After collision an explanation will appear.';
  clearGraph();
  drawScene();
  updateMetricsDisplay('-','-','-','-');
}

function updateMetricsDisplay(pB, pA, pDiff, keCh){
  pBeforeEl.textContent = (typeof pB === 'number') ? pB.toFixed(3) + ' N·s' : pB;
  pAfterEl.textContent = (typeof pA === 'number') ? pA.toFixed(3) + ' N·s' : pA;
  pDiffEl.textContent = (typeof pDiff === 'number') ? (Math.abs(pDiff) > 1e-4 ? (pDiff>0? '+' : '') + pDiff.toFixed(4) : '0.0000') : pDiff;
  keChangeEl.textContent = (typeof keCh === 'number') ? keCh.toFixed(3) + ' J' : keCh;
}

// drawing
function drawScene(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#071a2a';
  ctx.fillRect(0, canvas.height*0.6, canvas.width, canvas.height*0.4);

  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(simToCanvasX(TRACK_LEFT), canvas.height*0.6);
  ctx.lineTo(simToCanvasX(TRACK_RIGHT), canvas.height*0.6);
  ctx.stroke();

  drawCart(state.x1, state.v1, state.m1, 'A');
  drawCart(state.x2, state.v2, state.m2, 'B');

  ctx.font = '13px Inter';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('t = ' + state.t.toFixed(3) + ' s', 12, 18);
}

function drawCart(x, v, m, label){
  const px = simToCanvasX(x);
  const lenPx = (cartLength / (TRACK_RIGHT - TRACK_LEFT)) * (canvas.width - 120);
  const width = lenPx;
  const height = 28;
  const y = canvas.height*0.48;
  const tilt = Math.max(-0.15, Math.min(0.15, v * 0.05));
  ctx.save();
  ctx.translate(px, y);
  ctx.rotate(tilt);

  ctx.fillStyle = (label === 'A') ? '#2dd4bf' : '#ffb703';
  ctx.fillRect(-width/2, -height/2, width, height);

  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(-width/4, -height/4, width/6, height/3);
  ctx.fillRect(width/12, -height/4, width/6, height/3);

  ctx.fillStyle = '#092a2b';
  ctx.beginPath(); ctx.arc(-width/3, height/2 + 6, 6, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(width/3, height/2 + 6, 6, 0, Math.PI*2); ctx.fill();

  if (compression > 0){
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    const shrink = Math.min(0.28, compression * 1.2);
    const shrinkW = width * (1 - Math.abs(shrink));
    ctx.clearRect(-width/2, -height/2, width, height);
    ctx.fillRect(-shrinkW/2, -height/2, shrinkW, height);
  }

  ctx.font = '12px Inter';
  ctx.fillStyle = '#071a2a';
  ctx.fillText(label, -6, -height/2 - 6);

  ctx.restore();

  if (v !== 0){
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const arrowLen = Math.min(80, Math.abs(v) * 40);
    const sign = (v > 0) ? 1 : -1;
    ctx.moveTo(px - sign*arrowLen, y - 44);
    ctx.lineTo(px, y - 44);
    ctx.stroke();
  }
}

// graph
function clearGraph(){
  gctx.clearRect(0,0,velGraph.width,velGraph.height);
  gctx.fillStyle = '#041226';
  gctx.fillRect(0,0,velGraph.width,velGraph.height);
  gctx.fillStyle = '#94a3b8';
  gctx.font = '11px Inter';
  gctx.fillText('Velocities vs time (m/s): green = A, yellow = B', 8, 12);
}
function drawGraphSeries(series){
  clearGraph();
  if (!series.length) return;
  const padL = 40, padB = 24;
  const W = velGraph.width - padL - 12;
  const H = velGraph.height - padB - 12;
  const tMax = Math.max(0.5, series[series.length-1].t);
  const vmax = Math.max(...series.map(s=>Math.abs(s.v1)).concat(series.map(s=>Math.abs(s.v2)), [1]));
  gctx.lineWidth = 2;
  gctx.strokeStyle = '#2dd4bf';
  gctx.beginPath();
  series.forEach((s,i)=>{
    const x = padL + (s.t / tMax) * W;
    const y = velGraph.height - padB - ( (s.v1 + vmax) / (2*vmax) ) * H;
    if (i===0) gctx.moveTo(x,y); else gctx.lineTo(x,y);
  });
  gctx.stroke();

  gctx.strokeStyle = '#ffb703';
  gctx.beginPath();
  series.forEach((s,i)=>{
    const x = padL + (s.t / tMax) * W;
    const y = velGraph.height - padB - ( (s.v2 + vmax) / (2*vmax) ) * H;
    if (i===0) gctx.moveTo(x,y); else gctx.lineTo(x,y);
  });
  gctx.stroke();
}

// collision detection & resolution
function detectCollision(){
  const frontA = state.x1 + cartLength/2;
  const backB  = state.x2 - cartLength/2;
  return frontA >= backB;
}

function resolveCollision(e){
  const m1 = state.m1, m2 = state.m2;
  const u1 = state.v1, u2 = state.v2;
  const rel = u1 - u2;
  if (rel <= 0) return;

  const denom = (m1 + m2);
  const v1p = ((m1 - e*m2)/denom)*u1 + (((1+e)*m2)/denom)*u2;
  const v2p = (((1+e)*m1)/denom)*u1 + ((m2 - e*m1)/denom)*u2;

  const J = m1*(v1p - u1);
  compression = Math.min(0.4, Math.abs(J) / 2000 + Math.abs(rel) * 0.05);

  state.v1 = v1p;
  state.v2 = v2p;

  const overlap = (state.x1 + cartLength/2) - (state.x2 - cartLength/2);
  if (overlap > 0){
    const correction = overlap/2 + 1e-3;
    state.x1 -= correction;
    state.x2 += correction;
  }

  metrics.pBefore = totalMomentum(m1, u1, m2, u2);
  metrics.keBefore = kineticEnergy(m1, u1) + kineticEnergy(m2, u2);
  metrics.pAfter = totalMomentum(m1, state.v1, m2, state.v2);
  metrics.keAfter = kineticEnergy(m1, state.v1) + kineticEnergy(m2, state.v2);

  const rebDesc = (e <= 0.02) ? 'they stick together (inelastic)' : (e < 0.5 ? 'a small rebound' : 'a strong rebound');
  explainEl.textContent = `Result: restitution e=${e.toFixed(2)} — initial speeds ${u1.toFixed(2)} m/s & ${u2.toFixed(2)} m/s → ${rebDesc}. Momentum before ≈ after.`;

  const pDiff = metrics.pAfter - metrics.pBefore;
  const keCh = metrics.keAfter - metrics.keBefore;
  updateMetricsDisplay(metrics.pBefore, metrics.pAfter, pDiff, keCh);
}

// integration & main loop
function step(dt){
  state.x1 += state.v1 * dt;
  state.x2 += state.v2 * dt;
  state.t += dt;

  if (detectCollision()){
    if (state.v1 > state.v2){
      resolveCollision(restitution);
    }
  }

  compression *= Math.exp(-compressDecay * dt);
  dataLog.push({t: state.t, x1: state.x1, v1: state.v1, x2: state.x2, v2: state.v2});
}

function loop(now){
  if (!running) return;
  if (!lastTime) lastTime = now;
  const elapsed = (now - lastTime) / 1000;
  lastTime = now;

  let acc = elapsed;
  let steps = 0;
  while (acc > FIXED_DT && steps < 50){
    step(FIXED_DT);
    acc -= FIXED_DT;
    steps++;
  }
  if (acc > 1e-6) step(acc);

  drawScene();
  drawGraphSeries(dataLog.slice(-600));
  requestAnimationFrame(loop);
}

// screenshot
function screenshot(){
  const w = Math.max(canvas.width, velGraph.width);
  const h = canvas.height + velGraph.height + 20;
  const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
  const tctx = tmp.getContext('2d');
  tctx.fillStyle = '#071426';
  tctx.fillRect(0,0,w,h);
  tctx.drawImage(canvas, 0, 0);
  tctx.drawImage(velGraph, 0, canvas.height + 10);
  const data = tmp.toDataURL('image/png');
  const a = document.createElement('a'); a.href = data; a.download = 'momentum_snapshot.png'; a.click();
}

// UI hooks
startBtn.addEventListener('click', ()=>{
  resetSim();
  running = true;
  lastTime = null;
  requestAnimationFrame(loop);
});
pauseBtn.addEventListener('click', ()=>{
  running = !running;
  if (running){ lastTime = null; requestAnimationFrame(loop); }
});
resetBtn.addEventListener('click', resetSim);
screenshotBtn.addEventListener('click', screenshot);

eCustom.addEventListener('input', ()=>{
  const v = parseFloat(eCustom.value);
  if (!isNaN(v)) restitution = Math.max(0, Math.min(1, v));
});

// initial
resetSim();
