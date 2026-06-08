import * as THREE from 'three';

/* ════════════════════════════════════════════
   CONSTANTS & STATE
════════════════════════════════════════════ */
const MAX_ROUNDS = 10;

const STATES = {
  IDLE:        'idle',
  WAITING:     'waiting',
  REACT:       'react',
  RESULT:      'result',      // brief interlude between rounds
  FALSE_START: 'false_start',
  GAME_OVER:   'game_over',
};

let gameState        = STATES.IDLE;
let difficulty       = 'easy';
let requiredKey      = '';
let currentRound     = 0;
let waitTimer        = null;
let autoAdvanceTimer = null;
let stimulusAt       = 0;
let attempts         = [];    // ms values, one per completed round
let falseStarts      = 0;

const ALPHA_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const randomKey  = () => ALPHA_POOL[Math.floor(Math.random() * ALPHA_POOL.length)];

/* ════════════════════════════════════════════
   THREE.JS SCENE
════════════════════════════════════════════ */
const canvas   = document.getElementById('three-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled   = true;
renderer.shadowMap.type      = THREE.PCFSoftShadowMap;
renderer.toneMapping         = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene  = new THREE.Scene();
scene.background = new THREE.Color(0x0F172A);
scene.fog = new THREE.FogExp2(0x0F172A, 0.08);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
camera.position.set(0, 1.5, 6);
camera.lookAt(0, 0, 0);

scene.add(new THREE.AmbientLight(0x1e293b, 2));

const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
dirLight.position.set(5, 8, 5);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
scene.add(dirLight);

const rimLight  = new THREE.PointLight(0x3B82F6, 3, 12);
rimLight.position.set(-4, 2, -2);
scene.add(rimLight);

const fillLight = new THREE.PointLight(0x10B981, 0, 8);
fillLight.position.set(3, -1, 3);
scene.add(fillLight);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 20),
  new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: .9, metalness: .1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -2;
ground.receiveShadow = true;
scene.add(ground);

const gridHelper = new THREE.GridHelper(20, 20, 0x263348, 0x263348);
gridHelper.position.y = -1.99;
scene.add(gridHelper);

const reactionGroup = new THREE.Group();
scene.add(reactionGroup);

const mainMat = new THREE.MeshStandardMaterial({ color: 0x3B82F6, roughness: .25, metalness: .6, emissive: 0x000000, emissiveIntensity: 0 });
const icoMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), mainMat);
icoMesh.castShadow = true;
reactionGroup.add(icoMesh);

const torusMat  = new THREE.MeshStandardMaterial({ color: 0x3B82F6, roughness: .15, metalness: .8, emissive: 0x000000, emissiveIntensity: 0, transparent: true, opacity: .8 });
const torusMesh = new THREE.Mesh(new THREE.TorusGeometry(1.6, .06, 16, 80), torusMat);
torusMesh.rotation.x = Math.PI / 2;
reactionGroup.add(torusMesh);

const torus2Mat  = torusMat.clone();
const torus2Mesh = new THREE.Mesh(new THREE.TorusGeometry(2.0, .04, 16, 80), torus2Mat);
torus2Mesh.rotation.x = Math.PI / 3;
reactionGroup.add(torus2Mesh);

const satellites = [];
for (let i = 0; i < 6; i++) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(.22, .22, .22),
    new THREE.MeshStandardMaterial({ color: 0x3B82F6, roughness: .3, metalness: .5, emissive: 0x000000, emissiveIntensity: 0 })
  );
  mesh.castShadow = true;
  mesh.userData = { baseAngle: (i / 6) * Math.PI * 2, radius: 2.6, speed: .6 + Math.random() * .4 };
  reactionGroup.add(mesh);
  satellites.push(mesh);
}

const particleCount = 120;
const particleGeo   = new THREE.BufferGeometry();
const pPositions    = new Float32Array(particleCount * 3);
const pSpeeds       = [];
for (let i = 0; i < particleCount; i++) {
  const theta = Math.random() * Math.PI * 2;
  const phi   = Math.acos(2 * Math.random() - 1);
  const r     = 3.5 + Math.random() * 2.5;
  pPositions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
  pPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
  pPositions[i * 3 + 2] = r * Math.cos(phi);
  pSpeeds.push((Math.random() - .5) * .002);
}
particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
const particleMat = new THREE.PointsMaterial({ color: 0x3B82F6, size: .05, transparent: true, opacity: .5 });
scene.add(new THREE.Points(particleGeo, particleMat));

