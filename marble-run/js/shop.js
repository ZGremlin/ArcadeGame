// The shop: coins earned by playing buy extra pieces for a level.
// Every level can be beaten with the pieces it comes with, so nothing here is ever needed.
// Coins only come from playing. To change what a piece costs, change PRICES.
(function (root) {
  'use strict';
  var MR = root.MR;
  // Track is cheap. Launchers cost more, as a single cannon can save several pieces.
  var PRICES = {
    ramp: 30, straight: 30, curve: 40, loop: 50, funnel: 60, jump: 90,
    spring: 120, flipper: 120, glove: 120, cannon: 250, sling: 250, revolver: 250,
    pinwheel: 150, seesaw: 60, bucket: 60, ferris: 80, fan: 80
  };
  var GIFT = 100, STAR = 50, CUP_LEAST = 5, CUP_MOST = 100, MOST = 9;   // MOST: extras of one kind in one level

  MR.shop = {
    kinds: Object.keys(PRICES), most: MOST, star: STAR,
    // Each extra of the same kind costs half as much again as the first one did.
    price: function (type, have) { return Math.round(PRICES[type] * (1 + 0.5 * (have || 0)) / 5) * 5; },
    // What a scored run pays: a coin for every 100 points that reach the cup, and more for each new star.
    earned: function (ending, score, starsBefore, starsNow) {
      if (ending !== 'cup') return 0;
      return Math.max(CUP_LEAST, Math.min(CUP_MOST, Math.round(score / 100))) + STAR * Math.max(0, starsNow - starsBefore);
    },
    // The first time: a small gift, and pay for every star already won.
    opening: function (stars) { return GIFT + STAR * stars; }
  };

  // The shop's own page: what is for sale, and what this level already has.
  // at: { panel, coins(), spend(n), level(), bought() }. The level's extras are kept in level.extra.
  MR.ShopPage = function (at) {
    var rows = {}, cart = {}, el = {};
    function make(tag, name, into, text) { var e = document.createElement(tag); e.className = name; if (text) e.textContent = text; into.appendChild(e); return e; }
    var card = make('div', 'card', at.panel);
    el.top = make('div', 'top', card); el.title = make('h2', '', el.top); el.coins = make('span', 'coins', el.top);
    el.close = make('button', 'close', el.top, 'Done'); el.close.type = 'button';
    el.grid = make('div', 'goods', card);
    make('p', '', card, 'Pieces you buy stay yours in this level. Earn coins by reaching the cup, and ' + STAR + ' for each new star.');
    MR.shop.kinds.forEach(function (t) {
      var r = rows[t] = {}, box = make('div', 'good', el.grid), line;
      box.appendChild(MR.pieceIcon(t, 80, 46));
      r.name = make('span', 'name', box, MR.pieceTypes[t].label); r.have = make('span', 'have', box);
      line = make('span', 'buy', box);
      r.back = make('button', 'back', line, 'Undo'); r.buy = make('button', 'pay', line);
      r.back.type = r.buy.type = 'button'; r.back.title = 'Put it back for a full refund';
      // A tap anywhere on the item buys it, for thumbs on a phone. Only its Undo button does something else.
      box.addEventListener('click', function (e) { trade(t, r.back.contains(e.target) ? -1 : 1); });
    });
    function trade(t, n) {
      var extra = at.level().extra, have = extra[t] || 0, cost = MR.shop.price(t, n > 0 ? have : have - 1);
      if (n > 0 ? cost > at.coins() || have >= MOST : !cart[t]) return;
      extra[t] = have + n; cart[t] = (cart[t] || 0) + n;
      at.spend(n * cost); at.bought(); show();
    }
    function show() {
      var level = at.level(), coins = at.coins();
      el.title.textContent = 'Shop for ' + level.name; el.coins.innerHTML = MR.coin + coins.toLocaleString('en-US');
      MR.shop.kinds.forEach(function (t) {
        var r = rows[t], extra = level.extra[t] || 0, cost = MR.shop.price(t, extra), all = MR.supply(level, t), label = MR.pieceTypes[t].label;
        r.have.textContent = all ? 'you have ' + all : '';
        r.buy.innerHTML = extra >= MOST ? 'Full' : MR.coin + cost;
        r.buy.disabled = extra >= MOST || cost > coins;
        r.buy.setAttribute('aria-label', extra >= MOST ? label + ': no more fit' : 'Buy ' + label + ' for ' + cost + ' coins');
        r.back.hidden = !cart[t]; r.back.setAttribute('aria-label', 'Undo buying ' + label);
      });
    }
    this.done = el.close;
    this.open = function () { cart = {}; show(); at.panel.hidden = false; el.close.focus({ preventScroll: true }); };
    this.close = function () { at.panel.hidden = true; };
  };
  MR.coin = '<svg class="coin" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13"/><circle class="rim" cx="16" cy="16" r="7.5"/></svg>';
})(typeof window !== 'undefined' ? window : globalThis);
