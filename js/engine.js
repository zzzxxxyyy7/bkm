/* ============================================================================
 * 《星澜誓约 · 苍澜星》 游戏核心逻辑引擎（存档 / 养成 / 进化 / 联防与Boss破盾战斗）
 * 纯前端状态机，无觉醒爆发条，通过 events 列表驱动 UI 动画与音效
 * ============================================================================ */
window.GameEngine = (() => {
  const { TYPES, NATURES, TRAITS, SKILLS, SPECIES, REGIONS, ITEMS, APT_TIERS, getEffectiveness, calcStats, expForNext } = window.GameData;

  const SAVE_KEY = 'canglan_star_save_v1';
  const POT_STAT_MAX = 20;
  const POT_TOTAL_MAX = 40;

  let uidCounter = Date.now() % 100000;
  function nextUid() {
    uidCounter += 1;
    return 'sp_' + uidCounter + '_' + Math.floor(Math.random() * 9999);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function rollAptitude(minRank = 'B') {
    const order = ['B', 'A', 'S', 'SS'];
    const r = Math.random();
    let idx = r < 0.25 ? 0 : r < 0.72 ? 1 : r < 0.94 ? 2 : 3;
    const minIdx = order.indexOf(minRank);
    if (idx < minIdx) idx = minIdx;
    return order[idx];
  }

  function createSprite(speciesId, lv, opts = {}) {
    const sp = SPECIES[speciesId];
    const unlocked = [];
    sp.learnset.forEach(entry => {
      if (entry.lv <= lv && !unlocked.includes(entry.skillId)) {
        unlocked.push(entry.skillId);
      }
    });
    let equipped = opts.skills ? opts.skills.filter(id => SKILLS[id]).slice(0, 4) : unlocked.slice(-4);
    equipped.forEach(id => {
      if (!unlocked.includes(id)) unlocked.push(id);
    });
    const sprite = {
      uid: nextUid(),
      speciesId,
      lv,
      exp: 0,
      natureId: opts.natureId || pickRandom(NATURES).id,
      aptitude: opts.aptitude || rollAptitude(opts.minApt || 'B'),
      pot: opts.pot ? { ...opts.pot } : { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      potPts: opts.potPts != null ? opts.potPts : Math.max(0, Math.floor((lv - 1) * 1.5)),
      unlockedSkills: unlocked,
      equippedSkills: equipped,
      hp: 1,
      pps: {},
    };
    const st = calcStats(sprite);
    sprite.hp = st.hp;
    sprite.equippedSkills.forEach(id => {
      sprite.pps[id] = SKILLS[id].pp;
    });
    return sprite;
  }

  function healSpriteFull(sprite) {
    const st = calcStats(sprite);
    sprite.hp = st.hp;
    sprite.equippedSkills.forEach(id => {
      if (SKILLS[id]) sprite.pps[id] = SKILLS[id].pp;
    });
  }

  function createDefaultState() {
    return {
      started: false,
      coins: 220,
      currentRegionId: 'hub',
      currentSceneId: 'hub_avenue',
      visitedScenes: ['hub_avenue'],
      bag: {
        potion_s: 4,
        potion_l: 1,
        pp_orb: 2,
        revive: 1,
        ball_std: 6,
        ball_adv: 2,
        exp_fruit: 2,
        apt_stone: 1,
        pot_drink: 1,
      },
      team: [],
      box: [],
      seen: {},
      caught: {},
      sealsBroken: {
        seal_fire: false,
        seal_water: false,
        seal_electric: false,
        seal_mythic: false,
      },
      stats: {
        battlesWon: 0,
        perfectPivots: 0,
        shieldsBroken: 0,
        catches: 0,
      },
    };
  }

  let state = createDefaultState();

  function syncLearnset(sprite) {
    const sp = SPECIES[sprite.speciesId];
    if (!sp) return;
    if (!Array.isArray(sprite.unlockedSkills)) sprite.unlockedSkills = [];
    sp.learnset.forEach(entry => {
      if (entry.lv <= sprite.lv && SKILLS[entry.skillId] && !sprite.unlockedSkills.includes(entry.skillId)) {
        sprite.unlockedSkills.push(entry.skillId);
      }
    });
    sprite.equippedSkills = (sprite.equippedSkills || []).filter(id => SKILLS[id]);
    sprite.unlockedSkills.forEach(id => {
      if (sprite.pps[id] == null) sprite.pps[id] = SKILLS[id].pp;
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.team)) return false;
      state = { ...createDefaultState(), ...parsed };
      state.visitedScenes = Array.isArray(parsed.visitedScenes) && parsed.visitedScenes.length
        ? Array.from(new Set(parsed.visitedScenes))
        : [state.currentSceneId || 'hub_avenue'];
      state.bag = { ...createDefaultState().bag, ...(parsed.bag || {}) };
      state.sealsBroken = { ...createDefaultState().sealsBroken, ...(parsed.sealsBroken || {}) };
      state.stats = { ...createDefaultState().stats, ...(parsed.stats || {}) };
      // 兼容旧存档：自动补齐新版本分级解锁技能及专属技能
      state.team.forEach(syncLearnset);
      state.box.forEach(syncLearnset);
      return state.started && state.team.length > 0;
    } catch (e) {
      return false;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      // ignore storage errors
    }
  }

  function resetSave() {
    localStorage.removeItem(SAVE_KEY);
    state = createDefaultState();
  }

  function startNewGame(starterId) {
    state = createDefaultState();
    state.started = true;
    // 主角御三家 Lv.6 开局，另附赠一只星铸熊 Lv.5 方便玩家开局就能体验联防轮换！
    const starter = createSprite(starterId, 6, { minApt: 'A', potPts: 4 });
    const allyId = starterId === 'fire_1' ? 'mech_1' : starterId === 'water_1' ? 'electric_1' : 'mech_1';
    const ally = createSprite(allyId, 5, { minApt: 'A', potPts: 2 });
    state.team.push(starter, ally);
    [starterId, allyId].forEach(id => {
      state.seen[id] = true;
      state.caught[id] = true;
    });
    saveState();
    return state;
  }

  function getState() {
    return state;
  }

  function getAllSealsCount() {
    return ['seal_fire', 'seal_water', 'seal_electric'].filter(id => state.sealsBroken[id]).length;
  }

  function healAllTeam() {
    state.team.forEach(healSpriteFull);
    state.box.forEach(healSpriteFull);
    saveState();
  }

  // ===== 养成操作 =====
  function totalPotUsed(sprite) {
    return Object.values(sprite.pot || {}).reduce((a, b) => a + (b || 0), 0);
  }

  function addExp(sprite, amount) {
    const events = [];
    if (sprite.lv >= 35) return events;
    sprite.exp += amount;
    let evolved = null;
    while (sprite.lv < 35 && sprite.exp >= expForNext(sprite.lv)) {
      sprite.exp -= expForNext(sprite.lv);
      sprite.lv += 1;
      sprite.potPts = (sprite.potPts || 0) + 2;
      events.push({ type: 'LEVEL_UP', uid: sprite.uid, name: SPECIES[sprite.speciesId].name, lv: sprite.lv });

      // 解锁新技能
      const sp = SPECIES[sprite.speciesId];
      sp.learnset.forEach(entry => {
        if (entry.lv <= sprite.lv && !sprite.unlockedSkills.includes(entry.skillId)) {
          sprite.unlockedSkills.push(entry.skillId);
          events.push({ type: 'LEARN_SKILL', uid: sprite.uid, skillId: entry.skillId, skillName: SKILLS[entry.skillId].name });
          if (sprite.equippedSkills.length < 4) {
            sprite.equippedSkills.push(entry.skillId);
            sprite.pps[entry.skillId] = SKILLS[entry.skillId].pp;
          }
        }
      });

      // 检查进化（御三家 Lv.14 蜕变！）
      if (sp.evolveTo && sp.evolveLv && sprite.lv >= sp.evolveLv) {
        const oldName = sp.name;
        const nextId = sp.evolveTo;
        const nextSp = SPECIES[nextId];
        sprite.speciesId = nextId;
        state.seen[nextId] = true;
        state.caught[nextId] = true;
        nextSp.learnset.forEach(entry => {
          if (entry.lv <= sprite.lv && !sprite.unlockedSkills.includes(entry.skillId)) {
            sprite.unlockedSkills.push(entry.skillId);
            events.push({ type: 'LEARN_SKILL', uid: sprite.uid, skillId: entry.skillId, skillName: SKILLS[entry.skillId].name });
          }
        });
        healSpriteFull(sprite);
        evolved = { oldName, newName: nextSp.name, newId: nextId };
        events.push({ type: 'EVOLVE', uid: sprite.uid, oldName, newName: nextSp.name, newSpeciesId: nextId });
      }
    }
    const maxHp = calcStats(sprite).hp;
    if (sprite.hp > maxHp || evolved) sprite.hp = maxHp;
    return events;
  }

  function findSprite(uid) {
    return state.team.find(s => s.uid === uid) || state.box.find(s => s.uid === uid) || null;
  }

  function feedExpFruit(uid) {
    const sp = findSprite(uid);
    if (!sp || (state.bag.exp_fruit || 0) <= 0) return { ok: false, msg: '星能经验果不足' };
    state.bag.exp_fruit -= 1;
    const oldMax = calcStats(sp).hp;
    const evs = addExp(sp, ITEMS.exp_fruit.expAmt);
    const newMax = calcStats(sp).hp;
    if (sp.hp > 0 && newMax > oldMax) sp.hp = Math.min(newMax, sp.hp + (newMax - oldMax));
    saveState();
    return { ok: true, events: evs, sprite: sp };
  }

  function useAptStone(uid) {
    const sp = findSprite(uid);
    if (!sp || (state.bag.apt_stone || 0) <= 0) return { ok: false, msg: '天赋星晶不足' };
    const order = ['B', 'A', 'S', 'SS'];
    const curIdx = order.indexOf(sp.aptitude);
    if (curIdx >= order.length - 1) return { ok: false, msg: '已达最高资质 SS！' };
    state.bag.apt_stone -= 1;
    // 单机保底升级，体感极好
    const nextIdx = Math.min(order.length - 1, curIdx + 1);
    const oldRank = sp.aptitude;
    sp.aptitude = order[nextIdx];
    const newMax = calcStats(sp).hp;
    if (sp.hp > 0) sp.hp = Math.min(newMax, sp.hp + 10);
    saveState();
    return { ok: true, oldRank, newRank: sp.aptitude };
  }

  function usePotDrink(uid) {
    const sp = findSprite(uid);
    if (!sp || (state.bag.pot_drink || 0) <= 0) return { ok: false, msg: '潜能甘酿不足' };
    state.bag.pot_drink -= 1;
    sp.potPts = (sp.potPts || 0) + ITEMS.pot_drink.potPts;
    saveState();
    return { ok: true, added: ITEMS.pot_drink.potPts };
  }

  function allocatePot(uid, statKey) {
    const sp = findSprite(uid);
    if (!sp) return { ok: false, msg: '找不到星灵' };
    if ((sp.potPts || 0) <= 0) return { ok: false, msg: '没有剩余潜能点' };
    const cur = sp.pot[statKey] || 0;
    if (cur >= POT_STAT_MAX) return { ok: false, msg: '该项已达上限 (20)' };
    if (totalPotUsed(sp) >= POT_TOTAL_MAX) return { ok: false, msg: '总潜能已达上限 (40)' };
    sp.pot[statKey] = cur + 1;
    sp.potPts -= 1;
    if (statKey === 'hp' && sp.hp > 0) sp.hp += 6;
    saveState();
    return { ok: true };
  }

  function resetPot(uid) {
    const sp = findSprite(uid);
    if (!sp) return { ok: false };
    const refunded = totalPotUsed(sp);
    if (refunded <= 0) return { ok: false, msg: '尚未分配潜能点' };
    sp.pot = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    sp.potPts = (sp.potPts || 0) + refunded;
    const maxHp = calcStats(sp).hp;
    sp.hp = Math.min(sp.hp, maxHp);
    saveState();
    return { ok: true, refunded };
  }

  function toggleEquipSkill(uid, skillId) {
    const sp = findSprite(uid);
    if (!sp || !sp.unlockedSkills.includes(skillId)) return { ok: false, msg: '未解锁此技能' };
    const idx = sp.equippedSkills.indexOf(skillId);
    if (idx >= 0) {
      if (sp.equippedSkills.length <= 1) return { ok: false, msg: '至少需保留 1 个技能' };
      sp.equippedSkills.splice(idx, 1);
    } else {
      if (sp.equippedSkills.length >= 4) return { ok: false, msg: '请先点选上方槽位再替换' };
      sp.equippedSkills.push(skillId);
      sp.pps[skillId] = SKILLS[skillId].pp;
    }
    saveState();
    return { ok: true };
  }

  function equipSkillToSlot(uid, skillId, slotIdx) {
    const sp = findSprite(uid);
    if (!sp || !sp.unlockedSkills.includes(skillId)) return { ok: false, msg: '未解锁此技能' };
    const targetIdx = clamp(slotIdx, 0, 3);
    const existingIdx = sp.equippedSkills.indexOf(skillId);
    if (existingIdx === targetIdx) return { ok: true };
    if (existingIdx >= 0) {
      const targetSkill = sp.equippedSkills[targetIdx];
      sp.equippedSkills[existingIdx] = targetSkill || sp.equippedSkills[existingIdx];
      if (targetSkill) sp.equippedSkills[targetIdx] = skillId;
      else {
        sp.equippedSkills.splice(existingIdx, 1);
        sp.equippedSkills.push(skillId);
      }
    } else if (targetIdx < sp.equippedSkills.length) {
      sp.equippedSkills[targetIdx] = skillId;
    } else {
      sp.equippedSkills.push(skillId);
    }
    sp.pps[skillId] = SKILLS[skillId].pp;
    saveState();
    return { ok: true };
  }

  function moveTeamToBox(uid) {
    if (state.team.length <= 1) return { ok: false, msg: '出战队伍至少保留 1 只星灵' };
    const idx = state.team.findIndex(s => s.uid === uid);
    if (idx < 0) return { ok: false };
    const [sp] = state.team.splice(idx, 1);
    state.box.push(sp);
    saveState();
    return { ok: true };
  }

  function moveBoxToTeam(uid) {
    if (state.team.length >= 6) return { ok: false, msg: '出战队伍已满 (6/6)，请先调回一只至仓库' };
    const idx = state.box.findIndex(s => s.uid === uid);
    if (idx < 0) return { ok: false };
    const [sp] = state.box.splice(idx, 1);
    state.team.push(sp);
    saveState();
    return { ok: true };
  }

  function setLeadSprite(uid) {
    const idx = state.team.findIndex(s => s.uid === uid);
    if (idx <= 0) return { ok: false };
    const [sp] = state.team.splice(idx, 1);
    state.team.unshift(sp);
    saveState();
    return { ok: true };
  }

  function buyItem(itemId, qty = 1) {
    const item = ITEMS[itemId];
    if (!item) return { ok: false, msg: '未知道具' };
    const n = Math.max(1, Math.floor(Number(qty) || 1));
    const cost = item.price * n;
    if (state.coins < cost) return { ok: false, msg: '星币不足！' };
    state.coins -= cost;
    state.bag[itemId] = (state.bag[itemId] || 0) + n;
    saveState();
    return { ok: true, msg: `购入 ${item.name} ×${n}` };
  }

  function addCapturedSprite(sprite) {
    state.seen[sprite.speciesId] = true;
    state.caught[sprite.speciesId] = true;
    healSpriteFull(sprite);
    if (state.team.length < 6) {
      state.team.push(sprite);
      return 'team';
    }
    state.box.push(sprite);
    return 'box';
  }

  // ===== 战斗系统 =====
  function stageMult(stage) {
    if (stage >= 0) return (2 + stage) / 2;
    return 2 / (2 - stage);
  }

  function createEncounterBattle(regionId, speciesId, lv) {
    const reg = REGIONS.find(r => r.id === regionId) || REGIONS[0];
    const sprite = createSprite(speciesId, lv);
    state.seen[speciesId] = true;
    saveState();
    return createBattle({
      mode: 'wild',
      region: reg,
      enemySprite: sprite,
      enemyTitle: `野生 ${SPECIES[speciesId].name}`,
      isBoss: false,
    });
  }

  function rollWildEncounter(regionId) {
    const reg = REGIONS.find(r => r.id === regionId) || REGIONS[0];
    const wildScene = (reg.sceneIds || []).map(id => window.GameData.SCENES[id]).find(s => s && s.wild);
    if (!wildScene) return null;
    const w = wildScene.wild;
    const lv = w.minLv + Math.floor(Math.random() * (w.maxLv - w.minLv + 1));
    return createEncounterBattle(regionId, w.speciesId, lv);
  }

  function startSealBattle(regionId) {
    const reg = REGIONS.find(r => r.id === regionId);
    if (!reg || !reg.seal) return null;
    if (reg.seal.requiresAllSeals && getAllSealsCount() < 3) return null;
    const sc = reg.seal;
    const bossSprite = createSprite(sc.bossSpecies, sc.lv, {
      aptitude: sc.isMythic ? 'SS' : 'S',
      skills: sc.skills,
      potPts: 0,
      pot: sc.isMythic ? { hp: 8, atk: 5, def: 5, spa: 8, spd: 5, spe: 5 } : { hp: 5, atk: 4, def: 3, spa: 4, spd: 3, spe: 3 },
    });
    const baseStats = calcStats(bossSprite);
    const maxHp = Math.floor(baseStats.hp * sc.hpMult);
    bossSprite.hp = maxHp;
    state.seen[sc.bossSpecies] = true;
    saveState();
    return createBattle({
      mode: sc.isMythic ? 'mythic' : 'seal',
      region: reg,
      sealCfg: sc,
      enemySprite: bossSprite,
      enemyMaxHpOverride: maxHp,
      enemyTitle: sc.bossTitle,
      isBoss: true,
    });
  }

  function createBattle({ mode, region, sealCfg, enemySprite, enemyMaxHpOverride, enemyTitle, isBoss }) {
    const firstAliveIdx = state.team.findIndex(s => s.hp > 0);
    if (firstAliveIdx < 0) return null;
    const eStats = calcStats(enemySprite);
    if (enemyMaxHpOverride) eStats.hp = enemyMaxHpOverride;
    const eSp = SPECIES[enemySprite.speciesId];

    const battle = {
      mode,
      region,
      sealCfg: sealCfg || null,
      isBoss,
      turn: 1,
      over: false,
      result: null, // 'win' | 'lose' | 'caught' | 'fled'
      playerIdx: firstAliveIdx,
      playerStages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      enemyStages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      playerGuardTurns: 0,
      enemyGuardTurns: 0,
      participants: new Set([state.team[firstAliveIdx].uid]),
      enemy: enemySprite,
      enemyTitle,
      enemyStatsBase: eStats,
      enemyActiveType: eSp.type,
      enemyPhaseIdx: 0,
      enemyPhaseName: sealCfg?.phases ? sealCfg.phases[0].name : null,
      shieldMax: isBoss ? (sealCfg?.shieldMax || 4) : 0,
      shield: isBoss ? (sealCfg?.shieldMax || 4) : 0,
      enemyStunned: false,
      enemyVulnTurns: 0,
      enemyIntent: null,
      enemySkills: sealCfg?.skills ? [...sealCfg.skills] : [...enemySprite.equippedSkills],
      bossTurnCounter: 0,
      forceSwitch: false, // 玩家当前精灵倒下必须切换
      rewards: null,
      pendingEvents: [],
    };
    // 开场入场特性
    applyEnterTrait(battle, 'player', battle.pendingEvents);
    applyEnterTrait(battle, 'enemy', battle.pendingEvents);
    battle.enemyIntent = chooseEnemyIntent(battle);
    return battle;
  }

  function activePlayer(b) {
    return state.team[b.playerIdx];
  }

  function activeStats(b, side) {
    if (side === 'player') return calcStats(activePlayer(b));
    return { ...b.enemyStatsBase };
  }

  function activeType(b, side) {
    if (side === 'player') return SPECIES[activePlayer(b).speciesId].type;
    return b.enemyActiveType;
  }

  function activeTrait(b, side) {
    const sp = side === 'player' ? SPECIES[activePlayer(b).speciesId] : SPECIES[b.enemy.speciesId];
    return TRAITS[sp.trait] || null;
  }

  function applyEnterTrait(b, side, evs) {
    const trait = activeTrait(b, side);
    if (!trait) return;
    if (side === 'player' && trait.id === 'tideBless') {
      const p = activePlayer(b);
      const maxHp = calcStats(p).hp;
      if (p.hp > 0 && p.hp < maxHp) {
        const heal = Math.max(1, Math.floor(maxHp * 0.14));
        p.hp = Math.min(maxHp, p.hp + heal);
        evs.push({ type: 'HEAL', side: 'player', amt: heal, label: '潮佑回复' });
      }
    }
    if (side === 'enemy' && trait.id === 'lionRoar') {
      const changed = modifyStage(b, 'player', 'atk', -1, evs);
      if (changed) evs.push({ type: 'LOG', text: `【炽威】${b.enemyTitle} 的威压使我方物攻下降！` });
    }
  }

  function modifyStage(b, side, key, delta, evs) {
    const stages = side === 'player' ? b.playerStages : b.enemyStages;
    let d = delta;
    if (d < 0) {
      const trait = activeTrait(b, side);
      if (trait && trait.id === 'clearGlow') {
        d = Math.ceil(d / 2); // 弱化减半（-2 -> -1, -1 -> 0）
        if (d === 0) {
          evs.push({ type: 'LOG', text: `【澄澈】免疫了这次能力下降！` });
          return false;
        }
      }
    }
    const old = stages[key];
    const next = clamp(old + d, -6, 6);
    if (next === old) return false;
    stages[key] = next;
    const labels = { atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度' };
    evs.push({
      type: 'STAGE',
      side,
      key,
      delta: next - old,
      val: next,
      label: `${labels[key]} ${next > old ? '+' : ''}${next - old}`,
    });
    return true;
  }

  function chooseEnemyIntent(b) {
    if (b.enemyStunned) {
      return { id: '__stunned__', name: '破盾虚弱', type: b.enemyActiveType, cat: 'stun', power: 0, desc: '护盾已破碎，本回合无法行动。' };
    }
    const pool = b.enemySkills.filter(id => SKILLS[id]);
    const pType = activeType(b, 'player');
    const pPosBuffs = Object.values(b.playerStages).reduce((s, v) => s + (v > 0 ? v : 0), 0);

    // Boss 拥有清晰且富有博弈感的循环，方便玩家用【联防】应对！
    if (b.isBoss) {
      b.bossTurnCounter += 1;
      const attacks = pool.filter(id => SKILLS[id].cat !== 'stat');
      const buffs = pool.filter(id => SKILLS[id].cat === 'stat');
      const dispels = pool.filter(id => SKILLS[id].dispel);
      const heavy = attacks.slice().sort((a, z) => (SKILLS[z].power * (SKILLS[z].hits || 1)) - (SKILLS[a].power * (SKILLS[a].hits || 1)))[0];

      // 如果玩家强化过高且有消强技，优先反制
      if (pPosBuffs >= 3 && dispels.length && Math.random() < 0.65) {
        return SKILLS[dispels[0]];
      }
      // 每第 3 回合预告高伤重击 -> 观察意图并切换抗性精灵承伤
      if (b.bossTurnCounter % 3 === 0 && heavy) {
        return SKILLS[heavy];
      }
      // 血量低于 65% 有回血技时尝试回复
      const healSk = buffs.find(id => SKILLS[id].healPct);
      if (healSk && b.enemy.hp < b.enemyStatsBase.hp * 0.65 && Math.random() < 0.45) {
        return SKILLS[healSk];
      }
      // 若自身没强化且有强化技
      const eBuffTotal = Object.values(b.enemyStages).reduce((s, v) => s + (v > 0 ? v : 0), 0);
      if (buffs.length && eBuffTotal < 2 && b.bossTurnCounter % 2 === 0) {
        return SKILLS[pickRandom(buffs)];
      }
      // 倾向选择对玩家更有效的招式
      const weighted = attacks.map(id => {
        const sk = SKILLS[id];
        const eff = getEffectiveness(sk.type, pType);
        return { id, w: eff >= 2 ? 3.2 : eff <= 0.5 ? 0.8 : 1.6 };
      });
      if (weighted.length) {
        const sum = weighted.reduce((s, x) => s + x.w, 0);
        let r = Math.random() * sum;
        for (const x of weighted) {
          r -= x.w;
          if (r <= 0) return SKILLS[x.id];
        }
      }
      return SKILLS[pool[0]];
    }

    // 野生精灵随机合理选招
    const atkMoves = pool.filter(id => SKILLS[id].cat !== 'stat');
    if (atkMoves.length && Math.random() < 0.78) {
      return SKILLS[pickRandom(atkMoves)];
    }
    return SKILLS[pickRandom(pool)];
  }

  function calcDamage(b, atkSide, skill, opts = {}) {
    const defSide = atkSide === 'player' ? 'enemy' : 'player';
    const atkSp = atkSide === 'player' ? activePlayer(b) : b.enemy;
    const atkBase = activeStats(b, atkSide);
    const defBase = activeStats(b, defSide);
    const atkStages = atkSide === 'player' ? b.playerStages : b.enemyStages;
    const defStages = defSide === 'player' ? b.playerStages : b.enemyStages;
    const atkTrait = activeTrait(b, atkSide);
    const defTrait = activeTrait(b, defSide);

    const isPhys = skill.cat === 'phys';
    const atkVal = atkBase[isPhys ? 'atk' : 'spa'] * stageMult(atkStages[isPhys ? 'atk' : 'spa']);
    const defVal = defBase[isPhys ? 'def' : 'spd'] * stageMult(defStages[isPhys ? 'def' : 'spd']);
    const atkType = activeType(b, atkSide);
    const defType = activeType(b, defSide);

    const eff = getEffectiveness(skill.type, defType);
    const stab = skill.type === atkType ? 1.25 : 1.0;
    const critChance = 0.08 + (skill.critBonus || 0);
    const isCrit = Math.random() < critChance;
    const critMult = isCrit ? 1.45 : 1.0;
    const rand = 0.92 + Math.random() * 0.16;

    let dmg = (((2 * atkSp.lv) / 5 + 2) * skill.power * (atkVal / Math.max(10, defVal))) / 28 + 4;
    dmg *= stab * eff * critMult * rand;

    // 特性加成
    if (atkTrait?.id === 'emberSoul' && skill.type === 'fire' && atkSp.hp <= atkBase.hp * 0.45) {
      dmg *= 1.25;
    }
    if (atkTrait?.id === 'galeFeather') {
      const mySpe = atkBase.spe * stageMult(atkStages.spe);
      const opSpe = defBase.spe * stageMult(defStages.spe);
      if (mySpe > opSpe) dmg *= 1.15;
    }
    if (atkTrait?.id === 'thunderStride' && (skill.prio || 0) > 0) {
      dmg *= 1.25;
    }

    // 防御方护罩与特性减伤（纯粹依赖精灵自身属性抗性、护罩与特性）
    const defGuard = defSide === 'player' ? b.playerGuardTurns > 0 : b.enemyGuardTurns > 0;
    if (defGuard) dmg *= 0.6;
    if (defTrait?.id === 'heavyArmor') dmg *= 0.85;
    if (defTrait?.id === 'abyssWard' && eff >= 2) dmg *= 0.78;

    // Boss 护盾与破盾易伤
    if (defSide === 'enemy' && b.isBoss) {
      if (b.shield > 0) dmg *= 0.55;
      else if (b.enemyVulnTurns > 0) dmg *= 1.5;
    }

    return { dmg: Math.max(1, Math.floor(dmg)), eff, isCrit, stab };
  }

  function executeMove(b, atkSide, skill, evs, opts = {}) {
    if (b.over) return;
    const defSide = atkSide === 'player' ? 'enemy' : 'player';
    const atkUnit = atkSide === 'player' ? activePlayer(b) : b.enemy;
    const defUnit = defSide === 'player' ? activePlayer(b) : b.enemy;
    const atkName = atkSide === 'player' ? SPECIES[atkUnit.speciesId].name : b.enemyTitle;
    const defName = defSide === 'player' ? SPECIES[defUnit.speciesId].name : b.enemyTitle;

    if (atkSide === 'player' && skill.id && skill.id !== '__struggle__') {
      atkUnit.pps[skill.id] = Math.max(0, (atkUnit.pps[skill.id] || 0) - 1);
    }

    evs.push({ type: 'USE_SKILL', side: atkSide, skill, atkName });

    // 命中检定
    if (skill.acc && skill.acc < 999 && Math.random() * 100 > skill.acc) {
      evs.push({ type: 'MISS', side: defSide, text: `${atkName} 的「${skill.name}」未命中！` });
      return;
    }

    // 状态/强化/守御/治疗技能
    if (skill.cat === 'stat') {
      if (skill.guardNext) {
        if (atkSide === 'player') b.playerGuardTurns = 2;
        else b.enemyGuardTurns = 2;
        evs.push({ type: 'GUARD', side: atkSide, label: '护罩展开' });
      }
      if (skill.selfClear) {
        const st = atkSide === 'player' ? b.playerStages : b.enemyStages;
        Object.keys(st).forEach(k => { if (st[k] < 0) st[k] = 0; });
        evs.push({ type: 'LOG', text: `${atkName} 清除了自身弱化！` });
      }
      if (skill.selfBuff) {
        Object.entries(skill.selfBuff).forEach(([k, v]) => modifyStage(b, atkSide, k, v, evs));
      }
      if (skill.enemyDebuff) {
        Object.entries(skill.enemyDebuff).forEach(([k, v]) => modifyStage(b, defSide, k, v, evs));
      }
      if (skill.healPct) {
        const maxHp = activeStats(b, atkSide).hp;
        const amt = Math.max(1, Math.floor(maxHp * skill.healPct));
        atkUnit.hp = Math.min(maxHp, atkUnit.hp + amt);
        evs.push({ type: 'HEAL', side: atkSide, amt, label: `+${amt}` });
      }
      if (skill.teamHealPct && atkSide === 'player') {
        state.team.forEach((m, i) => {
          if (i !== b.playerIdx && m.hp > 0) {
            const mh = calcStats(m).hp;
            m.hp = Math.min(mh, m.hp + Math.max(1, Math.floor(mh * skill.teamHealPct)));
          }
        });
        evs.push({ type: 'LOG', text: `全队队友也获得了甘露回复！` });
      }
      // 灵能特性：强化/辅助时随机回复 1 PP
      const trait = activeTrait(b, atkSide);
      if (trait?.id === 'astralGrace' && atkSide === 'player') {
        const usedIds = atkUnit.equippedSkills.filter(id => id !== skill.id && (atkUnit.pps[id] || 0) < SKILLS[id].pp);
        if (usedIds.length) {
          const rid = pickRandom(usedIds);
          atkUnit.pps[rid] = Math.min(SKILLS[rid].pp, (atkUnit.pps[rid] || 0) + 1);
          evs.push({ type: 'LOG', text: `【灵能】「${SKILLS[rid].name}」回复了 1 点 PP！` });
        }
      }
      return;
    }

    // 攻击技能（支持多段）
    const hits = skill.hits || 1;
    let totalDmg = 0;
    let triggeredBreak = false;
    const atkTrait = activeTrait(b, atkSide);

    for (let h = 0; h < hits; h++) {
      if (defUnit.hp <= 0) break;
      const res = calcDamage(b, atkSide, skill);
      defUnit.hp = Math.max(0, defUnit.hp - res.dmg);
      totalDmg += res.dmg;

      evs.push({
        type: 'HIT',
        side: defSide,
        atkSide,
        skillType: skill.type,
        dmg: res.dmg,
        eff: res.eff,
        crit: res.isCrit,
        hitNum: h + 1,
        hits,
      });

      // Boss 破盾计算
      if (defSide === 'enemy' && b.isBoss && b.shield > 0) {
        let breakAmt = 0;
        if (res.eff >= 2) breakAmt += 1;
        if (h === 0 && skill.shieldBreak) breakAmt += skill.shieldBreak;
        if (h === 0 && atkTrait?.id === 'flawSeeker') breakAmt += 1;
        if (breakAmt > 0) {
          const actual = Math.min(b.shield, breakAmt);
          b.shield -= actual;
          evs.push({ type: 'SHIELD_HIT', amt: actual, remaining: b.shield, max: b.shieldMax });
          if (b.shield === 0) {
            triggeredBreak = true;
            b.enemyStunned = true;
            b.enemyVulnTurns = 2;
            state.stats.shieldsBroken += 1;
            // 清空 Boss 正向强化
            Object.keys(b.enemyStages).forEach(k => {
              if (b.enemyStages[k] > 0) b.enemyStages[k] = 0;
            });
            evs.push({ type: 'SHIELD_BREAK', text: `晶盾碎裂！${b.enemyTitle} 陷入虚弱且易伤 +50%！` });
          }
        }
      }

      // 神兽二阶段变身检查（半血以下！）
      if (defSide === 'enemy' && b.sealCfg?.phases && b.enemyPhaseIdx === 0 && defUnit.hp > 0) {
        const nextPhase = b.sealCfg.phases[1];
        if (defUnit.hp <= b.enemyStatsBase.hp * nextPhase.hpPct) {
          b.enemyPhaseIdx = 1;
          b.enemyActiveType = nextPhase.type;
          b.enemyPhaseName = nextPhase.name;
          b.enemySkills = [...nextPhase.skills];
          b.shieldMax = nextPhase.shield;
          b.shield = nextPhase.shield;
          b.enemyStunned = false;
          b.enemyVulnTurns = 0;
          Object.keys(b.enemyStages).forEach(k => { if (b.enemyStages[k] < 0) b.enemyStages[k] = 0; });
          evs.push({
            type: 'PHASE_SHIFT',
            phaseName: nextPhase.name,
            newType: nextPhase.type,
            shield: nextPhase.shield,
            text: `星冕觉醒！${b.enemyTitle} 切换至【${nextPhase.name}（${TYPES[nextPhase.type].name}系）】并重铸 ${nextPhase.shield} 层护盾！`,
          });
        }
      }
    }

    // 消强
    if (skill.dispel && defUnit.hp > 0) {
      const targetStages = defSide === 'player' ? b.playerStages : b.enemyStages;
      let cleared = 0;
      Object.keys(targetStages).forEach(k => {
        if (targetStages[k] > 0) {
          targetStages[k] = 0;
          cleared += 1;
        }
      });
      if (cleared > 0) {
        evs.push({ type: 'DISPEL', side: defSide, text: `消强成功！清除了 ${defName} 的强化效果！` });
      }
    }

    // 吸血
    if (skill.drainPct && totalDmg > 0 && atkUnit.hp > 0) {
      const maxHp = activeStats(b, atkSide).hp;
      const heal = Math.max(1, Math.floor(totalDmg * skill.drainPct));
      atkUnit.hp = Math.min(maxHp, atkUnit.hp + heal);
      evs.push({ type: 'HEAL', side: atkSide, amt: heal, label: `汲取 +${heal}` });
    }

    // 附加弱化
    if (skill.enemyDebuff && defUnit.hp > 0) {
      Object.entries(skill.enemyDebuff).forEach(([k, v]) => modifyStage(b, defSide, k, v, evs));
    }

    if (triggeredBreak) {
      // 通知 UI 已破盾
    }

    // 阵亡检查
    if (defSide === 'enemy' && defUnit.hp <= 0) {
      finishBattle(b, 'win', evs);
    } else if (defSide === 'player' && defUnit.hp <= 0) {
      evs.push({ type: 'FAINT', side: 'player', name: SPECIES[defUnit.speciesId].name });
      const hasNext = state.team.some(m => m.hp > 0);
      if (!hasNext) {
        finishBattle(b, 'lose', evs);
      } else {
        b.forceSwitch = true;
      }
    }
  }

  function finishBattle(b, result, evs) {
    b.over = true;
    b.result = result;
    if (result === 'win') {
      state.stats.battlesWon += 1;
      const baseExp = Math.floor((b.enemy.lv * 38 + 65) * (b.isBoss ? 2.6 : 1));
      const coins = b.isBoss ? b.sealCfg.rewardCoins : Math.floor(b.enemy.lv * 18 + 26 + Math.random() * 18);
      state.coins += coins;

      const drops = [];
      if (b.isBoss) {
        state.bag.exp_fruit = (state.bag.exp_fruit || 0) + b.sealCfg.rewardExpFruit;
        state.bag.apt_stone = (state.bag.apt_stone || 0) + b.sealCfg.rewardAptStone;
        drops.push(`星能经验果 ×${b.sealCfg.rewardExpFruit}`, `天赋星晶 ×${b.sealCfg.rewardAptStone}`);
        // 参战全员奖励潜能点
        state.team.forEach(m => {
          m.potPts = (m.potPts || 0) + b.sealCfg.rewardPotPts;
        });
        drops.push(`全队潜能点 +${b.sealCfg.rewardPotPts}`);
      } else {
        const r = Math.random();
        if (r < 0.35) {
          state.bag.exp_fruit = (state.bag.exp_fruit || 0) + 1;
          drops.push('星能经验果 ×1');
        } else if (r < 0.6) {
          state.bag.ball_std = (state.bag.ball_std || 0) + 1;
          drops.push('星灵球 ×1');
        } else if (r < 0.72) {
          state.bag.pot_drink = (state.bag.pot_drink || 0) + 1;
          drops.push('潜能甘酿 ×1');
        }
      }

      // 经验结算（出战 100%，替补 55%，方便培养联防队伍）
      const growthEvents = [];
      state.team.forEach(m => {
        const gain = b.participants.has(m.uid) ? baseExp : Math.floor(baseExp * 0.55);
        const ev = addExp(m, gain);
        growthEvents.push(...ev);
      });

      // 首次破封 -> 解除封印并收服守卫 / 神兽！
      let sealNewlyBroken = null;
      let recruited = null;
      if (b.isBoss && b.sealCfg && !state.sealsBroken[b.sealCfg.id]) {
        state.sealsBroken[b.sealCfg.id] = true;
        sealNewlyBroken = b.sealCfg.name;
        const echoLv = b.sealCfg.isMythic ? 20 : Math.max(12, b.sealCfg.lv - 2);
        const echo = createSprite(b.sealCfg.bossSpecies, echoLv, {
          minApt: b.sealCfg.isMythic ? 'SS' : 'S',
          potPts: b.sealCfg.isMythic ? 12 : 6,
        });
        const where = addCapturedSprite(echo);
        recruited = { name: SPECIES[echo.speciesId].name, lv: echoLv, where, isMythic: !!b.sealCfg.isMythic };
        evs.push({ type: 'SEAL_BROKEN', sealName: sealNewlyBroken, recruited });
      }

      b.rewards = { coins, baseExp, drops, growthEvents, sealNewlyBroken, recruited };
      evs.push({ type: 'BATTLE_END', result: 'win', rewards: b.rewards });
    } else if (result === 'caught') {
      state.stats.catches += 1;
      const coins = Math.floor(b.enemy.lv * 10 + 15);
      state.coins += coins;
      const where = addCapturedSprite(b.enemy);
      b.rewards = { coins, baseExp: Math.floor(b.enemy.lv * 15), drops: [], growthEvents: [], caughtName: SPECIES[b.enemy.speciesId].name, where };
      evs.push({ type: 'BATTLE_END', result: 'caught', rewards: b.rewards });
    } else if (result === 'lose') {
      evs.push({ type: 'BATTLE_END', result: 'lose' });
    } else if (result === 'fled') {
      evs.push({ type: 'BATTLE_END', result: 'fled' });
    }
    saveState();
  }

  function endOfTurnEffects(b, evs) {
    if (b.over) return;
    // 回合末生机特性
    const pTrait = activeTrait(b, 'player');
    if (pTrait?.id === 'vitalSprout') {
      const p = activePlayer(b);
      const mh = calcStats(p).hp;
      if (p.hp > 0 && p.hp < mh) {
        const h = Math.max(1, Math.floor(mh * 0.06));
        p.hp = Math.min(mh, p.hp + h);
        evs.push({ type: 'HEAL', side: 'player', amt: h, label: '生机回复' });
      }
    }
    if (b.playerGuardTurns > 0) b.playerGuardTurns -= 1;
    if (b.enemyGuardTurns > 0) b.enemyGuardTurns -= 1;
    if (b.enemyVulnTurns > 0) b.enemyVulnTurns -= 1;

    // Boss 破盾眩晕结束后重铸护盾
    if (b.enemyStunned) {
      b.enemyStunned = false;
      if (b.isBoss && b.shield === 0) {
        b.shield = b.shieldMax;
        evs.push({ type: 'SHIELD_REGEN', shield: b.shield, text: `${b.enemyTitle} 重铸了 ${b.shield} 层晶盾！` });
      }
    }

    b.turn += 1;
    if (!b.forceSwitch) {
      b.enemyIntent = chooseEnemyIntent(b);
    }
  }

  function runPlayerSkill(b, skillId) {
    if (b.over || b.forceSwitch) return [];
    const evs = [];
    const p = activePlayer(b);
    const skill = skillId === '__struggle__'
      ? { id: '__struggle__', name: '竭力冲撞', type: 'mech', cat: 'phys', power: 30, acc: 100, prio: 0 }
      : SKILLS[skillId];
    if (!skill) return [];
    const eSkill = b.enemyIntent;

    const pSpe = calcStats(p).spe * stageMult(b.playerStages.spe);
    const eSpe = b.enemyStatsBase.spe * stageMult(b.enemyStages.spe);
    const pPrio = skill.prio || 0;
    const ePrio = eSkill?.prio || 0;

    let playerFirst = true;
    if (eSkill && eSkill.cat !== 'stun') {
      if (pPrio !== ePrio) playerFirst = pPrio > ePrio;
      else if (pSpe !== eSpe) playerFirst = pSpe > eSpe;
      else playerFirst = Math.random() < 0.5;
    }

    if (playerFirst) {
      executeMove(b, 'player', skill, evs);
      if (!b.over) {
        if (b.enemyStunned) {
          evs.push({ type: 'LOG', text: `${b.enemyTitle} 处于破盾虚弱状态，无法行动！` });
        } else if (eSkill && eSkill.cat !== 'stun') {
          executeMove(b, 'enemy', eSkill, evs);
        }
      }
    } else {
      if (b.enemyStunned) {
        evs.push({ type: 'LOG', text: `${b.enemyTitle} 处于破盾虚弱状态，无法行动！` });
      } else if (eSkill && eSkill.cat !== 'stun') {
        executeMove(b, 'enemy', eSkill, evs);
      }
      if (!b.over && !b.forceSwitch) {
        executeMove(b, 'player', skill, evs);
      }
    }

    if (!b.over && !b.forceSwitch) {
      endOfTurnEffects(b, evs);
    }
    saveState();
    return evs;
  }

  function runPlayerSwitch(b, targetIdx) {
    if (b.over) return [];
    if (targetIdx === b.playerIdx) return [];
    const target = state.team[targetIdx];
    if (!target || target.hp <= 0) return [];
    const evs = [];
    const wasForced = b.forceSwitch;

    const oldName = SPECIES[activePlayer(b).speciesId].name;
    const newName = SPECIES[target.speciesId].name;
    b.playerIdx = targetIdx;
    b.playerStages = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    b.playerGuardTurns = 0;
    b.forceSwitch = false;
    b.participants.add(target.uid);

    evs.push({ type: 'SWITCH', oldName, newName, newType: SPECIES[target.speciesId].type });
    applyEnterTrait(b, 'player', evs);

    // 战中主动切换精灵后，敌方直接执行本回合招式（纯粹依靠属性抗性与精灵特性联防）
    if (!wasForced) {
      const eSkill = b.enemyIntent;
      if (b.enemyStunned || !eSkill || eSkill.cat === 'stun') {
        evs.push({ type: 'LOG', text: `${b.enemyTitle} 虚弱中，无法行动。` });
      } else {
        executeMove(b, 'enemy', eSkill, evs);
      }
      if (!b.over && !b.forceSwitch) {
        endOfTurnEffects(b, evs);
      }
    } else {
      // 阵亡替补上场，刷新敌方下一回合意图
      b.enemyIntent = chooseEnemyIntent(b);
    }
    saveState();
    return evs;
  }

  function runPlayerItem(b, itemId, targetIdx = null) {
    if (b.over || b.forceSwitch) return [];
    const item = ITEMS[itemId];
    if (!item || (state.bag[itemId] || 0) <= 0) return [];
    const evs = [];

    if (item.cat === 'ball') {
      if (b.isBoss) return [];
      state.bag[itemId] -= 1;
      const sp = SPECIES[b.enemy.speciesId];
      const hpRatio = b.enemy.hp / b.enemyStatsBase.hp;
      // 越残血越好捉（低血量体验极佳）
      const chance = clamp(sp.catchRate * item.rateMult * (1.28 - hpRatio * 0.85), 0.14, 0.96);
      const ok = Math.random() < chance;
      evs.push({ type: 'CATCH_ATTEMPT', itemName: item.name, ok, chance });
      if (ok) {
        finishBattle(b, 'caught', evs);
        return evs;
      } else {
        evs.push({ type: 'LOG', text: `差一点！${sp.name} 挣脱了 ${item.name}！` });
      }
    } else if (item.cat === 'heal') {
      const p = activePlayer(b);
      const maxHp = calcStats(p).hp;
      if (p.hp >= maxHp) return [];
      state.bag[itemId] -= 1;
      const amt = item.healPct ? Math.floor(maxHp * item.healPct) : item.healAmt;
      p.hp = Math.min(maxHp, p.hp + amt);
      evs.push({ type: 'HEAL', side: 'player', amt, label: `${item.name} +${amt}` });
    } else if (item.cat === 'pp') {
      const p = activePlayer(b);
      state.bag[itemId] -= 1;
      p.equippedSkills.forEach(id => {
        p.pps[id] = Math.min(SKILLS[id].pp, (p.pps[id] || 0) + item.ppAmt);
      });
      evs.push({ type: 'LOG', text: `使用了 ${item.name}，全技能 PP 回复 +${item.ppAmt}！` });
    } else if (item.cat === 'revive') {
      const target = targetIdx != null ? state.team[targetIdx] : state.team.find(m => m.hp <= 0);
      if (!target || target.hp > 0) return [];
      state.bag[itemId] -= 1;
      target.hp = Math.max(1, Math.floor(calcStats(target).hp * 0.5));
      evs.push({ type: 'LOG', text: `${SPECIES[target.speciesId].name} 在复苏星羽的光芒中重返战场！` });
    } else {
      return [];
    }

    // 使用道具后敌方行动
    const eSkill = b.enemyIntent;
    if (!b.over) {
      if (b.enemyStunned) {
        evs.push({ type: 'LOG', text: `${b.enemyTitle} 虚弱中，无法行动。` });
      } else if (eSkill && eSkill.cat !== 'stun') {
        executeMove(b, 'enemy', eSkill, evs);
      }
      if (!b.over && !b.forceSwitch) {
        endOfTurnEffects(b, evs);
      }
    }
    saveState();
    return evs;
  }

  function runPlayerFlee(b) {
    if (b.over) return [];
    const evs = [];
    finishBattle(b, 'fled', evs);
    return evs;
  }

  return {
    POT_STAT_MAX,
    POT_TOTAL_MAX,
    getState,
    loadState,
    saveState,
    resetSave,
    startNewGame,
    getAllSealsCount,
    healAllTeam,
    totalPotUsed,
    feedExpFruit,
    useAptStone,
    usePotDrink,
    allocatePot,
    resetPot,
    toggleEquipSkill,
    equipSkillToSlot,
    moveTeamToBox,
    moveBoxToTeam,
    setLeadSprite,
    buyItem,
    rollWildEncounter,
    createEncounterBattle,
    startSealBattle,
    runPlayerSkill,
    runPlayerSwitch,
    runPlayerItem,
    runPlayerFlee,
    activePlayer,
    activeStats,
    activeType,
  };
})();