const PALETTE = {
  [STATES.IDLE]:        { main: 0x3B82F6, emissive: 0x112244, emissiveInt: .3,  fill: 0, rim: 0x3B82F6 },
  [STATES.WAITING]:     { main: 0xF59E0B, emissive: 0x3D2800, emissiveInt: .4,  fill: 0, rim: 0xF59E0B },
  [STATES.REACT]:       { main: 0x10B981, emissive: 0x002D1A, emissiveInt: .8,  fill: 3, rim: 0x10B981 },
  [STATES.RESULT]:      { main: 0x3B82F6, emissive: 0x0a1930, emissiveInt: .4,  fill: 0, rim: 0x3B82F6 },
  [STATES.FALSE_START]: { main: 0xEF4444, emissive: 0x2D0000, emissiveInt: .6,  fill: 0, rim: 0xEF4444 },
  [STATES.GAME_OVER]:   { main: 0x10B981, emissive: 0x002D1A, emissiveInt: .5,  fill: 1, rim: 0x10B981 },
};

let tgtMain          = new THREE.Color(0x3B82F6);
let tgtEmissive      = new THREE.Color(0x112244);
let tgtEmissiveInt   = .3;
let tgtFillIntensity = 0;

function applyPalette(state) {
  const p = PALETTE[state] || PALETTE[STATES.IDLE];
  tgtMain.setHex(p.main);
  tgtEmissive.setHex(p.emissive);
  tgtEmissiveInt   = p.emissiveInt;
  tgtFillIntensity = p.fill;
  particleMat.color.setHex(p.main);
  rimLight.color.setHex(p.rim);
}

const clock = new THREE.Clock();

function resizeRenderer() {
  const wrap = document.getElementById('canvas-wrap');
  renderer.setSize(wrap.clientWidth, wrap.clientHeight, false);
  camera.aspect = wrap.clientWidth / wrap.clientHeight;
  camera.updateProjectionMatrix();
}

function lc(c, t, a) { c.r += (t.r - c.r) * a; c.g += (t.g - c.g) * a; c.b += (t.b - c.b) * a; }

function tick() {
  requestAnimationFrame(tick);
  const t  = clock.getElapsedTime();
  const lf = .06;

  lc(mainMat.color, tgtMain, lf);
  lc(mainMat.emissive, tgtEmissive, lf);
  mainMat.emissiveIntensity += (tgtEmissiveInt   - mainMat.emissiveIntensity) * lf;
  fillLight.intensity       += (tgtFillIntensity - fillLight.intensity)       * lf;

  torusMat.color.copy(mainMat.color);   torusMat.emissive.copy(mainMat.emissive);   torusMat.emissiveIntensity = mainMat.emissiveIntensity;
  torus2Mat.color.copy(mainMat.color);  torus2Mat.emissive.copy(mainMat.emissive);  torus2Mat.emissiveIntensity = mainMat.emissiveIntensity;

  const isReact   = gameState === STATES.REACT;
  const isWaiting = gameState === STATES.WAITING;
  const spinSpeed = isReact ? 2.2 : (isWaiting ? 1.2 : 0.5);
  icoMesh.rotation.x = t * spinSpeed * .7;
  icoMesh.rotation.y = t * spinSpeed;

  const tS = isReact ? (1 + Math.sin(t * 8) * .05) : 1;
  icoMesh.scale.setScalar(icoMesh.scale.x + (tS - icoMesh.scale.x) * .12);

  torusMesh.rotation.z  = t * .4;
  torus2Mesh.rotation.y = t * .28;
  torus2Mesh.rotation.z = t * .18;

  satellites.forEach((s, i) => {
    const angle = s.userData.baseAngle + t * s.userData.speed;
    s.position.x = Math.cos(angle) * s.userData.radius;
    s.position.z = Math.sin(angle) * s.userData.radius;
    s.position.y = Math.sin(t * .8 + i) * .5;
    s.rotation.x = t * 1.2;
    s.rotation.y = t * .8;
    s.material.color.copy(mainMat.color);
    s.material.emissive.copy(mainMat.emissive);
    s.material.emissiveIntensity = mainMat.emissiveIntensity * .6;
  });

  reactionGroup.position.y = Math.sin(t * .6) * .15;
  reactionGroup.rotation.y = t * .08;

  const posAttr = particleGeo.attributes.position;
  for (let i = 0; i < particleCount; i++) {
    posAttr.array[i * 3 + 1] += pSpeeds[i];
    if (Math.abs(posAttr.array[i * 3 + 1]) > 6) pSpeeds[i] *= -1;
  }
  posAttr.needsUpdate = true;

  camera.position.x = Math.sin(t * .12) * .3;
  camera.position.y = 1.5 + Math.sin(t * .18) * .1;
  camera.lookAt(0, 0, 0);

  renderer.render(scene, camera);
}

