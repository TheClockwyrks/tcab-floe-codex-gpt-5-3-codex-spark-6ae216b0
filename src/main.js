const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;
const HUD_HEIGHT = 80;
const TILE = 32;
const ROWS = 20;
const COLS = 40;
const BASE_TIMER = 30;
const SPEED_SCALE = 1.06;
const LEVEL_COUNT = 8;
const BAY_PAIRS = [
  [4, 5],
  [12, 13],
  [20, 21],
  [28, 29],
  [36, 37],
];
const HOP_COOLDOWN = 0.12;
const HOP_DURATION = 0.1;
const BEAR_RUN = 3;
const BEAR_SWIM = 2;
const HARVEST_BONUS_TIME = 200;
const PALETTE = {
  sea: "#0a2233",
  shore: "#dfeef5",
  median: "#cfe6f2",
  iceBand: "#9fb9c7",
  waterGrid: "#123a4e",
  iceGrid: "#8fb6c9",
  bay: "#ffd27f",
  danger: "#e0492f",
  score: "#7fe0d0",
  text: "#eaf4f8",
  mutedText: "#8fb6c9",
  mutedAlt: "#4d7488",
  life: "#f2a03a",
};

const ICE_LANES = [
  { row: 11, type: "plow", length: 3, direction: -1, speed: 1.7, gap: 8 },
  { row: 12, type: "car", length: 2, direction: 1, speed: 2.1, gap: 7 },
  { row: 13, type: "dogsled", length: 2, direction: -1, speed: 2.5, gap: 7 },
  { row: 14, type: "plow", length: 3, direction: 1, speed: 1.6, gap: 8 },
  { row: 15, type: "car", length: 2, direction: -1, speed: 2.0, gap: 7 },
  { row: 16, type: "dogsled", length: 2, direction: 1, speed: 2.3, gap: 7 },
  { row: 17, type: "plow", length: 3, direction: -1, speed: 1.5, gap: 8 },
  { row: 18, type: "car", length: 2, direction: 1, speed: 1.8, gap: 7 },
];

const WATER_LANES = [
  { row: 2, type: "raft", length: 3, frame: 0, direction: -1, speed: 3.3, gap: 3 },
  { row: 3, type: "raft", length: 4, frame: 1, direction: 1, speed: 3.5, gap: 3 },
  { row: 4, type: "raft", length: 3, frame: 0, direction: -1, speed: 4.2, gap: 3 },
  { row: 5, type: "pan", length: 1, frame: 0, direction: 1, speed: 3.6, gap: 2 },
  { row: 6, type: "raft", length: 4, frame: 1, direction: -1, speed: 3.2, gap: 3 },
  { row: 7, type: "raft", length: 3, frame: 0, direction: 1, speed: 3.8, gap: 3 },
  { row: 8, type: "pan", length: 1, frame: 0, direction: -1, speed: 3.4, gap: 2 },
  { row: 9, type: "raft", length: 4, frame: 1, direction: 1, speed: 3.0, gap: 3 },
];

const DIRECTION_KEYS = {
  ArrowUp: { x: 0, y: -1, face: "up" },
  ArrowDown: { x: 0, y: 1, face: "down" },
  ArrowLeft: { x: -1, y: 0, face: "left" },
  ArrowRight: { x: 1, y: 0, face: "right" },
  w: { x: 0, y: -1, face: "up" },
  W: { x: 0, y: -1, face: "up" },
  s: { x: 0, y: 1, face: "down" },
  S: { x: 0, y: 1, face: "down" },
  a: { x: -1, y: 0, face: "left" },
  A: { x: -1, y: 0, face: "left" },
  d: { x: 1, y: 0, face: "right" },
  D: { x: 1, y: 0, face: "right" },
};

const STATE = {
  TITLE: "title",
  HOW_TO: "howto",
  PLAYING: "playing",
  PAUSED: "paused",
  VICTORY: "victory",
  GAME_OVER: "gameOver",
};

const MENU_BY_STATE = {
  [STATE.TITLE]: ["CROSS", "HOW TO PLAY"],
  [STATE.HOW_TO]: ["BACK"],
  [STATE.PAUSED]: ["RESUME", "RESTART", "QUIT TO MENU"],
  [STATE.VICTORY]: ["PLAY AGAIN", "MENU"],
  [STATE.GAME_OVER]: ["PLAY AGAIN", "MENU"],
};

const rawAssetModules = import.meta.glob("../assets/**/*.{png}", { eager: true, query: "?url" });
const spriteMap = { crosser: [], bear: [], plow: [], dogsled: [], car: [], pan: [], raft: [] };

for (const [rawPath, url] of Object.entries(rawAssetModules)) {
  const clean = rawPath.split("?")[0].replace("../assets/", "");
  const [folder, filename] = clean.split("/");
  if (!spriteMap[folder]) spriteMap[folder] = [];
  const index = Number(filename.replace(".png", ""));
  spriteMap[folder][index] = String(url);
}

