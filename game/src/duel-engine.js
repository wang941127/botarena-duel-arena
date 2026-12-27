// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel is 30 orders played twice with the seats swapped. Each bot starts
// each playing with 24 capacity units. A bid is a hidden integer above the
// bot's cost (3 points per capacity unit) and not above the price ceiling;
// the lowest valid bid wins, seat A wins ties (fixed seat priority), and
// the winner earns its own bid minus its cost. No valid bid: nobody wins.
(function () {
  'use strict';
  var ORDERS_PER_DUEL = 30;
  var START_CAPACITY = 24;
  var COST_PER_UNIT = 3;

  // Small string hash (FNV-1a) so any seed text maps to a stable number.
  function hashSeed(text) {
    var h = 0x811c9dc5;
    var s = String(text);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  // mulberry32: tiny seeded PRNG, identical on every machine and replay.
  function makeRng(seedText) {
    var a = hashSeed(seedText);
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The 30 orders for a seed: size 1-5 units, ceiling 8-28 points.
  // Most ceilings leave room above cost; a few sit at or below cost, so
  // those orders can take no valid bid and go to nobody.
  function generateOrders(seed) {
    var rng = makeRng('orders:' + seed);
    var orders = [];
    for (var i = 0; i < ORDERS_PER_DUEL; i++) {
      var size = 1 + Math.floor(rng() * 5);
      var cost = COST_PER_UNIT * size;
      var ceiling;
      if (rng() < 0.14) {
        ceiling = 8 + Math.floor(rng() * Math.max(1, cost - 7));
        if (ceiling > cost) ceiling = cost;
      } else {
        ceiling = cost + 2 + Math.floor(rng() * (28 - cost - 1));
      }
      if (ceiling < 8) ceiling = 8;
      if (ceiling > 28) ceiling = 28;
      orders.push({ index: i, size: size, ceiling: ceiling, cost: cost });
    }
    return orders;
  }

  // What a bot may see: the order, the ceiling, its own capacity and seat.
  function botView(order, capacity, seat, seed, playing) {
    return {
      orderIndex: order.index,
      ordersLeft: ORDERS_PER_DUEL - order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      costPerUnit: COST_PER_UNIT,
      myCapacity: capacity,
      seat: seat,
      duelSeed: String(seed),
      playing: playing
    };
  }

  // Judge one submitted bid: returns {valid, bid, reason}.
  function judgeBid(raw, order, capacity) {
    if (raw === null || raw === undefined || raw === 'pass') {
      return { valid: false, bid: null, reason: 'passed' };
    }
    var bid = Number(raw);
    if (!Number.isInteger(bid)) {
      return { valid: false, bid: null, reason: 'not an integer bid' };
    }
    if (capacity < order.size) {
      return { valid: false, bid: bid, reason: 'not enough capacity left' };
    }
    if (bid <= order.cost) {
      return { valid: false, bid: bid, reason: 'bid not above cost ' + order.cost };
    }
    if (bid > order.ceiling) {
      return { valid: false, bid: bid, reason: 'bid above ceiling ' + order.ceiling };
    }
    return { valid: true, bid: bid, reason: 'valid bid' };
  }

  // One playing of the order sequence. seatBots = [botInSeatA, botInSeatB].
  function playSequence(orders, seatBots, seed, playing) {
    var capacity = [START_CAPACITY, START_CAPACITY];
    var score = [0, 0];
    var won = [0, 0];
    var rows = [];
    orders.forEach(function (order) {
      var judged = [0, 1].map(function (seat) {
        var view = botView(order, capacity[seat], seat === 0 ? 'A' : 'B', seed, playing);
        var raw;
        try { raw = seatBots[seat].bid(view); } catch (e) { raw = null; }
        return judgeBid(raw, order, capacity[seat]);
      });
      var winnerSeat = -1;
      var why;
      if (judged[0].valid && judged[1].valid) {
        if (judged[0].bid < judged[1].bid) { winnerSeat = 0; why = 'lowest valid bid wins'; }
        else if (judged[1].bid < judged[0].bid) { winnerSeat = 1; why = 'lowest valid bid wins'; }
        else { winnerSeat = 0; why = 'equal bids: fixed seat priority, seat A wins the tie'; }
      } else if (judged[0].valid || judged[1].valid) {
        winnerSeat = judged[0].valid ? 0 : 1;
        why = 'only valid bid wins (the other bot ' + judged[1 - winnerSeat].reason + ')';
      } else {
        why = 'no valid bid (' + judged[0].reason + ' / ' + judged[1].reason + '): order goes to nobody';
      }
      var profit = 0;
      if (winnerSeat >= 0) {
        profit = judged[winnerSeat].bid - order.cost;
        capacity[winnerSeat] -= order.size;
        score[winnerSeat] += profit;
        won[winnerSeat] += 1;
      }
      rows.push({
        playing: playing,
        order: order.index + 1,
        size: order.size,
        ceiling: order.ceiling,
        cost: order.cost,
        bidA: judged[0].bid, bidB: judged[1].bid,
        validA: judged[0].valid, validB: judged[1].valid,
        reasonA: judged[0].reason, reasonB: judged[1].reason,
        winnerSeat: winnerSeat === 0 ? 'A' : winnerSeat === 1 ? 'B' : null,
        profit: profit,
        why: why,
        capacityAfter: capacity.slice(),
        scoreAfter: score.slice()
      });
    });
    return { rows: rows, score: score, won: won, capacityLeft: capacity };
  }

  // Short stable hash of the whole duel log, shown on arena and replay.
  function logHash(log) {
    var text = JSON.stringify(log);
    var h1 = hashSeed(text);
    var h2 = hashSeed(text.split('').reverse().join(''));
    function hex(n) { return ('0000000' + n.toString(16)).slice(-8); }
    return hex(h1) + '-' + hex(h2);
  }

  // Full duel: same 30 orders twice, seats swapped, totals decide.
  function runDuel(botX, botY, seed) {
    var orders = generateOrders(seed);
    var first = playSequence(orders, [botX, botY], seed, 1);
    var second = playSequence(orders, [botY, botX], seed, 2);
    var totalX = first.score[0] + second.score[1];
    var totalY = first.score[1] + second.score[0];
    var log = {
      app: 'BotArena', version: 1, seed: String(seed),
      botX: botX.id, botY: botY.id,
      rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, tie: 'seat A' },
      orders: orders,
      playing1: first.rows, playing2: second.rows,
      totals: { x: totalX, y: totalY },
      winner: totalX > totalY ? 'X' : totalY > totalX ? 'Y' : 'draw'
    };
    log.hash = logHash({ seed: log.seed, botX: log.botX, botY: log.botY, p1: first.rows, p2: second.rows });
    return log;
  }

  // Flatten both playings into one step list with bot names resolved.
  function duelSteps(log, nameX, nameY) {
    var steps = [];
    log.playing1.forEach(function (r) { steps.push(stepOf(r, nameX, nameY, true)); });
    log.playing2.forEach(function (r) { steps.push(stepOf(r, nameX, nameY, false)); });
    return steps;
  }
  function stepOf(r, nameX, nameY, xIsSeatA) {
    var winnerName = null;
    if (r.winnerSeat) {
      var winnerIsX = (r.winnerSeat === 'A') === xIsSeatA;
      winnerName = winnerIsX ? nameX : nameY;
    }
    return {
      playing: r.playing, order: r.order, size: r.size, ceiling: r.ceiling, cost: r.cost,
      seatAName: xIsSeatA ? nameX : nameY, seatBName: xIsSeatA ? nameY : nameX,
      bidA: r.bidA, bidB: r.bidB, validA: r.validA, validB: r.validB,
      reasonA: r.reasonA, reasonB: r.reasonB,
      winnerSeat: r.winnerSeat, winnerName: winnerName, profit: r.profit, why: r.why,
      capacityAfter: r.capacityAfter, scoreAfter: r.scoreAfter
    };
  }

  window.BotArenaEngine = {
    ORDERS_PER_DUEL: ORDERS_PER_DUEL,
    START_CAPACITY: START_CAPACITY,
    COST_PER_UNIT: COST_PER_UNIT,
    hashSeed: hashSeed, makeRng: makeRng, generateOrders: generateOrders,
    judgeBid: judgeBid, runDuel: runDuel, duelSteps: duelSteps, logHash: logHash
  };
})();
