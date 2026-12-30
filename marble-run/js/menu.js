// The start menu, with its settings page and the question before a new game wipes an old one.
// at: { panel, press(button, action), saved() the level to continue or null, progress() is there anything to lose?,
//       newGame(), resume(), sandbox(), muted(), mute(off), color(c) }
(function (root) {
  'use strict';
  var MR = root.MR;

  // The run in the picture. It is a real one: the dotted line is where the marble goes.
  var PICTURE = MR.menuPicture = { pieces: [
    { id: 1, type: 'ball', x: 6, y: 2 },
    { id: 2, type: 'ramp', x: 3, y: 5, w: 6, h: 2, flip: false },
    { id: 3, type: 'pinwheel', x: 12, y: 8, flip: true },
    { id: 4, type: 'ramp', x: 16, y: 9, w: 6, h: 1, flip: true },
    { id: 5, type: 'funnel', x: 7, y: 12, spout: 'bend', flip: false },
    { id: 6, type: 'cup', x: 9, y: 18, shape: 'funnel', size: 3 }
  ] };
  var NAMES = ['Blue', 'Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Purple', 'Pink', 'Black', 'White'];

  MR.Menu = function (at) {
    var pages = {}, art = document.createElement('canvas'), on, off, swatches = [], any, dot;
    function make(tag, into, text, name) { var e = document.createElement(tag); if (tag === 'button') e.type = 'button'; if (text) e.textContent = text; if (name) e.className = name; into.appendChild(e); return e; }
    function button(into, text, action, name) { var b = make('button', into, text, name); at.press(b, action); return b; }
    function page(id) { return (pages[id] = make('div', at.panel, '', 'side')); }
    function show(id) { Object.keys(pages).forEach(function (k) { pages[k].hidden = k !== id; }); }
    art.width = 1920; art.height = 1290; at.panel.appendChild(art);

    // The menu itself
    var main = page('main'), go;
    if (MR.NAME) make('h1', main, MR.NAME);
    button(main, 'New Game', function () { if (at.progress()) show('sure'); else at.newGame(); });
    go = button(main, 'Continue Game', at.resume); var where = make('small', go);
    button(main, 'Sandbox Mode', at.sandbox);
    button(main, 'Settings', function () { show('settings'); });

    // Before a new game
    var sure = page('sure');
    make('h2', sure, 'Start a new game?');
    make('p', sure, 'Your stars, coins and everything you built in the levels will be cleared. Your sandbox stays.');
    button(sure, 'Keep my game', function () { show('main'); }, 'main');
    button(sure, 'Start over', at.newGame, 'risky');

    // Settings
    var set = page('settings'), row, list;
    make('h2', set, 'Settings');
    row = make('div', set, '', 'row'); make('span', row, 'Sound'); row = make('div', row, '', 'switch');
    on = button(row, 'On', function () { at.mute(false); }); off = button(row, 'Off', function () { at.mute(true); });
    on.setAttribute('aria-label', 'Sound on'); off.setAttribute('aria-label', 'Sound off');
    row = make('div', set, '', 'row'); make('span', row, 'Marble color');
    list = make('div', set, '', 'colors');
    MR.marbleColors.forEach(function (c, i) {
      var b = button(list, '', function () { pick(c); });
      b.setAttribute('aria-label', NAMES[i]); b.title = NAMES[i]; b.appendChild(marble(c)); swatches.push(b);
    });
    row = make('label', set, '', 'any'); dot = make('span', row); make('span', row, 'Any other color');
    any = make('input', row); any.type = 'color'; any.setAttribute('aria-label', 'Any other marble color');
    any.addEventListener('input', function () { pick(any.value.toLowerCase()); });
    button(set, 'Back', function () { show('main'); }, 'main');

    function marble(c) { // a picture of a marble this colour
      var s = document.createElement('canvas'), x = s.getContext('2d'), now = MR.marbleColor;
      s.width = s.height = 104; s.style.width = s.style.height = '52px';
      MR.setMarbleColor(c); x.setTransform(3.4, 0, 0, 3.4, 52, 52); MR.drawMarble(x, 0, 0, 0); MR.setMarbleColor(now);
      return s;
    }
    function pick(c) { at.color(c); refresh(); paint(); }
    function paint() { MR.titlePicture(art, PICTURE); }
    function refresh() {
      var c = MR.marbleColor, own = MR.marbleColors.indexOf(c) < 0;
      on.setAttribute('aria-pressed', String(!at.muted())); off.setAttribute('aria-pressed', String(at.muted()));
      swatches.forEach(function (b, i) { b.setAttribute('aria-pressed', String(MR.marbleColors[i] === c)); });
      any.value = c; any.parentNode.className = own ? 'any on' : 'any'; dot.textContent = '';
      if (own) dot.appendChild(marble(c));
      go.disabled = !at.saved(); where.textContent = at.saved() || '';
    }
    this.refresh = refresh;
    this.open = function () { refresh(); show('main'); paint(); at.panel.hidden = false; at.panel.focus({ preventScroll: true }); };
    this.close = function () { at.panel.hidden = true; };
    this.back = function () { show('main'); };
  };
})(typeof window !== 'undefined' ? window : globalThis);
