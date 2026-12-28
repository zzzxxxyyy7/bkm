/* ============================================================================
 * 《星澜誓约 · 苍澜星》 核心数据表
 * 8大属性克制 / 12种星灵（含3御三家双阶进化）/ 简短特性 / 技能池 / 5大区域 / 封印与神兽
 * 无觉醒爆发条，主打：联防轮换 + 属性博弈 + Boss破盾 + 轻松养成
 * ============================================================================ */
window.GameData = (() => {
  const TYPES = {
    fire: { id: 'fire', name: '火', icon: '炎', color: '#ff6b4a', bg: '#fff1ed', dark: '#c23a1c' },
    water: { id: 'water', name: '水', icon: '汐', color: '#2ea8ff', bg: '#ecf7ff', dark: '#1062a8' },
    grass: { id: 'grass', name: '草', icon: '森', color: '#38c172', bg: '#ecfdf3', dark: '#1b7a44' },
    electric: { id: 'electric', name: '电', icon: '霆', color: '#f5b727', bg: '#fff9e6', dark: '#a67100' },
    mech: { id: 'mech', name: '机械', icon: '铸', color: '#7890a8', bg: '#f0f4f8', dark: '#41556a' },
    light: { id: 'light', name: '光', icon: '辉', color: '#ffce54', bg: '#fffbea', dark: '#a37200' },
    dark: { id: 'dark', name: '暗', icon: '影', color: '#7c5cff', bg: '#f3efff', dark: '#492cb3' },
    astral: { id: 'astral', name: '圣灵', icon: '星', color: '#e85db8', bg: '#fff0f9', dark: '#9e2676' },
  };

  const TYPE_ORDER = ['fire', 'water', 'grass', 'electric', 'mech', 'light', 'dark', 'astral'];

  // 攻击属性 -> 防御属性 倍率（未列出默认 1）
  const TYPE_CHART = {
    fire:     { grass: 2, mech: 2, fire: 0.5, water: 0.5, astral: 0.5 },
    water:    { fire: 2, mech: 2, water: 0.5, grass: 0.5, astral: 0.5 },
    grass:    { water: 2, electric: 2, fire: 0.5, grass: 0.5, mech: 0.5 },
    electric: { water: 2, mech: 2, grass: 0.5, electric: 0.5 },
    mech:     { grass: 2, light: 2, fire: 0.5, water: 0.5, electric: 0.5, mech: 0.5 },
    light:    { dark: 2, astral: 2, grass: 0.5, mech: 0.5, light: 0.5 },
    dark:     { light: 2, astral: 2, mech: 0.5, dark: 0.5 },
    astral:   { light: 2, dark: 2, mech: 0.5, astral: 0.5 },
  };

  function getEffectiveness(atkType, defType) {
    const row = TYPE_CHART[atkType];
    if (!row || row[defType] == null) return 1;
    return row[defType];
  }

  // 简短性格表（提升一项 10%，降低一项 10%，或均衡）
  const NATURES = [
    { id: 'brave', name: '果敢', up: 'atk', down: 'spa' },
    { id: 'adamant', name: '固执', up: 'atk', down: 'spd' },
    { id: 'modest', name: '聪颖', up: 'spa', down: 'atk' },
    { id: 'timid', name: '灵动', up: 'spe', down: 'atk' },
    { id: 'jolly', name: '飒爽', up: 'spe', down: 'spa' },
    { id: 'bold', name: '沉稳', up: 'def', down: 'atk' },
    { id: 'calm', name: '恬静', up: 'spd', down: 'atk' },
    { id: 'balanced', name: '星衡', up: null, down: null },
  ];

  // 特性（每条严格控制在 1 句话，绝不写小作文）
  const TRAITS = {
    emberSoul: { id: 'emberSoul', name: '燃魂', desc: '生命低于 45% 时，火系技能伤害 +25%。' },
    tideBless: { id: 'tideBless', name: '潮佑', desc: '每次换入场时，自身回复 14% 最大生命。' },
    vitalSprout: { id: 'vitalSprout', name: '生机', desc: '每回合结束时，自身回复 6% 最大生命。' },
    galeFeather: { id: 'galeFeather', name: '疾羽', desc: '速度高于对手时，攻击伤害 +15%。' },
    heavyArmor: { id: 'heavyArmor', name: '重装', desc: '受到攻击伤害时，额外减免 15%。' },
    clearGlow: { id: 'clearGlow', name: '澄澈', desc: '受到的能力等级下降效果减半。' },
    flawSeeker: { id: 'flawSeeker', name: '破绽', desc: '攻击拥有护盾的 Boss 时，额外多破 1 点盾。' },
    astralGrace: { id: 'astralGrace', name: '灵能', desc: '使用强化或辅助技能时，随机回复 1 点其他技能 PP。' },
    lionRoar: { id: 'lionRoar', name: '炽威', desc: '入场时，使对手物攻下降 1 级。' },
    abyssWard: { id: 'abyssWard', name: '澜盾', desc: '受到克制伤害额外减少 22%。' },
    thunderStride: { id: 'thunderStride', name: '雷驰', desc: '先制技能威力提升 25%。' },
    starLaw: { id: 'starLaw', name: '星穹律令', desc: '护盾未破时减伤 45%；破盾后虚弱 1 回合且易伤。' },
  };

  /* 技能数据结构：
   * cat: 'phys' | 'spec' | 'stat'
   * power: 威力 (stat 为 0)
   * pp: 最大 PP
   * acc: 命中率 (100 必中；999 无视闪避)
   * prio: 先制等级 (默认 0)
   * hits: 段数 (默认 1，多段若命中弱点或破盾会逐段结算)
   * shieldBreak: 额外破盾点数（带 [破盾] 标签的战术技）
   * dispel: true 表示清除目标强化等级（消强）
   * selfClear: true 表示清除自身弱化
   * selfBuff / enemyDebuff: { atk, def, spa, spd, spe } 变动级数
   * healPct: 回复自身最大生命百分比 (0~1)
   * drainPct: 造成伤害的吸血比例
   * guardNext: true 表示开启联防减伤护罩（本回合及下回合减伤 40%）
   * teamHealPct: 换入/回复全队小额生命
   * critBonus: 额外暴击率 (0~1)
   * tag: UI 短标签提示
   */
  const SKILLS = {
    // ===== 通用/基础 =====
    tackle: { id: 'tackle', name: '星撞', type: 'mech', cat: 'phys', power: 42, pp: 25, acc: 100, desc: '凝星扑击目标。' },
    starGuard: { id: 'starGuard', name: '星幕守御', type: 'astral', cat: 'stat', power: 0, pp: 10, acc: 999, prio: 1, guardNext: true, selfBuff: { def: 1, spd: 1 }, tag: '守御', desc: '先制展开护罩，双防+1且受击减伤。' },
    clearPulse: { id: 'clearPulse', name: '净界波动', type: 'light', cat: 'spec', power: 55, pp: 12, acc: 100, dispel: true, shieldBreak: 1, tag: '消强·破盾', desc: '清除目标强化，并削减 1 点护盾。' },

    // ===== 火系 =====
    ember: { id: 'ember', name: '炽火星', type: 'fire', cat: 'spec', power: 45, pp: 20, acc: 100, desc: '发射炽热星火。' },
    flameClaw: { id: 'flameClaw', name: '烈焰爪', type: 'fire', cat: 'phys', power: 62, pp: 16, acc: 100, desc: '灼热利爪猛袭。' },
    fireQuick: { id: 'fireQuick', name: '流火闪', type: 'fire', cat: 'phys', power: 42, pp: 12, acc: 100, prio: 1, tag: '先制+1', desc: '先手化作流星火影突击。' },
    solarFocus: { id: 'solarFocus', name: '曜炎凝神', type: 'fire', cat: 'stat', power: 0, pp: 10, acc: 999, selfBuff: { spa: 2, spe: 1 }, tag: '强化', desc: '特攻+2、速度+1，蓄势待发。' },
    emberMulti: { id: 'emberMulti', name: '三昧连炎', type: 'fire', cat: 'spec', power: 28, pp: 10, acc: 95, hits: 3, tag: '3段', desc: '连续发射 3 团星火（克制时极易破盾）。' },
    crimsonBlast: { id: 'crimsonBlast', name: '赤曜焚天', type: 'fire', cat: 'spec', power: 95, pp: 6, acc: 95, shieldBreak: 1, tag: '破盾', desc: '汇聚烈阳星火轰击，额外破盾 1。' },
    lionBreak: { id: 'lionBreak', name: '焚铠破', type: 'fire', cat: 'phys', power: 78, pp: 8, acc: 100, dispel: true, shieldBreak: 2, tag: '消强·破盾2', desc: '挥斩火刃撕碎防御，消强并破盾 2。' },
    lionRoarSkill: { id: 'lionRoarSkill', name: '王炎咆哮', type: 'fire', cat: 'stat', power: 0, pp: 8, acc: 999, selfBuff: { atk: 2, def: 1 }, tag: '强化', desc: '物攻+2、物防+1。' },

    // ===== 水系 =====
    aquaJet: { id: 'aquaJet', name: '汐流弹', type: 'water', cat: 'spec', power: 45, pp: 20, acc: 100, desc: '发射清澈水球。' },
    tideSweep: { id: 'tideSweep', name: '潮汐涌', type: 'water', cat: 'spec', power: 68, pp: 15, acc: 100, desc: '掀起浪潮冲击目标。' },
    waterQuick: { id: 'waterQuick', name: '激流袭', type: 'water', cat: 'phys', power: 44, pp: 12, acc: 100, prio: 1, tag: '先制+1', desc: '先制水箭刺击。' },
    mistMend: { id: 'mistMend', name: '汐泉回润', type: 'water', cat: 'stat', power: 0, pp: 8, acc: 999, healPct: 0.45, selfClear: true, tag: '回复·净化', desc: '回复 45% 生命并清除自身弱化。' },
    tideDispel: { id: 'tideDispel', name: '澄波涤荡', type: 'water', cat: 'spec', power: 58, pp: 10, acc: 100, dispel: true, shieldBreak: 1, tag: '消强·破盾', desc: '水波洗去目标强化，额外破盾 1。' },
    abyssRain: { id: 'abyssRain', name: '沧溟连澜', type: 'water', cat: 'spec', power: 34, pp: 10, acc: 95, hits: 2, tag: '2段', desc: '2 段星澜水刃冲击。' },
    abyssNova: { id: 'abyssNova', name: '瀚海星漩', type: 'water', cat: 'spec', power: 92, pp: 6, acc: 95, enemyDebuff: { spa: -1 }, tag: '弱化', desc: '巨型漩涡冲击，目标特攻-1。' },
    tideWard: { id: 'tideWard', name: '圣泉帷幕', type: 'water', cat: 'stat', power: 0, pp: 8, acc: 999, prio: 1, guardNext: true, selfBuff: { spd: 2 }, tag: '守御', desc: '先制特防+2并展开水幕减伤。' },

    // ===== 草系 =====
    leafDart: { id: 'leafDart', name: '翠叶镖', type: 'grass', cat: 'spec', power: 45, pp: 20, acc: 100, desc: '锐利星叶飞射。' },
    vineLash: { id: 'vineLash', name: '森藤鞭', type: 'grass', cat: 'phys', power: 65, pp: 15, acc: 100, enemyDebuff: { spe: -1 }, tag: '降速', desc: '缠绕鞭击，令目标速度-1。' },
    bloomDrain: { id: 'bloomDrain', name: '花华汲取', type: 'grass', cat: 'spec', power: 66, pp: 12, acc: 100, drainPct: 0.4, tag: '吸血', desc: '汲取灵力，回复造成伤害的 40%。' },
    leafDance: { id: 'leafDance', name: '青岚祝舞', type: 'grass', cat: 'stat', power: 0, pp: 10, acc: 999, selfBuff: { spa: 1, spd: 1, spe: 1 }, tag: '全能强化', desc: '特攻/特防/速度各 +1。' },
    petalFlurry: { id: 'petalFlurry', name: '繁花三叠', type: 'grass', cat: 'spec', power: 28, pp: 10, acc: 95, hits: 3, tag: '3段', desc: '连续 3 段花瓣飞舞。' },
    forestBreak: { id: 'forestBreak', name: '万木裂盾', type: 'grass', cat: 'phys', power: 80, pp: 8, acc: 100, shieldBreak: 2, tag: '破盾2', desc: '巨藤贯穿护甲，额外破盾 2。' },
    sylvanHeal: { id: 'sylvanHeal', name: '森灵甘露', type: 'grass', cat: 'stat', power: 0, pp: 8, acc: 999, healPct: 0.5, teamHealPct: 0.1, tag: '群愈', desc: '回复自身 50% 生命，全队队友回复 10%。' },
    sylvanRay: { id: 'sylvanRay', name: '苍翠圣光', type: 'grass', cat: 'spec', power: 92, pp: 6, acc: 95, drainPct: 0.25, tag: '吸血', desc: '耀眼自然光束，回复 25% 伤害生命。' },

    // ===== 电系 =====
    sparkShot: { id: 'sparkShot', name: '电光羽', type: 'electric', cat: 'spec', power: 48, pp: 20, acc: 100, desc: '释放高频雷羽。' },
    boltFlash: { id: 'boltFlash', name: '迅雷闪烁', type: 'electric', cat: 'spec', power: 45, pp: 12, acc: 100, prio: 1, tag: '先制+1', desc: '化作雷弧先制攻击。' },
    voltRush: { id: 'voltRush', name: '双弧连电', type: 'electric', cat: 'spec', power: 36, pp: 12, acc: 95, hits: 2, tag: '2段', desc: '发射 2 道连锁闪电。' },
    chargeUp: { id: 'chargeUp', name: '星雷汇聚', type: 'electric', cat: 'stat', power: 0, pp: 10, acc: 999, selfBuff: { spa: 2, spe: 1 }, tag: '强化', desc: '特攻+2、速度+1。' },
    thunderStrip: { id: 'thunderStrip', name: '裁雷断印', type: 'electric', cat: 'phys', power: 70, pp: 10, acc: 100, dispel: true, shieldBreak: 1, tag: '消强·破盾', desc: '雷击撕裂强化并破盾 1。' },
    stormRoar: { id: 'stormRoar', name: '霆渊崩鸣', type: 'electric', cat: 'spec', power: 96, pp: 6, acc: 95, enemyDebuff: { spd: -1 }, tag: '降特防', desc: '毁灭雷柱倾泻，令目标特防-1。' },

    // ===== 机械系 =====
    gearSlam: { id: 'gearSlam', name: '合金撞', type: 'mech', cat: 'phys', power: 50, pp: 20, acc: 100, desc: '沉重星钢冲撞。' },
    ironWall: { id: 'ironWall', name: '星钢壁垒', type: 'mech', cat: 'stat', power: 0, pp: 10, acc: 999, prio: 1, guardNext: true, selfBuff: { def: 2 }, tag: '联防核心', desc: '先制物防+2并展开护罩大幅减伤。' },
    drillBreak: { id: 'drillBreak', name: '破甲钻击', type: 'mech', cat: 'phys', power: 72, pp: 10, acc: 100, shieldBreak: 2, tag: '破盾2', desc: '专为破盾打造的钻击，额外破盾 2！' },
    gearMulti: { id: 'gearMulti', name: '星弹连射', type: 'mech', cat: 'phys', power: 26, pp: 12, acc: 95, hits: 3, tag: '3段', desc: '发射 3 枚合金星弹。' },
    overhaul: { id: 'overhaul', name: '核心整备', type: 'mech', cat: 'stat', power: 0, pp: 8, acc: 999, healPct: 0.4, selfBuff: { atk: 1 }, tag: '回复·强化', desc: '回复 40% 生命并物攻+1。' },
    titanCannon: { id: 'titanCannon', name: '天工星炮', type: 'mech', cat: 'phys', power: 94, pp: 6, acc: 95, enemyDebuff: { def: -1 }, tag: '破甲', desc: '重型星炮轰击，目标物防-1。' },

    // ===== 光系 =====
    rayShot: { id: 'rayShot', name: '晨曦微光', type: 'light', cat: 'spec', power: 48, pp: 20, acc: 100, desc: '汇聚微光射击。' },
    lumenGuard: { id: 'lumenGuard', name: '辉耀幕墙', type: 'light', cat: 'stat', power: 0, pp: 8, acc: 999, prio: 1, guardNext: true, selfBuff: { spd: 1, def: 1 }, tag: '守御', desc: '先制双防+1并减伤。' },
    haloHeal: { id: 'haloHeal', name: '星辉颂歌', type: 'light', cat: 'stat', power: 0, pp: 8, acc: 999, healPct: 0.45, teamHealPct: 0.12, tag: '群愈', desc: '回复自身 45% 生命，队友回复 12%。' },
    prismBeam: { id: 'prismBeam', name: '棱镜裁光', type: 'light', cat: 'spec', power: 78, pp: 10, acc: 100, dispel: true, shieldBreak: 1, tag: '消强·破盾', desc: '净化强化光束，消强并破盾 1。' },
    sunFlare: { id: 'sunFlare', name: '曜光连闪', type: 'light', cat: 'spec', power: 35, pp: 10, acc: 95, hits: 2, tag: '2段', desc: '连续 2 道高能光束。' },
    dawnJudgment: { id: 'dawnJudgment', name: '圣辉审判', type: 'light', cat: 'spec', power: 92, pp: 6, acc: 95, critBonus: 0.2, tag: '高暴击', desc: '暴击率提高的光柱裁决。' },

    // ===== 暗系 =====
    shadowClaw: { id: 'shadowClaw', name: '夜影爪', type: 'dark', cat: 'phys', power: 50, pp: 20, acc: 100, desc: '暗影凝聚利爪挥击。' },
    nightDart: { id: 'nightDart', name: '寂影三闪', type: 'dark', cat: 'phys', power: 27, pp: 12, acc: 95, hits: 3, tag: '3段', desc: '3 段高速影刃连击，破盾利器。' },
    duskSap: { id: 'duskSap', name: '幽眸摄魂', type: 'dark', cat: 'stat', power: 0, pp: 10, acc: 100, enemyDebuff: { atk: -2, spa: -2 }, tag: '重弱化', desc: '大幅削弱目标物攻与特攻各 2 级！' },
    darkQuick: { id: 'darkQuick', name: '影步袭', type: 'dark', cat: 'phys', power: 46, pp: 12, acc: 100, prio: 1, tag: '先制+1', desc: '瞬间突进背后暗袭。' },
    voidRend: { id: 'voidRend', name: '裂幕影斩', type: 'dark', cat: 'phys', power: 78, pp: 8, acc: 100, shieldBreak: 2, dispel: true, tag: '消强·破盾2', desc: '撕裂强化的暗刃，消强并破盾 2。' },
    eclipseFury: { id: 'eclipseFury', name: '永夜星蚀', type: 'dark', cat: 'phys', power: 94, pp: 6, acc: 95, critBonus: 0.25, tag: '高暴击', desc: '极具穿透力的夜蚀斩击。' },

    // ===== 圣灵系 =====
    starBolt: { id: 'starBolt', name: '星尘矢', type: 'astral', cat: 'spec', power: 52, pp: 20, acc: 100, desc: '凝结星光发射矢刃。' },
    starBless: { id: 'starBless', name: '星语祈愿', type: 'astral', cat: 'stat', power: 0, pp: 8, acc: 999, selfBuff: { spa: 1, spd: 1 }, healPct: 0.25, tag: '强化·回复', desc: '特攻/特防+1，回复 25% 生命。' },
    constellation: { id: 'constellation', name: '星辉连陨', type: 'astral', cat: 'spec', power: 32, pp: 10, acc: 95, hits: 3, tag: '3段', desc: '召唤 3 颗星辰陨落。' },
    astralDispel: { id: 'astralDispel', name: '星律归零', type: 'astral', cat: 'spec', power: 74, pp: 8, acc: 100, dispel: true, shieldBreak: 2, tag: '消强·破盾2', desc: '抹消对手强化并击碎 2 点护盾。' },
    aetherPulse: { id: 'aetherPulse', name: '苍澜星陨', type: 'astral', cat: 'spec', power: 98, pp: 5, acc: 95, shieldBreak: 1, tag: '神兽技·破盾', desc: '苍澜星皇的绝世星辉轰击，额外破盾 1。' },
    sovereignDecree: { id: 'sovereignDecree', name: '星穹敕令', type: 'astral', cat: 'stat', power: 0, pp: 6, acc: 999, selfBuff: { atk: 1, spa: 1, def: 1, spd: 1 }, tag: '全强化', desc: '双攻双防各 +1！' },

    // ===== 各精灵专属技能（exclusive: true，金边★标识） =====
    sig_fox_nine: {
      id: 'sig_fox_nine', name: '狐炎九曜', type: 'fire', cat: 'spec', power: 40, pp: 8, acc: 100, hits: 3,
      exclusive: true, owner: '焰茸狐系', shieldBreak: 1, critBonus: 0.15, tag: '专属·3段·破盾',
      desc: '【专属】唤出三轮曜炎狐火连击，必中且附带破盾与高暴击！',
    },
    sig_fox_veil: {
      id: 'sig_fox_veil', name: '灵尾焚心', type: 'fire', cat: 'stat', power: 0, pp: 6, acc: 999,
      exclusive: true, owner: '赤曜天狐', prio: 1, selfBuff: { spa: 2, spe: 1 }, enemyDebuff: { spd: -1 }, tag: '专属·先制强化',
      desc: '【专属】先制狐火焚势：自身特攻+2/速度+1，并降敌特防-1。',
    },
    sig_deer_tide: {
      id: 'sig_deer_tide', name: '沧溟净潮', type: 'water', cat: 'spec', power: 78, pp: 8, acc: 100,
      exclusive: true, owner: '汐羽鹿系', dispel: true, shieldBreak: 1, drainPct: 0.35, tag: '专属·消强·吸血',
      desc: '【专属】圣泉浪涌洗净强化、额外破盾 1 并汲取 35% 伤害回复。',
    },
    sig_deer_blessing: {
      id: 'sig_deer_blessing', name: '珠露星幕', type: 'water', cat: 'stat', power: 0, pp: 6, acc: 999,
      exclusive: true, owner: '沧溟灵鹿', prio: 1, guardNext: true, healPct: 0.35, teamHealPct: 0.18, tag: '专属·联防群愈',
      desc: '【专属】先制展开水幕护罩，回复自身 35% 与全队 18% 生命！',
    },
    sig_moss_feast: {
      id: 'sig_moss_feast', name: '森灵花宴', type: 'grass', cat: 'spec', power: 34, pp: 8, acc: 100, hits: 3,
      exclusive: true, owner: '苔绒灵系', drainPct: 0.3, tag: '专属·3段·吸血',
      desc: '【专属】三波繁花齐放，每段汲取生命，是持久战与破盾神技！',
    },
    sig_moss_root: {
      id: 'sig_moss_root', name: '翡翠盘根', type: 'grass', cat: 'stat', power: 0, pp: 6, acc: 999,
      exclusive: true, owner: '苍翠森灵', guardNext: true, selfBuff: { def: 1, spd: 1 }, enemyDebuff: { atk: -1, spa: -1 }, tag: '专属·守御弱化',
      desc: '【专属】展开翠蔓护罩并双防+1，同时削弱对手双攻各 1 级。',
    },
    sig_sparrow_gale: {
      id: 'sig_sparrow_gale', name: '疾羽雷鸣', type: 'electric', cat: 'spec', power: 68, pp: 8, acc: 100,
      exclusive: true, owner: '电绒雀', prio: 1, shieldBreak: 1, tag: '专属·先制·破盾',
      desc: '【专属】超越闪电的羽翼突袭！必中先制+1，并额外破盾 1。',
    },
    sig_bear_bastion: {
      id: 'sig_bear_bastion', name: '星钢镇岳', type: 'mech', cat: 'phys', power: 84, pp: 8, acc: 100,
      exclusive: true, owner: '星铸熊', shieldBreak: 2, guardNext: true, tag: '专属·破盾2·守御',
      desc: '【专属】重拳震裂护盾 2 点，同时展开星钢护罩保护自身！',
    },
    sig_butterfly_dawn: {
      id: 'sig_butterfly_dawn', name: '晨曦圣祈', type: 'light', cat: 'stat', power: 0, pp: 6, acc: 999,
      exclusive: true, owner: '辉光蝶', selfClear: true, healPct: 0.45, teamHealPct: 0.22, selfBuff: { spa: 1 }, tag: '专属·净化群愈',
      desc: '【专属】净化自身弱化，回复自身 45% 与全队 22% 生命并特攻+1！',
    },
    sig_cat_rend: {
      id: 'sig_cat_rend', name: '影瞳裂幕', type: 'dark', cat: 'phys', power: 40, pp: 8, acc: 100, hits: 2,
      exclusive: true, owner: '影瞳猫', dispel: true, shieldBreak: 2, tag: '专属·2段·破盾2',
      desc: '【专属】双段暗影撕裂！消强并额外击破 2 点护盾，Boss 克星。',
    },
    sig_astral_tarot: {
      id: 'sig_astral_tarot', name: '幻星占卜', type: 'astral', cat: 'spec', power: 82, pp: 8, acc: 100,
      exclusive: true, owner: '幻星喵', dispel: true, selfBuff: { spa: 1, spe: 1 }, tag: '专属·消强强化',
      desc: '【专属】星辰启示降临！击中并消强对手，自身特攻/速度各 +1。',
    },
    sig_boss_lion: {
      id: 'sig_boss_lion', name: '炎穹狮王怒', type: 'fire', cat: 'phys', power: 102, pp: 6, acc: 100,
      exclusive: true, owner: '炎穹铠狮', shieldBreak: 2, selfBuff: { atk: 1 }, tag: '专属·破盾2·强化',
      desc: '【专属】狮王焚曜一击，额外破盾 2 并令自身物攻 +1。',
    },
    sig_boss_dragon: {
      id: 'sig_boss_dragon', name: '渊海潮汐葬', type: 'water', cat: 'spec', power: 98, pp: 6, acc: 100,
      exclusive: true, owner: '渊海灵龙', dispel: true, enemyDebuff: { spa: -1, spe: -1 }, tag: '专属·消强弱化',
      desc: '【专属】掀动万丈海啸，消除目标强化并令其特攻/速度 -1。',
    },
    sig_boss_wolf: {
      id: 'sig_boss_wolf', name: '霆渊绝闪', type: 'electric', cat: 'spec', power: 78, pp: 6, acc: 100,
      exclusive: true, owner: '霆渊魔狼', prio: 1, critBonus: 0.25, tag: '专属·先制·高暴',
      desc: '【专属】以雷霆极速先制+1 绝闪，暴击率大幅提升！',
    },
    sig_mythic_law: {
      id: 'sig_mythic_law', name: '曜穹星律裁决', type: 'astral', cat: 'spec', power: 54, pp: 5, acc: 100, hits: 2,
      exclusive: true, owner: '苍澜星皇·曜穹', dispel: true, shieldBreak: 2, tag: '神兽专属·2段·破盾2',
      desc: '【神兽专属】双段星律裁决！必中、消强、击碎 2 点护盾！',
    },
  };

  /* 12 种星灵种族（含御三家进化形态独立立绘）
   * learnset: [{ lv, skillId }]
   */
  const SPECIES = {
    fire_1: {
      id: 'fire_1', dexNo: '001', name: '焰茸狐', type: 'fire', rarity: '御三家',
      sprite: 'assets/sprite_fire_1.png', trait: 'emberSoul',
      base: { hp: 58, atk: 52, def: 46, spa: 66, spd: 48, spe: 65 },
      evolveLv: 14, evolveTo: 'fire_2',
      catchRate: 0.45,
      desc: '生于星风与赤焰交界的小狐，尾尖跃动着不熄星火。',
      learnset: [
        { lv: 1, skillId: 'ember' },
        { lv: 1, skillId: 'tackle' },
        { lv: 3, skillId: 'fireQuick' },
        { lv: 5, skillId: 'solarFocus' },
        { lv: 7, skillId: 'flameClaw' },
        { lv: 9, skillId: 'starGuard' },
        { lv: 11, skillId: 'emberMulti' },
        { lv: 13, skillId: 'clearPulse' },
        { lv: 15, skillId: 'sig_fox_nine' },
        { lv: 18, skillId: 'lionBreak' },
        { lv: 21, skillId: 'crimsonBlast' },
      ],
    },
    fire_2: {
      id: 'fire_2', dexNo: '002', name: '赤曜天狐', type: 'fire', rarity: '进化体',
      sprite: 'assets/sprite_fire_2.png', trait: 'emberSoul',
      base: { hp: 82, atk: 74, def: 66, spa: 108, spd: 72, spe: 96 },
      catchRate: 0.25,
      desc: '沐浴曜炎完成蜕变的天狐，身后的星环可号令整片火海。',
      learnset: [
        { lv: 1, skillId: 'ember' },
        { lv: 3, skillId: 'fireQuick' },
        { lv: 5, skillId: 'solarFocus' },
        { lv: 7, skillId: 'flameClaw' },
        { lv: 9, skillId: 'starGuard' },
        { lv: 11, skillId: 'emberMulti' },
        { lv: 13, skillId: 'clearPulse' },
        { lv: 14, skillId: 'sig_fox_nine' },
        { lv: 16, skillId: 'sig_fox_veil' },
        { lv: 18, skillId: 'lionBreak' },
        { lv: 21, skillId: 'crimsonBlast' },
      ],
    },
    water_1: {
      id: 'water_1', dexNo: '003', name: '汐羽鹿', type: 'water', rarity: '御三家',
      sprite: 'assets/sprite_water_1.png', trait: 'tideBless',
      base: { hp: 64, atk: 46, def: 52, spa: 62, spd: 64, spe: 57 },
      evolveLv: 14, evolveTo: 'water_2',
      catchRate: 0.45,
      desc: '踏浪而生的幼鹿，每次换入战场都会唤来温柔的潮汐甘露。',
      learnset: [
        { lv: 1, skillId: 'aquaJet' },
        { lv: 1, skillId: 'tackle' },
        { lv: 3, skillId: 'waterQuick' },
        { lv: 5, skillId: 'mistMend' },
        { lv: 7, skillId: 'tideSweep' },
        { lv: 9, skillId: 'tideWard' },
        { lv: 11, skillId: 'tideDispel' },
        { lv: 13, skillId: 'clearPulse' },
        { lv: 15, skillId: 'sig_deer_tide' },
        { lv: 18, skillId: 'abyssRain' },
        { lv: 21, skillId: 'abyssNova' },
      ],
    },
    water_2: {
      id: 'water_2', dexNo: '004', name: '沧溟灵鹿', type: 'water', rarity: '进化体',
      sprite: 'assets/sprite_water_2.png', trait: 'tideBless',
      base: { hp: 94, atk: 68, def: 78, spa: 96, spd: 98, spe: 82 },
      catchRate: 0.25,
      desc: '角生星晶珠露的灵鹿，是最可靠的联防中转与圣泉守护者。',
      learnset: [
        { lv: 1, skillId: 'aquaJet' },
        { lv: 3, skillId: 'waterQuick' },
        { lv: 5, skillId: 'mistMend' },
        { lv: 7, skillId: 'tideSweep' },
        { lv: 9, skillId: 'tideWard' },
        { lv: 11, skillId: 'tideDispel' },
        { lv: 14, skillId: 'sig_deer_tide' },
        { lv: 16, skillId: 'sig_deer_blessing' },
        { lv: 18, skillId: 'abyssRain' },
        { lv: 21, skillId: 'abyssNova' },
      ],
    },
    grass_1: {
      id: 'grass_1', dexNo: '005', name: '苔绒灵', type: 'grass', rarity: '御三家',
      sprite: 'assets/sprite_grass_1.png', trait: 'vitalSprout',
      base: { hp: 66, atk: 54, def: 56, spa: 58, spd: 58, spe: 53 },
      evolveLv: 14, evolveTo: 'grass_2',
      catchRate: 0.45,
      desc: '携带春风花香的草系星灵，顽强生机使其擅长持久拉锯战。',
      learnset: [
        { lv: 1, skillId: 'leafDart' },
        { lv: 1, skillId: 'tackle' },
        { lv: 3, skillId: 'vineLash' },
        { lv: 5, skillId: 'leafDance' },
        { lv: 7, skillId: 'bloomDrain' },
        { lv: 9, skillId: 'starGuard' },
        { lv: 11, skillId: 'petalFlurry' },
        { lv: 13, skillId: 'clearPulse' },
        { lv: 15, skillId: 'sig_moss_feast' },
        { lv: 18, skillId: 'forestBreak' },
        { lv: 21, skillId: 'sylvanHeal' },
      ],
    },
    grass_2: {
      id: 'grass_2', dexNo: '006', name: '苍翠森灵', type: 'grass', rarity: '进化体',
      sprite: 'assets/sprite_grass_2.png', trait: 'vitalSprout',
      base: { hp: 96, atk: 78, def: 84, spa: 90, spd: 88, spe: 78 },
      catchRate: 0.25,
      desc: '绽放翡翠羽翼的森林之灵，能以甘露抚愈整支星灵小队。',
      learnset: [
        { lv: 1, skillId: 'leafDart' },
        { lv: 3, skillId: 'vineLash' },
        { lv: 5, skillId: 'leafDance' },
        { lv: 7, skillId: 'bloomDrain' },
        { lv: 9, skillId: 'petalFlurry' },
        { lv: 12, skillId: 'sylvanHeal' },
        { lv: 14, skillId: 'sig_moss_feast' },
        { lv: 16, skillId: 'sig_moss_root' },
        { lv: 18, skillId: 'forestBreak' },
        { lv: 21, skillId: 'sylvanRay' },
      ],
    },
    electric_1: {
      id: 'electric_1', dexNo: '007', name: '电绒雀', type: 'electric', rarity: '常见',
      sprite: 'assets/sprite_electric.png', trait: 'galeFeather',
      base: { hp: 62, atk: 58, def: 52, spa: 84, spd: 56, spe: 96 },
      catchRate: 0.52,
      desc: '振翅间迸发金雷的小雀，极高速度让它在先手破盾时游刃有余。',
      learnset: [
        { lv: 1, skillId: 'sparkShot' },
        { lv: 1, skillId: 'boltFlash' },
        { lv: 4, skillId: 'tackle' },
        { lv: 6, skillId: 'chargeUp' },
        { lv: 8, skillId: 'voltRush' },
        { lv: 10, skillId: 'starGuard' },
        { lv: 12, skillId: 'thunderStrip' },
        { lv: 14, skillId: 'sig_sparrow_gale' },
        { lv: 17, skillId: 'clearPulse' },
        { lv: 20, skillId: 'stormRoar' },
      ],
    },
    mech_1: {
      id: 'mech_1', dexNo: '008', name: '星铸熊', type: 'mech', rarity: '常见',
      sprite: 'assets/sprite_mech.png', trait: 'heavyArmor',
      base: { hp: 92, atk: 88, def: 96, spa: 48, spd: 78, spe: 46 },
      catchRate: 0.48,
      desc: '星钢锻造的守护熊，对光/暗/草系极强抗性，是联防与破盾铁壁。',
      learnset: [
        { lv: 1, skillId: 'gearSlam' },
        { lv: 1, skillId: 'ironWall' },
        { lv: 4, skillId: 'tackle' },
        { lv: 6, skillId: 'drillBreak' },
        { lv: 9, skillId: 'gearMulti' },
        { lv: 11, skillId: 'starGuard' },
        { lv: 13, skillId: 'overhaul' },
        { lv: 15, skillId: 'sig_bear_bastion' },
        { lv: 18, skillId: 'clearPulse' },
        { lv: 21, skillId: 'titanCannon' },
      ],
    },
    light_1: {
      id: 'light_1', dexNo: '009', name: '辉光蝶', type: 'light', rarity: '稀有',
      sprite: 'assets/sprite_light.png', trait: 'clearGlow',
      base: { hp: 74, atk: 48, def: 64, spa: 90, spd: 90, spe: 80 },
      catchRate: 0.40,
      desc: '扇动晨曦光翼的蝴蝶，擅长团队治疗、消强与净界辅助。',
      learnset: [
        { lv: 1, skillId: 'rayShot' },
        { lv: 1, skillId: 'lumenGuard' },
        { lv: 5, skillId: 'clearPulse' },
        { lv: 7, skillId: 'haloHeal' },
        { lv: 10, skillId: 'sunFlare' },
        { lv: 12, skillId: 'starBless' },
        { lv: 14, skillId: 'prismBeam' },
        { lv: 16, skillId: 'sig_butterfly_dawn' },
        { lv: 20, skillId: 'dawnJudgment' },
      ],
    },
    dark_1: {
      id: 'dark_1', dexNo: '010', name: '影瞳猫', type: 'dark', rarity: '稀有',
      sprite: 'assets/sprite_dark.png', trait: 'flawSeeker',
      base: { hp: 68, atk: 90, def: 58, spa: 66, spd: 62, spe: 92 },
      catchRate: 0.40,
      desc: '敏锐捕捉护盾裂隙的暗影灵猫，专为削弱与高速破盾而生。',
      learnset: [
        { lv: 1, skillId: 'shadowClaw' },
        { lv: 1, skillId: 'darkQuick' },
        { lv: 5, skillId: 'tackle' },
        { lv: 7, skillId: 'duskSap' },
        { lv: 10, skillId: 'nightDart' },
        { lv: 12, skillId: 'clearPulse' },
        { lv: 14, skillId: 'voidRend' },
        { lv: 16, skillId: 'sig_cat_rend' },
        { lv: 20, skillId: 'eclipseFury' },
      ],
    },
    astral_1: {
      id: 'astral_1', dexNo: '011', name: '幻星喵', type: 'astral', rarity: '珍稀',
      sprite: 'assets/sprite_astral.png', trait: 'astralGrace',
      base: { hp: 76, atk: 60, def: 70, spa: 94, spd: 86, spe: 84 },
      catchRate: 0.30,
      desc: '穿梭星辉间的神秘小猫，是星风草原与祭坛附近的罕见祥瑞。',
      learnset: [
        { lv: 1, skillId: 'starBolt' },
        { lv: 1, skillId: 'starGuard' },
        { lv: 5, skillId: 'clearPulse' },
        { lv: 7, skillId: 'starBless' },
        { lv: 10, skillId: 'constellation' },
        { lv: 13, skillId: 'astralDispel' },
        { lv: 15, skillId: 'sig_astral_tarot' },
        { lv: 18, skillId: 'dawnJudgment' },
        { lv: 21, skillId: 'aetherPulse' },
      ],
    },
    boss_fire: {
      id: 'boss_fire', dexNo: '012', name: '炎穹铠狮', type: 'fire', rarity: '封印守卫',
      sprite: 'assets/sprite_boss_fire.png', trait: 'lionRoar',
      base: { hp: 98, atk: 106, def: 86, spa: 76, spd: 74, spe: 82 },
      catchRate: 0.0,
      desc: '镇守赤焰火山【炎穹封印】的雄狮守卫，破封后愿化作星影追随强者。',
      learnset: [
        { lv: 1, skillId: 'flameClaw' },
        { lv: 1, skillId: 'lionRoarSkill' },
        { lv: 1, skillId: 'fireQuick' },
        { lv: 1, skillId: 'lionBreak' },
        { lv: 10, skillId: 'starGuard' },
        { lv: 12, skillId: 'sig_boss_lion' },
        { lv: 15, skillId: 'emberMulti' },
        { lv: 18, skillId: 'clearPulse' },
        { lv: 20, skillId: 'crimsonBlast' },
      ],
    },
    boss_water: {
      id: 'boss_water', dexNo: '013', name: '渊海灵龙', type: 'water', rarity: '封印守卫',
      sprite: 'assets/sprite_boss_water.png', trait: 'abyssWard',
      base: { hp: 106, atk: 74, def: 84, spa: 104, spd: 96, spe: 78 },
      catchRate: 0.0,
      desc: '守望潮汐圣泉【渊海封印】的优雅水龙，极擅长消耗战与潮汐压制。',
      learnset: [
        { lv: 1, skillId: 'tideSweep' },
        { lv: 1, skillId: 'tideWard' },
        { lv: 1, skillId: 'mistMend' },
        { lv: 1, skillId: 'tideDispel' },
        { lv: 10, skillId: 'waterQuick' },
        { lv: 13, skillId: 'sig_boss_dragon' },
        { lv: 16, skillId: 'abyssRain' },
        { lv: 19, skillId: 'haloHeal' },
        { lv: 21, skillId: 'abyssNova' },
      ],
    },
    boss_electric: {
      id: 'boss_electric', dexNo: '014', name: '霆渊魔狼', type: 'electric', rarity: '封印守卫',
      sprite: 'assets/sprite_boss_electric.png', trait: 'thunderStride',
      base: { hp: 92, atk: 96, def: 74, spa: 98, spd: 76, spe: 106 },
      catchRate: 0.0,
      desc: '盘踞雷鸣遗迹【霆渊封印】的疾雷巨狼，先制雷闪迅若流光。',
      learnset: [
        { lv: 1, skillId: 'voltRush' },
        { lv: 1, skillId: 'boltFlash' },
        { lv: 1, skillId: 'chargeUp' },
        { lv: 1, skillId: 'thunderStrip' },
        { lv: 12, skillId: 'darkQuick' },
        { lv: 15, skillId: 'sig_boss_wolf' },
        { lv: 17, skillId: 'stormRoar' },
        { lv: 20, skillId: 'voidRend' },
      ],
    },
    mythic_boss: {
      id: 'mythic_boss', dexNo: '015', name: '苍澜星皇·曜穹', type: 'astral', rarity: '神兽',
      sprite: 'assets/sprite_mythic.png', trait: 'starLaw',
      base: { hp: 118, atk: 98, def: 96, spa: 118, spd: 102, spe: 98 },
      catchRate: 0.0,
      desc: '苍澜星至高守护神兽。三重封印破除后方显真身，以星穹之律试炼巡行者。',
      learnset: [
        { lv: 1, skillId: 'constellation' },
        { lv: 1, skillId: 'sovereignDecree' },
        { lv: 1, skillId: 'astralDispel' },
        { lv: 1, skillId: 'aetherPulse' },
        { lv: 10, skillId: 'starBless' },
        { lv: 14, skillId: 'sig_mythic_law' },
        { lv: 16, skillId: 'dawnJudgment' },
        { lv: 19, skillId: 'crimsonBlast' },
        { lv: 22, skillId: 'abyssNova' },
      ],
    },
  };

  // 苍澜星 6 大地区（大地图展示大地区，点击弹出该大地区下所有互通子场景！）
  const REGIONS = [
    {
      id: 'hub',
      name: '星澜王城',
      subtitle: '主城生活区 · 3 互通街景',
      arena: 'assets/hub_avenue.png',
      pin: { x: 42, y: 58 },
      accent: '#2ea8ff',
      isHub: true,
      desc: '苍澜星的官方主城。星澜大道、星穹商业街与星皇王庭彼此互通，提供星泉回复、补给商店、潜能训练与封印铭碑。',
      sceneIds: ['hub_avenue', 'hub_market', 'hub_royal'],
      seal: null,
    },
    {
      id: 'meadow',
      name: '星风草原',
      subtitle: 'Lv. 4~10 · 3 互通场景',
      arena: 'assets/arena_meadow.png',
      pin: { x: 24, y: 71 },
      accent: '#38c172',
      desc: '紧邻星穹商业街的初心草原。三个互通场景分别栖息苔绒灵、电绒雀与珍稀幻星喵。',
      sceneIds: ['meadow_1', 'meadow_2', 'meadow_3'],
      seal: null,
    },
    {
      id: 'volcano',
      name: '赤焰火山',
      subtitle: 'Lv. 8~14 · 炎穹封印',
      arena: 'assets/arena_volcano.png',
      pin: { x: 24, y: 28 },
      accent: '#ff6b4a',
      desc: '熔流涌动的火域。含焰狐坡（焰茸狐）、星钢熔窟（星铸熊）与唯有封印守卫镇守的炎穹封殿！',
      sceneIds: ['volcano_1', 'volcano_2', 'volcano_seal'],
      seal: {
        id: 'seal_fire',
        name: '炎穹封印',
        bossSpecies: 'boss_fire',
        bossTitle: '炎穹守卫 · 炽曜',
        lv: 14,
        hpMult: 2.35,
        shieldMax: 4,
        rewardCoins: 360,
        rewardExpFruit: 3,
        rewardAptStone: 2,
        rewardPotPts: 6,
        skills: ['flameClaw', 'lionRoarSkill', 'fireQuick', 'sig_boss_lion'],
        hint: '善用【水系】抗性换入承伤，并利用多段/消强技快速破盾！',
      },
    },
    {
      id: 'tide',
      name: '潮汐圣泉',
      subtitle: 'Lv. 11~17 · 渊海封印',
      arena: 'assets/arena_tide.png',
      pin: { x: 74, y: 67 },
      accent: '#1fa2f0',
      desc: '澄澈水域大地区。含汐鹿浅滩（汐羽鹿）、晨曦莲池（辉光蝶）与渊海封殿！',
      sceneIds: ['tide_1', 'tide_2', 'tide_seal'],
      seal: {
        id: 'seal_water',
        name: '渊海封印',
        bossSpecies: 'boss_water',
        bossTitle: '渊海守卫 · 沧澜',
        lv: 17,
        hpMult: 2.55,
        shieldMax: 5,
        rewardCoins: 460,
        rewardExpFruit: 4,
        rewardAptStone: 2,
        rewardPotPts: 8,
        skills: ['tideSweep', 'tideWard', 'mistMend', 'sig_boss_dragon'],
        hint: '小心她的特防帷幕与回血！携带【草/电系】与【消强】稳步击破 5 层护盾。',
      },
    },
    {
      id: 'ruins',
      name: '雷鸣遗迹',
      subtitle: 'Lv. 13~20 · 霆渊封印',
      arena: 'assets/arena_ruins.png',
      pin: { x: 76, y: 28 },
      accent: '#9b72ff',
      desc: '浮空石柱间雷光闪烁。含影廊残柱（影瞳猫）与霆渊魔狼镇守的霆渊封殿！',
      sceneIds: ['ruins_1', 'ruins_seal'],
      seal: {
        id: 'seal_electric',
        name: '霆渊封印',
        bossSpecies: 'boss_electric',
        bossTitle: '霆渊守卫 · 寂雷',
        lv: 20,
        hpMult: 2.75,
        shieldMax: 5,
        rewardCoins: 560,
        rewardExpFruit: 5,
        rewardAptStone: 3,
        rewardPotPts: 8,
        skills: ['voltRush', 'sig_boss_wolf', 'chargeUp', 'stormRoar'],
        hint: '它极擅长高速强化推队！切【草系】接电、或上【消强】拆解它的增益。',
      },
    },
    {
      id: 'altar',
      name: '苍穹祭坛',
      subtitle: '特殊封印地 · 神兽试炼',
      arena: 'assets/arena_altar.png',
      pin: { x: 50, y: 36 },
      accent: '#f5b727',
      desc: '至高神殿区域，没有任何野生星灵。破除三大封印后，从星皇王庭或地图直接步入挑战苍澜星皇！',
      sceneIds: ['altar_seal'],
      seal: {
        id: 'seal_mythic',
        name: '星皇试炼',
        isMythic: true,
        requiresAllSeals: true,
        bossSpecies: 'mythic_boss',
        bossTitle: '神兽 · 苍澜星皇【曜穹】',
        lv: 23,
        hpMult: 3.35,
        shieldMax: 6,
        phases: [
          { name: '星辉本相', type: 'astral', shield: 6, hpPct: 1.0, skills: ['constellation', 'sovereignDecree', 'aetherPulse', 'sig_mythic_law'] },
          { name: '炎曜星冕', type: 'fire', shield: 5, hpPct: 0.55, skills: ['crimsonBlast', 'constellation', 'sovereignDecree', 'sig_mythic_law'] },
        ],
        rewardCoins: 1500,
        rewardExpFruit: 8,
        rewardAptStone: 5,
        rewardPotPts: 15,
        skills: ['constellation', 'sovereignDecree', 'aetherPulse', 'sig_mythic_law'],
        hint: '双阶段神兽！半血会切换为【炎曜星冕（火系）】并重铸护盾，切宠联防是制胜关键！',
      },
    },
  ];

  /* 15 个可步行互通的 2D 场景！
   * - kind: 'hub' (官方主城，无野怪) | 'wild' (野外，严格只有 1 种专属野生精灵!) | 'seal' (特殊封印圣殿，无野怪，只有 Boss!)
   * - portals: 场景内可见的发光传送光门，走过去即可无缝切换场景
   */
  const SCENES = {
    // ===== 大地区 1：星澜王城（3 个互通官方主城场景）=====
    hub_avenue: {
      id: 'hub_avenue', regionId: 'hub', kind: 'hub',
      name: '星澜大道', shortName: '星澜大道',
      subtitle: '主城中心 · 星泉回复 · 联通王庭与商业街',
      bg: 'assets/hub_avenue.png', ambient: 'sakura',
      walkBounds: { minX: 10, maxX: 90, minY: 63, maxY: 94 },
      depthScale: { min: 0.78, max: 1.14 },
      obstacles: [
        { type: 'ellipse', x: 38.5, y: 71.5, rx: 13.5, ry: 6.2 },
      ],
      fx: {
        sunbeams: { color: 'rgba(255,244,196,0.16)', x: 86, count: 4 },
        fountain: { x: 38.6, y: 58.0, baseY: 71.8 },
        glows: [
          { x: 72.2, y: 17.5, r: 34, color: 'rgba(110,224,255,0.42)' },
          { x: 87.2, y: 51.0, r: 30, color: 'rgba(110,224,255,0.42)' },
          { x: 67.3, y: 51.2, r: 24, color: 'rgba(110,224,255,0.36)' },
          { x: 91.5, y: 31.5, r: 26, color: 'rgba(255,214,120,0.40)' },
        ],
      },
      spawnPos: { x: 58, y: 80 },
      landmarks: [
        { kind: 'fountain', label: '星泉喷泉（免费回复）', x: 38.6, y: 54, interactX: 38.6, interactY: 82, subtle: true },
        { kind: 'codex', label: '星灵公告栏（图鉴）', x: 67.5, y: 65, interactX: 67.5, interactY: 73, subtle: true },
      ],
      portals: [
        { to: 'hub_royal', label: '← 星皇王庭', x: 19.5, y: 64.5, dir: 'left', entryPos: { x: 81, y: 78 } },
        { to: 'hub_market', label: '星穹商业街 →', x: 80.5, y: 66.5, dir: 'right', entryPos: { x: 18, y: 78 } },
      ],
      wild: null,
    },
    hub_market: {
      id: 'hub_market', regionId: 'hub', kind: 'hub',
      name: '星穹商业街', shortName: '商业街',
      subtitle: '主城东区 · 药剂商店 · 潜能馆 · 通往星风草原',
      bg: 'assets/hub_market.png', ambient: 'sakura',
      walkBounds: { minX: 9, maxX: 91, minY: 64, maxY: 94 },
      depthScale: { min: 0.78, max: 1.14 },
      fx: {
        sunbeams: { color: 'rgba(255,244,200,0.14)', x: 82, count: 3 },
        glows: [
          { x: 15.0, y: 59.0, r: 36, color: 'rgba(130,224,255,0.40)' },
          { x: 45.2, y: 58.0, r: 34, color: 'rgba(130,224,255,0.38)' },
          { x: 26.8, y: 49.0, r: 26, color: 'rgba(255,220,130,0.44)' },
          { x: 88.2, y: 43.0, r: 34, color: 'rgba(120,242,175,0.32)' },
        ],
      },
      spawnPos: { x: 22, y: 80 },
      landmarks: [
        { kind: 'shop', label: '星穹补给站（商店）', x: 30.5, y: 60.5, interactX: 30.5, interactY: 70, subtle: true },
        { kind: 'train', label: '潜能训练馆（背包）', x: 64.5, y: 60.5, interactX: 64.5, interactY: 70, subtle: true },
        { kind: 'chart', label: '属性克制板', x: 46.5, y: 65, interactX: 46.5, interactY: 72, subtle: true },
      ],
      portals: [
        { to: 'hub_avenue', label: '← 星澜大道', x: 10.5, y: 78, dir: 'left', entryPos: { x: 76, y: 78 } },
        { to: 'meadow_1', label: '出城 · 微风草径 →', x: 87.8, y: 64.5, dir: 'right', entryPos: { x: 18, y: 76 }, isWild: true },
      ],
      wild: null,
    },
    hub_royal: {
      id: 'hub_royal', regionId: 'hub', kind: 'hub',
      name: '星皇王庭', shortName: '星皇王庭',
      subtitle: '主城西区 · 三大封印铭碑 · 直通苍穹祭坛',
      bg: 'assets/hub_royal.png', ambient: 'star',
      walkBounds: { minX: 11, maxX: 89, minY: 63, maxY: 94 },
      depthScale: { min: 0.78, max: 1.15 },
      fx: {
        sunbeams: { color: 'rgba(220,240,255,0.16)', x: 28, count: 4 },
        glows: [
          { x: 36.4, y: 45.0, r: 44, color: 'rgba(255,108,68,0.45)' },
          { x: 50.0, y: 45.0, r: 44, color: 'rgba(72,208,255,0.45)' },
          { x: 63.6, y: 45.0, r: 44, color: 'rgba(182,112,255,0.45)' },
          { x: 50.0, y: 20.0, r: 58, color: 'rgba(255,232,148,0.34)' },
        ],
      },
      spawnPos: { x: 73, y: 80 },
      landmarks: [
        { kind: 'seal_mon', sealId: 'seal_fire', targetScene: 'volcano_seal', label: '炎穹碑', x: 36.4, y: 56, interactX: 36.4, interactY: 68, subtle: true },
        { kind: 'seal_mon', sealId: 'seal_water', targetScene: 'tide_seal', label: '渊海碑', x: 50.0, y: 56, interactX: 50.0, interactY: 68, subtle: true },
        { kind: 'seal_mon', sealId: 'seal_electric', targetScene: 'ruins_seal', label: '霆渊碑', x: 63.6, y: 56, interactX: 63.6, interactY: 68, subtle: true },
      ],
      portals: [
        { to: 'altar_seal', label: '↑ 苍穹祭坛（神兽）', x: 50, y: 41.5, dir: 'up', entryPos: { x: 50, y: 82 }, isSeal: true },
        { to: 'hub_avenue', label: '星澜大道 →', x: 87.5, y: 78, dir: 'right', entryPos: { x: 24, y: 76 } },
      ],
      wild: null,
    },

    // ===== 大地区 2：星风草原（3 个互通野外场景，每场景仅 1 种野生精灵！）=====
    meadow_1: {
      id: 'meadow_1', regionId: 'meadow', kind: 'wild',
      name: '星风草原 · 微风草径', shortName: '微风草径',
      subtitle: '专属野生精灵：苔绒灵 (草系)',
      bg: 'assets/arena_meadow.png', ambient: 'sakura',
      walkBounds: { minX: 10, maxX: 90, minY: 59, maxY: 91 },
      depthScale: { min: 0.76, max: 1.14 },
      fx: {
        sunbeams: { color: 'rgba(255,248,200,0.16)', x: 88, count: 4 },
        glows: [
          { x: 24.8, y: 31.5, r: 30, color: 'rgba(92,224,255,0.42)' },
          { x: 77.2, y: 29.0, r: 30, color: 'rgba(92,224,255,0.42)' },
          { x: 80.5, y: 37.5, r: 26, color: 'rgba(255,212,92,0.42)' },
        ],
      },
      spawnPos: { x: 24, y: 76 },
      portals: [
        { to: 'hub_market', label: '← 回星穹商业街', x: 9.5, y: 63, dir: 'left', entryPos: { x: 81, y: 76 } },
        { to: 'meadow_2', label: '鸣雷花谷 →', x: 89.5, y: 62, dir: 'right', entryPos: { x: 18, y: 76 } },
      ],
      wild: { speciesId: 'grass_1', minLv: 4, maxLv: 7, minCount: 3, maxCount: 4 },
    },
    meadow_2: {
      id: 'meadow_2', regionId: 'meadow', kind: 'wild',
      name: '星风草原 · 鸣雷花谷', shortName: '鸣雷花谷',
      subtitle: '专属野生精灵：电绒雀 (电系)',
      bg: 'assets/scene_meadow_2.png', ambient: 'spark',
      walkBounds: { minX: 10, maxX: 90, minY: 61, maxY: 93 },
      depthScale: { min: 0.76, max: 1.14 },
      fx: {
        sunbeams: { color: 'rgba(255,236,158,0.18)', x: 86, count: 4 },
        lightning: [{ x: 15.6, y: 36 }, { x: 83.0, y: 35 }],
        glows: [
          { x: 15.6, y: 37, r: 34, color: 'rgba(105,218,255,0.42)' },
          { x: 83.0, y: 35, r: 34, color: 'rgba(105,218,255,0.42)' },
          { x: 91.0, y: 60, r: 22, color: 'rgba(255,210,110,0.42)' },
        ],
      },
      spawnPos: { x: 22, y: 78 },
      portals: [
        { to: 'meadow_1', label: '← 微风草径', x: 9.5, y: 74, dir: 'left', entryPos: { x: 81, y: 76 } },
        { to: 'meadow_3', label: '星露秘林（珍稀） →', x: 89.5, y: 72, dir: 'right', entryPos: { x: 18, y: 78 } },
      ],
      wild: { speciesId: 'electric_1', minLv: 5, maxLv: 8, minCount: 3, maxCount: 4 },
    },
    meadow_3: {
      id: 'meadow_3', regionId: 'meadow', kind: 'wild',
      name: '星风草原 · 星露秘林', shortName: '星露秘林',
      subtitle: '专属野生精灵：幻星喵 (圣灵系 · 珍稀)',
      bg: 'assets/scene_meadow_3.png', ambient: 'star',
      walkBounds: { minX: 10, maxX: 90, minY: 66, maxY: 94 },
      depthScale: { min: 0.78, max: 1.15 },
      obstacles: [
        { type: 'ellipse', x: 50.0, y: 64.5, rx: 19.0, ry: 4.0 },
      ],
      fx: {
        sunbeams: { color: 'rgba(205,220,255,0.16)', x: 50, count: 4 },
        glows: [
          { x: 8.5, y: 60, r: 34, color: 'rgba(218,142,255,0.42)' },
          { x: 83.0, y: 56, r: 32, color: 'rgba(255,178,198,0.38)' },
          { x: 92.5, y: 67, r: 30, color: 'rgba(110,235,255,0.42)' },
          { x: 50.0, y: 64, r: 44, color: 'rgba(180,224,255,0.28)' },
        ],
      },
      spawnPos: { x: 22, y: 80 },
      portals: [
        { to: 'meadow_2', label: '← 鸣雷花谷', x: 9.5, y: 78, dir: 'left', entryPos: { x: 81, y: 76 } },
      ],
      wild: { speciesId: 'astral_1', minLv: 7, maxLv: 10, minCount: 3, maxCount: 4 },
    },

    // ===== 大地区 3：赤焰火山（2 个单一野生场景 + 1 个纯封印场景！）=====
    volcano_1: {
      id: 'volcano_1', regionId: 'volcano', kind: 'wild',
      name: '赤焰火山 · 焰狐坡', shortName: '焰狐坡',
      subtitle: '专属野生精灵：焰茸狐 (火系)',
      bg: 'assets/arena_volcano.png', ambient: 'ember',
      walkBounds: { minX: 10, maxX: 90, minY: 58, maxY: 91 },
      walkAreas: [
        { minX: 10, maxX: 49, minY: 69, maxY: 91 },
        { minX: 42, maxX: 60, minY: 64, maxY: 80 },
        { minX: 54, maxX: 90, minY: 58, maxY: 78 },
      ],
      depthScale: { min: 0.75, max: 1.14 },
      fx: {
        glows: [
          { x: 22.5, y: 22.0, r: 58, color: 'rgba(255,148,48,0.34)' },
          { x: 79.0, y: 24.0, r: 52, color: 'rgba(255,148,48,0.34)' },
          { x: 35.0, y: 50.0, r: 46, color: 'rgba(255,112,38,0.28)' },
        ],
      },
      spawnPos: { x: 28, y: 78 },
      portals: [
        { to: 'volcano_2', label: '星钢熔窟 →', x: 89, y: 62, dir: 'right', entryPos: { x: 20, y: 78 } },
      ],
      wild: { speciesId: 'fire_1', minLv: 8, maxLv: 12, minCount: 3, maxCount: 4 },
    },
    volcano_2: {
      id: 'volcano_2', regionId: 'volcano', kind: 'wild',
      name: '赤焰火山 · 星钢熔窟', shortName: '星钢熔窟',
      subtitle: '专属野生精灵：星铸熊 (机械系)',
      bg: 'assets/scene_volcano_2.png', ambient: 'ember',
      walkBounds: { minX: 10, maxX: 90, minY: 74, maxY: 91 },
      depthScale: { min: 0.84, max: 1.12 },
      fx: {
        sunbeams: { color: 'rgba(255,214,142,0.16)', x: 64, count: 4 },
        glows: [
          { x: 25.0, y: 36.0, r: 42, color: 'rgba(255,196,92,0.26)' },
          { x: 54.0, y: 60.0, r: 46, color: 'rgba(255,126,38,0.34)' },
          { x: 35.0, y: 62.0, r: 42, color: 'rgba(255,126,38,0.32)' },
          { x: 69.0, y: 62.0, r: 38, color: 'rgba(255,126,38,0.30)' },
        ],
      },
      spawnPos: { x: 22, y: 84 },
      portals: [
        { to: 'volcano_1', label: '← 焰狐坡', x: 10, y: 84, dir: 'left', entryPos: { x: 78, y: 76 } },
        { to: 'volcano_seal', label: '炎穹封殿（封印） →', x: 90, y: 84, dir: 'right', entryPos: { x: 22, y: 78 }, isSeal: true },
      ],
      wild: { speciesId: 'mech_1', minLv: 9, maxLv: 13, minCount: 3, maxCount: 4 },
    },
    volcano_seal: {
      id: 'volcano_seal', regionId: 'volcano', kind: 'seal',
      name: '赤焰火山 · 炎穹封殿', shortName: '炎穹封殿',
      subtitle: '特殊封印圣殿 · 无野怪 · 炎穹铠狮镇守',
      bg: 'assets/scene_volcano_seal.png', ambient: 'ember',
      walkBounds: { minX: 10, maxX: 90, minY: 74, maxY: 94 },
      depthScale: { min: 0.84, max: 1.14 },
      fx: {
        sunbeams: { color: 'rgba(255,216,150,0.16)', x: 76, count: 3 },
        glows: [
          { x: 68.0, y: 65.0, r: 78, color: 'rgba(255,148,54,0.34)' },
          { x: 44.0, y: 50.0, r: 52, color: 'rgba(255,112,38,0.36)' },
          { x: 89.0, y: 52.0, r: 52, color: 'rgba(255,112,38,0.36)' },
          { x: 9.2, y: 55.0, r: 22, color: 'rgba(255,210,110,0.40)' },
          { x: 20.6, y: 52.8, r: 22, color: 'rgba(255,210,110,0.40)' },
        ],
      },
      spawnPos: { x: 26, y: 83 },
      bossPos: { x: 68, y: 66 },
      portals: [
        { to: 'volcano_2', label: '← 星钢熔窟', x: 13, y: 76, dir: 'left', entryPos: { x: 78, y: 84 } },
      ],
      wild: null,
    },

    // ===== 大地区 4：潮汐圣泉（2 个单一野生场景 + 1 个纯封印场景！）=====
    tide_1: {
      id: 'tide_1', regionId: 'tide', kind: 'wild',
      name: '潮汐圣泉 · 汐鹿浅滩', shortName: '汐鹿浅滩',
      subtitle: '专属野生精灵：汐羽鹿 (水系)',
      bg: 'assets/arena_tide.png', ambient: 'bubble',
      walkBounds: { minX: 10, maxX: 90, minY: 59, maxY: 90 },
      depthScale: { min: 0.76, max: 1.14 },
      fx: {
        waterFloor: true,
        sunbeams: { color: 'rgba(215,248,255,0.16)', x: 64, count: 4 },
        fountain: { x: 16.5, y: 40.0, baseY: 48.0, subtle: true },
        glows: [
          { x: 80.5, y: 38.0, r: 42, color: 'rgba(130,238,255,0.34)' },
          { x: 1.0, y: 42.0, r: 40, color: 'rgba(130,238,255,0.34)' },
        ],
      },
      spawnPos: { x: 27, y: 78 },
      portals: [
        { to: 'tide_2', label: '晨曦莲池 →', x: 88, y: 64, dir: 'right', entryPos: { x: 34, y: 77 } },
      ],
      wild: { speciesId: 'water_1', minLv: 11, maxLv: 15, minCount: 3, maxCount: 4 },
    },
    tide_2: {
      id: 'tide_2', regionId: 'tide', kind: 'wild',
      name: '潮汐圣泉 · 晨曦莲池', shortName: '晨曦莲池',
      subtitle: '专属野生精灵：辉光蝶 (光系)',
      bg: 'assets/scene_tide_2.png', ambient: 'sakura',
      walkBounds: { minX: 20, maxX: 88, minY: 55, maxY: 88 },
      walkAreas: [
        { minX: 20, maxX: 52, minY: 68, maxY: 88 },
        { minX: 38, maxX: 74, minY: 65, maxY: 80 },
        { minX: 66, maxX: 88, minY: 55, maxY: 70 },
      ],
      depthScale: { min: 0.76, max: 1.14 },
      fx: {
        sunbeams: { color: 'rgba(255,244,200,0.18)', x: 78, count: 4 },
        glows: [
          { x: 23.0, y: 52.0, r: 22, color: 'rgba(130,240,220,0.38)' },
          { x: 31.4, y: 53.0, r: 22, color: 'rgba(255,220,130,0.40)' },
          { x: 52.0, y: 56.5, r: 30, color: 'rgba(255,226,152,0.34)' },
          { x: 43.2, y: 55.8, r: 22, color: 'rgba(255,220,148,0.30)' },
          { x: 60.0, y: 54.0, r: 22, color: 'rgba(255,220,148,0.30)' },
          { x: 11.8, y: 76.0, r: 26, color: 'rgba(255,228,158,0.34)' },
        ],
      },
      spawnPos: { x: 34, y: 76 },
      portals: [
        { to: 'tide_1', label: '← 汐鹿浅滩', x: 25, y: 71, dir: 'left', entryPos: { x: 78, y: 76 } },
        { to: 'tide_seal', label: '渊海封殿（封印） →', x: 86, y: 58, dir: 'right', entryPos: { x: 24, y: 80 }, isSeal: true },
      ],
      wild: { speciesId: 'light_1', minLv: 12, maxLv: 16, minCount: 3, maxCount: 4 },
    },
    tide_seal: {
      id: 'tide_seal', regionId: 'tide', kind: 'seal',
      name: '潮汐圣泉 · 渊海封殿', shortName: '渊海封殿',
      subtitle: '特殊封印圣殿 · 无野怪 · 渊海灵龙镇守',
      bg: 'assets/scene_tide_seal.png', ambient: 'bubble',
      walkBounds: { minX: 12, maxX: 88, minY: 66, maxY: 94 },
      depthScale: { min: 0.80, max: 1.15 },
      fx: {
        sunbeams: { color: 'rgba(176,238,255,0.16)', x: 64, count: 4 },
        glows: [
          { x: 68.0, y: 56.0, r: 82, color: 'rgba(92,226,255,0.34)' },
          { x: 16.5, y: 41.0, r: 30, color: 'rgba(255,216,148,0.36)' },
          { x: 29.0, y: 26.0, r: 32, color: 'rgba(110,236,255,0.34)' },
          { x: 49.5, y: 29.0, r: 30, color: 'rgba(110,236,255,0.34)' },
          { x: 71.0, y: 29.0, r: 32, color: 'rgba(110,236,255,0.36)' },
          { x: 89.5, y: 36.0, r: 32, color: 'rgba(110,236,255,0.34)' },
        ],
      },
      spawnPos: { x: 30, y: 78 },
      bossPos: { x: 68, y: 59 },
      portals: [
        { to: 'tide_2', label: '← 晨曦莲池', x: 18, y: 68, dir: 'left', entryPos: { x: 74, y: 66 } },
      ],
      wild: null,
    },

    // ===== 大地区 5：雷鸣遗迹（1 个单一野生场景 + 1 个纯封印场景！）=====
    ruins_1: {
      id: 'ruins_1', regionId: 'ruins', kind: 'wild',
      name: '雷鸣遗迹 · 影廊残柱', shortName: '影廊残柱',
      subtitle: '专属野生精灵：影瞳猫 (暗系)',
      bg: 'assets/arena_ruins.png', ambient: 'spark',
      walkBounds: { minX: 12, maxX: 90, minY: 56, maxY: 91 },
      walkAreas: [
        { minX: 12, maxX: 54, minY: 66, maxY: 91 },
        { minX: 46, maxX: 62, minY: 65, maxY: 77 },
        { minX: 56, maxX: 90, minY: 56, maxY: 77 },
      ],
      depthScale: { min: 0.75, max: 1.15 },
      fx: {
        bridge: [
          { x: 48.5, y: 72.5, rx: 4.5, ry: 2.0 },
          { x: 54.0, y: 70.5, rx: 4.6, ry: 2.0 },
          { x: 59.5, y: 68.5, rx: 4.5, ry: 2.0 },
        ],
        lightning: [{ x: 15.5, y: 36 }, { x: 89.0, y: 26 }, { x: 30.0, y: 20 }],
        glows: [
          { x: 27.0, y: 56.0, r: 30, color: 'rgba(166,118,255,0.44)' },
          { x: 82.8, y: 40.5, r: 28, color: 'rgba(166,118,255,0.42)' },
          { x: 92.0, y: 78.0, r: 38, color: 'rgba(166,118,255,0.40)' },
        ],
      },
      spawnPos: { x: 26, y: 78 },
      portals: [
        { to: 'ruins_seal', label: '霆渊封殿（封印） →', x: 88, y: 64, dir: 'right', entryPos: { x: 22, y: 78 }, isSeal: true },
      ],
      wild: { speciesId: 'dark_1', minLv: 13, maxLv: 18, minCount: 3, maxCount: 4 },
    },
    ruins_seal: {
      id: 'ruins_seal', regionId: 'ruins', kind: 'seal',
      name: '雷鸣遗迹 · 霆渊封殿', shortName: '霆渊封殿',
      subtitle: '特殊封印圣殿 · 无野怪 · 霆渊魔狼镇守',
      bg: 'assets/scene_ruins_seal.png', ambient: 'spark',
      walkBounds: { minX: 12, maxX: 88, minY: 66, maxY: 94 },
      depthScale: { min: 0.80, max: 1.15 },
      fx: {
        lightning: [{ x: 26.0, y: 22.0 }, { x: 48.0, y: 22.0 }, { x: 85.0, y: 22.0 }, { x: 68.0, y: 50.0 }],
        glows: [
          { x: 18.5, y: 55.0, r: 58, color: 'rgba(116,184,255,0.44)' },
          { x: 68.0, y: 56.0, r: 84, color: 'rgba(192,148,255,0.34)' },
          { x: 55.5, y: 44.0, r: 28, color: 'rgba(164,210,255,0.38)' },
          { x: 63.8, y: 39.0, r: 26, color: 'rgba(164,210,255,0.36)' },
          { x: 73.8, y: 46.0, r: 28, color: 'rgba(164,210,255,0.38)' },
          { x: 81.5, y: 42.0, r: 26, color: 'rgba(164,210,255,0.36)' },
        ],
      },
      spawnPos: { x: 30, y: 78 },
      bossPos: { x: 68, y: 58 },
      portals: [
        { to: 'ruins_1', label: '← 影廊残柱', x: 20, y: 67, dir: 'left', entryPos: { x: 78, y: 68 } },
      ],
      wild: null,
    },

    // ===== 大地区 6：苍穹祭坛（特殊神兽封印殿，无野怪）=====
    altar_seal: {
      id: 'altar_seal', regionId: 'altar', kind: 'seal',
      name: '苍穹祭坛 · 星皇殿', shortName: '星皇殿',
      subtitle: '特殊神兽圣殿 · 无野怪 · 苍澜星皇【曜穹】',
      bg: 'assets/arena_altar.png', ambient: 'star',
      walkBounds: { minX: 13, maxX: 87, minY: 60, maxY: 91 },
      depthScale: { min: 0.76, max: 1.15 },
      fx: {
        sunbeams: { color: 'rgba(255,244,185,0.16)', x: 50, count: 4 },
        glows: [
          { x: 50.0, y: 58.0, r: 80, color: 'rgba(255,212,92,0.34)' },
          { x: 31.2, y: 15.0, r: 44, color: 'rgba(120,228,255,0.36)' },
          { x: 72.0, y: 19.0, r: 36, color: 'rgba(120,228,255,0.36)' },
        ],
      },
      spawnPos: { x: 50, y: 83 },
      bossPos: { x: 50, y: 64 },
      portals: [
        { to: 'hub_royal', label: '↓ 返回星皇王庭', x: 13, y: 79, dir: 'down', entryPos: { x: 50, y: 68 } },
      ],
      wild: null,
    },
  };

  function getScene(id) {
    return SCENES[id] || SCENES.hub_avenue;
  }
  function getRegion(id) {
    return REGIONS.find(r => r.id === id) || REGIONS[0];
  }

  // 道具表
  const ITEMS = {
    potion_s: { id: 'potion_s', name: '星露药剂', cat: 'heal', price: 45, healAmt: 65, icon: '瓶', desc: '回复出战星灵 65 点生命。' },
    potion_l: { id: 'potion_l', name: '圣泉精粹', cat: 'heal', price: 110, healPct: 0.7, icon: '露', desc: '回复出战星灵 70% 最大生命。' },
    pp_orb: { id: 'pp_orb', name: '灵能星瓶', cat: 'pp', price: 75, ppAmt: 6, icon: '晶', desc: '回复出战星灵全部技能 6 点 PP。' },
    revive: { id: 'revive', name: '复苏星羽', cat: 'revive', price: 160, icon: '羽', desc: '复活一只阵亡星灵并回复 50% 生命。' },
    ball_std: { id: 'ball_std', name: '星灵球', cat: 'ball', price: 60, rateMult: 1.0, icon: '球', desc: '基础捕捉球。降低野生星灵血量可大幅提高成功率。' },
    ball_adv: { id: 'ball_adv', name: '耀星捕捉球', cat: 'ball', price: 160, rateMult: 1.75, icon: '曜', desc: '高级捕捉球，捕捉概率提升至 1.75 倍！' },
    exp_fruit: { id: 'exp_fruit', name: '星能经验果', cat: 'grow', price: 90, expAmt: 380, icon: '果', desc: '在养成界面喂食，立即获得 380 经验。' },
    apt_stone: { id: 'apt_stone', name: '天赋星晶', cat: 'grow', price: 220, icon: '石', desc: '在养成界面重铸资质，保底提升至更高等级（最高 SS）。' },
    pot_drink: { id: 'pot_drink', name: '潜能甘酿', cat: 'grow', price: 180, potPts: 4, icon: '酿', desc: '在养成界面使用，为星灵增加 4 点可分配潜能点。' },
  };

  // 资质评级（单机爽感，轻松可提升）
  const APT_TIERS = [
    { rank: 'B', title: '稳健成长', mult: 0.94, color: '#6b7c93' },
    { rank: 'A', title: '卓尔不群', mult: 1.0, color: '#2ea8ff' },
    { rank: 'S', title: '锋芒毕露', mult: 1.07, color: '#9b59ff' },
    { rank: 'SS', title: '万众瞩目', mult: 1.14, color: '#f5a623' },
  ];

  function calcPower(sprite) {
    const st = calcStats(sprite);
    return Math.floor(st.hp * 2.1 + st.atk * 3.4 + st.def * 2.6 + st.spa * 3.4 + st.spd * 2.6 + st.spe * 3.0);
  }

  // 计算实际能力值
  function calcStats(sprite) {
    const sp = SPECIES[sprite.speciesId];
    const lv = sprite.lv;
    const apt = APT_TIERS.find(t => t.rank === sprite.aptitude) || APT_TIERS[1];
    const nat = NATURES.find(n => n.id === sprite.natureId) || NATURES[NATURES.length - 1];
    const pot = sprite.pot || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };

    const hp = Math.floor(((sp.base.hp * 2 * lv) / 100 + lv + 24) * apt.mult + (pot.hp || 0) * 6);
    const makeStat = key => {
      let val = ((sp.base[key] * 2 * lv) / 100 + 8) * apt.mult + (pot[key] || 0) * 2.2;
      if (nat.up === key) val *= 1.1;
      if (nat.down === key) val *= 0.9;
      return Math.max(8, Math.floor(val));
    };
    return {
      hp,
      atk: makeStat('atk'),
      def: makeStat('def'),
      spa: makeStat('spa'),
      spd: makeStat('spd'),
      spe: makeStat('spe'),
    };
  }

  function expForNext(lv) {
    return Math.floor(45 + lv * lv * 4.5 + lv * 16);
  }

  return {
    TYPES,
    TYPE_ORDER,
    TYPE_CHART,
    getEffectiveness,
    NATURES,
    TRAITS,
    SKILLS,
    SPECIES,
    REGIONS,
    SCENES,
    getScene,
    getRegion,
    ITEMS,
    APT_TIERS,
    calcStats,
    calcPower,
    expForNext,
  };
})();
