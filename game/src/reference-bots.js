// BotArena reference bots. The bot interface: a bot is an object with
// { id, name, tagline, bid(view) } where bid returns an integer bid or
// null to pass. view = { orderIndex, ordersLeft, size, ceiling, cost,
// costPerUnit, myCapacity, seat, duelSeed, playing }. Every bot here is
// deterministic: same view, same bid, on every replay.
(function () {
  'use strict';
  var E = window.BotArenaEngine;

  function clampBid(view, wanted) {
    if (view.myCapacity < view.size) return null;
    var bid = Math.round(wanted);
    if (bid <= view.cost) bid = view.cost + 1;
    if (bid > view.ceiling) return null; // cannot bid above cost within ceiling
    return bid;
  }

  // Sprint: bids just above cost to win volume before capacity runs out.
  var sprint = {
    id: 'sprint', name: 'Sprint', color: '#ffb020',
    tagline: 'Bids cost+1 or cost+2. Wins volume, thin margin.',
    bid: function (view) {
      return clampBid(view, view.cost + (view.size >= 4 ? 2 : 1));
    }
  };

  // Marge: bids near the ceiling; loses often, profits big when she wins.
  var marge = {
    id: 'marge', name: 'Marge', color: '#ff5d8f',
    tagline: 'Bids ceiling-1. Margin first, volume second.',
    bid: function (view) {
      if (view.ceiling - view.cost < 4) return null;
      return clampBid(view, view.ceiling - 1);
    }
  };

  // Taktik v1: adapts to remaining capacity versus orders left.
  var taktikV1 = {
    id: 'taktik-v1', name: 'Taktik v1', color: '#35d0ba',
    tagline: 'Adapts margin to capacity left vs orders left.',
    bid: function (view) {
      var room = view.ceiling - view.cost;
      if (room < 2) return null;
      var scarcity = view.myCapacity / Math.max(1, view.ordersLeft);
      var share = scarcity > 1.2 ? 0.25 : scarcity > 0.7 ? 0.45 : 0.7;
      return clampBid(view, view.cost + Math.max(1, Math.round(room * share)));
    }
  };

  // Taktik v2: v1 plus profit-density discipline. Capacity is the scarce
  // resource (24 units for 30 orders), so v2 passes orders whose margin
  // per unit is poor while orders remain, and bids a richer share of the
  // room on the orders it does take — winning cheaply but often (v1's
  // failure) burns capacity that a later rich order needed.
  var taktikV2 = {
    id: 'taktik-v2', name: 'Taktik v2', color: '#2ea8ff',
    tagline: 'v1 + profit-density discipline: passes poor orders, bids rich.',
    bid: function (view) {
      var room = view.ceiling - view.cost;
      if (room < 2) return null;
      var density = room / view.size;
      var late = view.ordersLeft <= 7;
      if (!late && density < 1.6) return null;
      if (view.ordersLeft <= 3 && view.myCapacity >= view.size) {
        return clampBid(view, view.cost + Math.max(1, Math.round(room * 0.35)));
      }
      var scarcity = view.myCapacity / Math.max(1, view.ordersLeft);
      var share = scarcity > 1.2 ? 0.55 : scarcity > 0.7 ? 0.72 : 0.85;
      if (density >= 4) share = Math.min(share, 0.6);
      return clampBid(view, view.cost + Math.max(1, Math.round(room * share)));
    }
  };

  // Zufall-fix: seeded pseudo-random margin, fixed for a given duel seed.
  var zufall = {
    id: 'zufall-fix', name: 'Zufall-fix', color: '#b388ff',
    tagline: 'Seeded pseudo-random margin. Chaotic, but replayable.',
    bid: function (view) {
      var room = view.ceiling - view.cost;
      if (room < 2) return null;
      var rng = E.makeRng(view.duelSeed + ':' + view.playing + ':' + view.orderIndex + ':' + view.seat);
      if (rng() < 0.12) return null;
      return clampBid(view, view.cost + 1 + Math.floor(rng() * room));
    }
  };

  // Sniper: only fires when profit per capacity unit is rich.
  var sniper = {
    id: 'sniper', name: 'Sniper', color: '#8ee63a',
    tagline: 'Passes unless margin per unit is at least 2 points.',
    bid: function (view) {
      var room = view.ceiling - view.cost;
      if (room / view.size < 2) return null;
      return clampBid(view, view.cost + Math.ceil(room * 0.55));
    }
  };

  var BOTS = [sprint, marge, taktikV1, taktikV2, zufall, sniper];
  function botById(id) {
    for (var i = 0; i < BOTS.length; i++) if (BOTS[i].id === id) return BOTS[i];
    return BOTS[0];
  }

  window.BotArenaBots = { BOTS: BOTS, botById: botById, clampBid: clampBid };
})();
