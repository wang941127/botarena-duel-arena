// BotArena screens: live arena, deterministic replay, round-robin
// leaderboard, version comparison and the developer page (bot interface,
// duel-log JSON export/import). Every screen is driven by the real duel
// engine in duel-engine.js — no hard-coded results anywhere.
(function () {
  'use strict';
  var E = window.BotArenaEngine;
  var B = window.BotArenaBots;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function botOptions(selected) {
    return B.BOTS.map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === selected ? ' selected' : '') + '>' +
        esc(b.name) + '</option>';
    }).join('');
  }
  function seedBar(log, big) {
    // Replay shows the final total; the live arena must not spoil it.
    var third = big
      ? '<div><div class="k">FINAL (BOTH PLAYINGS)</div><div class="v">' +
        log.totals.x + ' : ' + log.totals.y + '</div></div>'
      : '<div><div class="k">FORMAT</div><div class="v">30 orders x 2</div></div>';
    return '<div class="seedbar' + (big ? ' big' : '') + '">' +
      '<div><div class="k">DUEL SEED</div><div class="v">' + esc(log.seed) + '</div></div>' +
      '<div><div class="k">DUEL-LOG HASH</div><div class="v">' + esc(log.hash) + '</div></div>' +
      third + '</div>';
  }

  // ---------- shared duel viewer (arena + replay) ----------
  function viewerHtml(prefix, bigSeed) {
    return '<div class="controls">' +
      '<div><label>BOT A (SEAT A FIRST)</label><select id="' + prefix + '-a"></select></div>' +
      '<div><label>BOT B</label><select id="' + prefix + '-b"></select></div>' +
      '<div><label>SEED</label><input type="text" id="' + prefix + '-seed" size="12"></div>' +
      '<button class="btn primary" id="' + prefix + '-load">Load duel</button>' +
      '<button class="btn" id="' + prefix + '-back">&#9664; Step back</button>' +
      '<button class="btn primary" id="' + prefix + '-play">Play</button>' +
      '<button class="btn" id="' + prefix + '-step">Step &#9654;</button>' +
      '<div><label>ORDER</label><input type="range" id="' + prefix + '-range" min="0" max="60" value="0"></div>' +
      '</div><div id="' + prefix + '-seedbar"></div><div id="' + prefix + '-stage"></div>' +
      '<div class="strip" id="' + prefix + '-strip"></div>' +
      '<div class="panel"><h2>Order log</h2><div id="' + prefix + '-log"></div></div>';
  }

  function makeViewer(prefix, defaults) {
    var state = { log: null, steps: [], at: 0, timer: null, botA: null, botB: null };
    $(prefix + '-a').innerHTML = botOptions(defaults.a);
    $(prefix + '-b').innerHTML = botOptions(defaults.b);
    $(prefix + '-seed').value = defaults.seed;

    function load() {
      stop();
      state.botA = B.botById($(prefix + '-a').value);
      state.botB = B.botById($(prefix + '-b').value);
      var seed = $(prefix + '-seed').value.trim() || 'arena-1';
      state.log = E.runDuel(state.botA, state.botB, seed);
      state.steps = E.duelSteps(state.log, state.botA.name, state.botB.name);
      state.at = defaults.at || 0;
      $(prefix + '-seedbar').innerHTML = seedBar(state.log, prefix === 'replay');
      render();
    }
    function stop() {
      if (state.timer) { clearInterval(state.timer); state.timer = null; }
      $(prefix + '-play').textContent = 'Play';
    }
    function botCard(seat, name, bot, score, capacity, bid, valid, reason, isWinner) {
      var pct = Math.round(100 * capacity / E.START_CAPACITY);
      return '<div class="botcard' + (isWinner ? ' winner' : '') + '">' +
        '<div class="seat">SEAT ' + seat + (seat === 'A' ? ' · WINS TIES' : '') + '</div>' +
        '<div class="botname" style="color:' + bot.color + '">' + esc(name) + '</div>' +
        '<div class="tagline">' + esc(bot.tagline) + '</div>' +
        '<div class="score">' + score + ' <small>pts this playing</small></div>' +
        '<div class="capbar"><div class="capfill" style="width:' + pct + '%"></div></div>' +
        '<div>Capacity left: <b>' + capacity + ' / ' + E.START_CAPACITY + '</b> units</div>' +
        '<div class="bidbox"><div class="k">SEALED BID REVEALED</div>' +
        '<div class="bid">' + (bid === null ? 'PASS' : bid) + '</div>' +
        '<div class="why">' + (valid ? 'valid bid' : esc(reason)) + '</div></div></div>';
    }
    function render() {
      var at = state.at;
      $(prefix + '-range').value = at;
      var stage = $(prefix + '-stage');
      if (at === 0) {
        stage.innerHTML = '<div class="panel"><h2>' + esc(state.botA.name) + ' vs ' +
          esc(state.botB.name) + '</h2><p class="note">Press Play or Step. Playing 1 of 2: ' +
          esc(state.botA.name) + ' sits in seat A. Then the same 30 orders run again with ' +
          'seats swapped, fresh 24 capacity each, and the higher total wins the duel.</p></div>';
      } else {
        var s = state.steps[at - 1];
        var botSeatA = s.playing === 1 ? state.botA : state.botB;
        var botSeatB = s.playing === 1 ? state.botB : state.botA;
        var units = '';
        for (var i = 0; i < s.size; i++) units += '&#9635;';
        var verdict = s.winnerName
          ? esc(s.winnerName) + ' wins order ' + s.order + ' and earns +' + s.profit + ' pts'
          : 'Nobody wins order ' + s.order;
        stage.innerHTML = '<div class="versus">' +
          botCard('A', s.seatAName, botSeatA, s.scoreAfter[0], s.capacityAfter[0],
            s.bidA, s.validA, s.reasonA, s.winnerSeat === 'A') +
          '<div class="ordercard"><div class="num">PLAYING ' + s.playing + ' OF 2 · ORDER ' +
            s.order + ' / 30</div><div class="units">' + units + '</div>' +
            '<div>delivery order</div><div class="orderfacts">' +
            '<div><div class="k">SIZE</div><div class="v">' + s.size + '</div></div>' +
            '<div><div class="k">CEILING</div><div class="v">' + s.ceiling + '</div></div>' +
            '<div><div class="k">COST</div><div class="v">' + s.cost + '</div></div></div>' +
            '<div class="verdict">' + verdict + '<span class="why">Why: ' + esc(s.why) +
            '. Winner earns bid − cost and spends ' + s.size + ' capacity.</span></div></div>' +
          botCard('B', s.seatBName, botSeatB, s.scoreAfter[1], s.capacityAfter[1],
            s.bidB, s.validB, s.reasonB, s.winnerSeat === 'B') + '</div>';
      }
      // 60-cell strip: one cell per order of both playings.
      $(prefix + '-strip').innerHTML = state.steps.map(function (s, i) {
        var cls = i === at - 1 ? 'cur' : '';
        var bg = '';
        if (i < at) {
          if (!s.winnerName) cls += ' none';
          else bg = ' style="background:' +
            (s.winnerName === state.botA.name ? state.botA.color : state.botB.color) +
            ';color:#141414"';
        }
        return '<div class="' + cls + '"' + bg + '>' + s.order + '</div>';
      }).join('');
      // Log of orders revealed so far, newest first.
      var rows = state.steps.slice(0, at).reverse().map(function (s) {
        return '<tr><td>' + s.playing + '</td><td>' + s.order + '</td><td class="num">' + s.size +
          '</td><td class="num">' + s.ceiling + '</td><td class="num">' +
          (s.bidA === null ? 'pass' : s.bidA) + '</td><td class="num">' +
          (s.bidB === null ? 'pass' : s.bidB) + '</td><td>' +
          (s.winnerName ? esc(s.winnerName) + ' +' + s.profit : 'nobody') +
          '</td><td>' + esc(s.why) + '</td></tr>';
      }).join('');
      $(prefix + '-log').innerHTML = at === 0
        ? '<p class="note">No orders revealed yet.</p>'
        : '<table><tr><th>Playing</th><th>Order</th><th class="num">Size</th>' +
          '<th class="num">Ceiling</th><th class="num">Bid A</th><th class="num">Bid B</th>' +
          '<th>Winner</th><th>Why</th></tr>' + rows + '</table>';
    }
    $(prefix + '-load').onclick = function () { defaults.at = 0; load(); };
    $(prefix + '-step').onclick = function () { stop(); if (state.at < 60) { state.at++; render(); } };
    $(prefix + '-back').onclick = function () { stop(); if (state.at > 0) { state.at--; render(); } };
    $(prefix + '-range').oninput = function () { stop(); state.at = Number(this.value); render(); };
    $(prefix + '-play').onclick = function () {
      if (state.timer) { stop(); return; }
      if (state.at >= 60) state.at = 0;
      this.textContent = 'Pause';
      state.timer = setInterval(function () {
        if (state.at >= 60) { stop(); return; }
        state.at++; render();
      }, 650);
    };
    load();
    return { state: state, load: load, render: render,
      show: function (a, b, seed, at) {
        $(prefix + '-a').value = a; $(prefix + '-b').value = b;
        $(prefix + '-seed').value = seed; defaults.at = at; load();
      } };
  }

  // ---------- leaderboard: round-robin, each pair, both seat orders ----------
  function renderBoard() {
    var seeds = ['league-1', 'league-2', 'league-3'];
    var table = {};
    B.BOTS.forEach(function (b) { table[b.id] = { bot: b, w: 0, d: 0, l: 0, pts: 0, score: 0, duels: 0 }; });
    for (var i = 0; i < B.BOTS.length; i++) for (var j = 0; j < B.BOTS.length; j++) {
      if (i === j) continue;
      seeds.forEach(function (seed) {
        var log = E.runDuel(B.BOTS[i], B.BOTS[j], seed);
        var x = table[B.BOTS[i].id], y = table[B.BOTS[j].id];
        x.duels++; y.duels++; x.score += log.totals.x; y.score += log.totals.y;
        if (log.winner === 'X') { x.w++; y.l++; x.pts += 3; }
        else if (log.winner === 'Y') { y.w++; x.l++; y.pts += 3; }
        else { x.d++; y.d++; x.pts += 1; y.pts += 1; }
      });
    }
    var rows = Object.keys(table).map(function (k) { return table[k]; })
      .sort(function (a, b) { return b.pts - a.pts || b.score - a.score; });
    var maxPts = rows[0].pts || 1;
    $('screen-board').innerHTML = '<div class="panel"><h2>Leaderboard — round-robin league</h2>' +
      '<p class="note">Every built-in bot duels every other bot in both seat orders ' +
      '(each duel itself plays the 30 orders twice with seats swapped), on seeds ' +
      seeds.join(', ') + '. League points: 3 per win, 1 per draw. ' +
      'Same seeds, same table, every time — deterministic.</p>' +
      '<table><tr><th>#</th><th>Bot</th><th class="num">W</th><th class="num">D</th>' +
      '<th class="num">L</th><th class="num">League pts</th><th></th>' +
      '<th class="num">Avg duel score</th></tr>' +
      rows.map(function (r, i) {
        return '<tr><td>' + (i + 1) + '</td><td><b style="color:' + r.bot.color + '">' +
          esc(r.bot.name) + '</b><br><small>' + esc(r.bot.tagline) + '</small></td>' +
          '<td class="num">' + r.w + '</td><td class="num">' + r.d + '</td>' +
          '<td class="num">' + r.l + '</td><td class="num"><b>' + r.pts + '</b></td>' +
          '<td style="width:26%"><div class="bar" style="width:' +
          Math.round(100 * r.pts / maxPts) + '%;background:' + r.bot.color + '"></div></td>' +
          '<td class="num">' + (r.score / r.duels).toFixed(1) + '</td></tr>';
      }).join('') + '</table></div>';
  }

  // ---------- version comparison ----------
  function renderCompare() {
    var xId = ($('cmp-x') || {}).value || 'taktik-v1';
    var yId = ($('cmp-y') || {}).value || 'taktik-v2';
    var botX = B.botById(xId), botY = B.botById(yId);
    var opponents = B.BOTS.filter(function (b) { return b.id !== xId && b.id !== yId; }).slice(0, 3);
    var seeds = ['compare-1', 'compare-2', 'compare-3', 'compare-4'];
    var changed = [], sumX = 0, sumY = 0, winsX = 0, winsY = 0, draws = 0;
    var perOpp = opponents.map(function (opp) {
      var row = { opp: opp, x: 0, y: 0, oVsX: 0, oVsY: 0 };
      seeds.forEach(function (seed) {
        var logX = E.runDuel(botX, opp, seed);
        var logY = E.runDuel(botY, opp, seed);
        row.x += logX.totals.x; row.y += logY.totals.x;
        row.oVsX += logX.totals.y; row.oVsY += logY.totals.y;
        sumX += logX.totals.x; sumY += logY.totals.x;
        if (logX.winner === 'X') winsX++; else if (logX.winner === 'Y') draws += 0;
        if (logY.winner === 'X') winsY++;
        var stepsX = E.duelSteps(logX, botX.name, opp.name);
        var stepsY = E.duelSteps(logY, botY.name, opp.name);
        stepsX.forEach(function (sx, k) {
          var sy = stepsY[k];
          var outX = sx.winnerName === botX.name ? 'won +' + sx.profit
            : sx.winnerName ? 'lost' : 'nobody';
          var outY = sy.winnerName === botY.name ? 'won +' + sy.profit
            : sy.winnerName ? 'lost' : 'nobody';
          if (outX !== outY) changed.push({ seed: seed, opp: opp.name, playing: sx.playing,
            order: sx.order, size: sx.size, ceiling: sx.ceiling, outX: outX, outY: outY });
        });
      });
      return row;
    });
    var diff = sumY - sumX;
    $('screen-compare').innerHTML = '<div class="panel"><h2>Version comparison — same tasks, two versions</h2>' +
      '<div class="controls"><div><label>VERSION X</label><select id="cmp-x">' + botOptions(xId) +
      '</select></div><div><label>VERSION Y</label><select id="cmp-y">' + botOptions(yId) +
      '</select></div><button class="btn primary" id="cmp-run">Run comparison</button></div>' +
      '<p class="note">Both versions face the same three opponents (' +
      opponents.map(function (o) { return esc(o.name); }).join(', ') +
      ') on the same seeds (' + seeds.join(', ') + '), identical orders. ' +
      'Any difference is the version, not the task.</p>' +
      '<div class="seedbar"><div><div class="k">' + esc(botX.name) + ' TOTAL</div><div class="v">' +
      sumX + '</div></div><div><div class="k">' + esc(botY.name) + ' TOTAL</div><div class="v">' +
      sumY + '</div></div><div><div class="k">DIFFERENCE (Y − X)</div><div class="v ' +
      (diff >= 0 ? 'pos' : 'neg') + '">' + (diff >= 0 ? '+' : '') + diff + '</div></div>' +
      '<div><div class="k">DUELS WON X / Y</div><div class="v">' + winsX + ' / ' + winsY +
      '</div></div></div>' +
      '<table><tr><th>Opponent</th><th class="num">' + esc(botX.name) + ' scored</th>' +
      '<th class="num">' + esc(botY.name) + ' scored</th><th class="num">Diff</th></tr>' +
      perOpp.map(function (r) {
        var d = r.y - r.x;
        return '<tr><td>' + esc(r.opp.name) + '</td><td class="num">' + r.x +
          '</td><td class="num">' + r.y + '</td><td class="num ' +
          (d >= 0 ? 'pos' : 'neg') + '">' + (d >= 0 ? '+' : '') + d + '</td></tr>';
      }).join('') + '</table>' +
      '<h2 style="margin-top:18px">Orders where the result changed (' + changed.length + ')</h2>' +
      '<table><tr><th>Seed</th><th>Opponent</th><th>Playing</th><th>Order</th>' +
      '<th class="num">Size</th><th class="num">Ceiling</th><th>' + esc(botX.name) +
      '</th><th>' + esc(botY.name) + '</th></tr>' +
      changed.slice(0, 14).map(function (c) {
        return '<tr><td>' + esc(c.seed) + '</td><td>' + esc(c.opp) + '</td><td>' + c.playing +
          '</td><td>' + c.order + '</td><td class="num">' + c.size + '</td><td class="num">' +
          c.ceiling + '</td><td>' + c.outX + '</td><td>' + c.outY + '</td></tr>';
      }).join('') + '</table>' +
      (changed.length > 14 ? '<p class="note">…and ' + (changed.length - 14) + ' more changed orders.</p>' : '') +
      '</div>';
    $('cmp-run').onclick = renderCompare;
  }

  // ---------- developer page ----------
  function renderDev(arena) {
    $('screen-dev').innerHTML = '<div class="grid2">' +
      '<div class="panel"><h2>Developer — the bot interface</h2>' +
      '<p class="note">A bot is a JavaScript object whose <b>bid(view)</b> receives only ' +
      'what it may see and returns a hidden integer bid, or <b>null</b> to pass. ' +
      'Keep it deterministic: same view, same bid.</p>' +
      '<pre>var myBot = {\n  id: "my-bot", name: "My Bot",\n  tagline: "What it does, in one line.",\n  bid: function (view) {\n' +
      '    // view: { orderIndex, ordersLeft, size,\n    //   ceiling, cost, costPerUnit,\n' +
      '    //   myCapacity, seat, duelSeed, playing }\n' +
      '    if (view.myCapacity &lt; view.size) return null;\n' +
      '    var room = view.ceiling - view.cost;\n' +
      '    if (room &lt; 2) return null;      // pass\n' +
      '    return view.cost + Math.ceil(room / 3);\n  }\n};\n\n' +
      '// Add it: push myBot onto BotArenaBots.BOTS\n' +
      '// in src/reference-bots.js and reload.\n' +
      '// A bid is valid only if cost &lt; bid &lt;= ceiling\n' +
      '// and myCapacity &gt;= size. Lowest valid bid\n' +
      '// wins; seat A wins ties.</pre>' +
      '<p class="note">Built-in bots: ' + B.BOTS.map(function (b) {
        return '<b style="color:' + b.color + '">' + esc(b.name) + '</b>';
      }).join(' · ') + '</p></div>' +
      '<div class="panel"><h2>Duel log — JSON export / import</h2>' +
      '<p class="note">Export the current arena duel as a full JSON log (seed, orders, ' +
      'both playings, every bid and why it won, totals, hash). Import a log to verify ' +
      'it replays to the identical hash.</p>' +
      '<div class="controls"><button class="btn primary" id="dev-export">Export arena duel</button>' +
      '<button class="btn" id="dev-download">Download .json</button>' +
      '<button class="btn" id="dev-import">Import &amp; verify</button></div>' +
      '<textarea id="dev-json" placeholder="Duel log JSON appears here; paste one to import."></textarea>' +
      '<p class="note" id="dev-msg"></p></div></div>';
    $('dev-export').onclick = function () {
      $('dev-json').value = JSON.stringify(arena.state.log, null, 1);
      $('dev-msg').textContent = 'Exported seed ' + arena.state.log.seed +
        ', hash ' + arena.state.log.hash + '.';
    };
    $('dev-download').onclick = function () {
      if (!$('dev-json').value) $('dev-export').onclick();
      var a = document.createElement('a');
      a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent($('dev-json').value);
      a.download = 'botarena-duel-' + arena.state.log.seed + '.json';
      a.click();
    };
    $('dev-import').onclick = function () {
      try {
        var log = JSON.parse($('dev-json').value);
        var rerun = E.runDuel(B.botById(log.botX), B.botById(log.botY), log.seed);
        $('dev-msg').innerHTML = rerun.hash === log.hash
          ? '<span class="pos">Verified:</span> re-running seed ' + esc(log.seed) +
            ' reproduces hash ' + esc(log.hash) + ' exactly — deterministic replay OK.'
          : '<span class="neg">Mismatch:</span> imported hash ' + esc(log.hash || '(none)') +
            ' vs re-run ' + esc(rerun.hash) + '.';
      } catch (e) {
        $('dev-msg').innerHTML = '<span class="neg">Import failed:</span> ' + esc(e.message);
      }
    };
  }

  // ---------- boot + screenshot scenes ----------
  $('screen-arena').innerHTML = viewerHtml('arena');
  $('screen-replay').innerHTML =
    '<p class="note" style="margin-top:0">Replay any finished duel from its seed: ' +
    'step order by order and read exactly why each order was won or lost.</p>' +
    viewerHtml('replay');
  var arena = makeViewer('arena', { a: 'taktik-v2', b: 'sprint', seed: 'arena-42', at: 14 });
  var replay = makeViewer('replay', { a: 'marge', b: 'taktik-v2', seed: 'final-7', at: 12 });
  renderBoard();
  renderCompare();
  renderDev(arena);

  function showScreen(name) {
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.screen === name);
    });
    document.querySelectorAll('.screen').forEach(function (s) {
      s.classList.toggle('on', s.id === 'screen-' + name);
    });
  }
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.onclick = function () { showScreen(b.dataset.screen); };
  });

  var shot = new URLSearchParams(location.search).get('shot');
  if (shot === 'arena') { showScreen('arena'); arena.show('taktik-v2', 'sprint', 'arena-42', 14); }
  if (shot === 'replay') { showScreen('replay'); replay.show('marge', 'taktik-v2', 'final-7', 12); }
  if (shot === 'board') showScreen('board');
  if (shot === 'compare') showScreen('compare');
  if (shot === 'dev') showScreen('dev');
  window.BotArenaApp = { arena: arena, replay: replay, showScreen: showScreen };
})();