function loadSprites() {
  const loaded = {};
  const waits = [];
  for (const [folder, frames] of Object.entries(spriteMap)) {
    loaded[folder] = [];
    for (let i = 0; i < frames.length; i += 1) {
      const src = frames[i];
      if (!src) continue;
      const image = new Image();
      image.src = src;
      loaded[folder][i] = image;
      waits.push(
        new Promise((resolve) => {
          image.onload = resolve;
          image.onerror = resolve;
        }),
      );
    }
  }
  return { loaded, waits };
}

const { loaded: sprites, waits: spriteWaits } = loadSprites();

let ctx = null;
let canvas = null;
let scale = 1;
let offsetX = 0;
let offsetY = 0;

let gameState = STATE.TITLE;
let menuIndex = 0;
let level = 1;
let score = 0;
let lives = 3;
let nextLifeBonus = 10000;
let remainingTimer = BASE_TIMER;
let timerLimit = BASE_TIMER;
let filledBays = Array(5).fill(false);
let completedBays = 0;
let hazardLanes = new Map();
let floeLanes = new Map();
let player = null;
let bears = [];
let nextBearSpawnChecks = 0;
let muted = false;
let audioCtx = null;
let frozen = 0;
let fish = { active: false, bay: -1, timer: 0, cooldown: 0 };

class Lane {
  constructor(config, levelIndex) {
    this.row = config.row;
    this.type = config.type;
    this.length = config.length;
    this.frame = config.frame ?? 0;
    this.direction = config.direction;
    this.baseSpeed = config.speed;
    this.baseGap = config.gap;
    this.setLevel(levelIndex);
  }

  setLevel(levelIndex) {
    const gapBoost = Math.floor((levelIndex - 1) / 3);
    this.speed = this.baseSpeed * Math.pow(SPEED_SCALE, levelIndex - 1);
    this.gap = this.baseGap + gapBoost;
    this.period = this.length + this.gap;
    this.objects = [];
    const phase = (this.row * 1.37) % this.period;
    const count = Math.max(4, Math.ceil((COLS + this.length + this.gap) / this.period) + 2);
    this.cycle = this.period * count;
    for (let i = 0; i < count; i += 1) {
      let x;
      if (this.direction === 1) x = -this.length + phase + i * this.period;
      else x = COLS + phase - i * this.period;
      this.objects.push({ x });
    }
  }

  update(dt) {
    const delta = this.speed * dt * this.direction;
    for (const piece of this.objects) {
      piece.x += delta;
      if (this.direction === 1 && piece.x > COLS) piece.x -= this.cycle;
      if (this.direction === -1 && piece.x < -this.length) piece.x += this.cycle;
    }
  }

  occupies(col, lookAheadTiles = 0) {
    for (const piece of this.objects) {
      const px = piece.x + lookAheadTiles * this.speed * this.direction;
      if (px <= col + 1 && px + this.length > col) return true;
    }
    return false;
  }

  draw() {
    let img = null;
    if (this.type === "plow") img = sprites.plow[0];
    if (this.type === "car") img = sprites.car[0];
    if (this.type === "dogsled") img = sprites.dogsled[0];
    if (this.type === "pan") img = sprites.pan[0];
    if (this.type === "raft") img = sprites.raft[this.frame];
    if (!img) return;

    const y = HUD_HEIGHT + this.row * TILE;
    for (const piece of this.objects) {
      if (!img || !img.naturalWidth || !img.naturalHeight) continue;
      const x = piece.x * TILE;
      if (this.direction === 1) {
        ctx.drawImage(img, x, y, img.naturalWidth, img.naturalHeight);
      } else {
        ctx.save();
        ctx.translate(x + img.naturalWidth, y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight);
        ctx.restore();
      }
    }
  }
}

class Critter {
  constructor() {
    this.col = 19;
    this.row = 19;
    this.targetCol = 19;
    this.targetRow = 19;
    this.hopTimer = 0;
    this.hopFrom = { x: 19, y: 19 };
    this.hopTo = { x: 19, y: 19 };
    this.facing = "up";
    this.lastHop = -1;
    this.bestRow = 19;
    this.pendingDrown = false;
    this.hopLocked = false;
  }

  resetForCrossing() {
    this.col = 19;
    this.row = 19;
    this.targetCol = 19;
    this.targetRow = 19;
    this.hopTimer = 0;
    this.hopFrom = { x: 19, y: 19 };
    this.hopTo = { x: 19, y: 19 };
    this.facing = "up";
    this.lastHop = -1;
    this.bestRow = 19;
    this.pendingDrown = false;
    this.hopLocked = false;
  }

  isHopping() {
    return this.hopLocked;
  }

  canHopTo(col, row) {
    if (col < 0 || col >= COLS || row < 0 || row > 19) return false;
    if (row === 0) return false;
    if (row === 1) {
      const bay = bayFromCol(col);
      return bay !== -1 && !filledBays[bay];
    }
    return true;
  }