resizeRenderer();
new ResizeObserver(resizeRenderer).observe(document.getElementById('canvas-wrap'));
tick();

/* ════════════════════════════════════════════
   UI HELPERS
════════════════════════════════════════════ */
const $stateBadge   = document.getElementById('state-badge');
const $stateDot     = document.getElementById('state-dot');
const $stateText    = document.getElementById('state-text');
const $cueIcon      = document.getElementById('cue-icon');
const $keyBox       = document.getElementById('key-box');
const $cueLabel     = document.getElementById('cue-label');
const $cueSub       = document.getElementById('cue-sub');
const $cueRound     = document.getElementById('cue-round');
const $lastMs       = document.getElementById('last-ms');
const $lastMsUnit   = document.getElementById('last-ms-unit');
const $lastRating   = document.getElementById('last-rating');
const $statCount    = document.getElementById('stat-count');
const $statBest     = document.getElementById('stat-best');
const $statAvg      = document.getElementById('stat-avg');
const $historyList  = document.getElementById('history-list');
const $btnStart     = document.getElementById('btn-start');
const $btnReset     = document.getElementById('btn-reset');
const $diffLabel    = document.getElementById('diff-label');
const $roundDisplay = document.getElementById('round-display');
const $roundNum     = document.getElementById('round-num');
const $roundPct     = document.getElementById('round-pct');
const $roundBar     = document.getElementById('round-bar');

const STATE_META = {
  [STATES.IDLE]:        { text: 'Idle',        color: 'var(--text2)',   dot: '#64748b' },
  [STATES.WAITING]:     { text: 'Waiting…',    color: 'var(--waiting)', dot: '#F59E0B' },
  [STATES.REACT]:       { text: 'React Now!',  color: 'var(--ready)',   dot: '#10B981' },
  [STATES.RESULT]:      { text: 'Next Round…', color: 'var(--result)',  dot: '#3B82F6' },
  [STATES.FALSE_START]: { text: 'False Start', color: 'var(--error)',   dot: '#EF4444' },
  [STATES.GAME_OVER]:   { text: 'Complete!',   color: 'var(--ready)',   dot: '#10B981' },
};

const DIFF_LABELS = {
  easy: 'Click or tap the canvas when the shape turns green.',
  hard: 'Press the displayed key the instant the shape turns green.',
};

function ratingFor(ms) {
  if (ms < 150) return { text: 'Superhuman ⚡', color: '#10B981' };
  if (ms < 200) return { text: 'Excellent!',    color: '#10B981' };
  if (ms < 250) return { text: 'Great',         color: '#22d3ee' };
  if (ms < 300) return { text: 'Good',          color: '#3B82F6' };
  if (ms < 400) return { text: 'Average',       color: '#94A3B8' };
  if (ms < 500) return { text: 'Slow',          color: '#F59E0B' };
  return { text: 'Very Slow', color: '#EF4444' };
}

function setStateBadge(state) {
  const m = STATE_META[state] || STATE_META[STATES.IDLE];
  $stateText.textContent       = m.text;
  $stateBadge.style.color      = m.color;
  $stateBadge.style.background = m.color + '22';
  $stateDot.style.background   = m.dot;
  $stateDot.classList.toggle('pulsing', state === STATES.WAITING || state === STATES.REACT);
}

function setCue({ icon, keyChar, label, labelColor, sub, round }) {
  const showKey = !!keyChar;
  $cueIcon.style.display = showKey ? 'none' : 'block';
  $keyBox.style.display  = showKey ? 'flex'  : 'none';

  if (showKey) {
    $keyBox.textContent = keyChar;
    $keyBox.style.color = labelColor || 'var(--ready)';
    $keyBox.classList.remove('key-pop');
    void $keyBox.offsetWidth;
    $keyBox.classList.add('key-pop');
  } else {
    $cueIcon.textContent = icon || '⬡';
    $cueIcon.style.color = labelColor || 'var(--text2)';
    $cueIcon.classList.remove('flash-in');
    void $cueIcon.offsetWidth;
    $cueIcon.classList.add('flash-in');
  }

  $cueLabel.textContent = label || '';
  $cueLabel.style.color = labelColor || 'var(--text2)';
  $cueSub.innerHTML     = sub || '';

  if (round) {
    $cueRound.textContent   = `Round ${round} of ${MAX_ROUNDS}`;
    $cueRound.style.display = 'block';
  } else {
    $cueRound.style.display = 'none';
  }
}

