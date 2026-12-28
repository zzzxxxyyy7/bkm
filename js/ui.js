/* ============================================================================
 * 《星澜誓约 · 苍澜星》 UI 渲染、2D 互动探索场景、精灵背包与战斗动画控制器
 * ============================================================================ */
(() => {
  const { TYPES, TYPE_ORDER, NATURES, TRAITS, SKILLS, SPECIES, REGIONS, SCENES, getScene, getRegion, ITEMS, APT_TIERS, getEffectiveness, calcStats, calcPower, expForNext } = window.GameData;
  const Engine = window.GameEngine;
  const SFX = window.SoundFX;

  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  let selectedStarter = 'fire_1';
  let currentSceneId = 'hub_avenue';
  let currentRegionId = 'hub';
  let mapDrawerRegionId = null;
  let visitedScenes = new Set(['hub_avenue']);
  let currentBattle = null;
  let animating = false;
  let activeCmdTab = 'skills';

  // 精灵背包状态
  let bagSelectedUid = null;
  let bagActiveTab = 'info'; // 'info' | 'stats' | 'skills'
  let bagShowBox = false;
  let bagSwapSlotIdx = null;
  let bagLastEvoBanner = null;
  let bagFlashTarget = null; // 'power' | 'stat_<key>' | 'lv'
  let battleSpeed = (() => {
    try { return localStorage.getItem('canglan_battle_speed_v1') === '2' ? 2 : 1; } catch (e) { return 1; }
  })();
  let lastPlayerHpPct = 100;
  let lastEnemyHpPct = 100;
  const imgCache = new Map();

  function preloadImage(src) {
    if (!src) return Promise.resolve();
    if (imgCache.has(src)) return imgCache.get(src);
    const p = new Promise(resolve => {
      const img = new Image();
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      img.onload = finish;
      img.onerror = finish;
      img.src = src;
      if (img.complete) finish();
      setTimeout(finish, 1800);
    });
    imgCache.set(src, p);
    return p;
  }

  function svgIcon(name, color = 'currentColor') {
    const paths = {
      spark: '<path d="M12 2l2.1 6.4L20.5 10l-6.4 2.1L12 18.5l-2.1-6.4L3.5 10l6.4-1.6L12 2z" fill="currentColor"/>',
      crown: '<path d="M3 18L2 7l5.5 4.2L12 5l4.5 6.2L22 7l-1 11H3zm0 2h18v2H3v-2z" fill="currentColor"/>',
      lock: '<path d="M17 10h-1V7a4 4 0 0 0-8 0v3H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zm-7-3a2 2 0 1 1 4 0v3h-4V7z" fill="currentColor"/>',
      sword: '<path d="M21 3l-2 6-8.5 8.5-2.1-2.1L16.9 7 21 3zM7.6 14.4l2 2-2.2 2.2 1.8 1.8-1.4 1.4-2.5-2.5-2.3 2.3-1.4-1.4 2.3-2.3-2.5-2.5 1.4-1.4 1.8 1.8 2.2-2.2z" fill="currentColor"/>',
      bolt: '<path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" fill="currentColor"/>',
      warn: '<path d="M12 3L2 20h20L12 3zm1 14h-2v-2h2v2zm0-4h-2V9h2v4z" fill="currentColor"/>',
      star: '<path d="M12 2l2.9 6.2L22 9.2l-5 4.8 1.2 7L12 17.6 5.8 21 7 14 2 9.2l7.1-1L12 2z" fill="currentColor"/>',
      check: '<path d="M9.5 16.2L4.8 11.5l1.4-1.4 3.3 3.3 8.3-8.3 1.4 1.4-9.7 9.7z" fill="currentColor"/>',
      trophy: '<path d="M6 3h12v2h3v3c0 2.6-1.8 4.8-4.3 5.4-.7 1.3-1.9 2.3-3.2 2.6V19h4v2H6.5v-2h4v-3c-1.3-.3-2.5-1.3-3.2-2.6C4.8 12.8 3 10.6 3 8V5h3V3zm0 4H5v1c0 1.4.8 2.7 2 3.2V7zm13 0h-1v4.2c1.2-.5 2-1.8 2-3.2V7z" fill="currentColor"/>',
    };
    return `<span class="svg-ico" style="color:${color};"><svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.star}</svg></span>`;
  }

  // 2D 探索场景实时状态
  let sceneActive = false;
  let sceneLoopId = null;
  let sceneLastTime = 0;
  let ambientLoopId = null;
  let currentScene = null;
  let sceneRegion = null;
  let playerPos = { x: 50, y: 74, tx: 50, ty: 74, facing: 1, walking: false };
  let petPos = { x: 43, y: 75, facing: 1, walking: false };
  let pendingInteract = null;
  let portalCooldown = 0;
  let sceneWilds = []; // { uid, speciesId, lv, x, y, tx, ty, facing, moving, pauseTimer, speed, el }
  let sceneWildCounter = 1;
  let sceneWildTarget = 3;
  let lastBattledWildUid = null;
  let playerEl = null;
  let petEl = null;
  let bossEl = null;
  let stepPuffs = [];
  let puffTimer = 0;
  let fxBackLoopId = null;
  let sceneTransitioning = false;
  let lightningFlash = null;
  let lightningTimer = 1.6;

  function resolveWalkTarget(sc, x, y) {
    const b = sc.walkBounds;
    let nx = clamp(x, b.minX, b.maxX);
    let ny = clamp(y, b.minY, b.maxY);
    if (Array.isArray(sc.walkAreas) && sc.walkAreas.length) {
      const inside = sc.walkAreas.some(a => nx >= a.minX && nx <= a.maxX && ny >= a.minY && ny <= a.maxY);
      if (!inside) {
        let best = { x: nx, y: ny, d: Infinity };
        sc.walkAreas.forEach(a => {
          const cx = clamp(nx, a.minX, a.maxX);
          const cy = clamp(ny, a.minY, a.maxY);
          const d = Math.hypot(nx - cx, ny - cy);
          if (d < best.d) best = { x: cx, y: cy, d };
        });
        nx = best.x;
        ny = best.y;
      }
    }
    (sc.obstacles || []).forEach(obs => {
      if (obs.type === 'ellipse') {
        const dx = (nx - obs.x) / obs.rx;
        const dy = (ny - obs.y) / obs.ry;
        const d = Math.hypot(dx, dy);
        if (d < 1.0) {
          const ang = d > 0.001 ? Math.atan2(dy, dx) : Math.PI * 0.5;
          nx = clamp(obs.x + Math.cos(ang) * obs.rx * 1.03, b.minX, b.maxX);
          ny = clamp(obs.y + Math.sin(ang) * obs.ry * 1.03, b.minY, b.maxY);
        }
      }
    });
    return { x: nx, y: ny };
  }

  function getDepthScale(sc, y) {
    if (!sc || !sc.depthScale) return 1;
    const b = sc.walkBounds;
    const t = clamp((y - b.minY) / Math.max(1, b.maxY - b.minY), 0, 1);
    return sc.depthScale.min + (sc.depthScale.max - sc.depthScale.min) * t;
  }

  function updateParallax(focusX, focusY) {
    const bg = $('#scene-bg');
    if (!bg) return;
    const px = clamp((50 - focusX) * 0.28, -14, 14);
    const py = clamp((50 - focusY) * 0.10, -5, 5);
    bg.style.setProperty('--par-x', `${px.toFixed(1)}px`);
    bg.style.setProperty('--par-y', `${py.toFixed(1)}px`);
  }

  const sleep = ms => new Promise(res => setTimeout(res, Math.max(40, Math.round(ms / battleSpeed))));
  const distPct = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function isPointInObstacle(sc, x, y) {
    if (Array.isArray(sc.walkAreas) && sc.walkAreas.length) {
      const inArea = sc.walkAreas.some(a => x >= a.minX && x <= a.maxX && y >= a.minY && y <= a.maxY);
      if (!inArea) return true;
    }
    return (sc.obstacles || []).some(obs => {
      if (obs.type === 'ellipse') {
        return Math.hypot((x - obs.x) / obs.rx, (y - obs.y) / obs.ry) < 1.0;
      }
      return false;
    });
  }

  function computeGoalText() {
    const st = Engine.getState();
    const seals = Engine.getAllSealsCount();
    const caughtCnt = Object.keys(st.caught).length;
    if (caughtCnt <= 2 && currentScene?.regionId === 'hub') return '目标：向右经商业街出城，捕捉 1 只野生星灵';
    if (seals < 3) return `目标：解除三大封印（当前 ${seals}/3），或前往星皇王庭铭碑`;
    if (!st.sealsBroken.seal_mythic) return '目标：前往星皇王庭踏入苍穹祭坛，挑战星皇！';
    return '目标：自由探索苍澜星 · 收集全部星灵图鉴';
  }

  function toast(msg) {
    const c = $('#toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => el.remove(), 2250);
  }

  function typePill(typeId, extraText = '') {
    const t = TYPES[typeId] || TYPES.astral;
    return `<span class="type-pill type-${typeId}">${t.name}${extraText ? ' ' + extraText : ''}</span>`;
  }

  function hpClass(pct) {
    if (pct <= 0.25) return 'low';
    if (pct <= 0.55) return 'mid';
    return '';
  }

  function aptInfo(rank) {
    return APT_TIERS.find(a => a.rank === rank) || APT_TIERS[1];
  }

  function natureText(natId) {
    const n = NATURES.find(x => x.id === natId);
    if (!n) return '星衡';
    const map = { atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度' };
    if (!n.up) return `${n.name}（均衡）`;
    return `${n.name}（+${map[n.up]}/-${map[n.down]}）`;
  }

  function showScreen(id) {
    $$('.screen').forEach(s => s.classList.remove('active'));
    $(`#${id}`).classList.add('active');
    sceneActive = id === 'screen-scene';
    if (sceneActive) {
      startSceneLoop();
      startSceneAmbient();
    } else {
      stopSceneLoop();
      stopSceneAmbient();
    }
  }

  // ===== 背景星尘粒子 =====
  function initStarfield() {
    const canvas = $('#bg-stars');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0;
    const stars = Array.from({ length: 70 }, () => ({
      x: Math.random(), y: Math.random(), r: 0.7 + Math.random() * 1.8,
      s: 0.002 + Math.random() * 0.005, p: Math.random() * Math.PI * 2,
    }));
    const resize = () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; };
    window.addEventListener('resize', resize);
    resize();
    const tick = t => {
      ctx.clearRect(0, 0, w, h);
      stars.forEach(st => {
        const a = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * st.s + st.p));
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2); ctx.fill();
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ===== 通用弹窗 =====
  let onModalClose = null;
  function openModal(title, bodyHtml, opts = {}) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = bodyHtml;
    $('#modal-box').classList.toggle('narrow', !!opts.narrow);
    $('#modal-close').classList.toggle('hidden', !!opts.hideClose);
    onModalClose = opts.onClose || null;
    $('#modal-overlay').classList.remove('hidden');
  }
  function closeModal() {
    $('#modal-overlay').classList.add('hidden');
    if (onModalClose) {
      const fn = onModalClose;
      onModalClose = null;
      fn();
    }
  }

  // ===== 界面 1：标题与初始星灵选择 =====
  function renderTitle() {
    const hasSave = Engine.loadState();
    if (hasSave) {
      const st = Engine.getState();
      visitedScenes = new Set(Array.isArray(st.visitedScenes) && st.visitedScenes.length ? st.visitedScenes : [st.currentSceneId || 'hub_avenue']);
      currentSceneId = SCENES[st.currentSceneId] ? st.currentSceneId : 'hub_avenue';
      currentRegionId = getScene(currentSceneId).regionId;
      const lead = st.team[0];
      $('#continue-summary').innerHTML = `
        检测到本地冒险存档：队长 <strong>${SPECIES[lead.speciesId].name} Lv.${lead.lv}</strong> ·
        出战 <strong>${st.team.length}/6</strong> ·
        封印 <strong>${Engine.getAllSealsCount()}/3</strong> ·
        图鉴 <strong>${Object.keys(st.caught).length}/${Object.keys(SPECIES).length}</strong> ·
        星币 <strong>${st.coins}</strong>
      `;
      $('#continue-panel').classList.remove('hidden');
      $('#starter-panel').classList.add('hidden');
    } else {
      $('#continue-panel').classList.add('hidden');
      $('#starter-panel').classList.remove('hidden');
    }
    renderStarterGrid();
  }

  function renderStarterGrid() {
    const ids = ['fire_1', 'water_1', 'grass_1'];
    $('#starter-grid').innerHTML = ids.map(id => {
      const sp = SPECIES[id];
      const evo = SPECIES[sp.evolveTo];
      const trait = TRAITS[sp.trait];
      const sigEntry = sp.learnset.find(l => SKILLS[l.skillId]?.exclusive);
      const sigName = sigEntry ? SKILLS[sigEntry.skillId].name : '';
      return `
        <div class="starter-card ${selectedStarter === id ? 'selected' : ''}" data-starter="${id}">
          <div class="starter-img-wrap"><img src="${sp.sprite}" alt="${sp.name}" /></div>
          <div class="starter-name">${sp.name} ${typePill(sp.type)}</div>
          <div class="starter-trait">特性「${trait.name}」· ${trait.desc}</div>
          <p class="starter-desc">${sp.desc}</p>
          <div class="starter-evo">★ 专属技：${sigName} · Lv.${sp.evolveLv} 进化→${evo.name}</div>
        </div>
      `;
    }).join('');
    $('#btn-start-game').disabled = !selectedStarter;
    $$('.starter-card').forEach(card => {
      card.addEventListener('click', () => {
        SFX.click();
        selectedStarter = card.dataset.starter;
        renderStarterGrid();
      });
    });
  }

  // ===== 界面 2：奥奇风浮空世界大地图（展示 6 大地区 → 点击展开互通子场景列表传送） =====
  function renderWorldMap() {
    const st = Engine.getState();
    const sealsCount = Engine.getAllSealsCount();
    $('#hud-coins').textContent = st.coins;
    $('#hud-seal-count').textContent = `${sealsCount}/3`;
    ['seal_fire', 'seal_water', 'seal_electric'].forEach(sid => {
      $(`#hud-seal-${sid.split('_')[1]}`).classList.toggle('broken', !!st.sealsBroken[sid]);
    });

    const iconMap = { hub: '城', meadow: '风', volcano: '炎', tide: '渊', ruins: '霆', altar: '皇' };
    $('#map-pins').innerHTML = REGIONS.map(reg => {
      const seal = reg.seal;
      const isCurrent = reg.id === currentRegionId;
      const isLocked = !!(seal && seal.requiresAllSeals && sealsCount < 3);
      const isBroken = !!(seal && st.sealsBroken[seal.id]);
      const hasUnvisited = reg.sceneIds.some(sid => !visitedScenes.has(sid));
      const showNew = (!reg.isHub && hasUnvisited && !isLocked) || (seal?.isMythic && sealsCount >= 3 && !isBroken);
      let badge = '';
      if (isCurrent) badge = `<span class="pin-here-tag">当前所在</span>`;
      else if (reg.isHub) badge = `<span class="pin-status done">主城 · 3街景</span>`;
      else if (seal) {
        badge = isBroken
          ? `<span class="pin-status done">已破封</span>`
          : isLocked
            ? `<span class="pin-status">封印 ${sealsCount}/3</span>`
            : `<span class="pin-status">${reg.sceneIds.length}场景</span>`;
      } else {
        badge = `<span class="pin-status">${reg.sceneIds.length}场景</span>`;
      }
      return `
        <div class="region-pin ${isCurrent || reg.id === mapDrawerRegionId ? 'active' : ''}" data-region="${reg.id}" style="left:${reg.pin.x}%; top:${reg.pin.y}%;" title="查看【${reg.name}】下的互通场景">
          <div class="pin-orb ${seal?.isMythic ? 'mythic' : ''} ${isLocked ? 'locked' : ''}" style="background:${reg.accent};">
            ${iconMap[reg.id] || '星'}
            ${showNew ? '<span class="pin-new-flag">NEW</span>' : ''}
          </div>
          <div class="pin-label">${reg.name}</div>
          ${badge}
        </div>
      `;
    }).join('');

    $$('.region-pin').forEach(pin => {
      pin.addEventListener('click', () => {
        SFX.click();
        mapDrawerRegionId = pin.dataset.region;
        renderWorldMap();
      });
    });

    renderMapDrawer();
  }

  function renderMapDrawer() {
    const drawer = $('#map-region-drawer');
    if (!mapDrawerRegionId) {
      drawer.classList.add('hidden');
      return;
    }
    const st = Engine.getState();
    const reg = getRegion(mapDrawerRegionId);
    const sealsCount = Engine.getAllSealsCount();
    const cards = reg.sceneIds.map(sid => {
      const sc = SCENES[sid];
      const isCur = sid === currentSceneId;
      let thumbHtml = '';
      let meta = '';
      let cls = '';
      if (sc.kind === 'hub') {
        thumbHtml = `<div class="subscene-thumb bg-thumb"><img src="${sc.bg}" alt="${sc.name}" /></div>`;
        meta = `安全街景 · 无野怪`;
      } else if (sc.kind === 'wild') {
        const sp = SPECIES[sc.wild.speciesId];
        const caught = !!st.caught[sp.id];
        thumbHtml = `<div class="subscene-thumb"><img src="${sp.sprite}" alt="${sp.name}" /></div>`;
        meta = `仅栖息：${sp.name}(${TYPES[sp.type].name}) Lv.${sc.wild.minLv}~${sc.wild.maxLv}${caught ? ' ✓' : ''}`;
      } else {
        const bsp = SPECIES[reg.seal.bossSpecies];
        const broken = !!st.sealsBroken[reg.seal.id];
        const locked = !!(reg.seal.requiresAllSeals && sealsCount < 3);
        thumbHtml = `<div class="subscene-thumb"><img src="${bsp.sprite}" alt="${bsp.name}" /></div>`;
        meta = locked ? `特殊封印 · 需破3封印 (${sealsCount}/3)` : broken ? `特殊封印 · 已破封（无野怪）` : `仅镇守：${bsp.name} Lv.${reg.seal.lv}（无野怪）`;
        cls = 'seal-card';
      }
      return `
        <button class="subscene-card ${cls} ${isCur ? 'current' : ''}" data-goscene="${sid}">
          ${thumbHtml}
          <div class="subscene-info">
            <div class="subscene-name">${sc.shortName} ${isCur ? '<span class="skill-tag">当前</span>' : sc.kind === 'seal' ? '<span class="sig-badge">封印</span>' : ''}</div>
            <div class="subscene-sub">${meta}</div>
          </div>
        </button>
      `;
    }).join('');

    drawer.classList.remove('hidden');
    drawer.innerHTML = `
      <div class="drawer-head">
        <div>
          <h3>${reg.name}</h3>
          <div style="font-size:11.5px;font-weight:700;color:var(--sky-deep);">${reg.subtitle}</div>
        </div>
        <button id="drawer-close" class="drawer-close">×</button>
      </div>
      <p class="drawer-desc">${reg.desc}</p>
      <div class="roster-group-title" style="margin-top:2px;">点击任意场景立即传送（场景内也可步行穿过光门互通）</div>
      <div class="subscene-list">${cards}</div>
    `;
    $('#drawer-close').addEventListener('click', () => { SFX.click(); mapDrawerRegionId = null; renderWorldMap(); });
    $$('#map-region-drawer [data-goscene]').forEach(btn => {
      btn.addEventListener('click', () => {
        SFX.confirm();
        mapDrawerRegionId = null;
        enterScene(btn.dataset.goscene);
      });
    });
  }

  // ===== 界面 3：可走动 2D 互动场景（主城街景 / 单一野生精灵场景 / 专属封印殿） =====
  function syncSceneHud() {
    const st = Engine.getState();
    $('#sc-coins').textContent = st.coins;
    ['seal_fire', 'seal_water', 'seal_electric'].forEach(sid => {
      $(`#sc-seal-${sid.split('_')[1]}`).classList.toggle('broken', !!st.sealsBroken[sid]);
    });
    if (currentScene && sceneRegion) {
      $('#scene-loc-dot').style.background = sceneRegion.accent;
      $('#scene-loc-name').textContent = currentScene.name;
      $('#scene-loc-sub').textContent = currentScene.subtitle;

      // 渲染本大地区互通子场景路径指示（只读面包屑；步行穿过光门互通，传送请打开【地图】）
      const routeBar = $('#scene-route-bar');
      routeBar.innerHTML = sceneRegion.sceneIds.map((sid, i) => {
        const s = SCENES[sid];
        const cur = sid === currentScene.id ? 'current' : '';
        return `${i > 0 ? '<span class="route-sep">▸</span>' : ''}<span class="route-chip ${cur}">${s.shortName}</span>`;
      }).join('');

      const goalPill = $('#scene-goal-pill');
      if (goalPill) goalPill.textContent = computeGoalText();

      // 更新王庭封印铭碑状态（保留羊皮纸徽标）
      $$('#scene-entities [data-seal-mon]').forEach(el => {
        const sid = el.dataset.sealMon;
        const broken = !!st.sealsBroken[sid];
        const pill = el.querySelector('.subtle-pill');
        if (pill) {
          pill.className = `subtle-pill ${broken ? 'seal-ok' : 'seal-wait'}`;
          pill.innerHTML = `<span class="subtle-ico">${broken ? '✓' : '封'}</span><span>${el.dataset.sealLabel} · ${broken ? '已破封' : '前往挑战'}</span>`;
        }
      });
    }
    if (petEl && st.team[0]) {
      const lead = st.team[0];
      const sp = SPECIES[lead.speciesId];
      const img = petEl.querySelector('img');
      if (img) img.src = sp.sprite;
      const tag = petEl.querySelector('.entity-tag');
      if (tag) tag.textContent = `${sp.name} Lv.${lead.lv}`;
    }
    if (bossEl && sceneRegion?.seal) {
      const broken = !!st.sealsBroken[sceneRegion.seal.id];
      const locked = !!(sceneRegion.seal.requiresAllSeals && Engine.getAllSealsCount() < 3);
      const tag = bossEl.querySelector('.boss-tag');
      const ring = bossEl.querySelector('.pedestal-ring');
      if (tag) {
        tag.className = `entity-tag boss-tag ${broken ? 'broken' : ''}`;
        tag.innerHTML = locked
          ? `${svgIcon('lock', '#dceeff')}<span>${sceneRegion.seal.name} (${Engine.getAllSealsCount()}/3)</span>`
          : broken
            ? `${svgIcon('check', '#c8ffe4')}<span>${SPECIES[sceneRegion.seal.bossSpecies].name} · 已破封</span>`
            : `${svgIcon('sword', '#ffe29a')}<span>${sceneRegion.seal.bossTitle} Lv.${sceneRegion.seal.lv}</span>`;
      }
      if (ring) ring.className = `pedestal-ring ${locked ? 'locked' : ''}`;
    }
  }

  function rollOneWildForScene(sc, avoidCenter = null) {
    if (!sc.wild) return null;
    const wCfg = sc.wild;
    const lv = wCfg.minLv + Math.floor(Math.random() * (wCfg.maxLv - wCfg.minLv + 1));
    const b = sc.walkBounds;
    let x = b.minX + 10 + Math.random() * (b.maxX - b.minX - 20);
    let y = b.minY + 4 + Math.random() * (b.maxY - b.minY - 8);
    if (avoidCenter && distPct(x, y, avoidCenter.x, avoidCenter.y) < 12) {
      x = x < 50 ? x + 20 : x - 20;
    }
    const safe = resolveWalkTarget(sc, x, y);
    x = safe.x; y = safe.y;
    const sp = SPECIES[wCfg.speciesId];
    const t = TYPES[sp.type];
    const uid = 'w_' + (sceneWildCounter++);

    const el = document.createElement('div');
    el.className = 'scene-entity wild-entity';
    el.dataset.wildUid = uid;
    el.innerHTML = `
      <div class="entity-tag"><span class="type-dot" style="background:${t.color};"></span>${sp.name} Lv.${lv}</div>
      <div class="entity-sprite-box"><img src="${sp.sprite}" alt="${sp.name}" style="width:78px;height:78px;" /></div>
      <div class="entity-shadow"></div>
    `;

    const wildObj = {
      uid, speciesId: wCfg.speciesId, lv, x, y, tx: x, ty: y,
      facing: Math.random() < 0.5 ? 1 : -1,
      moving: false,
      pauseTimer: 0.9 + Math.random() * 2.4,
      speed: 7.4 + Math.random() * 2.8,
      el,
    };

    el.addEventListener('click', e => {
      e.stopPropagation();
      if (!sceneActive) return;
      SFX.click();
      const tgt = resolveWalkTarget(sc, wildObj.x + (playerPos.x < wildObj.x ? -5 : 5), wildObj.y + 1);
      playerPos.tx = tgt.x;
      playerPos.ty = tgt.y;
      pendingInteract = { kind: 'wild', wildUid: wildObj.uid };
      showClickRipple(wildObj.x, wildObj.y);
    });

    $('#scene-entities').appendChild(el);
    applyEntityDom(el, wildObj.x, wildObj.y, wildObj.facing, false);
    return wildObj;
  }

  function applyEntityDom(el, x, y, facing, isMoving, baseZ = 0) {
    el.style.left = `${x.toFixed(2)}%`;
    el.style.top = `${y.toFixed(2)}%`;
    el.style.zIndex = String(Math.round(y * 10) + baseZ);
    const ds = getDepthScale(currentScene, y);
    el.style.setProperty('--depth-scale', ds.toFixed(3));
    const box = el.querySelector('.entity-sprite-box');
    if (box) box.classList.toggle('flip', facing < 0);
    el.classList.toggle('moving', !!isMoving);
    el.classList.toggle('walking', !!isMoving && el.dataset.role === 'player');
  }

  function enterSceneWithVeil(sceneId, opts = {}) {
    if (sceneTransitioning) return;
    const targetSc = getScene(sceneId);
    const veil = $('#scene-transition-veil');
    if (!veil || !sceneActive) { enterScene(sceneId, opts); return; }
    sceneTransitioning = true;
    veil.classList.add('show');
    const preloadDone = preloadImage(targetSc.bg);
    setTimeout(() => {
      preloadDone.then(() => {
        enterScene(sceneId, opts);
        setTimeout(() => {
          veil.classList.remove('show');
          sceneTransitioning = false;
        }, 90);
      });
    }, 170);
  }

  function showClickRipple(xPct, yPct) {
    const rp = $('#scene-click-ripple');
    rp.style.left = `${xPct}%`;
    rp.style.top = `${yPct}%`;
    rp.classList.remove('hidden');
    rp.style.animation = 'none';
    void rp.offsetWidth;
    rp.style.animation = '';
  }

  function enterScene(sceneId, opts = {}) {
    const keepPos = !!opts.keepPos;
    const sc = getScene(sceneId);
    const reg = getRegion(sc.regionId);
    const sceneChanged = currentSceneId !== sc.id;
    currentSceneId = sc.id;
    currentRegionId = reg.id;
    visitedScenes.add(sc.id);
    const saveSt = Engine.getState();
    saveSt.currentSceneId = sc.id;
    saveSt.currentRegionId = reg.id;
    saveSt.visitedScenes = Array.from(visitedScenes);
    Engine.saveState();
    // 后台静默预加载相邻光门场景图片，保证切图零闪白
    (sc.portals || []).forEach(pt => {
      const nextSc = SCENES[pt.to];
      if (nextSc?.bg) preloadImage(nextSc.bg);
    });
    currentScene = sc;
    sceneRegion = reg;
    pendingInteract = null;
    portalCooldown = 1.0;

    const bgImg = $('#scene-bg');
    bgImg.src = sc.bg;
    bgImg.style.filter = sc.bgFilter || '';
    const entWrap = $('#scene-entities');

    if (!keepPos || sceneChanged || !playerEl) {
      entWrap.innerHTML = '';
      sceneWilds = [];

      const spPos = opts.entryPos || sc.spawnPos;
      playerPos = { x: spPos.x, y: spPos.y, tx: spPos.x, ty: spPos.y, facing: 1, walking: false };
      petPos = { x: clamp(playerPos.x - 7, sc.walkBounds.minX, sc.walkBounds.maxX), y: playerPos.y + 1, facing: 1, walking: false };

      // 1. 渲染主城实景交互地标（羊皮纸金边微标，精准锚定在建筑/喷泉/铭碑上！）
      const lmIcons = { fountain: '泉', shop: '商', train: '训', codex: '鉴', chart: '克', seal_mon: '封' };
      (sc.landmarks || []).forEach(lm => {
        const el = document.createElement('div');
        el.className = 'scene-entity subtle-landmark';
        if (lm.kind === 'seal_mon') {
          el.dataset.sealMon = lm.sealId;
          el.dataset.sealLabel = lm.label;
        }
        el.innerHTML = `<div class="subtle-pill"><span class="subtle-ico">${lmIcons[lm.kind] || '✦'}</span><span>${lm.label}</span></div>`;
        el.style.left = `${lm.x}%`;
        el.style.top = `${lm.y}%`;
        el.style.zIndex = String(Math.round((lm.interactY ?? lm.y) * 10) + 1);
        el.addEventListener('click', e => {
          e.stopPropagation();
          SFX.click();
          const tgt = resolveWalkTarget(sc, lm.interactX ?? lm.x, lm.interactY ?? (lm.y + 6));
          playerPos.tx = tgt.x;
          playerPos.ty = tgt.y;
          pendingInteract = { kind: lm.kind, targetScene: lm.targetScene };
          showClickRipple(playerPos.tx, playerPos.ty);
        });
        entWrap.appendChild(el);
      });

      // 2. 渲染场景互通传送光门（2.5D 贴地旋转光阵！）
      (sc.portals || []).forEach(pt => {
        const el = document.createElement('div');
        el.className = 'scene-entity portal-entity';
        const arrow = pt.dir === 'left' ? '◂' : pt.dir === 'right' ? '▸' : pt.dir === 'up' ? '▴' : '▾';
        el.innerHTML = `
          <div class="portal-ring ${pt.isSeal ? 'seal' : pt.isWild ? 'wild' : ''}"><span class="portal-arrow">${arrow}</span></div>
          <div class="portal-label">${pt.label}</div>
        `;
        el.style.left = `${pt.x}%`;
        el.style.top = `${pt.y}%`;
        el.style.zIndex = String(Math.round(pt.y * 10) + 1);
        el.addEventListener('click', e => {
          e.stopPropagation();
          SFX.click();
          const tgt = resolveWalkTarget(sc, pt.x, pt.y);
          playerPos.tx = tgt.x;
          playerPos.ty = tgt.y;
          pendingInteract = { kind: 'portal', to: pt.to, entryPos: pt.entryPos };
          showClickRipple(tgt.x, tgt.y);
        });
        entWrap.appendChild(el);
      });

      // 3. 特殊封印圣殿 Boss 台（无野怪！）
      bossEl = null;
      if (sc.kind === 'seal' && reg.seal && sc.bossPos) {
        const bsp = SPECIES[reg.seal.bossSpecies];
        const size = reg.seal.isMythic ? 168 : 146;
        bossEl = document.createElement('div');
        bossEl.className = 'scene-entity';
        bossEl.innerHTML = `
          <div class="entity-tag boss-tag"></div>
          <div class="entity-sprite-box"><img src="${bsp.sprite}" alt="${bsp.name}" style="width:${size}px;height:${size}px;" /></div>
          <div class="pedestal-ring"></div>
        `;
        bossEl.style.left = `${sc.bossPos.x}%`;
        bossEl.style.top = `${sc.bossPos.y}%`;
        bossEl.style.zIndex = String(Math.round(sc.bossPos.y * 10) + 2);
        bossEl.style.setProperty('--depth-scale', getDepthScale(sc, sc.bossPos.y).toFixed(3));
        bossEl.addEventListener('click', e => {
          e.stopPropagation();
          SFX.click();
          const tgt = resolveWalkTarget(sc, sc.bossPos.x + (playerPos.x < sc.bossPos.x ? -11 : 11), sc.bossPos.y + 6);
          playerPos.tx = tgt.x;
          playerPos.ty = tgt.y;
          pendingInteract = { kind: 'boss' };
          showClickRipple(sc.bossPos.x, sc.bossPos.y);
        });
        entWrap.appendChild(bossEl);
      }

      // 4. 野外场景：严格只生成本场景唯一专属的野生精灵（每次进入随机 3~4 只，定期移动！）
      if (sc.kind === 'wild' && sc.wild) {
        const minC = sc.wild.minCount ?? sc.wild.count ?? 3;
        const maxC = sc.wild.maxCount ?? sc.wild.count ?? 4;
        sceneWildTarget = minC + Math.floor(Math.random() * (maxC - minC + 1));
        for (let i = 0; i < sceneWildTarget; i++) {
          const w = rollOneWildForScene(sc, playerPos);
          if (w) sceneWilds.push(w);
        }
      } else {
        sceneWildTarget = 0;
      }

      // 5. 跟随首发星灵
      const lead = Engine.getState().team[0];
      const leadSp = SPECIES[lead.speciesId];
      petEl = document.createElement('div');
      petEl.className = 'scene-entity no-click';
      petEl.innerHTML = `
        <div class="entity-tag" style="background:rgba(36,126,214,0.85);font-size:10px;">${leadSp.name} Lv.${lead.lv}</div>
        <div class="entity-sprite-box"><img src="${leadSp.sprite}" alt="${leadSp.name}" style="width:64px;height:64px;" /></div>
        <div class="entity-shadow"></div>
      `;
      entWrap.appendChild(petEl);
      applyEntityDom(petEl, petPos.x, petPos.y, petPos.facing, false, 2);

      // 6. 主角探险员
      playerEl = document.createElement('div');
      playerEl.className = 'scene-entity no-click';
      playerEl.dataset.role = 'player';
      playerEl.innerHTML = `
        <div class="entity-tag player-tag">星穹巡行者</div>
        <div class="entity-sprite-box"><img src="assets/sprite_player.png" alt="主角" style="width:88px;height:88px;" /></div>
        <div class="entity-shadow"></div>
      `;
      entWrap.appendChild(playerEl);
      applyEntityDom(playerEl, playerPos.x, playerPos.y, playerPos.facing, false, 3);
    } else if (lastBattledWildUid) {
      const idx = sceneWilds.findIndex(w => w.uid === lastBattledWildUid);
      if (idx >= 0) {
        sceneWilds[idx].el.remove();
        sceneWilds.splice(idx, 1);
      }
      lastBattledWildUid = null;
      if (sc.kind === 'wild' && sc.wild) {
        setTimeout(() => {
          if (currentScene && currentScene.id === sc.id && sceneWilds.length < sceneWildTarget) {
            const nw = rollOneWildForScene(sc, playerPos);
            if (nw) sceneWilds.push(nw);
          }
        }, 2600);
      }
    }

    syncSceneHud();
    updateParallax(playerPos.x, playerPos.y);
    showScreen('screen-scene');
  }

  function startSceneLoop() {
    if (sceneLoopId) return;
    sceneLastTime = performance.now();
    const step = now => {
      if (!sceneActive) { sceneLoopId = null; return; }
      const dt = Math.min(0.05, (now - sceneLastTime) / 1000);
      sceneLastTime = now;
      updateScene(dt);
      sceneLoopId = requestAnimationFrame(step);
    };
    sceneLoopId = requestAnimationFrame(step);
  }
  function stopSceneLoop() {
    if (sceneLoopId) cancelAnimationFrame(sceneLoopId);
    sceneLoopId = null;
  }

  function updateScene(dt) {
    if (!currentScene || !playerEl) return;
    const b = currentScene.walkBounds;

    // 1. 野生星灵阶段性自由移动
    sceneWilds.forEach(w => {
      const beingChased = pendingInteract?.kind === 'wild' && pendingInteract.wildUid === w.uid;
      if (beingChased) {
        w.moving = false;
        applyEntityDom(w.el, w.x, w.y, playerPos.x < w.x ? -1 : 1, false);
        return;
      }
      if (w.moving) {
        const dx = w.tx - w.x;
        const dy = w.ty - w.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.8) {
          w.x = w.tx; w.y = w.ty; w.moving = false;
          w.pauseTimer = 2.0 + Math.random() * 2.6;
        } else {
          const mv = Math.min(d, w.speed * dt);
          const next = resolveWalkTarget(currentScene, w.x + (dx / d) * mv, w.y + (dy / d) * mv);
          w.x = next.x; w.y = next.y;
          if (Math.abs(dx) > 0.2) w.facing = dx >= 0 ? 1 : -1;
        }
      } else {
        w.pauseTimer -= dt;
        if (w.pauseTimer <= 0) {
          const safe = resolveWalkTarget(currentScene, w.x + (Math.random() - 0.5) * 26, w.y + (Math.random() - 0.5) * 14);
          w.tx = safe.x; w.ty = safe.y; w.moving = true;
        }
      }
      applyEntityDom(w.el, w.x, w.y, w.facing, w.moving);
    });

    // 2. 主角走动（动态追击移动中的野怪 + 靠近光门自然切图 + 避开喷泉障碍）
    if (portalCooldown > 0) portalCooldown -= dt;
    if (pendingInteract?.kind === 'wild') {
      const targetW = sceneWilds.find(w => w.uid === pendingInteract.wildUid);
      if (!targetW) {
        pendingInteract = null;
      } else {
        const chasePt = resolveWalkTarget(currentScene, targetW.x + (playerPos.x < targetW.x ? -4 : 4), targetW.y);
        playerPos.tx = chasePt.x;
        playerPos.ty = chasePt.y;
        if (distPct(playerPos.x, playerPos.y, targetW.x, targetW.y) <= 7.8) {
          const action = pendingInteract;
          pendingInteract = null;
          playerPos.walking = false;
          triggerSceneInteract(action);
          return;
        }
      }
    }

    const pdx = playerPos.tx - playerPos.x;
    const pdy = playerPos.ty - playerPos.y;
    const pd = Math.hypot(pdx, pdy);
    if (pd > 0.9) {
      const mv = Math.min(pd, 25 * dt);
      const next = resolveWalkTarget(currentScene, playerPos.x + (pdx / pd) * mv, playerPos.y + (pdy / pd) * mv);
      playerPos.x = next.x;
      playerPos.y = next.y;
      playerPos.walking = true;
      if (Math.abs(pdx) > 0.2) playerPos.facing = pdx >= 0 ? 1 : -1;
      puffTimer -= dt;
      if (puffTimer <= 0) {
        puffTimer = currentScene.fx?.waterFloor ? 0.18 : 0.14;
        stepPuffs.push({
          x: playerPos.x / 100,
          y: (playerPos.y - 0.5) / 100,
          r: currentScene.fx?.waterFloor ? 6 + Math.random() * 4 : 4 + Math.random() * 4,
          life: currentScene.fx?.waterFloor ? 0.65 : 0.48,
          max: currentScene.fx?.waterFloor ? 0.65 : 0.48,
          vx: currentScene.fx?.waterFloor ? 0 : -playerPos.facing * 0.015,
          isWater: !!currentScene.fx?.waterFloor,
        });
      }
      updateParallax(playerPos.x, playerPos.y);

      // 走近光门边缘自动触发切图（无需精确点击圆心）
      if (portalCooldown <= 0 && !sceneTransitioning) {
        const hitPortal = (currentScene.portals || []).find(pt => distPct(playerPos.x, playerPos.y, pt.x, pt.y) < 6.4 && (!pendingInteract || pendingInteract.kind === 'portal'));
        if (hitPortal) {
          pendingInteract = null;
          playerPos.walking = false;
          portalCooldown = 1.2;
          SFX.confirm();
          enterSceneWithVeil(hitPortal.to, { entryPos: hitPortal.entryPos });
          return;
        }
      }
    } else {
      playerPos.x = playerPos.tx; playerPos.y = playerPos.ty; playerPos.walking = false;
      if (pendingInteract) {
        const action = pendingInteract;
        pendingInteract = null;
        triggerSceneInteract(action);
      }
    }
    applyEntityDom(playerEl, playerPos.x, playerPos.y, playerPos.facing, playerPos.walking, 3);

    // 3. 跟随首发星灵
    const rawF = resolveWalkTarget(currentScene, playerPos.x - playerPos.facing * 7.5, playerPos.y + 1.2);
    const fdx = rawF.x - petPos.x;
    const fdy = rawF.y - petPos.y;
    const fd = Math.hypot(fdx, fdy);
    if (fd > 1.8) {
      const mv = Math.min(fd, 21 * dt);
      const fNext = resolveWalkTarget(currentScene, petPos.x + (fdx / fd) * mv, petPos.y + (fdy / fd) * mv);
      petPos.x = fNext.x; petPos.y = fNext.y; petPos.walking = true;
      if (Math.abs(fdx) > 0.2) petPos.facing = fdx >= 0 ? 1 : -1;
    } else { petPos.walking = false; }
    applyEntityDom(petEl, petPos.x, petPos.y, petPos.facing, petPos.walking, 2);
  }

  function triggerSceneInteract(action) {
    const st = Engine.getState();
    if (action.kind === 'portal') {
      SFX.confirm();
      enterSceneWithVeil(action.to, { entryPos: action.entryPos });
    } else if (action.kind === 'wild') {
      const w = sceneWilds.find(x => x.uid === action.wildUid);
      if (!w) return;
      if (!st.team.some(m => m.hp > 0)) { SFX.error(); toast('全队已筋疲力尽，请先点击【星泉】免费恢复！'); return; }
      SFX.confirm();
      lastBattledWildUid = w.uid;
      const battle = Engine.createEncounterBattle(sceneRegion.id, w.speciesId, w.lv);
      if (battle) enterBattle(battle);
    } else if (action.kind === 'boss') {
      if (!sceneRegion.seal) return;
      if (sceneRegion.seal.requiresAllSeals && Engine.getAllSealsCount() < 3) {
        SFX.error();
        toast(`需先破除三大区域封印 (${Engine.getAllSealsCount()}/3)，方可开启神兽试炼！`);
        return;
      }
      if (!st.team.some(m => m.hp > 0)) { SFX.error(); toast('请先在【星泉】恢复全队后再挑战封印！'); return; }
      SFX.confirm();
      const battle = Engine.startSealBattle(sceneRegion.id);
      if (battle) enterBattle(battle);
    } else if (action.kind === 'fountain') {
      Engine.healAllTeam(); SFX.heal(); syncSceneHud();
      toast('星泉喷泉涌出清辉，全队生命与 PP 已完全恢复！');
    } else if (action.kind === 'shop') {
      SFX.click(); openShopModal();
    } else if (action.kind === 'train') {
      SFX.click(); bagActiveTab = 'stats'; openSpriteBag();
    } else if (action.kind === 'codex') {
      SFX.click(); openCodexModal();
    } else if (action.kind === 'chart') {
      SFX.click(); openChartModal();
    } else if (action.kind === 'seal_mon' && action.targetScene) {
      SFX.confirm();
      enterSceneWithVeil(action.targetScene);
    }
  }

  // 双层 2.5D 动态光效与环境粒子（后景：丁达尔光束 / 喷泉水雾涟漪 / 晶石光晕；前景：花瓣 / 星尘 / 余烬 / 泡泡 / 雷弧 / 脚步尘烟）
  function startSceneAmbient() {
    stopSceneAmbient();
    const backCanvas = $('#scene-fx-back');
    const canvas = $('#scene-ambient');
    if (!canvas || !currentScene) return;
    const bCtx = backCanvas ? backCanvas.getContext('2d') : null;
    const ctx = canvas.getContext('2d');
    const sc = currentScene;
    const fx = sc.fx || {};
    const mode = sc.ambient || 'star';
    stepPuffs = [];

    const palette = {
      sakura: ['#ffd1e1', '#ffabc9', '#fff0f5', '#ffe7f0'],
      petal: ['#ffd1dc', '#fff3b8', '#ffffff'],
      ember: ['#ff9c42', '#ffd166', '#ff5a36'],
      bubble: ['#d6f8ff', '#ffffff', '#70dcff'],
      spark: ['#7cf6ff', '#ffe066', '#c29eff'],
      star: ['#fff6bd', '#9ce6ff', '#ffffff'],
    }[mode] || ['#fff'];

    const count = mode === 'sakura' ? 32 : mode === 'ember' ? 30 : 26;
    const parts = Array.from({ length: count }, () => ({
      x: Math.random(), y: Math.random(),
      r: mode === 'sakura' ? 4.5 + Math.random() * 4.5 : mode === 'bubble' ? 3.5 + Math.random() * 6 : 2 + Math.random() * 3.5,
      vx: mode === 'sakura' ? -(0.022 + Math.random() * 0.025) : (Math.random() - 0.5) * 0.032,
      vy: mode === 'ember' || mode === 'bubble' ? -(0.035 + Math.random() * 0.045) : (0.02 + Math.random() * 0.035),
      col: palette[Math.floor(Math.random() * palette.length)],
      ph: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpd: (Math.random() - 0.5) * 2.4,
    }));

    const sprays = fx.fountain ? Array.from({ length: 18 }, () => ({
      ang: -Math.PI * 0.5 + (Math.random() - 0.5) * 1.15,
      spd: 0.018 + Math.random() * 0.024,
      age: Math.random(),
      size: 2 + Math.random() * 3,
    })) : [];

    const drawStar = (c, cx, cy, r, col, alpha) => {
      c.save(); c.globalAlpha = alpha; c.fillStyle = col; c.translate(cx, cy);
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r * 1.5 : r * 0.35;
        const a = (i * Math.PI) / 4;
        if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      c.closePath(); c.fill(); c.restore();
    };

    let lastT = performance.now();
    const tick = t => {
      if (!sceneActive) return;
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;
      const w = canvas.width = canvas.clientWidth || window.innerWidth;
      const h = canvas.height = canvas.clientHeight || window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // 后景动态光效（丁达尔光束 / 晶石光晕 / 喷泉水雾与水面涟漪）
      if (bCtx && backCanvas) {
        const bw = backCanvas.width = backCanvas.clientWidth || w;
        const bh = backCanvas.height = backCanvas.clientHeight || h;
        bCtx.clearRect(0, 0, bw, bh);

        if (fx.sunbeams) {
          bCtx.save();
          bCtx.globalCompositeOperation = 'screen';
          const ox = (fx.sunbeams.x / 100) * bw;
          const cnt = fx.sunbeams.count || 3;
          for (let i = 0; i < cnt; i++) {
            const sway = Math.sin(t * 0.00045 + i * 1.4) * 28;
            const bx = ox + (i - 1.2) * 140 + sway;
            const grad = bCtx.createLinearGradient(bx, 0, bx - 260, bh * 0.85);
            grad.addColorStop(0, fx.sunbeams.color);
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            bCtx.fillStyle = grad;
            bCtx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 0.0008 + i);
            bCtx.beginPath();
            bCtx.moveTo(bx - 36, -10);
            bCtx.lineTo(bx + 68, -10);
            bCtx.lineTo(bx - 160, bh * 0.9);
            bCtx.lineTo(bx - 330, bh * 0.9);
            bCtx.closePath();
            bCtx.fill();
          }
          bCtx.restore();
        }

        if (fx.glows) {
          bCtx.save();
          bCtx.globalCompositeOperation = 'screen';
          fx.glows.forEach((g, idx) => {
            const pulse = 0.85 + 0.25 * Math.sin(t * 0.0022 + idx * 1.7);
            const gx = (g.x / 100) * bw, gy = (g.y / 100) * bh;
            const rad = g.r * pulse;
            const rg = bCtx.createRadialGradient(gx, gy, 0, gx, gy, rad);
            rg.addColorStop(0, g.color);
            rg.addColorStop(1, 'rgba(255,255,255,0)');
            bCtx.fillStyle = rg;
            bCtx.beginPath(); bCtx.arc(gx, gy, rad, 0, Math.PI * 2); bCtx.fill();
          });
          bCtx.restore();
        }

        if (fx.bridge && fx.bridge.length) {
          fx.bridge.forEach((st, idx) => {
            const floatY = Math.sin(t * 0.002 + idx * 1.1) * 3.5;
            const bx = (st.x / 100) * bw;
            const by = (st.y / 100) * bh + floatY;
            const rx = (st.rx / 100) * bw;
            const ry = (st.ry / 100) * bh;
            bCtx.save();
            bCtx.fillStyle = 'rgba(120,90,220,0.22)';
            bCtx.beginPath(); bCtx.ellipse(bx, by + 6, rx * 1.15, ry * 1.15, 0, 0, Math.PI * 2); bCtx.fill();
            bCtx.fillStyle = 'rgba(84,102,138,0.88)';
            bCtx.strokeStyle = 'rgba(176,220,255,0.85)';
            bCtx.lineWidth = 2;
            bCtx.beginPath(); bCtx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2); bCtx.fill(); bCtx.stroke();
            bCtx.strokeStyle = 'rgba(255,220,120,0.68)';
            bCtx.lineWidth = 1.2;
            bCtx.beginPath(); bCtx.ellipse(bx, by, rx * 0.62, ry * 0.56, 0, 0, Math.PI * 2); bCtx.stroke();
            bCtx.restore();
          });
        }

        if (fx.fountain) {
          const fxX = (fx.fountain.x / 100) * bw;
          const fxY = (fx.fountain.y / 100) * bh;
          const baseY = ((fx.fountain.baseY || fx.fountain.y + 12) / 100) * bh;
          // 水池扩散涟漪
          if (!fx.fountain.subtle) {
            for (let k = 0; k < 3; k++) {
              const p = ((t * 0.00038 + k * 0.33) % 1);
              bCtx.save();
              bCtx.strokeStyle = `rgba(210,248,255,${((1 - p) * 0.55).toFixed(2)})`;
              bCtx.lineWidth = 2;
              bCtx.beginPath();
              bCtx.ellipse(fxX, baseY, 26 + p * 84, 7 + p * 21, 0, 0, Math.PI * 2);
              bCtx.stroke();
              bCtx.restore();
            }
          }
          // 喷泉水花微粒
          sprays.forEach(s => {
            s.age = (s.age + dt * 0.72) % 1;
            const sx = fxX + Math.cos(s.ang) * s.spd * bw * s.age * 2.2;
            const sy = fxY + Math.sin(s.ang) * s.spd * bh * s.age * 3.0 + (s.age * s.age) * 90;
            bCtx.save();
            bCtx.fillStyle = `rgba(220,252,255,${((1 - s.age) * 0.85).toFixed(2)})`;
            bCtx.beginPath(); bCtx.arc(sx, sy, s.size * (1 - s.age * 0.4), 0, Math.PI * 2); bCtx.fill();
            bCtx.restore();
          });
        }
      }

      // 前景环境粒子
      parts.forEach(p => {
        const wobble = Math.sin(t * 0.0018 + p.ph) * 0.015;
        p.x = (p.x + (p.vx + wobble * (mode === 'sakura' ? 0.8 : 0.2)) * dt + 1) % 1;
        p.y = (p.y + p.vy * dt + 1) % 1;
        p.rot += p.rotSpd * dt;
        const alpha = clamp(0.32 + 0.52 * Math.sin(t * 0.0024 + p.ph), 0.14, 0.9);
        const px = p.x * w, py = p.y * h;
        if (mode === 'sakura') {
          ctx.save();
          ctx.translate(px, py); ctx.rotate(p.rot);
          ctx.scale(1, 0.58 + 0.42 * Math.abs(Math.sin(p.rot)));
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.col;
          ctx.beginPath();
          ctx.moveTo(0, -p.r);
          ctx.bezierCurveTo(p.r * 0.9, -p.r * 0.6, p.r * 0.9, p.r * 0.8, 0, p.r);
          ctx.bezierCurveTo(-p.r * 0.9, p.r * 0.8, -p.r * 0.9, -p.r * 0.6, 0, -p.r);
          ctx.fill();
          ctx.restore();
        } else if (mode === 'bubble') {
          ctx.save(); ctx.globalAlpha = alpha;
          ctx.strokeStyle = p.col; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(px - p.r * 0.32, py - p.r * 0.32, Math.max(1, p.r * 0.24), 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (mode === 'star') {
          drawStar(ctx, px, py, p.r, p.col, alpha);
        } else if (mode === 'ember') {
          ctx.save(); ctx.globalAlpha = alpha;
          ctx.shadowColor = '#ff7b29'; ctx.shadowBlur = 8;
          ctx.fillStyle = p.col;
          ctx.beginPath(); ctx.arc(px, py, p.r * 0.85, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else {
          ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = p.col;
          ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      });

      // 雷鸣微电弧闪光（遗迹 / 鸣雷花谷）
      if (fx.lightning && fx.lightning.length) {
        lightningTimer -= dt;
        if (lightningTimer <= 0) {
          lightningTimer = 1.6 + Math.random() * 2.8;
          const anchor = fx.lightning[Math.floor(Math.random() * fx.lightning.length)];
          lightningFlash = { x: anchor.x / 100, y: anchor.y / 100, life: 0.16 };
        }
        if (lightningFlash && lightningFlash.life > 0) {
          lightningFlash.life -= dt;
          ctx.save();
          ctx.strokeStyle = `rgba(180,240,255,${clamp(lightningFlash.life * 6, 0, 0.9)})`;
          ctx.lineWidth = 2.4; ctx.shadowColor = '#78b4ff'; ctx.shadowBlur = 12;
          let lx = lightningFlash.x * w, ly = lightningFlash.y * h - 65;
          ctx.beginPath(); ctx.moveTo(lx, ly);
          for (let s = 0; s < 5; s++) {
            lx += (Math.random() - 0.5) * 34; ly += 22 + Math.random() * 14;
            ctx.lineTo(lx, ly);
          }
          ctx.stroke(); ctx.restore();
        }
      }

      // 主角脚步尘烟 / 浅水涟漪
      for (let i = stepPuffs.length - 1; i >= 0; i--) {
        const pf = stepPuffs[i];
        pf.life -= dt;
        if (pf.life <= 0) { stepPuffs.splice(i, 1); continue; }
        pf.x += pf.vx * dt;
        if (!pf.isWater) pf.y -= 0.015 * dt;
        const k = pf.life / pf.max;
        ctx.save();
        if (pf.isWater) {
          ctx.globalAlpha = k * 0.72;
          ctx.strokeStyle = '#c8f6ff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(pf.x * w, pf.y * h, pf.r * (3.2 - k * 2.1), pf.r * (1.0 - k * 0.62), 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.globalAlpha = k * 0.52;
          ctx.fillStyle = '#fff5dc';
          ctx.beginPath();
          ctx.arc(pf.x * w, pf.y * h, pf.r * (1.8 - k * 0.8), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ambientLoopId = requestAnimationFrame(tick);
    };
    ambientLoopId = requestAnimationFrame(tick);
  }
  function stopSceneAmbient() {
    if (ambientLoopId) cancelAnimationFrame(ambientLoopId);
    if (fxBackLoopId) cancelAnimationFrame(fxBackLoopId);
    ambientLoopId = null; fxBackLoopId = null;
  }

  // ===== 图一风格：经典天蓝「精灵背包」 =====
  function openSpriteBag(focusUid = null) {
    const st = Engine.getState();
    const all = [...st.team, ...st.box];
    if (focusUid && all.some(s => s.uid === focusUid)) bagSelectedUid = focusUid;
    if (!bagSelectedUid || !all.some(s => s.uid === bagSelectedUid)) {
      bagSelectedUid = st.team[0]?.uid;
    }
    renderSpriteBag();
    $('#bag-overlay').classList.remove('hidden');
  }

  function closeSpriteBag() {
    $('#bag-overlay').classList.add('hidden');
    if (sceneActive) syncSceneHud();
  }

  function renderSpriteBag() {
    const st = Engine.getState();
    const all = [...st.team, ...st.box];
    const sel = all.find(s => s.uid === bagSelectedUid) || st.team[0];
    if (!sel) return;
    bagSelectedUid = sel.uid;
    const sp = SPECIES[sel.speciesId];
    const stats = calcStats(sel);
    const power = calcPower(sel);
    const trait = TRAITS[sp.trait];
    const apt = aptInfo(sel.aptitude);
    const inTeam = st.team.some(s => s.uid === sel.uid);
    const isLead = st.team[0]?.uid === sel.uid;
    const expNeed = expForNext(sel.lv);
    const expPct = Math.min(100, Math.round((sel.exp / expNeed) * 100));
    const potUsed = Engine.totalPotUsed(sel);

    // 专属技能提示
    const sigCount = sp.learnset.filter(l => SKILLS[l.skillId]?.exclusive).length;

    // 右侧 Tab 内容
    let rightInner = '';
    if (bagActiveTab === 'info') {
      const evoSp = sp.evolveTo ? SPECIES[sp.evolveTo] : null;
      rightInner = `
        <div class="bag-info-grid">
          <div class="bag-info-row"><span>图鉴序号</span><strong>#${sp.dexNo || '001'}</strong></div>
          <div class="bag-info-row"><span>等级</span><strong>Lv. ${sel.lv}</strong></div>
          <div class="bag-info-row"><span>天赋资质</span><strong style="color:${apt.rank === 'SS' ? '#ffe066' : '#fff'};">${sel.aptitude} · ${apt.title}</strong></div>
          <div class="bag-info-row"><span>性格</span><strong>${natureText(sel.natureId)}</strong></div>
        </div>
        <div style="font-size:12px;font-weight:800;margin-bottom:2px;display:flex;justify-content:space-between;">
          <span>升级所需经验</span><span>${sel.exp} / ${expNeed}</span>
        </div>
        <div class="bag-exp-bar"><div class="bag-exp-fill" style="width:${expPct}%"></div></div>
        <div class="bag-power-banner ${bagFlashTarget === 'power' ? 'flash-pop' : ''}">
          <span class="power-lbl">战力</span>
          <span class="power-num">${power}</span>
          <span style="margin-left:auto;font-size:11.5px;font-weight:800;color:#fff8dc;">专属技 ×${sigCount} · 可学 ${sp.learnset.length} 招</span>
        </div>
        ${bagLastEvoBanner && bagLastEvoBanner.uid === sel.uid ? `
          <div class="bag-evo-banner flash-pop" style="margin-bottom:10px;">
            <div><div>进化完成！</div><div>${bagLastEvoBanner.oldName} → ${bagLastEvoBanner.newName}</div></div>
            <img src="${SPECIES[bagLastEvoBanner.newSpeciesId].sprite}" alt="${bagLastEvoBanner.newName}" />
          </div>
        ` : ''}
        <div class="bag-feature-tiles">
          <div class="bag-tile">
            <div class="bag-tile-ico">✦</div>
            <div>
              <div class="bag-tile-title">特性「${trait.name}」</div>
              <div class="bag-tile-desc">${trait.desc}</div>
            </div>
          </div>
          <div class="bag-tile">
            <div class="bag-tile-ico">${evoSp ? `<img src="${evoSp.sprite}" alt="${evoSp.name}" />` : svgIcon('crown', '#ffe88a')}</div>
            <div>
              <div class="bag-tile-title">${evoSp ? `Lv.${sp.evolveLv} 进化` : '完全形态'}</div>
              <div class="bag-tile-desc">${evoSp ? `可进化为【${evoSp.name}】，解锁更强专属技！` : `${sp.rarity} · ${sp.desc}`}</div>
            </div>
          </div>
        </div>
      `;
    } else if (bagActiveTab === 'stats') {
      const statDefs = [['hp','生命'],['atk','物攻'],['def','物防'],['spa','特攻'],['spd','特防'],['spe','速度']];
      const resists = TYPE_ORDER.filter(t => getEffectiveness(t, sp.type) <= 0.5);
      const weaks = TYPE_ORDER.filter(t => getEffectiveness(t, sp.type) >= 2);
      rightInner = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:12.5px;font-weight:800;">
          <span>六维能力与潜能训练 (${potUsed}/${Engine.POT_TOTAL_MAX})</span>
          <span>可用潜能：<strong style="color:#ffe066;">${sel.potPts || 0}</strong> <button id="bag-reset-pot" class="bag-mini-btn" style="margin-left:6px;padding:2px 8px;">重置</button></span>
        </div>
        ${statDefs.map(([k, lbl]) => {
          const val = stats[k];
          const pv = sel.pot[k] || 0;
          const pct = Math.min(100, Math.round((val / (k === 'hp' ? 280 : 180)) * 100));
          const canPlus = (sel.potPts || 0) > 0 && pv < Engine.POT_STAT_MAX && potUsed < Engine.POT_TOTAL_MAX;
          return `
            <div class="bag-stat-row ${bagFlashTarget === 'stat_' + k ? 'flash-pop' : ''}">
              <span>${lbl}</span>
              <strong style="color:#ffe896;">${val}</strong>
              <div class="bag-stat-track"><div class="bag-stat-fill" style="width:${pct}%"></div></div>
              <span style="font-size:11px;color:#b8e2ff;">潜+${pv}</span>
              <button class="pot-plus" data-pot="${k}" ${canPlus ? '' : 'disabled'}>+</button>
            </div>
          `;
        }).join('')}
        <div class="bag-resist-row">
          <span style="color:#8effc1;font-weight:900;">联防抵抗(0.5×):</span>
          ${resists.map(t => typePill(t)).join('') || '<span>无</span>'}
        </div>
        <div class="bag-resist-row">
          <span style="color:#ffb3b3;font-weight:900;">注意受克(2×):</span>
          ${weaks.map(t => typePill(t)).join('') || '<span>无</span>'}
        </div>
      `;
    } else {
      // 技能页签：先点击上方槽位高亮，再点下方任意已习得技能即可直接替换（无空槽尴尬）
      const slotCards = Array.from({ length: 4 }, (_, i) => {
        const sid = sel.equippedSkills[i];
        const isSwap = bagSwapSlotIdx === i;
        if (!sid) {
          return `<button class="eq-slot-card empty ${isSwap ? 'swap-active' : ''}" data-slotpick="${i}">槽位 ${i + 1}（空）· 点选佩戴</button>`;
        }
        const sk = SKILLS[sid];
        return `
          <button class="eq-slot-card ${sk.exclusive ? 'exclusive' : ''} ${isSwap ? 'swap-active' : ''}" data-slotpick="${i}" title="点击选中此槽位，再点下方技能直接替换">
            <div class="pool-skill-top">
              <span>${typePill(sk.type)} ${sk.name} ${sk.exclusive ? '<span class="sig-badge">★专属</span>' : ''}</span>
              <span style="font-size:10px;color:${isSwap ? '#b85b00' : '#2662a8'};font-weight:900;">${isSwap ? '待替换' : `槽${i + 1}`}</span>
            </div>
            <div class="pool-skill-sub">${sk.power ? `威力${sk.power}${sk.hits ? `×${sk.hits}` : ''} · ` : ''}PP${sk.pp}${sk.tag ? ` · ${sk.tag}` : ''}</div>
          </button>
        `;
      }).join('');

      // 合并已解锁技能与当前种族全部 learnset（按等级排序）
      const seenIds = new Set();
      const orderedLearn = [];
      sp.learnset.forEach(entry => {
        if (!seenIds.has(entry.skillId) && SKILLS[entry.skillId]) {
          seenIds.add(entry.skillId);
          orderedLearn.push({ skillId: entry.skillId, lv: entry.lv, unlocked: sel.unlockedSkills.includes(entry.skillId) });
        }
      });
      sel.unlockedSkills.forEach(id => {
        if (!seenIds.has(id) && SKILLS[id]) {
          seenIds.add(id);
          orderedLearn.push({ skillId: id, lv: 1, unlocked: true });
        }
      });
      orderedLearn.sort((a, b) => (a.lv - b.lv) || (SKILLS[b.skillId].exclusive ? 1 : -1));

      const poolHtml = orderedLearn.map(({ skillId, lv, unlocked }) => {
        const sk = SKILLS[skillId];
        const eq = sel.equippedSkills.includes(skillId);
        return `
          <button class="bag-pool-card ${sk.exclusive ? 'exclusive' : ''} ${eq ? 'equipped' : ''} ${unlocked ? '' : 'locked'}"
                  data-poolskill="${skillId}" ${unlocked ? '' : 'disabled'} title="${sk.desc}">
            <div class="pool-skill-top">
              <span>${typePill(sk.type)} ${sk.name} ${sk.exclusive ? '<span class="sig-badge">★专属</span>' : ''}</span>
              <span style="font-size:10px;font-weight:900;color:${!unlocked ? '#9eb8d8' : eq ? '#0b7d4e' : '#2662a8'};">
                ${!unlocked ? `Lv.${lv}解锁` : eq ? '出战中' : '点击佩戴'}
              </span>
            </div>
            <div class="pool-skill-sub" style="color:${unlocked ? '#485b7a' : '#a8c2e0'};">
              Lv.${lv} · ${sk.power ? `威${sk.power}${sk.hits ? `×${sk.hits}` : ''}` : '辅助'} · PP${sk.pp} · ${sk.desc}
            </div>
          </button>
        `;
      }).join('');

      rightInner = `
        <div style="font-size:12px;font-weight:900;color:#ffe588;margin-bottom:6px;display:flex;justify-content:space-between;">
          <span>${bagSwapSlotIdx != null ? `已选槽位 ${bagSwapSlotIdx + 1}：点击下方技能直接替换` : `当前出战 (${sel.equippedSkills.length}/4)：先点槽位再点下方技能替换`}</span>
          <span style="color:#d0e8ff;">★ 专属技能</span>
        </div>
        <div class="bag-eq-slots">${slotCards}</div>
        <div style="font-size:12px;font-weight:900;color:#b8e2ff;margin:6px 0 5px;">全部技能池 (${sel.unlockedSkills.length}/${orderedLearn.length} 已习得)</div>
        <div class="bag-pool-list">${poolHtml}</div>
      `;
    }

    // 底部 6 个大圆盘槽位（复刻图一！）
    const orbSlots = Array.from({ length: 6 }, (_, i) => {
      const m = st.team[i];
      if (!m) return `<div class="orb-slot empty">空位</div>`;
      const msp = SPECIES[m.speciesId];
      const pct = Math.max(0, Math.min(1, m.hp / calcStats(m).hp));
      return `
        <button class="orb-slot ${m.uid === sel.uid ? 'selected' : ''}" data-orb="${m.uid}">
          <span class="orb-lv">${m.lv}</span>
          ${i === 0 ? '<span class="orb-lead-flag">首发</span>' : ''}
          <img src="${msp.sprite}" alt="${msp.name}" />
          <div class="orb-name">${msp.name}</div>
          <div class="mini-hp-bar" style="width:74%;margin-top:2px;"><div class="mini-hp-fill ${hpClass(pct)}" style="width:${(pct*100).toFixed(0)}%"></div></div>
        </button>
      `;
    }).join('');

    const boxDrawer = bagShowBox ? `
      <div class="bag-box-drawer">
        ${st.box.length ? st.box.map(m => {
          const msp = SPECIES[m.speciesId];
          return `
            <button class="box-mini-chip ${m.uid === sel.uid ? 'selected' : ''}" data-boxpick="${m.uid}">
              <img src="${msp.sprite}" alt="${msp.name}" />
              <span>${msp.name} Lv.${m.lv}</span>
            </button>
          `;
        }).join('') : '<span style="color:#d4eaff;font-size:12px;">仓库暂无星灵，快去 2D 场景捕捉吧！</span>'}
      </div>
    ` : '';

    $('#bag-content').innerHTML = `
      <div class="bag-main-row">
        <!-- 左：暖米黄羊皮纸展示卡 -->
        <div class="bag-left-card">
          <div class="bag-nameplate">${sp.name} ${typePill(sp.type)}</div>
          <div class="bag-hanging-medal ${bagFlashTarget === 'lv' ? 'flash-pop' : ''}" title="资质：${sel.aptitude}（${apt.title}）">
            <div class="medal-apt" style="background:${apt.color};">${sel.aptitude}</div>
            <div class="medal-crown">Lv.${sel.lv}</div>
          </div>
          <div class="bag-sprite-showcase"><img src="${sp.sprite}" alt="${sp.name}" /></div>
          <div class="bag-left-actions">
            <button id="bag-btn-exp" class="bag-mini-btn" ${(st.bag.exp_fruit || 0) <= 0 ? 'disabled' : ''}>经验果(${st.bag.exp_fruit || 0})</button>
            <button id="bag-btn-apt" class="bag-mini-btn" ${(st.bag.apt_stone || 0) <= 0 || sel.aptitude === 'SS' ? 'disabled' : ''}>星晶(${st.bag.apt_stone || 0})</button>
            <button id="bag-btn-pot" class="bag-mini-btn" ${(st.bag.pot_drink || 0) <= 0 ? 'disabled' : ''}>潜能(${st.bag.pot_drink || 0})</button>
            ${inTeam && !isLead ? '<button id="bag-btn-lead" class="bag-mini-btn lead">设为首发</button>' : ''}
            ${inTeam ? '<button id="bag-btn-tobox" class="bag-mini-btn">入库</button>' : '<button id="bag-btn-toteam" class="bag-mini-btn lead">编入队伍</button>'}
          </div>
        </div>

        <!-- 右：深蓝三页签舱（信息 / 能力 / 技能） -->
        <div class="bag-right-wrap">
          <div class="bag-folder-tabs">
            <button class="bag-tab ${bagActiveTab === 'info' ? 'active' : ''}" data-btab="info">信息</button>
            <button class="bag-tab ${bagActiveTab === 'stats' ? 'active' : ''}" data-btab="stats">能力</button>
            <button class="bag-tab ${bagActiveTab === 'skills' ? 'active' : ''}" data-btab="skills">技能</button>
          </div>
          <div class="bag-right-panel">${rightInner}</div>
        </div>
      </div>

      ${boxDrawer}

      <!-- 底部 6 槽金色大圆头像托盘 -->
      <div class="bag-orb-tray">
        <div class="bag-orbs-6">${orbSlots}</div>
        <button id="bag-toggle-box" class="bag-box-toggle">
          <span>仓库</span>
          <span>(${st.box.length})</span>
        </button>
      </div>
    `;

    bagFlashTarget = null;
    // 绑定事件
    $$('#bag-content .bag-tab').forEach(t => {
      t.addEventListener('click', () => { SFX.click(); bagActiveTab = t.dataset.btab; bagSwapSlotIdx = null; renderSpriteBag(); });
    });
    $$('#bag-content [data-orb]').forEach(el => {
      el.addEventListener('click', () => { SFX.click(); bagSelectedUid = el.dataset.orb; bagSwapSlotIdx = null; bagLastEvoBanner = null; renderSpriteBag(); });
    });
    $$('#bag-content [data-boxpick]').forEach(el => {
      el.addEventListener('click', () => { SFX.click(); bagSelectedUid = el.dataset.boxpick; bagSwapSlotIdx = null; bagLastEvoBanner = null; renderSpriteBag(); });
    });
    $('#bag-toggle-box').addEventListener('click', () => { SFX.click(); bagShowBox = !bagShowBox; renderSpriteBag(); });

    $('#bag-btn-exp')?.addEventListener('click', () => {
      const r = Engine.feedExpFruit(sel.uid);
      if (r.ok) {
        const evo = r.events.find(e => e.type === 'EVOLVE');
        const learned = r.events.filter(e => e.type === 'LEARN_SKILL');
        bagFlashTarget = 'lv';
        if (evo) {
          SFX.evolve();
          bagLastEvoBanner = { uid: sel.uid, oldName: evo.oldName, newName: evo.newName, newSpeciesId: evo.newSpeciesId };
          toast(`进化成功！${evo.oldName} → ${evo.newName}`);
        } else {
          SFX.buff();
          toast(`Lv.${sel.lv}${learned.length ? ` · 领悟「${learned.map(x=>x.skillName).join('、')}」` : ''}`);
        }
        renderSpriteBag();
      } else toast(r.msg);
    });
    $('#bag-btn-apt')?.addEventListener('click', () => {
      const r = Engine.useAptStone(sel.uid);
      if (r.ok) { SFX.evolve(); bagFlashTarget = 'power'; toast(`资质跃升：${r.oldRank} → ${r.newRank}`); renderSpriteBag(); }
      else toast(r.msg);
    });
    $('#bag-btn-pot')?.addEventListener('click', () => {
      const r = Engine.usePotDrink(sel.uid);
      if (r.ok) { SFX.buff(); bagFlashTarget = 'power'; toast(`潜能点 +${r.added}`); renderSpriteBag(); }
      else toast(r.msg);
    });
    $('#bag-btn-lead')?.addEventListener('click', () => {
      Engine.setLeadSprite(sel.uid);
      SFX.confirm();
      toast(`已将 ${sp.name} 设为首发`);
      renderSpriteBag();
    });
    $('#bag-btn-tobox')?.addEventListener('click', () => {
      const r = Engine.moveTeamToBox(sel.uid);
      if (!r.ok) toast(r.msg); else { SFX.click(); bagShowBox = true; renderSpriteBag(); }
    });
    $('#bag-btn-toteam')?.addEventListener('click', () => {
      const r = Engine.moveBoxToTeam(sel.uid);
      if (!r.ok) toast(r.msg); else { SFX.confirm(); renderSpriteBag(); }
    });
    $('#bag-reset-pot')?.addEventListener('click', () => {
      const r = Engine.resetPot(sel.uid);
      if (r.ok) { SFX.click(); toast(`已返还 ${r.refunded} 点潜能`); renderSpriteBag(); }
      else toast(r.msg || '无需重置');
    });
    $$('#bag-content .pot-plus').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.pot;
        const r = Engine.allocatePot(sel.uid, k);
        if (r.ok) { SFX.click(); bagFlashTarget = 'stat_' + k; renderSpriteBag(); } else toast(r.msg);
      });
    });
    $$('#bag-content [data-slotpick]').forEach(btn => {
      btn.addEventListener('click', () => {
        SFX.click();
        const idx = Number(btn.dataset.slotpick);
        bagSwapSlotIdx = bagSwapSlotIdx === idx ? null : idx;
        renderSpriteBag();
      });
    });
    $$('#bag-content [data-poolskill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const skillId = btn.dataset.poolskill;
        if (bagSwapSlotIdx != null) {
          const r = Engine.equipSkillToSlot(sel.uid, skillId, bagSwapSlotIdx);
          if (r.ok) { SFX.confirm(); bagSwapSlotIdx = null; renderSpriteBag(); } else toast(r.msg);
        } else {
          const r = Engine.toggleEquipSkill(sel.uid, skillId);
          if (r.ok) { SFX.click(); renderSpriteBag(); } else toast(r.msg);
        }
      });
    });
  }

  // ===== 界面 4：战斗舞台 =====
  function enterBattle(battle) {
    currentBattle = battle;
    animating = false;
    activeCmdTab = 'skills';
    const pInit = Engine.activePlayer(battle);
    lastPlayerHpPct = Math.max(0, Math.min(100, (pInit.hp / calcStats(pInit).hp) * 100));
    lastEnemyHpPct = 100;
    $('#battle-bg').src = (currentScene && currentScene.bg) || battle.region.arena;
    $('#b-log').innerHTML = '';
    $('#b-player-sprite').className = 'fighter-sprite player-sprite';
    $('#b-enemy-sprite').className = `fighter-sprite enemy-sprite ${battle.isBoss ? 'boss-scale' : ''}`;
    showScreen('screen-battle');
    renderBattleAll();
    appendLog(battle.isBoss ? `遭遇【${battle.enemyTitle}】！观察意图、善用联防与破盾！` : `遭遇了 ${battle.enemyTitle} Lv.${battle.enemy.lv}！`, 'sys');
    battle.pendingEvents.forEach(ev => {
      if (ev.type === 'LOG') appendLog(ev.text, 'sys');
      if (ev.type === 'HEAL') appendLog(`${SPECIES[Engine.activePlayer(battle).speciesId].name} 触发【潮佑】回复了 ${ev.amt} 生命！`, 'pivot');
    });
    battle.pendingEvents = [];
  }

  function appendLog(text, cls = '') {
    const log = $('#b-log');
    const div = document.createElement('div');
    div.className = `log-line ${cls}`;
    div.textContent = text;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  function spawnFloat(side, text, cls = '') {
    const layer = $(side === 'player' ? '#b-player-fx' : '#b-enemy-fx');
    const el = document.createElement('div');
    el.className = `float-pop ${cls}`;
    el.textContent = text;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 980);
  }

  function spawnStageFlash() {
    const stage = $('#battle-stage');
    if (!stage) return;
    const fl = document.createElement('div');
    fl.className = 'stage-flash';
    stage.appendChild(fl);
    setTimeout(() => fl.remove(), 460);
  }

  function spawnHitBurst(side, typeId) {
    const layer = $(side === 'player' ? '#b-player-fx' : '#b-enemy-fx');
    const col = (TYPES[typeId] || TYPES.astral).color;
    const el = document.createElement('div');
    el.className = `hit-burst fx-${typeId || 'astral'}`;
    el.style.color = col;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 460);

    const slash = document.createElement('div');
    slash.className = 'hit-slash';
    slash.style.color = col;
    layer.appendChild(slash);
    setTimeout(() => slash.remove(), 360);

    for (let i = 0; i < 6; i++) {
      const sp = document.createElement('div');
      sp.className = 'fx-spark-dot';
      sp.style.color = col;
      const ang = (Math.PI * 2 * i) / 6 + (Math.random() - 0.5) * 0.5;
      const dist = 42 + Math.random() * 44;
      sp.style.setProperty('--dx', `${(Math.cos(ang) * dist).toFixed(0)}px`);
      sp.style.setProperty('--dy', `${(Math.sin(ang) * dist).toFixed(0)}px`);
      layer.appendChild(sp);
      setTimeout(() => sp.remove(), 480);
    }
  }

  function showCenterBanner(text, cls = '') {
    const el = $('#b-banner');
    el.textContent = text;
    el.className = `battle-center-banner ${cls}`;
    void el.offsetWidth;
    el.classList.remove('hidden');
    clearTimeout(showCenterBanner._t);
    showCenterBanner._t = setTimeout(() => el.classList.add('hidden'), 1200);
  }

  function renderStageBadges(stages) {
    const labels = { atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度' };
    return Object.entries(stages)
      .filter(([, v]) => v !== 0)
      .map(([k, v]) => `<span class="mini-badge ${v > 0 ? 'up' : 'down'}">${labels[k]}${v > 0 ? '+' : ''}${v}</span>`)
      .join('');
  }

  function renderBattleAll() {
    const b = currentBattle;
    if (!b) return;
    const p = Engine.activePlayer(b);
    const pSp = SPECIES[p.speciesId];
    const pMax = calcStats(p).hp;
    const pPct = Math.max(0, Math.min(1, p.hp / pMax));
    const pTrait = TRAITS[pSp.trait];

    const e = b.enemy;
    const eSp = SPECIES[e.speciesId];
    const eMax = b.enemyStatsBase.hp;
    const ePct = Math.max(0, Math.min(1, e.hp / eMax));
    const eTrait = TRAITS[eSp.trait];

    $('#b-turn').textContent = b.turn;
    $('#b-player-sprite').src = pSp.sprite;
    $('#b-enemy-sprite').src = eSp.sprite;

    const intent = b.enemyIntent;
    const intentEl = $('#b-intent-banner');
    if (b.enemyStunned || intent?.cat === 'stun') {
      intentEl.className = 'intent-banner stunned';
      intentEl.innerHTML = `破盾虚弱中 · 本回合无法行动（易伤 +50%）`;
    } else if (intent && b.isBoss) {
      const catText = intent.cat === 'phys' ? '物攻' : intent.cat === 'spec' ? '特攻' : '状态';
      const isHeavy = intent.cat !== 'stat' && (intent.power * (intent.hits || 1)) >= 78;
      intentEl.className = `intent-banner ${isHeavy ? 'heavy' : ''}`;
      intentEl.innerHTML = `${isHeavy ? `${svgIcon('warn', '#c42334')} 重击` : '敌方意图'}：<strong>${intent.name}</strong> ${intent.exclusive ? '<span class="sig-badge">★专属</span>' : ''} ${typePill(intent.type)} <span>${catText}</span>`;
    } else if (intent) {
      intentEl.className = 'intent-banner';
      intentEl.innerHTML = `野生倾向：${typePill(eSp.type)} ${intent.cat === 'stat' ? '蓄势辅助' : '准备攻击'}`;
    }

    const apt = aptInfo(p.aptitude);
    $('#b-player-hud').innerHTML = `
      <div class="unit-head">
        <div class="unit-name-group">
          <span class="unit-name">${pSp.name}</span>${typePill(pSp.type)}<span class="unit-lv">Lv.${p.lv}</span>
        </div>
        <span class="info-chip" style="background:${apt.color};color:#fff;border:none;font-size:10px;">${p.aptitude}</span>
      </div>
      <div class="hp-bar-outer">
        <div class="hp-bar-ghost" style="width:${Math.max(pPct * 100, lastPlayerHpPct).toFixed(1)}%"></div>
        <div class="hp-bar-fill ${hpClass(pPct)}" style="width:${(pPct * 100).toFixed(1)}%"></div>
      </div>
      <div class="hp-text"><span>HP ${p.hp} / ${pMax}</span><span>速度 ${Math.floor(calcStats(p).spe)}</span></div>
      <div class="badge-row">
        ${b.playerGuardTurns > 0 ? `<span class="mini-badge guard">护罩 ${b.playerGuardTurns}回合</span>` : ''}
        <span class="mini-badge trait" title="${pTrait.desc}">特性:${pTrait.name}</span>
        ${renderStageBadges(b.playerStages)}
      </div>
    `;

    let shieldHtml = '';
    if (b.isBoss) {
      const gems = Array.from({ length: b.shieldMax }, (_, i) => `<span class="shield-gem ${i < b.shield ? 'active' : ''}"></span>`).join('');
      shieldHtml = `<div class="shield-row ${b.shield === 0 ? 'broken' : ''}"><span class="shield-label">${b.shield > 0 ? `晶盾 ${b.shield}/${b.shieldMax}` : '护盾已破!'}</span>${gems}</div>`;
    }
    $('#b-enemy-hud').innerHTML = `
      <div class="unit-head">
        <div class="unit-name-group">
          <span class="unit-name">${b.enemyTitle}</span>${typePill(b.enemyActiveType)}<span class="unit-lv">Lv.${e.lv}</span>
          ${b.enemyPhaseName ? `<span class="phase-badge">${b.enemyPhaseName}</span>` : ''}
        </div>
      </div>
      <div class="hp-bar-outer">
        <div class="hp-bar-ghost" style="width:${Math.max(ePct * 100, lastEnemyHpPct).toFixed(1)}%"></div>
        <div class="hp-bar-fill ${hpClass(ePct)}" style="width:${(ePct * 100).toFixed(1)}%"></div>
      </div>
      <div class="hp-text"><span>HP ${e.hp} / ${eMax}</span><span>${b.shield > 0 ? '护盾减伤 -45%' : b.enemyVulnTurns > 0 ? '易伤 +50%' : ''}</span></div>
      ${shieldHtml}
      <div class="badge-row">
        ${b.enemyGuardTurns > 0 ? `<span class="mini-badge guard">护罩 ${b.enemyGuardTurns}回合</span>` : ''}
        <span class="mini-badge trait" title="${eTrait.desc}">特性:${eTrait.name}</span>
        ${renderStageBadges(b.enemyStages)}
      </div>
    `;

    lastPlayerHpPct = pPct * 100;
    lastEnemyHpPct = ePct * 100;
    $('#b-player-aura').className = 'unit-aura' + (b.playerGuardTurns > 0 ? ' guard-on' : '');
    $('#b-enemy-aura').className = 'unit-aura' + (b.enemyPhaseIdx === 1 ? ' phase-fire' : b.enemyGuardTurns > 0 ? ' guard-on' : '');

    if (b.forceSwitch) activeCmdTab = 'switch';
    $$('.cmd-tab[data-tab]').forEach(t => t.classList.toggle('active', t.dataset.tab === activeCmdTab));
    $$('.cmd-panel').forEach(pl => pl.classList.toggle('active', pl.id === `b-tab-${activeCmdTab}`));

    renderBattleSkills();
    renderBattleSwitch();
    renderBattleItems();
  }

  function renderBattleSkills() {
    const b = currentBattle;
    const p = Engine.activePlayer(b);
    const pTrait = TRAITS[SPECIES[p.speciesId].trait];
    const anyPP = p.equippedSkills.some(id => (p.pps[id] || 0) > 0);
    let html = p.equippedSkills.map(id => {
      const sk = SKILLS[id];
      const pp = p.pps[id] || 0;
      const eff = sk.cat !== 'stat' ? getEffectiveness(sk.type, b.enemyActiveType) : null;
      let breakEst = 0;
      if (b.isBoss && b.shield > 0 && sk.cat !== 'stat') {
        const hits = sk.hits || 1;
        if (eff >= 2) breakEst += hits;
        if (sk.shieldBreak) breakEst += sk.shieldBreak;
        if (pTrait?.id === 'flawSeeker') breakEst += 1;
        breakEst = Math.min(b.shield, breakEst);
      }
      const effBadge = eff == null ? '' : eff >= 2 ? `<span class="skill-eff-badge eff-super">2× 克制${breakEst > 0 ? `·破${breakEst}盾` : ''}</span>` : breakEst > 0 ? `<span class="skill-eff-badge eff-super">破${breakEst}盾</span>` : eff <= 0.5 ? `<span class="skill-eff-badge eff-weak">0.5× 微弱</span>` : '';
      return `
        <button class="skill-btn ${sk.exclusive ? 'exclusive' : ''}" data-skill="${id}" ${animating || b.over || b.forceSwitch || pp <= 0 ? 'disabled' : ''}>
          <div class="skill-top">
            <span class="skill-name-row">${typePill(sk.type)} ${sk.name} ${sk.exclusive ? '<span class="sig-badge">★专属</span>' : ''}</span>
            ${effBadge}
          </div>
          <div class="skill-mid">
            <span>${sk.cat === 'phys' ? '物攻' : sk.cat === 'spec' ? '特攻' : '属性'}</span>
            ${sk.power ? `<span>威力 ${sk.power}${sk.hits ? `×${sk.hits}` : ''}</span>` : ''}
            <span>PP ${pp}/${sk.pp}</span>
            ${sk.tag ? `<span class="skill-tag">${sk.tag}</span>` : ''}
          </div>
          <div class="skill-desc" title="${sk.desc}">${sk.desc}</div>
        </button>
      `;
    }).join('');
    if (!anyPP) html += `<button class="skill-btn" data-skill="__struggle__"><div class="skill-top"><span class="skill-name-row">竭力冲撞</span></div><div class="skill-desc">所有技能 PP 已耗尽！</div></button>`;
    $('#b-tab-skills').innerHTML = html;
    $$('#b-tab-skills .skill-btn').forEach(btn => btn.addEventListener('click', () => handleBattleAction('skill', btn.dataset.skill)));
  }

  function renderBattleSwitch() {
    const b = currentBattle;
    const st = Engine.getState();
    $('#b-tab-switch').innerHTML = st.team.map((m, idx) => {
      const sp = SPECIES[m.speciesId];
      const trait = TRAITS[sp.trait];
      const maxHp = calcStats(m).hp;
      const pct = Math.max(0, Math.min(1, m.hp / maxHp));
      const isCur = idx === b.playerIdx;
      const dead = m.hp <= 0;
      return `
        <button class="switch-card" data-idx="${idx}" ${animating || b.over || isCur || dead ? 'disabled' : ''} title="${trait ? `特性「${trait.name}」：${trait.desc}` : ''}">
          <img src="${sp.sprite}" alt="${sp.name}" />
          <div class="switch-meta">
            <div class="switch-name">${sp.name} ${typePill(sp.type)}</div>
            <div class="mini-hp-bar" style="width:100%;margin:3px 0;"><div class="mini-hp-fill ${hpClass(pct)}" style="width:${(pct * 100).toFixed(0)}%"></div></div>
            <div style="font-size:10.5px;color:#556682;display:flex;justify-content:space-between;">
              <span>${dead ? '阵亡' : `${m.hp}/${maxHp}`}</span>
              <span>${isCur ? '出战中' : trait ? `特性:${trait.name}` : ''}</span>
            </div>
          </div>
        </button>
      `;
    }).join('');
    $$('#b-tab-switch .switch-card').forEach(btn => btn.addEventListener('click', () => handleBattleAction('switch', Number(btn.dataset.idx))));
  }

  function renderBattleItems() {
    const b = currentBattle;
    const st = Engine.getState();
    const usable = ['potion_s', 'potion_l', 'pp_orb', 'revive', 'ball_std', 'ball_adv'];
    $('#b-tab-items').innerHTML = usable.map(id => {
      const it = ITEMS[id];
      const qty = st.bag[id] || 0;
      const noBossBall = it.cat === 'ball' && b.isBoss;
      const faintedTarget = it.cat === 'revive' ? st.team.find(m => m.hp <= 0) : null;
      const canRevive = it.cat !== 'revive' || !!faintedTarget;
      const descText = noBossBall
        ? '封印守卫/神兽不可直接投球捕捉'
        : faintedTarget
          ? `复活 ${SPECIES[faintedTarget.speciesId].name} 并回复 50% 生命`
          : it.desc;
      return `
        <button class="item-btn" data-item="${id}" ${animating || b.over || b.forceSwitch || qty <= 0 || noBossBall || !canRevive ? 'disabled' : ''}>
          <div class="item-btn-head"><span>${it.name}</span><span>×${qty}</span></div>
          <div class="item-btn-desc">${descText}</div>
        </button>
      `;
    }).join('');
    $$('#b-tab-items .item-btn').forEach(btn => btn.addEventListener('click', () => handleBattleAction('item', btn.dataset.item)));
  }

  async function handleBattleAction(kind, payload) {
    if (animating || !currentBattle || currentBattle.over) return;
    animating = true;
    renderBattleSkills();
    let events = [];
    if (kind === 'skill') events = Engine.runPlayerSkill(currentBattle, payload);
    else if (kind === 'switch') events = Engine.runPlayerSwitch(currentBattle, payload);
    else if (kind === 'item') events = Engine.runPlayerItem(currentBattle, payload);
    else if (kind === 'flee') events = Engine.runPlayerFlee(currentBattle);
    if (!events.length) { animating = false; renderBattleAll(); return; }
    await playBattleEvents(events);
    animating = false;
    if (currentBattle && !currentBattle.over) renderBattleAll();
  }

  async function playBattleEvents(events) {
    const stage = $('#battle-stage');
    const pSprite = $('#b-player-sprite');
    const eSprite = $('#b-enemy-sprite');
    for (const ev of events) {
      if (ev.type === 'USE_SKILL') {
        appendLog(`${ev.atkName} 施放了${ev.skill.exclusive ? '【专属】' : ''}「${ev.skill.name}」！`, ev.skill.exclusive ? 'hi' : '');
        if (ev.skill.exclusive) showCenterBanner(`★ ${ev.skill.name}`, 'phase');
        if (ev.skill.cat !== 'stat') {
          const el = ev.side === 'player' ? pSprite : eSprite;
          el.classList.add(ev.side === 'player' ? 'anim-lunge-player' : 'anim-lunge-enemy');
          await sleep(220);
          el.classList.remove('anim-lunge-player', 'anim-lunge-enemy');
        } else { SFX.buff(); await sleep(160); }
      } else if (ev.type === 'HIT') {
        SFX.hit(ev.eff, ev.crit);
        const defEl = ev.side === 'player' ? pSprite : eSprite;
        defEl.classList.add(ev.side === 'player' ? 'anim-hit' : 'anim-hit-enemy');
        spawnHitBurst(ev.side, ev.skillType);
        if (ev.eff >= 2 || ev.crit) { stage.classList.add('stage-shake'); setTimeout(() => stage.classList.remove('stage-shake'), 380); }
        const popCls = ev.crit ? 'crit' : ev.eff >= 2 ? 'super' : ev.eff <= 0.5 ? 'weak' : '';
        const tag = ev.crit ? '暴击! ' : ev.eff >= 2 ? '克制! ' : ev.eff <= 0.5 ? '微弱 ' : '';
        spawnFloat(ev.side, `${tag}-${ev.dmg}`, popCls);
        appendLog(`${ev.hitNum > 1 ? `[第${ev.hitNum}段] ` : ''}${tag}造成 ${ev.dmg} 点伤害`, ev.eff >= 2 || ev.crit ? 'hi' : '');
        renderBattleAll();
        await sleep(260);
        defEl.classList.remove('anim-hit', 'anim-hit-enemy');
      } else if (ev.type === 'SHIELD_HIT') {
        SFX.shieldHit(); spawnFloat('enemy', `盾-${ev.amt}`, 'stage'); renderBattleAll(); await sleep(130);
      } else if (ev.type === 'SHIELD_BREAK') {
        SFX.shieldBreak(); showCenterBanner('晶盾碎裂 · 破盾！', 'break');
        spawnStageFlash();
        stage.classList.add('stage-shake'); setTimeout(() => stage.classList.remove('stage-shake'), 420);
        appendLog(ev.text, 'hi'); renderBattleAll(); await sleep(600);
      } else if (ev.type === 'SHIELD_REGEN') {
        SFX.buff(); appendLog(ev.text, 'sys'); renderBattleAll(); await sleep(240);
      } else if (ev.type === 'PHASE_SHIFT') {
        SFX.sealBreak(); spawnStageFlash(); showCenterBanner(`阶段转换 · ${ev.phaseName}`, 'phase');
        appendLog(ev.text, 'hi'); renderBattleAll(); await sleep(840);
      } else if (ev.type === 'SWITCH') {
        SFX.switchOut(); appendLog(`收回 ${ev.oldName}，换上 ${ev.newName}！`, 'pivot'); renderBattleAll();
        pSprite.classList.remove('anim-switch-in'); void pSprite.offsetWidth; pSprite.classList.add('anim-switch-in');
        await sleep(280); pSprite.classList.remove('anim-switch-in');
      } else if (ev.type === 'STAGE') {
        spawnFloat(ev.side, ev.label, 'stage'); if (ev.delta < 0) SFX.debuff();
        appendLog(`${ev.side === 'player' ? '我方' : '敌方'} ${ev.label}`); renderBattleAll(); await sleep(200);
      } else if (ev.type === 'GUARD') {
        SFX.buff(); spawnFloat(ev.side, '守御护罩', 'pivot'); appendLog(`${ev.side === 'player' ? '我方' : '敌方'} 展开了守御护罩！`); renderBattleAll(); await sleep(190);
      } else if (ev.type === 'HEAL') {
        SFX.heal(); spawnFloat(ev.side, ev.label || `+${ev.amt}`, 'heal');
        appendLog(`${ev.side === 'player' ? '我方' : '敌方'} ${ev.label || '回复'} ${ev.amt} 生命。`, 'pivot'); renderBattleAll(); await sleep(210);
      } else if (ev.type === 'DISPEL') {
        SFX.debuff(); spawnFloat(ev.side, '消强!', 'stage'); appendLog(ev.text, 'hi'); renderBattleAll(); await sleep(220);
      } else if (ev.type === 'MISS') {
        spawnFloat(ev.side, '未命中', 'weak'); appendLog(ev.text); await sleep(210);
      } else if (ev.type === 'CATCH_ATTEMPT') {
        SFX.catchThrow();
        const ball = $('#b-catch-ball');
        ball.classList.remove('hidden', 'fly', 'wobble'); void ball.offsetWidth; ball.classList.add('fly');
        appendLog(`投出了 ${ev.itemName}！`); await sleep(680);
        const shakes = ev.ok ? 3 : (1 + Math.floor(Math.random() * 2));
        for (let s = 1; s <= shakes; s++) {
          ball.classList.remove('fly', 'wobble'); void ball.offsetWidth; ball.classList.add('wobble');
          SFX.catchShake();
          spawnFloat('enemy', `摇晃 ${s}`, 'stage');
          await sleep(460);
        }
        ball.classList.add('hidden');
        if (ev.ok) { SFX.catchSuccess(); showCenterBanner('捕捉成功！', 'pivot'); await sleep(560); }
      } else if (ev.type === 'FAINT') {
        const el = ev.side === 'player' ? pSprite : eSprite;
        el.classList.add('anim-faint'); appendLog(`${ev.name} 倒下了！`, 'hi'); await sleep(400); el.classList.remove('anim-faint');
        if (ev.side === 'player' && currentBattle.forceSwitch) { activeCmdTab = 'switch'; renderBattleAll(); }
      } else if (ev.type === 'SEAL_BROKEN') {
        SFX.sealBreak(); showCenterBanner(`封印解除 · ${ev.sealName}`, 'phase'); await sleep(880);
      } else if (ev.type === 'LOG') {
        appendLog(ev.text); await sleep(150);
      } else if (ev.type === 'BATTLE_END') {
        if (ev.result === 'win') { SFX.victory(); showBattleResultModal('win', ev.rewards); }
        else if (ev.result === 'caught') { SFX.catchSuccess(); showBattleResultModal('caught', ev.rewards); }
        else if (ev.result === 'lose') { SFX.defeat(); showBattleResultModal('lose'); }
        else { lastBattledWildUid = null; toast('已安全撤退回当前场景。'); enterScene(currentSceneId, { keepPos: true }); }
      }
    }
  }

  function showBattleResultModal(result, rewards = null) {
    if (result === 'lose') {
      openModal('战斗失利', `
        <div class="result-hero">
          <h3>队伍已暂且撤退</h3>
          <p style="color:var(--ink-soft);">试试在【精灵背包】更换专属技能、调整联防阵容或强化潜能。</p>
          <div class="btn-row"><button id="res-heal-return" class="btn btn-emerald">星泉恢复并返回场景</button></div>
        </div>
      `, { narrow: true, hideClose: true });
      $('#res-heal-return').addEventListener('click', () => {
        Engine.healAllTeam(); lastBattledWildUid = null; closeModal();
        enterScene(currentSceneId, { keepPos: true });
        toast('已于星泉免费恢复全队状态！');
      });
      return;
    }

    let html = `<div class="result-hero">`;
    html += result === 'caught'
      ? `<h3>${svgIcon('spark', '#f5a623')} 成功捕捉 ${rewards.caughtName}！</h3><p style="color:var(--ink-soft);">已加入${rewards.where === 'team' ? '出战队伍' : '星灵仓库'}，打开【精灵背包】即可培养与配招。</p>`
      : `<h3>${svgIcon('trophy', '#f5a623')} 战斗胜利！</h3>`;
    html += `<div class="reward-pills"><span class="reward-pill">星币 +${rewards.coins}</span><span class="reward-pill">经验 +${rewards.baseExp}（替补共享 55%）</span>${(rewards.drops || []).map(d => `<span class="reward-pill">${d}</span>`).join('')}</div>`;

    if (rewards.sealNewlyBroken && rewards.recruited) {
      const rec = rewards.recruited;
      html += `<div class="seal-box" style="text-align:left;margin-top:12px;"><div class="seal-box-title">${rec.isMythic ? `${svgIcon('crown', '#e68c0f')} 神兽试炼通关！` : `${svgIcon('bolt', '#e68c0f')} 【${rewards.sealNewlyBroken}】已解除！`}</div><div class="seal-box-hint"><strong>${rec.name} (Lv.${rec.lv})</strong> 已认可你的实力，加入${rec.where === 'team' ? '出战队伍' : '星灵仓库'}！</div></div>`;
    }
    const evos = (rewards.growthEvents || []).filter(e => e.type === 'EVOLVE');
    const lvUps = (rewards.growthEvents || []).filter(e => e.type === 'LEVEL_UP');
    const newSkills = (rewards.growthEvents || []).filter(e => e.type === 'LEARN_SKILL');
    if (lvUps.length) html += `<p style="font-size:13px;color:var(--sky-deep);font-weight:800;">${lvUps.map(x => `${x.name} 升至 Lv.${x.lv}`).join(' · ')}</p>`;
    if (newSkills.length) html += `<p style="font-size:12.5px;color:#0e7a50;font-weight:700;">领悟新技能：${newSkills.map(x => `${SKILLS[x.skillId]?.exclusive ? '★' : ''}「${x.skillName}」`).join(' ')}（在精灵背包→技能自由佩戴）</p>`;
    evos.forEach(ev => {
      SFX.evolve();
      const sp = SPECIES[ev.newSpeciesId];
      html += `<div class="evo-showcase"><div style="text-align:left;"><div style="font-size:12px;color:#a36200;font-weight:800;">${svgIcon('spark', '#e68c0f')} 形态进化！</div><div style="font-size:19px;font-weight:900;">${ev.oldName} → ${ev.newName}</div></div><img src="${sp.sprite}" alt="${sp.name}" /></div>`;
    });

    html += `<div class="btn-row"><button id="res-back-scene" class="btn btn-primary btn-lg">返回当前场景</button></div></div>`;
    openModal(result === 'caught' ? '捕捉完成' : '战斗结算', html, { narrow: true, hideClose: true });
    $('#res-back-scene').addEventListener('click', () => {
      closeModal();
      enterScene(currentSceneId, { keepPos: true });
    });
  }

  // ===== 弹窗：补给站（局部刷新不重置滚动 + ×1/×5/×10 批量购入） / 克制图 / 图鉴 =====
  function syncShopModalDom() {
    const st = Engine.getState();
    const titleEl = $('#modal-title');
    if (titleEl) titleEl.textContent = `星穹补给站 · 当前星币 ◈ ${st.coins}`;
    Object.values(ITEMS).forEach(it => {
      const qtyBadge = $(`#shop-qty-${it.id}`);
      if (qtyBadge) qtyBadge.textContent = `持有 ${st.bag[it.id] || 0}`;
      [1, 5, 10].forEach(n => {
        const b = $(`#modal-body [data-buy="${it.id}"][data-qty="${n}"]`);
        if (b) b.disabled = st.coins < it.price * n;
      });
    });
  }

  function openShopModal() {
    const st = Engine.getState();
    const list = Object.values(ITEMS).map(it => `
      <div class="shop-card">
        <div>
          <div class="shop-head"><span>${it.name}</span><span id="shop-qty-${it.id}" class="info-chip">持有 ${st.bag[it.id] || 0}</span></div>
          <p class="shop-desc">${it.desc}</p>
        </div>
        <div class="shop-foot">
          <strong style="color:#9e6200;">◈ ${it.price}</strong>
          <div class="shop-buy-group">
            <button class="btn btn-xs btn-gold" data-buy="${it.id}" data-qty="1" ${st.coins < it.price ? 'disabled' : ''}>×1</button>
            <button class="btn btn-xs btn-gold" data-buy="${it.id}" data-qty="5" ${st.coins < it.price * 5 ? 'disabled' : ''}>×5</button>
            <button class="btn btn-xs btn-gold" data-buy="${it.id}" data-qty="10" ${st.coins < it.price * 10 ? 'disabled' : ''}>×10</button>
          </div>
        </div>
      </div>
    `).join('');
    openModal(`星穹补给站 · 当前星币 ◈ ${st.coins}`, `<div class="shop-grid">${list}</div>`, {
      onClose: () => { if (sceneActive) syncSceneHud(); },
    });
    $$('#modal-body [data-buy]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qty = Number(btn.dataset.qty || 1);
        const r = Engine.buyItem(btn.dataset.buy, qty);
        if (r.ok) { SFX.confirm(); toast(r.msg); syncShopModalDom(); if (sceneActive) syncSceneHud(); }
        else { SFX.error(); toast(r.msg); }
      });
    });
  }

  function openChartModal() {
    const header = `<th>攻 \\ 防</th>` + TYPE_ORDER.map(t => `<th>${typePill(t)}</th>`).join('');
    const rows = TYPE_ORDER.map(atk => `<tr><th>${typePill(atk)}</th>${TYPE_ORDER.map(def => {
      const eff = getEffectiveness(atk, def);
      return `<td class="${eff >= 2 ? 'cell-super' : eff <= 0.5 ? 'cell-weak' : 'cell-norm'}">${eff >= 2 ? '2×' : eff <= 0.5 ? '0.5×' : '·'}</td>`;
    }).join('')}</tr>`).join('');
    openModal('8 大属性克制图', `
      <div style="font-size:12.5px;color:var(--ink-soft);margin-bottom:10px;line-height:1.6;">
        <strong>属性联防：</strong>主动切换抗性属性（<strong>0.5×</strong>）的星灵承伤，配合精灵自身特性（如「潮佑」「重装」「澜盾」）。<br/>
        <strong>Boss 破盾：</strong>用 <strong>2× 克制</strong>（多段逐段破盾）或 <strong>[破盾] / ★专属技</strong> 击碎晶盾，可令 Boss 虚弱 1 回合并易伤 +50%。
      </div>
      <table class="type-table"><thead><tr>${header}</tr></thead><tbody>${rows}</tbody></table>
    `);
  }

  function findHabitatForSpecies(speciesId) {
    const wildSc = Object.values(SCENES).find(s => s.kind === 'wild' && s.wild?.speciesId === speciesId);
    if (wildSc) return { sceneId: wildSc.id, label: `${getRegion(wildSc.regionId).name} · ${wildSc.shortName} (Lv.${wildSc.wild.minLv}~${wildSc.wild.maxLv})` };
    const sealReg = REGIONS.find(r => r.seal?.bossSpecies === speciesId);
    if (sealReg) {
      const sealSc = sealReg.sceneIds.map(id => SCENES[id]).find(s => s && s.kind === 'seal');
      if (sealSc) return { sceneId: sealSc.id, label: `${sealReg.name} · ${sealSc.shortName}（封印守卫）`, requiresAllSeals: !!sealReg.seal.requiresAllSeals };
    }
    const prev = Object.values(SPECIES).find(s => s.evolveTo === speciesId);
    if (prev) return { sceneId: null, label: `由【${prev.name}】在 Lv.${prev.evolveLv} 进化获得` };
    return { sceneId: null, label: '未知栖息地' };
  }

  function openCodexDetail(speciesId) {
    const sp = SPECIES[speciesId];
    if (!sp) return;
    const st = Engine.getState();
    const trait = TRAITS[sp.trait];
    const hab = findHabitatForSpecies(speciesId);
    const sigs = sp.learnset.filter(l => SKILLS[l.skillId]?.exclusive).map(l => SKILLS[l.skillId]);
    const statDefs = [['hp','生命'],['atk','物攻'],['def','物防'],['spa','特攻'],['spd','特防'],['spe','速度']];
    const canJump = hab.sceneId && (!hab.requiresAllSeals || Engine.getAllSealsCount() >= 3);
    openModal(`图鉴详情 · #${sp.dexNo} ${sp.name}`, `
      <div class="codex-detail-hero">
        <img src="${sp.sprite}" alt="${sp.name}" />
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong style="font-size:21px;">${sp.name}</strong>
            ${typePill(sp.type)}
            <span class="info-chip">${sp.rarity}</span>
            ${st.caught[sp.id] ? `<span class="info-chip" style="background:#e3fcf0;color:#0e7a50;border-color:#8ee0b5;">已收集</span>` : ''}
          </div>
          <p style="margin:0 0 8px;font-size:12.5px;color:var(--ink-soft);line-height:1.5;">${sp.desc}</p>
          <div style="font-size:12px;font-weight:800;color:var(--sky-deep);">特性「${trait.name}」：${trait.desc}</div>
        </div>
      </div>
      <div class="codex-detail-stats">
        ${statDefs.map(([k, lbl]) => `
          <div class="codex-stat-line">
            <span>${lbl}</span>
            <strong style="color:var(--ink);">${sp.base[k]}</strong>
            <div class="codex-stat-bar"><div class="codex-stat-fill" style="width:${Math.min(100, Math.round((sp.base[k] / 125) * 100))}%"></div></div>
          </div>
        `).join('')}
      </div>
      ${sigs.length ? `<div style="margin-bottom:12px;font-size:12px;font-weight:800;">专属技能：${sigs.map(sk => `<span class="sig-badge" style="margin-right:6px;">★ ${sk.name}</span>`).join('')}</div>` : ''}
      <div class="codex-habitat-bar">
        <span>栖息地：${hab.label}</span>
        <div style="display:flex;gap:8px;">
          <button id="codex-back-list" class="btn btn-xs btn-glass">返回图鉴</button>
          ${canJump ? `<button id="codex-go-hab" class="btn btn-xs btn-sky">前往场景</button>` : ''}
        </div>
      </div>
    `, { narrow: false });
    $('#codex-back-list')?.addEventListener('click', () => { SFX.click(); openCodexModal(); });
    $('#codex-go-hab')?.addEventListener('click', () => {
      SFX.confirm();
      closeModal();
      enterSceneWithVeil(hab.sceneId);
    });
  }

  function openCodexModal() {
    const st = Engine.getState();
    const list = Object.values(SPECIES);
    const cards = list.map(sp => {
      const seen = !!st.seen[sp.id], caught = !!st.caught[sp.id];
      return `
        <div class="codex-card ${caught ? 'caught' : seen ? '' : 'unseen'} ${seen ? 'inspectable' : ''}" data-codex="${seen ? sp.id : ''}" title="${seen ? '点击查看种族详情与栖息地' : '尚未遭遇'}">
          <img src="${sp.sprite}" alt="${sp.name}" />
          <div class="codex-name">${seen ? sp.name : '？？？'}</div>
          <div class="codex-sub">${seen ? `#${sp.dexNo} · ${TYPES[sp.type].name}` : '尚未遭遇'}${caught ? ' ✓' : ''}</div>
        </div>
      `;
    }).join('');
    openModal(`星灵图鉴 (${Object.keys(st.caught).length}/${list.length})`, `
      <div class="reward-pills" style="justify-content:flex-start;margin-top:0;">
        <span class="info-chip">胜场：${st.stats.battlesWon}</span>
        <span class="info-chip">击破晶盾：${st.stats.shieldsBroken}</span>
        <span class="info-chip">捕捉：${st.stats.catches}</span>
        <span class="info-chip">封印：${Engine.getAllSealsCount()}/3</span>
        <button id="btn-reset-save" class="btn btn-xs btn-glass" style="margin-left:auto;color:#c0392b;">重置本地存档</button>
      </div>
      <div class="codex-grid">${cards}</div>
    `);
    $$('#modal-body [data-codex]').forEach(card => {
      if (!card.dataset.codex) return;
      card.addEventListener('click', () => { SFX.click(); openCodexDetail(card.dataset.codex); });
    });
    $('#btn-reset-save')?.addEventListener('click', () => {
      if (confirm('确定清空本地存档并重新开始冒险吗？')) {
        Engine.resetSave(); closeModal(); showScreen('screen-title'); renderTitle();
      }
    });
  }

  // ===== 全局事件绑定 =====
  function bindEvents() {
    document.addEventListener('pointerdown', () => SFX.unlock(), { once: true });

    $('#btn-start-game').addEventListener('click', () => {
      if (!selectedStarter) return;
      SFX.confirm();
      Engine.startNewGame(selectedStarter);
      visitedScenes = new Set(['hub_avenue']);
      enterScene('hub_avenue');
      toast('欢迎来到星澜王城【星澜大道】！向右步行经商业街即可出城抓宠，或点【地图】查看星球！');
    });
    $('#btn-continue').addEventListener('click', () => {
      SFX.confirm();
      const target = SCENES[Engine.getState().currentSceneId] ? Engine.getState().currentSceneId : 'hub_avenue';
      visitedScenes.add(target);
      enterScene(target);
    });
    $('#btn-show-new').addEventListener('click', () => {
      SFX.click();
      $('#continue-panel').classList.add('hidden');
      $('#starter-panel').classList.remove('hidden');
    });

    // 世界地图按钮
    $('#btn-back-scene').addEventListener('click', () => { SFX.click(); mapDrawerRegionId = null; enterScene(currentSceneId, { keepPos: true }); });

    // 2D 场景地面点击行走（自动避开喷泉等障碍区域）
    $('#scene-world').addEventListener('click', e => {
      if (!sceneActive || !currentScene) return;
      if (e.target.closest('.aoqi-dock, .scene-topbar, .scene-entity')) return;
      const rect = $('#scene-world').getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * 100;
      const py = ((e.clientY - rect.top) / rect.height) * 100;
      const safe = resolveWalkTarget(currentScene, px, py);
      playerPos.tx = safe.x;
      playerPos.ty = safe.y;
      pendingInteract = null;
      SFX.click();
      showClickRipple(safe.x, safe.y);
    });
    // 鼠标悬停地面显示落点反馈环 + 轻移微弱 2.5D 视差景深
    const hoverRing = $('#scene-hover-ring');
    $('#scene-world').addEventListener('pointermove', e => {
      if (!sceneActive || !currentScene) return;
      const rect = $('#scene-world').getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * 100;
      const my = ((e.clientY - rect.top) / rect.height) * 100;
      if (!playerPos.walking) updateParallax(mx * 0.4 + playerPos.x * 0.6, my * 0.3 + playerPos.y * 0.7);
      if (hoverRing) {
        if (e.target.closest('.aoqi-dock, .scene-topbar, .scene-entity')) {
          hoverRing.classList.add('hidden');
        } else {
          const b = currentScene.walkBounds;
          const outBounds = my < b.minY || my > b.maxY || mx < b.minX || mx > b.maxX;
          const blocked = outBounds || isPointInObstacle(currentScene, mx, my);
          hoverRing.style.left = `${mx.toFixed(1)}%`;
          hoverRing.style.top = `${my.toFixed(1)}%`;
          hoverRing.classList.toggle('blocked', blocked);
          hoverRing.classList.remove('hidden');
        }
      }
    });
    $('#scene-world').addEventListener('pointerleave', () => {
      if (hoverRing) hoverRing.classList.add('hidden');
    });

    // 精简底部快捷栏（星泉/商店/训练馆/图鉴回归主城建筑交互）
    $('#dock-map').addEventListener('click', e => { e.stopPropagation(); SFX.click(); mapDrawerRegionId = currentRegionId; renderWorldMap(); showScreen('screen-map'); });
    $('#dock-bag').addEventListener('click', e => { e.stopPropagation(); SFX.click(); openSpriteBag(); });
    $('#dock-chart').addEventListener('click', e => { e.stopPropagation(); SFX.click(); openChartModal(); });

    const syncMuteButtons = m => { $('#btn-mute').textContent = m ? '静' : '声'; $('#sc-btn-mute').textContent = m ? '静' : '声'; };
    syncMuteButtons(SFX.isMuted());
    $('#btn-mute').addEventListener('click', () => syncMuteButtons(SFX.toggleMute()));
    $('#sc-btn-mute').addEventListener('click', e => { e.stopPropagation(); syncMuteButtons(SFX.toggleMute()); });

    const syncSpeedButton = () => {
      const btn = $('#b-btn-speed');
      if (!btn) return;
      btn.textContent = `${battleSpeed}× 速度`;
      btn.classList.toggle('btn-speed-on', battleSpeed === 2);
    };
    syncSpeedButton();

    // 精灵背包 & 通用弹窗 & 地图抽屉关闭（支持 Esc）
    $('#bag-close').addEventListener('click', () => { SFX.click(); closeSpriteBag(); });
    $('#bag-overlay').addEventListener('click', e => { if (e.target === $('#bag-overlay')) { SFX.click(); closeSpriteBag(); } });

    $('#modal-close').addEventListener('click', () => { SFX.click(); closeModal(); });
    $('#modal-overlay').addEventListener('click', e => {
      if (e.target === $('#modal-overlay') && !$('#modal-close').classList.contains('hidden')) { SFX.click(); closeModal(); }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (!$('#bag-overlay').classList.contains('hidden')) { SFX.click(); closeSpriteBag(); }
        else if (!$('#modal-overlay').classList.contains('hidden') && !$('#modal-close').classList.contains('hidden')) { SFX.click(); closeModal(); }
        else if ($('#screen-map').classList.contains('active')) {
          SFX.click();
          if (mapDrawerRegionId) { mapDrawerRegionId = null; renderWorldMap(); }
          else { enterScene(currentSceneId, { keepPos: true }); }
        }
      }
    });

    $('#b-btn-speed').addEventListener('click', () => {
      SFX.click();
      battleSpeed = battleSpeed === 1 ? 2 : 1;
      try { localStorage.setItem('canglan_battle_speed_v1', String(battleSpeed)); } catch (e) {}
      syncSpeedButton();
    });

    $('#b-btn-chart').addEventListener('click', () => { SFX.click(); openChartModal(); });
    $$('.cmd-tab[data-tab]').forEach(tab => {
      tab.addEventListener('click', () => {
        if (currentBattle?.forceSwitch && tab.dataset.tab !== 'switch') { toast('当前星灵已倒下，请先选择替补上场！'); return; }
        SFX.click(); activeCmdTab = tab.dataset.tab; renderBattleAll();
      });
    });
    $('#b-btn-flee').addEventListener('click', () => { if (!animating) { SFX.click(); handleBattleAction('flee'); } });
  }

  initStarfield();
  bindEvents();
  renderTitle();
})();