  requestHop(direction, now) {
    if (this.hopLocked || frozen > 0 || now - this.hopStart < HOP_COOLDOWN) return;
  }
}

class Bear {
  constructor(id, leadRows, delay) {
    this.id = id;
    this.leadRows = leadRows;
    this.delay = delay;
    this.clear();
  }

  clear() {
    this.active = false;
    this.awaiting = true;
    this.cooldown = this.delay;
    this.col = 0;
    this.row = 19;
    this.targetCol = 0;
    this.targetRow = 19;
    this.moveX = 0;
    this.moveY = 0;
    this.facing = "down";
    this.progress = 0;
    this.lunge = 0;
  }

  spawnNow() {
    const spawnCol = clamp(Math.round(player.col), 0, COLS - 1);
    this.active = true;
    this.awaiting = false;
    this.col = spawnCol;
    this.row = 19;
    this.targetCol = spawnCol;
    this.targetRow = 18;
    this.moveX = 0;
    this.moveY = -1;
    this.facing = "up";
    this.progress = 0;
    this.lunge = 0;
  }

  isActive() {
    return this.active;
  }

  atCenter() {
    return this.col === Math.round(this.col) && this.row === Math.round(this.row);
  }

  laneSafe(col, row, lookAhead = 0) {
    return !laneAt(row, col) || !laneAt(row, col).occupies(col, lookAhead);
  }

  stepChoice(targetTile) {
    const options = [
      { name: "up", x: 0, y: -1 },
      { name: "down", x: 0, y: 1 },
      { name: "left", x: -1, y: 0 },
      { name: "right", x: 1, y: 0 },
    ];
    const tx = Math.round(this.col);
    const ty = Math.round(this.row);
    const speed = (isWaterRow(ty) ? BEAR_SWIM : BEAR_RUN) * levelMultiplier();
    const need = Math.max(0.01, 1 / speed);

    let best = null;
    let fallback = null;
    let fallbackCost = Infinity;
    let bestCost = Infinity;

    for (const option of options) {
      const nx = tx + option.x;
      const ny = ty + option.y;
      if (!isInBoard(ny, nx)) continue;
      if (!bearCanStand(ny, nx)) continue;

      const hazardRiskNow = laneAt(ny, nx)?.occupies(nx, need) ?? false;
      const hazardRiskPass = laneAt(ty, tx)?.occupies(tx, need * 0.5) ?? false;
      const isFillBay = ny === 1 ? bayFromCol(nx) !== -1 && filledBays[bayFromCol(nx)] : false;

      const cost = Math.abs(targetTile.col - nx) + Math.abs(targetTile.row - ny) + (hazardRiskNow ? 100 : 0) + (hazardRiskPass ? 4 : 0) + (isFillBay ? 20 : 0);
      if (cost < fallbackCost) {
        fallbackCost = cost;
        fallback = option;
      }
      if (hazardRiskNow) continue;
      if (cost < bestCost) {
        bestCost = cost;
        best = option;
      }
    }

    return best || fallback || { x: 0, y: 0, name: "down" };
  }