function updateRoundDisplay() {
  if (currentRound > 0) {
    $roundDisplay.style.display = 'block';
    $roundNum.textContent = currentRound;
    const pct = Math.round(currentRound / MAX_ROUNDS * 100);
    $roundPct.textContent = pct + '%';
    $roundBar.style.width = pct + '%';
  } else {
    $roundDisplay.style.display = 'none';
  }
}

function updateStats() {
  $statCount.textContent = attempts.length;
  if (!attempts.length) { $statBest.textContent = '—'; $statAvg.textContent = '—'; return; }
  $statBest.textContent = Math.min(...attempts) + ' ms';
  $statAvg.textContent  = Math.round(attempts.reduce((a, b) => a + b, 0) / attempts.length) + ' ms';
}

function addHistory(ms, roundN) {
  const worst = Math.max(...attempts);
  const best  = Math.min(...attempts);
  const barW  = worst === best ? 100 : Math.round((1 - (ms - best) / (worst - best)) * 100);
  const r     = ratingFor(ms);
  const item  = document.createElement('div');
  item.className = 'history-item flash-in';
  item.innerHTML = `<span class="h-num">R${roundN}</span><div class="h-bar" style="width:${barW}%;background:${r.color}"></div><span class="h-ms" style="color:${r.color}">${ms} ms</span>`;
  $historyList.prepend(item);
  while ($historyList.children.length > 10) $historyList.removeChild($historyList.lastChild);
}

function setDiffEnabled(on) {
  document.getElementById('diff-easy').disabled = !on;
  document.getElementById('diff-hard').disabled = !on;
}

/* ════════════════════════════════════════════
   GAME LOGIC
════════════════════════════════════════════ */
function setState(s) {
  gameState = s;
  applyPalette(s);
  setStateBadge(s);
}

function startGame() {
  clearTimeout(autoAdvanceTimer);
  clearTimeout(waitTimer);
  attempts    = [];
  falseStarts = 0;
  $historyList.innerHTML = '';
  updateStats();
  $lastMs.textContent     = '—';
  $lastMsUnit.textContent = '';
  $lastRating.textContent = 'Complete all 10 rounds…';
  $lastRating.style.color = '';
  $lastMs.style.color     = 'var(--result)';
  startRound(1);
}

function startRound(n) {
  clearTimeout(autoAdvanceTimer);
  clearTimeout(waitTimer);
  currentRound = n;
  setState(STATES.WAITING);
  updateRoundDisplay();
  setDiffEnabled(false);
  $btnStart.textContent = 'Cancel Game';
  $btnStart.className   = 'btn btn-secondary';
  $btnReset.disabled    = true;

  setCue({
    icon:       '◉',
    label:      'Get Ready…',
    labelColor: 'var(--waiting)',
    sub:        'A random delay is running. Stay focused!',
    round:      currentRound,
  });

  const delay = 1000 + Math.random() * 4000;
  waitTimer = setTimeout(showStimulus, delay);
}

function showStimulus() {
  setState(STATES.REACT);
  stimulusAt = performance.now();

  if (difficulty === 'hard') {
    requiredKey = randomKey();
    setCue({ keyChar: requiredKey, label: 'Press the key!', labelColor: 'var(--ready)', sub: `Press <strong style="font-size:1.1em">${requiredKey}</strong> as fast as you can!`, round: currentRound });
  } else {
    setCue({ icon: '▶', label: 'Click Now!', labelColor: 'var(--ready)', sub: 'Click or tap anywhere on the scene!', round: currentRound });
  }
}

