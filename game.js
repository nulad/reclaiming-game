// The Reclaiming: screen, drawing and input. Rules live in rules.js.
(function () {
  'use strict';
  const R = window.Rules;
  const $ = id => document.getElementById(id);

  const FACTION_STYLE = {
    dwarves: { color: '#d08a45', light: '#f0b678', terrain: 'Mountains', speed: 'Fastest', danger: 'Huge demons later' },
    humans: { color: '#6f94e6', light: '#a9c2f5', terrain: 'Plains', speed: 'Middle', danger: 'Danger when you choose' },
    elves: { color: '#4fbf86', light: '#93e2b6', terrain: 'Lakes and rivers', speed: 'Slowest', danger: 'Small, steady attacks' },
    undead: { color: '#9a86c8', light: '#d9d3e6', terrain: 'Corrupted land', speed: 'Fast', danger: 'Demons between your walls' },
  };
  const SPOTLIGHT = {
    dwarves: {
      scene: 'ridge', lineup: ['hold', 'ironguard', 'thunderer', 'golem'], speaker: 'Lodge Foreman',
      quote: 'Our dead still lie beneath those blackened valley roads. We shall bury the blight in mountains of slag. Lock your shields against what crawls out.',
    },
    humans: {
      scene: 'plains', lineup: ['keep', 'spearman', 'archer', 'paladin'], speaker: 'Sworn Paladin',
      quote: 'Our priests kneel in the ashes of what were once golden fields. Hold the line. The demons hear our prayers, and holy ground does not last forever.',
    },
    elves: {
      scene: 'forest', lineup: ['grove', 'warden', 'treant', 'tree3'], speaker: 'Circle Elder',
      quote: 'Where clear water threads through the charred remains of our forests, we shall plant anew. Every tree we wake marches to war, never to take root again.',
    },
    undead: {
      scene: 'scar', lineup: ['athenaeum', 'skeleton', 'lich', 'colossus'], speaker: 'Athenaeum Archivist',
      quote: 'The corruption claimed every scholar in our halls. A considerable inconvenience. Now our Skeletons bear its weight. Shatter their bones, and the land suffers anew.',
    },
  };
  // How big each sprite is drawn, in tiles. Everything else fills one tile.
  const SIZE = { hold: 1.15, keep: 1.15, grove: 1.15, athenaeum: 1.15, golem: 1.2, paladin: 1.15, colossus: 1.25, treant: 1.2, imp: 0.75, horror: 1.1, prince: 1.6, tree1: 0.6, tree2: 0.9, tree3: 1.1 };
  const POWER = {
    dwarves: { name: 'Geomancy · Deep Delve', text: 'Each Lodge lifts 4 corruption per turn within 3 tiles. At 40, the dump closes and you must mark another. Deep Mines dig 5 each, earning more crystals from fuller piles. Any corruption left can release a demon nearby, even far from your settlement. Each escape drains the pile. Demons from dumps leave no crystal shards. The highest pile since the last eruption determines the next wave and blast, even if you mine it empty. After the blast, pressure resets to what remains. A spent closed dump becomes clean land. A Rune Golem beside the dump absorbs the blast for nearby troops and buildings but never heals. An Ironguard surviving a blast of strength 2 or more becomes a blastproof Runeguard.' },
    humans: { name: 'Rituals and holy ground', text: 'A Chapel cleanses a 3×3 patch within 3 tiles in 3 turns. Demons rise to interrupt the priests. Success leaves crystals and 6 turns of holy ground: troops deal 2 more damage and corruption cannot creep back. A demon that survives the ground’s 1 damage breaks the blessing. Consecration renews faded blessings without waking demons or cleansing corruption. A Spearman who slays a demon on holy ground becomes a Templar. Link Chapels within 4 tiles of the Keep or another linked Chapel for Divine Communion and one Paladin. He gains 7 damage on holy ground while his Chapel stands. Scar defenders hunt Chapels first. A fallen Chapel corrupts nearby holy ground and releases 2 Horrors.' },
    elves: { name: 'The waking forest', text: `Plant one sapling per turn for 2 wood. All saplings need clean land directly beside water or a linked Moonwell. Start a Moonwell on water or its bank, then chain wells up to 3 tiles apart. Trees drink corruption at age 4 and become elders at age 9, reaching 2 tiles. You earn one crystal only when roots remove the last corruption from a tile. Elders can seed extra saplings without using your planting. After the siege, the Great Bloom extends elder roots 3 tiles into the Scar. Wardens deal half damage to Horrors. To earn the Moon’s Blessing and become a Moonwarden, a Warden must slay a demon and end ${R.RANKS.warden.need} turns within ${R.BUILDINGS.moonwell.reach} tiles of a Moonwell, in either order. Spend 20 crystals near a Waking Circle to wake an elder permanently as a Treant. Horrors ignite trees and Treants. Trees beside water never burn. Move burning Treants beside water or within 3 tiles of a Moonwell.` },
    undead: { name: 'The carried corruption', text: `You can build on corrupted land, but that stirs it: demons rise ${R.SKELETON.stir} times as often within 3 tiles of your buildings. Each Ossuary can raise up to ${R.BUILDINGS.ossuary.raises} Skeletons per turn for free. Each Skeleton takes all the corruption from its tile, leaving clean land where no demon can rise. The more it carries, the stronger it is. Each Ossuary commands ${R.SKELETON.command} Skeletons, so to clean more, lay one to rest near a Scriptorium and its corruption becomes crystals. If a Skeleton falls, everything it carried spills back onto the land. Four Skeletons near an Ossuary can fuse for good into one Bone Colossus, which carries all their corruption, draws every demon beside it, and frees their place under your command. A Skeleton that slays a demon on corrupted land draws 1 corruption out of its tile. At ${R.SKELETON.knightAt} it becomes a Bone Knight, and every blow against it does ${R.SKELETON.armour} less damage.` },
  };

  let G = null;                 // rules state
  const ui = { sel: null, mode: null, unitId: null, toast: '', toastBad: false, vis: null,
    menu: null, build: null, passed: new Set(), guard: new Set(), armed: 0, news: [], spots: new Map(), peek: null, lens: false, danger: null, // the next-action button; see todo()
    map: R.MAPS[Math.floor(Math.random() * R.MAPS.length)], fog: true };
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const T = 72;                 // drawing units per tile, independent of camera zoom
  const camera = { x: 0, y: 0, size: 0 };
  const mini = $('mini').getContext('2d');
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  let play = null;              // the turn being played back, if any
  let flash = false;            // draw sprites white
  const sheet = new Image();
  sheet.onload = () => { if (G) draw(); else drawLineup(); };
  sheet.src = window.ART.src;
  document.documentElement.style.setProperty('--art', `url("${window.ART.src}")`);
  function icon(name, px) { // a sprite inside the page's text
    const [x, y, w, h] = window.ART.at[name], k = px / Math.max(w, h);
    return `<i class="art" style="width:${w * k}px;height:${h * k}px;background-size:${window.ART.width * k}px auto;background-position:${-x * k}px ${-y * k}px"></i>`;
  }

  // ---------- start screen ----------
  function renderMapbar() {
    $('mapNum').textContent = ui.map;
    $('mapNote').textContent = ui.map === 0 ? '(the handmade map)' : R.MAPS.includes(ui.map) ? '(tested fair)' : '(untested)';
    $('mapInput').value = ui.map;
  }
  $('newMap').onclick = () => {
    let m = ui.map;
    while (m === ui.map && R.MAPS.length > 1) m = R.MAPS[Math.floor(Math.random() * R.MAPS.length)];
    ui.map = m; renderMapbar();
  };
  $('mapInput').onchange = () => {
    const m = Math.floor(Number($('mapInput').value));
    if (Number.isFinite(m) && m >= 0 && m < 1e9) ui.map = m;
    renderMapbar();
  };
  $('fogToggle').onchange = () => { ui.fog = $('fogToggle').checked; };
  $('settings').onclick = () => $('mapSettings').showModal();
  $('readGuide').onclick = () => $('fieldGuide').showModal();
  function spotlight(key) {
    const stage = $('stage'), previous = stage.firstElementChild;
    if (previous?.dataset.faction === key) return;
    const { scene, lineup, speaker } = SPOTLIGHT[key];
    for (const button of $('factions').children) button.setAttribute('aria-pressed', button.value === key);
    for (const quote of $('quotes').children) quote.setAttribute('aria-hidden', quote.dataset.faction !== key);
    $('spotlight').style.setProperty('--fc', FACTION_STYLE[key].light);
    const next = document.createElement('div');
    next.className = 'lineup';
    next.dataset.faction = key;
    next.style.setProperty('--scene', `url("${window.ART[scene]}")`);
    next.append(...lineup.map((name, i) => {
      const figure = document.createElement('canvas');
      const [, , w, h] = window.ART.at[name], scale = [108, 76, 86, 122][i] / Math.max(w, h);
      figure.dataset.name = name;
      // The outer third is transparent room for raised weapons and the Lich's hover.
      figure.width = w * 3;
      figure.height = h * 3;
      figure.style.width = `${w * scale}px`;
      figure.style.height = `${h * scale}px`;
      return figure;
    }));
    // Keep just the last visible army above the new one, even on rapid switches.
    stage.replaceChildren(next);
    if (previous && !calm.matches) {
      stage.append(previous);
      previous.onanimationend = previous.onanimationcancel = () => previous.remove();
    }
    drawLineup();
    $('people').textContent = R.FACTIONS[key].name;
    $('speaker').textContent = speaker;
    $('playFaction').textContent = `Play as ${R.FACTIONS[key].name}`;
    $('playFaction').onclick = () => startGame(key);
  }
  function drawLineup() {
    if (!sheet.naturalWidth) return;
    let seed = 0;
    for (const figure of $('stage').firstElementChild.children) {
      const name = figure.dataset.name, g = figure.getContext('2d');
      // Project a standing tile into the portrait, with the feet anchored and room to sway.
      const { left, top, dw, dh } = place(name, 1, 1, 0.98);
      const sx = figure.width * 2 / (3 * dw), sy = figure.height * 2 / (3 * dh);
      g.resetTransform();
      g.clearRect(0, 0, figure.width, figure.height);
      g.setTransform(sx * dpr, 0, 0, sy * dpr, figure.width / 6 - left * sx, figure.height / 6 - top * sy);
      if (IDLE[name]) stand(name, 1, 1, 0.98, seed, g);
      else alive(name, seed, 1, 1, g);
      seed++;
    }
  }
  function renderStart() {
    renderMapbar();
    for (const key of Object.keys(SPOTLIGHT)) {
      const f = R.FACTIONS[key], st = FACTION_STYLE[key];
      const pick = document.createElement('button');
      pick.value = key;
      pick.textContent = f.name;
      pick.style.setProperty('--fc', st.light);
      pick.onclick = () => spotlight(key);
      $('factions').appendChild(pick);
      $('quotes').insertAdjacentHTML('beforeend', `<blockquote data-faction="${key}">“${SPOTLIGHT[key].quote}”</blockquote>`);
      $('factionGuide').insertAdjacentHTML('beforeend', `<details><summary>${f.name} · ${st.terrain}</summary>
        <b>Speed: ${st.speed} · ${st.danger}</b><p>${f.blurb}</p></details>`);
    }
    spotlight('humans');
  }
  function startGame(faction) {
    G = R.newGame(faction, undefined, ui.map);
    G.fog = ui.fog;
    ui.lens = false;
    ui.sel = [R.capital(G).x, R.capital(G).y];
    close(); ui.toast = ''; ui.passed.clear(); ui.guard.clear(); ui.news = [];
    $('sFoodWrap').hidden = faction === 'undead'; // the dead don't eat
    $('factionName').textContent = R.FACTIONS[faction].name;
    camera.size = 0;
    $('start').hidden = true; $('end').hidden = true; $('game').hidden = false;
    const st = FACTION_STYLE[faction];
    $('legend').innerHTML = [
      `<span>${icon('mountain', 16)}Mountains: stone</span>`,
      `<span>${icon('forest', 16)}Forest: wood</span>`,
      `<span>${icon('plains', 16)}Plains${faction === 'undead' ? '' : ': food'}</span>`,
      `<span><i class="sw" style="background:${st.light};border-radius:50%"></i>Disc under your troops (gold star = earned rank, blue shield = on guard)</span>`,
      `<span><i class="sw" style="background:#92e5ff;border-radius:50%"></i>Training: one troop per building, ready next turn. Build more to train in parallel.</span>`,
      `<span>${icon('corrupt', 16)}Corruption (number = strength)</span>`,
      ...['imp', 'fiend', 'horror', 'prince'].map(d => `<span>${icon(d, 22)}${R.DEMONS[d].name}</span>`),
      `<span><i class="sw" style="background:#e04a5e;border-radius:50%"></i>Disc under demons (gold ring = Scar defender)</span>`,
      `<span><i class="sw" style="background:transparent;border:1px solid #e6c36a"></i>Your land</span>`,
      `<span><i class="sw" style="background:transparent;border:1px dashed #ff5a6a"></i>The Scar</span>`,
      ...(faction === 'elves' ? [`<span><i class="sw" style="background:#ff6a2a"></i>On fire</span>`] : []),
      ...(faction === 'humans' ? [`<span><i class="sw" style="background:#d8b852"></i>Holy ground (number = turns until it fades)</span>`] : []),
      ...(faction === 'undead' ? [`<span><i class="sw" style="background:#6b2a86;border-radius:50%"></i>Corruption a Skeleton carries</span>`] : []),
      ...(G.fog ? [`<span><i class="sw" style="background:#121018"></i>Unexplored</span>`, `<span><i class="sw" style="background:#4a4552"></i>Out of sight</span>`] : []),
    ].join('');
    resize();
    render();
    canvas.focus();
    window.scrollTo(0, 0);
  }
  const cap = s => s[0].toUpperCase() + s.slice(1);

  // ---------- input ----------
  function modeProblem(mode, x, y) {
    if (mode === 'lift') return R.liftProblem(G, x, y);
    if (mode === 'ritual') return R.ritualProblem(G, x, y);
    if (mode === 'consecrate') return R.consecrateProblem(G, x, y);
    if (mode === 'plant') return R.plantProblem(G, x, y);
    if (mode === 'dump') return R.dumpProblem(G, x, y);
    if (mode === 'wake') return R.wakeProblem(G, x, y);
    if (mode === 'raise') return R.raiseProblem(G, x, y);
    if (mode === 'rest') return R.restProblem(G, x, y);
    if (mode === 'fuse') return R.fuseProblem(G, x, y);
    if (mode === 'build') return R.buildProblem(G, ui.build, x, y);
    return 'Unknown action';
  }
  function modeAct(mode, x, y) {
    if (mode === 'lift') return R.lift(G, x, y);
    if (mode === 'ritual') return R.startRitual(G, x, y);
    if (mode === 'consecrate') return R.consecrate(G, x, y);
    if (mode === 'plant') return R.plant(G, x, y);
    if (mode === 'dump') return R.setDump(G, x, y);
    if (mode === 'wake') return R.wake(G, x, y);
    if (mode === 'raise') return R.raise(G, x, y);
    if (mode === 'rest') return R.layToRest(G, x, y);
    if (mode === 'fuse') return R.fuse(G, x, y);
  }
  function close() { ui.mode = null; ui.unitId = null; ui.menu = null; ui.build = null; }
  function foes(u) { return R.strikeTargets(G, u.id).filter(d => !G.fog || ui.vis[R.idx(d.x, d.y)]); } // the demons you can see and it can hit
  function canAct(u) { return !u.moved || foes(u).length > 0; }
  function order(u) {
    ui.mode = 'move'; ui.unitId = u.id; ui.sel = [u.x, u.y];
    show(u.x, u.y);
    const n = R.unitName(u), hit = foes(u).length;
    toast(u.moved ? `Tap a red demon to attack with the ${n}. Left alone, it strikes when the turn ends.` : hit ? `Tap a red demon to attack, or a blue tile to move the ${n} first.` : `Pick a highlighted tile to move the ${n}.`);
  }
  function attackWith(u, d) {
    const board = calm.matches ? null : structuredClone(G), foe = R.DEMONS[d.type].name, name = R.unitName(u);
    const last = G.log.at(-1);
    const r = R.strike(G, u.id, d.id);
    close();
    if (!r.ok) { toast(r.msg, true); return finish(); }
    ui.guard.delete(u.id);
    ui.news.push(...G.log.slice(G.log.lastIndexOf(last) + 1).filter(l => l.alert));
    const loss = r.slain ? `The ${foe} and your ${name} both fell.` : `The ${foe} killed your ${name} ${r.hits.some(h => h.reflect && !h.counter) ? 'with reflection' : 'on the counter'}.`;
    toast(u.hp <= 0 ? loss : r.slain ? `The ${name} slew the ${foe}.` : `The ${name} hit the ${foe} for ${r.dmg}. ${G.units.some(e => foes(e).includes(d)) ? `Order another troop onto it now for +${R.pressBonus(d)} damage.` : ''}`, u.hp <= 0);
    if (board) playBack([{ kind: 'duel', what: r.hits, board }]); else finish();
  }
  let toastTimer;
  function toast(msg, bad) {
    clearTimeout(toastTimer);
    ui.toast = msg; ui.toastBad = !!bad;
    if (msg && !openTask()) toastTimer = setTimeout(() => { ui.toast = ''; $('toast').textContent = ''; }, 5000);
  }

  function handleTile(x, y, touch) {
    if (!G || G.over) return;
    // A finger can't hover, so its first tap on a spot previews the building and the second builds it.
    const first = touch && ui.mode === 'build' && ui.spots.has(R.idx(x, y)) && !(ui.sel[0] === x && ui.sel[1] === y);
    ui.sel = [x, y]; ui.menu = null;
    if (first) return render();
    if (ui.mode === 'move') {
      const mover = G.units.find(u => u.id === ui.unitId), foe = foes(mover).find(d => d.x === x && d.y === y);
      if (foe) return attackWith(mover, foe);
      const { ok, path } = R.moveUnit(G, ui.unitId, x, y);
      ui.mode = null; ui.unitId = null;
      if (ok) {
        ui.guard.delete(mover.id); toast('Moved.');
        ui.vis = R.reveal(G); // the move may have brought demons into sight
        if (foes(mover).length) order(mover);
        if (!calm.matches) return playBack([{ kind: 'walk', what: { id: mover.id, path }, board: structuredClone(G) }]);
        return finish();
      }
    } else if (ui.mode) {
      const p = modeProblem(ui.mode, x, y);
      if (p) {
        // A tap that is not a valid target leaves the action and selects the tile instead.
        ui.mode = null;
        const u = G.units.find(e => e.x === x && e.y === y);
        if (u && canAct(u)) order(u);
        else toast(p, true);
        return finish();
      }
      if (ui.mode === 'build') return build(ui.build, x, y);
      const before = R.tile(G, x, y).c, crystals = G.res.c;
      const scene = !calm.matches && ['lift', 'raise', 'wake', 'fuse', 'consecrate'].includes(ui.mode) && {
        kind: ui.mode, board: structuredClone(G), what: { x, y, before },
      };
      const result = modeAct(ui.mode, x, y);
      if (ui.mode === 'lift') {
        const d = G.dumps.at(-1);
        toast(`Dump ${d.pile}/${R.DUMP_CAP} · Peak ${d.peak} · ${waveText(R.dumpStrength(d))} in ${d.erupt} turn${d.erupt === 1 ? '' : 's'}.`);
      } else if (ui.mode === 'dump') toast('Dump chosen. Now lift soil onto it.');
      else if (ui.mode === 'ritual') toast(`${result.turns === 2 ? 'Divine Communion' : 'Ritual started'}. Guard the priests for ${result.turns} turns.`);
      else if (ui.mode === 'consecrate') {
        if (scene) { scene.kind = 'bless'; scene.what = [{ x, y, ground: result.ground }]; }
        toast(`Renewed ${result.ground.length} tile${result.ground.length === 1 ? '' : 's'} for ${R.HOLY.turns} turns.`);
      }
      else if (ui.mode === 'plant') toast('Sapling planted.');
      else if (ui.mode === 'wake') toast('The tree woke as a Treant. It can move next turn.');
      else if (ui.mode === 'raise') toast(`A Skeleton rose carrying ${before} corruption. It can move next turn.`);
      else if (ui.mode === 'rest') toast(`Laid to rest for ${G.res.c - crystals} crystal${G.res.c - crystals === 1 ? '' : 's'}.`);
      else if (ui.mode === 'fuse') toast('Four Skeletons fused into a Bone Colossus. It can move next turn.');
      const keep = ((ui.mode === 'raise' || ui.mode === 'rest') && anyTarget(ui.mode)) || (ui.mode === 'lift' && R.liftsLeft(G) > 0) || (ui.mode === 'wake' && G.trees.some(t => !R.wakeProblem(G, t.x, t.y)));
      if (!keep) ui.mode = null;
      if (scene) return playBack([scene]);
      return finish();
    }
    const u = G.units.find(e => e.x === x && e.y === y);
    if (u && canAct(u)) order(u);
    else toast('');
    finish();
  }
  function anyTarget(mode) { for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++) if (!modeProblem(mode, x, y)) return true; return false; }
  function setMode(mode) {
    if (ui.mode === mode) { close(); toast(''); }
    else {
      close(); ui.mode = mode;
      toast({ lift: 'Tap a corrupted tile near a Geomancer Lodge.', dump: 'Tap the tile that will hold the dump. Pick it with care: it will spawn demons.', ritual: 'Choose a corrupted tile. Numbers show turns to cleanse.', consecrate: 'Spend 4 crystals. Numbers show tiles renewed in a 3×3 patch.', plant: 'Tap a highlighted tile to plant a sapling.', wake: 'Tap a highlighted elder tree. It leaves the forest for good.', raise: 'Tap a corrupted tile near an Ossuary. Stronger corruption makes a stronger Skeleton.', rest: 'Tap a highlighted Skeleton. You lose the soldier and gain its crystals.', fuse: 'Tap a highlighted Skeleton. It and the three nearest to it fuse for good.' }[mode]);
    }
    render();
  }
  function endTurn() {
    if (!G || G.over || play) return;
    close(); ui.passed.clear();
    const phases = [], last = G.log[G.log.length - 1];
    R.endTurn(G, calm.matches ? undefined : (kind, what) => phases.push({ kind, what, board: structuredClone(G) }));
    ui.news = G.log.slice(G.log.lastIndexOf(last) + 1).filter(l => l.alert);
    $('alerts').scrollTo(0, 0);
    toast(`Turn ${G.turn} begins.`);
    playBack(phases);
  }

  // ---------- the next-action button ----------
  // Everything you can still do this turn, most pressing first. The button opens these one by one and only then ends the turn.
  // Pressing on passes over the open one until next turn.
  const TASKS = {
    dwarves: [['dump', 'Choose a dump', 'dump'], ['lift', 'Lift soil', 'lodge']],
    humans: [['ritual', 'Begin a ritual', 'ritual'], ['consecrate', 'Consecration', 'chapel']],
    elves: [['wake', 'Wake a tree', 'treant'], ['plant', 'Plant a sapling', 'tree1']],
    undead: [['rest', 'Lay one to rest', 'scriptorium'], ['raise', 'Raise a Skeleton', 'skeleton'], ['fuse', 'Fuse a Colossus', 'colossus']],
  };
  const ALERT = 3; // tiles at which a demon calls a guard back to you
  function spriteOf(u) { return R.isKnight(u) ? 'skeletonBig' : u.type; }
  function threatened(u) { return u.scorch || R.groundHealth(G, u) < 0 || G.demons.some(d => R.dist(d.x, d.y, u.x, u.y) <= ALERT && (!G.fog || ui.vis[R.idx(d.x, d.y)])); }
  function firstTarget(problem) { for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++) if (!problem(x, y)) return [x, y]; return null; }
  function buildSpot(type) { return R.shortOf(G, R.BUILDINGS[type].cost) ? null : firstTarget((x, y) => R.buildProblem(G, type, x, y)); }
  function todo() {
    const list = [], add = (id, label, icon, at, go) => { if (!ui.passed.has(id)) list.push({ id, label, icon, at, go }); };
    const movers = G.units.filter(u => (!ui.guard.has(u.id) || threatened(u)) && (foes(u).length || R.moveTargets(G, u.id).length));
    const move = u => add(`unit ${u.id}`, foes(u).length ? `${R.unitName(u)} can attack` : `Move ${R.unitName(u)}`, spriteOf(u), [u.x, u.y], () => order(u));
    movers.filter(threatened).sort((a, b) => !!foes(b).length - !!foes(a).length).forEach(move);
    for (const [mode, label, icon] of TASKS[G.faction]) {
      if (mode === 'dump' && !G.buildings.some(b => b.type === 'lodge')) continue; // nothing to fill it with yet
      const at = firstTarget((x, y) => modeProblem(mode, x, y));
      if (at) add(mode, label, icon, at, () => setMode(mode));
    }
    if (R.FACTIONS[G.faction].buildings.some(buildSpot)) add('build', 'Build', 'quarry', null, () => { ui.menu = 'build'; toast('Pick what to build.'); });
    const front = [...G.buildings].sort((a, b) => R.dist(a.x, a.y, R.CENTER, R.CENTER) - R.dist(b.x, b.y, R.CENTER, R.CENTER));
    const asked = new Set(); // one reminder for each kind of building, from the one nearest the Scar
    for (const b of front) {
      const can = (R.BUILDINGS[b.type].recruits || []).filter(t => !R.recruitProblem(G, b.id, t));
      if (!can.length || asked.has(b.type)) continue;
      asked.add(b.type);
      add(`train ${b.type}`, { lodge: 'Carve a Golem', chapel: 'Swear in a Paladin' }[b.type] || 'Train troops', can[0], [b.x, b.y], () => { ui.menu = `train ${b.type}`; ui.sel = [b.x, b.y]; toast(`Pick who to train at this ${R.BUILDINGS[b.type].name}.`); });
    }
    movers.filter(u => !threatened(u)).forEach(move);
    return list;
  }
  function openTask() { return ui.mode === 'move' ? `unit ${ui.unitId}` : ui.mode || ui.menu; }
  function next() {
    if (!G || G.over || play) return;
    const open = openTask();
    if (open) ui.passed.add(open);
    const list = todo();
    if (!list.length) {
      if (performance.now() - ui.armed > 400) endTurn(); // a hurried double press must not end the turn
      return;
    }
    close(); list[0].go();
    if (list.length === 1) ui.armed = performance.now();
    render();
    if (list[0].at && ui.mode !== 'move') show(...list[0].at);
  }
  function show(x, y) {
    camera.x = x + 0.5;
    camera.y = y + 0.5;
    if (!play && ui.vis) draw();
  }
  // ---------- placement preview ----------
  const BADGE = { lodge: 'corruption in reach', mine: 'crystals a turn', chapel: 'tiles ready for a ritual', tower: 'buildings in range', spire: 'buildings in range', thornheart: 'demons in range', circle: 'elder trees in reach', moonwell: 'Treants it would newly heal', ossuary: 'corruption in reach', scriptorium: 'crystals from Skeletons in reach' };
  // The game as you know it: land out of sight as you last saw it, and unexplored land as clean.
  function known() { return G.fog ? { ...G, tiles: G.tiles.map((t, i) => ui.vis[i] ? t : { ...t, c: G.seen[i] ? G.mem[i] : 0 }), demons: G.demons.filter(d => ui.vis[R.idx(d.x, d.y)]) } : G; }
  // One spot in words. n is the number shown on its tile, good what you gain, bad what it risks.
  function spotOf(s, type, x, y) {
    const seen = ([tx, ty]) => !G.fog || G.seen[R.idx(tx, ty)], d = R.BUILDINGS[type], p = R.preview(s, type, x, y);
    const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
    const near = list => list.filter(e => R.dist(e.x, e.y, x, y) <= p.reach), c = ([tx, ty]) => R.tile(s, tx, ty).c;
    for (const k of ['works', 'stirred', 'land']) p[k] = p[k].filter(seen);
    p.land = p.land.filter(([tx, ty]) => R.tile(G, tx, ty).t !== 'water' && !R.isScar(tx, ty)); // only land you could use
    const good = [], bad = [], sum = p.works.reduce((n, at) => n + c(at), 0);
    p.n = null;
    if (d.reserve) { const [k, n] = Object.entries(d.prod)[0]; good.push(`+${n} ${k} a turn for ${d.reserve / n} turns`); }
    else if (type === 'lodge') { p.n = sum; good.push(sum ? `Reaches ${sum} corruption on ${many(p.works.length, 'tile')}` : 'No corruption in reach'); }
    else if (type === 'mine') { p.n = p.crystals; good.push(`+${many(p.crystals, 'crystal')} next turn`); }
    else if (type === 'chapel') {
      p.n = p.works.length;
      good.push(p.n ? `Can hold rituals on ${many(p.n, 'corrupted tile')}` : 'No corruption in reach for a ritual');
      if (p.link) {
        good.push(`links to your ${p.link.type === 'chapel' ? `Chapel at ${p.link.x + 1},${p.link.y + 1}` : 'Keep'}`);
        if (p.rejoined.length) good.push(`joins ${many(p.rejoined.length, 'cut-off Chapel')} again`);
      } else bad.push('No link to your Keep for Paladins or Divine Communion');
    } else if (type === 'thornheart') {
      const foes = near(s.demons);
      p.works = foes.map(d => [d.x, d.y]); p.n = foes.length;
      good.push(`${many(p.n, 'demon')} in range · 1 damage each turn · cannot root the same demon twice in a row`);
      if (foes.some(d => d.type === 'horror')) bad.push('A Horror can ignite it here');
    } else if (d.attack) {
      const foes = near(s.demons).length;
      p.works = near(G.buildings).map(b => [b.x, b.y]); p.n = p.works.length;
      good.push(`Has ${many(p.n, 'building')} in range${foes ? ` and ${many(foes, 'demon')} to shoot now` : ''}`);
    } else if (type === 'circle') { p.n = p.works.length; good.push(p.n ? `Has ${many(p.n, 'elder tree')} in reach to wake` : 'No elder tree in reach yet'); }
    else if (type === 'moonwell') {
      const wells = G.buildings.filter(b => b.type === 'moonwell'), treants = near(G.units.filter(u => u.type === 'treant')), wardens = near(G.units.filter(u => u.type === 'warden'));
      p.n = treants.filter(u => !wells.some(w => R.dist(w.x, w.y, u.x, u.y) <= p.reach)).length;
      p.works = [...treants, ...wardens].map(u => [u.x, u.y]);
      good.push(treants.length ? `Heals ${many(treants.length, 'Treant')} in reach${p.n < treants.length ? `, ${treants.length - p.n} already healed by another well` : ''}` : 'No Treant in reach now');
      if (wardens.length) good.push(`${many(wardens.length, 'Warden')} in reach can earn a rank here`);
    } else if (type === 'ossuary') { p.n = sum; good.push(sum ? `Reaches ${sum} corruption, the strongest tile holding ${Math.max(...p.works.map(c))}` : 'No corruption in reach', `commands ${R.SKELETON.command} more Skeletons`); }
    else if (type === 'scriptorium') { p.n = near(G.units.filter(u => u.type === 'skeleton')).reduce((n, u) => n + u.carry, 0); good.push(p.works.length ? `Has ${many(p.works.length, 'Skeleton')} in reach, worth ${many(p.n, 'crystal')}` : 'No Skeleton in reach now'); }
    else good.push(`Trains troops ${many(R.dist(x, y, R.CENTER, R.CENTER) - 1, 'tile')} from the Scar`);
    if (p.land.length) good.push(`claims ${many(p.land.length, 'new tile')}`);
    if (p.wakesScar) bad.unshift('Wakes the Scar and starts the siege');
    if (p.blast) bad.push('Every eruption of the dump beside it hits it');
    if (p.stirred.length) {
      const kinds = new Set(p.stirred.map(([, , kind]) => R.DEMONS[kind].name + 's'));
      bad.push(`Higher risk of ${[...kinds].join(' and ')} on ${many(p.stirred.length, 'tile')}`);
    }
    p.warn = p.wakesScar || (type === 'chapel' && !p.link);
    p.html = `${good.join(', ')}.${bad.map(b => ` <span class="risk">${b}.</span>`).join('')}`;
    return p;
  }
  function findSpots() {
    ui.spots = new Map();
    if (ui.mode !== 'build') return;
    const s = known();
    for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++) if (!R.buildProblem(G, ui.build, x, y)) ui.spots.set(R.idx(x, y), spotOf(s, ui.build, x, y));
  }
  function build(type, x, y) {
    const board = calm.matches ? null : structuredClone(G);
    const r = R.build(G, type, x, y);
    toast(r.ok ? `${R.BUILDINGS[type].name} built.` : r.msg, !r.ok);
    if (!r.ok) return render();
    close();
    if (!board) return render();
    show(x, y);
    playBack([{ kind: 'build', board, what: { type, x, y } }]);
  }
  function startBuild(type) {
    close(); ui.mode = 'build'; ui.build = type; findSpots();
    // begin on the most useful spot that carries no warning
    const [i] = [...ui.spots].sort(([, a], [, b]) => a.warn - b.warn || b.n - a.n)[0];
    ui.sel = [i % R.W, Math.floor(i / R.W)];
    toast(`${window.matchMedia('(hover: hover)').matches ? 'Point at a tile to see what you get. Click to build.' : 'Tap a tile to see what you get. Tap it again to build.'}${spotsDiffer() ? ` Numbers: ${BADGE[type]}.` : ''}`);
    render(); show(...ui.sel);
  }
  function drawSpots() {
    const most = Math.max(1, ...[...ui.spots.values()].map(p => p.n || 0));
    for (const [i, p] of ui.spots) {
      const x = i % R.W * T, y = Math.floor(i / R.W) * T, hue = p.warn ? '255, 180, 94' : '143, 211, 255';
      ctx.fillStyle = `rgba(${hue}, ${p.n === null ? 0.28 : 0.1 + 0.4 * p.n / most})`; ctx.fillRect(x, y, T, T);
      ctx.strokeStyle = `rgba(${hue}, 0.9)`; ctx.lineWidth = 1.5; ctx.strokeRect(x + 1.5, y + 1.5, T - 3, T - 3);
    }
  }
  // The building as it would stand there, how far it reaches, and what it would touch.
  function drawPreview() {
    const at = ui.peek || (ui.mode === 'build' && ui.sel && ui.spots.has(R.idx(...ui.sel)) && { type: ui.build, x: ui.sel[0], y: ui.sel[1], p: ui.spots.get(R.idx(...ui.sel)) });
    if (at) drawReach(at);
    if (spotsDiffer()) for (const [i, p] of ui.spots) if (p.n !== null && !(ui.sel && i === R.idx(...ui.sel))) letter(String(p.n), (i % R.W + 0.5) * T, (Math.floor(i / R.W) + 0.5) * T, Math.max(10, Math.round(T * 0.42)), p.n ? '#fff' : '#a9b6c2', '#12303f');
  }
  function spotsDiffer() { return [...ui.spots.values()].some(p => p.n); }
  function drawReach({ type, x, y, p }) {
    ctx.save();
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
    for (const [lx, ly] of p.land) ctx.strokeRect(lx * T + 3, ly * T + 3, T - 6, T - 6);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(127, 255, 170, 0.1)'; ctx.strokeStyle = '#7fffaa'; ctx.lineWidth = 2;
    for (const [wx, wy] of p.works) { ctx.fillRect(wx * T, wy * T, T, T); ctx.strokeRect(wx * T + 2, wy * T + 2, T - 4, T - 4); }
    if (p.reach) {
      const x0 = Math.max(0, x - p.reach), y0 = Math.max(0, y - p.reach), x1 = Math.min(R.W, x + p.reach + 1), y1 = Math.min(R.H, y + p.reach + 1);
      ctx.strokeStyle = '#fff'; ctx.setLineDash([7, 5]); ctx.strokeRect(x0 * T + 1, y0 * T + 1, (x1 - x0) * T - 2, (y1 - y0) * T - 2);
    }
    if (p.link) { ctx.strokeStyle = '#ffe8a0'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo((p.link.x + 0.5) * T, (p.link.y + 0.5) * T); ctx.lineTo((x + 0.5) * T, (y + 0.5) * T); ctx.stroke(); }
    ctx.setLineDash([]); ctx.globalAlpha = 0.8; stand(type, x, y);
    ctx.restore();
  }

  // ---------- danger lens ----------
  function toggleLens() { ui.lens = !ui.lens; render(); }
  function renderLens() {
    ui.danger = ui.lens ? R.danger(known()) : null;
    $('lens').setAttribute('aria-pressed', ui.lens);
    $('lensKey').hidden = !ui.lens;
    if (ui.lens) $('lensRise').textContent = `${Math.round(100 * (1 - ui.danger.rise.reduce((p, r) => p * (1 - r[3]), 1)))}%`;
  }
  function riseIcon(type, x, y) {
    const [, , w, h] = window.ART.at[type], k = T * 0.5 / Math.max(w, h), sw = w * k, sh = h * k;
    ctx.drawImage(sprite(type, Math.round(sw * dpr), Math.round(sh * dpr)), x * T - sw / 2, y * T - sh / 2, sw, sh);
  }
  function drawLens() {
    ctx.fillStyle = 'rgba(12, 10, 20, 0.5)'; ctx.fillRect(0, 0, T * R.W, T * R.H); // the land steps back
    const { now, next, rise } = ui.danger;
    for (const [x, y, type] of rise) {
      ctx.fillStyle = `rgba(206, 84, 255, ${{ imp: 0.18, fiend: 0.32, horror: 0.46 }[type]})`; ctx.fillRect(x * T, y * T, T, T);
      if (R.isDump(G, x, y)) continue; // draw above the dump, beside its countdown
      ctx.globalAlpha = 0.75; riseIcon(type, x + 0.5, y + 0.5); ctx.globalAlpha = 1;
    }
    for (let i = 0; i < now.length; i++) {
      const x = i % R.W, y = Math.floor(i / R.W);
      if (!(now[i] || next[i]) || R.tile(G, x, y).t === 'water' || (G.fog && !G.seen[i])) continue;
      ctx.fillStyle = now[i] ? 'rgba(255, 52, 74, 0.55)' : 'rgba(255, 160, 50, 0.42)'; ctx.fillRect(x * T, y * T, T, T);
      ctx.strokeStyle = now[i] ? '#ff5a6e' : '#ffb45e'; ctx.lineWidth = 1.5; ctx.strokeRect(x * T + 1, y * T + 1, T - 2, T - 2);
    }
  }
  function drawDamage() { // above the sprites, so it shows on what would be hit
    const { now, next } = ui.danger;
    now.forEach((n, i) => {
      const x = i % R.W, y = Math.floor(i / R.W), most = n || next[i];
      if (most && !R.isDump(G, x, y) && R.tile(G, x, y).t !== 'water' && (!G.fog || G.seen[i])) letter(String(most), (x + (most > 9 ? 0.3 : 0.2)) * T, (y + 0.8) * T, Math.max(9, Math.round(T * 0.34)), n ? '#fff' : '#ffe2b8', n ? '#8a1020' : '#5a3000');
    });
  }
  function lensLine(x, y) {
    const i = R.idx(x, y), { now, next, rise } = ui.danger, r = rise.find(r => r[0] === x && r[1] === y), out = [];
    if (now[i]) out.push(`Up to ${now[i]} damage here when this turn ends.`);
    else if (next[i]) out.push(`Up to ${next[i]} damage next turn if demons step closer.`);
    if (r) out.push(`${{ imp: 'An Imp', fiend: 'A Fiend', horror: 'A Horror' }[r[2]]} can ${R.isDump(G, x, y) ? 'escape nearby' : 'rise here'}, a ${(r[3] * 100).toFixed(2)}% chance this turn.`);
    return `<p><b class="risk">Danger:</b> ${out.join(' ') || 'no visible attacks or spawns.'}</p>`;
  }

  // ---------- alerts ----------
  // What is about to go wrong, worst first, then what was lost as the last turn ended. Alerts that read the same share one chip.
  const SOON = 3; // turns before a gatherer runs dry that you hear about it
  function turnsLeft(b) { const d = R.BUILDINGS[b.type]; return d.reserve ? Math.ceil(b.left / Object.values(d.prod)[0]) : Infinity; }
  function alerts() {
    const list = [], inTurns = n => n === 1 ? 'next turn' : `in ${n} turns`;
    const add = (tone, pic, label, e, say) => {
      const same = list.find(a => a.label === label && a.tone === tone);
      if (same) same.at.push([e.x, e.y, say]); else list.push({ tone, pic, label, at: [[e.x, e.y, say]] });
    };
    const demons = G.demons.filter(d => !G.fog || ui.vis[R.idx(d.x, d.y)]), near = (e, r) => demons.filter(d => R.dist(d.x, d.y, e.x, e.y) <= r);
    const attacked = (e, name) => {
      const foe = near(e, 1).sort((a, b) => R.demonAttack(G, b, e) - R.demonAttack(G, a, e))[0];
      if (foe) add('bad', foe.type, `${R.DEMONS[foe.type].name} at your ${name}`, e, `${{ imp: 'An', prince: 'The' }[foe.type] || 'A'} ${R.DEMONS[foe.type].name} stands beside your ${name} and can strike it when the turn ends.`);
    };
    const cap = R.capital(G);
    if (cap) attacked(cap, R.BUILDINGS[cap.type].name);
    if (G.siege.state === 'active' && G.siege.wave < R.WAVES.length && G.siege.next === 1) add('bad', 'scar', `Wave ${G.siege.wave + 1} rises next turn`, { x: R.CENTER, y: R.CENTER }, siegeLine());
    if (G.siege.state === 'broken' && G.siege.next === 1 && R.scarRemaining(G)) add('bad', 'scar', 'Scar erupts at turn end', { x: R.CENTER, y: R.CENTER }, siegeLine());
    for (const d of G.dumps) if (d.peak && d.erupt === 1) {
      const tier = R.dumpStrength(d);
      add('bad', 'erupting', 'Dump erupts next turn', d, `Dump at ${d.x + 1},${d.y + 1}: ${waveText(tier)} and ${R.DELVE[tier].damage} blast damage when the turn ends.`);
    }
    G.rituals.forEach(r => attacked(r, 'ritual'));
    G.buildings.forEach(b => { if (b !== cap) attacked(b, R.BUILDINGS[b.type].name); });
    G.trees.forEach(t => attacked(t, 'trees'));
    for (const u of G.units) {
      if (u.fire) add('bad', 'treant', 'Treant on fire', u, `This Treant loses ${R.FIRE.treant} health a turn until it is near a Moonwell or touches water.`);
      const loss = -R.groundHealth(G, u);
      if (u.scorch) add('bad', 'horror', 1 + loss >= u.hp ? 'Lethal Hellfire' : 'Hellfire', u, `${R.unitName(u)} loses 1 HP at turn end from Hellfire. Move beside water or within 3 tiles of a Moonwell to extinguish it.`);
      if (loss > 0) add(loss >= u.hp ? 'bad' : 'warn', 'corrupt', loss >= u.hp ? 'Lethal corruption' : 'Troops on corruption', u,
        `${R.unitName(u)} loses ${loss} HP at turn end if the ground stays this corrupted. Move or cleanse it.`);
    }
    for (const t of G.trees) if (t.fire) add('bad', `tree${t.stage}`, 'Tree on fire', t, 'This tree burns until it dies, and may set trees touching it alight.');
    for (const b of G.buildings) if (b.fire) add('bad', b.type, 'Thornheart on fire', b, `Loses ${R.FIRE.damage} HP each turn and can spread fire to nearby trees.`);
    if (G.faction === 'humans') { const linked = R.chapelLinks(G); for (const b of G.buildings) if (b.type === 'chapel' && !linked.has(b)) add('warn', 'chapel', 'Chapel cut off', b, 'Reconnect to your Keep for Paladins and Divine Communion.'); }
    const home = [...G.buildings, ...G.trees, ...G.rituals];
    for (const d of demons) {
      const gap = Math.min(...home.map(e => R.dist(d.x, d.y, e.x, e.y)));
      if (gap > 1 && gap <= ALERT) add('warn', d.type, `${R.DEMONS[d.type].name} close by`, d, `This ${R.DEMONS[d.type].name} is ${gap} tiles from your nearest building${G.faction === 'elves' ? ' or tree' : ''}.`);
    }
    for (const b of G.buildings) if (turnsLeft(b) <= SOON) add('warn', b.type, `${R.BUILDINGS[b.type].name} runs out ${inTurns(turnsLeft(b))}`, b, `Only ${b.left} ${Object.keys(R.BUILDINGS[b.type].prod)[0]} left here. Then it collapses and you need another.`);
    for (const b of G.buildings) if (b.training) {
      const { type, blocked } = b.training;
      add(blocked ? 'warn' : 'news', type, trainingStatus(b), b, blocked ? 'Free a tile within 4 tiles of this building before ending your turn.' : `Protect this ${R.BUILDINGS[b.type].name} until next turn or lose the recruit.`);
    }
    for (const l of ui.news) add('news', l.alert[0], l.alert[1], { x: l.alert[2], y: l.alert[3] }, l.msg);
    return list;
  }
  function renderAlerts() {
    const box = $('alerts'), { scrollLeft, scrollTop } = box;
    box.innerHTML = '';
    alerts().forEach((a, i) => {
      const b = document.createElement('button');
      b.className = `alert ${a.tone}`;
      b.innerHTML = `${icon(a.pic, 22)}<span>${a.label}</span>${a.at.length > 1 ? `<b aria-label="${a.at.length} places">×${a.at.length}</b>` : ''}`;
      b.onclick = () => { // each press goes to the next place
        const now = a.at.findIndex(([x, y]) => ui.sel && ui.sel[0] === x && ui.sel[1] === y), [x, y, say] = a.at[(now + 1) % a.at.length];
        close(); ui.sel = [x, y]; toast(say); render(); show(x, y);
        if (box.children[i]) box.children[i].focus({ preventScroll: true });
      };
      box.appendChild(b);
    });
    box.hidden = !box.children.length;
    box.scrollTo(scrollLeft, scrollTop); // stay where you had swiped to
  }
  function choice(pic, name, sub, onClick, disabled) {
    const b = document.createElement('button');
    b.className = 'choice'; b.disabled = !!disabled; b.onclick = onClick;
    b.innerHTML = `<span class="pic">${icon(pic, 34)}</span><span>${name}<small>${sub}</small></span>`;
    return b;
  }
  function trainingStatus(b) {
    return `${R.UNITS[b.training.type].name} · ${b.training.blocked ? 'needs space' : `ready turn ${G.turn + 1}`}`;
  }
  function train(b, type) {
    const r = R.recruit(G, b.id, type);
    if (r.ok) close();
    toast(r.msg || `${R.UNITS[type].name} ready. Moves next turn.`, !r.ok);
    if (!r.ok || !R.UNITS[type].great || calm.matches) return render();
    const board = structuredClone(G), unit = board.units.pop();
    show(unit.x, unit.y);
    playBack([{ kind: type, board, what: unit }]);
  }
  function renderDock() {
    const open = openTask(), list = todo(), after = list.filter(t => t.id !== open), up = after[0], box = $('choices');
    box.innerHTML = '';
    $('guard').hidden = true;
    if (ui.menu === 'build') for (const type of R.FACTIONS[G.faction].buildings) {
      const d = R.BUILDINGS[type], short = R.shortOf(G, d.cost), at = buildSpot(type);
      box.appendChild(choice(type, d.name, short || (at ? R.costText(G, d.cost) : { mountain: 'No free mountain in your land', forest: 'No free forest in your land', plains: 'No free plains in your land', dump: 'No free tile beside a dump', tree: 'Needs clean land beside a grown tree', roots: 'No free tile by water or within 3 tiles of a linked well' }[d.req] || 'No free tile in your land'), () => startBuild(type), !at));
    } else if (ui.menu) {
      const b = G.buildings.find(b => b.x === ui.sel[0] && b.y === ui.sel[1]);
      for (const type of R.BUILDINGS[b.type].recruits) {
        const d = R.UNITS[type], p = R.recruitProblem(G, b.id, type);
        box.appendChild(choice(type, `${d.name} · ${d.great ? 'Instant' : '1 turn'}`, p || `${R.costText(G, d.cost)} · ${d.hp} health, ${d.atk} damage`, () => train(b, type), p));
      }
    } else if (ui.mode === 'build') {
      const [x, y] = ui.sel, p = ui.spots.get(R.idx(x, y));
      if (p) box.appendChild(choice(ui.build, `Build ${R.BUILDINGS[ui.build].name} at ${x + 1},${y + 1}`, p.html, () => handleTile(x, y)));
    } else if (ui.mode === 'move') {
      const u = G.units.find(u => u.id === ui.unitId);
      for (const d of foes(u).sort((a, b) => a.hp - b.hp).slice(0, 4)) {
        const hits = R.exchange(G, u, d), reply = hits.find(h => h.to === u.id);
        const damage = hits.reduce((sum, h) => sum + (h.to === d.id ? h.dmg : h.rattle || 0), 0);
        const sequence = hits.map(h => {
          if (h.endure) return 'Unyielding: 1 HP, −2 corruption';
          if (h === reply) {
            const counter = h.counter ? `Counter ${h.dmg - h.reflect}` : '';
            const reflect = h.reflect ? 'Reflect 1' : '';
            return `<b style="color:var(--bad)">${[reflect, counter].filter(Boolean).join(' + ')}${h.fire ? ' + fire' : ''}</b>${h.rattle ? ' → Death Rattle 1' : ''}`;
          }
          if (h.veil) return `${h.dmg} dmg · Forest Veil`;
          if (h.roots) return `${h.dmg} dmg · Roots`;
          return `${h.dmg} dmg${h.souls ? ` (incl. ${h.souls} souls)` : ''}${h.devour ? ` · Heal ${h.devour}` : ''}`;
        }).join(' → ');
        const result = reply?.dmg >= u.hp ? `<b style="color:var(--bad)">${damage >= d.hp ? 'Both fall' : 'You fall'}</b>` : damage >= d.hp ? '<b class="kill">Slays it</b>' : `${d.hp - damage} HP left`;
        const twin = foes(u).some(e => e !== d && e.type === d.type); // name the tile when two of a kind are in reach
        box.appendChild(choice(d.type, `Attack ${R.DEMONS[d.type].name}${twin ? ` at ${d.x + 1},${d.y + 1}` : ''}`, `${sequence} · ${result}${R.pressBonus(d) ? ` (+${R.pressBonus(d)} included)` : ''}`, () => attackWith(u, d)));
      }
      if (!u.moved && !ui.guard.has(u.id)) {
        $('guard').hidden = false;
        $('guard').title = `Stays here until corruption threatens it or a demon is within ${ALERT} tiles`;
        $('guard').onclick = () => {
          ui.guard.add(u.id);
          if (threatened(u)) ui.passed.add(`unit ${u.id}`);
          close(); toast(`The ${R.unitName(u)} stands guard.`); render();
        };
      }
    }
    box.hidden = !box.children.length;
    $('cancel').hidden = !open;
    $('action').hidden = !!open;
    $('toast').textContent = ui.menu || (ui.mode === 'move' && !box.hidden) ? '' : ui.toast;
    $('toast').className = ui.toastBad ? 'bad' : '';
    $('next').classList.toggle('done', !up);
    $('nextLabel').textContent = up ? up.label : 'End turn';
    $('nextIcon').innerHTML = up ? icon(up.icon, 46) : '<svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M5 4l8 8-8 8zM13 4l8 8-8 8z" fill="currentColor"/></svg>';
    $('nextCount').textContent = after.length; $('nextCount').hidden = !up;
    $('nextCount').setAttribute('aria-label', `${after.length} left to do`);
    $('endTurn').hidden = !up;
  }

  function finish() {
    render();
    if (G.over) setTimeout(showEnd, 500);
  }
  function showEnd() {
    $('game').hidden = true; $('end').hidden = false;
    const won = G.over === 'won';
    $('endTitle').textContent = won ? 'The land is reclaimed' : 'Your capital has fallen';
    $('endTitle').style.color = won ? 'var(--good)' : 'var(--bad)';
    $('endText').textContent = won
      ? `The ${R.FACTIONS[G.faction].name.toLowerCase()} cleansed the Scar in ${G.turn - 1} turn${G.turn - 1 === 1 ? '' : 's'}.`
      : `The ${R.FACTIONS[G.faction].name.toLowerCase()} held out for ${G.turn} turn${G.turn === 1 ? '' : 's'}. ${R.scarRemaining(G)} corruption still fills the Scar.`;
    $('endText').textContent += G.map ? ` Map ${G.map}.` : ' The handmade map.';
    $('again').focus();
  }

  function tileUnder(e) {
    const x = Math.floor((e.offsetX - camera.left) / camera.size), y = Math.floor((e.offsetY - camera.top) / camera.size);
    return x >= 0 && y >= 0 && x < R.W && y < R.H ? [x, y] : null;
  }
  function zoom(factor, x = camera.width / 2, y = camera.height / 2) {
    if (play) return;
    const old = camera.size;
    camera.size = Math.max(18, Math.min(144, old * factor));
    camera.x += (x - camera.width / 2) * (1 / old - 1 / camera.size);
    camera.y += (y - camera.height / 2) * (1 / old - 1 / camera.size);
    draw();
  }
  $('zoomIn').onclick = () => zoom(1.25);
  $('zoomOut').onclick = () => zoom(0.8);
  $('center').onclick = () => show(...ui.sel);
  $('mini').onclick = e => {
    const s = $('mini').clientWidth - 14;
    show((e.offsetX - 7) / s * R.W - 0.5, (e.offsetY - 7) / s * R.H - 0.5);
  };
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
  }, { passive: false });
  const pointers = new Map();
  let origin, dragged = false;
  canvas.onpointerdown = e => {
    if (play || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e); origin = e; dragged = pointers.size > 1;
  };
  canvas.onlostpointercapture = e => pointers.delete(e.pointerId);
  canvas.onclick = e => {
    const at = tileUnder(e);
    if (!dragged && at) handleTile(...at, origin?.pointerType !== 'mouse');
  };
  canvas.addEventListener('pointermove', e => { // pointing at a spot previews the building there
    const prev = pointers.get(e.pointerId);
    if (prev) {
      pointers.set(e.pointerId, e);
      if (play || (!dragged && Math.hypot(e.x - origin.x, e.y - origin.y) < 5)) return;
      dragged = true;
      if (pointers.size === 2) {
        const other = [...pointers.values()].find(p => p.pointerId !== e.pointerId);
        const distance = p => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
        zoom(distance(e) / distance(prev), (e.x + other.x) / 2, (e.y + other.y) / 2);
      } else {
        camera.x -= (e.x - prev.x) / camera.size;
        camera.y -= (e.y - prev.y) / camera.size;
        draw();
      }
      return;
    }
    if (e.pointerType !== 'mouse' || !G || play || ui.mode !== 'build') return;
    const at = tileUnder(e);
    if (!at || !ui.spots.has(R.idx(...at)) || R.idx(...at) === R.idx(...ui.sel)) return;
    ui.sel = at; render();
  });
  document.addEventListener('keydown', e => {
    if (!G || $('game').hidden || $('info').open) return;
    if (play) { // any key the game uses skips to the end of the turn
      if (/^(Enter| |e|E|n|N|d|D|Escape|Arrow.*)$/.test(e.key)) { e.preventDefault(); settle(); }
      return;
    }
    if (e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
    const moves = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (moves[e.key]) {
      e.preventDefault();
      canvas.focus({ preventScroll: true }); // so Enter picks the tile, not the button pressed last
      if (ui.menu) close();
      const [x, y] = ui.sel || [0, 0];
      ui.sel = [Math.max(0, Math.min(R.W - 1, x + moves[e.key][0])), Math.max(0, Math.min(R.H - 1, y + moves[e.key][1]))];
      render(); show(...ui.sel);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (ui.sel) handleTile(ui.sel[0], ui.sel[1]);
    } else if (e.key === 'e' || e.key === 'E') {
      endTurn();
    } else if (e.key === 'n' || e.key === 'N') {
      next();
    } else if (e.key === 'd' || e.key === 'D') {
      toggleLens();
    } else if (e.key === 'Escape') {
      close(); toast(''); render();
    }
  });
  $('game').addEventListener('click', e => { if (play) { e.stopPropagation(); settle(); } }, true);
  $('endTurn').onclick = endTurn;
  $('next').onclick = next;
  $('lens').onclick = toggleLens;
  $('cancel').onclick = () => { close(); toast(''); render(); };
  $('sSiegeWrap').onclick = () => {
    close(); ui.sel = [R.CENTER, R.CENTER]; toast(siegeLine()); render(); show(...ui.sel);
  };
  for (const [id, section] of Object.entries({ inspect: 'tileInfo', action: 'tileInfo', powers: 'abilities', help: 'guide', stores: 'income', reset: 'resetInfo' })) {
    $(id).onclick = () => {
      if (G.over) return;
      if (id === 'reset') $('resetText').textContent = `${R.FACTIONS[G.faction].name} · Map ${G.map} · Turn ${G.turn}. Restarting or choosing a new game will discard your progress.`;
      for (const box of $('info').querySelectorAll('.box')) box.hidden = box.id !== section;
      $('info').showModal(); $('info').scrollTop = 0;
    };
  }
  $('dismiss').onclick = $('resume').onclick = () => $('info').close();
  $('restart').onclick = () => { $('info').close(); startGame(G.faction); };
  $('info').onclose = () => { if (ui.peek) { ui.peek = null; draw(); } };
  $('again').onclick = $('reselect').onclick = () => {
    $('info').close(); $('game').hidden = true; $('end').hidden = true; $('start').hidden = false;
    G = null; renderMapbar(); window.scrollTo(0, 0);
  };
  window.addEventListener('resize', () => { if (G) { resize(); if (play) draw(); else render(); } });

  // ---------- panel ----------
  function button(label, sub, onClick, opts = {}) {
    const b = document.createElement('button');
    b.className = 'act' + (opts.on ? ' on' : '');
    b.innerHTML = `${label}${sub ? `<small>${sub}</small>` : ''}`;
    if (opts.disabled) b.disabled = true;
    b.onclick = () => { $('info').close(); onClick(); };
    return b;
  }
  function waveText(tier) {
    const wave = R.DELVE[tier].wave;
    return [...new Set(wave)].map(type => {
      const n = wave.filter(t => t === type).length;
      return `${n} ${R.DEMONS[type].name}${n === 1 ? '' : 's'}`;
    }).join(' + ');
  }
  function dumpDetails(d) {
    const tier = R.dumpStrength(d), next = R.DELVE[tier + 1];
    const yieldNow = R.DELVE[R.delveTier(d.pile)].crystals;
    let text = `<b>${d.full ? 'Closed dump' : 'Open dump'} · ${d.x + 1},${d.y + 1}</b><br>${d.pile}/${R.DUMP_CAP} corruption · Peak ${d.peak} · ${yieldNow} crystal${yieldNow === 1 ? '' : 's'} per dig`;
    if (tier) text += `<br><b style="color:var(--bad)">${d.erupt === 1 ? 'Next turn' : `In ${d.erupt} turns`}: ${waveText(tier)}</b> · ${R.DELVE[tier].damage} blast damage`;
    if (!d.full && next) text += `<br>At ${next.min}: ${next.crystals} crystal${next.crystals === 1 ? '' : 's'} · ${waveText(tier + 1)}`;
    return `<p>${text}</p>`;
  }
  function renderPower() {
    const box = $('power'), f = G.faction, p = POWER[f];
    box.innerHTML = '';
    $('powerName').textContent = p.name; $('powerText').textContent = p.text;
    const acts = document.createElement('div'); acts.className = 'acts';
    if (f === 'dwarves') {
      const open = R.openDump(G);
      if (!open) acts.appendChild(button(G.dumps.length ? 'Mark a new dump' : 'Choose the dump', `Pick a tile to hold up to ${R.DUMP_CAP} lifted corruption`, () => setMode('dump'), { on: ui.mode === 'dump' }));
      const hasLodge = G.buildings.some(b => b.type === 'lodge');
      const left = R.liftsLeft(G);
      const why = !hasLodge ? 'Build a Geomancer Lodge first' : !G.dumps.length ? 'Choose the dump first' : !open ? 'Your dump is full. Mark a new one' : left ? `${left} corruption left to lift this turn` : 'No lifts left this turn';
      acts.appendChild(button('Lift soil', why, () => setMode('lift'), { on: ui.mode === 'lift', disabled: !hasLodge || !open || !left }));
      G.dumps.forEach(d => box.insertAdjacentHTML('beforeend', dumpDetails(d)));
    } else if (f === 'humans') {
      const chapels = G.buildings.filter(b => b.type === 'chapel');
      const free = chapels.filter(c => R.idleChapel(G, c)).length;
      const why = !chapels.length ? 'Build a Chapel first' : free ? `${free} Chapel${free === 1 ? '' : 's'} ready · ${R.costText(G, R.RITUAL.cost)}` : 'Every Chapel is busy';
      acts.appendChild(button('Begin a ritual', why, () => setMode('ritual'), { on: ui.mode === 'ritual', disabled: !free }));
      const blocked = G.lastConsecration === G.turn ? 'Already used this turn' : !free ? why : R.shortOf(G, R.CONSECRATION.cost) || (!anyTarget('consecrate') && 'No faded blessings within 3 tiles');
      acts.appendChild(button('Consecration', blocked || `${R.costText(G, R.CONSECRATION.cost)} · Renew faded blessings for 6 turns`, () => setMode('consecrate'), { on: ui.mode === 'consecrate', disabled: !!blocked }));
      box.insertAdjacentHTML('beforeend', '<p><b>Divine Communion:</b> Linked Chapels cleanse the open Scar in 2 turns instead of 3. Chanting priests shield adjacent tiles from corruption damage.</p><p><b>Consecration:</b> Once per turn, spend 4 crystals and an idle Chapel’s turn to renew faded blessings in a 3×3 patch within 3 tiles.</p>');
      G.rituals.forEach(r => box.insertAdjacentHTML('beforeend', `<p>Ritual at ${r.x + 1},${r.y + 1}: ${r.left} turn${r.left === 1 ? '' : 's'} left, priests ${Math.max(0, r.hp)}/${R.RITUAL.hp}.</p>`));
      const holy = G.tiles.filter(t => t.h > 0).length, fading = G.tiles.filter(t => t.h === 1).length;
      const cut = chapels.length - R.chapelLinks(G).size;
      if (holy) box.insertAdjacentHTML('beforeend', `<p><b>${holy}</b> tile${holy === 1 ? '' : 's'} of holy ground${fading ? `, <b style="color:var(--bad)">${fading} expiring this turn</b>` : ''}.</p>`);
      if (cut) box.insertAdjacentHTML('beforeend', `<p><b style="color:var(--bad)">${cut} Chapel${cut === 1 ? ' is' : 's are'} cut off from your Keep.</b></p>`);
    } else if (f === 'undead') {
      const sk = G.units.filter(u => u.type === 'skeleton'), limit = R.commandLimit(G);
      const canRaise = anyTarget('raise'), canRest = anyTarget('rest');
      const whyRaise = !limit ? 'Build an Ossuary first' : canRaise ? `Free · ${Math.min(R.raisesLeft(G), limit - sk.length)} left this turn` : sk.length >= limit ? 'Command limit reached. Lay one to rest or build another Ossuary' : !R.raisesLeft(G) ? 'No raises left this turn' : 'No free corrupted tile in reach of an Ossuary';
      acts.appendChild(button('Raise a Skeleton', whyRaise, () => setMode('raise'), { on: ui.mode === 'raise', disabled: !canRaise }));
      const whyRest = !G.buildings.some(b => b.type === 'scriptorium') ? 'Build a Scriptorium first' : canRest ? 'Turns the corruption it carries into crystals' : !R.restsLeft(G) ? 'No rest left this turn' : `No Skeleton within ${R.SKELETON.rest} tiles of a Scriptorium`;
      acts.appendChild(button('Lay a Skeleton to rest', whyRest, () => setMode('rest'), { on: ui.mode === 'rest', disabled: !canRest }));
      const canFuse = anyTarget('fuse'), giant = G.units.some(u => u.type === 'colossus');
      acts.appendChild(button('Fuse a Bone Colossus', giant ? 'You already have one' : canFuse ? 'Four Skeletons become one giant that carries all their corruption' : `Needs ${R.COLOSSUS.skeletons} Skeletons within ${R.COLOSSUS.reach} tiles of each other, near an Ossuary`, () => setMode('fuse'), { on: ui.mode === 'fuse', disabled: !canFuse }));
      box.insertAdjacentHTML('beforeend', `<p><b>${sk.length}</b> of ${limit} Skeletons commanded, carrying <b>${sk.reduce((n, u) => n + u.carry, 0)}</b> corruption.</p>`);
    } else {
      const canPlant = anyTarget('plant');
      const why = canPlant ? `Once per turn · ${R.costText(G, R.TREE.cost)} · beside water or a linked Moonwell`
        : G.plantedTurn === G.turn ? 'Already planted this turn' : R.shortOf(G, R.TREE.cost) || 'No open clean land beside water or a linked Moonwell';
      acts.appendChild(button('Plant a sapling', why, () => setMode('plant'), { on: ui.mode === 'plant', disabled: !canPlant }));
      const circle = G.buildings.some(b => b.type === 'circle'), ready = G.trees.filter(t => !R.wakeProblem(G, t.x, t.y)).length;
      const whyWake = !circle ? 'Build a Waking Circle first' : ready ? `${R.costText(G, R.TREANT.cost)} · ${ready} elder tree${ready === 1 ? '' : 's'} in reach · you lose the tree for good` : R.shortOf(G, R.TREANT.cost) ? `Costs ${R.costText(G, R.TREANT.cost)} · ${R.shortOf(G, R.TREANT.cost)}` : R.wakesLeft(G) ? 'No elder tree in reach of a Circle' : 'No waking left this turn';
      acts.appendChild(button('Wake an elder tree', whyWake, () => setMode('wake'), { on: ui.mode === 'wake', disabled: !ready }));
      if (G.trees.length) box.insertAdjacentHTML('beforeend', `<p>${G.trees.length} tree${G.trees.length === 1 ? '' : 's'}, ${G.trees.filter(t => t.stage >= 2 && !t.fire).length} able to drink corruption${G.trees.some(t => t.fire) ? `, <b style="color:var(--bad)">${G.trees.filter(t => t.fire).length} on fire</b>` : ''}${G.units.some(u => u.type === 'treant') ? `, ${G.units.filter(u => u.type === 'treant').length} awake${G.units.some(u => u.fire) ? ` (<b style="color:var(--bad)">${G.units.filter(u => u.fire).length} on fire</b>)` : ''}` : ''}.</p>`);
    }
    box.appendChild(acts);
  }
  function corruptionWord(c) { return ['Clean', 'Faint', 'Light', 'Heavy', 'Deep', 'Abyssal'][c]; }
  function renderTile() {
    const box = $('tileInfo');
    box.innerHTML = '';
    ui.peek = null;
    $('action').textContent = 'Details';
    if (!ui.sel) { box.innerHTML = '<p>Tap a tile.</p>'; return; }
    const [x, y] = ui.sel, i = R.idx(x, y);
    if (G.fog && !G.seen[i]) {
      $('portrait').textContent = '?';
      $('summary').innerHTML = `<span class="cap">Tile ${x + 1}, ${y + 1}</span><strong>Unexplored</strong>`;
      box.innerHTML = `<h3>Unexplored · ${x + 1},${y + 1}</h3><p>No one has seen this land yet. Build nearby or send a troop to scout it.</p>`;
      return;
    }
    const inSight = !G.fog || ui.vis[i];
    const t = inSight ? R.tile(G, x, y) : { t: R.tile(G, x, y).t, c: G.mem[i], h: R.tile(G, x, y).h };
    let e = R.entityAt(G, x, y);
    if (e && !inSight && G.demons.includes(e)) e = null;
    const terrain = cap(t.t);
    const unit = G.units.includes(e), enemy = G.demons.includes(e), building = G.buildings.includes(e);
    const name = unit ? `${R.unitName(e)} · Lv ${R.level(e)}` : enemy ? R.DEMONS[e.type].name : building ? R.BUILDINGS[e.type].name
      : e?.stage ? ['', 'Sapling', 'Young tree', 'Elder tree'][e.stage] : e ? 'Ritual'
      : R.isDump(G, x, y) ? 'Dump' : R.isScar(x, y) ? 'The Scar' : terrain;
    const pic = e?.stage ? `tree${e.stage}` : e ? spriteOf(e) || 'ritual' : R.isDump(G, x, y) ? 'dump' : R.isScar(x, y) ? 'scar' : t.t;
    const max = unit ? R.maxHp(e) : enemy ? R.DEMONS[e.type].hp : building ? R.BUILDINGS[e.type].hp : e?.stage ? R.TREE.hp[e.stage] : R.RITUAL.hp;
    const damage = unit ? R.attackOf(G, e) : enemy ? R.demonAttack(G, e) : 0;
    const stats = unit ? ` · ${damage} dmg · Range ${R.UNITS[e.type].range}` : enemy ? ` · ${damage} damage` : '';
    const status = !inSight ? 'Out of sight' : e?.training ? `Training ${R.UNITS[e.training.type].name}` : e?.fire ? 'On fire' : unit && ui.guard.has(e.id) ? 'On guard' : t.h ? 'Holy ground' : terrain;
    $('portrait').innerHTML = icon(pic, 70);
    $('summary').innerHTML = `<span class="cap">${status} · ${x + 1}, ${y + 1}</span><strong>${name}</strong>` +
      (e ? `<meter value="${e.hp}" max="${max}"></meter>${e.hp}/${max} HP${stats}` : t.c ? `Corruption ${t.c}/5` : t.t === 'water' ? 'Fresh water' : 'Clean land');
    let html = `<div class="profile">${icon(pic, 68)}<div><span class="cap">${terrain} · ${x + 1}, ${y + 1}</span><h3>${name}</h3>${e ? `<meter aria-label="Health" value="${e.hp}" max="${max}"></meter>` : ''}</div></div>`;
    if (e) {
      html += `<div class="attributes"><span><b>${e.hp}/${max}</b>Health</span>`;
      if (unit || enemy) html += `<span><b>${damage}</b>Damage</span>`;
      if (unit) html += `<span><b>${R.UNITS[e.type].range}</b>Range</span>`;
      if (enemy) html += `<span><b>${R.shardDrop(e)}</b>Shards</span>`;
      if (building && R.BUILDINGS[e.type].reserve) html += `<span><b>${e.left}</b>${cap(Object.keys(R.BUILDINGS[e.type].prod)[0])} left</span>`;
      html += '</div>';
    }
    if (!inSight) html += '<p>Out of sight. This is how the land looked when you last saw it.</p>';
    const dump = R.dumpAt(G, x, y);
    if (dump) html += dumpDetails(dump);
    else if (t.t !== 'water') html += `<p>${t.c ? `${corruptionWord(t.c)} corruption, strength ${t.c} of 5.` : 'Clean land.'}</p>`;
    else if (G.faction === 'elves') html += '<p>Elven waters. Build a Waking Circle or Moonwell here.</p>';
    if (t.c && !dump && inSight && (unit || !e || e.stage)) {
      const loss = -R.groundHealth(G, unit ? e : { x, y });
      if (loss > 0) html += `<p class="risk">−${loss} HP at turn end. No natural healing. Move or cleanse this tile to avoid damage.</p>`;
      else if (G.faction === 'humans') html += '<p><b>Ritual protection:</b> No corruption damage while the priests chant. If they fall, damage resumes this turn. No natural healing until the land is clean.</p>';
      else if (G.faction === 'elves') html += '<p>A Moonwell absorbs the corruption damage here.</p>';
      else html += '<p>Immune to corruption damage.</p>';
    }
    if (t.c && inSight && !ui.lens) {
      const risk = R.riseRisk(G, x, y);
      if (risk) html += `<p>${R.DEMONS[risk.type].name}s can ${dump ? 'escape nearby after mining' : 'rise here'}. Chance this turn: ${(risk.chance * 100).toFixed(2)}%.</p>`;
    }
    if (t.h > 0) html += `<p><b style="color:var(--gold)">Holy ground · ${t.h} turn${t.h === 1 ? '' : 's'} left.</b> Troops here deal ${R.HOLY.atk} more damage, a sworn Paladin ${R.UNITS.paladin.holyAtk}. If a demon survives the ${R.HOLY.burn} damage at turn end, the blessing breaks.</p>`;
    else if (inSight && t.blessed && !t.c) html += '<p>Faded blessing. Use Consecration to renew it.</p>';
    if (ui.lens && t.t !== 'water') html += lensLine(x, y);
    if (R.isScar(x, y)) html += `<p>Part of the Scar, where the Demon Lord fell. ${siegeLine()}</p>`;
    if (e) {
      if (building) {
        if (e.type === 'chapel') html += R.chapelLinks(G).has(e) ? '<p>Linked to your Keep.</p>' : '<p style="color:var(--bad)">Cut off from your Keep.</p>';
        html += `<p>${R.BUILDINGS[e.type].desc}</p>`;
        if (e.fire) html += `<p class="risk">Burning: loses ${R.FIRE.damage} HP per turn, cannot regenerate and may spread fire.</p>`;
        if (e.training) html += `<p class="kill"><b>${trainingStatus(e)}</b></p><p>${e.training.blocked ? 'Clear a tile within 4 tiles to deploy next turn.' : 'Protect this building. If it falls, you lose the recruit.'}</p>`;
      } else if (unit) {
        const d = R.UNITS[e.type], rank = rankLine(e);
        const lv = R.level(e);
        html += `<p><b class="kill">${lv === 3 ? 'Max level' : `${e.xp || 0}/${R.XP[lv]} XP`}</b> · ${lv === 1 ? 'Next: +2 health' : lv === 2 ? '+2 health. Next: +1 damage' : '+2 health and +1 damage'}</p>`;
        html += `<p><b>Counter: ${R.counterDamage(G, e)} damage</b> · ${R.counterPercent(e)}% of attack, rounded down, minimum 1. Answers ${d.range > 1 ? 'melee and ranged attacks' : 'melee attacks'} once per round.</p><p>Earn 1 XP per attack or counter, plus 1 for a kill.</p>`;
        if (e.scorch) html += `<p class="risk"><b>Hellfire:</b> −1 HP and no natural healing for ${e.scorch} more turn${e.scorch === 1 ? '' : 's'}. Move beside water or within 3 tiles of a Moonwell to extinguish it.</p>`;
        if (G.faction === 'dwarves') {
          const { wall, fortified } = R.dwarfDefense(G, e);
          if (R.isGuard(e)) html += '<p><b>Brace:</b> −2 when demons attack first.</p>';
          html += `<p><b>Shield Wall${wall ? ' · active' : ''}:</b> −1 beside one or more Ironguards or Runeguards.<br>
            <b>Fortified Position${fortified ? ' · active' : ''}:</b> −1 on mountains.</p>
            <p>Shield Wall and Fortified Position share a single −1 bonus against attacks and counters. Damage cannot fall below 1. Blasts are unaffected.</p>`;
        }
        if (e.type === 'warden' || e.type === 'moonwarden') html += `<p><b>Forest Veil${t.t === 'forest' ? ' active' : ''}.</b> Shots from forest tiles cannot be countered.</p>`;
        if (e.type === 'moonwarden') html += '<p>Twin shot: fires again after any counter if both sides survive. Only the first arrow gets the gang-up bonus.</p>';
        if (e.type === 'treant') {
          const shelter = R.touchesWater(G, x, y) ? 'Fresh water prevents ignition.' : R.nearMoonwell(G, e) ? 'A Moonwell puts out fire before it deals damage.' : 'Move beside fresh water or within 3 tiles of a Moonwell to put out fire immediately.';
          html += `<p><b>Entangling Roots${e.fire ? ' disabled' : ''}.</b> Hits prevent movement for one turn unless this Treant is burning. Rooted enemies can still fight.</p><p>${shelter}</p>`;
        }
        html += `<p><b>${e.struck ? 'Already attacked this turn.' : e.moved ? `Already moved this turn${foes(e).length ? ', but can still attack' : ''}.` : ui.guard.has(e.id) ? 'Standing guard until you move it.' : 'Ready to move.'}</b></p>`;
        if (e.fire) html += `<p style="color:var(--bad)">On fire. Loses ${R.FIRE.treant} health a turn.</p>`;
        if (e.type === 'lich') html += `<p><b>Soul Harvest · ${e.souls || 0}/3.</b> Each Skeleton or Bone Knight killed within 3 tiles adds 1 damage to the next strike or counter. Damage above includes stored souls.</p>`;
        if (e.type === 'skeleton') html += R.isKnight(e) ? '<p><b>Unyielding.</b> Once per round, spends 2 corruption to survive a lethal blow with 1 HP. Below 5 corruption it becomes a Skeleton again.</p>' : '<p><b>Death Rattle.</b> Deals 1 damage to its killer when it falls in melee.</p>';
        if (e.type === 'colossus') html += `<p><b>Devour.</b> Heals up to 2 HP with each kill. Demons beside it strike it first. If it falls, all <b>${e.carry}</b> corruption spills here.</p>`;
        else if (e.carry) html += `<p>Carries <b>${e.carry}</b> corruption: ${e.carry} crystal${e.carry === 1 ? '' : 's'} if laid to rest, spilled here if it falls.</p>`;
        if (e.type === 'golem') html += '<p>Takes the blast for every building and troop beside a dump it touches. It never heals.</p>';
        if (e.type === 'paladin') {
          const chapel = G.buildings.find(b => b.id === e.chapelId);
          html += R.isSworn(G, e) ? `<p>Deals ${d.holyAtk} more damage on holy ground while his Chapel at ${chapel.x + 1},${chapel.y + 1} stands.</p>` : '<p><b style="color:var(--bad)">His Chapel has fallen.</b> Holy ground no longer gives him strength.</p>';
        }
        if (e.type === 'warden' || e.type === 'moonwarden') html += '<p>Horrors take half damage per arrow, rounded down to a minimum of 1.</p>';
        if (d.move) html += `<p>Walks ${d.move} tile a turn.</p>`;
        if (rank) html += `<span class="cap">${R.RANKS[e.type] || (e.type === 'skeleton' && !R.isKnight(e)) ? 'Promotion' : 'Trait'}</span><p>${rank}</p>`;
      } else if (enemy) {
        const range = R.DEMONS[e.type].counterRange, replies = R.countersLeft(e);
        if (e.rooted) html += '<p><b>Rooted.</b> Cannot move on its next turn. Can still attack and counter.</p>';
        if (e.thornTurn === G.turn - 1) html += '<p>Resists Thornheart roots this turn. Thorns still deal damage.</p>';
        if (e.type === 'imp') html += '<p><b>Swarm.</b> Deals 1 extra damage if another Imp stands beside its target. More Imps do not increase the bonus.</p>';
        if (e.type === 'fiend') html += `<p><b>Bloodlust${e.hp * 2 < max ? ' active' : ''}.</b> Below half health, gains 2 damage. Even the hit that wounds it can trigger a stronger counter.</p>`;
        if (e.type === 'horror') html += '<p><b>Hellfire.</b> Ignites trees and Treants. When attacking first, scorches other troops for 1 HP per turn for 2 turns. Water and Moonwells put it out. Its hide halves damage from Warden and Moonwarden arrows.</p>';
        if (e.type === 'prince') {
          html += '<p><b>Infernal Retribution.</b> Reflects 1 damage per troop attack in addition to any counter, even through Forest Veil or on a killing blow. Twin Shot triggers it only once.</p>';
          if (e.hp > max / 2) html += '<p><b>The Conqueror.</b> Counters twice per round. At 25 HP he calls two Fiends to defend the Scar.</p>';
          else if (e.hp > max / 4) html += '<p><b>The Tyrant.</b> His reinforcements defend the Scar. He still counters twice per round. At 12 HP he trades both counters for 3 extra damage.</p>';
          else html += '<p><b>The Fallen King.</b> The Prince hits for 11 damage and can no longer counter. Finish him before he strikes.</p>';
        }
        if (e.type === 'fiend') html += '<p><b>Relentless.</b> Counters every melee attack it survives. Cannot counter ranged attacks.</p>';
        else if (e.type !== 'prince' || e.hp > max / 4) html += `<p>${!replies ? 'No counters left this round.' : range ? `${replies} ${replies === 1 ? 'counter' : 'counters'} left against melee or ranged attacks within ${range} tiles.` : 'Counters melee attacks only.'}</p>`;
        if (e.fromDump) html += '<p>This demon came from a dump. It leaves no crystal shards.</p>';
        if (R.pressBonus(e)) html += `<p><b class="kill">The next troop you order onto it this turn deals ${R.pressBonus(e)} more damage.</b></p>`;
      } else if (G.trees.includes(e)) {
        html += `<p>${e.fire ? `<b style="color:var(--bad)">On fire.</b> It loses ${R.FIRE.damage} health a turn until it dies, and may set trees touching it alight.` : e.stage === 1 ? `Starts drinking in ${R.TREE.grow[1] - e.age} turn${R.TREE.grow[1] - e.age === 1 ? '' : 's'}.` : e.stage === 2 ? 'Drinks 1 corruption a turn from the tiles next to it.' : 'Drinks 2 corruption a turn from up to 2 tiles away. Every 4 turns it can seed a sapling beside water or a linked Moonwell.'}</p>`;
        html += '<p><b>Crystal fruit:</b> +1 crystal for each tile this tree fully cleanses.</p>';
        if (e.stage === 3 && !e.fire && G.siege.state === 'broken') html += '<p><b>The Great Bloom:</b> Roots reach 3 tiles when drinking from the Scar.</p>';
      } else if (G.rituals.includes(e)) {
        html += `<p>Protect the priests for ${e.left} more turn${e.left === 1 ? '' : 's'}. While they chant, troops on the eight surrounding tiles take no corruption damage.</p>`;
      }
    }
    box.innerHTML = html;
    const acts = document.createElement('div'); acts.className = 'acts';
    if (building && !e.training && R.BUILDINGS[e.type].recruits && !ui.menu) {
      for (const type of R.BUILDINGS[e.type].recruits) {
        const d = R.UNITS[type], p = R.recruitProblem(G, e.id, type);
        const verb = { golem: 'Carve a', paladin: 'Swear in a' }[type] || 'Train';
        const extra = { golem: ', takes dump blasts for buildings, never heals', paladin: `, ${d.atk + d.holyAtk} on holy ground while this Chapel stands` }[type] || '';
        acts.appendChild(button(`${icon(type, 36)}${verb} ${d.name} · ${d.great ? 'Instant' : '1 turn'}`, `${R.costText(G, d.cost)} · ${d.hp} health, ${d.atk} damage${extra}, range ${d.range}${p ? ` · ${p}` : ''}`, () => train(e, type), { disabled: !!p }));
      }
    }
    if (!e && (t.t !== 'water' || G.faction === 'elves') && !R.isDump(G, x, y) && ui.mode !== 'build') { // the dock already offers the one being placed
      const anyBuildable = R.FACTIONS[G.faction].buildings.some(b => !R.buildProblem(G, b, x, y) || /^Needs/.test(R.buildProblem(G, b, x, y) || ''));
      if (anyBuildable) {
        const s = known();
        for (const type of R.FACTIONS[G.faction].buildings) {
          const d = R.BUILDINGS[type], p = R.buildProblem(G, type, x, y);
          if (p && /^Must /.test(p)) continue; // wrong terrain for this building
          const why = p && !d.desc.includes(p) ? ` · ${p}` : '';
          const spot = !p || /^Needs/.test(p) ? spotOf(s, type, x, y) : null;
          const b = button(`${icon(type, 36)}Build ${d.name}`, `${R.costText(G, d.cost)} · ${d.desc}${why}${spot ? `<span class="gives">Here: ${spot.html}</span>` : ''}`, () => build(type, x, y), { disabled: !!p });
          if (spot) {
            b.onpointerenter = e => { if (e.pointerType === 'mouse' && !play) { ui.peek = { type, x, y, p: spot }; draw(); } };
            b.onpointerleave = () => { if (ui.peek) { ui.peek = null; draw(); } };
          }
          acts.appendChild(b);
        }
      } else {
        const p = R.buildProblem(G, R.FACTIONS[G.faction].buildings.find(b => !R.BUILDINGS[b].req), x, y);
        if (p) box.insertAdjacentHTML('beforeend', `<p>Can't build here: ${p.charAt(0).toLowerCase() + p.slice(1)}.</p>`);
      }
    }
    if (acts.children.length) {
      $('action').textContent = building ? 'Recruit' : 'Build';
      box.insertAdjacentHTML('beforeend', `<span class="cap">${building ? 'Recruitment' : 'Construction'}</span>`);
      box.appendChild(acts);
    }
  }
  // How a troop earns its step up, or what the step gave it.
  function rankLine(u) {
    const k = R.SKELETON;
    if (u.type === 'spearman') return 'Slays a demon from holy ground to become a Templar.';
    if (u.type === 'ironguard') return `Survives an eruption beside a dump of strength ${R.RANKS.ironguard.strength} or more to become a Runeguard.`;
    if (u.type === 'warden') {
      const need = R.RANKS.warden.need, turns = u.earned || 0;
      return `<b>Moon’s Blessing</b> · Become a Moonwarden<br>
        <b class="${turns === need ? 'kill' : ''}">${turns}/${need}</b> turns ended within ${R.BUILDINGS.moonwell.reach} tiles of a Moonwell<br>
        <b class="${u.slewDemon ? 'kill' : ''}">${u.slewDemon ? 1 : 0}/1</b> demon slain by this Warden<br>
        Either order. Leaving the Moonwell keeps your progress.`;
    }
    if (u.type === 'runeguard') return 'No eruption can hurt him.';
    if (u.type === 'skeleton') return R.isKnight(u) ? `Every blow against it does ${k.armour} less damage.` : `Draws 1 corruption out of its tile with each demon it slays, and becomes a Bone Knight at ${k.knightAt}.`;
    return '';
  }
  function siegeLine() {
    const g = G.siege, left = R.siegeLeft(G);
    if (g.state === 'dormant') return 'It is guarded. Place a building, tree or ritual within 2 tiles of it and its defenders rise in 3 waves, the last led by the Demon Prince. It can\'t be cleansed until they all fall.';
    if (g.state === 'broken') {
      const wave = R.scarWave(G);
      if (!wave.length) return 'The Scar is clean. End the turn to claim victory.';
      const foes = wave.map(type => R.DEMONS[type].name).join(' + ');
      const bloom = G.faction === 'elves' ? ' The Great Bloom lets elder roots reach 3 tiles into the Scar.' : '';
      return `Eruption ${g.next === 1 ? 'at turn end' : `in ${g.next} turns`}: ${foes}. Cleansing weakens each eruption. Clean all nine tiles to win, even with demons alive.${bloom}`;
    }
    if (g.wave < R.WAVES.length) return `The siege is on: wave ${g.wave + 1} of ${R.WAVES.length} rises ${g.next === 1 ? 'next turn' : `in ${g.next} turns`}. ${left} defender${left === 1 ? '' : 's'} on the field.`;
    return `The siege is on: every wave has risen. Slay the last ${left} defender${left === 1 ? '' : 's'} to open the Scar.`;
  }
  function renderLog() {
    $('log').innerHTML = G.log.slice(-14).reverse().map(l => `<li class="${l.tone}"><span class="t">T${l.turn}</span>${l.msg}</li>`).join('');
  }
  function renderTop() {
    $('sTurn').textContent = G.turn;
    const gain = R.income(G);
    $('income').innerHTML = '<h3>Resources</h3>';
    for (const [k, id] of [['c', 'sC'], ['stone', 'sStone'], ['wood', 'sWood'], ['food', 'sFood']]) {
      const dry = G.buildings.some(b => R.BUILDINGS[b.type].prod?.[k] && turnsLeft(b) <= SOON);
      $(id).textContent = G.res[k];
      $(`${id}In`).textContent = `+${gain[k]}`;
      $(`${id}In`).className = `gain${dry ? ' dry' : gain[k] ? '' : ' none'}`;
      $(id).parentElement.title = `+${gain[k]} when you end the turn${k === 'c' ? ', plus shards from slain demons' : ''}${dry ? '. A building that brings this in is about to run out' : ''}`;
      if (k === 'c' && G.faction === 'dwarves') $(id).parentElement.title += '. Dump demons leave no shards.';
      if (!$(id).parentElement.hidden) $('income').insertAdjacentHTML('beforeend', `<p><b>${k === 'c' ? 'Crystals' : cap(k)} · ${G.res[k]}</b><br>${$(id).parentElement.title}</p>`);
    }
    const n = R.turnsToSurge(G);
    $('sSurge').textContent = n === 1 ? 'next turn' : `${n} turns`;
    $('sSurgeWrap').classList.toggle('warn', n <= 1);
    $('sSurgeWrap').hidden = G.siege.state === 'broken';
    renderScar(G);
  }
  function renderScar(s) {
    const g = s.siege, remaining = R.scarRemaining(s);
    $('sScar').textContent = remaining;
    const imminent = g.state === 'broken' && g.next === 1 && remaining > 0;
    const eruption = !remaining ? 'clean' : imminent ? 'erupts this turn' : `erupts in ${g.next}`;
    $('sSiege').textContent = g.state === 'dormant' ? 'guarded'
      : g.state === 'broken' ? eruption
      : g.wave < R.WAVES.length ? `wave ${g.wave + 1}/${R.WAVES.length} ${g.next === 1 ? 'next turn' : `in ${g.next} turns`}`
      : `${R.siegeLeft(s)} defender${R.siegeLeft(s) === 1 ? '' : 's'} left`;
    $('sSiege').style.color = g.state === 'active' || imminent ? 'var(--bad)' : g.state === 'broken' ? 'var(--good)' : '';
  }

  // ---------- drawing ----------
  function resize() {
    camera.width = canvas.clientWidth; camera.height = canvas.clientHeight;
    if (!camera.size || (camera.width < 680) !== camera.narrow) {
      camera.narrow = camera.width < 680;
      camera.size = camera.width < 680 ? 56 : Math.max(48, Math.min(96, camera.width / 13, camera.height / 9.6));
      camera.x = ui.sel[0] + 0.5; camera.y = ui.sel[1] + 0.5;
    }
    dpr = Math.min(2, window.devicePixelRatio || 1);
    scaled.clear();
    canvas.width = camera.width * dpr; canvas.height = camera.height * dpr;
  }
  const canvasMap = document.createElement('canvas');
  canvasMap.width = canvasMap.height = 200;
  function renderMini() {
    const m = canvasMap.getContext('2d');
    const colors = { plains: '#a0ae56', mountain: '#958e8e', forest: '#326546', water: '#488aa8' };
    m.fillStyle = '#101827'; m.fillRect(0, 0, 200, 200);
    G.tiles.forEach((t, i) => {
      const seen = !G.fog || G.seen[i], visible = !G.fog || ui.vis[i];
      m.fillStyle = !seen ? '#101827' : (visible ? t.c : G.mem[i]) ? '#923b68' : colors[t.t];
      m.globalAlpha = visible || !seen ? 1 : 0.55;
      m.fillRect(i % R.W * 10, Math.floor(i / R.W) * 10, 10, 10);
    });
    m.globalAlpha = 1;
    for (const group of [G.buildings, G.units, G.demons]) {
      m.fillStyle = group === G.demons ? '#ff554f' : group === G.units ? '#89e6ff' : '#ffdd94';
      for (const e of group) if (!G.fog || ui.vis[R.idx(e.x, e.y)]) m.fillRect(e.x * 10 + 1, e.y * 10 + 1, 8, 8);
    }
  }
  function drawMap() {
    const { width, height, size } = camera;
    // Leave room to drag edge tiles clear of the floating controls.
    const limit = (c, n, span, margin) => {
      const pad = Math.max(0.5, Math.min(n / 2, (span / 2 - margin) / size));
      return Math.max(pad, Math.min(n - pad, c));
    };
    camera.x = limit(camera.x, R.W, width, 86);
    camera.y = limit(camera.y, R.H, height, 220 + size / 2);
    camera.left = Math.round(width / 2 - camera.x * size);
    camera.top = Math.round(height / 2 - camera.y * size);
    const scale = size * dpr / T;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, camera.left * dpr, camera.top * dpr);
    mini.drawImage(canvasMap, 0, 0);
    mini.strokeStyle = '#fff'; mini.lineWidth = 3;
    const left = Math.max(1.5, -camera.left / size * 10), top = Math.max(1.5, -camera.top / size * 10);
    mini.strokeRect(left, top, Math.min(198.5, (width - camera.left) / size * 10) - left, Math.min(198.5, (height - camera.top) / size * 10) - top);
  }
  function targetsFor() {
    const out = new Set();
    if (ui.mode === 'move') R.moveTargets(G, ui.unitId).forEach(([x, y]) => out.add(R.idx(x, y)));
    else if (ui.mode && ui.mode !== 'build') for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++) if (!modeProblem(ui.mode, x, y)) out.add(R.idx(x, y));
    return out;
  }
  const FLAME = ['...o...', '..oo...', '..ooo.o', 'o.oyo.o', 'ooyyooo', 'ooyyyoo', 'oyywyyo', 'oyywwyo', '.oywyo.'];
  function flame(cx, cy, size) {
    const p = Math.max(1, Math.round(T * 0.09 * size * dpr)) / dpr, x0 = cx - p * 3.5, y0 = cy + T * 0.32 * size - p * FLAME.length;
    const lick = j => calm.matches || j > 5 ? 0 : Math.round(Math.sin(beat() * 1.1 + j * 0.9 + cx)); // the tips lean about, the heart stays
    FLAME.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === '.') return;
      ctx.fillStyle = { o: '#ff6a2a', y: '#ffd34d', w: '#fff6c9' }[c]; ctx.fillRect(x0 + (i + lick(j)) * p, y0 + j * p, p, p);
    }));
  }
  const scaled = new Map(); // sprites shrunk to the size this screen needs
  function sprite(name, w, h, white) {
    const key = `${name} ${w} ${h}${white ? ' white' : ''}`;
    if (scaled.has(key)) return scaled.get(key);
    if (white) { // the same shape in white, for the moment a blow lands
      const c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = w; c.height = h; g.drawImage(sprite(name, w, h), 0, 0);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      scaled.set(key, c); return c;
    }
    let [x, y, sw, sh] = window.ART.at[name], src = sheet;
    for (let last = false; !last;) { // halve step by step, so small sprites keep their outlines
      last = sw <= w * 2;
      const c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = last ? w : Math.ceil(sw / 2); c.height = last ? h : Math.ceil(sh / 2);
      g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, sw, sh, 0, 0, c.width, c.height);
      [src, x, y, sw, sh] = [c, 0, 0, c.width, c.height];
    }
    scaled.set(key, src); return src;
  }
  function ground(name, px, py) { ctx.drawImage(sprite(name, Math.round(T * dpr), Math.round(T * dpr)), px, py, T, T); }
  function place(name, x, y, foot) { // where a sprite lands, in screen pixels
    const [, , w, h] = window.ART.at[name], k = (SIZE[name] || 1) * T / Math.max(w, h) * dpr;
    const dw = Math.max(1, Math.round(w * k)), dh = Math.max(1, Math.round(h * k));
    return { dw, dh, left: Math.round((x + 0.5) * T * dpr - dw / 2), top: Math.max(0, Math.round((y + foot) * T * dpr - dh)) };
  }
  function stand(name, x, y, foot = 0.98, idleId, g = ctx) { // a sprite standing on its tile; tall ones reach above it
    const { left, top, dw, dh } = place(name, x, y, foot);
    if (idleId == null || calm.matches || flash) {
      g.drawImage(sprite(name, dw, dh, flash), left / dpr, top / dpr, dw / dpr, dh / dpr);
      return;
    }
    const frames = IDLE[name];
    const frame = (beat() + idleId * 5) % frames;
    const img = idleFrame(name, frame, frames);
    const lift = name === 'lich' ? 0.06 : name === 'imp' ? 0.08 : name === 'prince' ? 0.035 : 0;
    const hover = dh * lift * (1 - Math.cos(2 * Math.PI * frame / frames));
    g.drawImage(img, (left - dw / 8) / dpr, (Math.max(0, top - hover) - dh / 8) / dpr, dw * 1.25 / dpr, dh * 1.25 / dpr);
  }

  // ---------- idle life ----------
  const BEAT = 125; // ms; everything idle moves in steps this long, like the frames of an old game
  const IDLE = {
    spearman: 22, templar: 28, archer: 18, paladin: 32,
    ironguard: 24, runeguard: 26, thunderer: 20, golem: 32,
    warden: 20, moonwarden: 24, treant: 34,
    skeleton: 18, skeletonBig: 26, lich: 24, colossus: 30,
    imp: 10, fiend: 16, horror: 14, prince: 28,
  };
  // Cache one loop at the board art's native resolution, shared by every copy of a unit.
  // Each pull fades to zero at its edge, so a moving limb never splits off at a seam.
  function idleFrame(name, frame, frames) {
    const key = `${name} idle ${frame}`;
    if (scaled.has(key)) return scaled.get(key);
    const [, , w, h] = window.ART.at[name];
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = Math.round(w * 1.25); c.height = Math.round(h * 1.25);
    const ox = Math.round(w / 8), oy = Math.round(h / 8);
    g.drawImage(sprite(name, w, h), ox, oy);
    const src = g.getImageData(0, 0, c.width, c.height), out = g.createImageData(c.width, c.height);
    const dx = new Float32Array(c.width * c.height), dy = new Float32Array(dx.length);
    // Art coordinates and displacements are percentages of the sprite, excluding padding.
    function pull(x, y, rx, ry, mx, my) {
      const cx = ox + x * w / 100, cy = oy + y * h / 100;
      rx *= w / 100; ry *= h / 100;
      for (let j = Math.max(0, Math.floor(cy - ry)); j < Math.min(c.height, cy + ry); j++) {
        const row = 1 - ((j - cy) / ry) ** 2;
        for (let i = Math.max(0, Math.floor(cx - rx)); i < Math.min(c.width, cx + rx); i++) {
          const a = row - ((i - cx) / rx) ** 2;
          if (a <= 0) continue;
          const k = j * c.width + i, weight = a * a * (3 - 2 * a);
          dx[k] += weight * mx * w / 100; dy[k] += weight * my * h / 100;
        }
      }
    }
    const t = frame / frames * 2 * Math.PI, sway = Math.sin(t), rise = (1 - Math.cos(t)) / 2;
    const pulse = rise ** 3, flutter = Math.sin(2 * t);
    switch (name) {
      case 'spearman': // brace the shield, tilt the spear about the grip
        pull(23, 2, 30, 63, 6 * sway, 0);
        pull(85, 61, 40, 37, 2 * pulse, -5 * pulse); break;
      case 'templar': // bow toward the sun lance
        pull(64, 28, 36, 38, -4 * pulse, 5 * pulse);
        pull(10, 84, 39, 42, 3 * sway, -4 * rise); break;
      case 'archer': // sight along the shaft, then ease the draw
        pull(77, 37, 68, 66, 0, -6 * rise);
        pull(24, 39, 31, 27, -5 * pulse, -2 * rise); break;
      case 'paladin':
        pull(19, 29, 37, 66, 0, -7 * pulse);
        pull(83, 59, 36, 50, -3 * rise, -2 * rise); break;
      case 'ironguard': // heft the axe and settle it again
        pull(15, 40, 36, 58, -2 * sway, -8 * pulse);
        pull(55, 32, 37, 51, 2 * rise, 2 * rise); break;
      case 'runeguard':
        pull(83, 61, 38, 55, 4 * pulse, -6 * pulse);
        pull(23, 29, 31, 41, 4 * rise, 0); break;
      case 'thunderer': // barrel dips, lantern swings behind it
        pull(99, 39, 73, 44, 0, 7 * rise);
        pull(9, 65, 22, 30, 4 * sway, 0); break;
      case 'golem':
        pull(19, 62, 34, 48, -2 * rise, -6 * rise);
        pull(86, 63, 29, 43, 1 - rise, -5 * (1 - rise));
        pull(57, 20, 44, 60, 0, 3 * sway); break;
      case 'warden': // wind catches the cloak and loose hair
        pull(8, 70, 47, 38, 4 * sway, -6 * rise);
        pull(27, 30, 32, 32, -3 * rise, 3 * flutter); break;
      case 'moonwarden':
        pull(68, 9, 39, 41, -5 * rise, -2 * rise);
        pull(63, 63, 32, 33, -4 * rise, 2 * rise);
        pull(9, 69, 34, 32, -3 * sway, -4 * rise); break;
      case 'treant':
        pull(49, 6, 82, 67, 6 * sway, 0);
        pull(19, 31, 32, 34, 0, 3 * flutter);
        pull(85, 75, 24, 42, -3 * sway, -3 * rise); break;
      case 'skeleton': { // two quick clacks, then stillness
        const clack = Math.sin(4 * t) * pulse;
        pull(56, 12, 27, 26, 4 * clack, -4 * Math.abs(clack));
        pull(24, 61, 40, 34, 0, 4 * clack); break;
      }
      case 'skeletonBig':
        pull(33, 76, 34, 35, 5 * rise, -8 * rise);
        pull(79, 55, 37, 43, -3 * pulse, -3 * pulse); break;
      case 'lich':
        pull(87, 36, 24, 39, 2 * sway, -7 * rise);
        pull(13, 86, 44, 34, 4 * flutter, 3 * sway); break;
      case 'colossus': // shoulders roll in opposition to the heavy hands
        pull(29, 24, 37, 38, 2 * sway, -4 * sway);
        pull(84, 62, 33, 46, 3 * sway, 6 * sway);
        pull(12, 68, 26, 40, 2 * sway, -5 * sway); break;
      case 'imp':
        pull(18, 21, 47, 41, -3 * flutter, 10 * flutter);
        pull(86, 28, 28, 39, 2 * flutter, 8 * flutter);
        pull(16, 74, 32, 32, 0, 5 * sway); break;
      case 'fiend':
        pull(52, 29, 76, 65, 5 * pulse, 8 * pulse);
        pull(87, 79, 30, 36, 4 * rise, -3 * rise); break;
      case 'horror':
        pull(32, 10, 43, 34, 6 * flutter, -7 * rise);
        pull(80, 46, 33, 40, 4 * sway, 5 * flutter);
        pull(8, 71, 21, 38, 3 * flutter, -6 * rise); break;
      case 'prince':
        pull(6, 27, 42, 57, -5 * rise, -6 * rise);
        pull(94, 27, 42, 57, 5 * rise, -6 * rise);
        pull(68, 90, 37, 29, 3 * sway, -4 * rise); break;
    }
    const pixels = new Uint32Array(src.data.buffer), result = new Uint32Array(out.data.buffer);
    for (let i = 0; i < result.length; i++) result[i] = pixels[i - Math.round(dx[i]) - c.width * Math.round(dy[i])];
    g.putImageData(out, 0, 0);
    scaled.set(key, c); return c;
  }
  // Which pixels are lights, by colour, and what they dim to.
  const LIGHT = {
    warm: [(r, g, b) => r > 190 && g > 95 && b < 150 && r > b + 80, '#7a3212'],
    violet: [(r, g, b) => r > 95 && b > 100 && g < b - 30, '#2c0f42'],
    cyan: [(r, g, b) => b > 130 && g > 130 && r < g - 25, '#12507a'],
    gold: [(r, g, b) => r > 190 && g > 95 && b < 190 && r > b + 50, '#a85f12'],
    green: [(r, g, b) => g > 170 && g > b + 25 && g >= r, '#3c6f2a'],
  };
  // What stirs on each thing rooted to its tile, in fractions of its sprite. lights: colour and box. moves: a way to move and the box it moves.
  // smoke and motes: where they rise from. pace: how much faster than usual it all runs.
  const LIFE = {
    hold: { lights: [['warm', 0.3, 0.62, 0.8, 1]] },
    lodge: { lights: [['warm', 0.2, 0.66, 0.95, 1]], moves: [['float', 0, 0, 1, 0.34]] },
    mine: { lights: [['violet', 0.4, 0.55, 0.7, 0.74], ['warm', 0.5, 0.38, 0.65, 0.5]] },
    barracks_d: { lights: [['warm', 0.1, 0.5, 0.36, 0.85], ['warm', 0.58, 0.5, 0.9, 0.85]], smoke: [0.36, 0.02] },
    keep: { lights: [['warm', 0.25, 0.8, 0.75, 1]], moves: [['wave', 0.56, 0.03, 0.8, 0.15], ['wave', 0.19, 0.28, 0.3, 0.37], ['wave', 0.89, 0.28, 1, 0.37]] },
    chapel: { lights: [['warm', 0.35, 0, 0.65, 0.24], ['warm', 0.15, 0.5, 0.85, 1]] },
    tower: { lights: [['warm', 0.25, 0.35, 0.6, 0.5], ['warm', 0.25, 0.65, 0.5, 0.82]], moves: [['wave', 0.6, 0.02, 1, 0.13]] },
    barracks_h: { lights: [['warm', 0.5, 0.66, 0.95, 0.9]], smoke: [0.76, 0.02] },
    grove: { lights: [['warm', 0.3, 0.2, 0.7, 0.95], ['cyan', 0, 0.5, 1, 1]] },
    thornheart: { lights: [['warm', 0.4, 0.19, 0.63, 0.37]] },
    circle: { lights: [['green', 0, 0, 1, 1]], motes: [0.52, 0.65, '#c9f59a'] },
    moonwell: { lights: [['cyan', 0, 0.4, 1, 1]], moves: [['swing', 0.35, 0.28, 0.65, 0.42]], motes: [0.5, 0.5, '#9ff3ff'] },
    athenaeum: { lights: [['warm', 0, 0.45, 1, 1], ['violet', 0.4, 0, 0.6, 0.16]] },
    ossuary: { motes: [0.5, 0.6, '#c58bff'] },
    scriptorium: { lights: [['warm', 0.05, 0.3, 0.47, 0.85]], smoke: [0.67, 0.02] },
    spire: { lights: [['violet', 0.3, 0.3, 0.75, 0.9]], motes: [0.52, 0.1, '#d79bff'] },
    quarry: { moves: [['swing', 0.65, 0.14, 0.89, 0.49]] },
    lumber: { lights: [['warm', 0.3, 0.3, 0.45, 0.46]], smoke: [0.71, 0.02] },
    farm: { lights: [['warm', 0.36, 0.27, 0.46, 0.38], ['warm', 0.33, 0.46, 0.48, 0.6], ['warm', 0.66, 0.46, 0.76, 0.58]], smoke: [0.68, 0.02] },
    tree1: { lights: [['cyan', 0, 0, 1, 0.8]], moves: [['sway', 0, 0, 1, 0.85]] },
    tree2: { lights: [['violet', 0, 0.1, 1, 0.75]], moves: [['sway', 0, 0, 1, 0.85]] },
    tree3: { lights: [['violet', 0, 0.1, 1, 0.75]], moves: [['sway', 0, 0, 1, 0.8]] },
    dump: { lights: [['violet', 0.1, 0, 0.9, 0.62]], moves: [['heave', 0.2, 0, 0.8, 0.55]], motes: [0.5, 0.1, '#c45be8'] },
    erupting: { pace: 2, lights: [['violet', 0.1, 0.1, 0.9, 0.78]], moves: [['float', 0, 0, 1, 0.4]], motes: [0.5, 0.3, '#ff8a3d'] },
    ritual: { lights: [['gold', 0.2, 0, 0.8, 0.66], ['gold', 0, 0.8, 1, 1]], moves: [['heave', 0, 0.48, 0.32, 0.92], ['heave', 0.68, 0.48, 1, 0.92]], motes: [0.5, 0.5, '#ffe58a'] },
  };
  function beat() { return calm.matches ? 0 : Math.floor(performance.now() / BEAT); }
  function lightsOf(name, w, h, n) { // only the lit pixels of one light, in its dimmed colour
    const key = `${name} ${w} ${h} light ${n}`;
    if (scaled.has(key)) return scaled.get(key);
    const [hue, x0, y0, x1, y1] = LIFE[name].lights[n], [lit, dim] = LIGHT[hue];
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = w; c.height = h; g.drawImage(sprite(name, w, h), 0, 0);
    const d = g.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const x = i / 4 % w / w, y = Math.floor(i / 4 / w) / h;
      p[i + 3] = p[i + 3] > 200 && x >= x0 && x < x1 && y >= y0 && y < y1 && lit(p[i], p[i + 1], p[i + 2]) ? 255 : 0;
    }
    g.putImageData(d, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = dim; g.fillRect(0, 0, w, h);
    scaled.set(key, c); return c;
  }
  const FRAMES = 16; // in one swing there and back
  function pad() { return Math.ceil(T * dpr * 0.12); } // room around a sprite for what leans out of it
  // The sprite, or light n of it, with its moving parts at one frame of their swing.
  function moved(name, w, h, frame, n) {
    const key = `${name} ${w} ${h} frame ${frame} ${n}`;
    if (scaled.has(key)) return scaled.get(key);
    const m = pad(), c = document.createElement('canvas'), g = c.getContext('2d'), img = n === undefined ? sprite(name, w, h) : lightsOf(name, w, h, n);
    c.width = w + 2 * m; c.height = h + 2 * m; g.translate(m, m); g.drawImage(img, 0, 0);
    const a = Math.max(1, T * dpr * 0.07), swing = f => Math.sin((frame / FRAMES + f) * 2 * Math.PI), sunk = Math.round(a * (0.5 + 0.5 * swing(0)));
    for (const [way, x0, y0, x1, y1] of LIFE[name].moves || []) {
      const x = Math.round(x0 * w), y = Math.round(y0 * h), bw = Math.round(x1 * w) - x, bh = Math.round(y1 * h) - y;
      g.clearRect(x, y, bw, bh);
      const row = (r, dx) => g.drawImage(img, x, y + r, bw, 1, x + dx, y + r, bw, 1);
      if (way === 'float') g.drawImage(img, x, y, bw, bh, x, y + sunk - Math.round(a / 2), bw, bh);
      else if (way === 'heave') g.drawImage(img, x, y, bw, bh, x, y + sunk, bw, bh - sunk); // the foot stays, the top sinks
      else if (way === 'wave') for (let q = 0; q < bw; q++) g.drawImage(img, x + q, y, 1, bh, x + q, y + Math.round(0.8 * a * q / bw * swing(-q / bw * 0.6)), 1, bh); // a flag, held at the pole
      else if (way === 'sway') for (let r = 0; r < bh; r++) row(r, Math.round(a * ((bh - r) / bh) ** 1.4 * swing(0))); // rooted at the bottom
      else for (let r = 0; r < bh; r++) row(r, Math.round(a * r / bh * swing(0))); // hung from the top
    }
    scaled.set(key, c); return c;
  }
  function alive(name, seed, x, y, g = ctx) { // a building, tree, dump or ritual, going about its business
    if (flash || calm.matches) return stand(name, x, y, 0.98, null, g);
    const life = LIFE[name], t = (beat() + seed * 7) * (life.pace || 1), { left, top, dw, dh } = place(name, x, y, 0.98), m = pad();
    const frame = life.moves ? t % FRAMES : 0;
    const put = n => g.drawImage(moved(name, dw, dh, frame, n), (left - m) / dpr, (top - m) / dpr, (dw + 2 * m) / dpr, (dh + 2 * m) / dpr);
    put();
    (life.lights || []).forEach((_, n) => { // two slow waves out of step look like a flame, not a lamp switch
      g.globalAlpha = 0.42 + 0.26 * Math.sin(t * 0.55 + n * 2) + 0.16 * Math.sin(t * 1.7 + n);
      put(n);
    });
    g.globalAlpha = 1;
    if (!life.smoke && !life.motes) return;
    const at = (fx, fy) => [(left + fx * dw) / dpr / T, (top + fy * dh) / dpr / T];
    if (life.smoke) for (let i = 0; i < 4; i++) {
      const q = (t / 24 + i / 4) % 1, [sx, sy] = at(...life.smoke);
      ctx.globalAlpha = 0.85 * (1 - q); dot(sx + 0.2 * q + 0.04 * Math.sin(q * 9 + i), sy - 0.55 * q, 0.1 + 0.12 * q, '#d9d4e2');
    }
    if (life.motes) for (let i = 0; i < 5; i++) {
      const q = (t / 20 + i / 5) % 1, [sx, sy] = at(life.motes[0], life.motes[1]);
      ctx.globalAlpha = 1 - q; dot(sx + 0.28 * Math.sin(i * 2.4 + 1), sy - 0.6 * q, 0.1, life.motes[2]);
    }
    ctx.globalAlpha = 1;
  }
  function base(x, y, fill, rim, r = 0.4) { // the coloured ground that shows whose side a figure is on
    ctx.beginPath(); ctx.ellipse((x + 0.5) * T, (y + 0.82) * T, T * r, T * 0.17, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = rim; ctx.lineWidth = Math.max(1, T * 0.05); ctx.stroke();
  }
  function hpBar(x, y, hp, max, w = T - 8) {
    if (hp >= max) return;
    ctx.fillStyle = '#000a'; ctx.fillRect(x * T + 4, y * T + 2, w, 3);
    ctx.fillStyle = hp / max > 0.5 ? '#7fd18b' : hp / max > 0.25 ? '#e6c36a' : '#f07a7a';
    ctx.fillRect(x * T + 4, y * T + 2, Math.max(1, w * hp / max), 3);
  }
  function rankStar(sx, sy, radius) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = radius * (i % 2 ? 0.45 : 1);
      ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fillStyle = '#ffcf5a'; ctx.fill(); ctx.strokeStyle = '#4a3300'; ctx.lineWidth = 1; ctx.stroke();
  }
  function letter(ch, cx, cy, size, color, edge) {
    ctx.fillStyle = color; ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = Math.max(2, size * 0.28); ctx.lineJoin = 'round'; ctx.strokeText(ch, cx, cy + 0.5); }
    ctx.fillText(ch, cx, cy + 0.5);
  }
  function countdown(x, y, turns, color) { // turns left, on a disc in the tile's top right corner
    const r = T * 0.2, cx = (x + 1) * T - r, cy = y * T + r;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    letter(String(turns), cx, cy, Math.round(T * 0.26), '#1a1410');
  }
  function draw() {
    if (!sheet.complete) return; // onload draws
    const G = board();
    const st = FACTION_STYLE[G.faction];
    const land = R.territory(G);
    const rooted = new Set([...G.buildings, ...G.trees, ...G.dumps, ...G.rituals].map(o => R.idx(o.x, o.y)));
    const over = []; // health bars and carried corruption, drawn above every sprite
    const targets = play ? [] : targetsFor(), lens = ui.lens && !play;
    drawMap();
    ctx.save();
    if (play && play.shake) ctx.translate(...play.shake);
    const fog = G.fog, vis = play ? play.vis : ui.vis;
    const above = (id, f) => over.push(() => posed(id, f));
    for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++) {
      const i = R.idx(x, y), px = x * T, py = y * T;
      if (fog && !G.seen[i]) {
        ctx.fillStyle = '#121018'; ctx.fillRect(px, py, T, T);
        ctx.strokeStyle = 'rgba(255,255,255,0.03)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
        continue;
      }
      const t = !fog || vis[i] ? R.tile(G, x, y) : { t: R.tile(G, x, y).t, c: G.mem[i], h: R.tile(G, x, y).h };
      // peaks and pines are cleared where something stands rooted, so it reads cleanly
      ground(t.t === 'plains' && (x * 7 + y * 13) % 9 === 0 ? 'plains2' : t.t !== 'water' && rooted.has(i) ? 'plains' : t.t, px, py);
      if (t.c > 0 && !R.isDump(G, x, y)) {
        ctx.globalAlpha = 0.5 + 0.08 * t.c; // the land still shows through
        if (R.isScar(x, y)) { // one rift across nine tiles
          const n = Math.round(T * 3 * dpr), k = n / 3;
          ctx.drawImage(sprite('scar', n, n), (x - R.CENTER + 1) * k, (y - R.CENTER + 1) * k, k, k, px, py, T, T);
        } else ground('corrupt', px, py);
        ctx.globalAlpha = 1;
        if (T >= 22 && !lens) letter(String(t.c), px + T * 0.85, py + T * 0.82, Math.round(T * 0.3), '#f0d2ff', 'rgba(40, 8, 54, 0.75)');
      }
      if (t.h > 0) { // holy ground dims as the blessing runs out
        ctx.fillStyle = `rgba(255, 214, 92, ${0.12 + 0.05 * t.h})`; ctx.fillRect(px, py, T, T);
        if (T >= 22) {
          ctx.fillStyle = '#4a3300'; ctx.font = `600 ${Math.round(T * 0.3)}px system-ui, sans-serif`;
          ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(String(t.h), px + T - 3, py + T - 1);
        }
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
      if (fog && !vis[i]) { ctx.fillStyle = 'rgba(14, 12, 20, 0.55)'; ctx.fillRect(px, py, T, T); }
    }
    if (lens) drawLens();
    // your land's border
    ctx.strokeStyle = 'rgba(230, 195, 106, 0.85)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++) {
      if (!land.has(R.idx(x, y))) continue;
      const out = (nx, ny) => nx < 0 || ny < 0 || nx >= R.W || ny >= R.H || !land.has(R.idx(nx, ny));
      if (out(x, y - 1)) { ctx.moveTo(x * T, y * T + 1); ctx.lineTo(x * T + T, y * T + 1); }
      if (out(x, y + 1)) { ctx.moveTo(x * T, y * T + T - 1); ctx.lineTo(x * T + T, y * T + T - 1); }
      if (out(x - 1, y)) { ctx.moveTo(x * T + 1, y * T); ctx.lineTo(x * T + 1, y * T + T); }
      if (out(x + 1, y)) { ctx.moveTo(x * T + T - 1, y * T); ctx.lineTo(x * T + T - 1, y * T + T); }
    }
    ctx.stroke();
    // the Scar
    const open = G.siege.state === 'broken';
    ctx.save(); ctx.setLineDash(open ? [] : [5, 4]); ctx.strokeStyle = open ? '#7fd18b' : '#ff5a6a'; ctx.lineWidth = 2;
    ctx.strokeRect((R.CENTER - 1) * T + 1, (R.CENTER - 1) * T + 1, 3 * T - 2, 3 * T - 2); ctx.restore();
    // the dump
    for (const d of G.dumps) {
      const cx = d.x * T + T / 2, cy = d.y * T + T / 2;
      const soon = d.peak && d.erupt === 1;
      posed('dump', () => alive(soon ? 'erupting' : 'dump', d.x + d.y, d.x, d.y), d);
      if (soon || d.full) { // red when it is about to erupt, dashed once it takes no more
        ctx.save(); if (!soon) ctx.setLineDash([4, 3]);
        ctx.strokeStyle = soon ? '#ff4a5e' : '#d9b3e8'; ctx.lineWidth = 2; ctx.strokeRect(d.x * T + 1.5, d.y * T + 1.5, T - 3, T - 3); ctx.restore();
      }
      letter(String(d.pile), cx, cy + T * 0.18, Math.round(T * 0.4), d.full ? '#d9b3e8' : '#ffe6ff', '#2a0c38');
      if (d.peak) {
        countdown(d.x, d.y, d.erupt, soon ? '#ff4a5e' : '#e6c36a');
      }
      if (lens) {
        const risk = ui.danger.rise.find(([x, y]) => x === d.x && y === d.y);
        if (risk) riseIcon(risk[2], d.x + 0.25, d.y + 0.25);
      }
    }
    if (!play) drawSpots();
    // targets for the current action
    for (const i of targets) {
      const x = i % R.W, y = Math.floor(i / R.W);
      if (!lens) { ctx.fillStyle = 'rgba(143, 211, 255, 0.28)'; ctx.fillRect(x * T, y * T, T, T); } // under the lens, only an outline, so the danger still shows
      ctx.strokeStyle = 'rgba(143, 211, 255, 0.9)'; ctx.lineWidth = lens ? 2.5 : 1.5; ctx.strokeRect(x * T + 1.5, y * T + 1.5, T - 3, T - 3);
    }
    // trees
    for (const tr of G.trees) {
      const cx = tr.x * T + T / 2, cy = tr.y * T + T / 2;
      posed(tr.id, () => alive('tree' + tr.stage, tr.id, tr.x, tr.y));
      if (tr.fire) { // beside a troop standing on the tree, so both show
        const shared = G.units.some(u => u.x === tr.x && u.y === tr.y);
        above(tr.id, () => (shared ? flame(cx - T * 0.3, cy + T * 0.2, 0.7) : flame(cx, cy, 1)));
      }
      above(tr.id, () => hpBar(tr.x, tr.y, tr.hp, R.TREE.hp[tr.stage]));
    }
    // the chain of linked Chapels
    ctx.strokeStyle = 'rgba(255, 232, 160, 0.9)'; ctx.lineWidth = 2; ctx.beginPath();
    for (const [c, from] of R.chapelLinks(G)) { ctx.moveTo(from.x * T + T / 2, from.y * T + T / 2); ctx.lineTo(c.x * T + T / 2, c.y * T + T / 2); }
    ctx.stroke();
    // buildings
    for (const b of G.buildings) {
      posed(b.id, () => alive(b.type, b.id, b.x, b.y));
      if (b.fire) above(b.id, () => flame((b.x + 0.76) * T, (b.y + 0.3) * T, 0.8));
      if (b.training) above(b.id, () => countdown(b.x, b.y, b.training.blocked ? '!' : 1, '#92e5ff'));
      above(b.id, () => hpBar(b.x, b.y, b.hp, R.BUILDINGS[b.type].hp));
    }
    // rituals
    for (const r of G.rituals) {
      posed(r.id, () => alive('ritual', r.id, r.x, r.y));
      above(r.id, () => countdown(r.x, r.y, r.left, '#fff3c4'));
      above(r.id, () => hpBar(r.x, r.y, r.hp, R.RITUAL.hp, T * 0.58 - 4)); // short, to clear the countdown
    }
    // troops
    for (const u of G.units) posed(u.id, () => {
      const spent = u.moved && !(play ? 0 : foes(u).length); // nothing left to do this turn
      const cx = u.x * T + T / 2, cy = u.y * T + T / 2;
      const ranked = R.isKnight(u) || Object.values(R.RANKS).some(k => k.to === u.type);
      base(u.x, u.y, spent ? 'rgba(20, 16, 28, 0.55)' : st.light, ranked ? '#ffcf5a' : '#fff');
      ctx.globalAlpha = spent ? 0.65 : 1;
      stand(spriteOf(u), u.x, u.y, 0.94, spent ? undefined : u.id); // one that is done stands still
      ctx.globalAlpha = 1;
      if (ranked) rankStar(cx - T * 0.27, cy - T * 0.25, T * 0.2);
      if (ui.guard.has(u.id)) { // a shield for a troop on guard
        const gx = cx - T * 0.3, gy = cy + T * 0.2, r = T * 0.15;
        ctx.beginPath(); ctx.moveTo(gx - r, gy - r); ctx.lineTo(gx + r, gy - r); ctx.lineTo(gx + r, gy + r * 0.3); ctx.lineTo(gx, gy + r * 1.4); ctx.lineTo(gx - r, gy + r * 0.3); ctx.closePath();
        ctx.fillStyle = '#8fd3ff'; ctx.fill(); ctx.strokeStyle = '#10212e'; ctx.lineWidth = Math.max(1, T * 0.04); ctx.stroke();
      }
      if (u.fire || u.scorch) flame(cx + T * 0.27, cy - T * 0.2, 0.7);
      if (u.carry) above(u.id, () => { // the corruption it carries
        const bx = cx + T * 0.27, by = cy + T * 0.26;
        ctx.fillStyle = '#6b2a86'; ctx.beginPath(); ctx.arc(bx, by, T * (u.carry > 9 ? 0.24 : 0.19), 0, Math.PI * 2); ctx.fill();
        letter(String(u.carry), bx, by, Math.round(T * (u.carry > 9 ? 0.26 : 0.28)), '#f2c9ff');
      });
      above(u.id, () => hpBar(u.x, u.y, u.hp, R.maxHp(u)));
    });
    // demons
    for (const d of G.demons) posed(d.id, p => {
      if (fog && !vis[R.idx(Math.round(d.x + (p.dx || 0)), Math.round(d.y + (p.dy || 0)))]) return;
      base(d.x, d.y, 'rgba(224, 52, 84, 0.8)', d.siege ? '#ffcf5a' : '#4a0716', d.type === 'prince' ? 0.6 : 0.4);
      stand(d.type, d.x, d.y, 0.94, d.id);
      above(d.id, () => hpBar(d.x, d.y, d.hp, R.DEMONS[d.type].hp));
    });
    for (const f of over) f();
    if (play) for (const f of play.fx) f();
    if (!play && ui.mode === 'move') {
      const u = G.units.find(e => e.id === ui.unitId);
      for (const i of targets) {
        if (fog && !vis[i]) continue;
        const x = i % R.W, y = Math.floor(i / R.W);
        const scorch = u.scorch && !R.touchesWater(G, x, y) && !R.nearMoonwell(G, { x, y });
        const loss = Number(!!scorch) - R.groundHealth(G, { type: u.type, x, y });
        if (loss > 0) letter(`−${loss}`, (x + 0.5) * T, (y + 0.42) * T, Math.max(11, Math.round(T * 0.36)), '#fff', '#8a1020');
      }
    }
    // demons the chosen troop can hit
    if (!play && ui.mode === 'move') for (const d of foes(G.units.find(u => u.id === ui.unitId))) {
      ctx.fillStyle = 'rgba(255, 74, 94, 0.22)'; ctx.fillRect(d.x * T, d.y * T, T, T);
      ctx.strokeStyle = '#ff4a5e'; ctx.lineWidth = Math.max(2, T * 0.08); ctx.strokeRect(d.x * T + 2, d.y * T + 2, T - 4, T - 4);
    }
    // demons opened up by an attack this turn, and what the next ordered one adds
    if (!play) for (const d of G.demons) if (R.pressBonus(d) && (!fog || vis[R.idx(d.x, d.y)])) {
      const bx = (d.x + 0.76) * T, by = (d.y + 0.26) * T;
      ctx.fillStyle = '#7fd18b'; ctx.beginPath(); ctx.arc(bx, by, T * 0.24, 0, Math.PI * 2); ctx.fill();
      letter(`+${R.pressBonus(d)}`, bx, by, Math.round(T * 0.3), '#0f2414');
    }
    // siege countdown on the Scar's corner
    if ((open && R.scarRemaining(G)) || (G.siege.state === 'active' && G.siege.wave < R.WAVES.length)) {
      const bx = (R.CENTER + 2) * T - 2, by = (R.CENTER - 1) * T + 2, br = T * 0.24, soon = G.siege.next === 1;
      ctx.fillStyle = soon ? '#ff4a5e' : '#e6c36a'; ctx.beginPath(); ctx.arc(bx - br, by + br, br, 0, Math.PI * 2); ctx.fill();
      letter(String(G.siege.next), bx - br, by + br, Math.round(T * 0.3), '#1a1410');
    }
    if (lens) drawDamage();
    if (!play) drawPreview();
    if (ui.mode === 'ritual' || ui.mode === 'consecrate') for (const i of targets) {
      const x = i % R.W, y = Math.floor(i / R.W);
      const n = ui.mode === 'ritual' ? R.ritualTurns(G, x, y) : R.consecrationArea(G, x, y).length;
      letter(String(n), (x + 0.5) * T, (y + 0.5) * T, Math.max(11, Math.round(T * 0.42)), '#fff4b0', '#322007');
    }
    // selection
    if (ui.sel && !play) {
      ctx.strokeStyle = '#ffdc75'; ctx.lineWidth = 3;
      ctx.strokeRect(ui.sel[0] * T + 1.5, ui.sel[1] * T + 1.5, T - 3, T - 3);
    }
    ctx.restore();
  }

  // ---------- animation ----------
  // The rules settle a whole turn at once. They hand over the board as it stood before each phase and what then happened,
  // and this plays the phases back on those copies. The real game state is already at the end of the turn.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  // What a fighter shoots, by colour. Everyone else walks up and strikes.
  const SHOT = { archer: '#f7e7b8', warden: '#b8f29a', moonwarden: '#cfd8ff', thunderer: '#ffb14d', lich: '#8dff6a', hold: '#ffb14d', keep: '#f7e7b8', tower: '#f7e7b8', grove: '#b8f29a', thornheart: '#a3ef52', athenaeum: '#d79bff', spire: '#d79bff' };
  const FIREBALL = '#ff7a2a';
  function board() { return play ? play.view : G; }
  // Draws a figure where the animation has it. A figure that is blinking out is skipped.
  function posed(id, f, at) {
    const p = (play && play.pose.get(at ? `${id} ${at.x} ${at.y}` : id)) || {};
    if (p.hide) return;
    ctx.save(); ctx.translate(Math.round((p.dx || 0) * T * dpr) / dpr, Math.round((p.dy || 0) * T * dpr) / dpr);
    flash = !!p.white; f(p); flash = false; ctx.restore();
  }
  function pose(id, p) { play.pose.set(id, { ...play.pose.get(id), ...p }); }
  function find(id) { const v = play.view; for (const l of [v.units, v.demons, v.buildings, v.trees, v.rituals]) { const e = l.find(e => e.id === id); if (e) return e; } }
  function sees(x, y) { return !play.view.fog || play.vis[R.idx(x, y)]; }
  // Runs show(0 to 1) from `at` for `len` ms, then end().
  function cue(at, len, show, end) { play.cues.push({ at, until: at + len, len, show, end }); }
  function dot(x, y, size, color) { const s = Math.max(2, Math.round(size * T)); ctx.fillStyle = color; ctx.fillRect(Math.round(x * T - s / 2), Math.round(y * T - s / 2), s, s); }

  function playBack(phases) {
    // Compare before playback mutates snapshots. A troop may earn a rank and die later in the same turn.
    play = { phases: [] };
    phases.forEach((phase, i) => {
      play.phases.push(phase);
      if (!['duel', 'strikes', 'demons', 'eruption'].includes(phase.kind)) return;
      const board = phases[i + 1]?.board || G, before = new Map(phase.board.units.map(u => [u.id, u]));
      const promoted = board.units.filter(u => before.has(u.id) && spriteOf(before.get(u.id)) !== spriteOf(u) && spriteOf(u) !== 'skeleton');
      if (promoted.length) play.phases.push({ kind: 'promote', board, what: promoted.map(u => ({ u, from: spriteOf(before.get(u.id)) })) });
      const leveled = board.units.filter(u => before.has(u.id) && R.level(u) > R.level(before.get(u.id)));
      if (leveled.length) play.phases.push({ kind: 'levelUp', board, what: leveled });
    });
    nextPhase(performance.now());
  }
  function nextPhase(now) {
    const p = play.phases.shift();
    if (!p) return settle();
    if (['strikes', 'demons', 'duel'].includes(p.kind)) p.board.units.forEach(u => { u.moved = false; });
    Object.assign(play, { view: p.board, vis: R.visibility(p.board), cues: [], pose: new Map(), hits: new Map(), fx: [], shake: null, start: now });
    SCENES[p.kind](p.what);
    play.raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    const t = now - play.start;
    play.pose.clear(); play.fx = []; play.shake = null;
    for (;;) { // ends run in order, even when a slow frame passes several, and may add cues
      const c = play.cues.filter(c => c.until <= t).sort((a, b) => a.until - b.until)[0];
      if (!c) break;
      play.cues.splice(play.cues.indexOf(c), 1);
      if (c.end) c.end(c.until);
    }
    if (!play.cues.length) return nextPhase(now);
    for (const c of play.cues) if (t >= c.at) c.show((t - c.at) / c.len);
    if ($('battle').hidden) draw();
    play.raf = requestAnimationFrame(tick);
  }
  function settle() { cancelAnimationFrame(play.raf); $('battle').hidden = true; play = null; finish(); }

  function burst(at, x, y, color, n = 7) {
    if (!sees(x, y)) return;
    cue(at, 240, k => play.fx.push(() => { for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.12 + 0.42 * k; dot(x + 0.5 + Math.cos(a) * r, y + 0.5 + Math.sin(a) * r, 0.12 * (1 - k), color); } }));
  }
  const COLLAPSE = 920;
  function collapse(at, b, depleted) {
    const { id, type, x, y } = b, cx = x + 0.5, foot = y + 0.98;
    const tint = type === 'chapel' ? '#ff3965' : FACTION_STYLE[play.view.faction].light;
    const color = depleted ? '#d1b389' : tint;
    cue(at, COLLAPSE, k => {
      pose(id, { hide: true });
      play.fx.push(() => {
        const { left, top, dw, dh } = place(type, x, y, 0.98), img = sprite(type, dw, dh);
        const p = Math.max(0, (k - 0.12) / 0.88);
        if (!depleted) {
          glow(cx, y + 0.5, 1.6, color, 1 - p);
          if (type === 'chapel') ring(cx, y + 0.5, 0.5 + 1.4 * p, color, p);
        }
        // Fracture the actual sprite. Exhausted sites fold inward instead of exploding.
        for (let i = 0; i < 12; i++) {
          const col = i % 4, row = Math.floor(i / 4);
          const sx = Math.floor(dw * col / 4), sy = Math.floor(dh * row / 3);
          const w = Math.floor(dw * (col + 1) / 4) - sx, h = Math.floor(dh * (row + 1) / 3) - sy;
          const q = Math.max(0, Math.min(1, p * 1.5 - (depleted ? (2 - row) * 0.2 : (i * 7 % 5) * 0.08)));
          const dx = (col - 1.5) * q * (depleted ? -0.12 : 0.65), lift = depleted ? 0 : 4 * q * (1 - q) * (0.2 + (i % 3) * 0.24);
          const py = (top + sy + h / 2) / dpr;
          ctx.save(); ctx.globalAlpha = Math.min(1, (1 - p) * 4);
          ctx.translate((left + sx + w / 2) / dpr + T * dx, py + (foot * T - py) * q * q - T * lift);
          ctx.rotate((i % 2 ? 1 : -1) * q * (depleted ? 0.6 : 3));
          ctx.scale(1 - 0.5 * q, 1 - 0.6 * q);
          ctx.drawImage(img, sx, sy, w, h, -w / (2 * dpr), -h / (2 * dpr), w / dpr, h / dpr); ctx.restore();
        }
        for (let i = 0; i < 24; i++) {
          const q = Math.max(0, (p - i % 4 * 0.1) / (1 - i % 4 * 0.1));
          const dx = Math.sin(i * 2.4) * (0.35 + q), rise = q * (0.5 + i % 5 * 0.28);
          if (q) dot(cx + dx, foot - rise * (depleted ? 0.55 : 1), 0.18 * (1 - q), depleted || i % 3 ? color : '#ff933d');
        }
      });
    }, () => { play.view.buildings = play.view.buildings.filter(o => o.id !== id); });
  }
  function hurt(at, id, dmg) {
    const e = find(id);
    if (!e) return;
    e.hp -= dmg;
    const side = [0, 0.72, -0.72][(play.hits.set(id, (play.hits.get(id) || 0) + 1).get(id) - 1) % 3]; // so several blows on one target stay readable
    cue(at, 110, () => pose(id, { white: true }));
    if (sees(e.x, e.y)) cue(at, 600, k => play.fx.push(() => letter(`-${dmg}`, (e.x + 0.5 + side) * T, (e.y + 0.35 - 0.45 * k) * T, Math.max(11, Math.round(T * 0.42)), '#fff', '#8a1020')));
    if (e.hp > 0) return;
    if (R.BUILDINGS[e.type]) {
      show(e.x, e.y);
      return collapse(at + 110, e, false);
    }
    cue(at + 110, 300, k => pose(id, { hide: Math.floor(k * 6) % 2 === 1 }), () => {
      for (const l of ['units', 'demons', 'trees', 'rituals']) play.view[l] = play.view[l].filter(o => o !== e);
    });
  }
  function attack(at, h) {
    const by = find(h.by), to = find(h.to);
    if (!by || !to) return;
    const dx = to.x - by.x, dy = to.y - by.y, far = R.dist(by.x, by.y, to.x, to.y), shot = SHOT[by.type];
    const land = t => {
      hurt(t, h.to, h.dmg);
      burst(t, to.x, to.y, shot || '#fff2c0');
      if (h.roots) cue(t, 650, k => play.fx.push(() => {
        const cx = to.x + 0.5, cy = to.y + 0.8;
        for (const side of [-1, 1]) for (let i = 0; i < 12; i++) {
          const q = i / 12 * Math.min(1, k * 4);
          dot(cx + side * (0.42 - 0.22 * q + 0.07 * Math.sin(q * 8)), cy - q * 0.56, 0.1 * (1 - k), i % 3 ? '#5d972e' : '#d9fb79');
        }
        letter('Rooted', Math.max(0.7, Math.min(R.W - 0.7, cx)) * T, (to.y === 0 ? 1.2 : cy - 1.32 - k * 0.2) * T, T * 0.32, '#deff9d', '#173916');
      }));
    };
    if (!shot) { // step in, strike, step back
      cue(at, 260, k => { const r = 0.45 * Math.sin(Math.PI * k) / Math.max(1, far); pose(h.by, { dx: dx * r, dy: dy * r }); });
      cue(at, 120, () => {}, land);
      return;
    }
    cue(at, 90, k => pose(h.by, { dx: -dx / Math.max(1, far) * 0.08 * (1 - k), dy: -dy / Math.max(1, far) * 0.08 * (1 - k) })); // recoil
    cue(at, 90 + 45 * far, k => play.fx.push(() => {
      for (let i = 3; i >= 0; i--) { const q = Math.max(0, k - i * 0.09); dot(by.x + 0.5 + dx * q, by.y + 0.4 + dy * q, 0.17 - i * 0.03, i ? shot : '#fff'); }
    }), land);
  }

  const stages = {};
  for (const name of ['ridge', 'plains', 'forest', 'scar', 'shore']) {
    stages[name] = new Image();
    stages[name].src = window.ART[name];
  }
  const ironChop = new Image();
  ironChop.src = window.ART.ironChop;
  const spearJab = new Image();
  spearJab.src = window.ART.spearJab;
  const archerDraw = new Image();
  archerDraw.src = window.ART.archerDraw;
  const lichCast = new Image();
  lichCast.src = window.ART.lichCast;
  const treantSlam = new Image();
  treantSlam.src = window.ART.treantSlam;
  const skeletonSlash = new Image();
  skeletonSlash.src = window.ART.skeletonSlash;
  const knightCut = new Image();
  knightCut.src = window.ART.knightCut;
  const paladinSmite = new Image();
  paladinSmite.src = window.ART.paladinSmite;
  const templarThrust = new Image();
  templarThrust.src = window.ART.templarThrust;
  const colossusSlam = new Image();
  colossusSlam.src = window.ART.colossusSlam;
  const thundererBlast = new Image();
  thundererBlast.src = window.ART.thundererBlast;
  const runeguardCleave = new Image();
  runeguardCleave.src = window.ART.runeguardCleave;
  const golemPunch = new Image();
  golemPunch.src = window.ART.golemPunch;
  const wardenShot = new Image();
  wardenShot.src = window.ART.wardenShot;
  const moonwardenShot = new Image();
  moonwardenShot.src = window.ART.moonwardenShot;
  const impDive = new Image();
  impDive.src = window.ART.impDive;
  const fiendSmash = new Image();
  fiendSmash.src = window.ART.fiendSmash;
  const horrorHurl = new Image();
  horrorHurl.src = window.ART.horrorHurl;
  const princeCleave = new Image();
  princeCleave.src = window.ART.princeCleave;
  // Centre of the sun inlay in each hammer pose.
  const hammerSun = [[73, 52], [80, 52], [81, 56], [41, 63], [92, 22], [185, 39], [225, 119], [227, 155], [80, 73]];
  // Each pose's staff gem relative to the centre of the robe hem.
  const gems = [[-38, -116], [-38, -116], [-47, -119], [-42, -141], [-25, -140], [30, -131], [88, -94]];
  // End times relative to release: ready, reach, nock, raise, draw, hold, loose and recover.
  const drawEnds = [-760, -630, -550, -450, -350, -240, 0, 55, 215, 335, 470];
  const spearSteps = [2, 1, 2, 3, 2, 1];
  // Plant, transfer weight, lift the heel, reach. The axe stays fixed in the gauntlet.
  const ironSteps = [9, 10, 11, 2];
  // Arrow tip of each elf's full-draw pose on the stage, where the flying arrow starts.
  const nocks = { warden: [203, 155], moonwarden: [207, 164] };
  // Leave room for the Prince's wings and the Paladin's blessing at the edge.
  const outward = kind => kind === 'prince' || kind === 'paladin' ? 10 : 24;
  const demonMoves = {
    imp: { name: 'Diving claws', color: '#ff8981' },
    fiend: { name: 'Ground smash', color: '#ffad56' },
    horror: { name: 'Hellfire', color: FIREBALL },
    prince: { name: 'Infernal cleave', color: '#ff405b' },
  };
  function battles(hits, at = 0, automatic = false) {
    // Show reflection on contact, without inventing a second swing for the Prince.
    if (hits.some(h => h.reflect)) {
      const clips = [];
      for (const hit of hits) {
        if (!hit.reflect) { clips.push({ ...hit }); continue; }
        const strike = clips.at(-1), recoil = Math.min(hit.reflect, hit.dmg);
        strike.recoil = recoil;
        if (hit.counter) clips.push({ ...hit, dmg: hit.dmg - recoil });
        else {
          strike.dmg += hit.rattle || 0;
          strike.saved = hit.endure;
        }
      }
      hits = clips;
    }
    const gap = Math.min(110, 700 / hits.length);
    let onMap = false;
    for (let i = 0; i < hits.length;) {
      const start = i++;
      while (hits[i]?.counter || hits[i]?.second) i++;
      const first = hits[start];
      if (automatic && i === start + 1 && first.recoil === undefined) {
        attack(at, first);
        at += gap;
        onMap = true;
        continue;
      }
      if (onMap) at += 300;
      onMap = false;
      const d = first.defender || find(first.to);
      const terrain = R.tile(play.view, d.x, d.y).t;
      const backdrop = R.isScar(d.x, d.y) ? stages.scar : terrain === 'mountain' ? stages.ridge :
        terrain === 'forest' ? stages.forest : R.touchesWater(play.view, d.x, d.y) ? stages.shore : stages.plains;
      const clips = hits.slice(start, i).map((hit, j) => duel(hit, backdrop,
        hits.length > 1 ? `${start + j + 1}/${hits.length}` : ''));
      for (const [j, clip] of clips.entries()) {
        const last = j === clips.length - 1;
        const from = j ? 280 : 0;
        const windup = clip.impact - from;
        const lead = j ? Math.min(clip.counterLead, windup * 0.55) : windup;
        const duration = lead + (last ? clip.duration - clip.impact : clip.recovery);
        cue(at, duration, k => {
          const elapsed = k * duration;
          const ms = elapsed < lead ? from + windup * elapsed / lead : clip.impact + elapsed - lead;
          const panel = $('battle');
          panel.hidden = false;
          panel.style.opacity = Math.min(j ? 1 : elapsed / 90, 1, last ? (duration - elapsed) / 130 : 1);
          clip.draw(ms, !last);
        }, end => {
          if (last) $('battle').hidden = true;
          clip.resolve(end);
        });
        at += duration;
      }
      if (first.destroyed) at += 110 + COLLAPSE;
    }
  }
  function duel(hit, backdrop, progress) {
    const { by, to, dmg = 0, fire, counter, second, defender, rattle, endure, devour, souls } = hit;
    const u = find(by), d = defender || find(to), panel = $('battle');
    let reaction = counter ? 'Counterattack' : second ? 'Twin shot' : '';
    if (hit.veil) reaction = 'Forest Veil';
    else if (hit.roots) reaction = counter ? 'Counter · Entangling Roots' : 'Entangling Roots';
    else if (endure) reaction = 'Unyielding · −2 corruption';
    else if (rattle) reaction = 'Death Rattle · 1 damage';
    else if (devour) reaction = `Devour · +${devour} HP`;
    else if (souls) reaction = `Soul Harvest · +${souls}`;
    if (hit.recoil) reaction = [reaction, 'Reflect −1 HP'].filter(Boolean).join(' · ');
    if (hit.saved) reaction = 'Unyielding · −2 corruption';
    if (hit.scorch) reaction = `Hellfire · ${hit.scorch} turns`;
    const clip = battleClip(panel, u, d, backdrop, dmg, fire, progress, reaction, (devour || 0) - (rattle || 0) - (hit.recoil || 0));
    function resolve(end) {
      if (defender) Object.assign(find(to), defender);
      if (fire) d.fire = true;
      if (hit.scorch) d.scorch = hit.scorch;
      if (hit.recoil) hurt(end, by, hit.recoil);
      if (hit.saved) u.carry -= 2;
      if (dmg) hurt(end, to, dmg);
      if (rattle) hurt(end, by, rattle);
      if (devour) u.hp += devour;
      if (endure) find(to).carry -= 2;
    }
    return { ...clip, resolve };
  }
  function battleClip(panel, u, d, backdrop, dmg, fire, progress, reaction, healthChange = 0) {
    const g = panel.querySelector('canvas').getContext('2d'), shot = SHOT[u.type], demon = demonMoves[u.type];
    const bonus = R.pressBonus(d);
    const target = R.DEMONS[d.type] || R.BUILDINGS[d.type] || (R.UNITS[d.type] ? { name: R.unitName(d), hp: R.maxHp(d) } :
      d.stage ? { name: ['', 'Sapling', 'Young tree', 'Elder tree'][d.stage], hp: R.TREE.hp[d.stage] } : { name: 'Ritual', hp: R.RITUAL.hp });
    const defender = d.stage ? `tree${d.stage}` : d.type ? spriteOf(d) : 'ritual';
    const kind = spriteOf(u), nock = nocks[kind];
    const targetShift = outward(defender), gap = outward(kind) + targetShift;
    const archer = kind === 'archer', lich = kind === 'lich';
    const flight = archer ? 170 : lich ? 300 : kind === 'horror' ? 220 : kind === 'thunderer' ? 150 : nock ? 160 : 210;
    const smite = kind === 'paladin';
    const heroic = smite || kind === 'runeguard' || kind === 'golem';
    const tint = demon?.color || shot || (heroic ? '#ffbf38' : kind === 'treant' ? '#b0ee67' : kind === 'colossus' || kind === 'skeletonBig' ? '#d59aff' : '#ffebaf');
    g.imageSmoothingEnabled = false;
    function fighter(name, x, lift, tilt, white) {
      const [, , w, h] = window.ART.at[name], scale = 126 * (SIZE[name] || 1) / Math.max(w, h);
      g.save(); g.translate(Math.round(x), 253);
      g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(0, 0, w * scale * 0.45, 8, 0, 0, 7); g.fill();
      g.translate(0, -Math.round(lift));
      g.rotate(tilt);
      if (demon) g.scale(-1, 1); // the stage is mirrored, but the sprites still face their opponents
      const img = sprite(name, w, h, white);
      g.scale(scale, scale); g.translate(-w / 2, -h);
      g.drawImage(img, 0, 0);
      g.restore();
    }
    function stats(x, name, hp, max, color) {
      g.fillStyle = '#fff4db'; g.font = 'bold 24px Georgia'; g.textAlign = 'left'; g.fillText(name, x, 31, 176);
      g.fillStyle = color; g.font = 'bold 21px monospace'; g.textAlign = 'right'; g.fillText(`${hp}/${max}`, x + 252, 31);
      g.fillStyle = '#544050'; g.fillRect(x, 42, 252, 8);
      g.fillStyle = color; g.fillRect(x, 42, Math.round(252 * hp / max), 8);
    }
    // Let the player read the matchup before the wind-up. All attacks land at t = 0.
    const chop = kind === 'ironguard', jab = kind === 'spearman', slam = kind === 'treant', slash = kind === 'skeleton';
    const knight = kind === 'skeletonBig', templar = kind === 'templar', bones = kind === 'colossus', cannon = kind === 'thunderer';
    const rune = kind === 'runeguard', stone = kind === 'golem', imp = kind === 'imp', brute = kind === 'fiend';
    const hellfire = kind === 'horror', prince = kind === 'prince';
    const march = ironSteps.length * 240, downswing = 50;
    // Seven root intervals separate the Treant's fists from the defender.
    const wave = slam ? 7 * 40 : 0;
    const impact = hellfire ? 700 + flight : prince ? 1840 : imp ? 1160 : brute ? 1300 : cannon ? 860 + flight : nock ? (kind === 'moonwarden' ? 1050 : 800) + flight : rune ? 1400 : stone ? 1450 : smite ? 2480 : templar ? 1300 : bones ? 2120 : knight ? 1660 : slam ? 2080 + wave : lich ? 1510 + flight : archer ? 1250 + flight : jab ? 1140 : chop ? 500 + march + 400 : slash ? 1550 : 1200;
    // The newer attacks recover quickly, like the Imp, so the next fight starts sooner.
    const snappy = templar || cannon || rune || stone || nock || brute || hellfire || prince;
    const duration = impact + (jab || snappy ? 700 : 860);
    const release = impact - (hellfire ? flight : prince ? 70 : imp ? 160 : brute ? 70 : templar ? 55 : rune ? 50 : stone ? 60 : bones ? 70 : smite || chop ? downswing : knight ? 100 : slash ? 85 : slam ? 105 + wave : jab ? 60 : shot ? flight : 155);
    const heavy = chop || slam || smite || bones || stone || rune || brute || prince;
    const crush = smite || bones || stone || prince;
    const stop = !dmg || calm.matches ? 0 : crush ? 100 : heavy ? 80 : cannon || knight || lich || hellfire ? 60 : 40;
    const massive = ['golem', 'treant', 'colossus', 'prince'].includes(defender);
    // Finish the natural hop or recoil before the next strike. Marching units step back.
    const recovery = jab ? 430 : templar ? 550 : lich ? 610 : shot || hellfire ? 520 : imp ? 860 : 800;
    // Reveal more of the backdrop above the original 320px stage, keeping feet and effects aligned.
    const headroom = g.canvas.height - 320;
    function scaleAt(foot, scale) {
      g.translate(foot, 253); g.scale(scale, scale); g.translate(-foot, -253);
    }
    let defenderPose;
    function draw(ms, returning = false) {
      // Hold the contact frame on the clip clock, including when scrubbing or skipping.
      ms -= Math.min(stop, Math.max(0, ms - impact));
      // Earlier attacks in this queue have now updated the replay's health.
      const left = Math.max(0, d.hp - dmg);
      const t = ms - impact, ramp = (start, span) => Math.min(1, Math.max(0, (t - start) / span));
      g.fillStyle = '#28192e'; g.fillRect(0, 0, 640, g.canvas.height);
      g.save();
      const groundTime = t + wave;
      const shake = slam && groundTime >= 0 ? (1 - ramp(-wave, wave)) * Math.sin(groundTime / 12) : 0;
      const jolt = t >= 0 ? (1 - ramp(0, 190)) ** 2 * Math.sin(t / 15) * stop / 16 : 0;
      const downward = slam || brute || bones || smite || chop || prince;
      // Heavy footfalls jolt the ground before the blow.
      const thud = Math.max(0, ...(bones ? [760, 1260] : stone ? [600, 950] : brute ? [510, 670, 830] : prince ? [650, 950] : cannon ? [release] : []).map(at => ms >= at ? Math.max(0, 1 - (ms - at) / 140) : 0));
      g.translate(Math.round((demon ? -1 : 1) * jolt * (downward ? 0.35 : 1)),
        headroom + Math.round(5 * shake + 3 * thud * Math.sin(ms / 10) + (downward ? jolt : 0)));
      if (backdrop.naturalWidth) g.drawImage(backdrop, -5, 0, 650, backdrop.naturalHeight);
      if (prince) {
        // Eclipse the terrain only. The fighters and health bars stay readable.
        g.save();
        g.globalAlpha = ramp(-1060, 660) - ramp(40, 460);
        const dusk = g.createLinearGradient(0, 0, 0, 260);
        dusk.addColorStop(0, '#100520f5'); dusk.addColorStop(0.65, '#310927c9'); dusk.addColorStop(1, '#ac261475');
        g.fillStyle = dusk; g.fillRect(-5, 0, 650, 280);
        g.restore();
      }
      if (demon) { g.translate(640, 0); g.scale(-1, 1); }
      // Keep the strike and its effects in the target's coordinates, even on a counter.
      g.translate(targetShift, 0);
      const kick = stop ? Math.sin(Math.PI * ramp(0, heavy ? 420 : 240) ** 0.65) : 0;
      g.save();
      if (!left) g.globalAlpha = 1 - ramp(220, 320);
      if (R.UNITS[d.type] || R.DEMONS[d.type]) {
        // Use the same opening pose and foot placement even when there's no counter.
        defenderPose ??= battleClip(panel, d, u, backdrop).actor;
        const recoil = kick * (massive ? 0.38 : 1);
        const stagger = recoil * (heavy || cannon ? 1 : 0.48);
        const kneel = smite && defender === 'fiend';
        const sink = smite && !kneel ? recoil * 0.26 : downward ? recoil * 0.12 : 0;
        const lift = stone ? Math.round(32 * recoil) : 0;
        // The Lich's trailing cloak already reaches almost to the frame edge.
        g.translate(502 + Math.round((defender === 'lich' ? 7 : 13) * stagger), 253);
        g.rotate(smite ? -0.18 * recoil : 0.14 * stagger);
        g.scale(-1, 1 - sink); g.translate(-138, -253);
        if (lich && t > 0 && t < 440) {
          const soul = Math.sin(Math.PI * ramp(0, 440));
          g.save(); g.globalAlpha *= 0.65 * soul;
          g.filter = 'brightness(2) sepia(1) saturate(5) hue-rotate(60deg)';
          g.translate(32 * soul, -48 * soul);
          defenderPose(0, false, ms, 0, true);
          g.restore();
        }
        if (t >= 0 && t < 40) g.filter = 'brightness(4)';
        if (lift) {
          g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(138, 253, 50 - lift / 2, 6, 0, 0, 7); g.fill();
          g.translate(0, -lift);
        }
        const hurtPose = kneel && kick > 0.4 ? 6 : defender === 'fiend' && stagger > 0.6 ? 7 : 0;
        defenderPose(0, false, ms, 0, !!lift, hurtPose);
      } else fighter(defender, 500 + 4 * kick, 0, 0.03 * kick, t >= 0 && t < 40);
      g.restore();
      g.save();
      actor(returning && t >= recovery - 30 ? 0 : ms, returning, ms, gap);
      g.restore();
      effects(t, ramp);
      g.restore();
      hud(t, ramp, left);
    }
    function actor(ms, returning, clock, extra = 0, shadowless = false, hurtPose = 0) {
      const t = ms - impact, groundTime = t + wave;
      const ramp = (start, span) => Math.min(1, Math.max(0, (t - start) / span));
      const back = returning ? ramp(320, recovery - 320) : 0;
      const stepping = back > 0.15 && back < 0.95;
      const strideFrame = back < 0.55 ? 2 : 1;
      // The defender's resting pose is already positioned by draw(). Only the
      // attacker has extra ground to cover, either on foot or by projectile.
      const stationary = shot || hellfire || slam;
      if (stationary) g.translate(-extra, 0);
      const home = stationary ? 138 : 138 - extra;
      const plant = x => Math.round(x + (home - x) * back * back * (3 - 2 * back));
      if (smite) {
        const advance = (94 + extra / 2) * (ramp(1450 - impact, 300) + ramp(1840 - impact, 300));
        const foot = plant(home + advance + 44 * (ramp(-downswing, downswing) - ramp(350, 190)));
        let frame = 0;
        if (stepping) frame = strideFrame;
        else if (t >= 630) frame = 0;
        else if (t >= 380) frame = 8;
        else if (t >= 110) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (t >= -180) frame = 4;
        else if (ms >= 2180) frame = 3;
        else if (ms >= 2000) frame = 2;
        else if (ms >= 1840) frame = 1;
        else if (ms >= 1610) frame = 2;
        else if (ms >= 1450) frame = 1;
        else if (ms >= 1290) frame = 0;
        else if (ms >= 560) frame = 4;
        else if (ms >= 400) frame = 3;
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 59, 7, 0, 0, 7); g.fill();
        // Sacred Ground stays at his feet, even while he waits to counter.
        g.save(); g.translate(foot, 253);
        const crown = ramp(400 - impact, 360) - ramp(0, 180);
        const spread = Math.sin(Math.PI / 2 * ramp(960 - impact, 360));
        const glow = g.createRadialGradient(0, -44, 0, 0, -44, 100);
        glow.addColorStop(0, '#ffbc36a8'); glow.addColorStop(1, '#ffac2500');
        g.fillStyle = glow; g.fillRect(-100, -144, 200, 155);
        g.shadowColor = '#ffb92b'; g.shadowBlur = 5;
        for (const radius of [84, 98]) {
          g.strokeStyle = radius === 84 ? '#fff9bd' : '#ffce54'; g.lineWidth = 2;
          g.beginPath(); g.ellipse(0, -2, radius, radius / 8, 0, 0, 7); g.stroke();
        }
        for (let i = 0; i < 24; i++) {
          const q = (clock / 1750 + i * 0.618) % 1, x = Math.round(91 * Math.sin(i * 7.9));
          const y = -Math.round(q * (110 + i % 5 * 14));
          g.fillStyle = i % 3 ? '#ffdc78' : '#fffbd6';
          g.globalAlpha = Math.sin(Math.PI * q);
          g.fillRect(x, y, 3, i % 3 ? 5 : 11);
          if (!(i % 3)) g.fillRect(x - 3, y + 4, 9, 3);
        }
        if (crown > 0) {
          g.save(); g.globalAlpha = crown; g.translate(4, -108);
          g.rotate(ms / 2200); g.scale(0.6 + 0.4 * crown, 0.6 + 0.4 * crown);
          for (const r of [60, 66]) {
            g.strokeStyle = r === 60 ? '#fffad1' : '#ffc447';
            g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
          }
          g.fillStyle = '#ffe58a';
          for (let i = 0; i < 32; i++) {
            g.rotate(Math.PI / 16); g.beginPath(); g.moveTo(-3, -66);
            g.lineTo(0, i % 4 ? -73 : -82); g.lineTo(3, -66); g.fill();
          }
          g.restore();
        }
        // The wings unfold only once the blessing reaches the hammer.
        if (spread && t < 360) {
          const burst = ramp(0, 360);
          for (const side of [-1, 1]) {
            g.save(); g.scale(side, 1); g.globalAlpha = 1 - ramp(0, 90);
            for (let i = 0; i < 6; i++) {
              const x = 28 + (91 - i * 6) * spread, y = -72 - (116 - i * 19) * spread;
              const feather = g.createLinearGradient(12, -57, x, y);
              feather.addColorStop(0, '#ffac2944'); feather.addColorStop(0.7, '#ffcb55dd'); feather.addColorStop(1, '#ffffde');
              g.fillStyle = feather; g.strokeStyle = '#fff4b9bb';
              g.beginPath(); g.moveTo(8, -64 + i * 6); g.quadraticCurveTo(36, -142 + i * 16, x, y);
              g.quadraticCurveTo(x - 12, y + 34, 38, -74 + i * 8); g.closePath(); g.fill(); g.stroke();
            }
            if (burst) {
              // Leave the fragments at the point of impact as the hammer recoils.
              g.translate(side * (370 - foot), 0); g.globalAlpha = 1 - burst;
              for (let i = 0; i < 24; i++) {
                g.save(); g.translate(41 + i % 7 * 11 + burst * (40 + i % 5 * 16),
                  -75 - i * 37 % 102 - 32 * Math.sin(Math.PI * burst) + 92 * burst * burst);
                g.rotate(i + burst * 5); g.fillStyle = i % 2 ? '#ffca43' : '#fffbd6';
                g.fillRect(-2, -6, 4, 12 - 8 * burst); g.restore();
              }
            }
            g.restore();
          }
        }
        g.restore();
        g.drawImage(paladinSmite, frame % 3 * 256, Math.floor(frame / 3) * 176, 256, 176, foot - 120, 77, 256, 176);
        // The blessing reaches the raised hammer before the inlay ignites.
        const [hx, hy] = hammerSun[frame];
        g.save(); g.translate(foot - 120 + hx, 77 + hy);
        if (ms >= 780 && ms < 1170) {
          const fall = (ms - 780) / 180;
          g.globalAlpha = Math.min(1, (1170 - ms) / 210);
          g.fillStyle = '#ffcf5455'; g.fillRect(-14, -37, 28, 37 * Math.min(1, fall));
          g.fillStyle = '#fffbd3'; g.fillRect(-3, -37, 6, 37 * Math.min(1, fall));
        }
        if (ms >= 960 && t < 360) {
          const light = Math.min(1, (ms - 960) / 140) - ramp(0, 360);
          const size = frame === 4 || frame === 5 ? 35 : 20;
          g.globalAlpha = light; g.fillStyle = '#fff9c8'; g.shadowColor = tint; g.shadowBlur = 12;
          g.beginPath(); g.arc(0, 0, 9, 0, 2 * Math.PI); g.fill();
          for (let i = 0; i < 8; i++) {
            g.rotate(Math.PI / 4);
            g.beginPath(); g.moveTo(-4, 0); g.lineTo(0, (i % 2 ? size : 0.65 * size) * light); g.lineTo(4, 0); g.fill();
          }
        }
        g.restore();
      } else if (knight) {
        // March behind the shield, brace, then drive the blade up through the target.
        const advance = (87 + extra / 2) * (ramp(-1100, 260) + ramp(-740, 260));
        const foot = plant(home + advance + 46 * (ramp(-100, 100) - ramp(260, 190)));
        let frame = 0;
        if (stepping) frame = strideFrame;
        else if (t >= 530) frame = 0;
        else if (t >= 280) frame = 8;
        else if (t >= 100) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (t >= -370) frame = 4;
        else if (t >= -600) frame = 2;
        else if (t >= -740) frame = 3;
        else if (t >= -960) frame = 2;
        else if (t >= -1100) frame = 1;
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 54, 7, 0, 0, 7); g.fill();
        g.drawImage(knightCut, frame % 3 * 252, Math.floor(frame / 3) * 154, 252, 154, foot - 119, 99, 252, 154);
      } else if (slash) {
        // Two hurried steps, a hitch, then one long stride into the cut.
        const advance = 64 * ramp(-1050, 220) + 48 * ramp(-790, 140) + 76 * ramp(-520, 210);
        const foot = plant(home + advance * (1 + extra / 188) + 33 * (ramp(-85, 85) - ramp(230, 160)));
        let frame = 0;
        if (stepping) frame = strideFrame;
        else if (t >= 450) frame = 0;
        else if (t >= 240) frame = 8;
        else if (t >= 75) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (t >= -310) frame = 4;
        else if (t >= -520) frame = 2;
        else if (t >= -790) frame = 3;
        else if (t >= -930) frame = 2;
        else if (t >= -1050) frame = 1;
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 43, 6, 0, 0, 7); g.fill();
        g.drawImage(skeletonSlash, frame % 3 * 210, Math.floor(frame / 3) * 140, 210, 140, foot - 75, 113, 210, 140);
        if (t >= 0 && t < 155) {
          g.save(); g.globalAlpha = 1 - ramp(65, 90);
          g.translate(380, 222); g.rotate(0.72 * ramp(55, 45));
          g.fillStyle = '#efc6ff'; g.beginPath(); g.moveTo(0, -106);
          g.quadraticCurveTo(81, -107, 96, -43); g.quadraticCurveTo(68, -92, 0, -106); g.fill(); g.restore();
        }
      } else if (slam) {
        // Each root foot settles before the next one lifts. Hold the fists down through the shockwave.
        const stride = ramp(-1580 - wave, 960);
        const travel = stride - Math.sin(4 * Math.PI * stride) / (4 * Math.PI);
        const foot = plant(138 + 64 * travel + 8 * (ramp(-105 - wave, 105) - ramp(320 - wave, 240)));
        let frame = 0;
        if (stepping) frame = strideFrame;
        else if (groundTime >= 560) frame = 0;
        else if (groundTime >= 320) frame = 8;
        else if (groundTime >= 0) frame = 7;
        else if (ms >= release) frame = 6;
        else if (groundTime >= -400) frame = 5;
        else if (groundTime >= -620) frame = 4;
        else if (groundTime >= -1100) frame = 3;
        else if (groundTime >= -1340) frame = 2;
        else if (groundTime >= -1580) frame = 1;
        scaleAt(foot, 1.2);
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 70, 9, 0, 0, 7); g.fill();
        g.drawImage(treantSlam, frame % 3 * 240, Math.floor(frame / 3) * 168, 240, 168, foot - 90, 85, 240, 168);
        if (groundTime >= 0 && groundTime < 620) {
          const q = ramp(-wave, 620);
          g.save(); g.globalAlpha = 1 - ramp(350 - wave, 270);
          for (let i = 0; i < 14; i++) {
            g.save(); g.translate(215 + (i - 7) * (8 + 17 * q), 150 - (36 + i % 4 * 17) * Math.sin(q * Math.PI) + 98 * q);
            g.rotate(i + q * 7); g.fillStyle = i % 2 ? '#bada3e' : '#638f25';
            g.fillRect(-5, -2, 10, 4); g.fillRect(-3, -3, 6, 6); g.restore();
          }
          g.restore();
        }
      } else if (templar) {
        // Three armoured strides, a long coil behind the glaive, one straight lunge, then a hop home.
        const advance = ramp(-900, 520), phase = advance * 3 % 1;
        const travel = advance - Math.sin(phase * 2 * Math.PI) / (6 * Math.PI), hop = ramp(250, 240);
        let frame = 0;
        if (t >= 550) frame = 0;
        else if (t >= 490) frame = 4;
        else if (t >= 250) frame = 3;
        else if (t >= 200) frame = 4;
        else if (t >= 80) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (t >= -250) frame = 4;
        else if (t >= -380) frame = 3;
        else if (t >= -900) frame = Math.floor(advance * 3) % 2 ? 2 : 1;
        // Match helmet height, not the tip of the glaive, to the other infantry.
        const foot = Math.round(home + ((136 + extra) * travel - 10 * ramp(-380, 120) + 57 * ramp(-55, 55)) * (1 - hop));
        const lift = Math.round(30 * Math.sin(Math.PI * hop));
        scaleAt(foot, 1.2);
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 44 - lift / 3, 6, 0, 0, 7); g.fill();
        if (frame === 5 || (frame === 6 && t < 60)) {
          // A level streak along the shaft, gone by the end of the hit stop.
          g.save(); g.globalAlpha = 1 - ramp(0, 60);
          g.fillStyle = '#ffe9a0'; g.fillRect(foot - 40, 196, 170, 5);
          g.fillStyle = '#fffbe6'; g.fillRect(foot + 20, 198, 112, 2); g.restore();
        }
        g.drawImage(templarThrust, frame % 3 * 215, Math.floor(frame / 3) * 135, 215, 135, foot - 77, 122 - lift, 215, 135);
      } else if (bones) {
        // Two dragging steps that land hard, a long rear-up, then both fists come down at once.
        const step = start => { const q = ramp(start - impact, 260); return q * q * (3 - 2 * q); };
        let frame = 0;
        if (stepping) frame = strideFrame;
        else if (t >= 700) frame = 0;
        else if (t >= 450) frame = 8;
        else if (t >= 120) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (ms >= 1700) frame = 4;
        else if (ms >= 1500) frame = 3;
        else if (ms >= 1260) frame = 2;
        else if (ms >= 1000) frame = 1;
        else if (ms >= 760) frame = 2;
        else if (ms >= 500) frame = 1;
        const foot = plant(home + (75 + extra / 2) * (step(500) + step(1000)) - 8 * ramp(1500 - impact, 200) + 40 * ramp(-70, 70) - 30 * ramp(450, 250));
        scaleAt(foot, 1.2);
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 74, 9, 0, 0, 7); g.fill();
        g.drawImage(colossusSlam, frame % 3 * 240, Math.floor(frame / 3) * 194, 240, 194, foot - 99, 63, 240, 194);
      } else if (cannon) {
        // Heft, aim, brace, fire level, then the recoil throws him back a step.
        const fired = ms - release;
        let frame = 0;
        if (fired >= 600) frame = 8;
        else if (fired >= 460) frame = 7;
        else if (fired >= 280) frame = 6;
        else if (fired >= 120) frame = 5;
        else if (fired >= 60) frame = 4;
        else if (ms >= 660) frame = 3;
        else if (ms >= 480) frame = 2;
        else if (ms >= 300) frame = 1;
        const foot = Math.round(138 - 12 * Math.sqrt(ramp(60 - flight, 60)) - 10 * ramp(120 - flight, 160) + 22 * ramp(280 - flight, 240));
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 40, 6, 0, 0, 7); g.fill();
        g.drawImage(thundererBlast, frame % 3 * 184, Math.floor(frame / 3) * 127, 184, 127, foot - 82, 130, 184, 127);
        if (fired >= 0) {
          // The flash sits on the braced muzzle; smoke drifts up and thins out.
          g.save();
          for (let i = 0; i < 9; i++) {
            const q = Math.sqrt(ramp(i * 18 - flight, 900)), r = (13 + i % 3 * 6) * (0.5 + q);
            g.globalAlpha = 0.7 * (1 - q); g.fillStyle = ['#d8d0c8', '#aaa0a2', '#c2b9b4'][i % 3];
            g.beginPath(); g.arc(244 + (i - 2) * 11 * q, 194 - (20 + i % 4 * 9) * q, r, 0, 7); g.fill();
          }
          if (fired < 60) {
            // The flash only lives while the barrel is still level.
            g.globalAlpha = 1 - ramp(30 - flight, 30); g.translate(238, 194);
            for (const [k, ink] of [[1, '#ff9a2e'], [0.62, '#ffe27a'], [0.3, '#fffbe3']]) {
              g.fillStyle = ink; g.beginPath(); g.moveTo(0, -24 * k);
              g.lineTo(26 * k, -30 * k); g.lineTo(30 * k, -9 * k); g.lineTo(70 * k, 0); g.lineTo(30 * k, 9 * k);
              g.lineTo(26 * k, 30 * k); g.lineTo(0, 24 * k); g.fill();
            }
          }
          g.restore();
        }
      } else if (rune) {
        // Short boots under a raised shield, a shove, then the axe comes over the top.
        const advance = ramp(-1000, 600), phase = advance * 4 % 1;
        const travel = advance - Math.sin(phase * 2 * Math.PI) / (8 * Math.PI);
        let frame = 0;
        if (stepping) frame = strideFrame;
        else if (t >= 460) frame = 0;
        else if (t >= 280) frame = 8;
        else if (t >= 100) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (t >= -240) frame = 4;
        else if (t >= -400) frame = 3;
        else if (t >= -1000) frame = Math.floor(advance * 4) % 2 ? 2 : 1;
        const foot = plant(home + (200 + extra) * travel + 17 * Math.sqrt(ramp(-400, 70)) + 40 * ramp(-50, 50) - 25 * ramp(280, 180));
        scaleAt(foot, 1.15);
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 44, 6, 0, 0, 7); g.fill();
        g.drawImage(runeguardCleave, frame % 3 * 183, Math.floor(frame / 3) * 127, 183, 127, foot - 81, 130, 183, 127);
      } else if (stone) {
        // Two grinding steps, a slow twist away from the target, then one straight punch.
        const step = start => { const q = ramp(start - impact, 250); return q * q * (3 - 2 * q); };
        let frame = 0;
        if (stepping) frame = strideFrame;
        else if (t >= 500) frame = 0;
        else if (t >= 320) frame = 8;
        else if (t >= 100) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (ms >= 1170) frame = 4;
        else if (ms >= 1040) frame = 3;
        else if (ms >= 950) frame = 2;
        else if (ms >= 700) frame = 1;
        else if (ms >= 600) frame = 2;
        else if (ms >= 350) frame = 1;
        const foot = plant(home + (75 + extra / 2) * (step(350) + step(700)) - 10 * ramp(1040 - impact, 150) + 47 * ramp(-60, 60) - 25 * ramp(320, 180));
        scaleAt(foot, 1.2);
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 70, 9, 0, 0, 7); g.fill();
        g.drawImage(golemPunch, frame % 3 * 234, Math.floor(frame / 3) * 147, 234, 147, foot - 94, 110, 234, 147);
      } else if (imp) {
        // Flap in place, rise, tuck, then dive claws first and swoop away.
        const dive = ramp(-160, 160) ** 2, away = ramp(120, 400), retreat = ramp(320, 540);
        let frame = ms % 220 < 110 ? 0 : 1;
        if (t >= 520) frame = 8;
        else if (t >= 320) frame = 7;
        else if (t >= 120) frame = 6;
        else if (t >= 0) frame = 5;
        else if (ms >= release) frame = 4;
        else if (ms >= 820) frame = 3;
        else if (ms >= 600) frame = 2;
        const rise = ramp(600 - impact, 220);
        const cx = plant(home - 15 * rise + (307 + extra) * dive - 120 * away - (110 + extra) * retreat);
        const cy = Math.round(160 + 6 * Math.sin(ms / 70) * (1 - rise) - 40 * rise + 70 * dive - 60 * away + 30 * retreat);
        g.fillStyle = '#170b2466'; g.beginPath(); g.ellipse(cx, 253, 26, 4, 0, 0, 7); if (!shadowless) g.fill();
        g.drawImage(impDive, frame % 3 * 128, Math.floor(frame / 3) * 103, 128, 103, cx - 63, cy - 45, 128, 103);
        if (t > -30 && t < 220) {
          g.strokeStyle = tint; g.lineWidth = 5; g.globalAlpha = 1 - ramp(40, 180);
          for (let i = 0; i < 3; i++) {
            g.beginPath(); g.moveTo(446 + 15 * i, 146); g.lineTo(446 + 15 * i + 50 * ramp(-30, 110), 146 + 82 * ramp(-30, 110)); g.stroke();
          }
          g.globalAlpha = 1;
        }
      } else if (brute) {
        // Three stomps, a deep crouch, a leap, and both fists into the ground.
        const charge = ramp(350 - impact, 480), phase = charge * 3 % 1;
        const travel = charge - Math.sin(phase * 2 * Math.PI) / (6 * Math.PI), leap = ramp(-290, 290);
        let frame = hurtPose;
        if (stepping) frame = strideFrame;
        else if (t >= 480) frame = 0;
        else if (t >= 260) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (t >= -290) frame = 4;
        else if (t >= -470) frame = 3;
        else if (ms >= 350) frame = Math.floor(charge * 3) % 2 ? 2 : 1;
        const foot = plant(home + (132 + extra) * travel - 6 * ramp(-470, 100) + 86 * leap - 20 * ramp(480, 180));
        const lift = Math.round(55 * Math.sin(Math.PI * leap));
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 50 - lift / 4, 7, 0, 0, 7); if (!shadowless) g.fill();
        g.drawImage(fiendSmash, frame % 3 * 193, Math.floor(frame / 3) * 149, 193, 149, foot - 90, 108 - lift, 193, 149);
        if (t >= 0 && t < 360) {
          const q = ramp(0, 360);
          g.strokeStyle = tint; g.lineWidth = 7 * (1 - q); g.beginPath(); g.ellipse(440, 249, 152 * q, 19 * q, 0, 0, 7); g.stroke();
          g.fillStyle = '#613637';
          for (let i = -5; i <= 5; i++) g.fillRect(436 + i * 30 * q, 245 - (35 + 38 * Math.abs(Math.sin(i))) * Math.sin(Math.PI * q), 10, 9);
        }
      } else if (hellfire) {
        // Spread, gather fire at the chest, then thrust both hands out and spray it at the target.
        const sprayed = ms - release, spray = 200 + flight;
        let frame = 0;
        if (t >= 520) frame = 8;
        else if (t >= 380) frame = 7;
        else if (t >= 220) frame = 6;
        else if (sprayed >= 110) frame = 5;
        else if (sprayed >= 0) frame = 4;
        else if (ms >= 470) frame = 2;
        else if (ms >= 300) frame = 1;
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(138, 253, 44, 6, 0, 0, 7); if (!shadowless) g.fill();
        g.drawImage(horrorHurl, frame % 3 * 204, Math.floor(frame / 3) * 149, 204, 149, 64, 108, 204, 149);
        if (sprayed >= 0 && sprayed < spray + flight) {
          // A glowing cone joins the hands to the flame front, and a flame leaves the hands every 3 ms, widening as it flies.
          const front = Math.min(1, sprayed / flight), tail = Math.max(0, (sprayed - spray) / flight);
          g.save();
          const reach = 216 + extra;
          const cone = g.createLinearGradient(258, 0, 258 + reach, 0);
          cone.addColorStop(0, '#fff4a4cc'); cone.addColorStop(0.5, '#ff9a2e88'); cone.addColorStop(1, '#ff491744');
          g.fillStyle = cone; g.beginPath();
          g.moveTo(258 + reach * tail, 170 + 16 * tail - 4 - 30 * tail); g.lineTo(258 + reach * front, 170 + 16 * front - 4 - 30 * front);
          g.lineTo(258 + reach * front, 170 + 16 * front + 4 + 30 * front); g.lineTo(258 + reach * tail, 170 + 16 * tail + 4 + 30 * tail); g.fill();
          g.shadowColor = FIREBALL; g.shadowBlur = 10;
          for (let i = 0; i * 3 < spray; i++) {
            const q = (sprayed - 3 * i) / flight;
            if (q < 0 || q > 1) continue;
            const drift = Math.sin(i * 2.4) * q, flicker = Math.sin(i * 7.1 + ms / 25);
            g.globalAlpha = 1 - q ** 3;
            g.fillStyle = q < 0.2 || Math.abs(drift) < 0.1 ? '#fff4a4' : Math.abs(drift) > 0.4 ? '#ff4917' : i % 2 ? '#ffab29' : '#ff7a2a';
            g.beginPath(); g.arc(258 + reach * q, 170 + 16 * q + 40 * drift + 3 * flicker, 3 + 10 * q + 2 * flicker, 0, 7); g.fill();
          }
          g.restore();
        }
      } else if (prince) {
        // Two unhurried strides, wings open to their full span, then one cleave.
        const step = start => { const q = ramp(start - impact, 300); return q * q * (3 - 2 * q); };
        let frame = 0;
        if (stepping) frame = strideFrame;
        else if (t >= 520) frame = 0;
        else if (t >= 320) frame = 8;
        else if (t >= 100) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (ms >= 1100) frame = 4;
        else if (ms >= 950) frame = 3;
        else if (ms >= 650) frame = 2;
        else if (ms >= 350) frame = 1;
        const foot = plant(home + (76 + extra / 2) * (step(350) + step(650)) - 10 * ramp(950 - impact, 150) + 48 * ramp(-70, 70) - 25 * ramp(320, 200));
        scaleAt(foot, 1.08);
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 70, 8, 0, 0, 7); if (!shadowless) g.fill();
        if (frame === 4) {
          const charge = ramp(-740, 540);
          g.save(); g.globalAlpha = charge;
          const blaze = g.createRadialGradient(foot, 138, 28, foot, 138, 145);
          blaze.addColorStop(0, '#ffcf64'); blaze.addColorStop(0.6, '#ff3517bb'); blaze.addColorStop(1, '#ff003300');
          g.fillStyle = blaze; g.fillRect(foot - 145, 0, 290, 260);
          for (let i = 0; i < 36; i++) {
            const q = (ms / 600 + i * 0.618) % 1;
            g.fillStyle = i % 3 ? '#ff6128' : '#ffcb63';
            g.fillRect(foot + Math.sin(91 * i + q) * (164 - 66 * q), 248 - q * 206, 3, 7);
          }
          g.restore();
        }
        g.drawImage(princeCleave, frame % 3 * 336, Math.floor(frame / 3) * 210, 336, 210, foot - 153, 47, 336, 210);
        if (frame >= 4 && frame <= 6) {
          // Blade endpoints in the overhead, extended and grounded poses.
          const [x, y, dx, dy] = frame === 4 ? [-23, 73, 84, -20] : frame === 5 ? [89, 165, 88, -18] : [59, 221, 80, 30];
          const burn = ramp(-630, 360) - ramp(0, 100);
          g.save(); g.translate(foot + x, y); g.rotate(Math.atan2(dy, dx));
          g.shadowColor = '#ff3800'; g.shadowBlur = 16; g.globalAlpha = burn;
          for (let i = 0; i < 21 * burn; i++) {
            const h = 10 + Math.round(7 * Math.sin(i * 13 + ms / 51) + 5 * Math.cos(i + ms / 28));
            g.fillStyle = '#ff5714'; g.fillRect(i * 4, -h, 5, h + 4);
            g.fillStyle = '#ffca39'; g.fillRect(i * 4, -h * 0.65, 4, h * 0.65 + 3);
          }
          g.fillStyle = '#fffbd2'; g.beginPath(); g.moveTo(0, -4);
          g.lineTo(86 * burn, 0); g.lineTo(0, 4); g.fill();
          g.restore();
        }
        if (t >= -70 && t < 230) {
          // Anchor the trail to the raised sword, not the moving feet during the lunge.
          g.save(); g.translate(foot - 48 * ramp(-70, 70), 0);
          g.globalAlpha = 1 - ramp(0, 190); g.shadowColor = tint; g.shadowBlur = 12;
          for (const [width, color] of [[24, '#ec1937'], [13, '#ff8016'], [5, '#fffac1']]) {
            g.fillStyle = color; g.beginPath();
            g.moveTo(61, 53); g.quadraticCurveTo(156 + width, 56, 195 + width / 2, 147);
            if (t >= 0) {
              g.quadraticCurveTo(218 + width, 201, 187, 251);
              g.quadraticCurveTo(218 - width, 201, 195 - width / 2, 147);
            } else g.lineTo(195 - width / 2, 147);
            g.quadraticCurveTo(156 - width, 56, 61, 53); g.fill();
          }
          g.restore();
        }
      } else if (jab) {
        // Three light strides, a level point, a short lunge, then a quick hop home.
        const run = ramp(-640, 480), hop = ramp(150, 220);
        let frame = 0;
        if (t >= 430) frame = 0;
        else if (t >= 370) frame = 7;
        else if (t >= 150) frame = 2;
        else if (t >= 70) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (t >= -160) frame = 4;
        else if (ms >= 500) frame = spearSteps[Math.floor(run * spearSteps.length)];
        const foot = Math.round(home + ((148 + extra) * run + 32 * (ramp(-60, 60) - ramp(50, 95))) * (1 - hop));
        const lift = Math.round(4 * Math.sin(run * 3 * Math.PI) ** 2 + 34 * Math.sin(Math.PI * hop));
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 42 - lift / 3, 6, 0, 0, 7); g.fill();
        g.drawImage(spearJab, frame % 3 * 288, Math.floor(frame / 3) * 168, 288, 168, foot - 112, 85 - lift, 288, 168);
      } else if (chop) {
        // Ease through each footfall without stopping the whole body between steps.
        const advance = ramp(-400 - march, march), phase = advance * 4 % 1;
        const travel = advance - Math.sin(phase * 2 * Math.PI) / (16 * Math.PI);
        let frame = 0;
        if (stepping) frame = ironSteps[Math.floor((1 - back) * 8) % 4];
        else if (t >= 510) frame = 0;
        else if (t >= 320) frame = 8;
        else if (t >= 140) frame = 7;
        else if (t >= 0) frame = 6;
        else if (ms >= release) frame = 5;
        else if (t >= -250) frame = 4;
        else if (t >= -400) frame = 3;
        else if (t >= -400 - march) frame = ironSteps[Math.floor(phase * ironSteps.length)];
        else if (ms >= 350) frame = 1;
        const foot = plant(home + (227 + extra) * travel + 15 * (ramp(-downswing, downswing) - ramp(300, 220)));
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(foot, 253, 62, 8, 0, 0, 7); g.fill();
        if (frame === 5 || (frame === 6 && t < 65)) {
          // The blade sweeps past the helmet; let the trail disappear during hit stop.
          g.save(); g.globalAlpha = 1 - ramp(0, 65);
          for (const [width, color] of [[14, '#fb8918'], [7, '#ffdb65'], [3, '#fffde2']]) {
            g.strokeStyle = color; g.lineWidth = width; g.beginPath();
            g.moveTo(337, 113); g.quadraticCurveTo(400, 76, foot + 80, 151);
            if (frame === 6) g.quadraticCurveTo(472, 171, 468, 201);
            g.stroke();
          }
          g.restore();
        }
        g.drawImage(ironChop, frame % 3 * 240, Math.floor(frame / 3) * 176, 240, 176, foot - 120, 77, 240, 176);
      } else if (archer) {
        const frame = Math.max(0, drawEnds.findIndex(end => ms - release < end));
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(138, 253, 36, 6, 0, 0, 7); g.fill();
        g.drawImage(archerDraw, frame % 4 * 128, Math.floor(frame / 4) * 104, 128, 104, 48, 101, 192, 156);
        if (ms >= release && t < 0) {
          // The final cell holds the same arrow as the drawn pose, starting at its nock.
          const travel = Math.round((261 + extra) * ramp(-flight, flight));
          g.fillStyle = '#ffeac18c'; g.fillRect(135, 156, travel, 2);
          g.drawImage(archerDraw, 384, 208, 54, 8, 135 + travel, 151, 81, 12);
        }
      } else if (nock) {
        // The Warden draws quickly; the Moonwarden holds while moonlight gathers on the arrowhead.
        const moon = kind === 'moonwarden', sheet = moon ? moonwardenShot : wardenShot, [W, H, AX, BY] = moon ? [159, 146, 85, 142] : [150, 147, 80, 143];
        const loose = ms - release, ends = moon ? [280, 420, 560, 700] : [250, 380, 500, 620];
        let frame = 0;
        if (loose >= (moon ? 500 : 460)) frame = 8;
        else if (loose >= (moon ? 320 : 300)) frame = 7;
        else if (loose >= 100) frame = 6;
        else if (loose >= 0) frame = 5;
        else frame = ends.filter(end => ms >= end).length;
        g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(138, 253, 36, 6, 0, 0, 7); g.fill();
        g.drawImage(sheet, frame % 3 * W, Math.floor(frame / 3) * H, W, H, 138 - AX, 253 - BY, W, H);
        if (moon && frame === 4) {
          const glow = Math.min(1, (ms - ends[3]) / 300);
          g.save(); g.globalAlpha = 0.35 * glow; g.fillStyle = '#8dcfff';
          g.beginPath(); g.arc(nock[0] - 6, nock[1], 4 + 9 * glow, 0, 7); g.fill();
          g.globalAlpha = 0.9 * glow; g.fillStyle = '#f0fbff'; g.shadowColor = '#8dcfff'; g.shadowBlur = 10;
          g.beginPath(); g.arc(nock[0] - 6, nock[1], 1 + 3 * glow, 0, 7); g.fill(); g.restore();
        }
      } else switch (kind) {
        case 'lich': {
          const cast = ms - release;
          const hover = (Math.cos(Math.PI * ramp(90, 520)) - Math.cos(Math.PI * ramp(-1170, 460))) / 2;
          const cx = 138, hem = 253 - Math.round(25 * hover);
          let frame = 0;
          if (t >= 360) frame = 8;
          else if (t >= 250) frame = 5;
          else if (t >= 70) frame = 7;
          else if (cast >= -90) frame = 6;
          else if (cast >= -190) frame = 5;
          else if (cast >= -420) frame = 4;
          else if (cast >= -600) frame = 3;
          else if (cast >= -850) frame = 2;
          else if (cast >= -1050) frame = 1;
          g.save();
          g.fillStyle = '#170b24aa'; g.beginPath(); g.ellipse(cx, 253, 48 - 12 * hover, 7, 0, 0, 7); g.fill();
          g.strokeStyle = shot; g.lineWidth = 2; g.globalAlpha = hover * 0.8;
          g.beginPath(); g.ellipse(cx, 253, 54, 10, 0, 0, 7); g.stroke();
          for (let i = 0; i < 12; i++) {
            const angle = i * Math.PI / 6 + ms / 400;
            g.fillStyle = i % 2 ? '#d1ff97' : '#ad83fe';
            g.fillRect(cx + 54 * Math.cos(angle), 253 + 10 * Math.sin(angle) - (ms / 13 + i * 17) % 45, 3, 5);
          }
          g.restore();
          g.drawImage(lichCast, frame % 3 * 240, Math.floor(frame / 3) * 168, 240, 168, cx - 120, hem - 168, 240, 168);
          if (cast >= -850 && t < 0) {
            // Hold the casting pose through flight so the first bolt pixel is on the gem.
            const [dx, dy] = gems[frame], q = ramp(-flight, flight) ** 1.4;
            const charge = ramp(-1150, 850), size = 5 + 9 * charge;
            g.save(); g.translate(cx + dx, hem + dy);
            g.shadowColor = shot; g.shadowBlur = 14; g.fillStyle = shot;
            for (let i = 1; i <= 11; i++) {
              const distance = q * (474 + extra - cx - dx) - 7 * i;
              if (distance > 0) g.fillRect(distance, q * (186 - hem - dy) + 7 * Math.sin(i + q * 16), 12 - i, 12 - i);
            }
            g.translate(q * (474 + extra - cx - dx), q * (186 - hem - dy));
            g.beginPath(); g.arc(0, 0, size, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#fcffdd'; g.fillRect(-size / 2, -size / 2, size, size);
            g.restore();
          }
          break;
        }
      }
    }
    function effects(t, ramp) {
      if (t >= -300 && t < 340) {
        g.save(); g.fillStyle = tint;
        if (slam || bones) {
          // Roots surge along the ground; bone and stone erupt outwards on impact.
          for (let i = 0; i < (slam ? 12 : 8); i++) {
            const rise = Math.sin(Math.PI * ramp(slam ? i * 40 - wave : -60 + i * 15, slam ? 175 : 260));
            const at = slam ? 320 - gap + i * (20 + gap / 7) : 395 + i * 22;
            g.fillStyle = slam ? '#553321' : '#653d77';
            const high = rise * (i % 2 ? 87 : 52);
            g.beginPath(); g.moveTo(at, 255); g.lineTo(at + 24, 255 - high); g.lineTo(at + 20, 255); g.fill();
            g.fillStyle = slam ? tint : '#fff3ce';
            g.beginPath(); g.moveTo(at + 24, 255 - high); g.lineTo(at + 18, 255); g.lineTo(at + 10, 255); g.fill();
          }
        } else if (smite || kind === 'templar') {
          const beam = smite ? ramp(-20, 40) - ramp(100, 230) : Math.sin(Math.PI * ramp(-40, 420));
          g.globalAlpha = beam * 0.42;
          for (const w of [70, 32, 12]) g.fillRect(490 - w * beam / 2, 62, w * beam, 194);
          g.fillStyle = '#fff'; g.fillRect(446, 146, 88, 8);
        } else if (kind === 'runeguard' || knight) {
          g.strokeStyle = tint; g.lineWidth = 5;
          g.translate(482, 186); g.rotate(t / 180); g.globalAlpha = Math.sin(Math.PI * (rune ? ramp(0, 340) : ramp(-220, 520)));
          for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.strokeRect(-48, -48, 96, 96); }
        }
        g.restore();
      }
      if (shot && !archer && !lich && t >= -flight && t < 0) {
        const q = ramp(-flight, flight);
        // Arrows and cannonballs leave the drawn arrow or the braced muzzle and fly level.
        const [muzzle, start] = nock ? [nock[0] - 10, nock[1]] : cannon ? [240, 194] : [194, 187], end = nock || cannon ? start : 186;
        const origin = muzzle - gap;
        g.save(); g.translate(origin + (476 - origin) * q, start + (end - start) * q);
        g.fillStyle = shot;
        if (cannon) {
          g.globalAlpha = 0.6; g.fillRect(-150 * q - 10, -3, 150 * q, 6);
          g.globalAlpha = 1; g.fillStyle = '#2b2230'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill();
          g.fillStyle = '#8b7f8c'; g.fillRect(-4, -5, 4, 3);
        } else {
          g.rotate(Math.atan2(end - start, 476 - origin));
          g.save(); g.globalAlpha = 0.55; g.fillRect(-56 - 80 * q, -1, 80 * q, 3); g.restore();
          g.strokeStyle = '#291931'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(10, 0);
          for (const side of [1, -1]) {
            g.lineTo(-7, 8 * side); g.lineTo(-5, 2 * side); g.lineTo(-44, 2 * side);
            g.lineTo(-50, 7 * side); g.lineTo(-62, 7 * side); g.lineTo(-56, 0);
            if (side === 1) g.moveTo(10, 0);
          }
          g.stroke(); g.fill();
          if (kind === 'moonwarden') {
            g.strokeStyle = '#e8faff'; g.shadowBlur = 9; g.shadowColor = '#8dcfff'; g.lineWidth = 6;
            g.beginPath(); g.arc(-14, 0, 30, -1.3, 1.3); g.stroke();
          }
        }
        g.restore();
      }
      if ((jab || archer || templar || nock) && t >= 0 && t < 150) {
        const q = ramp(0, 150);
        g.save(); g.translate(474, archer ? 158 : templar ? 188 : nock ? nock[1] : 174); g.globalAlpha = 1 - q;
        g.fillStyle = '#fff6c5'; g.fillRect(-28, -2, 60 + 26 * q, 4);
        for (const angle of [-0.8, 0.8]) {
          g.save(); g.rotate(angle); g.fillRect(20 * q, -2, 25, 4); g.restore();
        }
        g.restore();
      } else if (!jab && !archer && !templar && !nock && t >= 0 && t < 340) {
        const q = ramp(0, 340);
        g.save(); g.translate(474, slam || bones ? 245 : cannon ? 194 : stone ? 174 : rune ? 214 : chop || smite ? 201 : 186); g.globalAlpha = 1 - q;
        for (let i = 0; i < 15; i++) {
          g.rotate(2 * Math.PI / 15); g.fillStyle = i % 2 ? '#fff6c5' : tint;
          g.fillRect(80 * q, -3, (i % 3 ? 42 : 82) * (1 - q), 6);
        }
        g.restore();
      }
    }
    function hud(t, ramp, left) {
      if (t >= 0 && dmg) {
        g.textAlign = 'center'; g.font = 'bold 48px Georgia'; g.lineWidth = 7;
        const y = 137 - 28 * Math.sqrt(ramp(0, 390)), hitX = demon ? 231 : 409;
        g.strokeStyle = '#3e1125'; g.strokeText(`−${dmg}`, hitX, y);
        g.fillStyle = '#fff7cc'; g.fillText(`−${dmg}`, hitX, y);
      }
      g.fillStyle = '#100c1ae0'; g.fillRect(0, 0, 640, 62); g.fillRect(0, 272 + headroom, 640, 48);
      stats(demon ? 368 : 20, demon ? R.DEMONS[kind].name : R.unitName(u), Math.round(u.hp + healthChange * ramp(0, 260)), demon ? R.DEMONS[kind].hp : R.maxHp(u), demon ? '#ff8581' : '#91dcff');
      stats(demon ? 20 : 368, target.name, Math.round(d.hp - (d.hp - left) * ramp(0, 260)), target.hp, demon ? '#91dcff' : '#ff8581');
      g.fillStyle = '#f8d48a'; g.textAlign = 'center'; g.font = 'bold 24px Georgia'; g.fillText(progress || '◆', 320, 39, 82);
      const label = reaction || (demon ? demon.name : bonus ? `Follow-up  +${bonus}` : shot ? 'Ranged attack' : 'Melee attack');
      const result = !left ? `${target.name} ${R.BUILDINGS[d.type] || !d.type ? 'destroyed' : 'slain'}` : fire ? `${target.name} ignited` : label;
      g.textAlign = 'left'; g.fillText(t > 260 ? result : label, 20, 304 + headroom, 440);
      g.textAlign = 'right'; g.font = '20px system-ui'; g.fillStyle = '#e3d9ca';
      g.fillText(panel === $('studio') ? 'Attack preview' : progress ? 'Tap to skip all' : 'Tap to skip', 620, 303 + headroom);
    }
    return { draw, actor, duration: duration + stop, impact, release, recovery: recovery + stop, counterLead: prince ? 900 : 570 };
  }

  // Preview the same frames as a real fight, without a turn, a map or a damage callback.
  const studio = $('studio'), timeline = $('timeline'), attacker = $('attacker');
  let preview, elapsed, lastFrame, replayId;
  for (const [type, def] of Object.entries({ ...R.UNITS, skeletonBig: { name: 'Bone Knight' }, ...R.DEMONS })) {
    attacker.add(new Option(def.name, type));
  }
  attacker.value = 'ironguard';
  function seek(ms) {
    elapsed = Math.max(0, Math.min(preview.duration, ms));
    timeline.value = Math.round(elapsed);
    $('poseTime').textContent = `${timeline.value} ms`;
    preview.draw(Number(timeline.value));
  }
  function replay(now) {
    seek((elapsed + (now - lastFrame) * Number($('speed').value)) % preview.duration);
    lastFrame = now;
    replayId = requestAnimationFrame(replay);
  }
  function pause() {
    cancelAnimationFrame(replayId); replayId = null; $('toggleReplay').textContent = 'Play';
  }
  function selectAttack() {
    const type = attacker.value, demon = R.DEMONS[type];
    const u = type === 'skeletonBig' ? { type: 'skeleton', carry: R.SKELETON.knightAt } : { type };
    u.hp = demon ? demon.hp : R.maxHp(u);
    const d = demon ? { type: 'spearman', hp: R.UNITS.spearman.hp } : { type: 'fiend', hp: R.DEMONS.fiend.hp };
    preview = battleClip(studio, u, d, stages.plains, demon ? demon.atk : R.attackOf({ tiles: [{ h: 0 }] }, { ...u, x: 0, y: 0 }));
    timeline.max = preview.duration;
    $('strikePose').textContent = SHOT[type] ? 'Release' : 'Strike';
    seek(0);
  }
  $('previewAttacks').onclick = async () => {
    await Promise.all([sheet.decode(), stages.plains.decode(), ironChop.decode(), spearJab.decode(), archerDraw.decode(), lichCast.decode(), treantSlam.decode(), skeletonSlash.decode(), knightCut.decode(), paladinSmite.decode(), templarThrust.decode(), colossusSlam.decode(), thundererBlast.decode(), runeguardCleave.decode(), golemPunch.decode(), wardenShot.decode(), moonwardenShot.decode(), impDive.decode(), fiendSmash.decode(), horrorHurl.decode(), princeCleave.decode()]);
    studio.showModal(); selectAttack();
    if (!calm.matches) $('toggleReplay').click();
  };
  attacker.onchange = selectAttack;
  $('exitStudio').onclick = () => studio.close();
  studio.onclose = pause;
  $('toggleReplay').onclick = () => {
    if (replayId) return pause();
    $('toggleReplay').textContent = 'Pause'; lastFrame = performance.now(); replayId = requestAnimationFrame(replay);
  };
  timeline.oninput = () => { pause(); seek(Number(timeline.value)); };
  $('backFrame').onclick = () => { pause(); seek(elapsed - 40); };
  $('nextFrame').onclick = () => { pause(); seek(elapsed + 40); };
  $('strikePose').onclick = () => { pause(); seek(preview.release); };
  $('impactPose').onclick = () => { pause(); seek(preview.impact); };

  // Map effects use tile coordinates, even if the board is resized mid-animation.
  function glow(x, y, radius, color, strength) {
    const light = ctx.createRadialGradient(x * T, y * T, 0, x * T, y * T, radius * T);
    light.addColorStop(0, color); light.addColorStop(1, 'transparent');
    ctx.save(); ctx.globalAlpha = strength; ctx.fillStyle = light;
    ctx.fillRect((x - radius) * T, (y - radius) * T, 2 * radius * T, 2 * radius * T); ctx.restore();
  }
  function ring(x, y, radius, color, k) {
    ctx.save(); ctx.translate(x * T, y * T); ctx.scale(T, T);
    ctx.globalAlpha = Math.sin(Math.PI * k); ctx.strokeStyle = color; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, 2 * Math.PI); ctx.stroke();
    ctx.rotate(k * 2); ctx.lineWidth = 0.035;
    for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI / 6); ctx.strokeRect(-radius * 0.65, -radius * 0.65, radius * 1.3, radius * 1.3); }
    ctx.restore();
  }
  // Give the new figure a moment at full brightness.
  function arrive(name, x, y, at, color) {
    burst(at, x, y, color, 14);
    cue(at, 640, k => play.fx.push(() => {
      const pulse = Math.sin(Math.PI * k), cx = (x + 0.5) * T, foot = (y + 0.94) * T;
      glow(x + 0.5, y + 0.5, 1.55, color, 0.9 * (1 - k));
      ctx.save(); ctx.translate(cx, foot);
      const scale = 1 + 0.32 * pulse;
      ctx.scale(scale, scale); ctx.translate(-cx, -foot);
      stand(name, x, y, 0.94);
      ctx.restore();
    }));
  }
  const SCENES = {
    build({ type, x, y }) {
      const faction = play.view.faction, cx = x + 0.5, foot = y + 0.98;
      const color = { humans: '#ffdc86', dwarves: '#ff9e43', elves: '#afff94', undead: '#d98cff' }[faction];
      burst(720, x, y, color, 12);
      cue(0, 960, k => play.fx.push(() => {
        const { left, top, dw, dh } = place(type, x, y, 0.98), img = sprite(type, dw, dh);
        const p = Math.min(1, k / 0.75), pulse = Math.sin(Math.PI * k);
        glow(cx, foot, 1.15, color, pulse * 0.7);
        ctx.save(); ctx.translate(left / dpr, top / dpr); ctx.scale(1 / dpr, 1 / dpr);
        if (faction === 'elves') {
          // Grow from the roots, then let the canopy spread.
          const w = Math.round(dw * (0.3 + 0.7 * p * p)), h = Math.round(dh * (1 - (1 - p) ** 2));
          ctx.drawImage(img, Math.round((dw - w) / 2), dh - h, w, h);
        } else if (faction === 'dwarves') {
          // Three stone slabs thrust up through the soil, centre last.
          ctx.beginPath(); ctx.rect(0, 0, dw, dh); ctx.clip();
          for (let i = 0; i < 3; i++) {
            const l = Math.floor(dw * i / 3), w = Math.floor(dw * (i + 1) / 3) - l;
            const q = Math.max(0, Math.min(1, p * 1.6 - [0, 0.6, 0.3][i]));
            ctx.drawImage(img, l, 0, w, dh, l, Math.round(dh * (1 - q * q)), w, dh);
          }
        } else {
          // Human masons stack courses. The dead summon them from opposite sides.
          for (let i = 0; i < 4; i++) {
            const bottom = Math.round(dh * (4 - i) / 4), row = Math.round(dh * (3 - i) / 4);
            const q = Math.min(1, p * 2.5 - i * 0.5);
            if (q <= 0) continue;
            ctx.globalAlpha = Math.min(1, q * 2);
            const dx = faction === 'undead' ? (i % 2 ? -1 : 1) * T * dpr * (1 - q) : 0;
            const dy = faction === 'humans' ? -dh * (1 - q * q) * 0.65 : dh * (1 - q) * 0.4;
            ctx.drawImage(img, 0, row, dw, bottom - row, Math.round(dx), row + Math.round(dy), dw, bottom - row);
          }
        }
        ctx.restore();
        if (faction === 'undead') ring(cx, y + 0.5, 1.35 - p * 0.8, color, k);
        for (let i = 0; i < 16; i++) {
          const side = i % 2 ? 1 : -1, t = (k * 2 + i * 0.37) % 1;
          if (faction === 'elves') {
            dot(cx + side * (0.5 + 0.22 * Math.sin(t * 6)), foot - 1.4 * t, 0.14 * pulse, i % 3 ? color : '#51b95c');
          } else {
            const height = faction === 'humans' ? p : faction === 'undead' ? t : 0;
            dot(cx + side * (0.33 + t * 0.64), foot - height - 1.5 * t * (1 - t), 0.16 * pulse * (1 - t), i % 3 ? color : '#fff3cc');
          }
        }
      }));
    },
    levelUp(units) {
      show(units[0].x, units[0].y);
      for (const u of units) {
        const cx = u.x + 0.5, cy = u.y + 0.5, level = R.level(u);
        const gold = '#ffe681';
        burst(110, u.x, u.y, gold, 10);
        cue(0, 1150, k => play.fx.push(() => {
          const rise = 1 - (1 - Math.min(1, k * 3)) ** 3;
          glow(cx, cy, 1.2, gold, Math.sin(Math.PI * k) * 0.65);
          ring(cx, cy, 0.35 + rise * 0.6, gold, k);
          ctx.save();
          ctx.globalAlpha = Math.min(1, k * 12, (1 - k) * 5);
          const x = Math.max(2.4, Math.min(R.W - 2.4, cx)) * T;
          const y = (cy + (u.y < 2 ? 1.65 : -0.7) - 0.55 * rise) * T;
          letter(`LEVEL ${level}`, x, y, Math.max(12, T * 0.5), gold, '#211630');
          letter(level === 2 ? '+2 HP' : '+1 DMG', x, y + 0.5 * T, Math.max(10, T * 0.38), '#fffde0', '#211630');
          ctx.restore();
        }));
      }
    },
    promote(ranks) {
      show(ranks[0].u.x, ranks[0].u.y);
      for (const { u, from } of ranks) {
        const { x, y } = u, cx = x + 0.5, cy = y + 0.5, name = spriteOf(u);
        const color = { templar: '#ffdc62', runeguard: '#ff843b', moonwarden: '#a1edff', skeletonBig: '#dc8aff' }[name];
        burst(440, x, y, color, 16);
        cue(0, 1240, k => {
          pose(u.id, { hide: true });
          play.fx.push(() => {
            const q = Math.min(1, k / 0.36), pulse = Math.sin(Math.PI * k);
            glow(cx, cy, 1.6, color, pulse);
            if (name === 'runeguard') ring(cx, cy, 1.4 - q * 0.68, color, k);
            for (let i = 0; i < 16; i++) {
              const a = i * Math.PI / 8, r = 1.3 - q;
              let dx = Math.cos(a) * r, dy = Math.sin(a) * r;
              if (name === 'templar') { dx = i % 2 ? dx : 0; dy = i % 2 ? 0 : dy; }
              if (name === 'moonwarden') { dx = Math.cos(a + 5 * k); dy = 0.46 * Math.sin(a + 5 * k) + 0.7 - 1.6 * k; }
              if (name === 'skeletonBig') { dx = Math.cos(a + 4 * k) * r; dy = 0.5 - q * (i % 5) / 4; }
              dot(cx + dx, cy + dy, 0.13 * pulse, i % 3 ? color : '#fff9d6');
            }
            stand(q < 1 ? from : name, x, y, 0.94 - 0.15 * pulse);
            glow(cx, cy, 0.95, '#fffad6', Math.max(0, 1 - Math.abs(k - 0.36) * 9));
            if (q < 1) return;
            const land = Math.max(0, (k - 0.68) / 0.32) ** 2;
            rankStar((cx - 0.27 * land) * T, (cy - 0.25 - Math.min(y, 0.68) * (1 - land)) * T, (0.2 + 0.22 * (1 - land)) * T);
            if (ranks.length === 1) {
              ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 6);
              letter(R.unitName(u), Math.max(2.6, Math.min(R.W - 2.6, cx)) * T, (y < 2 ? cy + 1 : cy - 1.65) * T, Math.max(11, T * 0.46), '#ffea9a', '#281631');
              ctx.restore();
            }
          });
        });
      }
    },
    golem({ x, y }) {
      const cx = x + 0.5, cy = y + 0.5;
      cue(0, 810, k => play.fx.push(() => {
        ring(cx, cy, 1.45 - 0.85 * k, '#ffad42', k);
        // The carved blocks are pieces of the actual Golem, locking together feet first.
        const { dw, dh, left, top } = place('golem', x, y, 0.94), img = sprite('golem', dw, dh);
        for (let i = 0; i < 9; i++) {
          const col = i % 3, row = Math.floor(i / 3);
          const q = Math.min(1, Math.max(0, k * 1.6 - (2 - row) * 0.3));
          const sx = Math.floor(dw * col / 3), sy = Math.floor(dh * row / 3);
          const w = Math.floor(dw * (col + 1) / 3) - sx, h = Math.floor(dh * (row + 1) / 3) - sy;
          ctx.save(); ctx.globalAlpha = Math.min(1, q * 4);
          ctx.translate((left + sx + w / 2) / dpr + (1 - q) * (col - 1) * T * 1.7,
            (top + sy + h / 2) / dpr + T * ((1 - q) * 0.8 - Math.sin(q * Math.PI) * 0.9));
          ctx.rotate((1 - q) * (i % 2 ? 2 : -2));
          ctx.drawImage(img, sx, sy, w, h, -w / (2 * dpr), -h / (2 * dpr), w / dpr, h / dpr); ctx.restore();
        }
      }));
      arrive('golem', x, y, 810, '#ffad42');
      cue(810, 480, k => play.fx.push(() => {
        for (const dx of [-0.42, 0.42]) glow(cx + dx, cy - 0.35, 0.42, '#ffcf54', Math.sin(Math.PI * k));
      }));
    },
    paladin({ x, y, chapelId }) {
      const chapel = find(chapelId), cx = x + 0.5, cy = y + 0.5;
      cue(0, 360, k => play.fx.push(() => {
        const px = chapel.x + 0.5 + (x - chapel.x) * k, py = chapel.y + 0.5 + (y - chapel.y) * k - Math.sin(Math.PI * k);
        glow(px, py, 0.7, '#ffca49', 1); dot(px, py, 0.18, '#fffde0');
      }));
      cue(300, 940, k => play.fx.push(() => {
        ring(cx, cy, 1.25, '#fff3a1', k);
        const beam = ctx.createLinearGradient(0, (cy - 5) * T, 0, (cy + 0.4) * T);
        beam.addColorStop(0, 'transparent'); beam.addColorStop(1, '#fff8bb');
        ctx.save(); ctx.fillStyle = beam; ctx.globalAlpha = Math.sin(k * Math.PI);
        for (const width of [1.35, 0.75, 0.32]) ctx.fillRect((cx - width / 2) * T, (cy - 5) * T, width * T, 5.4 * T);
        ctx.fillStyle = '#fffbdc'; ctx.fillRect((cx - 0.85) * T, (cy - 1.15) * T, 1.7 * T, 0.12 * T); ctx.restore();
      }));
      arrive('paladin', x, y, 760, '#fff29d');
    },
    wake({ x, y }) {
      const tree = play.view.trees.find(t => t.x === x && t.y === y);
      cue(0, 700, k => {
        pose(tree.id, { dx: 0.12 * Math.sin(30 * k), dy: -0.38 * k * k });
        play.fx.push(() => {
          for (let i = 0; i < 7; i++) {
            const a = i * 2.4;
            for (let j = 0; j < 10 * (1 - k); j++) dot(x + 0.5 + Math.cos(a) * j * 0.13, y + 0.78 - 0.4 * k + Math.sin(a) * j * 0.08 + Math.sin(j) * 0.07, 0.12, j % 3 ? '#75401d' : '#e8b161');
          }
        });
      }, () => { play.view.trees = play.view.trees.filter(t => t !== tree); });
      cue(560, 790, k => play.fx.push(() => {
        for (let i = 0; i < 20; i++) {
          const a = i * 2.4;
          dot(x + 0.5 + 1.55 * Math.cos(a) * k, y + 0.3 + k * Math.sin(a) - 4 * k * (1 - k), 0.16 * (1 - k), i % 2 ? '#bfea49' : '#4cbc65');
        }
      }));
      cue(700, 230, k => play.fx.push(() => stand('treant', x - 0.2 * (1 - k), y, 0.56 + 0.38 * k * k)));
      arrive('treant', x, y, 930, '#a7ff74');
    },
    fuse({ x, y }) {
      const parts = R.fuseGroup(play.view, x, y);
      cue(0, 880, k => {
        for (const u of parts) pose(u.id, { hide: true });
        play.fx.push(() => {
          ring(x + 0.5, y + 0.5, 1.65 - k, '#e39aff', k);
          parts.forEach((u, i) => {
            const a = i * Math.PI / 2 + k * 5, radius = Math.sin(k * Math.PI) * 0.95;
            const px = u.x + (x - u.x) * k + Math.cos(a) * radius, py = u.y + (y - u.y) * k + Math.sin(a) * radius;
            ctx.save(); ctx.translate((px + 0.5) * T, (py + 0.5) * T); ctx.rotate(k * 6);
            ctx.scale(1 - k, 1 - k); ctx.translate(-(px + 0.5) * T, -(py + 0.5) * T);
            stand(spriteOf(u), px, py, 0.94); ctx.restore();
            glow(px + 0.5, py + 0.5, 0.65, '#cf6aff', k);
            for (let j = 0; j < 4; j++) dot(px + 0.5 + 0.1 * j * Math.cos(a), py + 0.5 + 0.1 * j * Math.sin(a), 0.12 * k, '#fff1d2');
          });
        });
      }, () => { play.view.units = play.view.units.filter(u => !parts.includes(u)); });
      arrive('colossus', x, y, 880, '#d681ff');
    },
    bless(rituals) {
      for (const blessing of rituals) {
        const { id, ground } = blessing;
        const r = id == null ? blessing : find(id), cx = r.x + 0.5, cy = r.y + 0.5;
        cue(0, 1100, k => play.fx.push(() => {
          const pulse = Math.sin(Math.PI * k);
          glow(cx, cy, 2.4, '#ffcb33', pulse * 0.8);
          ring(cx, cy, 1.55 * Math.min(1, k * 2.5), '#fff6a3', k);
          ctx.save(); ctx.globalAlpha = pulse ** 3;
          const beam = ctx.createLinearGradient(0, (cy - 4) * T, 0, cy * T);
          beam.addColorStop(0, 'transparent'); beam.addColorStop(1, '#fffcd7'); ctx.fillStyle = beam;
          for (const dx of [-0.6, -0.28, 0, 0.28, 0.6]) {
            const w = dx ? 0.09 : 0.32;
            ctx.fillRect((cx + dx - w / 2) * T, (cy - 4) * T, w * T, 4 * T);
          }
          ctx.restore();
        }));
        cue(0, 480, () => {}, at => {
          play.view.rituals = play.view.rituals.filter(e => e.id !== id);
          for (const [x, y] of ground) {
            const t = R.tile(play.view, x, y);
            if (t.c) burst(at, x, y, '#fff6a3', 9);
            t.c = 0; t.h = R.HOLY.turns;
          }
        });
      }
    },
    lift({ x, y, before }) {
      const dump = R.openDump(play.view), amount = before - R.tile(G, x, y).c;
      const cx = x + 0.5, cy = y + 0.5, dx = dump.x - x, dy = dump.y - y;
      cue(0, 270, k => play.fx.push(() => {
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          for (let j = 0; j < 8 * k; j++) dot(cx + 0.08 * j * Math.cos(a), cy + 0.08 * j * Math.sin(a) + (j % 2) * 0.06, 0.1, '#ffb341');
        }
      }), () => { R.tile(play.view, x, y).c -= amount; });
      burst(210, x, y, '#d49255');
      const flight = 370 + Math.min(360, Math.hypot(dx, dy) * 32);
      cue(250, flight, k => play.fx.push(() => {
        for (let i = 0; i < 9; i++) {
          const q = Math.max(0, Math.min(1, k * 1.28 - i * 0.035));
          const px = cx + dx * q + Math.sin(i * 4) * 0.25, py = cy + dy * q - Math.min(cy, dump.y + 0.5, 1.7 + i * 0.1) * Math.sin(q * Math.PI);
          const size = T * (0.18 + i % 3 * 0.09);
          ctx.save(); ctx.translate(px * T, py * T); ctx.rotate(i + q * 4);
          ctx.fillStyle = '#502d28'; ctx.fillRect(-size / 2, -size / 3, size, size);
          ctx.drawImage(sprite('corrupt', 72, 72), i % 3 * 24, Math.floor(i / 3) * 24, 24, 24, -size / 2, -size / 2, size, size);
          ctx.fillStyle = '#e493ff'; ctx.fillRect(-size / 2, -size / 2, size, size * 0.18); ctx.restore();
        }
      }), at => {
        dump.pile += amount; dump.full = dump.pile === R.DUMP_CAP;
        burst(at, dump.x, dump.y, '#f1a2ff', 14);
        cue(at, 320, k => {
          const pulse = Math.sin(k * Math.PI);
          pose(`dump ${dump.x} ${dump.y}`, { dy: -0.25 * pulse });
          play.fx.push(() => glow(cx + dx, cy + dy, 1.4, '#ea7bff', pulse * 0.8));
        });
      });
    },
    bloom() {
      const c = R.CENTER, green = '#87ffb4';
      for (const t of play.view.trees) {
        if (t.stage !== 3 || t.fire || R.dist(t.x, t.y, c, c) > 4) continue;
        const dx = c - t.x - Math.sign(c - t.x), dy = c - t.y - Math.sign(c - t.y);
        cue(0, 1050, k => play.fx.push(() => {
          const progress = Math.min(1, k * 1.5);
          ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 3);
          for (let i = 0; i <= progress * 36; i++) {
            const q = i / 36, bend = Math.sin(4 * Math.PI * q) * 0.06;
            const x = t.x + 0.5 + dx * q - dy * bend, y = t.y + 0.5 + dy * q + dx * bend;
            dot(x, y, 0.15, '#207a54'); dot(x, y - 0.04, 0.08, '#dbff93');
            if (i % 6 === 0) dot(x + 0.09, y - 0.13, 0.12, green);
            if (i === Math.floor(progress * 36)) glow(x, y, 0.7, green, ctx.globalAlpha);
          }
          ctx.restore();
        }));
      }
      cue(520, 800, k => play.fx.push(() => {
        ring(c + 0.5, c + 0.5, 0.25 + 2 * k, green, k);
        glow(c + 0.5, c + 0.5, 2.4, green, Math.sin(Math.PI * k) * 0.8);
      }));
      burst(760, c, c, '#fff7a1', 16);
    },
    roots(drinks) {
      const harvest = new Map();
      for (const { id, x, y, stage, remaining } of drinks) {
        const tree = find(id), dx = x - tree.x, dy = y - tree.y;
        tree.stage = stage;
        if (remaining === 0) harvest.set(tree, (harvest.get(tree) || 0) + 1);
        burst(730, tree.x, tree.y, '#b0ff81');
        if (!sees(x, y) && !play.view.seen[R.idx(x, y)]) continue;
        const point = q => [tree.x + 0.5 + dx * q - dy * 0.08 * Math.sin(9 * q), tree.y + 0.65 + dy * q + dx * 0.08 * Math.sin(9 * q)];
        cue(0, 850, k => play.fx.push(() => {
          ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 4);
          for (let j = 0; j <= Math.min(1, k * 2.5) * 24; j++) {
            const [px, py] = point(j / 24);
            dot(px, py, 0.14, '#24744a'); dot(px, py - 0.04, 0.07, '#bfff89');
          }
          if (k > 0.4) {
            const [px, py] = point((1 - k) / 0.6);
            glow(px, py, 0.53, '#84ffae', 1); dot(px, py, 0.2, '#faffc6');
          }
          ctx.restore();
        }));
        cue(0, 350, () => {}, at => {
          R.tile(play.view, x, y).c = remaining;
          play.view.mem[R.idx(x, y)] = remaining;
          if (R.isScar(x, y)) renderScar(play.view);
          if (remaining === 0) cue(at, 580, k => play.fx.push(() => {
            const size = Math.sin(k * Math.PI);
            for (let i = 0; i < 3; i++) {
              const px = x + 0.25 + i * 0.25, py = y + (i % 2 ? 0.68 : 0.31);
              for (const a of [0, 1.57, 3.14, 4.71]) dot(px + 0.1 * size * Math.cos(a), py + 0.1 * size * Math.sin(a), 0.14 * size, '#fff2ff');
              dot(px, py, 0.12 * size, '#ffbc40');
            }
          }));
        });
      }
      for (const [tree, count] of harvest) {
        const x = tree.x + 0.36, y = tree.y + 0.45;
        cue(800, 820, k => play.fx.push(() => {
          const cy = y - (tree.y ? 0.5 : 0.14) * k, p = Math.min(1, k * 4) * 0.067;
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1 - k) * 4);
          glow(x, cy, 0.72, '#45ffeb', Math.sin(Math.PI * k));
          const colors = { g: '#aaff58', d: '#07345e', b: '#347aff', c: '#48edff', w: '#fffee6' };
          const fruit = ['.gg..gg', '..gggg.', '.ddddd.', 'dwccbbd', 'dwccbbd', 'dccbbbd', '.dcbbd.', '..dbd..', '...d...'];
          fruit.forEach((row, j) => {
            for (let i = 0; i < row.length; i++) if (row[i] !== '.') dot(x + (i - 3) * p, cy + (j - 4) * p, p * 1.1, colors[row[i]]);
          });
          if (k > 0.2) letter(`+${count}`, (x + 0.49) * T, cy * T, Math.max(12, T * 0.4), '#fffac0', '#07345e');
          ctx.restore();
        }));
      }
    },
    raise({ x, y }) {
      const unit = G.units.find(u => u.x === x && u.y === y), name = spriteOf(unit);
      const cx = x + 0.5, cy = y + 0.55;
      cue(0, 980, k => play.fx.push(() => {
        glow(cx, cy, 1.6, '#ba54ff', Math.sin(Math.PI * k));
        ring(cx, cy, 0.95 - k * 0.45, '#efb3ff', k);
        for (let i = 0; i < 18; i++) {
          const a = i * 2.4 + 7 * k, r = (1 - k) * (0.95 + 0.3 * Math.sin(i));
          dot(cx + r * Math.cos(a), cy + r * Math.sin(a), 0.12, i % 2 ? '#efb3ff' : '#913ee6');
        }
        const { dw, dh, left, top } = place(name, x, y, 0.94), img = sprite(name, dw, dh);
        for (let i = 0; i < 5; i++) {
          const q = Math.max(0, Math.min(1, k * 2.4 - 0.35 - (4 - i) * 0.2));
          const row = Math.floor(dh * i / 5), height = Math.floor(dh * (i + 1) / 5) - row;
          ctx.save(); ctx.globalAlpha = q;
          ctx.drawImage(img, 0, row, dw, height, left / dpr + (i % 2 ? 1 : -1) * (1 - q) * T, (top + row) / dpr + (1 - q) * T * 0.6, dw / dpr, height / dpr);
          ctx.restore();
        }
        if (k > 0.82) for (const dx of [-0.07, 0.07]) dot(cx + dx, y + 0.15, 0.07, '#85ffdc');
      }));
      cue(0, 440, () => {}, () => { R.tile(play.view, x, y).c = 0; });
    },
    duel(hits) {
      battles(hits);
    },
    walk({ id, path }) {
      const u = find(id);
      u.moved = false;
      cue(0, 265 * (path.length - 1), k => {
        const step = k * (path.length - 1), i = Math.floor(step), q = step - i;
        const [x, y] = path[i], [nx, ny] = path[i + 1];
        pose(id, { dx: x + (nx - x) * q - u.x, dy: y + (ny - y) * q - u.y - 0.15 * Math.sin(Math.PI * q) });
      });
    },
    strikes(hits) {
      battles(hits, 0, true);
    },
    exposure(hits) {
      // Fire has already resolved, so don't redraw a Treant that burned to death.
      play.view.units = play.view.units.filter(u => u.hp > 0);
      for (const { to, dmg } of hits) hurt(0, to, dmg);
    },
    depleted(ids) {
      const first = find(ids[0]);
      show(first.x, first.y);
      for (const id of ids) collapse(0, find(id), true);
    },
    demons(acts) {
      let walked = 0;
      for (const a of acts) {
        if (a.x === undefined) continue;
        const d = find(a.by), dx = d.x - a.x, dy = d.y - a.y, shown = sees(d.x, d.y) || sees(a.x, a.y);
        d.x = a.x; d.y = a.y;
        if (!shown) continue; // nothing to wait for in the fog
        walked = 260;
        pose(a.by, { dx, dy });
        cue(0, 240, k => pose(a.by, { dx: dx * (1 - k), dy: dy * (1 - k) - 0.1 * Math.sin(Math.PI * k) }));
      }
      battles(acts.filter(a => a.to !== undefined), walked);
    },
    eruption(b) {
      const dump = play.view.dumps.find(d => d.x === b.x && d.y === b.y), cx = b.x + 0.5, cy = b.y + 0.5;
      const RUMBLE = 450;
      dump.erupt = 1;
      cue(0, RUMBLE, k => {
        pose(`dump ${b.x} ${b.y}`, { dx: 0.07 * Math.sin(k * 60) * (0.4 + k) });
        play.fx.push(() => { for (let i = 0; i < 6; i++) { const q = (k * 2 + i / 6) % 1; dot(cx + 0.35 * Math.sin(i * 2.6), cy + 0.2 - 0.8 * q, 0.13 * (1 - q), i % 2 ? '#e58bff' : '#ff8a3d'); } });
      }, t => {
        dump.pile = b.pile;
        for (const [x, y] of b.spilled) R.tile(play.view, x, y).c++;
        for (const h of b.hurt) hurt(t, h.to, h.dmg);
        cue(t, 320, k => { const s = T * 0.12 * (1 - k); play.shake = [Math.round(s * Math.sin(k * 40)), Math.round(s * Math.cos(k * 33))]; });
        cue(t, 380, k => play.fx.push(() => { // the blast rolls over every tile touching the dump
          const r = (0.5 + k) * T;
          ctx.fillStyle = `rgba(226, 120, 255, ${0.5 * (1 - k)})`; ctx.fillRect(cx * T - r, cy * T - r, 2 * r, 2 * r);
        }));
        cue(t, 750, k => play.fx.push(() => { // soil and fire thrown up, falling back
          for (let i = 0; i < 30; i++) {
            const a = i * 2.399, v = 0.6 + (i * 7 % 10) / 7;
            dot(cx + Math.cos(a) * v * k * 1.3, cy + Math.sin(a) * v * k * 0.8 - (1.5 + v) * k * (1 - k) * 1.6, 0.2 * (1 - k * 0.7), ['#5a2370', '#c45be8', '#ff8a3d', '#ffd34d'][i % 4]);
          }
        }));
        b.born.forEach((d, i) => cue(t + 60 + i * 70, 380, k => {
          if (sees(d.x, d.y)) play.fx.push(() => stand(d.type, b.x + (d.x - b.x) * k, b.y + (d.y - b.y) * k - 1.6 * k * (1 - k), 0.94));
        }, () => play.view.demons.push({ ...d })));
      });
    },
  };
  function render() {
    if (!G) return;
    ui.vis = R.reveal(G);
    findSpots(); renderLens(); renderTop(); renderPower(); renderTile(); renderLog(); renderAlerts(); renderDock(); renderMini(); draw();
  }

  // Only animate the visible scene.
  setInterval(() => {
    if (play || calm.matches || document.hidden) return;
    if (!$('start').hidden) {
      if (!$('studio').open && !$('fieldGuide').open && !$('mapSettings').open) drawLineup();
      return;
    }
    if (!G || $('game').hidden) return;
    const r = canvas.getBoundingClientRect();
    if (r.bottom > 0 && r.top < window.innerHeight) draw();
  }, BEAT);
  calm.addEventListener('change', () => { if (G) draw(); else drawLineup(); });

  renderStart();
})();