  update(dt) {
    if (!this.isActive()) return;
    if (this.lunge > 0) this.lunge -= dt;

    if (this.progress > 0) {
      const moveSpeed = (isWaterRow(this.targetRow) ? BEAR_SWIM : BEAR_RUN) * levelMultiplier();
      const step = moveSpeed * dt;
      const px = Math.abs(this.targetCol - this.col);
      const py = Math.abs(this.targetRow - this.row);
      const remaining = Math.hypot(px, py);
      if (step >= remaining) {
        this.col = this.targetCol;
        this.row = this.targetRow;
        this.progress = 0;
      } else {
        this.col += (this.targetCol > this.col ? step : this.targetCol < this.col ? -step : 0);
        this.row += (this.targetRow > this.row ? step : this.targetRow < this.row ? -step : 0);
      }
    }

    if (this.progress === 0) {
      const target = { row: Math.round(player.row), col: Math.round(player.col) };
      const dir = this.stepChoice(target);
      this.moveX = dir.x;
      this.moveY = dir.y;
      this.facing = dir.name;
      if (dir.x === 0 && dir.y === 0) {
        this.progress = 0;
        this.targetCol = this.col;
        this.targetRow = this.row;
      } else {
        this.targetCol = Math.round(this.col) + dir.x;
        this.targetRow = Math.round(this.row) + dir.y;
        this.progress = 1;
      }
    } else {
      this.moveX = Math.sign(this.targetCol - this.col);
      this.moveY = Math.sign(this.targetRow - this.row);
    }
  }
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function isInBoard(row, col) {
  return row >= 0 && row <= 19 && col >= 0 && col < 40;
}

function isWaterRow(row) {
  return row >= 2 && row <= 9;
}

function isIceRoadRow(row) {
  return row >= 11 && row <= 18;
}

function laneAt(row) {
  return floeLanes.get(row) || hazardLanes.get(row) || null;
}

function laneAtType(row) {
  if (hazardLanes.has(row)) return "hazard";
  if (floeLanes.has(row)) return "floe";
  return null;
}

function hasHazard(row, col, lookAhead = 0) {
  const lane = hazardLanes.get(row);
  return lane ? lane.occupies(col, lookAhead) : false;
}

function hasFloe(row, col, lookAhead = 0) {
  const lane = floeLanes.get(row);
  return lane ? lane.occupies(col, lookAhead) : false;
}

function rowY(row) {
  return HUD_HEIGHT + row * TILE;
}

function levelMultiplier() {
  return Math.pow(SPEED_SCALE, level - 1);
}

function levelTimer() {
  return Math.max(10, BASE_TIMER / Math.pow(SPEED_SCALE, level - 1));
}

function bayFromCol(col) {
  for (let i = 0; i < BAY_PAIRS.length; i += 1) {
    if (col === BAY_PAIRS[i][0] || col === BAY_PAIRS[i][1]) return i;
  }
  return -1;
}

function isOpenBay(col) {
  const i = bayFromCol(col);
  return i !== -1 && !filledBays[i];
}

function bearCanStand(row, col) {
  if (!isInBoard(row, col)) return false;
  if (row === 0) return false;
  if (row === 1) {
    const i = bayFromCol(col);
    return i !== -1 && !filledBays[i];
  }
  return true;
}

function createLanes(levelIndex) {
  hazardLanes = new Map();
  floeLanes = new Map();
  for (const cfg of ICE_LANES) {
    const lane = new Lane(cfg, levelIndex);
    hazardLanes.set(cfg.row, lane);
  }
  for (const cfg of WATER_LANES) {
    const lane = new Lane(cfg, levelIndex);
    floeLanes.set(cfg.row, lane);
  }
}

function ensureAudio() {
  if (audioCtx || muted) return;
  try {
    const ctxClass = window.AudioContext || window.webkitAudioContext;
    if (ctxClass) audioCtx = new ctxClass();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  } catch {
    audioCtx = null;
  }
}

function tone(freq, secs, type = "square", levelVol = 0.08) {
  if (!audioCtx || muted) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.value = levelVol;
  gain.gain.exponentialRampToValueAtTime(0.001, now + secs);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + secs);
}

function cue(name) {
  if (name === "hop") tone(560, 0.07, "triangle", 0.06);
  if (name === "splash") tone(140, 0.12, "sawtooth", 0.1);
  if (name === "crush") tone(90, 0.18, "sawtooth", 0.12);
  if (name === "caught") tone(70, 0.18, "square", 0.14);
  if (name === "bay") tone(520, 0.18, "triangle", 0.1);
  if (name === "level") tone(640, 0.2, "triangle", 0.12);
  if (name === "sting") tone(430, 0.35, "triangle", 0.12);
}

function initBears() {
  bears = [new Bear(0, 2, 1.0), new Bear(1, 4, 1.4)];
}

function addScore(amount) {
  if (amount <= 0) return;
  score += amount;
  while (score >= nextLifeBonus) {
    lives += 1;
    nextLifeBonus += 10000;
  }
}

function setupGame() {
  level = 1;
  score = 0;
  lives = 3;
  nextLifeBonus = 10000;
  filledBays = Array(5).fill(false);
  completedBays = 0;
  timerLimit = levelTimer();
  remainingTimer = timerLimit;
  createLanes(level);
  player = new Critter();
  player.resetForCrossing();
  fish = { active: false, bay: -1, timer: 0, cooldown: 2 };
  initBears();
  for (const bear of bears) bear.clear();
}

function resetForCrossing() {
  player.resetForCrossing();
  timerLimit = levelTimer();
  remainingTimer = timerLimit;
  fish.cooldown = Math.max(2, fish.cooldown);
  for (const bear of bears) bear.clear();
}

function loseLife(reason) {
  if (frozen > 0) return;
  if (gameState !== STATE.PLAYING) return;
  frozen = 0.2;
  lives -= 1;
  cue(reason === "bear" || reason === "caught" ? "caught" : reason === "water" ? "splash" : "crush");
  if (lives <= 0) {
    gameState = STATE.GAME_OVER;
    cue("sting");
    return;
  }
  resetForCrossing();
}

function completeBay(index) {
  if (index < 0 || filledBays[index]) return;
  filledBays[index] = true;
  completedBays += 1;
  addScore(50 + Math.floor(remainingTimer) * 2);
  if (fish.active && fish.bay === index) {
    addScore(HARVEST_BONUS_TIME);
    fish.active = false;
    fish.bay = -1;
    fish.cooldown = 8;
  }
  cue("bay");
  if (completedBays >= 5) {
    addScore(level * 100);
    cue("level");
    if (level >= LEVEL_COUNT) {
      addScore(lives * 250);
      gameState = STATE.VICTORY;
      cue("sting");
      return;
    }
    level += 1;
    completedBays = 0;
    filledBays = Array(5).fill(false);
    createLanes(level);
    resetForCrossing();
    return;
  }
  resetForCrossing();
}

