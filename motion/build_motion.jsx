#target aftereffects
// Ertis Devs — питч-ролик ИИ-репетитора 60 с, 1920×1080, 60 fps.
// Запуск: After Effects → File → Scripts → Run Script File… → этот файл.
// Скрипт создаёт новый проект, все композиции, ставит MAIN в очередь рендера
// и сохраняет Ertis_Devs_pitch.aep рядом с собой.
(function () {
  var FPS = 60, W = 1920, H = 1080;

  function hex(h) {
    return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255];
  }
  var C = {
    blue: hex("2140FF"), navy: hex("0A1033"), white: [1, 1, 1], lilac: hex("C9D3FF"),
    mid: hex("8EA0FF"), yellow: hex("FFD84D"), red: hex("FF5A5F"), deep: hex("1A33D6")
  };

  function hasFont(n) {
    try {
      if (app.fonts && app.fonts.getFontsByPostScriptName) return app.fonts.getFontsByPostScriptName(n).length > 0;
    } catch (e) {}
    return true;
  }
  function pickFont(list) {
    for (var i = 0; i < list.length; i++) if (hasFont(list[i])) return list[i];
    return list[list.length - 1];
  }
  var F_BLACK = pickFont(["InterTight-ExtraBold", "Inter-ExtraBold", "HelveticaNeue-Bold", "Arial-BoldMT"]);
  var F_SEMI = pickFont(["InterTight-SemiBold", "Inter-SemiBold", "HelveticaNeue-Medium", "ArialMT"]);
  var F_MONO = pickFont(["JetBrainsMono-Regular", "Menlo-Regular", "Courier"]);

  app.beginSuppressDialogs();
  app.newProject();
  var proj = app.project;
  var root = File($.fileName).parent;
  var bin = proj.items.addFolder("Ertis Devs pitch");

  function newComp(name, dur) {
    var c = proj.items.addComp(name, W, H, 1, dur, FPS);
    c.parentFolder = bin;
    c.motionBlur = true;
    c.shutterAngle = 180;
    c.shutterPhase = -90;
    try { c.motionBlurSamplesPerFrame = 16; c.motionBlurAdaptiveSampleLimit = 64; } catch (e) {}
    c.bgColor = C.blue;
    return c;
  }

  // ---------- ключи и сглаживание ----------
  function dims(p) {
    var t = p.propertyValueType;
    if (t == PropertyValueType.ThreeD) return 3;
    if (t == PropertyValueType.TwoD) return 2;
    return 1;
  }
  // inf = [влияние на выходе, влияние на входе]; [20,85] — быстрый старт, долгий мягкий финиш
  function kf(p, keys, inf) {
    inf = inf || [20, 85];
    var n = dims(p), i, d, idx = [];
    for (i = 0; i < keys.length; i++) p.setValueAtTime(keys[i][0], keys[i][1]);
    for (i = 0; i < keys.length; i++) idx.push(p.nearestKeyIndex(keys[i][0]));
    for (i = 0; i < idx.length; i++) {
      var ei = [], eo = [];
      for (d = 0; d < n; d++) { ei.push(new KeyframeEase(0, inf[1])); eo.push(new KeyframeEase(0, inf[0])); }
      p.setTemporalEaseAtKey(idx[i], ei, eo);
    }
  }
  function kfLin(p, keys) {
    for (var i = 0; i < keys.length; i++) p.setValueAtTime(keys[i][0], keys[i][1]);
    for (var k = 1; k <= p.numKeys; k++) p.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR);
  }
  function T(l, n) {
    var m = { pos: "ADBE Position", scale: "ADBE Scale", op: "ADBE Opacity", rot: "ADBE Rotate Z", anchor: "ADBE Anchor Point" };
    return l.property("ADBE Transform Group").property(m[n]);
  }
  function rise(l, t, dy, d) {
    dy = (dy == null) ? 80 : dy; d = d || 0.8;
    var p = T(l, "pos"), v = p.value;
    kf(p, [[t, [v[0], v[1] + dy]], [t + d, [v[0], v[1]]]], [15, 90]);
    kf(T(l, "op"), [[t, 0], [t + d * 0.45, 100]], [30, 60]);
  }
  function pop(l, t, d, over) {
    d = d || 0.6; over = over || 110;
    kf(T(l, "scale"), [[t, [0, 0, 100]], [t + d * 0.6, [over, over, 100]], [t + d, [100, 100, 100]]], [25, 75]);
  }
  function drawX(l, t, d) { d = d || 0.9; kf(T(l, "scale"), [[t, [0, 100, 100]], [t + d, [100, 100, 100]]], [25, 90]); }
  function drawY(l, t, d, over) {
    d = d || 0.9;
    if (over) kf(T(l, "scale"), [[t, [100, 0, 100]], [t + d * 0.65, [100, over, 100]], [t + d, [100, 100, 100]]], [25, 80]);
    else kf(T(l, "scale"), [[t, [100, 0, 100]], [t + d, [100, 100, 100]]], [25, 90]);
  }
  function exitUp(l, t, d) {
    d = d || 0.45;
    var p = T(l, "pos"), v = p.numKeys ? p.valueAtTime(t, true) : p.value;
    kf(p, [[t, v], [t + d, [v[0], v[1] - 60]]], [70, 10]);
    var o = T(l, "op");
    kf(o, [[t, o.numKeys ? o.valueAtTime(t, true) : 100], [t + d * 0.85, 0]], [60, 15]);
  }

  // ---------- шейпы ----------
  function shape(comp, name, pos) {
    var l = comp.layers.addShape();
    l.name = name; l.motionBlur = true;
    T(l, "pos").setValue(pos || [W / 2, H / 2]);
    return l;
  }
  function grp(l, name) {
    var g = l.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    if (name) g.name = name;
    return g;
  }
  function vecs(g) { return g.property("ADBE Vectors Group"); }
  function addRect(g, w, h, ox, oy, r) {
    var s = vecs(g).addProperty("ADBE Vector Shape - Rect");
    s.property("ADBE Vector Rect Size").setValue([w, h]);
    s.property("ADBE Vector Rect Position").setValue([ox || 0, oy || 0]);
    if (r) s.property("ADBE Vector Rect Roundness").setValue(r);
  }
  function addEllipse(g, d) {
    var s = vecs(g).addProperty("ADBE Vector Shape - Ellipse");
    s.property("ADBE Vector Ellipse Size").setValue([d, d]);
  }
  function addPath(g, pts, closed) {
    var s = vecs(g).addProperty("ADBE Vector Shape - Group");
    var sh = new Shape(); sh.vertices = pts; sh.closed = closed;
    s.property("ADBE Vector Shape").setValue(sh);
  }
  function addFill(g, col, op) {
    var f = vecs(g).addProperty("ADBE Vector Graphic - Fill");
    f.property("ADBE Vector Fill Color").setValue(col);
    if (op != null) f.property("ADBE Vector Fill Opacity").setValue(op);
    return f;
  }
  function addStroke(g, col, w, op) {
    var s = vecs(g).addProperty("ADBE Vector Graphic - Stroke");
    s.property("ADBE Vector Stroke Color").setValue(col);
    s.property("ADBE Vector Stroke Width").setValue(w);
    s.property("ADBE Vector Stroke Line Cap").setValue(2);
    s.property("ADBE Vector Stroke Line Join").setValue(2);
    if (op != null) s.property("ADBE Vector Stroke Opacity").setValue(op);
    return s;
  }
  function addTrim(g) { return vecs(g).addProperty("ADBE Vector Filter - Trim"); }

  // прямоугольник; anchor: "c" | "l" (левый край) | "b" (низ) | "lb"
  function rect(comp, name, w, h, col, pos, anchor, r) {
    var l = shape(comp, name, pos), g = grp(l, "rect");
    var ox = 0, oy = 0;
    if (anchor == "l" || anchor == "lb") ox = w / 2;
    if (anchor == "b" || anchor == "lb") oy = -h / 2;
    addRect(g, w, h, ox, oy, r || 0);
    addFill(g, col);
    return l;
  }
  function circle(comp, name, d, col, pos) {
    var l = shape(comp, name, pos), g = grp(l, "dot");
    addEllipse(g, d); addFill(g, col);
    return l;
  }
  function line(comp, name, x1, y1, x2, y2, col, w, op) {
    var l = shape(comp, name, [0, 0]), g = grp(l, "line");
    addPath(g, [[x1, y1], [x2, y2]], false);
    var tr = addTrim(g);
    addStroke(g, col, w, op);
    return { layer: l, trimEnd: l.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group").property("ADBE Vector Filter - Trim").property("ADBE Vector Trim End") };
  }

  // изометрический куб: s — длина ребра на экране
  function isoCube(comp, name, s, pos, cols, edge) {
    var l = shape(comp, name, pos), c = s * 0.866;
    var faces = [
      [[[0, -s], [c, -s / 2], [0, 0], [-c, -s / 2]], cols[0]],
      [[[-c, -s / 2], [0, 0], [0, s], [-c, s / 2]], cols[2]],
      [[[0, 0], [c, -s / 2], [c, s / 2], [0, s]], cols[1]]
    ];
    for (var i = 0; i < faces.length; i++) {
      var g = grp(l, "face" + i);
      addPath(g, faces[i][0], true);
      addFill(g, faces[i][1]);
      if (edge) addStroke(g, edge, 2.5);
    }
    return l;
  }
  function wireCube(comp, name, s, pos, col, w) {
    var l = shape(comp, name, pos), c = s * 0.866, g = grp(l, "wire");
    addPath(g, [[0, -s], [c, -s / 2], [c, s / 2], [0, s], [-c, s / 2], [-c, -s / 2]], true);
    addPath(g, [[-c, -s / 2], [0, 0], [c, -s / 2]], false);
    addPath(g, [[0, 0], [0, s]], false);
    addStroke(g, col, w);
    return l;
  }
  function dotGrid(comp, col, op, sp) {
    sp = sp || 48;
    var l = shape(comp, "dot grid", [-sp / 2, -sp / 2]), g = grp(l, "dots");
    addEllipse(g, 4); addFill(g, col);
    var r1 = vecs(g).addProperty("ADBE Vector Filter - Repeater");
    r1.property("ADBE Vector Repeater Copies").setValue(Math.ceil(W / sp) + 3);
    r1.property("ADBE Vector Repeater Transform").property("ADBE Vector Repeater Position").setValue([sp, 0]);
    var r2 = vecs(g).addProperty("ADBE Vector Filter - Repeater");
    r2.property("ADBE Vector Repeater Copies").setValue(Math.ceil(H / sp) + 3);
    r2.property("ADBE Vector Repeater Transform").property("ADBE Vector Repeater Position").setValue([0, sp]);
    T(l, "op").setValue(op);
    T(l, "pos").expression = "value + [(time*14) % " + sp + ", (time*9) % " + sp + "]";
    l.motionBlur = false;
    return l;
  }

  // ---------- текст ----------
  // o: s размер, f шрифт, c цвет, p позиция, j "l|c|r", tr трекинг,
  //    t старт появления (null — без анимации), dy, bl размытие, per задержка на символ, d длительность символа
  function txt(comp, str, o) {
    var l = comp.layers.addText(str);
    var sp = l.property("ADBE Text Properties").property("ADBE Text Document");
    var td = sp.value;
    try { td.resetCharStyle(); td.resetParagraphStyle(); } catch (e) {}
    td.font = o.f || F_BLACK;
    td.fontSize = o.s || 40;
    td.applyFill = true; td.fillColor = o.c || C.white;
    td.applyStroke = false;
    td.tracking = o.tr || 0;
    td.justification = (o.j == "c") ? ParagraphJustification.CENTER_JUSTIFY :
      ((o.j == "r") ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY);
    sp.setValue(td);
    T(l, "pos").setValue(o.p);
    l.motionBlur = true;
    l.name = str.length > 28 ? str.substr(0, 28) : str;
    if (o.t != null) reveal(l, o);
    return l;
  }
  // посимвольное появление через Expression Selector: у каждого символа своя кривая ease-out quart
  function reveal(l, o) {
    var dy = (o.dy == null) ? 70 : o.dy, bl = (o.bl == null) ? 10 : o.bl;
    var a = l.property("ADBE Text Properties").property("ADBE Text Animators").addProperty("ADBE Text Animator");
    a.name = "Reveal";
    if (dy) a.property("ADBE Text Animator Properties").addProperty("ADBE Text Position 3D").setValue([0, dy, 0]);
    a.property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity").setValue(0);
    if (bl) a.property("ADBE Text Animator Properties").addProperty("ADBE Text Blur").setValue([bl, bl]);
    var sel = a.property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
    sel.property("ADBE Text Expressible Amount").expression =
      "var t0=" + o.t + ", per=" + (o.per || 0.025) + ", d=" + (o.d || 0.75) + ";\n" +
      "var p=(time-t0-(textIndex-1)*per)/d; p=Math.min(Math.max(p,0),1); p=1-Math.pow(1-p,4);\n" +
      "var v=100*(1-p); [v,v,v]";
  }
  // счётчик: o.from, o.to, o.ct старт, o.cd длительность, o.dec знаков после точки, o.pre, o.suf
  function counter(comp, o) {
    var l = txt(comp, (o.pre || "") + String(o.to) + (o.suf || ""), o);
    l.property("ADBE Text Properties").property("ADBE Text Document").expression =
      "var t0=" + o.ct + ", d=" + o.cd + ", a=" + o.from + ", b=" + o.to + ", dec=" + (o.dec || 0) + ";\n" +
      "var p=Math.min(Math.max((time-t0)/d,0),1); p=1-Math.pow(1-p,4);\n" +
      "var s=(a+(b-a)*p).toFixed(dec);\n" +
      "if(dec==0) s=s.replace(/\\B(?=(\\d{3})+(?!\\d))/g,' ');\n" +
      "\"" + (o.pre || "") + "\"+s+\"" + (o.suf || "") + "\"";
    return l;
  }
  function parentAll(children, parent) {
    for (var i = 0; i < children.length; i++) children[i].parent = parent;
  }
  function fullBg(comp, col) { var l = rect(comp, "BG", W, H, col, [W / 2, H / 2], "c"); l.motionBlur = false; return l; }
  function kicker(comp, str, col) { return txt(comp, str, { s: 26, f: F_SEMI, c: col, p: [120, 190], tr: 120, t: 0.15, dy: 30, bl: 6, per: 0.018 }); }

  // =====================================================================
  // S1 — интро (6 с)
  // =====================================================================
  function s1(c) {
    var top = rect(c, "line top", 1760, 2, C.white, [80, 140], "l"); drawX(top, 0.1, 1.1);
    txt(c, "Ertis Devs", { s: 30, f: F_SEMI, p: [80, 108], t: 0.35, dy: 30, bl: 6, per: 0.02 });
    txt(c, "AI Hackathon 2026", { s: 30, f: F_SEMI, p: [667, 108], t: 0.45, dy: 30, bl: 6, per: 0.02 });
    txt(c, "AI for Education", { s: 30, f: F_SEMI, p: [1840, 108], j: "r", t: 0.55, dy: 30, bl: 6, per: 0.02 });

    txt(c, "Команда Ertis Devs представляет", { s: 42, f: F_SEMI, c: C.lilac, p: [80, 240], t: 0.8, dy: 40, per: 0.015 });
    txt(c, "ИИ-репетитор по четырём предметам", { s: 42, f: F_SEMI, c: C.lilac, p: [80, 296], t: 0.95, dy: 40, per: 0.015 });

    txt(c, "ERTIS DEVS", { s: 176, tr: -35, p: [70, 790], t: 1.15, dy: 150, bl: 18, per: 0.045, d: 0.9 });
    txt(c, "ИИ-РЕПЕТИТОР", { s: 176, tr: -35, c: C.yellow, p: [70, 940], t: 1.5, dy: 150, bl: 18, per: 0.035, d: 0.9 });

    var bot = rect(c, "line bottom", 1760, 2, C.white, [80, 975], "l"); drawX(bot, 1.6, 1.1);
    txt(c, "Находит ошибку", { s: 28, f: F_SEMI, p: [80, 1032], t: 2.0, dy: 30, bl: 6, per: 0.018 });
    txt(c, "Ведёт к решению", { s: 28, f: F_SEMI, p: [667, 1032], t: 2.1, dy: 30, bl: 6, per: 0.018 });
    txt(c, "Не называет ответ", { s: 28, f: F_SEMI, p: [1840, 1032], j: "r", t: 2.2, dy: 30, bl: 6, per: 0.018 });

    // лестница из кубов
    var s = 82, cc = s * 0.866, O = [1470, 500];
    function iso(i, d, h) { return [O[0] + (i - d) * cc, O[1] + (i + d) * s / 2 - h * s]; }
    var rig = c.layers.addNull(); rig.name = "stairs rig";
    T(rig, "anchor").setValue([0, 0, 0]); T(rig, "pos").setValue([0, 0]);
    var cubes = [], i, d, h;
    for (i = 0; i < 4; i++) for (d = 0; d < 2; d++) for (h = 0; h <= i; h++) cubes.push([i, d, h]);
    cubes.sort(function (a, b) { return (a[0] + a[1]) - (b[0] + b[1]) || a[2] - b[2]; });
    var made = [];
    for (var k = 0; k < cubes.length; k++) {
      var q = cubes[k];
      var L = isoCube(c, "cube " + q.join(""), s, iso(q[0], q[1], q[2]), [C.white, C.lilac, C.mid], C.blue);
      L.parent = rig;
      made.push(L);
    }
    for (k = 0; k < made.length; k++) rise(made[k], 0.7 + k * 0.05, -460, 0.85);
    var wc = wireCube(c, "yellow cube", s * 0.9, iso(3, 0.5, 4.9), C.yellow, 7);
    wc.parent = rig;
    pop(wc, 2.0, 0.7, 118);
    T(wc, "pos").expression = "value + [0, Math.sin(time*2.1)*10]";
    T(rig, "pos").expression = "value + [0, Math.sin(time*1.3)*7]";
  }

  // =====================================================================
  // S2 — что делает репетитор (11 с)
  // =====================================================================
  function s2(c) {
    kicker(c, "01 — МАТЕМАТИКА", C.yellow);
    txt(c, "Репетитор который", { s: 96, tr: -30, p: [120, 330], t: 0.3, dy: 100, bl: 14, per: 0.022 });
    txt(c, "не называет ответ", { s: 96, tr: -30, c: C.yellow, p: [120, 440], t: 0.55, dy: 100, bl: 14, per: 0.025 });
    var hl = rect(c, "highlight", 860, 10, C.yellow, [124, 470], "l"); drawX(hl, 1.2, 0.9);

    var card = rect(c, "student card", 640, 420, C.white, [440, 780], "c", 28);
    var kids = [];
    kids.push(txt(c, "МАТЕМАТИКА — ОТВЕТ УЧЕНИКА", { s: 24, f: F_SEMI, c: C.mid, tr: 120, p: [170, 640], t: 1.7, dy: 24, bl: 4, per: 0.015 }));
    kids.push(txt(c, "1/3 + 1/4 = ?", { s: 66, c: C.navy, tr: -20, p: [170, 735], t: 1.9, dy: 50, per: 0.03 }));
    kids.push(txt(c, "2/7", { s: 130, c: C.red, tr: -20, p: [170, 900], t: 2.3, dy: 80, per: 0.06, d: 0.8 }));
    kids.push(txt(c, "типичная ошибка", { s: 28, f: F_SEMI, c: C.red, p: [430, 885], t: 3.1, dy: 20, bl: 4, per: 0.015 }));
    var strike = line(c, "strike", 160, 860, 390, 840, C.red, 10);
    kids.push(strike.layer);
    kf(strike.trimEnd, [[2.9, 0], [3.3, 100]], [30, 80]);
    parentAll(kids, card);
    rise(card, 1.3, 120, 0.9);

    var jc = rect(c, "tutor card", 980, 490, C.navy, [1320, 785], "c", 28);
    var lines = [
      ["\"diagnosis\":", C.yellow],
      ["\"Сложил отдельно числители и знаменатели\"", C.white],
      ["\"hint_steps\": [", C.yellow],
      ["  1  Дроби складывают с одним знаменателем", C.white],
      ["  2  Найди число кратное и 3 и 4", C.white],
      ["  3  Приведи дроби и сложи числители ]", C.white],
      ["\"check_question\":", C.yellow],
      ["\"1/2 + 1/2 твоим способом — похоже на правду?\"", C.lilac]
    ];
    var tt = 3.8, ys = [640, 684, 742, 786, 830, 874, 932, 976], jk = [];
    for (var i = 0; i < lines.length; i++) {
      jk.push(txt(c, lines[i][0], { s: 27, f: F_MONO, c: lines[i][1], p: [868, ys[i]], t: tt, dy: 0, bl: 0, per: 0.014, d: 0.12 }));
      tt += lines[i][0].length * 0.014 * 0.55 + 0.08;
    }
    jk.push(txt(c, "ОТВЕТ НАШЕЙ МОДЕЛИ — JSON", { s: 22, f: F_SEMI, c: C.mid, tr: 120, p: [868, 590], t: 3.5, dy: 20, bl: 4, per: 0.012 }));
    parentAll(jk, jc);
    rise(jc, 3.0, 120, 0.9);

    var chip = rect(c, "leak chip", 560, 70, C.yellow, [1560, 175], "c", 35);
    var ct = txt(c, "ВЕРНЫЙ ОТВЕТ НЕ НАЗВАН", { s: 28, c: C.navy, j: "c", p: [1560, 185], tr: 40 });
    ct.parent = chip;
    pop(chip, 7.6, 0.6, 112);
  }

  // =====================================================================
  // Сцены предметов: карточка ученика + JSON-ответ модели (6,5 с)
  // =====================================================================
  function subjectScene(c, o) {
    if (o.bg) fullBg(c, o.bg);
    if (o.grid) dotGrid(c, C.lilac, 9, 48);
    kicker(c, o.kick, C.yellow);
    txt(c, o.h1, { s: 96, tr: -30, p: [120, 330], t: 0.2, dy: 100, bl: 14, per: 0.025 });
    txt(c, o.h2, { s: 96, tr: -30, c: C.yellow, p: [120, 440], t: 0.35, dy: 100, bl: 14, per: 0.02 });

    var card = rect(c, "student card", 640, 420, C.white, [440, 780], "c", 28);
    var kids = [];
    kids.push(txt(c, o.label, { s: 24, f: F_SEMI, c: C.mid, tr: 120, p: [170, 640], t: 1.0, dy: 24, bl: 4, per: 0.012 }));
    kids.push(txt(c, o.task, { s: o.taskS || 66, c: C.navy, tr: -20, p: [170, 725], t: 1.15, dy: 50, per: 0.025 }));
    kids.push(txt(c, o.sub, { s: 26, f: F_SEMI, c: C.mid, p: [172, 772], t: 1.3, dy: 20, bl: 4, per: 0.01 }));
    kids.push(txt(c, o.ans, { s: o.ansS || 120, c: C.red, tr: -20, p: [170, 900], t: 1.5, dy: 80, per: 0.04, d: 0.7 }));
    kids.push(txt(c, "типичная ошибка", { s: 26, f: F_SEMI, c: C.red, p: [172, 956], t: 2.2, dy: 20, bl: 4, per: 0.012 }));
    var strike = line(c, "strike", 160, 862, 160 + o.strikeW, 842, C.red, 10);
    kids.push(strike.layer);
    kf(strike.trimEnd, [[2.0, 0], [2.35, 100]], [30, 80]);
    parentAll(kids, card);
    rise(card, 0.7, 120, 0.85);

    var jc = rect(c, "tutor card", 980, 490, o.jc || C.navy, [1320, 785], "c", 28);
    var lines = [
      ["\"diagnosis\":", C.yellow], ["\"" + o.diag + "\"", C.white], ["\"hint_steps\": [", C.yellow],
      ["  1  " + o.h[0], C.white], ["  2  " + o.h[1], C.white], ["  3  " + o.h[2] + " ]", C.white],
      ["\"check_question\":", C.yellow], ["\"" + o.chk + "\"", C.lilac]
    ];
    var tt = 2.3, ys = [640, 684, 742, 786, 830, 874, 932, 976], jk = [];
    for (var i = 0; i < lines.length; i++) {
      jk.push(txt(c, lines[i][0], { s: 27, f: F_MONO, c: lines[i][1], p: [868, ys[i]], t: tt, dy: 0, bl: 0, per: 0.01, d: 0.1 }));
      tt += lines[i][0].length * 0.01 * 0.55 + 0.06;
    }
    jk.push(txt(c, "ОТВЕТ НАШЕЙ МОДЕЛИ — JSON", { s: 22, f: F_SEMI, c: C.mid, tr: 120, p: [868, 590], t: 2.1, dy: 20, bl: 4, per: 0.01 }));
    parentAll(jk, jc);
    rise(jc, 1.9, 120, 0.85);
  }
  function sPhys(c) {
    subjectScene(c, {
      bg: C.navy, grid: true, jc: C.deep, kick: "02 — ФИЗИКА", h1: "Физика", h2: "соединение резисторов",
      label: "ФИЗИКА — ОТВЕТ УЧЕНИКА", task: "R общ = ?", sub: "4 и 12 Ом параллельно + 6 Ом",
      ans: "22 Ом", strikeW: 360,
      diag: "Сложил все резисторы как последовательные",
      h: ["В параллели складывают обратные величины", "Найди сопротивление участка 4 и 12 Ом", "Прибавь 6 Ом — он стоит последовательно"],
      chk: "Может ли параллельный участок быть больше 4 Ом?"
    });
  }
  function sChem(c) {
    subjectScene(c, {
      kick: "03 — ХИМИЯ", h1: "Химия", h2: "массовая доля элемента",
      label: "ХИМИЯ — ОТВЕТ УЧЕНИКА", task: "ω(O) в CaCO3 = ?", taskS: 56, sub: "M = 100 г/моль — ответ в процентах",
      ans: "16%", strikeW: 250,
      diag: "Взял массу одного атома O — а их в формуле три",
      h: ["ω = n × Ar(O) / M(вещества)", "Посчитай атомы O с учётом индекса", "Умножь массу атома на их число"],
      chk: "Сколько атомов O в одной формуле CaCO3?"
    });
  }
  function sInf(c) {
    subjectScene(c, {
      bg: C.navy, grid: true, jc: C.deep, kick: "04 — ИНФОРМАТИКА", h1: "Информатика", h2: "дополнительный код",
      label: "ИНФОРМАТИКА — ОТВЕТ УЧЕНИКА", task: "−11 → 8 бит", sub: "записать в дополнительном коде",
      ans: "11110100", ansS: 92, strikeW: 470,
      diag: "Записал обратный код и не прибавил единицу",
      h: ["Запиши 11 в двоичной системе на 8 битах", "Инвертируй все биты", "Прибавь единицу — это и есть доп код"],
      chk: "Твой код плюс 11 в двоичной — выйдет ноль?"
    });
  }

  // =====================================================================
  // S4 — наш пайплайн (10 с), тёмный фон
  // =====================================================================
  function s4(c) {
    fullBg(c, C.navy);
    dotGrid(c, C.lilac, 9, 48);
    kicker(c, "05 — НАШ ПАЙПЛАЙН", C.yellow);
    txt(c, "Своё дообучение", { s: 92, tr: -30, p: [120, 320], t: 0.3, dy: 100, bl: 14, per: 0.025 });
    txt(c, "от Kaggle до Docker", { s: 92, tr: -30, c: C.lilac, p: [120, 425], t: 0.5, dy: 100, bl: 14, per: 0.025 });

    var X0 = 240, X1 = 1680, Y = 650, ta = 1.4, tb = 6.9;
    var track = line(c, "track", X0, Y, X1, Y, C.lilac, 4, 25);
    kf(track.trimEnd, [[0.7, 0], [1.6, 100]], [25, 90]);
    var prog = line(c, "progress", X0, Y, X1, Y, C.yellow, 6);
    kfLin(prog.trimEnd, [[ta, 0], [tb, 100]]);

    var nodes = [
      ["Эталоны", "45 тем × 2 языка"], ["LoRA", "ранг 32 — 2 эпохи"], ["GGUF", "Q8_0 — llama cpp"],
      ["Docker", "8 ГБ и 4 CPU"], ["Бенч", "100 записей"]
    ];
    for (var i = 0; i < nodes.length; i++) {
      var x = X0 + i * (X1 - X0) / 4, tn = ta + (tb - ta) * i / 4;
      var ring = shape(c, "node " + i, [x, Y]), g = grp(ring, "ring");
      addEllipse(g, 92); addFill(g, C.navy);
      var st = addStroke(g, C.lilac, 4);
      kf(st.property("ADBE Vector Stroke Color"), [[tn - 0.15, C.lilac], [tn + 0.1, C.yellow]], [30, 70]);
      pop(ring, 0.9 + i * 0.09, 0.6, 115);
      var core = circle(c, "core " + i, 40, C.yellow, [x, Y]);
      pop(core, tn - 0.02, 0.5, 135);
      txt(c, "0" + (i + 1), { s: 24, f: F_MONO, c: C.mid, j: "c", p: [x, 582], t: 0.95 + i * 0.09, dy: 20, bl: 4 });
      txt(c, nodes[i][0], { s: 44, j: "c", tr: -10, p: [x, 750], t: tn, dy: 50, per: 0.03 });
      txt(c, nodes[i][1], { s: 26, f: F_SEMI, c: C.lilac, j: "c", p: [x, 795], t: tn + 0.12, dy: 24, bl: 4, per: 0.012 });
    }
    var halo = circle(c, "halo", 70, C.yellow, [X0, Y]);
    T(halo, "op").setValue(25);
    T(halo, "scale").expression = "var k=100+Math.sin(time*9)*14; [k,k]";
    var head = circle(c, "head", 22, C.white, [X0, Y]);
    kfLin(T(halo, "pos"), [[ta, [X0, Y]], [tb, [X1, Y]]]);
    kfLin(T(head, "pos"), [[ta, [X0, Y]], [tb, [X1, Y]]]);
    kf(T(halo, "op"), [[tb, 25], [tb + 0.5, 0]], [30, 60]);
    kf(T(head, "op"), [[tb, 100], [tb + 0.5, 0]], [30, 60]);

    txt(c, "$ make docker-bench", { s: 34, f: F_MONO, c: C.yellow, j: "c", p: [960, 950], t: 7.3, dy: 0, bl: 0, per: 0.04, d: 0.1 });
  }

  // =====================================================================
  // S5 — сервис (8 с)
  // =====================================================================
  function s5(c) {
    kicker(c, "06 — СЕРВИС", C.yellow);
    txt(c, "Четыре слоя защиты", { s: 96, tr: -30, p: [120, 330], t: 0.3, dy: 100, bl: 14, per: 0.025 });
    var items = [
      ["JSON-схема в llama-server", "ответ всегда валиден — от 2 до 4 шагов"],
      ["Вердикт в запросе", "сервис сам сверяет ответ ученика"],
      ["Язык и утечки под контролем", "повтор генерации и запасной ответ"],
      ["Без few-shot", "промпт короче вдвое и кэшируется"]
    ];
    for (var i = 0; i < items.length; i++) {
      var y = 480 + i * 140, t0 = 1.0 + i * 0.35;
      var sep = rect(c, "row line " + i, 1680, 2, C.lilac, [120, y - 62], "l");
      T(sep, "op").setValue(40); drawX(sep, t0 - 0.1, 1.0);
      txt(c, "0" + (i + 1), { s: 34, f: F_MONO, c: C.yellow, p: [120, y], t: t0, dy: 30, bl: 6 });
      txt(c, items[i][0], { s: 48, tr: -15, p: [220, y], t: t0 + 0.05, dy: 50, per: 0.018 });
      txt(c, items[i][1], { s: 30, f: F_SEMI, c: C.lilac, j: "r", p: [1800, y], t: t0 + 0.2, dy: 30, bl: 6, per: 0.012 });
    }
  }

  // =====================================================================
  // S6 — результат (10 с), белый фон
  // =====================================================================
  function s6(c) {
    fullBg(c, C.white);
    kicker(c, "07 — РЕЗУЛЬТАТ", C.blue);
    var big = [[100, "%", "валидный JSON"], [0, "%", "утечек ответа"], [91, "", "у локального LLM-судьи"]];
    for (var i = 0; i < big.length; i++) {
      var x = 120 + i * 580, t0 = 0.3 + i * 0.2;
      counter(c, { s: 150, tr: -40, c: i == 2 ? C.navy : C.blue, p: [x - 6, 400], t: t0, dy: 110, bl: 16, per: 0.04, from: 0, to: big[i][0], suf: big[i][1], ct: t0, cd: 1.8 });
      txt(c, big[i][2], { s: 32, f: F_SEMI, c: C.navy, p: [x, 460], t: t0 + 0.3, dy: 24, bl: 6, per: 0.015 });
    }
    var rows = [["Корректный JSON", 53, 100], ["Язык соблюдён", 51, 100], ["Оценка LLM-судьи", 83, 91]];
    var BX = 640, BW = 1000;
    for (i = 0; i < rows.length; i++) {
      var y = 610 + i * 120, tr = 2.0 + i * 0.3;
      txt(c, rows[i][0], { s: 32, f: F_SEMI, c: C.navy, p: [120, y + 12], t: tr, dy: 24, bl: 6, per: 0.015 });
      var b0 = rect(c, "base " + i, BW * rows[i][1] / 100, 24, C.lilac, [BX, y - 16], "l"); drawX(b0, tr, 1.0);
      var b1 = rect(c, "ours " + i, BW * rows[i][2] / 100, 24, C.blue, [BX, y + 16], "l"); drawX(b1, tr + 0.2, 1.2);
      txt(c, String(rows[i][1]), { s: 24, f: F_MONO, c: C.mid, p: [BX + BW * rows[i][1] / 100 + 16, y - 7], t: tr + 0.7, dy: 0, bl: 4 });
      txt(c, String(rows[i][2]), { s: 24, f: F_MONO, c: C.blue, p: [BX + BW * rows[i][2] / 100 + 16, y + 25], t: tr + 1.0, dy: 0, bl: 4 });
    }
    var lg0 = rect(c, "legend base", 22, 22, C.lilac, [131, 961], "c"); pop(lg0, 3.4, 0.5, 130);
    txt(c, "базовая модель", { s: 26, f: F_SEMI, c: C.navy, p: [156, 970], t: 3.45, dy: 20, bl: 4, per: 0.012 });
    var lg1 = rect(c, "legend ours", 22, 22, C.blue, [471, 961], "c"); pop(lg1, 3.55, 0.5, 130);
    txt(c, "Ertis Devs после дообучения", { s: 26, f: F_SEMI, c: C.navy, p: [496, 970], t: 3.6, dy: 20, bl: 4, per: 0.012 });
    txt(c, "проверочный набор из 100 записей — судья локальный и неофициальный", { s: 22, f: F_SEMI, c: C.mid, p: [120, 1030], t: 3.9, dy: 16, bl: 4, per: 0.006 });
  }

  // =====================================================================
  // S7 — финальная карточка (6 с)
  // =====================================================================
  function s7(c) {
    var t = 0.25;
    var tl = rect(c, "end line top", 1760, 2, C.white, [960, 150], "c"); drawX(tl, t + 0.2, 1.1);
    var bl = rect(c, "end line bottom", 1760, 2, C.white, [960, 960], "c"); drawX(bl, t + 0.3, 1.1);
    var wc = wireCube(c, "end cube", 70, [960, 300], C.yellow, 7);
    pop(wc, t, 0.7, 120);
    T(wc, "pos").expression = "value + [0, Math.sin(time*2.1)*8]";
    txt(c, "ERTIS DEVS", { s: 200, tr: -35, j: "c", p: [960, 600], t: t + 0.1, dy: 150, bl: 18, per: 0.045, d: 0.9 });
    txt(c, "ИИ-РЕПЕТИТОР", { s: 140, tr: -30, c: C.yellow, j: "c", p: [960, 760], t: t + 0.35, dy: 130, bl: 18, per: 0.035, d: 0.9 });
    txt(c, "AI Hackathon 2026 — AI for Education", { s: 32, f: F_SEMI, c: C.lilac, j: "c", p: [960, 850], t: t + 0.8, dy: 24, bl: 6, per: 0.01 });
    txt(c, "Спасибо за внимание", { s: 30, f: F_SEMI, j: "c", p: [960, 1030], t: t + 1.3, dy: 24, bl: 6, per: 0.015 });
  }

  // =====================================================================
  // MAIN
  // =====================================================================
  var scenes = [
    { n: "S1 Интро", d: 5, f: s1, bg: C.blue },
    { n: "S2 Математика", d: 9, f: s2, bg: C.blue },
    { n: "S3 Физика", d: 6.5, f: sPhys, bg: C.navy },
    { n: "S4 Химия", d: 6.5, f: sChem, bg: C.blue },
    { n: "S5 Информатика", d: 6.5, f: sInf, bg: C.navy },
    { n: "S6 Пайплайн", d: 9, f: s4, bg: C.navy },
    { n: "S7 Сервис", d: 7, f: s5, bg: C.blue },
    { n: "S8 Результат", d: 7.5, f: s6, bg: C.white },
    { n: "S9 Финал", d: 3, f: s7, bg: C.blue }
  ];
  var total = 0, si;
  for (si = 0; si < scenes.length; si++) total += scenes[si].d;

  var main = newComp("MAIN — Ertis Devs", total);
  var mbg = rect(main, "BG", W, H, C.blue, [W / 2, H / 2], "c"); mbg.motionBlur = false;
  dotGrid(main, C.white, 10, 48);
  for (si = 0; si < 16; si++) {
    var px = 80 + Math.random() * 1760, py = 80 + Math.random() * 920;
    var pl = shape(main, "spark " + si, [px, py]), pg = grp(pl, "plus");
    addRect(pg, 18, 3, 0, 0, 0); addRect(pg, 3, 18, 0, 0, 0); addFill(pg, C.white);
    T(pl, "op").setValue(22);
    T(pl, "pos").expression = "wiggle(0.25, 60)";
    T(pl, "rot").expression = "time*" + Math.round(Math.random() * 60 - 30);
  }

  var start = 0, sceneLayers = [];
  for (si = 0; si < scenes.length; si++) {
    var sc = newComp(scenes[si].n, scenes[si].d);
    scenes[si].f(sc);
    var L = main.layers.add(sc);
    L.startTime = start; L.inPoint = start; L.outPoint = start + scenes[si].d;
    L.motionBlur = true;
    scenes[si].t = start;
    start += scenes[si].d;
  }

  // переходы: жёлтая шторка, за ней шторка цвета следующей сцены; срез сцены — ровно под шторкой
  function wipe(T0, col, dir, lag, name) {
    var horiz = dir == "h";
    var l = rect(main, name, horiz ? 2700 : 2300, horiz ? 1300 : 1700, col, [W / 2, H / 2], "c");
    var p = T(l, "pos"), a = T0 - 0.42 + lag, b = T0 + 0.42 + lag;
    if (horiz) kf(p, [[a, [-1450, H / 2]], [b, [W + 1450, H / 2]]], [75, 75]);
    else kf(p, [[a, [W / 2, H + 1000]], [b, [W / 2, -1000]]], [75, 75]);
    l.inPoint = a - 0.02; l.outPoint = b + 0.02;
    return l;
  }
  for (si = 1; si < scenes.length; si++) {
    var dir = (si % 2) ? "h" : "v";
    wipe(scenes[si].t, scenes[si].bg, dir, 0, "wipe " + si);
    wipe(scenes[si].t, C.yellow, dir, -0.09, "wipe accent " + si);
  }

  // прогресс-бар ролика
  var bar = rect(main, "progress", W, 6, C.yellow, [0, H - 3], "l");
  kfLin(T(bar, "scale"), [[0, [0, 100, 100]], [total, [100, 100, 100]]]);

  // очередь рендера + сохранение
  var rq = proj.renderQueue.items.add(main);
  var om = rq.outputModule(1);
  var tpls = ["H.264 - Match Render Settings - 40 Mbps", "H.264 - Match Render Settings - 15 Mbps"];
  for (var ti = 0; ti < tpls.length; ti++) { try { om.applyTemplate(tpls[ti]); break; } catch (e) {} }
  om.file = new File(root.fsName + "/Ertis_Devs_pitch_60fps.mp4");
  proj.save(new File(root.fsName + "/Ertis_Devs_pitch.aep"));
  main.openInViewer();
  app.endSuppressDialogs(false);
})();