function recordResult(ms) {
  attempts.push(ms);
  const r = ratingFor(ms);

  $lastMs.textContent     = ms;
  $lastMsUnit.textContent = ' ms';
  $lastMs.style.color     = r.color;
  $lastRating.textContent = r.text;
  $lastRating.style.color = r.color;
  $lastMs.classList.remove('flash-in'); void $lastMs.offsetWidth; $lastMs.classList.add('flash-in');
  updateStats();
  addHistory(ms, currentRound);

  if (currentRound >= MAX_ROUNDS) {
    setState(STATES.GAME_OVER);
    setCue({ icon: '🏁', label: 'Game Complete!', labelColor: 'var(--ready)', sub: `All ${MAX_ROUNDS} rounds finished!` });
    $btnStart.textContent = 'Play Again';
    $btnStart.className   = 'btn btn-primary';
    $btnReset.disabled    = false;
    setDiffEnabled(true);
    setTimeout(showFinalScore, 700);
  } else {
    gameState = STATES.RESULT;
    applyPalette(STATES.RESULT);
    setStateBadge(STATES.RESULT);
    setCue({
      icon:       '✓',
      label:      ms + ' ms',
      labelColor: r.color,
      sub:        `Round ${currentRound} done — next round starting…`,
      round:      currentRound,
    });
    $btnStart.textContent = 'Cancel Game';
    $btnStart.className   = 'btn btn-secondary';
    autoAdvanceTimer = setTimeout(() => startRound(currentRound + 1), 1800);
  }
}

function falseStart() {
  clearTimeout(waitTimer);
  clearTimeout(autoAdvanceTimer);
  falseStarts++;
  setState(STATES.FALSE_START);
  setCue({
    icon:       '✕',
    label:      'Too Early!',
    labelColor: 'var(--error)',
    sub:        difficulty === 'hard'
      ? 'Wait for the key to appear before pressing.'
      : 'Wait for the shape to turn green before clicking.',
    round: currentRound,
  });
  $btnStart.textContent = `Retry Round ${currentRound}`;
  $btnStart.className   = 'btn btn-primary';
  $btnReset.disabled    = true;
  setDiffEnabled(false);
}

function cancelGame() {
  clearTimeout(waitTimer);
  clearTimeout(autoAdvanceTimer);
  currentRound = 0;
  setState(STATES.IDLE);
  updateRoundDisplay();
  setCue({ icon: '⬡', label: 'Game Cancelled', labelColor: 'var(--text2)', sub: 'Press <strong>Start Game</strong> to try again.' });
  $btnStart.textContent = 'Start Game';
  $btnStart.className   = 'btn btn-primary';
  $btnReset.disabled    = !attempts.length;
  setDiffEnabled(true);
}

function fullReset() {
  clearTimeout(waitTimer);
  clearTimeout(autoAdvanceTimer);
  document.getElementById('score-modal').style.display = 'none';
  attempts     = [];
  falseStarts  = 0;
  currentRound = 0;
  setState(STATES.IDLE);
  updateRoundDisplay();
  setCue({ icon: '⬡', label: 'Ready to Test?', labelColor: 'var(--text2)', sub: 'Choose a difficulty and press <strong>Start Game</strong>.' });
  $lastMs.textContent     = '—';
  $lastMsUnit.textContent = '';
  $lastRating.textContent = 'Start a game to see results';
  $lastRating.style.color = '';
  $lastMs.style.color     = 'var(--result)';
  $historyList.innerHTML  = '';
  $btnStart.textContent   = 'Start Game';
  $btnStart.className     = 'btn btn-primary';
  $btnReset.disabled      = true;
  setDiffEnabled(true);
  updateStats();
}

/* ════════════════════════════════════════════
   FINAL SCORE MODAL
════════════════════════════════════════════ */
function showFinalScore() {
  const best  = Math.min(...attempts);
  const worst = Math.max(...attempts);
  const avg   = Math.round(attempts.reduce((a, b) => a + b, 0) / attempts.length);
  const r     = ratingFor(avg);

  document.getElementById('score-mode-pill').textContent = difficulty === 'easy' ? '🖱️  Easy Mode' : '⌨️  Hard Mode';
  document.getElementById('score-best').textContent = best + ' ms';
  document.getElementById('score-avg').textContent  = avg  + ' ms';

  const $overall = document.getElementById('score-overall');
  $overall.textContent = `Overall rating: ${r.text}`;
  $overall.style.color = r.color;

  const $list = document.getElementById('score-rounds-list');
  $list.innerHTML = '';
  attempts.forEach((ms, i) => {
    const rr    = ratingFor(ms);
    const barW  = worst === best ? 100 : Math.round((1 - (ms - best) / (worst - best)) * 100);
    const item  = document.createElement('div');
    item.className = 'sr-item';
    item.innerHTML = `
      <span class="sr-num">R${i + 1}</span>
      <div class="sr-bar-wrap"><div class="sr-bar" style="width:${barW}%;background:${rr.color}"></div></div>
      <span class="sr-ms" style="color:${rr.color}">${ms}<small>ms</small></span>
      ${ms === best ? '<span class="sr-best-tag">BEST</span>' : ''}
    `;
    $list.appendChild(item);
  });

  document.getElementById('score-modal').style.display = 'flex';
}