function drawField() {
  for (let r = 0; r < ROWS; r += 1) {
    const color =
      r >= 2 && r <= 9
        ? PALETTE.sea
        : r === 10 || r === 19 || r === 0 || r === 1
          ? PALETTE.shore
          : PALETTE.iceBand;
    ctx.fillStyle = color;
    ctx.fillRect(0, rowY(r), CANVAS_WIDTH, TILE);
  }

  ctx.fillStyle = PALETTE.bay;
  for (let i = 0; i < BAY_PAIRS.length; i += 1) {
    for (const col of BAY_PAIRS[i]) {
      if (!filledBays[i]) ctx.fillRect(col * TILE, rowY(1), TILE, TILE);
    }
  }

  for (let r = 0; r < ROWS; r += 1) {
    const y = rowY(r);
    ctx.strokeStyle = isWaterRow(r) ? PALETTE.waterGrid : PALETTE.iceGrid;
    ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c += 1) {
      const x = c * TILE;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + TILE);
      ctx.stroke();
    }
    for (let c = 0; c <= COLS; c += 1) {
      const yy = y + c;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(CANVAS_WIDTH, yy);
      ctx.stroke();
    }
  }
}

function drawEntities() {
  for (const lane of hazardLanes.values()) lane.draw();
  for (const lane of floeLanes.values()) lane.draw();

  if (fish.active) {
    const [c1] = BAY_PAIRS[fish.bay];
    if (c1 !== undefined) {
      const x = c1 * TILE + 7;
      const y = rowY(1) + 9;
      ctx.fillStyle = PALETTE.life;
      ctx.fillRect(x, y, 12, 10);
      ctx.fillStyle = PALETTE.score;
      ctx.fillRect(x + 4, y + 4, 4, 2);
      ctx.fillRect(x + 2, y + 1, 2, 2);
    }
  }

  const hx = player.hopLocked
    ? player.hopFrom.x + (player.hopTo.x - player.hopFrom.x) * Math.min(1, player.hopTimer / HOP_DURATION)
    : player.col;
  const hy = player.hopLocked
    ? player.hopFrom.y + (player.hopTo.y - player.hopFrom.y) * Math.min(1, player.hopTimer / HOP_DURATION)
    : player.row;
  const playerFrames = { down: 0, up: 2, left: 4, right: 6 };
  const hopFrame = player.hopLocked ? (player.hopTimer < HOP_DURATION * 0.5 ? 0 : 1) : 0;
  const pFrame = playerFrames[player.facing] + hopFrame;
  drawSprite("crosser", pFrame, hx * TILE - 16, rowY(hy - 1), 32, 32);

  for (const bear of bears) {
    if (!bear.isActive()) continue;
    if (level < 5 && bear.id === 1) continue;
    const running = { down: 0, up: 2, left: 4, right: 6 };
    const swimming = { down: 8, up: 10, left: 12, right: 14 };
    const base = isWaterRow(Math.round(bear.row)) ? swimming[bear.facing] : running[bear.facing];
    const bFrame = bear.lunge > 0 ? 16 + (Math.floor(bear.lunge * 20) % 2) : base + (Math.floor(bear.row * 100) % 2);
    drawSprite("bear", bFrame, bear.col * TILE - 16, rowY(bear.row - 1), 32, 32);

    if (isWaterRow(Math.round(bear.row))) {
      ctx.fillStyle = PALETTE.median;
      ctx.globalAlpha = 0.2;
      const wx = toScreen(bear.col);
      const wy = rowY(Math.round(bear.row) + 1) - 3;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawSprite(folder, frame, x, y, w, h) {
  const frames = sprites[folder] || [];
  const img = frames[frame];
  if (!img) return;
  ctx.drawImage(img, x, y, w, h);
}

function toScreen(tileX) {
  return tileX * TILE;
}

function drawHUD() {
  ctx.fillStyle = "rgba(0, 12, 24, 0.7)";
  ctx.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT);
  ctx.fillStyle = PALETTE.score;
  ctx.font = "bold 22px ui-monospace, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";
  ctx.fillText(`SCORE ${score}`, 18, 38);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`LEVEL ${level} / ${LEVEL_COUNT}`, 420, 34);
  const tColor = remainingTimer < timerLimit * 0.35 ? PALETTE.danger : PALETTE.score;
  ctx.fillStyle = tColor;
  ctx.fillText(`TIME ${Math.ceil(remainingTimer)}`, 760, 34);
  ctx.fillStyle = PALETTE.mutedText;
  ctx.fillText(`LIVES ${lives}`, 18, 70);
  for (let i = 0; i < 3; i += 1) {
    const x = 78 + i * 24;
    if (i < lives) {
      drawSprite("crosser", 0, x, 54, 16, 16);
    } else {
      ctx.strokeStyle = PALETTE.mutedAlt;
      ctx.strokeRect(x, 54, 16, 16);
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const x = 1160 - i * 18;
    ctx.strokeStyle = PALETTE.mutedAlt;
    ctx.strokeRect(x, 56, 12, 10);
    if (filledBays[i]) {
      ctx.fillStyle = PALETTE.bay;
      ctx.fillRect(x + 2, 58, 8, 6);
    }
  }
  const barX = 760;
  const barY = 48;
  const barW = 470;
  const barH = 16;
  ctx.strokeStyle = PALETTE.mutedText;
  ctx.strokeRect(barX, barY, barW, barH);
  ctx.fillStyle = tColor;
  ctx.fillRect(barX, barY, barW * Math.max(0, remainingTimer / timerLimit), barH);
}

function drawCenteredPanel(title, items) {
  const w = 420;
  const h = items.length * 48 + 126;
  const x = 430;
  const y = 200;
  ctx.fillStyle = "rgba(10, 24, 38, 0.9)";
  ctx.strokeStyle = PALETTE.mutedText;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = PALETTE.score;
  ctx.font = "bold 30px ui-monospace, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";
  ctx.fillText(title, x + 30, y + 46);
  if (title === "FLOE") {
    ctx.font = "16px ui-monospace, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";
    ctx.fillStyle = PALETTE.mutedText;
    ctx.fillText("DON'T LOOK BACK", x + 36, y + 72);
  }
  ctx.font = "22px ui-monospace, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";
  const opts = items || [];
  for (let i = 0; i < opts.length; i += 1) {
    ctx.fillStyle = i === menuIndex ? PALETTE.score : PALETTE.mutedText;
    ctx.fillText(`${i === menuIndex ? ">" : " "} ${opts[i]}`, x + 40, y + 104 + i * 42);
  }
  if (gameState === STATE.VICTORY) {
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`SCORE ${score}`, x + 42, y + h - 36);
    ctx.fillText("LEVELS CLEARED 8", x + 42, y + h - 12);
    ctx.fillText(`LIVES ${lives}`, x + 240, y + h - 12);
  }
  if (gameState === STATE.GAME_OVER) {
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`FINAL SCORE ${score}`, x + 42, y + h - 36);
    ctx.fillText(`LEVEL REACHED ${Math.min(level, LEVEL_COUNT)}`, x + 42, y + h - 12);
  }
}

