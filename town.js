// The town: an isometric ink drawing of the businesses owned, made from the save. No game rules here.
// How it is drawn, and the checks for changing it, are in the isometric-line-town skill.
(function (root) {
  // ---- 2:1 projection: grid (x, y) on the ground, z up. One tile is 64 wide and 32 tall; one unit of height is 32. ----
  var HW = 32, HH = 16, Z = 32, out = [];
  function P(x, y, z) { return [(x - y) * HW, (x + y) * HH - (z || 0) * Z]; }
  function pts(a) { return a.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
  function poly(a, cls) { out.push('<polygon class="' + cls + '" points="' + pts(a) + '"/>'); }
  function line(a, cls) { out.push('<polyline class="' + (cls || 'l') + '" points="' + pts(a) + '"/>'); }
  function dot(p, r, cls) { out.push('<circle class="' + (cls || 'l') + '" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + r + '"/>'); }
  // A box seen from the front corner: left face (y = y1), right face (x = x1, tinted) and top.
  // Returns one function per face that maps (u, v), each 0 to 1, onto it, for doors, windows and signs.
  function box(x0, y0, x1, y1, z0, z1, cls) {
    cls = cls ? ' ' + cls : '';
    poly([P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)], 'f' + cls);
    poly([P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), P(x1, y0, z0)], 'f f2' + cls);
    poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], 'f' + cls);
    return {
      L: function (u, v) { return P(x0 + (x1 - x0) * u, y1, z0 + (z1 - z0) * v); },
      R: function (u, v) { return P(x1, y1 - (y1 - y0) * u, z0 + (z1 - z0) * v); },
    };
  }
  function rect(face, u0, v0, u1, v1, cls) { poly([face(u0, v0), face(u1, v0), face(u1, v1), face(u0, v1)], cls || 'w'); }
  // A circle on the ground is an ellipse twice as wide as it is tall.
  function tube(cx, cy, r, z0, z1, cls) {
    var a = P(cx, cy, z0), b = P(cx, cy, z1), rx = r * HW * 1.414, ry = rx / 2;
    out.push('<path class="' + (cls || 'f') + '" d="M' + (a[0] - rx).toFixed(1) + ' ' + b[1].toFixed(1) + 'V' + a[1].toFixed(1) + 'A' + rx.toFixed(1) + ' ' + ry.toFixed(1) + ' 0 0 0 ' +
      (a[0] + rx).toFixed(1) + ' ' + a[1].toFixed(1) + 'V' + b[1].toFixed(1) + 'Z"/>');
    out.push('<ellipse class="' + (cls || 'f') + '" cx="' + b[0].toFixed(1) + '" cy="' + b[1].toFixed(1) + '" rx="' + rx.toFixed(1) + '" ry="' + ry.toFixed(1) + '"/>');
  }
  function cone(cx, cy, r, z0, z1) {
    var a = P(cx, cy, z0), b = P(cx, cy, z1), rx = r * HW * 1.414, ry = rx / 2;
    out.push('<path class="f" d="M' + (a[0] - rx).toFixed(1) + ' ' + a[1].toFixed(1) + 'A' + rx.toFixed(1) + ' ' + ry.toFixed(1) + ' 0 0 0 ' + (a[0] + rx).toFixed(1) + ' ' + a[1].toFixed(1) +
      'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1) + 'Z"/>');
  }
  // A roof with its ridge running along x (the gable faces right) or along y (the gable faces left).
  function roof(x0, y0, x1, y1, z, rise, alongY) {
    var xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
    if (alongY) {
      poly([P(x1, y0, z), P(x1, y1, z), P(xm, y1, z + rise), P(xm, y0, z + rise)], 'f f2');
      poly([P(x0, y1, z), P(x1, y1, z), P(xm, y1, z + rise)], 'f');
    } else {
      poly([P(x0, y1, z), P(x1, y1, z), P(x1, ym, z + rise), P(x0, ym, z + rise)], 'f');
      poly([P(x1, y0, z), P(x1, y1, z), P(x1, ym, z + rise)], 'f f2');
    }
  }
  // The same lot always gets the same small differences.
  function rnd(n) { var t = Math.sin(n * 127.1 + 311.7) * 43758.5453; return t - Math.floor(t); }

  // ---- one drawing for each business; (x, y) is the back corner of its lot, v is 0 to 1 and differs per lot ----
  var DRAW = {
    papers: function (x, y, v) {
      var b = box(x + 0.3, y + 0.3, x + 0.74, y + 0.74, 0, 0.46);
      rect(b.L, 0.14, 0.42, 0.86, 0.84);
      line([b.L(0.14, 0.42), b.L(0.86, 0.42)]);
      box(x + 0.22, y + 0.22, x + 0.82, y + 0.82, 0.46, 0.52);
      box(x + 0.1, y + 0.74, x + 0.24, y + 0.88, 0, 0.06 + 0.08 * v); // the day's papers
    },
    carwash: function (x, y, v) {
      var b = box(x + 0.12, y + 0.22, x + 0.88, y + 0.8, 0, 0.42);
      rect(b.R, 0.16, 0, 0.84, 0.78);
      [0.33, 0.5, 0.67].forEach(function (u) { line([b.R(u, 0.08), b.R(u, 0.78)], 'h'); });
      rect(b.L, 0.1, 0.5, 0.9, 0.82, 'l');
      dot(P(x + 0.5, y + 0.5, 0.62 + 0.1 * v), 3.2); dot(P(x + 0.66, y + 0.44, 0.78), 2.2); dot(P(x + 0.4, y + 0.6, 0.86), 1.6);
    },
    cart: function (x, y, v) {
      var cx = x + 0.5, cy = y + 0.52, b = box(x + 0.32, y + 0.4, x + 0.68, y + 0.64, 0.12, 0.38);
      dot(b.L(0.2, -0.22), 3.6, 'f'); dot(b.L(0.82, -0.22), 3.6, 'f');
      rect(b.L, 0.1, 0.3, 0.9, 0.8, 'l');
      line([P(cx, cy, 0.38), P(cx, cy, 0.9)]);
      cone(cx, cy, 0.36, 0.66, 0.92);
      [-0.36, -0.12, 0.12, 0.36].forEach(function (d) { line([P(cx, cy, 0.92), [P(cx, cy, 0.66)[0] + d * HW * 1.414, P(cx, cy, 0.66)[1] + (0.36 - Math.abs(d)) * 12]], 'h'); });
      if (v > 0.5) box(x + 0.74, y + 0.7, x + 0.86, y + 0.82, 0, 0.12); // a crate
    },
    laundry: function (x, y, v) {
      var b = box(x + 0.14, y + 0.14, x + 0.86, y + 0.86, 0, 0.6);
      rect(b.L, 0.05, 0.72, 0.95, 0.92, 'l');
      rect(b.L, 0.08, 0, 0.26, 0.6);
      [0.42, 0.62, 0.82].forEach(function (u) { dot(b.L(u, 0.36), 4.4, 'w'); dot(b.L(u, 0.36), 2, 'h'); });
      rect(b.R, 0.2, 0.3, 0.8, 0.64);
      box(x + 0.3 + 0.2 * v, y + 0.3, x + 0.42 + 0.2 * v, y + 0.42, 0.6, 0.68); // a vent
    },
    shop: function (x, y, v) {
      var x0 = x + 0.12, x1 = x + 0.88, y1 = y + 0.84, b = box(x0, y + 0.12, x1, y1, 0, 0.64);
      rect(b.L, 0.1, 0, 0.3, 0.52); rect(b.L, 0.4, 0.18, 0.9, 0.52, 'w lit');
      rect(b.R, 0.15, 0.2, 0.85, 0.52);
      poly([P(x0, y1, 0.46), P(x1, y1, 0.46), P(x1, y1 + 0.2, 0.36), P(x0, y1 + 0.2, 0.36)], 'f'); // the awning
      for (var i = 1; i < 6; i++) line([P(x0 + (x1 - x0) * i / 6, y1, 0.46), P(x0 + (x1 - x0) * i / 6, y1 + 0.2, 0.36)], 'h');
      rect(b.L, 0.2 + 0.2 * v, 0.72, 0.6 + 0.2 * v, 0.92, 'l');
    },
    garage: function (x, y, v) {
      var x0 = x + 0.1, x1 = x + 0.9, y0 = y + 0.2, y1 = y + 0.82, b = box(x0, y0, x1, y1, 0, 0.44);
      rect(b.L, 0.1, 0, 0.6, 0.78);
      [0.2, 0.39, 0.58].forEach(function (t) { line([b.L(0.1, t), b.L(0.6, t)], 'h'); });
      rect(b.L, 0.7, 0, 0.88, 0.62);
      roof(x0, y0, x1, y1, 0.44, 0.22);
      tube(x + 0.2 + 0.1 * v, y + 0.92, 0.07, 0, 0.12); // a stack of tyres
    },
    flats: function (x, y, v, lvl) {
      var h = 1.1 + 0.25 * Math.floor(v * 3) + 0.3 * lvl, floors = Math.round(h / 0.27), b = box(x + 0.18, y + 0.18, x + 0.82, y + 0.82, 0, h);
      for (var f = 0; f < floors; f++) {
        var v0 = (f + 0.3) / floors, v1 = (f + 0.75) / floors;
        [0.12, 0.42, 0.72].forEach(function (u, c) {
          rect(b.L, u, v0, u + 0.18, v1, rnd(v * 50 + f * 7 + c) > 0.55 ? 'w lit' : 'w'); rect(b.R, u, v0, u + 0.18, v1, rnd(v * 90 + f * 5 + c) > 0.6 ? 'w lit' : 'w');
        });
      }
      tube(x + 0.62, y + 0.4, 0.09, h, h + 0.16);
      box(x + 0.26, y + 0.5, x + 0.44, y + 0.68, h, h + 0.1);
    },
    studio: function (x, y, v, lvl) {
      var h = 0.9 + 0.2 * Math.floor(v * 2) + 0.3 * lvl, b = box(x + 0.15, y + 0.15, x + 0.85, y + 0.85, 0, h), bands = Math.round(h / 0.2);
      for (var i = 1; i < bands; i++) { line([b.L(0, i / bands), b.L(1, i / bands)], 'h'); line([b.R(0, i / bands), b.R(1, i / bands)], 'h'); }
      [0.25, 0.5, 0.75].forEach(function (u) { line([b.L(u, 1 / bands), b.L(u, 1)], 'h'); line([b.R(u, 1 / bands), b.R(u, 1)], 'h'); });
      rect(b.L, 0.36, 0, 0.64, 0.8 / bands);
      line([P(x + 0.5, y + 0.5, h), P(x + 0.5, y + 0.5, h + 0.4)]); dot(P(x + 0.5, y + 0.5, h + 0.4), 1.8, 'f');
    },
    ships: function (x, y, v) {
      var b = box(x + 0.08, y + 0.36, x + 0.86, y + 0.64, 0, 0.14);
      poly([P(x + 0.86, y + 0.36, 0.14), P(x + 0.99, y + 0.5, 0.14), P(x + 0.86, y + 0.64, 0.14)], 'f'); // the bow
      poly([P(x + 0.86, y + 0.64, 0.14), P(x + 0.99, y + 0.5, 0.14), P(x + 0.86, y + 0.64, 0)], 'f f2');
      line([b.L(0, 0.5), b.L(1, 0.5)], 'h');
      box(x + 0.12, y + 0.4, x + 0.28, y + 0.6, 0.14, 0.4); // the bridge
      tube(x + 0.2, y + 0.5, 0.035, 0.4, 0.54);
      for (var i = 0; i < 3; i++) box(x + 0.34 + i * 0.16, y + 0.41, x + 0.48 + i * 0.16, y + 0.59, 0.14, 0.24 + (rnd(v * 97 + i) > 0.5 ? 0.1 : 0));
    },
    bank: function (x, y) {
      var x0 = x + 0.16, x1 = x + 0.84, y0 = y + 0.16, y1 = y + 0.84;
      box(x + 0.08, y + 0.08, x + 0.92, y + 0.92, 0, 0.07);
      var b = box(x0, y0, x1, y1, 0.07, 0.66);
      [0.1, 0.3, 0.7, 0.9].forEach(function (u) { rect(b.L, u - 0.045, 0, u + 0.045, 0.9, 'f'); });
      rect(b.L, 0.4, 0, 0.6, 0.6);
      line([b.L(0, 0.9), b.L(1, 0.9)]);
      [0.25, 0.5, 0.75].forEach(function (u) { rect(b.R, u - 0.07, 0.3, u + 0.07, 0.7); });
      roof(x0, y0, x1, y1, 0.66, 0.24, true);
    },
    chips: function (x, y, v) {
      var x0 = x + 0.08, x1 = x + 0.92, y0 = y + 0.16, y1 = y + 0.86, z = 0.4, r = 0.14, b = box(x0, y0, x1, y1, 0, z);
      rect(b.L, 0.05, 0.36, 0.95, 0.66);
      [0.25, 0.5, 0.75].forEach(function (u) { line([b.L(u, 0.36), b.L(u, 0.66)], 'h'); });
      rect(b.R, 0.35, 0, 0.65, 0.6);
      tube(x + 0.2, y + 0.3, 0.06, z, z + 0.5 + 0.15 * v);
      var top = P(x + 0.2, y + 0.3, z + 0.56 + 0.15 * v);
      [0, 1, 2].forEach(function (i) { out.push('<circle class="smoke" style="animation-delay:' + (-i * 1.3 - v * 3).toFixed(1) + 's" cx="' + top[0].toFixed(1) + '" cy="' + top[1].toFixed(1) + '" r="3"/>'); });
      for (var i = 0; i < 3; i++) { // a sawtooth roof: glass on the upright side
        var xa = x0 + (x1 - x0) * i / 3, xb = x0 + (x1 - x0) * (i + 1) / 3;
        poly([P(xa, y0, z), P(xb, y0, z + r), P(xb, y1, z + r), P(xa, y1, z)], 'f');
        poly([P(xa, y1, z), P(xb, y1, z), P(xb, y1, z + r)], 'f');
        poly([P(xb, y0, z), P(xb, y1, z), P(xb, y1, z + r), P(xb, y0, z + r)], 'w');
      }
    },
    rockets: function (x, y, v) {
      box(x + 0.08, y + 0.08, x + 0.92, y + 0.92, 0, 0.06);
      var t = box(x + 0.18, y + 0.3, x + 0.3, y + 0.42, 0.06, 1.2), cx = x + 0.6, cy = y + 0.56;
      for (var i = 0; i < 5; i++) line([t.L(0, i / 5), t.L(1, (i + 1) / 5), t.L(0, (i + 1) / 5)], 'h');
      line([P(x + 0.3, y + 0.42, 0.9), P(cx, cy, 0.8)]);
      poly([P(cx, cy + 0.08, 0.36), P(cx, cy + 0.22, 0.12), P(cx, cy + 0.08, 0.12)], 'f');
      poly([P(cx + 0.08, cy, 0.36), P(cx + 0.22, cy, 0.12), P(cx + 0.08, cy, 0.12)], 'f f2');
      tube(cx, cy, 0.085, 0.12, 0.92 + 0.1 * v);
      cone(cx, cy, 0.085, 0.92 + 0.1 * v, 1.2 + 0.1 * v);
      dot(P(cx, cy, 0.7), 2.4, 'w');
    },
  };
  function tree(x, y, v) {
    line([P(x, y, 0), P(x, y, 0.22)]);
    dot(P(x, y, 0.34 + 0.06 * v), 6 + 2.5 * v, 'f');
    dot(P(x + 0.07, y, 0.44 + 0.06 * v), 3.5, 'f');
  }

  // A small vehicle: the collector's car is dark, the delivery van is paper.
  function car(x, y, dark) {
    var b = box(x, y, x + 0.5, y + 0.24, 0.05, 0.18, dark ? 'dk' : '');
    box(x + 0.1, y + 0.02, x + 0.36, y + 0.22, 0.18, 0.29, dark ? 'dk' : '');
    dot(b.L(0.2, -0.2), 2.6, 'f'); dot(b.L(0.8, -0.2), 2.6, 'f');
  }
  function van(x, y) {
    var b = box(x, y, x + 0.5, y + 0.26, 0.06, 0.34);
    box(x + 0.5, y + 0.02, x + 0.66, y + 0.24, 0.06, 0.24);
    line([b.L(0.1, 0.5), b.L(0.9, 0.5)], 'h');
    dot(b.L(0.2, -0.16), 2.6, 'f'); dot(b.L(1.1, -0.16), 2.6, 'f');
  }
  // The shark's man, in the red of what you owe.
  function man(x, y) {
    line([P(x, y, 0), P(x, y, 0.3)], 'signl');
    line([P(x - 0.06, y + 0.06, 0.2), P(x, y, 0.26), P(x + 0.06, y - 0.06, 0.2)], 'signl');
    dot(P(x, y, 0.37), 2.8, 'sign');
  }

  // What the bank left behind when a mortgage ran out: a shell with its door and windows boarded over.
  function boarded(x, y) {
    var b = box(x + 0.2, y + 0.2, x + 0.8, y + 0.8, 0, 0.42);
    rect(b.L, 0.3, 0, 0.7, 0.72);
    line([b.L(0.24, 0.08), b.L(0.76, 0.64)], 'signl'); line([b.L(0.24, 0.64), b.L(0.76, 0.08)], 'signl');
    rect(b.R, 0.25, 0.3, 0.75, 0.7);
    line([b.R(0.18, 0.4), b.R(0.82, 0.48)], 'signl'); line([b.R(0.18, 0.6), b.R(0.82, 0.54)], 'signl');
  }
  // Someone you lent to, on their own plot past the edge of town. One who has not paid gets a red cross on the door.
  function house(x, y, kind, bad) {
    poly([P(x - 0.08, y - 0.08), P(x + 0.78, y - 0.08), P(x + 0.78, y + 0.78), P(x - 0.08, y + 0.78)], 'lot');
    var h = kind === 'safe' ? 0.4 : kind === 'fair' ? 0.5 : 0.32, b = box(x + 0.1, y + 0.1, x + 0.6, y + 0.6, 0, h);
    rect(b.L, 0.14, 0, 0.42, 0.62 * 0.4 / h); rect(b.L, 0.56, 0.3, 0.86, 0.7, bad ? 'w' : 'w lit');
    rect(b.R, 0.3, 0.3, 0.7, 0.7);
    if (kind === 'wild') { line([P(x + 0.35, y + 0.35, h), P(x + 0.35, y + 0.35, h + 0.3)]); dot(P(x + 0.35, y + 0.35, h + 0.36), 3, 'f'); } // a flat roof and a sign on a pole
    else roof(x + 0.1, y + 0.1, x + 0.6, y + 0.6, h, 0.2, kind === 'fair');
    if (bad) { line([b.L(0.1, 0.05), b.L(0.46, 0.62 * 0.4 / h)], 'signl'); line([b.L(0.1, 0.62 * 0.4 / h), b.L(0.46, 0.05)], 'signl'); }
  }
  // One for each venture sold, its shape set by the terms it was run on.
  function monument(x, y, id) {
    box(x, y, x + 0.3, y + 0.3, 0, 0.1);
    var cx = x + 0.15, cy = y + 0.15;
    if (id === 'hardmoney') { tube(cx, cy, 0.045, 0.1, 0.4); dot(P(cx, cy, 0.52), 4.2, 'f'); } // a column with a coin on it
    else if (id === 'nocredit') { box(x + 0.03, y + 0.1, x + 0.09, y + 0.2, 0.1, 0.44); box(x + 0.21, y + 0.1, x + 0.27, y + 0.2, 0.1, 0.44); box(x + 0.01, y + 0.09, x + 0.29, y + 0.21, 0.44, 0.52); } // an arch
    else if (id === 'hounded') { line([P(cx, cy, 0.1), P(cx, cy, 0.38)]); line([P(cx - 0.07, cy + 0.07, 0.24), P(cx, cy, 0.32), P(cx + 0.07, cy - 0.07, 0.24)]); dot(P(cx, cy, 0.45), 2.8, 'f'); } // a figure
    else if (id === 'handson') { box(x + 0.06, y + 0.08, x + 0.24, y + 0.22, 0.1, 0.26); line([P(cx, cy, 0.26), P(cx, cy, 0.5)]); box(cx - 0.07, cy - 0.03, cx + 0.07, cy + 0.03, 0.5, 0.57); } // an anvil and a hammer
    else { tube(cx, cy, 0.04, 0.1, 0.5); cone(cx, cy, 0.04, 0.5, 0.66); } // an obelisk
  }

  // ---- the plan: twelve blocks of 3 x 2 lots, three across and four deep, with roads between ----
  var SIZE = 13, PER = 5, K = 0.8, VAN_SECS = 28;
  function shown(have) { return Math.min(6, Math.ceil(have / PER)); }
  function level(have) { return Math.min(4, Math.floor(have / 50)); }
  function corner(k) { return [1 + (k % 3) * 4, 1 + Math.floor(k / 3) * 3]; }
  // o.sel: the business picked; o.fresh[id]: the first lot that was just built on; o.car: a business id, or '' for the
  // town gate, or null; o.man: a business id or null; o.t: seconds, so the van resumes where it was.
  function draw(G, s, o) {
    out = [];
    var things = [], centers = {};
    poly([P(0, 0), P(SIZE, 0), P(SIZE, SIZE), P(0, SIZE)], 'ground');
    [0, 3, 6, 9, 12].forEach(function (y) { line([P(0.3, y + 0.5), P(SIZE - 0.3, y + 0.5)], 'road'); });
    [0, 4, 8, 12].forEach(function (x) { line([P(x + 0.5, 0.3), P(x + 0.5, SIZE - 0.3)], 'road'); });
    var head = out; // the ground is drawn first, the rest in order of depth
    function thing(x, y, fn) { things.push({ x: x, y: y, fn: fn }); }
    var total = 0;
    G.BUSINESSES.forEach(function (b, k) {
      var have = G.owned(s, b.id), n = shown(have), lvl = level(have), c = corner(k);
      total += have;
      centers[b.id] = P(c[0] + 1.5, c[1] + 1, 0.3);
      if (o.sel === b.id) thing(c[0] - 0.5, c[1] - 0.5, function () { // an ink line round the picked block
        poly([P(c[0] - 0.08, c[1] - 0.08), P(c[0] + 3.08, c[1] - 0.08), P(c[0] + 3.08, c[1] + 2.08), P(c[0] - 0.08, c[1] + 2.08)], 'selbox');
      });
      for (var i = 0; i < 6; i++) (function (i) {
        var x = c[0] + i % 3, y = c[1] + Math.floor(i / 3), seed = rnd(k * 31 + i * 7 + 1);
        thing(x, y, function () {
          var sea = b.id === 'ships' && have > 0;
          out.push('<g data-b="' + b.id + '">');
          poly([P(x + 0.04, y + 0.04), P(x + 0.96, y + 0.04), P(x + 0.96, y + 0.96), P(x + 0.04, y + 0.96)], (sea ? 'sea' : have ? 'lot' : 'lot none') + (o.sel === b.id ? ' sel' : ''));
          if (sea) [0.25, 0.75].forEach(function (d) { line([P(x + 0.15, y + d), P(x + 0.3, y + d - 0.04), P(x + 0.45, y + d)], 'h'); });
          if (i < n) {
            var isNew = o.fresh && o.fresh[b.id] !== undefined && i >= o.fresh[b.id];
            out.push('<g class="' + (isNew ? 'rise' : b.id === 'ships' ? 'bob' : '') + '" style="animation-delay:' + (isNew ? (i - o.fresh[b.id]) * 0.12 : -seed * 3).toFixed(2) + 's">');
            DRAW[b.id](x, y, seed, lvl);
            out.push('</g>');
          } else if (s.shut[b.id] && i < Math.min(6, Math.max(shown(s.shut[b.id]), n + 1))) boarded(x, y);
          if (i === 5 && s.mort[b.id]) { // a red board on the corner lot of a mortgaged business
            line([P(x + 0.92, y + 0.98, 0), P(x + 0.92, y + 0.98, 0.5)], 'signl');
            poly([P(x + 0.62, y + 0.98, 0.5), P(x + 0.98, y + 0.98, 0.5), P(x + 0.98, y + 0.98, 0.28), P(x + 0.62, y + 0.98, 0.28)], 'sign');
            line([P(x + 0.68, y + 0.98, 0.42), P(x + 0.92, y + 0.98, 0.42)], 'signl'); line([P(x + 0.68, y + 0.98, 0.35), P(x + 0.84, y + 0.98, 0.35)], 'signl');
          }
          out.push('</g>');
        });
      }(i));
      // on the road in front of the block: the collector's car while his wager on it runs, the shark's man while he takes his cut
      if (o.car === b.id) thing(c[0] + 0.7, c[1] + 2.3, function () { car(c[0] + 0.7, c[1] + 2.3, true); });
      if (o.man === b.id) thing(c[0] + 2.3, c[1] + 2.45, function () { man(c[0] + 2.3, c[1] + 2.45); });
    });
    if (o.car === '') thing(5.3, 12.35, function () { car(5.3, 12.35, true); });
    if (total >= 10) thing(0.4, 6.37, function () { // a delivery van along the middle road, once there is something to deliver
      out.push('<g class="van" style="animation-delay:' + (-((o.t || 0) % VAN_SECS)).toFixed(1) + 's">'); van(0.4, 6.37); out.push('</g>');
    });
    s.lent.forEach(function (l, i) { var y = 2.3 + i * 3.5; thing(13.2, y, function () { house(13.2, y, l.kind, l.bad); }); });
    s.past.forEach(function (id, i) { var x = 0.75 + i; thing(x, 12.62, function () { monument(x, 12.62, id); }); });
    for (var t = 0; t < 14; t++) (function (t) { // trees along the two back edges
      var edge = t % 2, at = 0.8 + Math.floor(t / 2) * 1.9, x = edge ? 0.25 : at, y = edge ? at : 0.25;
      thing(x, y, function () { tree(x, y, rnd(t + 50)); });
    }(t));
    // Back to front. Row first, then column: valid because nothing leaves its lot, and it lets the roads between rows carry traffic.
    things.sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (th) { th.fn(); });
    var W = SIZE * HW * 2 + 24, top = 96, H = SIZE * HH * 2 + top + 16;
    Object.keys(centers).forEach(function (id) { centers[id] = [(centers[id][0] + W / 2) * K, (centers[id][1] + top) * K]; });
    return { svg: '<svg xmlns="http://www.w3.org/2000/svg" width="' + W * K + '" height="' + H * K + '" viewBox="' + (-W / 2) + ' ' + (-top) + ' ' + W + ' ' + H + '">' + head.join('') + '</svg>',
      centers: centers, width: W * K, height: H * K };
  }
  root.Town = { draw: draw, shown: shown, level: level, HW: HW, HH: HH, VAN_SECS: VAN_SECS };
}(this));