document.getElementById('btn-play-again').addEventListener('click', () => {
  document.getElementById('score-modal').style.display = 'none';
  startGame();
});

/* ════════════════════════════════════════════
   CANVAS INPUT
════════════════════════════════════════════ */
document.getElementById('canvas-wrap').addEventListener('click', () => {
  if (gameState === STATES.WAITING) { falseStart(); return; }
  if (gameState === STATES.REACT && difficulty === 'easy') {
    recordResult(Math.round(performance.now() - stimulusAt));
  }
});

document.getElementById('canvas-wrap').addEventListener('touchend', (e) => {
  if (gameState === STATES.WAITING) { e.preventDefault(); falseStart(); return; }
  if (gameState === STATES.REACT && difficulty === 'easy') {
    e.preventDefault();
    recordResult(Math.round(performance.now() - stimulusAt));
  }
}, { passive: false });

/* ════════════════════════════════════════════
   KEYBOARD INPUT
════════════════════════════════════════════ */
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.code === 'Enter') {
    if (gameState === STATES.IDLE || gameState === STATES.GAME_OVER) { startGame(); return; }
  }
  if (e.code === 'Escape') {
    if (gameState === STATES.WAITING || gameState === STATES.REACT || gameState === STATES.RESULT) { cancelGame(); return; }
  }

  if (gameState === STATES.WAITING && /^[a-zA-Z0-9]$/.test(e.key)) {
    falseStart(); return;
  }

  if (gameState === STATES.REACT) {
    if (difficulty === 'easy' && e.code === 'Space') {
      e.preventDefault();
      recordResult(Math.round(performance.now() - stimulusAt));
    } else if (difficulty === 'hard' && /^[a-zA-Z0-9]$/.test(e.key) && e.key.toUpperCase() === requiredKey) {
      recordResult(Math.round(performance.now() - stimulusAt));
    }
  }
});

/* ════════════════════════════════════════════
   SIDEBAR BUTTONS
════════════════════════════════════════════ */
$btnStart.addEventListener('click', (ev) => {
  ev.stopPropagation();
  if (gameState === STATES.WAITING || gameState === STATES.REACT || gameState === STATES.RESULT) {
    cancelGame();
  } else if (gameState === STATES.FALSE_START) {
    startRound(currentRound);
  } else {
    startGame();
  }
});

document.getElementById('btn-reset').addEventListener('click', (ev) => { ev.stopPropagation(); fullReset(); });
document.getElementById('btn-reset-full').addEventListener('click', (ev) => { ev.stopPropagation(); fullReset(); });

/* ════════════════════════════════════════════
   DIFFICULTY TOGGLE (sidebar)
════════════════════════════════════════════ */
document.querySelectorAll('.diff-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    difficulty = btn.dataset.diff;
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.toggle('active', b.dataset.diff === difficulty));
    $diffLabel.textContent = DIFF_LABELS[difficulty];
  });
});

/* ════════════════════════════════════════════
   INSTRUCTIONS MODAL
════════════════════════════════════════════ */
const instModal   = document.getElementById('instructions-modal');
const instEasyBox = document.getElementById('inst-mode-easy');
const instHardBox = document.getElementById('inst-mode-hard');
const btnGotIt    = document.getElementById('btn-got-it');
let   modalDiff   = 'easy';

const MODE_BTN_LABELS = { easy: 'Play in Easy Mode →', hard: 'Play in Hard Mode →' };

function selectModalDiff(d) {
  modalDiff = d;
  instEasyBox.classList.toggle('selected', d === 'easy');
  instHardBox.classList.toggle('selected', d === 'hard');
  btnGotIt.textContent = MODE_BTN_LABELS[d];
}

instEasyBox.addEventListener('click', () => selectModalDiff('easy'));
instHardBox.addEventListener('click', () => selectModalDiff('hard'));

btnGotIt.addEventListener('click', () => {
  difficulty = modalDiff;
  document.querySelectorAll('.diff-btn').forEach(b => b.classList.toggle('active', b.dataset.diff === difficulty));
  $diffLabel.textContent = DIFF_LABELS[difficulty];
  instModal.style.opacity    = '0';
  instModal.style.transition = 'opacity .35s ease';
  setTimeout(() => { instModal.style.display = 'none'; }, 360);
});

/* ── Init ── */
setState(STATES.IDLE);
$btnReset.disabled     = true;
$diffLabel.textContent = DIFF_LABELS[difficulty];