function drawHowTo() {
  drawField();
  drawEntities();
  drawHUD();
  const title = "HOW TO PLAY";
  const lines = [
    "DIRECTIONAL KEYS / WASD: one-tile hop",
    "PAUSE with P or Escape",
    "FILL 5 BAYS to clear each level",
    "LEVELS 1 - 8, lives start 3",
    "Bear chases you across ice and water.",
    "Press BACK to return.",
  ];
  const x = 220;
  const y = 110;
  ctx.fillStyle = PALETTE.text;
  ctx.font = "22px ui-monospace, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";
  ctx.fillText(title, 80, 70);
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i], x, y + i * 34);
  }
  drawCenteredPanel("HOW TO PLAY", ["BACK"]);
}

function render() {
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  if (gameState === STATE.TITLE) {
    drawField();
    drawEntities();
    drawHUD();
    drawCenteredPanel("FLOE", ["CROSS", "HOW TO PLAY"]);
  } else if (gameState === STATE.HOW_TO) {
    drawHowTo();
  } else if (gameState === STATE.PAUSED) {
    drawField();
    drawEntities();
    drawHUD();
    drawCenteredPanel("PAUSED", MENU_BY_STATE[STATE.PAUSED]);
  } else if (gameState === STATE.VICTORY || gameState === STATE.GAME_OVER) {
    drawField();
    drawEntities();
    drawHUD();
    const title = gameState === STATE.VICTORY ? "VICTORY" : "GAME OVER";
    drawCenteredPanel(title, MENU_BY_STATE[gameState]);
  } else if (gameState === STATE.PLAYING) {
    drawField();
    drawEntities();
    drawHUD();
  }
}

function canPlayerStand(row, col) {
  if (!isInBoard(row, col)) return false;
  if (row === 0) return false;
  if (row === 1) {
    const b = bayFromCol(col);
    return b !== -1 && !filledBays[b];
  }
  return true;
}

function requestPlayerHop(direction, now) {
  if (gameState !== STATE.PLAYING) return;
  if (player.hopLocked || frozen > 0) return;
  if (now - player.lastHop < HOP_COOLDOWN) return;
  const startCol = Math.round(player.col);
  const startRow = Math.round(player.row);
  const toCol = startCol + direction.x;
  const toRow = startRow + direction.y;
  if (!canPlayerStand(toRow, toCol)) return;
  if (hasHazard(toRow, toCol)) return;

  player.hopLocked = true;
  player.hopFrom = { x: startCol, y: startRow };
  player.hopTo = { x: toCol, y: toRow };
  player.hopTimer = 0;
  player.facing = direction.face;
  player.lastHop = now;
  player.pendingDrown = isWaterRow(toRow) && !hasFloe(toRow, toCol);
  cue("hop");
}

