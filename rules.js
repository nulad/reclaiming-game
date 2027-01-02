// The Reclaiming: game rules. No drawing here, so the rules can run in Node for tests.
(function (root) {
  'use strict';

  const W = 20, H = 20;
  const CENTER = 10;
  const SURGE_EVERY = 10;
  const DEMON_CAP = 30;
  // The final siege: three waves of defenders rise from the Scar, WAVE_GAP turns apart. Every faction faces the same waves.
  const WAVES = [['fiend', 'fiend', 'fiend', 'fiend'], ['fiend', 'fiend', 'horror', 'horror'], ['horror', 'horror', 'horror', 'horror', 'prince']];
  const WAVE_GAP = 3;
  const REAWAKEN = 8;
  const MINE_DIG = 5; // corruption each Deep Mine digs out of the dump per turn
  const DUMP_CAP = 40; // a dump that reaches this much corruption is full, and the dwarves must mark a new one

  const FACTIONS = {
    dwarves: {
      name: 'Dwarves', home: 'stone', capital: 'hold', start: [2, 2], army: ['ironguard'],
      buildings: ['quarry', 'lumber', 'farm', 'lodge', 'mine', 'barracks_d'],
      blurb: 'Geomancers lift corrupted soil and pack it onto a dump that holds 40. When it fills, they mark another. Fastest cleaning, but every dump erupts on a countdown, sooner as it fills, releasing demons made of the pile, so each eruption drains it until it is spent. Crystals are mined out of the dump itself.',
    },
    humans: {
      name: 'Humans', home: 'food', capital: 'keep', start: [2, 17], army: ['spearman'],
      buildings: ['quarry', 'lumber', 'farm', 'chapel', 'tower', 'barracks_h'],
      blurb: 'Priests cleanse corruption in 3 turns, or 2 on the open Scar with a linked Chapel. Spend crystals to renew holy ground where troops hit harder and demons burn.',
    },
    elves: {
      name: 'Elves', home: 'wood', capital: 'grove', start: [13, 19], army: ['warden'],
      buildings: ['quarry', 'lumber', 'farm', 'circle', 'moonwell', 'thornheart'],
      blurb: 'Every river and lake is yours to build on. Chain Moonwells inland to grow trees. Each tile a tree fully cleanses yields one crystal fruit. Wardens shoot from afar, but their arrows deal half damage to Horrors. Wake an elder as a Treant to fight up close. A tree that walks is lost to the forest for good.',
    },
    // No fixed start: they rise in the north-east, wherever a map puts stone and wood within reach. See undeadStart.
    undead: {
      name: 'Undead', home: 'stone', capital: 'athenaeum', army: ['skeleton'], onCorruption: true,
      buildings: ['quarry', 'lumber', 'ossuary', 'scriptorium', 'spire'],
      blurb: 'Scholars who studied the corruption, died of it and kept working. They build on corrupted land, so demons can rise between their walls. Skeletons rise out of corruption and carry it with them, which cleans the land. Lay one to rest and its corruption becomes crystal. Let one fall and it all spills back. The dead need no food.',
    },
  };

  const RESOURCES = ['c', 'stone', 'wood', 'food'];
  // cost and prod use the keys above: c = crystals.
  const BUILDINGS = {
    quarry: { name: 'Quarry', hp: 10, prod: { stone: 2 }, reserve: 24, cost: { wood: 3 }, req: 'mountain', desc: '+2 stone a turn until its 24 stone run out, then it collapses. Must stand on a mountain.' },
    lumber: { name: 'Lumber Camp', hp: 10, prod: { wood: 2 }, reserve: 24, cost: { stone: 2, wood: 1 }, req: 'forest', desc: '+2 wood a turn until its 24 wood run out, then it collapses. Must stand in a forest.' },
    farm: { name: 'Farm', hp: 10, prod: { food: 4 }, reserve: 48, cost: { stone: 1, wood: 2 }, req: 'plains', desc: '+4 food a turn until its 48 food run out, then it collapses. Must stand on plains.' },

    hold: { name: 'Mountain Hold', hp: 30, prod: { stone: 2, wood: 1, food: 1 }, capital: true, attack: { atk: 2, range: 2 }, desc: 'Your capital. +2 stone, +1 wood and +1 food a turn. Shoots a demon within 2 tiles. If it falls, you lose.' },
    lodge: { name: 'Geomancer Lodge', hp: 12, cost: { c: 6, stone: 4, wood: 2 }, lifts: 4, recruits: ['golem'], desc: 'Lifts up to 4 corruption a turn from tiles within 3, onto your open dump. Carves the Rune Golem.' },
    mine: { name: 'Deep Mine', hp: 12, cost: { c: 4, stone: 2, wood: 4 }, req: 'dump', desc: 'Digs 5 corruption per turn from the fullest adjacent dump for 1–10 crystals. Mining reduces random spawns but cannot weaken the next eruption.' },
    barracks_d: { name: 'Barracks', hp: 14, cost: { c: 5, stone: 3, wood: 2 }, recruits: ['ironguard', 'thunderer'], desc: 'Trains Ironguard and Thunderers.' },

    keep: { name: 'Keep', hp: 30, prod: { stone: 1, wood: 1, food: 2 }, capital: true, attack: { atk: 2, range: 2 }, desc: 'Your capital. +2 food, +1 stone and +1 wood a turn. Shoots a demon within 2 tiles. If it falls, you lose.' },
    chapel: { name: 'Chapel', hp: 12, cost: { c: 6, stone: 4, wood: 2 }, recruits: ['paladin'], desc: 'Cleanse or renew blessings within 3 tiles. Link within 4 tiles of the Keep or another linked Chapel to recruit a Paladin and hold 2-turn rituals on the open Scar. Scar defenders hunt Chapels. If one falls, holy ground within 3 tiles turns corrupted and 2 Horrors climb out.' },
    tower: { name: 'Watchtower', hp: 15, cost: { c: 4, stone: 3, wood: 1 }, attack: { atk: 2, range: 2 }, desc: 'Shoots a demon within 2 tiles every turn.' },
    barracks_h: { name: 'Barracks', hp: 14, cost: { c: 5, stone: 2, wood: 3 }, recruits: ['spearman', 'archer'], desc: 'Trains Spearmen and Archers.' },

    grove: { name: 'Grove Hall', hp: 30, prod: { stone: 1, wood: 2, food: 1 }, capital: true, attack: { atk: 2, range: 2 }, desc: 'Your capital. +2 wood, +1 stone and +1 food a turn. Shoots a demon within 2 tiles. If it falls, you lose.' },
    circle: { name: 'Waking Circle', hp: 14, cost: { c: 5, stone: 1, wood: 4 }, wakes: 1, recruits: ['warden'], desc: 'Wakes one elder tree a turn, within 4 tiles, as a Treant, for 20 crystals. It never takes root again. Trains Wardens, whose arrows deal half damage to Horrors.' },
    moonwell: { name: 'Moonwell', hp: 12, cost: { c: 5, stone: 3, wood: 2 }, req: 'roots', heals: 2, reach: 3, desc: 'Build on or beside fresh water, or within 3 tiles of a linked well. Waters adjacent saplings. Within 3 tiles, absorbs up to 2 corruption damage and puts out fires on troops. Treants heal for unused protection. Wells do not stack.' },
    thornheart: { name: 'Thornheart', hp: 16, cost: { c: 6, wood: 5, stone: 2 }, req: 'tree', attack: { atk: 1, range: 2, entangle: true }, desc: 'Build on land beside a grown tree. Strikes one demon within 2 tiles for 1 damage and stops movement for one turn. Demons can still fight and resist all Thornhearts next turn. Vulnerable to Horror fire.' },

    athenaeum: { name: 'Athenaeum', hp: 30, prod: { stone: 2, wood: 2 }, capital: true, attack: { atk: 2, range: 2 }, desc: 'Your capital. +2 stone and +2 wood a turn. Shoots a demon within 2 tiles. If it falls, you lose.' },
    ossuary: { name: 'Ossuary', hp: 12, cost: { c: 8, stone: 4, wood: 2 }, raises: 2, desc: 'Raises up to 2 Skeletons per turn for free from corrupted tiles within 3 tiles. Each takes all the corruption from its tile. Each Ossuary commands 4 Skeletons, enough to fuse a Bone Colossus.' },
    scriptorium: { name: 'Scriptorium', hp: 12, cost: { c: 4, stone: 2, wood: 4 }, rests: 1, recruits: ['lich'], desc: 'Lays one skeleton a turn to rest, within 2 tiles, and turns the corruption it carries into crystals. Trains Liches.' },
    spire: { name: 'Bone Spire', hp: 15, cost: { c: 4, stone: 3, wood: 1 }, attack: { atk: 2, range: 2 }, desc: 'Shoots a demon within 2 tiles every turn.' },
  };

  const UNITS = {
    skeleton: { name: 'Skeleton', hp: 5, atk: 2, range: 1 }, // raised, never trained; see SKELETON
    lich: { name: 'Lich', hp: 6, atk: 3, range: 2, cost: { c: 3, wood: 1 } },
    ironguard: { name: 'Ironguard', hp: 12, atk: 2, range: 1, cost: { c: 1, food: 4 } },
    thunderer: { name: 'Thunderer', hp: 7, atk: 3, range: 2, cost: { c: 2, food: 2, wood: 1 } },
    spearman: { name: 'Spearman', hp: 12, atk: 2, range: 1, cost: { c: 1, food: 4 } },
    archer: { name: 'Archer', hp: 6, atk: 2, range: 2, cost: { c: 2, food: 2, wood: 1 } },
    warden: { name: 'Warden', hp: 3, atk: 3, range: 2, cost: { c: 3, food: 2, wood: 1 } },
    treant: { name: 'Treant', hp: 24, atk: 5, range: 1, move: 1 }, // woken from an elder tree, never trained
  };

  // One great unit per faction, and only one at a time. Elves have no limit on Treants: each costs them an elder tree.
  Object.assign(UNITS, {
    golem: { name: 'Rune Golem', hp: 36, atk: 4, range: 1, move: 1, great: true, noHeal: true, cost: { c: 8, stone: 30 } }, // shields buildings from eruptions
    paladin: { name: 'Paladin', hp: 36, atk: 2, range: 1, great: true, holyAtk: 7, cost: { c: 20, food: 10 } }, // sworn to one Chapel (unit.chapelId); without it, no holy bonus
    colossus: { name: 'Bone Colossus', hp: 8, atk: 7, range: 1, great: true }, // fused from Skeletons; carries all their corruption
  });
  // Troops earn one step up, never buy it. A Skeleton that carries SKELETON.knightAt corruption is a Bone Knight without changing type.
  Object.assign(UNITS, {
    templar: { name: 'Templar', hp: 18, atk: 3, range: 1 },
    runeguard: { name: 'Runeguard', hp: 22, atk: 4, range: 1, blastproof: true },
    moonwarden: { name: 'Moonwarden', hp: 5, atk: 3, range: 3 },
  });
  const RANKS = {
    spearman: { to: 'templar', need: 1 }, // demons slain from holy ground
    ironguard: { to: 'runeguard', need: 1, strength: 2, restores: true }, // eruptions survived beside a dump of this strength or more; the runes drink in the blast and heal him
    warden: { to: 'moonwarden', need: 3 }, // turns within a Moonwell's reach, plus a personal kill
  };

  const PRESS = { each: 1, max: 2 }; // extra damage for each ordered blow a demon already took this turn
  const COLOSSUS = { skeletons: 4, reach: 2, ossuary: 3 };

  const DEMONS = {
    imp: { name: 'Imp', hp: 4, atk: 1, shards: 1 },
    fiend: { name: 'Fiend', hp: 15, atk: 3, shards: 2 },
    horror: { name: 'Horror', hp: 22, atk: 6, shards: 4, counterRange: 2 },
    prince: { name: 'Demon Prince', hp: 50, atk: 8, shards: 20, counterRange: 3 }, // rises only in the last siege wave
  };

  const TREE = { cost: { wood: 2 }, hp: [0, 4, 8, 14], grow: [0, 4, 9], seedEvery: 4 }; // stage 2 at age 4, stage 3 at age 9; elders seed every 4 turns
  // Each turn a Horror sets the nearest tree in reach alight. It burns until it dies, and each turn the fire may jump to
  // every tree touching it. Trees by water never burn.
  // A Horror's blow also lights a Treant. It burns, and can light trees it touches, until it nears a Moonwell or water.
  const FIRE = { reach: 2, damage: 5, spread: 0.15, treant: 5, scorchTurns: 2 };
  const TREANT = { reach: 4, cost: { c: 20 } }; // how far a Waking Circle reaches, and the harvest it takes to wake a tree
  const RITUAL = { turns: 3, hp: 10, cost: { food: 2 } };
  const CONSECRATION = { cost: { c: 4 } };
  const HOLY = { turns: 6, link: 4, atk: 2, burn: 1 };
  // When demons destroy a Chapel, the holy ground within `reach` tiles turns corrupted and Horrors climb out of the ruins.
  const DESECRATION = { reach: 3, corruption: 3, horrors: 2 };

  // A skeleton takes a tile's corruption with it (unit.carry), and the more it carries the stronger it is.
  // Laid to rest, that corruption becomes crystals. If it falls, all of it spills back onto the land.
  // Each Ossuary commands `command` skeletons, so a full army must lay some to rest before it can clean more.
  // Building on corruption stirs it: tiles within 3 of an undead building spawn demons `stir` times as often.
  const SKELETON = { reach: 3, rest: 2, hpEach: 1, strongAt: 3, startCarry: 2, command: 4, stir: 3, knightAt: 5, armour: 2 };
  const XP = [0, 6, 14];
  const level = u => u.xp >= XP[2] ? 3 : u.xp >= XP[1] ? 2 : 1;
  const maxHp = u => UNITS[u.type].hp + (u.carry || 0) * SKELETON.hpEach + (level(u) >= 2 ? 2 : 0);
  // Damage where the unit stands. A Paladin's holy bonus is his own, and he loses it with his Chapel.
  function attackOf(s, u) {
    const holy = tile(s, u.x, u.y).h > 0 ? (u.type === 'paladin' ? (isSworn(s, u) ? UNITS.paladin.holyAtk : 0) : HOLY.atk) : 0;
    return UNITS[u.type].atk + (u.type === 'skeleton' && u.carry >= SKELETON.strongAt ? 1 : 0) + holy + (level(u) === 3 ? 1 : 0) + (u.souls || 0);
  }
  const isKnight = u => u.type === 'skeleton' && u.carry >= SKELETON.knightAt;
  const unitName = u => isKnight(u) ? 'Bone Knight' : UNITS[u.type].name;
  const isSworn = (s, u) => s.buildings.some(b => b.id === u.chapelId);

  // ---------- helpers ----------
  const dist = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
  const inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const idx = (x, y) => y * W + x;
  const isScar = (x, y) => Math.abs(x - CENTER) <= 1 && Math.abs(y - CENTER) <= 1;
  // The Scar itself can't be cleaned until the siege's defenders are broken.
  const scarGuarded = (s, x, y) => isScar(x, y) && s.siege.state !== 'broken';

  function rand(s) { // mulberry32 on state.seed
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function hashNoise(x, y, k = 0) {
    let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (((h ^ (h >>> 16)) >>> 0) % 1000) / 1000 - 0.5;
  }

  // Map 0, the handmade map. Each start keeps its home terrain. The other two lie 4 or 5 tiles out on the way to the Scar,
  // past the corruption, so every faction has to expand to reach them.
  const FOREST = new Set(['5,7', '6,6', '7,5', '0,12', '1,12', '3,12', '4,12',
    '8,15', '9,15', '8,16', '9,16', '12,3', '13,3', '12,4', '17,5', '18,5', '18,6']);
  const HILLS = new Set(['5,13', '6,13', '11,14', '12,14']);
  function terrainAt(x, y) {
    if ((x - 16) ** 2 + (y - 17) ** 2 <= 4.5) return 'water'; // the lake
    if (x === 16 && y <= 14 && y !== 4 && y !== 9) return 'water'; // the river, with two fords
    if (FOREST.has(x + ',' + y)) return 'forest';
    if (HILLS.has(x + ',' + y)) return 'mountain';
    if (x <= 6 && y <= 6 && x + y <= 9) return 'mountain';
    if ((x === 7 || x === 8) && (y === 2 || y === 3)) return 'mountain';
    if (x >= 3 && x <= 5 && (y === 9 || y === 10)) return 'mountain';
    return 'plains';
  }

  // ---------- random maps ----------
  // A map number builds the same map every time. The frame is fixed: the Scar in the center, each start in its home
  // terrain, and the terrains each faction lacks placed 4 to 6 tiles out on its side facing the Scar. Rivers, the lake,
  // the highlands, the patches and the corruption all vary.
  const HOME = { dwarves: 'mountain', humans: 'plains', elves: 'plains' };
  const NEEDS = { dwarves: ['forest', 'plains'], humans: ['mountain', 'forest'], elves: ['mountain', 'forest'] };
  const START_KEYS = ['dwarves', 'humans', 'elves'];
  function generateMap(mapSeed) {
    const r = { seed: (mapSeed * 7919 + 104729) | 0 };
    const rnd = () => rand(r), ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const starts = START_KEYS.map(k => FACTIONS[k].start);
    const nearStart = (x, y, d) => starts.some(([sx, sy]) => dist(x, y, sx, sy) <= d);
    for (let attempt = 0; attempt < 50; attempt++) {
      const t = new Array(W * H).fill('plains');
      const locked = new Set();
      // dwarf highlands: a ragged mountain mass in the top-left corner
      const reach = 8 + rnd() * 3;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        if (x + y + hashNoise(x, y, mapSeed) * 3 <= reach && dist(x, y, CENTER, CENTER) >= 4) t[idx(x, y)] = 'mountain';
      }
      // the lake near the elf start, and a river that winds from the north edge into it
      const lx = ri(15, 17), ly = ri(16, 18), lr = 3.5 + rnd() * 1.5;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - lx) ** 2 + (y - ly) ** 2 <= lr) t[idx(x, y)] = 'water';
      const f1 = ri(2, 6), f2 = ri(f1 + 3, Math.max(f1 + 3, ly - 5));
      let rx = ri(15, 17);
      for (let y = 0; y < ly; y++) {
        const prev = rx;
        if (rnd() < 0.3) rx = Math.max(14, Math.min(18, rx + (rnd() < 0.5 ? -1 : 1)));
        if (y === f1 || y === f2) continue;
        t[idx(rx, y)] = 'water';
        if (prev !== rx) t[idx(prev, y)] = 'water';
      }
      // starts keep their home terrain
      for (const k of START_KEYS) {
        const [sx, sy] = FACTIONS[k].start;
        for (let y = sy - 3; y <= sy + 3; y++) for (let x = sx - 3; x <= sx + 3; x++) {
          if (!inMap(x, y) || (k === 'elves' && t[idx(x, y)] === 'water')) continue;
          t[idx(x, y)] = HOME[k];
        }
      }
      const [ex, ey] = FACTIONS.elves.start;
      let elfOk = true, elfWater = false;
      for (let y = ey - 3; y <= ey + 3; y++) for (let x = ex - 3; x <= ex + 3; x++) {
        if (!inMap(x, y) || t[idx(x, y)] !== 'water') continue;
        if (dist(x, y, ex, ey) <= 1) elfOk = false; else elfWater = true;
      }
      if (!elfOk || !elfWater) continue;
      // enough shoreline in the elf start to plant on
      let shore = 0;
      for (let y = ey - 3; y <= ey + 3; y++) for (let x = ex - 3; x <= ex + 3; x++) {
        if (!inMap(x, y) || t[idx(x, y)] === 'water' || dist(x, y, ex, ey) < 1) continue;
        let wet = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inMap(x + dx, y + dy) && t[idx(x + dx, y + dy)] === 'water') wet = true;
        if (wet) shore++;
      }
      if (shore < 5) continue;
      // a patch of each missing terrain, 4 to 6 tiles out, on the side of the start that faces the Scar
      const patchOk = (x, y) => inMap(x, y) && t[idx(x, y)] !== 'water' && !locked.has(idx(x, y)) &&
        dist(x, y, CENTER, CENTER) >= 4 && !nearStart(x, y, 3);
      const grow = (cx, cy, kind, size, ok) => {
        const cells = [[cx, cy]];
        for (let tries = 0; cells.length < size && tries < 40; tries++) {
          const [bx, by] = cells[Math.floor(rnd() * cells.length)];
          const nx = bx + ri(-1, 1), ny = by + ri(-1, 1);
          if (ok(nx, ny) && !cells.some(([a, b]) => a === nx && b === ny)) cells.push([nx, ny]);
        }
        cells.forEach(([x, y]) => { t[idx(x, y)] = kind; locked.add(idx(x, y)); });
      };
      let needsOk = true;
      for (const k of START_KEYS) {
        const [sx, sy] = FACTIONS[k].start;
        for (const kind of NEEDS[k]) {
          let placed = false;
          for (let tries = 0; tries < 300 && !placed; tries++) {
            const cx = ri(0, W - 1), cy = ri(0, H - 1), d = dist(cx, cy, sx, sy);
            if (d < 4 || d > 6 || !patchOk(cx, cy)) continue;
            if (dist(cx, cy, CENTER, CENTER) >= dist(sx, sy, CENTER, CENTER) - 1) continue;
            const ok = (x, y) => patchOk(x, y) && dist(x, y, sx, sy) >= 4 && dist(x, y, sx, sy) <= 7;
            grow(cx, cy, kind, ri(2, 4), ok);
            placed = true;
          }
          if (!placed) needsOk = false;
        }
      }
      if (!needsOk) continue;
      // a few more forests and hills scattered elsewhere
      for (let n = ri(4, 7); n > 0; n--) {
        for (let tries = 0; tries < 100; tries++) {
          const cx = ri(0, W - 1), cy = ri(0, H - 1);
          if (!patchOk(cx, cy)) continue;
          grow(cx, cy, rnd() < 0.6 ? 'forest' : 'mountain', ri(2, 4), patchOk);
          break;
        }
      }
      return t;
    }
    return null;
  }

  // Map numbers from 1 to 200 where the computer player won at least 3 of 4 games with every faction.
  // A new game deals one of these; any other number still builds a map, just an untested one.
  const MAPS = [
    1, 2, 4, 6, 8, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 22, 23, 24, 25, 26, 28, 30, 31, 32,
    33, 35, 37, 39, 40, 41, 42, 43, 45, 46, 47, 48, 49, 51, 52, 54, 55, 56, 57, 58, 60, 61, 62, 63,
    64, 65, 66, 67, 69, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 86, 87, 88, 89, 90,
    91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114,
    116, 117, 118, 119, 120, 121, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140,
    142, 143, 145, 146, 147, 148, 149, 150, 151, 152, 154, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168,
    169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 192, 193,
    194, 196, 197, 198, 199
  ];

  // The undead need no clean ground, so maps hold no place for them. They rise in the north-east at the spot 7 or more
  // tiles from the Scar, with a way there on foot, where the nearest mountain and forest are both closest to 4 tiles away.
  function undeadStart(terrain) {
    const walk = new Set([idx(CENTER, CENTER)]);
    for (const i of walk) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = i % W + dx, y = Math.floor(i / W) + dy;
      if (inMap(x, y) && terrain[idx(x, y)] !== 'water') walk.add(idx(x, y));
    }
    const nearest = (x, y, kind) => Math.min(...terrain.map((t, i) => t === kind && walk.has(i) ? dist(x, y, i % W, Math.floor(i / W)) : 99));
    let best = null, bestScore = Infinity;
    for (let y = 1; y <= 6; y++) for (let x = 11; x <= 18; x++) {
      if (dist(x, y, CENTER, CENTER) < 7 || terrain[idx(x, y)] !== 'plains' || !walk.has(idx(x, y))) continue;
      const m = nearest(x, y, 'mountain'), f = nearest(x, y, 'forest'), score = Math.abs(m - 4) + Math.abs(f - 4);
      if (score < bestScore) { best = [x, y]; bestScore = score; }
    }
    return best;
  }

  // ---------- fog of war ----------
  // You see 3 tiles around buildings, 2 around troops and rituals, and 1 around trees. The waters speak to elves, so they
  // always see every river and lake, and the banks beside them. Land you have seen stays on the map as you last saw it. The Scar is always visible.
  function visibility(s) {
    const vis = new Uint8Array(W * H);
    const mark = (cx, cy, r) => {
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (inMap(x, y)) vis[idx(x, y)] = 1;
    };
    s.buildings.forEach(b => mark(b.x, b.y, 3));
    s.units.forEach(u => mark(u.x, u.y, 2));
    s.rituals.forEach(r => mark(r.x, r.y, 2));
    s.trees.forEach(t => mark(t.x, t.y, 1));
    s.dumps.forEach(d => mark(d.x, d.y, 1));
    if (s.faction === 'elves') for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tile(s, x, y).t === 'water') mark(x, y, 1);
    for (let y = CENTER - 1; y <= CENTER + 1; y++) for (let x = CENTER - 1; x <= CENTER + 1; x++) vis[idx(x, y)] = 1;
    return vis;
  }
  // Updates what you have seen and remembers each tile's corruption as you last saw it. Returns the visible tiles.
  function reveal(s) {
    const vis = visibility(s);
    for (let i = 0; i < W * H; i++) if (vis[i]) { s.seen[i] = 1; s.mem[i] = s.tiles[i].c; }
    return vis;
  }

  function newGame(faction, seed, mapSeed = 0) {
    const f = FACTIONS[faction];
    const s = {
      faction, turn: 1, seed: seed == null ? (Date.now() | 0) : seed, map: mapSeed,
      tiles: [], buildings: [], units: [], demons: [], trees: [], rituals: [],
      siege: { state: 'dormant', wave: 0, next: 0 },
      dumps: [], res: { c: 15, stone: 4, wood: 4, food: 4 }, log: [], over: null, nextId: 1,
      seen: new Uint8Array(W * H), mem: new Uint8Array(W * H),
    };
    const generated = mapSeed ? generateMap(mapSeed) : null;
    const terrain = generated || Array.from({ length: W * H }, (_, i) => terrainAt(i % W, Math.floor(i / W)));
    const start = f.start || undeadStart(terrain);
    if (faction === 'undead') s.res.food = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = terrain[idx(x, y)];
      let c = 0;
      if (t !== 'water') {
        const d = Math.hypot(x - CENTER, y - CENTER);
        c = Math.round(4.6 - (d - 1.5) / 2.2 + hashNoise(x, y, mapSeed));
        c = Math.max(1, Math.min(4, c));
        if (isScar(x, y)) c = 5;
        if (!f.onCorruption && dist(x, y, start[0], start[1]) <= 3) c = 0;
      }
      s.tiles.push({ t, c, h: 0 });
    }
    addBuilding(s, f.capital, start[0], start[1]);
    for (const type of f.army) {
      const [ux, uy] = freeNeighbor(s, start[0], start[1]);
      const u = { id: s.nextId++, type, x: ux, y: uy, moved: false };
      if (type === 'skeleton') u.carry = SKELETON.startCarry;
      u.hp = maxHp(u);
      s.units.push(u);
    }
    say(s, `${mapSeed ? `Map ${mapSeed}` : 'The handmade map'}. The Demon Lord is dead. Reclaim the land and cleanse the Scar at its heart.`);
    reveal(s);
    return s;
  }

  // `alert` is [icon, short label, x, y] for losses the player should be able to jump to.
  function say(s, msg, tone, alert) { s.log.push({ turn: s.turn, msg, tone: tone || '', ...(alert && { alert }) }); if (s.log.length > 60) s.log.shift(); }
  function tile(s, x, y) { return s.tiles[idx(x, y)]; }
  function capital(s) { return s.buildings.find(b => BUILDINGS[b.type].capital); }

  function addBuilding(s, type, x, y) {
    const b = { id: s.nextId++, type, x, y, hp: BUILDINGS[type].hp, used: 0 };
    if (BUILDINGS[type].reserve) b.left = BUILDINGS[type].reserve;
    s.buildings.push(b);
    return b;
  }

  function entityAt(s, x, y) {
    return s.buildings.find(e => e.x === x && e.y === y) ||
      s.units.find(e => e.x === x && e.y === y) ||
      s.trees.find(e => e.x === x && e.y === y) ||
      s.rituals.find(e => e.x === x && e.y === y) ||
      s.demons.find(e => e.x === x && e.y === y) || null;
  }
  function blocked(s, x, y) {
    return !inMap(x, y) || tile(s, x, y).t === 'water' || !!entityAt(s, x, y) || isDump(s, x, y);
  }
  // Troops can share a tile with a tree, so a grown forest never walls in your own army.
  function troopFree(s, x, y) {
    return inMap(x, y) && tile(s, x, y).t !== 'water' && !isDump(s, x, y) &&
      ![s.buildings, s.units, s.rituals, s.demons].some(list => list.some(e => e.x === x && e.y === y));
  }
  function touchesWater(s, x, y) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && inMap(x + dx, y + dy) && tile(s, x + dx, y + dy).t === 'water') return true;
    }
    return false;
  }
  function canBurn(s, t) { return !t.fire && (t.type === 'thornheart' || !touchesWater(s, t.x, t.y)); }
  function nearMoonwell(s, u) {
    return s.buildings.some(b => b.type === 'moonwell' && b.hp > 0 && dist(b.x, b.y, u.x, u.y) <= BUILDINGS.moonwell.reach);
  }
  // Wells absorb corruption first. Only Treants can use the remainder to heal.
  function groundHealth(s, u) {
    if (s.faction === 'undead' || u.type === 'golem') return 0;
    if (s.faction === 'humans' && s.rituals.some(r => r.hp > 0 && dist(r.x, r.y, u.x, u.y) <= 1)) return 0;
    const c = tile(s, u.x, u.y).c;
    const damage = c >= 3 ? 2 : c ? 1 : 0;
    if (s.faction !== 'elves' || !nearMoonwell(s, u)) return -damage;
    const net = BUILDINGS.moonwell.heals - damage;
    return u.type === 'treant' ? net : Math.min(0, net);
  }
  function douse(s, u) {
    if (!(u.fire || u.scorch) || !(nearMoonwell(s, u) || touchesWater(s, u.x, u.y))) return;
    delete u.fire; delete u.scorch;
    say(s, `The ${unitName(u)} at ${u.x + 1},${u.y + 1} is no longer burning.`, 'good');
  }
  function linkedWells(s) {
    const wells = s.buildings.filter(b => b.type === 'moonwell' && b.hp > 0);
    const linked = new Set(wells.filter(w => tile(s, w.x, w.y).t === 'water' || touchesWater(s, w.x, w.y)));
    for (const w of linked) for (const other of wells) {
      if (dist(w.x, w.y, other.x, other.y) <= BUILDINGS.moonwell.reach) linked.add(other);
    }
    return [...linked];
  }
  function watered(s, x, y, reach = 1) {
    return tile(s, x, y).t === 'water' || touchesWater(s, x, y) || linkedWells(s).some(w => dist(w.x, w.y, x, y) <= reach);
  }
  function dumpAt(s, x, y) { return s.dumps.find(d => d.x === x && d.y === y) || null; }
  function isDump(s, x, y) { return !!dumpAt(s, x, y); }
  // The newest dump takes lifted soil until it is full; older dumps only erupt until they are spent.
  function openDump(s) { const d = s.dumps[s.dumps.length - 1]; return d && !d.full ? d : null; }
  // The fuller a dump, the sooner it erupts again.
  function eruptEvery(d) { return Math.max(3, 7 - dumpStrength(d)); }
  const DELVE = [
    { min: 0, crystals: 0, damage: 0, wave: [] },
    { min: 1, crystals: 1, damage: 6, wave: ['imp'] },
    { min: 11, crystals: 2, damage: 7, wave: ['imp', 'imp'] },
    { min: 21, crystals: 4, damage: 8, wave: ['fiend', 'fiend'] },
    { min: 31, crystals: 7, damage: 8, wave: ['horror', 'horror', 'fiend', 'fiend'] },
    { min: 40, crystals: 10, damage: 10, wave: ['horror', 'horror', 'horror', 'horror', 'fiend', 'fiend'] },
  ];
  function delveTier(pile) { return DELVE.findLastIndex(t => pile >= t.min); }
  function dumpStrength(d) { return d ? delveTier(d.peak) : 0; }
  // Mines work in build order. Forecast on copies so the lens sees the same post-mining pile.
  function mineDumps(s, dumps) {
    let crystals = 0;
    for (const m of s.buildings.filter(b => b.type === 'mine')) {
      const d = dumps.filter(d => d.pile > 0 && dist(m.x, m.y, d.x, d.y) <= 1).sort((a, b) => b.pile - a.pile)[0];
      if (!d) continue;
      crystals += DELVE[delveTier(d.pile)].crystals;
      d.pile = Math.max(0, d.pile - MINE_DIG);
    }
    return crystals;
  }
  // A full dump that runs empty is gone, and its tile is clean land again.
  function clearSpent(s) {
    for (const d of s.dumps.filter(d => d.full && !d.peak)) {
      tile(s, d.x, d.y).c = 0;
      say(s, `The dump at ${d.x + 1},${d.y + 1} is spent. Its tile is clean land again.`, 'good');
    }
    s.dumps = s.dumps.filter(d => !(d.full && !d.peak));
  }

  function territory(s) {
    const set = new Set();
    const mark = (cx, cy, r) => {
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (inMap(x, y)) set.add(idx(x, y));
    };
    s.buildings.forEach(b => mark(b.x, b.y, BUILDINGS[b.type].capital ? 3 : 2));
    s.trees.forEach(t => mark(t.x, t.y, 1));
    if (s.faction === 'elves') s.tiles.forEach((t, i) => { if (t.t === 'water') set.add(i); });
    return set;
  }

  const RES_NAME = { c: 'crystal', stone: 'stone', wood: 'wood', food: 'food' };
  const amount = (k, n) => `${n} ${RES_NAME[k]}${k === 'c' && n !== 1 ? 's' : ''}`;
  function pay(s, cost) {
    if (shortOf(s, cost)) return false;
    for (const k in cost) s.res[k] -= cost[k];
    return true;
  }
  function costText(s, cost) {
    return RESOURCES.filter(k => cost[k]).map(k => amount(k, cost[k])).join(', ') || 'free';
  }
  function shortOf(s, cost) {
    const need = RESOURCES.filter(k => (cost[k] || 0) > s.res[k]).map(k => amount(k, cost[k] - s.res[k]));
    return need.length ? `Needs ${need.join(' and ')} more` : null;
  }

  // ---------- building ----------
  function buildProblem(s, type, x, y) {
    const def = BUILDINGS[type];
    if (!FACTIONS[s.faction].buildings.includes(type)) return 'Not your faction\'s building';
    if (!inMap(x, y)) return 'Off the map';
    const t = tile(s, x, y);
    if (t.t === 'water' && s.faction !== 'elves') return 'Cannot build on water';
    if (isScar(x, y)) return 'Nothing can be built on the Scar';
    if (t.c > 0 && !FACTIONS[s.faction].onCorruption) return 'Only clean land can be built on';
    if (isDump(s, x, y)) return 'That is the dump';
    if (entityAt(s, x, y)) return 'The tile is taken';
    if (def.req === 'roots') {
      if (!watered(s, x, y, def.reach)) return 'Must touch fresh water or be within 3 tiles of a linked Moonwell';
    } else if (!territory(s).has(idx(x, y))) return 'Too far from your land';
    if (def.req === 'mountain' && t.t !== 'mountain') return 'Must stand on a mountain';
    if (def.req === 'plains' && t.t !== 'plains') return 'Must stand on plains';
    if (def.req === 'forest' && t.t !== 'forest') return 'Must stand in a forest';
    if (def.req === 'tree' && (t.t === 'water' || !s.trees.some(tree => tree.stage >= 2 && dist(tree.x, tree.y, x, y) === 1))) return 'Must stand on land beside a grown tree';
    if (def.req === 'dump' && !s.dumps.some(d => dist(x, y, d.x, d.y) <= 1)) return s.dumps.length ? 'Must touch a dump' : 'Choose a dump first';
    return shortOf(s, def.cost);
  }
  function build(s, type, x, y) {
    const p = buildProblem(s, type, x, y);
    if (p) return { ok: false, msg: p };
    pay(s, BUILDINGS[type].cost);
    addBuilding(s, type, x, y);
    if (type === 'moonwell') s.units.forEach(u => douse(s, u));
    say(s, `Built a ${BUILDINGS[type].name}.`);
    return { ok: true };
  }

  // What a building would do on this tile, before you pay for it. The faction's own rules pick the tiles it could work on,
  // asked as if it were the only building of its kind, with no costs and nobody standing in the way.
  function preview(s, type, x, y) {
    const def = BUILDINGS[type], b = { id: -1, type, x, y, hp: def.hp, used: 0 };
    const [reach, problem] = {
      lodge: [3, liftProblem], chapel: [3, ritualProblem], circle: [TREANT.reach, wakeProblem],
      ossuary: [SKELETON.reach, raiseProblem], scriptorium: [SKELETON.rest, restProblem],
    }[type] || [def.attack ? def.attack.range : def.reach || 0];
    const alone = problem && { ...s, res: { c: 99, stone: 99, wood: 99, food: 99 }, demons: [], dumps: [...s.dumps, { x: -1, y: -1, pile: 0 }],
      units: type === 'scriptorium' ? s.units.map(u => ({ ...u, struck: false })) : [],
      buildings: [...s.buildings.map(e => e.type === type ? { ...e, type: 'other' } : e), b] };
    const after = { ...s, buildings: [...s.buildings, b] }, before = territory(s), anchors = [...s.buildings, ...s.trees];
    const works = [], stirred = [];
    for (let ty = y - 4; ty <= y + 4; ty++) for (let tx = x - 4; tx <= x + 4; tx++) {
      if (!inMap(tx, ty)) continue;
      if (problem && dist(x, y, tx, ty) <= reach && !problem(alone, tx, ty)) works.push([tx, ty]);
      const risk = riseRisk(after, tx, ty, [b]);
      if (risk && risk.chance > (riseRisk(s, tx, ty, anchors)?.chance || 0)) stirred.push([tx, ty, risk.type]);
    }
    const out = { reach, works, stirred, land: [...territory(after)].filter(i => !before.has(i)).map(i => [i % W, Math.floor(i / W)]),
      wakesScar: s.siege.state === 'dormant' && dist(x, y, CENTER, CENTER) <= 3, blast: s.dumps.some(d => dist(x, y, d.x, d.y) <= 1) };
    if (type === 'mine') out.crystals = income(after).c - income(s).c;
    if (type === 'chapel') {
      const links = chapelLinks(after), had = chapelLinks(s);
      out.link = links.get(b) || null;
      out.rejoined = [...links.keys()].filter(c => c !== b && !had.has(c));
    }
    return out;
  }

  // ---------- recruiting ----------
  function freeNeighbor(s, x, y, free = blocked) {
    for (let r = 1; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (free === blocked ? !blocked(s, x + dx, y + dy) : free(s, x + dx, y + dy)) return [x + dx, y + dy];
    }
    return null;
  }
  function recruitProblem(s, buildingId, type) {
    const b = s.buildings.find(e => e.id === buildingId);
    if (!b || !(BUILDINGS[b.type].recruits || []).includes(type)) return 'This building cannot train that';
    if (b.training) return `Already training: ${UNITS[b.training.type].name}`;
    if (b.type === 'circle' && b.used) return 'This Circle already woke a Treant this turn';
    if (!freeNeighbor(s, b.x, b.y, troopFree)) return 'No free tile within 4 of the building';
    if (UNITS[type].great && s.units.some(u => u.type === type && (type !== 'paladin' || isSworn(s, u)))) return `You already have a ${UNITS[type].name}`;
    if (type === 'paladin' && !chapelLinks(s).has(b)) return 'This Chapel is cut off from your Keep';
    return shortOf(s, UNITS[type].cost);
  }
  function recruit(s, buildingId, type) {
    const p = recruitProblem(s, buildingId, type);
    if (p) return { ok: false, msg: p };
    const b = s.buildings.find(e => e.id === buildingId);
    pay(s, UNITS[type].cost);
    if (!UNITS[type].great) {
      b.training = { type };
      const msg = `${UNITS[type].name} in training. Ready next turn.`;
      say(s, msg);
      return { ok: true, msg };
    }
    const [x, y] = freeNeighbor(s, b.x, b.y, troopFree);
    const u = { id: s.nextId++, type, x, y, hp: UNITS[type].hp, moved: true };
    if (type === 'paladin') u.chapelId = b.id;
    s.units.push(u);
    say(s, type === 'paladin' ? `A Paladin swore his oath at the Chapel at ${b.x + 1},${b.y + 1}. He can move next turn.` : 'Your geomancers carved a Rune Golem. It can move next turn.');
    return { ok: true };
  }

  // ---------- moving units ----------
  function moveTargets(s, unitId, route = new Map()) {
    const u = s.units.find(e => e.id === unitId);
    const out = [];
    if (!u || u.moved) return out;
    route.set(idx(u.x, u.y), null);
    let frontier = [[u.x, u.y]];
    for (let step = 1; step <= (UNITS[u.type].move || 2); step++) {
      const next = [];
      for (const [fx, fy] of frontier) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = fx + dx, ny = fy + dy;
        if ((!dx && !dy) || route.has(idx(nx, ny))) continue;
        // Troops pass through your own trees, buildings and troops, but stop only on an empty tile.
        const friendly = inMap(nx, ny) && tile(s, nx, ny).t !== 'water' && !s.demons.some(d => d.x === nx && d.y === ny) &&
          !isDump(s, nx, ny);
        if (!friendly) continue;
        route.set(idx(nx, ny), [fx, fy]); next.push([nx, ny]);
        if (troopFree(s, nx, ny)) out.push([nx, ny]);
      }
      frontier = next;
    }
    return out;
  }
  function moveUnit(s, unitId, x, y) {
    const route = new Map();
    if (!moveTargets(s, unitId, route).some(([mx, my]) => mx === x && my === y)) return { ok: false, msg: 'Cannot move there' };
    const u = s.units.find(e => e.id === unitId);
    const path = [[x, y]];
    for (let p = route.get(idx(x, y)); p; p = route.get(idx(...p))) path.unshift(p);
    // Prefer a straight walk over two diagonals when the middle tile is passable.
    if (path.length === 3 && (x === u.x || y === u.y)) {
      const mid = [(x + u.x) / 2, (y + u.y) / 2];
      if (route.has(idx(...mid))) path[1] = mid;
    }
    u.x = x; u.y = y; u.moved = true;
    douse(s, u);
    return { ok: true, path };
  }

  // ---------- striking ----------
  // A troop strikes once a turn: when you order it, or on its own as the turn ends. An ordered strike is the last thing it does that turn.
  function inReach(s, x, y, range) { return s.demons.filter(d => d.hp > 0 && dist(x, y, d.x, d.y) <= range); }
  function strikeTargets(s, unitId) {
    const u = s.units.find(e => e.id === unitId);
    return !u || u.struck ? [] : inReach(s, u.x, u.y, UNITS[u.type].range);
  }
  // Each ordered blow on a demon opens it up, so the next one ordered this turn lands harder. Strikes left to the turn's end get nothing from it.
  function pressBonus(d) { return Math.min(PRESS.max, (d.pressed || 0) * PRESS.each); }
  function strikeDamage(s, u, d, mode = 'order') {
    const damage = mode === 'defend' ? counterDamage(s, u) : attackOf(s, u) + (mode === 'order' ? pressBonus(d) : 0);
    return d.type === 'horror' && (u.type === 'warden' || u.type === 'moonwarden') ? Math.max(1, Math.floor(damage / 2)) : damage;
  }
  function demonAttack(s, d, target) {
    const base = DEMONS[d.type];
    if (d.type === 'imp' && target && s.demons.some(e => e.type === 'imp' && e.id !== d.id && e.hp > 0 && dist(e.x, e.y, target.x, target.y) <= 1)) return base.atk + 1;
    if (d.type === 'fiend' && d.hp * 2 < base.hp) return base.atk + 2;
    if (d.type === 'prince' && d.hp * 4 <= base.hp) return base.atk + 3;
    return base.atk;
  }
  function countersLeft(d) {
    if (d.type === 'fiend') return Infinity;
    const limit = d.type !== 'prince' ? 1 : d.hp * 4 <= DEMONS.prince.hp ? 0 : 2;
    return Math.max(0, limit - (d.countered || 0));
  }
  function hurtDemon(s, d, damage) {
    const before = d.hp;
    d.hp -= damage;
    if (d.type !== 'prince' || d.hp <= 0) return;
    const half = DEMONS.prince.hp / 2;
    if (before > half && d.hp <= half) {
      let count = 0;
      for (; count < 2; count++) {
        const spot = freeNeighbor(s, d.x, d.y, (s, x, y) => !blocked(s, x, y) && !tile(s, x, y).h);
        if (!spot) break;
        // These are siege defenders, so the random spawn cap doesn't apply.
        s.demons.push({ id: s.nextId++, type: 'fiend', x: spot[0], y: spot[1], hp: DEMONS.fiend.hp, siege: true });
      }
      say(s, `The Demon Prince summoned ${count} Fiend${count === 1 ? '' : 's'} to defend the Scar.`, 'bad', ['prince', 'The Tyrant', d.x, d.y]);
    }
    if (before > half / 2 && d.hp <= half / 2) say(s, 'The Demon Prince gains 3 damage but can no longer counter.', 'bad', ['prince', 'The Fallen King', d.x, d.y]);
  }
  const isGuard = u => u.type === 'ironguard' || u.type === 'runeguard';
  function counterPercent(u) {
    if (UNITS[u.type].range > 1) return 50;
    return isGuard(u) || isKnight(u) || u.type === 'treant' || u.type === 'golem' ? 100 : 75;
  }
  function counterDamage(s, u) {
    const souls = u.souls || 0;
    return Math.max(1, Math.floor((attackOf(s, u) - souls) * counterPercent(u) / 100)) + souls;
  }
  function dwarfDefense(s, u) {
    const wall = s.units.some(g => g.id !== u.id && g.hp > 0 && isGuard(g) && dist(g.x, g.y, u.x, u.y) === 1);
    return { wall, fortified: tile(s, u.x, u.y).t === 'mountain' };
  }
  function demonDamage(s, d, u, counter) {
    let armour = isKnight(u) ? SKELETON.armour : !counter && isGuard(u) ? 2 : 0;
    if (s.faction === 'dwarves' && u.type) {
      const { wall, fortified } = dwarfDefense(s, u);
      armour += Number(wall || fortified);
    }
    return Math.max(1, Math.ceil(demonAttack(s, d, u) / (counter ? 2 : 1)) - armour);
  }
  // Forecast and resolve the same finite sequence. Demons always initiate in melee.
  function exchange(s, u, d, mode = 'order') {
    const defending = mode === 'defend', troop = UNITS[u.type], range = DEMONS[d.type].counterRange || 1;
    const attacker = defending ? d : u, defender = defending ? u : d;
    const dmg = defending ? demonDamage(s, d, u, false) : strikeDamage(s, u, d, mode);
    const hits = [{ by: attacker.id, to: defender.id, dmg }];
    const endure = isKnight(u) && !u.endured;
    let reply = 0;
    if (defending && (u.hp > dmg || endure)) {
      if (!u.countered) reply = strikeDamage(s, u, d, mode);
    } else if (!defending && d.hp > dmg && (range > 1 || troop.range === 1) && dist(u.x, u.y, d.x, d.y) <= range) {
      const wounded = { ...d, hp: d.hp - dmg };
      if (countersLeft(wounded)) {
        if ((u.type === 'warden' || u.type === 'moonwarden') && tile(s, u.x, u.y).t === 'forest') hits[0].veil = true;
        else reply = demonDamage(s, wounded, u, true);
      }
    }
    // Reflection is paid once per initiated attack, even on a killing blow or through Forest Veil.
    const reflect = !defending && d.type === 'prince' ? 1 : 0;
    if (reflect && u.hp <= reflect) reply = 0;
    if (reply || reflect) hits.push({ by: defender.id, to: attacker.id, dmg: reply + reflect, counter: !!reply, reflect });
    const incoming = defending ? hits[0] : hits[1];
    if (incoming && incoming.dmg >= u.hp && u.type === 'skeleton') {
      if (endure) {
        incoming.dmg = u.hp - 1;
        incoming.endure = true;
      } else if (!isKnight(u)) incoming.rattle = 1;
    }
    if (!defending && d.hp > dmg && u.type === 'moonwarden' && u.hp > reply + reflect) hits.push({ by: u.id, to: d.id, dmg: strikeDamage(s, u, d, 'auto'), second: true });
    const blow = defending ? hits[1] : hits[0];
    if (defending && d.type === 'horror' && u.type !== 'treant' && incoming.dmg < u.hp && !touchesWater(s, u.x, u.y) && !nearMoonwell(s, u)) incoming.scorch = FIRE.scorchTurns;
    if (u.type === 'treant' && !u.fire) {
      if (incoming && incoming.dmg < u.hp && d.type === 'horror' && canBurn(s, u) && !nearMoonwell(s, u)) incoming.fire = true;
      // A Horror can ignite a defending Treant before it strikes back.
      if (blow && blow.dmg < d.hp && !(defending && incoming.fire)) blow.roots = true;
    }
    if (blow && u.souls) blow.souls = u.souls;
    if (u.type === 'colossus' && blow?.dmg >= d.hp) blow.devour = Math.min(2, maxHp(u) - u.hp + (defending ? dmg : 0));
    return hits;
  }
  function fight(s, u, d, mode) {
    const hits = exchange(s, u, d, mode);
    for (const hit of hits) {
      const target = hit.to === u.id ? u : d;
      if (target === d) hurtDemon(s, d, hit.dmg);
      else u.hp -= hit.dmg;
      if (hit.souls) delete u.souls;
      if (hit.devour) u.hp += hit.devour;
      if (hit.endure) {
        u.carry -= 2;
        u.endured = true;
        say(s, 'Unyielding: a Bone Knight spent 2 corruption to survive with 1 health.', 'good');
      }
      if (hit.rattle) hurtDemon(s, d, hit.rattle);
      if (target === u && u.hp <= 0 && u.type === 'skeleton') {
        for (const l of s.units) if (l.type === 'lich' && l.hp > 0 && dist(l.x, l.y, u.x, u.y) <= 3) {
          l.souls = Math.min(3, (l.souls || 0) + 1);
        }
      }
      if (hit.counter) {
        const by = target === u ? d : u;
        by.countered = (by.countered || 0) + 1;
      }
      if (hit.roots) d.rooted = true;
      if (hit.scorch) u.scorch = hit.scorch;
      if (hit.fire) {
        u.fire = true;
        say(s, `A Horror set the Treant at ${u.x + 1},${u.y + 1} on fire.`, 'bad');
      }
    }
    if (u.hp > 0 && hits.some(h => h.by === u.id)) {
      const before = level(u), hp = maxHp(u);
      u.xp = Math.min(XP[2], (u.xp || 0) + (d.hp <= 0 ? 2 : 1));
      if (level(u) > before) {
        u.hp += maxHp(u) - hp;
        say(s, `Your ${unitName(u)} reached level ${level(u)}: ${level(u) === 2 ? '+2 health' : '+1 damage'}.`, 'good', [u.type, `${unitName(u)} · Lv ${level(u)}`, u.x, u.y]);
      }
      if (d.hp <= 0) creditKill(s, u);
    }
    return hits;
  }
  function fallen(s, u) {
    if (u.carry) spill(s, u);
    else say(s, `A ${unitName(u)} fell.`, 'bad', [u.type, `${unitName(u)} fell`, u.x, u.y]);
  }
  function shardDrop(d) { return d.fromDump ? 0 : DEMONS[d.type].shards; }
  function collectShards(s, slain, message) {
    const shards = slain.reduce((n, d) => n + shardDrop(d), 0);
    s.res.c += shards;
    say(s, `${message}, leaving ${shards || 'no'} crystal shard${shards === 1 ? '' : 's'}.`, 'good');
  }
  function strike(s, unitId, demonId) {
    const d = strikeTargets(s, unitId).find(d => d.id === demonId);
    if (!d) return { ok: false, msg: 'Out of reach' };
    const u = s.units.find(e => e.id === unitId), name = unitName(u), hp = d.hp;
    const hits = fight(s, u, d, 'order');
    d.pressed = (d.pressed || 0) + 1; u.struck = true; u.moved = true;
    if (u.hp <= 0) {
      s.units = s.units.filter(e => e !== u);
      fallen(s, u);
    }
    if (d.hp <= 0) {
      s.demons = s.demons.filter(e => e !== d);
      collectShards(s, [d], `Your ${name} slew ${d.type === 'prince' ? 'the' : d.type === 'imp' ? 'an' : 'a'} ${DEMONS[d.type].name}`);
    }
    return { ok: true, hits, dmg: hp - d.hp, slain: d.hp <= 0 };
  }

  // ---------- faction actions ----------
  function dumpProblem(s, x, y) {
    if (s.faction !== 'dwarves') return 'Only dwarves keep a dump';
    if (openDump(s)) return 'Your dump still has room';
    if (!inMap(x, y) || tile(s, x, y).t === 'water') return 'Cannot dump into water';
    if (isScar(x, y)) return 'The Scar cannot be the dump';
    if (entityAt(s, x, y) || isDump(s, x, y)) return 'The tile is taken';
    return null;
  }
  function setDump(s, x, y) {
    const p = dumpProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    const t = tile(s, x, y);
    const d = { x, y, pile: t.c, peak: t.c, erupt: 6, full: false };
    s.dumps.push(d);
    t.c = dumpStrength(d);
    say(s, `Marked a dump. Lifted corruption piles up here until it holds ${DUMP_CAP}, and it erupts every few turns.`);
    return { ok: true };
  }
  function liftsLeft(s) {
    return s.buildings.filter(b => b.type === 'lodge').reduce((n, b) => n + BUILDINGS.lodge.lifts - b.used, 0);
  }
  function liftProblem(s, x, y) {
    if (s.faction !== 'dwarves') return 'Only dwarves can lift soil';
    if (!s.buildings.some(b => b.type === 'lodge')) return 'Build a Geomancer Lodge first';
    if (!s.dumps.length) return 'Choose a dump first';
    if (!openDump(s)) return 'Your dump is full. Mark a new one';
    if (!inMap(x, y) || tile(s, x, y).t === 'water') return 'Nothing to lift';
    if (isDump(s, x, y)) return 'That is a dump';
    if (tile(s, x, y).c === 0) return 'The tile is already clean';
    if (scarGuarded(s, x, y)) return 'The Scar is guarded until its defenders fall';
    if (s.demons.some(d => d.x === x && d.y === y)) return 'A demon stands there';
    const lodge = s.buildings.find(b => b.type === 'lodge' && b.used < BUILDINGS.lodge.lifts && dist(b.x, b.y, x, y) <= 3);
    if (!lodge) return s.buildings.some(b => b.type === 'lodge' && dist(b.x, b.y, x, y) <= 3) ? 'No lifts left this turn' : 'More than 3 tiles from a Geomancer Lodge';
    return null;
  }
  function lift(s, x, y) {
    const p = liftProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    const lodge = s.buildings.find(b => b.type === 'lodge' && b.used < BUILDINGS.lodge.lifts && dist(b.x, b.y, x, y) <= 3);
    const t = tile(s, x, y);
    const d = openDump(s);
    const n = Math.min(t.c, BUILDINGS.lodge.lifts - lodge.used, DUMP_CAP - d.pile);
    lodge.used += n;
    d.pile += n;
    d.peak = Math.max(d.peak, d.pile);
    t.c -= n;
    tile(s, d.x, d.y).c = delveTier(d.pile);
    if (d.pile >= DUMP_CAP) { d.full = true; say(s, `The dump at ${d.x + 1},${d.y + 1} is full. Mark a new dump to keep lifting.`, 'bad'); }
    return { ok: true };
  }

  function idleChapel(s, b) {
    return b.type === 'chapel' && b.consecrated !== s.turn && !s.rituals.some(r => r.chapelId === b.id);
  }
  function freeChapel(s, x, y) {
    const ready = s.buildings.filter(b => idleChapel(s, b) && dist(b.x, b.y, x, y) <= 3);
    if (isScar(x, y) && ready.length > 1) {
      const linked = chapelLinks(s);
      return ready.find(b => linked.has(b)) || ready[0];
    }
    return ready[0];
  }
  function ritualTurns(s, x, y, chapel = freeChapel(s, x, y)) {
    return isScar(x, y) && s.siege.state === 'broken' && chapelLinks(s).has(chapel) ? 2 : RITUAL.turns;
  }
  function renewable(t) { return t.blessed && !t.h && !t.c && t.t !== 'water'; }
  function consecrationArea(s, x, y) {
    const ground = [];
    for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) {
      if (inMap(i, j) && renewable(tile(s, i, j))) ground.push([i, j]);
    }
    return ground;
  }
  function consecrateProblem(s, x, y) {
    if (s.faction !== 'humans') return 'Only humans consecrate land';
    if (s.lastConsecration === s.turn) return 'Already consecrated this turn';
    if (!inMap(x, y) || !renewable(tile(s, x, y))) return 'Choose clean land where a blessing has faded';
    if (!freeChapel(s, x, y)) return 'Needs an idle Chapel within 3 tiles';
    return shortOf(s, CONSECRATION.cost);
  }
  function consecrate(s, x, y) {
    const p = consecrateProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    pay(s, CONSECRATION.cost);
    freeChapel(s, x, y).consecrated = s.lastConsecration = s.turn;
    const ground = consecrationArea(s, x, y);
    for (const [i, j] of ground) tile(s, i, j).h = HOLY.turns;
    say(s, `Consecration renewed ${ground.length} tile${ground.length === 1 ? '' : 's'} for ${HOLY.turns} turns.`, 'good');
    return { ok: true, ground };
  }
  // Chapels joined to the Keep, as a map from each linked Chapel to the building it links through.
  function chapelLinks(s) {
    const links = new Map(), cap = capital(s);
    const chapels = s.buildings.filter(b => b.type === 'chapel');
    const queue = cap ? [cap] : [];
    for (const from of queue) for (const c of chapels) {
      if (!links.has(c) && dist(from.x, from.y, c.x, c.y) <= HOLY.link) { links.set(c, from); queue.push(c); }
    }
    return links;
  }
  function desecrate(s, chapel) {
    const { reach, corruption, horrors } = DESECRATION;
    let lost = 0, risen = 0;
    for (let y = chapel.y - reach; y <= chapel.y + reach; y++) for (let x = chapel.x - reach; x <= chapel.x + reach; x++) {
      if (!inMap(x, y) || !tile(s, x, y).h || s.buildings.some(b => b.x === x && b.y === y)) continue;
      tile(s, x, y).h = 0; tile(s, x, y).c = corruption; lost++;
    }
    for (let i = 0; i < horrors; i++) {
      const spot = freeNeighbor(s, chapel.x, chapel.y);
      if (spot && spawnDemon(s, spot[0], spot[1], 'horror')) risen++;
    }
    say(s, `The Chapel at ${chapel.x + 1},${chapel.y + 1} was desecrated: ${lost} tile${lost === 1 ? '' : 's'} of holy ground turned corrupted and ${risen} Horror${risen === 1 ? '' : 's'} climbed out of the ruins.`, 'bad', ['chapel', 'Chapel desecrated', chapel.x, chapel.y]);
  }
  function ritualProblem(s, x, y) {
    if (s.faction !== 'humans') return 'Only humans hold rituals';
    if (!s.buildings.some(b => b.type === 'chapel')) return 'Build a Chapel first';
    if (!inMap(x, y) || tile(s, x, y).t === 'water') return 'Not on water';
    if (tile(s, x, y).c === 0) return 'The tile is already clean';
    if (scarGuarded(s, x, y)) return 'The Scar is guarded until its defenders fall';
    if (entityAt(s, x, y)) return 'The tile is taken';
    if (!freeChapel(s, x, y)) return s.buildings.some(b => b.type === 'chapel' && dist(b.x, b.y, x, y) <= 3) ? 'That Chapel\'s priests are busy' : 'More than 3 tiles from a Chapel';
    return shortOf(s, RITUAL.cost);
  }
  function startRitual(s, x, y) {
    const p = ritualProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    pay(s, RITUAL.cost);
    const chapel = freeChapel(s, x, y), turns = ritualTurns(s, x, y, chapel);
    s.rituals.push({ id: s.nextId++, x, y, left: turns, hp: RITUAL.hp, chapelId: chapel.id });
    // The ritual is loud: corruption nearby answers at once.
    let sum = 0;
    const spots = [];
    for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) {
      if (!inMap(xx, yy) || tile(s, xx, yy).c === 0 || isDump(s, xx, yy)) continue;
      sum += tile(s, xx, yy).c;
      if (!blocked(s, xx, yy) && dist(x, y, xx, yy) === 2) spots.push([xx, yy, rand(s)]);
    }
    spots.sort((a, b) => a[2] - b[2]);
    const n = Math.min(spots.length, 3, 1 + Math.floor(sum / 20));
    for (const [tx, ty] of spots.slice(0, n)) spawnDemon(s, tx, ty, demonTypeFor(tile(s, tx, ty).c));
    say(s, `${turns === 2 ? 'Divine Communion' : 'Ritual'} began. ${n} demon${n === 1 ? '' : 's'} rose to stop it. Keep them away for ${turns} turns.`, 'bad');
    return { ok: true, turns };
  }

  function plantProblem(s, x, y) {
    if (s.faction !== 'elves') return 'Only elves plant purifying trees';
    if (s.plantedTurn === s.turn) return 'Already planted this turn';
    if (!inMap(x, y) || tile(s, x, y).t === 'water') return 'Not on water';
    if (isScar(x, y)) return 'Nothing grows on the Scar';
    if (tile(s, x, y).c > 0) return 'Trees take root only in clean land';
    if (entityAt(s, x, y)) return 'The tile is taken';
    if (!watered(s, x, y)) return 'Must touch fresh water or a linked Moonwell';
    return shortOf(s, TREE.cost);
  }
  function plant(s, x, y) {
    const p = plantProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    pay(s, TREE.cost);
    s.plantedTurn = s.turn;
    s.trees.push({ id: s.nextId++, x, y, stage: 1, age: 0, hp: TREE.hp[1] });
    say(s, `Planted a sapling. It starts drinking corruption in ${TREE.grow[1]} turns.`);
    return { ok: true };
  }

  // An elder tree can wake and walk as a Treant, for good: the forest loses its drinking, seeding and land.
  // It keeps the same share of its health.
  function wakesLeft(s) {
    return s.buildings.filter(b => b.type === 'circle' && !b.training).reduce((n, b) => n + BUILDINGS.circle.wakes - b.used, 0);
  }
  function wakeProblem(s, x, y) {
    if (s.faction !== 'elves') return 'Only elves wake trees';
    const near = s.buildings.filter(b => b.type === 'circle' && dist(b.x, b.y, x, y) <= TREANT.reach);
    if (!s.buildings.some(b => b.type === 'circle')) return 'Build a Waking Circle first';
    const t = s.trees.find(t => t.x === x && t.y === y);
    if (!t) return 'No tree stands there';
    if (t.stage < 3) return 'Only an elder tree can wake';
    if (t.fire) return 'It is burning';
    if (s.units.some(u => u.x === x && u.y === y)) return 'A troop stands under that tree';
    if (!near.length) return `More than ${TREANT.reach} tiles from a Waking Circle`;
    if (!near.some(b => !b.training && b.used < BUILDINGS.circle.wakes)) return 'Nearby Circles are training Wardens or already woke a tree';
    return shortOf(s, TREANT.cost);
  }
  function wake(s, x, y) {
    const p = wakeProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    s.buildings.find(b => b.type === 'circle' && !b.training && b.used < BUILDINGS.circle.wakes && dist(b.x, b.y, x, y) <= TREANT.reach).used++;
    const t = s.trees.find(t => t.x === x && t.y === y);
    s.trees = s.trees.filter(e => e !== t);
    pay(s, TREANT.cost);
    s.units.push({ id: s.nextId++, type: 'treant', x, y, hp: Math.ceil(t.hp / TREE.hp[3] * UNITS.treant.hp), moved: true });
    say(s, 'An elder tree woke as a Treant and left the forest for good, fed by 20 crystals of its fruit. It can move next turn.');
    return { ok: true };
  }

  // Raising a skeleton cleans its tile. Its corruption walks with it until it is laid to rest or falls.
  function raisesLeft(s) {
    return s.buildings.filter(b => b.type === 'ossuary').reduce((n, b) => n + BUILDINGS.ossuary.raises - b.used, 0);
  }
  function commandLimit(s) { return SKELETON.command * s.buildings.filter(b => b.type === 'ossuary').length; }
  function raiseProblem(s, x, y) {
    if (s.faction !== 'undead') return 'Only the undead raise skeletons';
    if (!s.buildings.some(b => b.type === 'ossuary')) return 'Build an Ossuary first';
    if (!inMap(x, y) || tile(s, x, y).t === 'water') return 'Nothing is buried there';
    if (tile(s, x, y).c === 0) return 'Only corrupted land gives up its dead';
    if (scarGuarded(s, x, y)) return 'The Scar is guarded until its defenders fall';
    if (entityAt(s, x, y)) return 'The tile is taken';
    const near = s.buildings.filter(b => b.type === 'ossuary' && dist(b.x, b.y, x, y) <= SKELETON.reach);
    if (!near.length) return `More than ${SKELETON.reach} tiles from an Ossuary`;
    if (!near.some(b => b.used < BUILDINGS.ossuary.raises)) return 'No raises left at nearby Ossuaries this turn';
    if (s.units.filter(u => u.type === 'skeleton').length >= commandLimit(s)) return 'Your Ossuaries command no more skeletons. Lay one to rest or build another';
    return null;
  }
  function raise(s, x, y) {
    const p = raiseProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    s.buildings.find(b => b.type === 'ossuary' && b.used < BUILDINGS.ossuary.raises && dist(b.x, b.y, x, y) <= SKELETON.reach).used++;
    const t = tile(s, x, y), u = { id: s.nextId++, type: 'skeleton', x, y, carry: t.c, moved: true };
    u.hp = maxHp(u);
    t.c = 0;
    s.units.push(u);
    say(s, `A Skeleton rose carrying ${u.carry} corruption. It can move next turn.`);
    return { ok: true };
  }
  function restsLeft(s) {
    return s.buildings.filter(b => b.type === 'scriptorium').reduce((n, b) => n + BUILDINGS.scriptorium.rests - b.used, 0);
  }
  function restProblem(s, x, y) {
    if (s.faction !== 'undead') return 'Only the undead lay skeletons to rest';
    if (!s.buildings.some(b => b.type === 'scriptorium')) return 'Build a Scriptorium first';
    const u = s.units.find(u => u.type === 'skeleton' && u.x === x && u.y === y);
    if (!u) return 'No Skeleton stands there';
    if (u.struck) return 'It has fought this turn. Lay it to rest next turn';
    const near = s.buildings.filter(b => b.type === 'scriptorium' && dist(b.x, b.y, x, y) <= SKELETON.rest);
    if (!near.length) return `More than ${SKELETON.rest} tiles from a Scriptorium`;
    if (!near.some(b => b.used < BUILDINGS.scriptorium.rests)) return 'That Scriptorium has already laid a skeleton to rest this turn';
    return null;
  }
  function layToRest(s, x, y) {
    const p = restProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    s.buildings.find(b => b.type === 'scriptorium' && b.used < BUILDINGS.scriptorium.rests && dist(b.x, b.y, x, y) <= SKELETON.rest).used++;
    const u = s.units.find(u => u.type === 'skeleton' && u.x === x && u.y === y);
    s.units = s.units.filter(e => e !== u);
    s.res.c += u.carry;
    say(s, `A Skeleton was laid to rest. Its corruption became ${amount('c', u.carry)}.`, 'good');
    return { ok: true };
  }
  // The Skeleton on this tile and the three nearest to it fuse for good. The Colossus answers to no Ossuary, so it frees their command.
  function fuseGroup(s, x, y) {
    return s.units.filter(u => u.type === 'skeleton' && dist(u.x, u.y, x, y) <= COLOSSUS.reach)
      .sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y)).slice(0, COLOSSUS.skeletons);
  }
  function fuseProblem(s, x, y) {
    if (s.faction !== 'undead') return 'Only the undead fuse Skeletons';
    if (s.units.some(u => u.type === 'colossus')) return 'You already have a Bone Colossus';
    if (!s.units.some(u => u.type === 'skeleton' && u.x === x && u.y === y)) return 'No Skeleton stands there';
    if (!s.buildings.some(b => b.type === 'ossuary' && dist(b.x, b.y, x, y) <= COLOSSUS.ossuary)) return `More than ${COLOSSUS.ossuary} tiles from an Ossuary`;
    if (fuseGroup(s, x, y).length < COLOSSUS.skeletons) return `Needs ${COLOSSUS.skeletons} Skeletons within ${COLOSSUS.reach} tiles`;
    return null;
  }
  function fuse(s, x, y) {
    const p = fuseProblem(s, x, y);
    if (p) return { ok: false, msg: p };
    const parts = fuseGroup(s, x, y), sum = f => parts.reduce((n, u) => n + f(u), 0);
    const u = { id: s.nextId++, type: 'colossus', x, y, carry: sum(e => e.carry), moved: true };
    u.hp = Math.ceil(maxHp(u) * sum(e => e.hp) / sum(maxHp));
    if (parts.some(e => e.struck)) u.struck = true;
    s.units = s.units.filter(e => !parts.includes(e));
    s.units.push(u);
    say(s, `Four Skeletons fused into a Bone Colossus carrying ${u.carry} corruption. If it falls, all of it spills.`, 'good');
    return { ok: true };
  }
  // The tile where it fell takes what it can hold, then the land around it, nearest first, so nothing is lost.
  function spill(s, u) {
    let left = u.carry;
    for (let r = 0; r < W && left; r++) for (let y = u.y - r; y <= u.y + r; y++) for (let x = u.x - r; x <= u.x + r; x++) {
      if (dist(x, y, u.x, u.y) !== r || !inMap(x, y) || tile(s, x, y).t === 'water') continue;
      const t = tile(s, x, y), n = Math.min(left, Math.max(0, (isScar(x, y) ? 5 : 4) - t.c));
      t.c += n; left -= n;
    }
    say(s, `A ${UNITS[u.type].name} fell at ${u.x + 1},${u.y + 1}, and the ${u.carry} corruption it carried spilled back onto the land.`, 'bad', [u.type, `${UNITS[u.type].name} fell`, u.x, u.y]);
  }
  // ---------- demons ----------
  function demonTypeFor(c) { return c >= 5 ? 'horror' : c >= 3 ? 'fiend' : 'imp'; }
  function spawnDemon(s, x, y, type) {
    if (s.demons.length >= DEMON_CAP) return null;
    const d = { id: s.nextId++, type, x, y, hp: DEMONS[type].hp };
    s.demons.push(d);
    return d;
  }
  function playerTargets(s) {
    return [
      ...s.rituals.map(e => ({ e, kind: 'ritual', pri: 0 })),
      ...s.units.map(e => ({ e, kind: 'unit', pri: 1 })),
      ...s.trees.map(e => ({ e, kind: 'tree', pri: 2 })),
      ...s.buildings.map(e => ({ e, kind: 'building', pri: 3 })),
    ];
  }
  function stepToward(s, d, tx, ty) {
    // Breadth-first search to any tile next to the target.
    const prev = new Map([[idx(d.x, d.y), -1]]);
    let frontier = [[d.x, d.y]];
    let found = null;
    while (frontier.length && !found) {
      const next = [];
      for (const [fx, fy] of frontier) {
        if (dist(fx, fy, tx, ty) <= 1) { found = [fx, fy]; break; }
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = fx + dx, ny = fy + dy;
          if ((!dx && !dy) || !inMap(nx, ny) || prev.has(idx(nx, ny)) || blocked(s, nx, ny)) continue;
          prev.set(idx(nx, ny), idx(fx, fy)); next.push([nx, ny]);
        }
      }
      frontier = next;
    }
    if (!found) return;
    let cur = idx(found[0], found[1]);
    if (cur === idx(d.x, d.y)) return;
    while (prev.get(cur) !== idx(d.x, d.y)) cur = prev.get(cur);
    d.x = cur % W; d.y = Math.floor(cur / W);
  }

  function releaseDemon(s, d, type) {
    const spot = freeNeighbor(s, d.x, d.y);
    const born = spot && spawnDemon(s, spot[0], spot[1], type);
    if (born) {
      born.fromDump = true;
      d.pile = Math.max(0, d.pile - { imp: 1, fiend: 3, horror: 5 }[type]);
      tile(s, d.x, d.y).c = delveTier(d.pile);
    }
    return born;
  }

  // Dumps disturb themselves. Otherwise only settlements within three tiles disturb this ground. In overlapping zones
  // use the one closest to the Scar, without rolling twice for the same tile.
  function riseRisk(s, x, y, anchors = [...s.buildings, ...s.trees], mined = false) {
    let c = tile(s, x, y).c;
    if (!c) return null;
    const dump = dumpAt(s, x, y);
    if (!dump && (blocked(s, x, y) || dist(x, y, CENTER, CENTER) <= 3)) return null;
    if (dump && !mined) {
      const copies = s.dumps.map(d => ({ ...d }));
      mineDumps(s, copies);
      c = delveTier(copies[s.dumps.indexOf(dump)].pile);
      if (!c) return null;
    }
    let distance = dump ? dist(x, y, CENTER, CENTER) - 1 : Infinity;
    for (const a of anchors) {
      if (dist(a.x, a.y, x, y) <= 3) distance = Math.min(distance, dist(a.x, a.y, CENTER, CENTER) - 1);
    }
    if (distance === Infinity) return null;
    const type = distance > 3 ? 'imp' : distance <= 2 && c >= 4 ? 'horror' : 'fiend';
    const rate = distance > 2 ? 0.009 : 0.01;
    return { type, chance: rate * c * (s.faction === 'undead' ? SKELETON.stir : 1) };
  }
  // Where harm can come from. Include possible return fire against troops left to attack automatically.
  // next: the most the demons here now could deal there a turn later, since each either strikes or takes one step a turn.
  // rise: tiles a demon can rise from, as [x, y, type, chance].
  function danger(s) {
    const now = new Array(W * H).fill(0), next = new Array(W * H).fill(0), rise = [], anchors = [...s.buildings, ...s.trees];
    const around = (x, y) => { const out = []; for (let ty = y - 1; ty <= y + 1; ty++) for (let tx = x - 1; tx <= x + 1; tx++) if (inMap(tx, ty)) out.push([tx, ty]); return out; };
    const troops = new Map(s.units.map(u => [idx(u.x, u.y), u]));
    const incoming = (d, i) => demonDamage(s, d, troops.get(i) || { x: i % W, y: Math.floor(i / W) }, false);
    for (const d of s.demons) {
      const steps = d.rooted ? [[d.x, d.y]] : around(d.x, d.y).filter(([x, y]) => tile(s, x, y).t !== 'water');
      around(d.x, d.y).forEach(([x, y]) => { now[idx(x, y)] += incoming(d, idx(x, y)); });
      new Set(steps.flatMap(([x, y]) => around(x, y)).map(([x, y]) => idx(x, y))).forEach(i => { next[i] += incoming(d, i); });
    }
    for (const u of s.units) {
      const replies = strikeTargets(s, u.id).map(d => exchange(s, u, d, 'auto').find(h => h.to === u.id)?.dmg || 0);
      now[idx(u.x, u.y)] += Math.max(0, ...replies) + Math.max(0, -groundHealth(s, u)) + (u.scorch ? 1 : 0);
    }
    for (const d of s.dumps) if (d.peak && d.erupt === 1) around(d.x, d.y).forEach(([x, y]) => { now[idx(x, y)] += DELVE[dumpStrength(d)].damage; });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const risk = riseRisk(s, x, y, anchors);
      if (risk) rise.push([x, y, risk.type, risk.chance]);
    }
    return { now, next, rise };
  }

  // ---------- earned ranks ----------
  function earn(s, u, progress = 1) {
    const rank = RANKS[u.type];
    u.earned = Math.min(rank.need, (u.earned || 0) + progress);
    if (u.earned < rank.need || (u.type === 'warden' && !u.slewDemon)) return;
    const from = UNITS[u.type];
    u.type = rank.to; delete u.earned; delete u.slewDemon;
    u.hp = rank.restores ? maxHp(u) : u.hp + UNITS[u.type].hp - from.hp;
    say(s, `Your ${from.name} at ${u.x + 1},${u.y + 1} rose to ${UNITS[u.type].name}.`, 'good');
  }
  function creditKill(s, u) {
    const t = tile(s, u.x, u.y);
    if (u.type === 'warden') {
      u.slewDemon = true;
      earn(s, u, 0); // A kill can complete the blessing, but never counts as a Moonwell turn.
    }
    if (u.type === 'spearman' && t.h > 0) earn(s, u);
    // A Skeleton draws the corruption for its armour out of the ground it fights on.
    if (u.type === 'skeleton' && !isKnight(u) && t.c > 0 && !scarGuarded(s, u.x, u.y)) {
      t.c--; u.carry++; u.hp += SKELETON.hpEach;
      if (isKnight(u)) say(s, `Your Skeleton at ${u.x + 1},${u.y + 1} rose to Bone Knight.`, 'good');
    }
  }

  // ---------- end of turn ----------
  // `watch(kind, what)` is called just before each animated phase changes the board. `what` is filled in as events resolve,
  // so read it once endTurn returns.
  function endTurn(s, watch = () => {}) {
    if (s.over) return;
    const events = { kills: 0, crystals: 0, losses: [], income: { c: 0, stone: 0, wood: 0, food: 0 } };
    const earned = (k, n) => { s.res[k] += n; events.income[k] += n; }; // everything but the shards of slain demons
    const startC = s.res.c;

    s.demons.forEach(d => { delete d.pressed; });

    // 1. Your towers, and the troops that have not struck yet, strike first.
    let strikes = [];
    watch('strikes', strikes);
    const shooters = [
      ...s.units.filter(u => !u.struck).map(u => ({ u, x: u.x, y: u.y, range: UNITS[u.type].range })),
      ...s.buildings.filter(b => BUILDINGS[b.type].attack).map(b => ({ id: b.id, x: b.x, y: b.y, ...BUILDINGS[b.type].attack })),
    ];
    for (const sh of shooters) {
      const inRange = inReach(s, sh.x, sh.y, sh.range);
      if (!inRange.length) continue;
      inRange.sort((a, b) => a.hp - b.hp);
      const before = s.demons.length;
      if (sh.u) {
        strikes.push(...fight(s, sh.u, inRange[0], 'auto'));
        if (sh.u.hp <= 0) fallen(s, sh.u);
      } else {
        // Track immunity on the demon so overlapping Thornhearts cannot pin it forever.
        const fresh = sh.entangle && inRange.find(d => !d.rooted && d.thornTurn !== s.turn - 1);
        const target = fresh || inRange[0];
        hurtDemon(s, target, sh.atk);
        const hit = { by: sh.id, to: target.id, dmg: sh.atk };
        if (fresh && target.hp > 0) {
          target.thornTurn = s.turn;
          target.rooted = true;
          hit.roots = true;
        }
        strikes.push(hit);
      }
      // Later shots can target the Prince's new Fiends. Include them in the replay board.
      if (s.demons.length > before) {
        strikes = [];
        watch('strikes', strikes);
      }
    }
    s.units = s.units.filter(u => u.hp > 0);
    const slain = s.demons.filter(d => d.hp <= 0);
    events.kills = slain.length;
    s.demons = s.demons.filter(d => d.hp > 0);
    if (slain.length) collectShards(s, slain, `Your defenders slew ${slain.length} demon${slain.length === 1 ? '' : 's'}`);

    // 2. Production.
    // Gatherers draw from a finite reserve and collapse when it runs out; capitals produce forever.
    const depleted = [];
    for (const b of [...s.buildings]) {
      const def = BUILDINGS[b.type];
      for (const k in def.prod || {}) {
        const n = def.reserve ? Math.min(def.prod[k], b.left) : def.prod[k];
        earned(k, n);
        if (def.reserve) b.left -= n;
      }
      if (def.reserve && b.left <= 0) {
        if (!depleted.length) watch('depleted', depleted);
        depleted.push(b.id);
        s.buildings = s.buildings.filter(e => e !== b);
        say(s, `Your ${def.name} at ${b.x + 1},${b.y + 1} is worked out and has collapsed. Build another to keep the ${Object.keys(def.prod)[0]} coming.`, 'bad', [b.type, `${def.name} collapsed`, b.x, b.y]);
      }
    }
    if (s.dumps.length) {
      earned('c', mineDumps(s, s.dumps));
      for (const d of s.dumps) tile(s, d.x, d.y).c = delveTier(d.pile);
    }

    // 3. Holy ground burns the demons on it, and rituals finish.
    const blessings = [];
    if (s.rituals.some(r => r.left === 1)) watch('bless', blessings);
    // Demons move later, so players get a turn to clear each occupied tile.
    for (const d of [...s.demons]) {
      const t = tile(s, d.x, d.y);
      if (!t.h) continue;
      hurtDemon(s, d, HOLY.burn);
      if (d.hp > 0) {
        t.h = 0;
        say(s, `A demon broke the blessing at ${d.x + 1},${d.y + 1}. The land is still clean.`, 'bad');
      }
    }
    // Age existing blessings before new rituals grant their full six turns.
    for (const t of s.tiles) if (t.h > 0) t.h--;
    for (const r of [...s.rituals]) {
      r.left--;
      if (r.left > 0) {
        s.demons.forEach(d => { if (dist(d.x, d.y, r.x, r.y) <= 1) hurtDemon(s, d, 2); });
        continue;
      }
      s.demons.forEach(d => { if (dist(d.x, d.y, r.x, r.y) <= 2) hurtDemon(s, d, 8); });
      const ground = [];
      blessings.push({ id: r.id, ground });
      let removed = 0;
      for (let y = r.y - 1; y <= r.y + 1; y++) for (let x = r.x - 1; x <= r.x + 1; x++) {
        if (!inMap(x, y) || isDump(s, x, y) || scarGuarded(s, x, y)) continue;
        const t = tile(s, x, y);
        removed += t.c; t.c = 0;
        if (t.t !== 'water') { t.blessed = true; t.h = HOLY.turns; ground.push([x, y]); }
      }
      earned('c', removed);
      s.rituals = s.rituals.filter(e => e !== r);
      say(s, `A ritual finished and burned away ${removed} corruption, leaving ${removed} crystals and holy ground.`, 'good');
    }

    const burned = s.demons.filter(d => d.hp <= 0);
    if (burned.length) {
      s.demons = s.demons.filter(d => d.hp > 0);
      collectShards(s, burned, `Holy fire burned ${burned.length} demon${burned.length === 1 ? '' : 's'}`);
    }

    // 4. Fire eats burning trees and spreads. Then trees that aren't burning grow and drink corruption.
    const thorns = s.buildings.filter(b => b.type === 'thornheart');
    const forest = [...s.trees, ...thorns];
    const burning = forest.filter(t => t.fire);
    const torches = [...burning, ...s.units.filter(u => u.fire)];
    if (torches.length) {
      const caught = forest.filter(t => canBurn(s, t) && torches.some(b => dist(b.x, b.y, t.x, t.y) <= 1 && rand(s) < FIRE.spread));
      const scorched = thorns.filter(b => b.fire);
      if (scorched.length) watch('exposure', scorched.map(b => ({ to: b.id, dmg: FIRE.damage })));
      caught.forEach(t => { t.fire = true; });
      burning.forEach(t => { t.hp -= FIRE.damage; });
      const burnedDown = burning.filter(t => t.hp <= 0 && !t.type), ash = burnedDown.length;
      s.trees = s.trees.filter(t => t.hp > 0);
      for (const b of thorns) if (b.hp <= 0) {
        s.buildings = s.buildings.filter(e => e !== b);
        say(s, 'A Thornheart burned down.', 'bad', [b.type, 'Thornheart lost', b.x, b.y]);
      }
      if (caught.length) say(s, `Forest fire spread to ${caught.length} more tile${caught.length === 1 ? '' : 's'}.`, 'bad');
      if (ash) say(s, `${ash} tree${ash === 1 ? '' : 's'} burned down.`, 'bad', ['tree3', 'Trees burned down', burnedDown[0].x, burnedDown[0].y]);
    }
    const roots = [];
    for (const t of s.trees) {
      if (t.fire) continue;
      t.age++;
      const stage = t.age >= TREE.grow[2] ? 3 : t.age >= TREE.grow[1] ? 2 : 1;
      if (stage > t.stage) { t.hp += TREE.hp[stage] - TREE.hp[t.stage]; t.stage = stage; }
      if (t.stage < 2) continue;
      const bloom = t.stage === 3 && s.faction === 'elves' && s.siege.state === 'broken';
      const r = bloom ? 3 : t.stage - 1;
      for (let n = 0; n < t.stage - 1; n++) {
        let best = null;
        for (let y = t.y - r; y <= t.y + r; y++) for (let x = t.x - r; x <= t.x + r; x++) {
          if (!inMap(x, y) || isDump(s, x, y) || tile(s, x, y).c === 0 || scarGuarded(s, x, y)) continue;
          // The Great Bloom extends elder roots only into the Scar.
          if (bloom && !isScar(x, y) && dist(t.x, t.y, x, y) > 2) continue;
          if (!best || tile(s, x, y).c > tile(s, best[0], best[1]).c) best = [x, y];
        }
        if (!best) break;
        if (!roots.length) watch('roots', roots);
        const [x, y] = best, i = idx(x, y);
        const remaining = --s.tiles[i].c;
        // Elder roots sense corruption beyond sight, but don't scout new land.
        if (s.seen[i]) s.mem[i] = remaining;
        roots.push({ id: t.id, x, y, stage: t.stage, remaining });
      }
    }
    // Elder trees drop a sapling next to them every few turns, on the side with the most corruption,
    // so the forest creeps toward the blight even where it has been cut back.
    const seeded = [];
    for (const t of s.trees) {
      if (t.stage < 3 || t.fire || (t.age - TREE.grow[2]) % TREE.seedEvery !== 0 || t.age === TREE.grow[2]) continue;
      let best = null, bestScore = 0;
      for (let y = t.y - 1; y <= t.y + 1; y++) for (let x = t.x - 1; x <= t.x + 1; x++) {
        if (!inMap(x, y) || tile(s, x, y).c > 0 || isScar(x, y) || blocked(s, x, y) || !watered(s, x, y) || seeded.some(e => e.x === x && e.y === y)) continue;
        let score = 0;
        for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) if (inMap(xx, yy) && !isDump(s, xx, yy)) score += tile(s, xx, yy).c;
        if (score > bestScore) { best = [x, y]; bestScore = score; }
      }
      if (best) seeded.push({ id: s.nextId++, x: best[0], y: best[1], stage: 1, age: 0, hp: TREE.hp[1] });
    }
    s.trees.push(...seeded);
    if (seeded.length) say(s, `Your elder trees seeded ${seeded.length} new sapling${seeded.length === 1 ? '' : 's'} toward the corruption.`, 'good');
    if (roots.length) {
      const fruit = roots.filter(r => r.remaining === 0).length;
      if (fruit) earned('c', fruit);
      say(s, `Your trees drank ${roots.length} corruption. ${fruit ? `${fruit} crystal fruit ripened.` : 'No fruit ripened yet.'}`, 'good');
    }

    // 5. Demons move and attack.
    const acts = [];
    watch('demons', acts);
    for (const d of [...s.demons]) {
      // Spend the root on this activation. A counter can root it again for the next one.
      const rooted = d.rooted;
      delete d.rooted;
      const targets = playerTargets(s).filter(t => t.e.hp > 0);
      if (!targets.length) break;
      const adjacent = targets.filter(t => dist(d.x, d.y, t.e.x, t.e.y) <= 1);
      if (adjacent.length) {
        // Scar defenders hate Chapels: they strike one before your troops, though a ritual still comes first.
        // The corruption packed into a Bone Colossus draws every demon beside it.
        const pri = t => d.siege && t.e.type === 'chapel' ? 0.5 : t.e.type === 'colossus' ? 0.9 : t.pri;
        adjacent.sort((a, b) => pri(a) - pri(b) || a.e.hp - b.e.hp);
        const hit = adjacent[0].e;
        if (adjacent[0].kind === 'unit') {
          // A prior counter may have granted health or a promotion during this phase.
          const defender = hit.countered ? { ...hit } : null;
          const hits = fight(s, hit, d, 'defend');
          if (defender) hits[0].defender = defender;
          acts.push(...hits);
          if (d.hp <= 0) {
            events.kills++;
            const cause = hits[0].rattle ? 'Death Rattle' : `Your ${unitName(hit)}’s counter`;
            collectShards(s, [d], `${cause} slew the ${DEMONS[d.type].name}`);
          }
          continue;
        }
        const dmg = demonAttack(s, d, hit);
        hit.hp -= dmg;
        const act = { by: d.id, to: hit.id, dmg };
        if (hit.hp <= 0 && adjacent[0].kind === 'building') act.destroyed = true;
        acts.push(act);
        continue;
      }
      if (rooted) continue;
      const ritual = targets.find(t => t.kind === 'ritual' && dist(d.x, d.y, t.e.x, t.e.y) <= 7);
      let goal = ritual;
      // Scar defenders march on the nearest Chapel, or on your capital when there is none, and smash whatever stands next to them on the way.
      if (!goal && d.siege) {
        const chapels = targets.filter(t => t.e.type === 'chapel').sort((a, b) => dist(d.x, d.y, a.e.x, a.e.y) - dist(d.x, d.y, b.e.x, b.e.y));
        goal = chapels[0] || (capital(s) && { e: capital(s) });
      }
      if (!goal) {
        targets.sort((a, b) => dist(d.x, d.y, a.e.x, a.e.y) - dist(d.x, d.y, b.e.x, b.e.y));
        goal = targets[0];
      }
      const [fx, fy] = [d.x, d.y];
      stepToward(s, d, goal.e.x, goal.e.y);
      if (d.x !== fx || d.y !== fy) acts.push({ by: d.id, x: d.x, y: d.y });
    }
    s.demons = s.demons.filter(d => d.hp > 0);
    for (const d of s.demons) {
      delete d.countered;
      if (d.type !== 'horror') continue;
      const far = t => dist(d.x, d.y, t.x, t.y);
      const t = [...s.trees, ...thorns].filter(t => t.hp > 0 && canBurn(s, t) && far(t) <= FIRE.reach).sort((a, b) => far(a) - far(b))[0];
      if (!t) continue;
      t.fire = true;
      acts.push({ by: d.id, to: t.id, fire: true });
      say(s, `A Horror set the ${t.type === 'thornheart' ? 'Thornheart' : 'tree'} at ${t.x + 1},${t.y + 1} on fire.`, 'bad');
    }
    const fallenUnits = s.units.filter(e => e.hp <= 0);
    const fallenTrees = s.trees.filter(e => e.hp <= 0);
    const fallenRituals = s.rituals.filter(e => e.hp <= 0);
    const fallenBuildings = s.buildings.filter(e => e.hp <= 0);
    s.units = s.units.filter(e => e.hp > 0);
    s.trees = s.trees.filter(e => e.hp > 0);
    s.rituals = s.rituals.filter(e => e.hp > 0);
    s.buildings = s.buildings.filter(e => e.hp > 0);
    fallenUnits.forEach(e => fallen(s, e));
    if (fallenTrees.length) say(s, `Demons tore down ${fallenTrees.length} tree${fallenTrees.length === 1 ? '' : 's'}.`, 'bad', ['tree3', 'Trees torn down', fallenTrees[0].x, fallenTrees[0].y]);
    if (fallenRituals.length) say(s, 'Demons broke a ritual. The corruption stays.', 'bad', ['ritual', 'Ritual broken', fallenRituals[0].x, fallenRituals[0].y]);
    fallenBuildings.forEach(e => say(s, `Demons destroyed your ${BUILDINGS[e.type].name}.`, 'bad', e.type !== 'chapel' && [e.type, `${BUILDINGS[e.type].name} destroyed`, e.x, e.y])); // a Chapel has its own alert
    fallenBuildings.filter(e => e.type === 'chapel').forEach(e => {
      desecrate(s, e);
      if (s.units.some(u => u.chapelId === e.id)) say(s, 'The Paladin\'s Chapel has fallen, and holy ground no longer gives him strength.', 'bad');
    });
    if (!capital(s)) {
      s.over = 'lost';
      say(s, 'Your capital has fallen.', 'bad');
      return events;
    }

    // 6. Corruption near your people spawns demons.
    const anchors = [...s.buildings, ...s.trees];
    let spawned = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const risk = riseRisk(s, x, y, anchors, true);
      if (!risk || rand(s) >= risk.chance) continue;
      const dump = dumpAt(s, x, y);
      if (dump) {
        const born = releaseDemon(s, dump, risk.type);
        if (born) say(s, `${born.type === 'imp' ? 'An' : 'A'} ${DEMONS[born.type].name} escaped the dump at ${x + 1},${y + 1}.`, 'bad', [born.type, 'Demon escaped a dump', x, y]);
      } else if (spawnDemon(s, x, y, risk.type)) spawned++;
    }
    siegeStep(s, watch);
    for (const d of [...s.dumps]) {
      if (!d.peak) continue;
      if (--d.erupt > 0) {
        if (d.erupt === 1) say(s, `The dump at ${d.x + 1},${d.y + 1} is rumbling. It erupts next turn.`, 'bad');
        continue;
      }
      // Mining can empty the pile, but the peak has already awakened the whole wave.
      const str = dumpStrength(d);
      const blast = { x: d.x, y: d.y, born: [], spilled: [], hurt: [] };
      watch('eruption', blast);
      const kinds = {};
      for (const type of DELVE[str].wave) {
        const born = releaseDemon(s, d, type);
        if (!born) break;
        blast.born.push({ ...born });
        const name = DEMONS[born.type].name;
        kinds[name] = (kinds[name] || 0) + 1;
      }
      const burst = Object.entries(kinds).map(([k, n]) => `${n} ${k}${n === 1 ? '' : 's'}`).join(' and ') || 'no demons';
      const r = str >= 4 ? 2 : 1;
      let spilled = 0;
      for (let y = d.y - r; y <= d.y + r; y++) for (let x = d.x - r; x <= d.x + r; x++) {
        if (!inMap(x, y) || isDump(s, x, y) || isScar(x, y) || tile(s, x, y).t === 'water' || entityAt(s, x, y)) continue;
        const t = tile(s, x, y);
        if (t.c < Math.min(4, str) && d.pile > 0) { t.c++; d.pile--; spilled++; blast.spilled.push([x, y]); }
      }
      let hit = 0;
      const golem = s.units.find(u => u.type === 'golem' && dist(u.x, u.y, d.x, d.y) <= 1);
      const scorched = golem ? [] : s.units.filter(u => !UNITS[u.type].blastproof && dist(u.x, u.y, d.x, d.y) <= 1);
      const damage = DELVE[str].damage;
      const burn = e => { e.hp -= damage; blast.hurt.push({ to: e.id, dmg: damage }); };
      scorched.forEach(burn);
      if (golem) burn(golem); // it takes the blast once, for every building and troop there
      else for (const b of s.buildings) if (dist(b.x, b.y, d.x, d.y) <= 1) { burn(b); hit++; }
      d.peak = d.pile;
      tile(s, d.x, d.y).c = dumpStrength(d);
      blast.pile = d.pile;
      say(s, `The dump at ${d.x + 1},${d.y + 1} erupted: ${burst} burst out and ${spilled} corruption spilled back onto the land${hit ? `, shaking ${hit} building${hit === 1 ? '' : 's'}` : ''}. ${d.pile ? `It has ${d.pile} corruption left.` : 'It is empty.'}`, 'bad', ['erupting', 'Dump erupted', d.x, d.y]);
      if (golem) {
        say(s, `Your Rune Golem took the blast for everyone around it${golem.hp > 0 ? '' : ' and crumbled'}.`, golem.hp > 0 ? 'good' : 'bad', golem.hp <= 0 && ['golem', 'Rune Golem fell', golem.x, golem.y]);
      }
      scorched.forEach(u => { if (u.hp <= 0) say(s, `The blast killed your ${UNITS[u.type].name}.`, 'bad', [u.type, `${UNITS[u.type].name} fell`, u.x, u.y]); else if (u.type === 'ironguard' && str >= RANKS.ironguard.strength) earn(s, u); });
      s.units = s.units.filter(u => u.hp > 0);
      d.erupt = eruptEvery(d);
      const wrecked = s.buildings.filter(b => b.hp <= 0);
      s.buildings = s.buildings.filter(b => b.hp > 0);
      wrecked.forEach(b => say(s, `The eruption destroyed your ${BUILDINGS[b.type].name}.`, 'bad', [b.type, `${BUILDINGS[b.type].name} destroyed`, b.x, b.y]));
      if (!capital(s)) { s.over = 'lost'; say(s, 'Your capital has fallen.', 'bad'); return events; }
    }
    clearSpent(s);

    // 7. Unguarded clean land next to strong corruption slowly sours again.
    const land = territory(s);
    const souring = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = tile(s, x, y);
      if (t.t === 'water' || t.c > 0 || t.h > 0 || land.has(idx(x, y)) || entityAt(s, x, y) || isDump(s, x, y)) continue;
      let strong = false;
      for (let dy = -1; dy <= 1 && !strong; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (inMap(x + dx, y + dy) && tile(s, x + dx, y + dy).c >= 3) { strong = true; break; }
      }
      if (strong && rand(s) < 0.04) souring.push(t);
    }
    souring.forEach(t => { t.c = 1; });

    // 8. Resolve exposure after purification, before new recruits arrive.
    const exposure = [];
    for (const u of s.units) {
      const threatened = s.demons.some(d => dist(d.x, d.y, u.x, u.y) <= 1);
      douse(s, u);
      if (u.fire) {
        u.hp -= FIRE.treant;
        if (u.hp <= 0) {
          say(s, 'A Treant burned to death.', 'bad', ['treant', 'Treant burned', u.x, u.y]);
          continue;
        }
      }
      const ground = groundHealth(s, u);
      const exposed = s.faction !== 'undead' && tile(s, u.x, u.y).c > 0;
      const scorch = u.scorch ? 1 : 0;
      if (scorch && --u.scorch === 0) delete u.scorch;
      if (ground < 0 || scorch) exposure.push({ u, dmg: Math.max(0, -ground) + scorch, scorch });
      const heal = threatened || exposed || u.fire || scorch || UNITS[u.type].noHeal ? 0 : 1;
      u.hp = Math.min(maxHp(u), u.hp + heal + Math.max(0, ground));
      if (u.type === 'warden' && nearMoonwell(s, u)) earn(s, u);
      u.moved = false; delete u.struck; delete u.countered; delete u.endured;
    }
    if (exposure.length) watch('exposure', exposure.map(({ u, dmg }) => ({ to: u.id, dmg })));
    for (const { u, dmg, scorch } of exposure) {
      const burned = u.hp <= scorch;
      u.hp -= dmg;
      if (burned) {
        if (u.carry) spill(s, u);
        say(s, `Hellfire killed your ${unitName(u)}.`, 'bad', [u.type, `${unitName(u)} lost to Hellfire`, u.x, u.y]);
      } else if (u.hp <= 0) say(s, `Corruption killed your ${unitName(u)}.`, 'bad', [u.type, `${unitName(u)} lost to corruption`, u.x, u.y]);
    }
    s.units = s.units.filter(u => u.hp > 0);
    for (const b of s.buildings) { if (!b.fire) b.hp = Math.min(BUILDINGS[b.type].hp, b.hp + 1); b.used = 0; }
    s.turn++;
    // Only surviving buildings deploy recruits, after combat and before the player acts.
    for (const b of s.buildings) {
      if (!b.training) continue;
      const spot = freeNeighbor(s, b.x, b.y, troopFree);
      if (!spot) { b.training.blocked = true; continue; }
      const { type } = b.training, [x, y] = spot;
      delete b.training;
      s.units.push({ id: s.nextId++, type, x, y, hp: UNITS[type].hp, moved: false });
      say(s, `${UNITS[type].name} ready at ${x + 1},${y + 1}.`, 'good', [type, `${UNITS[type].name} ready`, x, y]);
    }

    if (s.siege.state === 'broken') {
      // The broken Scar has no strength left to surge.
    } else if (s.turn % SURGE_EVERY === 0) {
      let raised = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const t = tile(s, x, y);
        if (t.c > 0 && t.c < 4 && !isDump(s, x, y) && Math.hypot(x - CENTER, y - CENTER) <= 4.5) { t.c++; raised++; }
      }
      say(s, `Blight surge: ${raised} tiles around the Scar grew stronger.`, 'bad');
    } else if (s.turn % SURGE_EVERY === SURGE_EVERY - 1) {
      say(s, 'The Scar is stirring. A blight surge comes next turn.', 'bad');
    }
    if (spawned) say(s, `${spawned} demon${spawned === 1 ? '' : 's'} crawled out of the corruption.`, 'bad');

    const scarLeft = scarRemaining(s);
    if (scarLeft === 0) {
      s.over = 'won';
      say(s, `The Scar is clean. You reclaimed the land in ${s.turn - 1} turns.`, 'good');
    }
    events.crystals = s.res.c - startC;
    return events;
  }

  // What ending the turn now would bring in, apart from the shards of slain demons. It plays the turn on a copy, so it can't disagree with the rules.
  function income(s) { return s.over ? { c: 0, stone: 0, wood: 0, food: 0 } : endTurn(structuredClone(s)).income; }

  function siegeStep(s, watch) {
    const g = s.siege;
    if (g.state === 'dormant') {
      // Only something you place wakes it, so you choose when the siege starts.
      const near = [...s.buildings, ...s.trees, ...s.rituals].some(e => dist(e.x, e.y, CENTER, CENTER) <= 3);
      if (!near) return;
      g.state = 'active'; g.next = 2;
      say(s, `The Scar awakens. ${WAVES.length} waves of defenders will rise, the first in 2 turns. It can't be cleansed until they all fall.`, 'bad', ['scar', 'The Scar awakens', CENTER, CENTER]);
      return;
    }
    const open = g.state === 'broken';
    if ((open || g.wave < WAVES.length) && --g.next <= 0) {
      const wave = open ? scarWave(s) : WAVES[g.wave];
      if (!wave.length) return; // Cleansing on the deadline beats the eruption.
      const spots = [];
      for (let r = 0; r <= 3 && spots.length < wave.length; r++) {
        const ring = [];
        for (let y = CENTER - r; y <= CENTER + r; y++) for (let x = CENTER - r; x <= CENTER + r; x++) {
          if (dist(x, y, CENTER, CENTER) === r && !blocked(s, x, y) && !tile(s, x, y).h) ring.push([x, y, rand(s)]);
        }
        ring.sort((a, b) => a[2] - b[2]).forEach(p => spots.push(p));
      }
      // Only the Prince's original defenders hunt Chapels and block cleansing.
      wave.slice(0, spots.length).forEach((type, i) => s.demons.push({ id: s.nextId++, type, x: spots[i][0], y: spots[i][1], hp: DEMONS[type].hp, siege: !open }));
      if (open) {
        g.next = REAWAKEN;
        const count = Math.min(wave.length, spots.length);
        if (count) say(s, `The Scar reawakened. ${count} demon${count === 1 ? '' : 's'} rose. Keep cleansing to end the eruptions.`, 'bad', ['scar', 'The Scar reawakened', CENTER, CENTER]);
        else say(s, 'The Scar stirred, but there was no room for demons to rise.', 'good');
        return;
      }
      g.wave++;
      const n = t => wave.filter(e => e === t).length, f = n('fiend'), h = n('horror');
      say(s, `Siege wave ${g.wave} of ${WAVES.length}: ${[f && `${f} Fiends`, h && `${h} Horrors`, n('prince') && 'the Demon Prince'].filter(Boolean).join(' and ')} rose from the Scar.`, 'bad', [n('prince') ? 'prince' : 'horror', `Siege wave ${g.wave} rose`, CENTER, CENTER]);
      if (g.wave < WAVES.length) g.next = WAVE_GAP;
    } else if (g.wave < WAVES.length && g.next === 1) {
      say(s, `The Scar is gathering wave ${g.wave + 1} of ${WAVES.length}. It rises next turn.`, 'bad');
    }
    if (!open && g.wave === WAVES.length && !s.demons.some(d => d.siege)) {
      g.state = 'broken';
      g.next = REAWAKEN;
      say(s, `The last defender has fallen. Cleanse the Scar! It will erupt every ${REAWAKEN} turns until it is clean.`, 'good', ['scar', 'The Scar is open', CENTER, CENTER]);
      if (s.faction === 'elves') {
        say(s, 'The Great Bloom begins. Elder roots now reach 3 tiles into the Scar instead of 2.', 'good', ['tree3', 'The Great Bloom', CENTER, CENTER]);
        watch('bloom');
      }
    }
  }
  function siegeLeft(s) { return s.demons.filter(d => d.siege).length; }

  function scarWave(s) {
    const left = scarRemaining(s);
    if (left > 30) return ['horror', 'fiend', 'fiend'];
    if (left > 15) return ['horror', 'fiend'];
    return left ? ['fiend'] : [];
  }

  function scarRemaining(s) {
    let n = 0;
    for (let y = CENTER - 1; y <= CENTER + 1; y++) for (let x = CENTER - 1; x <= CENTER + 1; x++) n += tile(s, x, y).c;
    return n;
  }
  function turnsToSurge(s) { return SURGE_EVERY - (s.turn % SURGE_EVERY); }

  const api = {
    W, H, CENTER, RESOURCES, FACTIONS, generateMap, MAPS, visibility, reveal, BUILDINGS, UNITS, DEMONS, TREE, FIRE, TREANT, RITUAL, HOLY, DESECRATION,
    newGame, endTurn, income, danger, riseRisk, tile, territory, entityAt, isScar, isDump, dumpAt, openDump, DUMP_CAP, dumpStrength, eruptEvery, dist, idx, touchesWater,
    buildProblem, build, preview, recruitProblem, recruit, moveTargets, moveUnit, strikeTargets, strike, strikeDamage, shardDrop, pressBonus, PRESS, exchange, XP, level,
    dumpProblem, setDump, liftProblem, lift, liftsLeft, DELVE, delveTier,
    ritualProblem, startRitual, ritualTurns, chapelLinks, idleChapel, CONSECRATION, consecrateProblem, consecrationArea, consecrate,
    plantProblem, plant, wakeProblem, wake, wakesLeft,
    SKELETON, RANKS, isKnight, unitName, COLOSSUS, maxHp, attackOf, isSworn, fuseProblem, fuse, fuseGroup, raiseProblem, raise, raisesLeft, commandLimit, restProblem, layToRest, restsLeft,
    scarRemaining, scarWave, REAWAKEN, turnsToSurge, costText, shortOf, capital, WAVES, siegeLeft, demonAttack, counterPercent, counterDamage, countersLeft, nearMoonwell, groundHealth, isGuard, dwarfDefense,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(this);