function applyPlayerLanding() {
  player.col = player.hopTo.x;
  player.row = player.hopTo.y;
  player.hopLocked = false;
  player.hopTimer = 0;

  if (player.row < player.bestRow) {
    addScore((player.bestRow - player.row) * 10);
  }
  player.bestRow = Math.min(player.bestRow, player.row);
  if (player.pendingDrown) {
    loseLife("water");
    return;
  }
  if (player.row === 1 && isOpenBay(player.col)) {
    const b = bayFromCol(player.col);
    completeBay(b);
    return;
  }
}

function updatePlayer(dt) {
  if (player.hopLocked) {
    player.hopTimer += dt;
    if (player.hopTimer >= HOP_DURATION) {
      applyPlayerLanding();
      return;
    }
  } else if (isWaterRow(Math.round(player.row))) {
    const lane = floeLanes.get(Math.round(player.row));
    if (!lane) {
      loseLife("water");
      return;
    }
    const next = player.col + lane.speed * lane.direction * dt;
    const c1 = Math.floor(next);
    const c2 = Math.ceil(next);
    if (next < 0 || next >= COLS || !(hasFloe(Math.round(player.row), c1) || hasFloe(Math.round(player.row), c2))) {
      loseLife("water");
      return;
    }
    player.col = next;
  }
}

function updateBears(dt) {
  for (const bear of bears) {
    if (level < 5 && bear.id === 1) continue;
    if (bear.awaiting) {
      if (player.row <= 19 - bear.leadRows) {
        bear.cooldown -= dt;
        if (bear.cooldown <= 0) bear.spawnNow();
      }
      continue;
    }
    if (!bear.isActive()) continue;

    bear.update(dt);
    const bx = Math.round(bear.col);
    const by = Math.round(bear.row);
    const occupied = [];
    if (bear.moveX !== 0) {
      occupied.push([bx, by], [bx + bear.moveX, by]);
    } else if (bear.moveY !== 0) {
      occupied.push([bx, by], [bx, by + bear.moveY]);
    } else {
      occupied.push([bx, by]);
    }

    for (const [cx, cy] of occupied) {
      if (!isInBoard(cy, cx)) continue;
      if (hasHazard(cy, cx)) {
        bear.clear();
        break;
      }
    }

    if (Math.abs(player.col - bear.col) <= 0.55 && Math.abs(player.row - bear.row) <= 0.55) {
      bear.lunge = 0.25;
      loseLife("caught");
    }
  }
}

function spawnFish(dt) {
  if (!fish.active) {
    fish.cooldown -= dt;
    if (fish.cooldown <= 0) {
      const opens = [];
      for (let i = 0; i < 5; i += 1) if (!filledBays[i]) opens.push(i);
      if (opens.length > 0) {
        fish.active = true;
        fish.bay = opens[Math.floor(Math.random() * opens.length)];
        fish.timer = 5;
      } else {
        fish.cooldown = 8;
      }
    }
  } else {
    fish.timer -= dt;
    if (fish.timer <= 0) {
      fish.active = false;
      fish.bay = -1;
      fish.cooldown = 8;
    }
  }
}

function checkPlayerKill() {
  const cx = Math.round(player.col);
  const cy = Math.round(player.row);
  if (hasHazard(cy, cx)) loseLife("crushed");
  if (isWaterRow(cy) && !hasFloe(cy, cx)) loseLife("water");
  if (cx < 0 || cx >= COLS) loseLife("water");
}

function update(dt) {
  if (gameState !== STATE.PLAYING) return;
  if (frozen > 0) {
    frozen -= dt;
    return;
  }

  remainingTimer -= dt;
  if (remainingTimer <= 0) {
    loseLife("time");
    return;
  }

  for (const lane of hazardLanes.values()) lane.update(dt);
  for (const lane of floeLanes.values()) lane.update(dt);
  updatePlayer(dt);
  if (gameState !== STATE.PLAYING) return;
  spawnFish(dt);
  updateBears(dt);
  if (gameState !== STATE.PLAYING) return;
  if (!player.hopLocked && isWaterRow(Math.round(player.row))) {
    if (!hasFloe(Math.round(player.row), Math.round(player.col))) loseLife("water");
  }
  checkPlayerKill();
}

function menuNavigate(step) {
  const entries = MENU_BY_STATE[gameState];
  if (!entries) return;
  menuIndex += step;
  if (menuIndex < 0) menuIndex = entries.length - 1;
  if (menuIndex >= entries.length) menuIndex = 0;
}

function doMenuSelect() {
  const entries = MENU_BY_STATE[gameState];
  if (!entries) return;
  const action = entries[menuIndex];
  if (gameState === STATE.TITLE) {
    if (action === "CROSS") {
      setupGame();
      gameState = STATE.PLAYING;
    } else if (action === "HOW TO PLAY") {
      gameState = STATE.HOW_TO;
      menuIndex = 0;
    }
  } else if (gameState === STATE.HOW_TO) {
    gameState = STATE.TITLE;
    menuIndex = 0;
  } else if (gameState === STATE.PAUSED) {
    if (action === "RESUME") {
      gameState = STATE.PLAYING;
    } else if (action === "RESTART") {
      setupGame();
      gameState = STATE.PLAYING;
    } else if (action === "QUIT TO MENU") {
      gameState = STATE.TITLE;
      menuIndex = 0;
    }
  } else if (gameState === STATE.GAME_OVER || gameState === STATE.VICTORY) {
    if (action === "PLAY AGAIN") {
      setupGame();
      gameState = STATE.PLAYING;
    } else if (action === "MENU") {
      gameState = STATE.TITLE;
      menuIndex = 0;
    }
  }
}

function onKeyDown(event) {
  const code = event.key;
  ensureAudio();
  if (code === "m" || code === "M") {
    muted = !muted;
    return;
  }
  if (code === "p" || code === "P" || code === "Escape") {
    if (gameState === STATE.PLAYING) {
      gameState = STATE.PAUSED;
      menuIndex = 0;
    } else if (gameState === STATE.PAUSED) {
      gameState = STATE.PLAYING;
      menuIndex = 0;
    }
    return;
  }

  if (gameState === STATE.PLAYING) {
    if (DIRECTION_KEYS[code]) requestPlayerHop(DIRECTION_KEYS[code], performance.now() / 1000);
    return;
  }

  if (gameState === STATE.TITLE || gameState === STATE.HOW_TO || gameState === STATE.PAUSED || gameState === STATE.GAME_OVER || gameState === STATE.VICTORY) {
    if (code === "ArrowUp" || code === "w" || code === "W") {
      menuNavigate(-1);
      event.preventDefault();
      return;
    }
    if (code === "ArrowDown" || code === "s" || code === "S") {
      menuNavigate(1);
      event.preventDefault();
      return;
    }
    if (code === "Enter" || code === " ") {
      doMenuSelect();
      event.preventDefault();
      return;
    }
  }
}

function resize() {
  scale = Math.min(window.innerWidth / CANVAS_WIDTH, window.innerHeight / CANVAS_HEIGHT);
  const drawW = CANVAS_WIDTH * scale;
  const drawH = CANVAS_HEIGHT * scale;
  offsetX = Math.round((window.innerWidth - drawW) / 2);
  offsetY = Math.round((window.innerHeight - drawH) / 2);
  canvas.style.width = `${drawW}px`;
  canvas.style.height = `${drawH}px`;
  canvas.style.left = `${offsetX}px`;
  canvas.style.top = `${offsetY}px`;
}

function renderLoop(ts) {
  const now = ts / 1000;
  if (!renderLoop.lastTs) renderLoop.lastTs = now;
  const dt = Math.min(0.05, now - renderLoop.lastTs);
  renderLoop.lastTs = now;
  if (!player) player = new Critter();
  if (gameState === STATE.PLAYING) update(dt);
  render();
  requestAnimationFrame(renderLoop);
}

function boot() {
  canvas = document.getElementById("game-canvas");
  ctx = canvas.getContext("2d");
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", resize);
  const query = new URLSearchParams(window.location.search);
  muted = query.get("mute") === "1";
  setupGame();
  resize();
  player = new Critter();
  window.__floe = {
    getState: () => ({
      gameState,
      level,
      score,
      lives,
      remainingTimer,
      filledBays: [...filledBays],
      player: player ? { x: player.col, y: player.row, hopping: player.hopLocked } : null,
    }),
    forceStart: () => {
      setupGame();
      gameState = STATE.PLAYING;
    },
    completeBay: (index) => completeBay(index),
    setPlayer: (col, row) => {
      player.col = clamp(col, 0, COLS - 1);
      player.row = clamp(row, 0, ROWS - 1);
      player.hopLocked = false;
      player.hopFrom = { x: Math.round(player.col), y: Math.round(player.row) };
      player.hopTo = { x: Math.round(player.col), y: Math.round(player.row) };
      player.bestRow = Math.min(player.bestRow, Math.round(row));
      player.lastHop = -999;
    },
    fillBays: (mask) => {
      for (let i = 0; i < 5; i += 1) {
        if (mask[i]) filledBays[i] = true;
      }
      completedBays = filledBays.filter((v) => v).length;
    },
    hasFloe: (row, col) => hasFloe(row, col),
    hasHazard: (row, col) => hasHazard(row, col),
  };
  requestAnimationFrame(renderLoop);
}

Promise.all(spriteWaits).then(() => {
  boot();
});
