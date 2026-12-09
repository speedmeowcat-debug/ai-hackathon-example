#target aftereffects
// AI Hackathon 2026 — моушен-ролик 60 с, 1920×1080, 60 fps.
// Запуск: After Effects → File → Scripts → Run Script File… → этот файл.
// Скрипт создаёт новый проект, все композиции, ставит MAIN в очередь рендера
// и сохраняет AI_Hackathon_2026.aep рядом с собой.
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
  var bin = proj.items.addFolder("AI Hackathon 2026");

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
    txt(c, "AI Hackathon", { s: 30, f: F_SEMI, p: [80, 108], t: 0.35, dy: 30, bl: 6, per: 0.02 });
    txt(c, "Аудитория A-5", { s: 30, f: F_SEMI, p: [667, 108], t: 0.45, dy: 30, bl: 6, per: 0.02 });
    txt(c, "9–11 декабря 2026", { s: 30, f: F_SEMI, p: [1840, 108], j: "r", t: 0.55, dy: 30, bl: 6, per: 0.02 });

    txt(c, "Три дня командной работы", { s: 42, f: F_SEMI, c: C.lilac, p: [80, 240], t: 0.8, dy: 40, per: 0.015 });
    txt(c, "с искусственным интеллектом", { s: 42, f: F_SEMI, c: C.lilac, p: [80, 296], t: 0.95, dy: 40, per: 0.015 });

    txt(c, "AI HACKATHON", { s: 176, tr: -35, p: [70, 790], t: 1.15, dy: 150, bl: 18, per: 0.04, d: 0.9 });
    txt(c, "2026", { s: 176, tr: -35, c: C.yellow, p: [70, 940], t: 1.5, dy: 150, bl: 18, per: 0.06, d: 0.9 });

    var bot = rect(c, "line bottom", 1760, 2, C.white, [80, 975], "l"); drawX(bot, 1.6, 1.1);
    txt(c, "Собери команду", { s: 28, f: F_SEMI, p: [80, 1032], t: 2.0, dy: 30, bl: 6, per: 0.018 });
    txt(c, "Обучи ИИ-репетитора", { s: 28, f: F_SEMI, p: [667, 1032], t: 2.1, dy: 30, bl: 6, per: 0.018 });
    txt(c, "Защити перед жюри", { s: 28, f: F_SEMI, p: [1840, 1032], j: "r", t: 2.2, dy: 30, bl: 6, per: 0.018 });

    // лестница из кубов, как на баннере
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
  // S2 — задача (10 с)
  // =====================================================================
  function s2(c) {
    kicker(c, "01 — ЗАДАЧА", C.yellow);
    txt(c, "ИИ-репетитор который", { s: 96, tr: -30, p: [120, 330], t: 0.3, dy: 100, bl: 14, per: 0.022 });
    txt(c, "не называет ответ", { s: 96, tr: -30, c: C.yellow, p: [120, 440], t: 0.55, dy: 100, bl: 14, per: 0.025 });
    var hl = rect(c, "highlight", 880, 10, C.yellow, [124, 470], "l"); drawX(hl, 1.2, 0.9);

    // карточка ученика
    var card = rect(c, "student card", 640, 420, C.white, [440, 780], "c", 28);
    var kids = [];
    kids.push(txt(c, "ОТВЕТ УЧЕНИКА", { s: 24, f: F_SEMI, c: C.mid, tr: 120, p: [170, 640], t: 1.7, dy: 24, bl: 4, per: 0.015 }));
    kids.push(txt(c, "1/3 + 1/4 = ?", { s: 66, c: C.navy, tr: -20, p: [170, 735], t: 1.9, dy: 50, per: 0.03 }));
    kids.push(txt(c, "2/7", { s: 130, c: C.red, tr: -20, p: [170, 900], t: 2.3, dy: 80, per: 0.06, d: 0.8 }));
    kids.push(txt(c, "типичная ошибка", { s: 28, f: F_SEMI, c: C.red, p: [430, 885], t: 3.1, dy: 20, bl: 4, per: 0.015 }));
    var strike = line(c, "strike", 160, 860, 390, 840, C.red, 10);
    kids.push(strike.layer);
    kf(strike.trimEnd, [[2.9, 0], [3.3, 100]], [30, 80]);
    parentAll(kids, card);
    rise(card, 1.3, 120, 0.9);

    // карточка ответа репетитора — JSON печатается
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
    var badge = txt(c, "ОТВЕТ РЕПЕТИТОРА — JSON", { s: 22, f: F_SEMI, c: C.mid, tr: 120, p: [868, 590], t: 3.5, dy: 20, bl: 4, per: 0.012 });
    jk.push(badge);
    parentAll(jk, jc);
    rise(jc, 3.0, 120, 0.9);

    // правило утечки
    var chip = rect(c, "leak chip", 560, 70, C.red, [1560, 175], "c", 35);
    var ct = txt(c, "УТЕЧКА ОТВЕТА = 0 БАЛЛОВ", { s: 28, c: C.white, j: "c", p: [1560, 185], tr: 40 });
    ct.parent = chip;
    pop(chip, 7.4, 0.6, 112);
  }

  // =====================================================================
  // S3 — условия (8 с), белый фон
  // =====================================================================
  function s3(c) {
    fullBg(c, C.white);
    kicker(c, "02 — УСЛОВИЯ", C.blue);
    txt(c, "Модель на CPU", { s: 104, tr: -30, c: C.blue, p: [120, 340], t: 0.3, dy: 100, bl: 14, per: 0.03 });
    txt(c, "Без сети и без GPU", { s: 104, tr: -30, c: C.navy, p: [120, 455], t: 0.55, dy: 100, bl: 14, per: 0.03 });
    var tiles = [
      { from: 0, to: 800, dec: 0, suf: "M", a: "параметров", b: "базовая Qwen для всех" },
      { from: 0, to: 8, dec: 0, suf: " ГБ", a: "оперативной памяти", b: "лимит Docker-контейнера" },
      { from: 0, to: 4, dec: 0, suf: " CPU", a: "ядра на инференс", b: "llama cpp и один GGUF" },
      { from: 0, to: 10, dec: 0, pre: "≤", suf: " с", a: "на ответ в среднем", b: "дольше — запись в ноль" }
    ];
    for (var i = 0; i < tiles.length; i++) {
      var x = 120 + i * 440, t0 = 1.0 + i * 0.18, tl = tiles[i];
      var ln = rect(c, "tile line " + i, 380, 6, C.blue, [x, 590], "l"); drawX(ln, t0, 0.9);
      counter(c, { s: 132, tr: -30, c: C.blue, p: [x - 4, 760], t: t0 + 0.1, dy: 90, per: 0.04, from: tl.from, to: tl.to, dec: tl.dec, pre: tl.pre, suf: tl.suf, ct: t0 + 0.1, cd: 1.6 });
      txt(c, tl.a, { s: 32, f: F_SEMI, c: C.navy, p: [x, 830], t: t0 + 0.35, dy: 30, bl: 6, per: 0.015 });
      txt(c, tl.b, { s: 24, f: F_SEMI, c: C.mid, p: [x, 875], t: t0 + 0.45, dy: 24, bl: 4, per: 0.012 });
    }
    var dot = rect(c, "bullet", 16, 16, C.yellow, [128, 990], "c"); pop(dot, 3.6, 0.5, 140);
    txt(c, "Главное правило: репетитор ведёт к решению но ответ не называет", { s: 30, f: F_SEMI, c: C.navy, p: [152, 1001], t: 3.7, dy: 24, bl: 4, per: 0.01 });
  }

  // =====================================================================
  // S4 — путь команды (9 с), тёмный фон
  // =====================================================================
  function s4(c) {
    fullBg(c, C.navy);
    dotGrid(c, C.lilac, 9, 48);
    kicker(c, "03 — ПУТЬ КОМАНДЫ", C.yellow);
    txt(c, "От ноутбука в Kaggle", { s: 92, tr: -30, p: [120, 320], t: 0.3, dy: 100, bl: 14, per: 0.025 });
    txt(c, "до образа для жюри", { s: 92, tr: -30, c: C.lilac, p: [120, 425], t: 0.5, dy: 100, bl: 14, per: 0.025 });

    var X0 = 240, X1 = 1680, Y = 650, ta = 1.4, tb = 6.4;
    var track = line(c, "track", X0, Y, X1, Y, C.lilac, 4, 25);
    kf(track.trimEnd, [[0.7, 0], [1.6, 100]], [25, 90]);
    var prog = line(c, "progress", X0, Y, X1, Y, C.yellow, 6);
    kfLin(prog.trimEnd, [[ta, 0], [tb, 100]]);

    var nodes = [
      ["Kaggle", "GPU T4 × 2"], ["LoRA", "дообучение"], ["GGUF", "квантование"],
      ["Docker", "8 ГБ и 4 CPU"], ["Бенч", "check csv → отчёт"]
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
    // бегущая точка с ореолом
    var halo = circle(c, "halo", 70, C.yellow, [X0, Y]);
    T(halo, "op").setValue(25);
    T(halo, "scale").expression = "var k=100+Math.sin(time*9)*14; [k,k]";
    var head = circle(c, "head", 22, C.white, [X0, Y]);
    kfLin(T(halo, "pos"), [[ta, [X0, Y]], [tb, [X1, Y]]]);
    kfLin(T(head, "pos"), [[ta, [X0, Y]], [tb, [X1, Y]]]);
    kf(T(halo, "op"), [[tb, 25], [tb + 0.5, 0]], [30, 60]);
    kf(T(head, "op"), [[tb, 100], [tb + 0.5, 0]], [30, 60]);

    txt(c, "$ make docker-bench", { s: 34, f: F_MONO, c: C.yellow, j: "c", p: [960, 950], t: 6.7, dy: 0, bl: 0, per: 0.04, d: 0.1 });
  }

  // =====================================================================
  // S5 — данные (7 с)
  // =====================================================================
  function s5(c) {
    kicker(c, "04 — ДАННЫЕ", C.yellow);
    counter(c, { s: 230, tr: -40, p: [110, 470], t: 0.25, dy: 140, bl: 18, per: 0.05, d: 0.9, from: 0, to: 2000, ct: 0.3, cd: 1.8 });
    txt(c, "задач для обучения", { s: 40, f: F_SEMI, c: C.lilac, p: [122, 540], t: 0.6, dy: 30, bl: 6, per: 0.015 });
    counter(c, { s: 130, tr: -30, p: [114, 760], t: 0.7, dy: 100, per: 0.05, from: 0, to: 100, ct: 0.75, cd: 1.5 });
    txt(c, "для проверки бенчем", { s: 36, f: F_SEMI, c: C.lilac, p: [122, 820], t: 1.0, dy: 30, bl: 6, per: 0.015 });
    txt(c, "ЕНТ — 11 класс — первый курс вуза", { s: 30, f: F_SEMI, p: [122, 960], t: 1.4, dy: 24, bl: 6, per: 0.012 });

    var subj = [["Математика", 519], ["Физика", 484], ["Химия", 491], ["Информатика", 506]];
    for (var i = 0; i < subj.length; i++) {
      var y = 300 + i * 120, t0 = 0.9 + i * 0.16;
      txt(c, subj[i][0], { s: 34, f: F_SEMI, p: [1000, y], t: t0, dy: 30, bl: 6, per: 0.02 });
      counter(c, { s: 34, f: F_MONO, c: C.yellow, j: "r", p: [1800, y], t: t0, dy: 30, bl: 6, from: 0, to: subj[i][1], ct: t0, cd: 1.4 });
      var tr = rect(c, "track " + i, 800, 10, C.lilac, [1000, y + 34], "l"); T(tr, "op").setValue(25); drawX(tr, t0, 0.8);
      var fl = rect(c, "bar " + i, 800 * subj[i][1] / 560, 10, C.white, [1000, y + 34], "l"); drawX(fl, t0 + 0.15, 1.4);
    }
    // языки
    var ly = 820, tl = 2.2;
    txt(c, "Русский — 993", { s: 30, f: F_SEMI, p: [1000, ly], t: tl, dy: 24, bl: 6, per: 0.015 });
    txt(c, "Казахский — 1 007", { s: 30, f: F_SEMI, c: C.yellow, j: "r", p: [1800, ly], t: tl + 0.1, dy: 24, bl: 6, per: 0.015 });
    var ru = rect(c, "ru", 800 * 0.4965 - 4, 26, C.lilac, [1000, ly + 44], "l"); drawX(ru, tl + 0.1, 1.0);
    var kk = rect(c, "kk", 800 * 0.5035 - 4, 26, C.yellow, [1800, ly + 44], "l");
    T(kk, "anchor").setValue([800 * 0.5035 - 4, 0]); drawX(kk, tl + 0.25, 1.0);
    txt(c, "≈70% ответов учеников с ошибкой — 47 типов", { s: 26, f: F_SEMI, c: C.lilac, p: [1000, 960], t: tl + 0.6, dy: 24, bl: 4, per: 0.01 });
  }

  // =====================================================================
  // S6 — оценка (8 с), белый фон
  // =====================================================================
  function s6(c) {
    fullBg(c, C.white);
    kicker(c, "05 — ОЦЕНКА", C.blue);
    counter(c, { s: 170, tr: -40, c: C.blue, p: [112, 400], t: 0.2, dy: 120, bl: 16, per: 0.04, from: 0, to: 100, ct: 0.3, cd: 2.2, suf: " баллов" });

    var segs = [
      ["LLM-судья", 35, C.blue, C.white], ["Скорость", 15, C.mid, C.white], ["Полнота", 20, C.yellow, C.navy],
      ["Тех решение", 15, C.navy, C.white], ["Питч", 15, C.lilac, C.navy]
    ];
    var X = 120, BW = 1680, Y = 620, x = X;
    for (var i = 0; i < segs.length; i++) {
      var w = BW * segs[i][1] / 100, t0 = 1.0 + i * 0.28;
      var b = rect(c, "seg " + i, w - 6, 96, segs[i][2], [x, Y], "l"); drawX(b, t0, 0.8);
      txt(c, String(segs[i][1]), { s: 48, c: segs[i][3], p: [x + 22, Y + 17], t: t0 + 0.25, dy: 30, per: 0.04 });
      txt(c, segs[i][0], { s: 28, f: F_SEMI, c: C.navy, p: [x + 4, Y + 110], t: t0 + 0.3, dy: 24, bl: 4, per: 0.015 });
      x += w;
    }
    // скобки двух этапов
    var b1 = rect(c, "bracket auto", 834, 3, C.navy, [120, 540], "l"); drawX(b1, 2.5, 0.9);
    var b2 = rect(c, "bracket final", 834, 3, C.navy, [966, 540], "l"); drawX(b2, 2.7, 0.9);
    txt(c, "АВТООЦЕНКА — 50", { s: 26, f: F_SEMI, c: C.navy, tr: 100, p: [120, 520], t: 2.6, dy: 20, bl: 4, per: 0.012 });
    txt(c, "ФИНАЛ ЖЮРИ — 50", { s: 26, f: F_SEMI, c: C.navy, tr: 100, p: [980, 520], t: 2.8, dy: 20, bl: 4, per: 0.012 });

    var div = rect(c, "divider", 4, 90, C.navy, [960, 842], "b"); drawY(div, 3.5, 0.6);
    var chip = rect(c, "top10", 420, 76, C.yellow, [960, 880], "c", 38);
    var ct = txt(c, "ТОП-10 → В ФИНАЛ", { s: 32, c: C.navy, j: "c", p: [960, 891], tr: 20 });
    ct.parent = chip;
    pop(chip, 3.9, 0.6, 112);
    txt(c, "Утечка ответа или чужой язык или сломанный JSON — 0 за запись", { s: 28, f: F_SEMI, c: C.mid, j: "c", p: [960, 1000], t: 4.6, dy: 24, bl: 4, per: 0.008 });
  }

  // =====================================================================
  // S7 — призы (6 с), тёмный фон
  // =====================================================================
  function s7(c) {
    fullBg(c, C.navy);
    dotGrid(c, C.lilac, 9, 48);
    kicker(c, "06 — ПРИЗОВОЙ ФОНД", C.yellow);
    counter(c, { s: 180, tr: -40, c: C.yellow, p: [110, 410], t: 0.2, dy: 130, bl: 16, per: 0.035, from: 0, to: 1000000, ct: 0.25, cd: 2.0 });
    txt(c, "тенге", { s: 64, c: C.white, tr: -10, p: [120, 500], t: 0.7, dy: 50, per: 0.04 });
    txt(c, "Приз — команде целиком", { s: 36, f: F_SEMI, c: C.lilac, p: [120, 700], t: 1.6, dy: 30, bl: 6, per: 0.014 });
    txt(c, "Награждение — 11 декабря", { s: 36, f: F_SEMI, c: C.lilac, p: [120, 752], t: 1.75, dy: 30, bl: 6, per: 0.014 });

    var base = 1000, cw = 250;
    var pod = [[2, 1150, 270, C.white, "300 000"], [1, 1430, 450, C.yellow, "500 000"], [3, 1710, 180, C.lilac, "200 000"]];
    var order = [1, 0, 2];
    for (var k = 0; k < 3; k++) {
      var p = pod[order[k]], t0 = 1.0 + k * 0.22;
      var col = rect(c, "podium " + p[0], cw, p[2], p[3], [p[1], base], "b");
      var num = txt(c, String(p[0]), { s: 110, c: C.navy, j: "c", p: [p[1], base - p[2] + 120] });
      num.parent = col;
      drawY(col, t0, 0.9, 106);
      txt(c, p[4] + " тг", { s: 42, j: "c", tr: -10, p: [p[1], base - p[2] - 28], t: t0 + 0.5, dy: 40, per: 0.03 });
    }
    var floor = rect(c, "floor", 900, 3, C.lilac, [1430, base], "c"); drawX(floor, 0.8, 0.9);
  }

  // =====================================================================
  // S8 — таймлайн и финальная карточка (6 с)
  // =====================================================================
  function s8(c) {
    var A = [], tx = 2.9;
    A.push(kicker(c, "07 — ТАЙМЛАЙН", C.yellow));
    var ln = line(c, "timeline", 200, 560, 1720, 560, C.white, 4);
    kf(ln.trimEnd, [[0.2, 0], [1.5, 100]], [20, 85]);
    A.push(ln.layer);
    var ev = [["9 дек 15:00", "Старт"], ["10 дек 23:59", "Сдача решений"], ["11 дек 12:00", "10 финалистов"], ["11 дек 16:00", "Демо-день"]];
    for (var i = 0; i < ev.length; i++) {
      var x = 200 + i * (1520 / 3), t0 = 0.35 + i * 0.3;
      var d = circle(c, "tdot " + i, 26, i == 1 ? C.yellow : C.white, [x, 560]); pop(d, t0, 0.5, 140); A.push(d);
      if (i == 1) {
        var ring = shape(c, "pulse", [x, 560]), g = grp(ring, "r");
        addEllipse(g, 60); addStroke(g, C.yellow, 3);
        T(ring, "scale").expression = "var p=((time-0.9)%1.1)/1.1; var k=60+p*140; [k,k]";
        T(ring, "op").expression = "(time<0.9?0:100*(1-((time-0.9)%1.1)/1.1))*value/100";
        A.push(ring);
      }
      A.push(txt(c, ev[i][0], { s: 46, j: "c", tr: -10, p: [x, 490], t: t0 + 0.05, dy: 50, per: 0.025 }));
      A.push(txt(c, ev[i][1], { s: 30, f: F_SEMI, c: i == 1 ? C.yellow : C.lilac, j: "c", p: [x, 630], t: t0 + 0.15, dy: 24, bl: 6, per: 0.015 }));
    }
    for (i = 0; i < A.length; i++) exitUp(A[i], tx + i * 0.012, 0.45);

    // финальная карточка
    var t = 3.4;
    var tl = rect(c, "end line top", 1760, 2, C.white, [960, 150], "c"); drawX(tl, t + 0.2, 1.1);
    var bl = rect(c, "end line bottom", 1760, 2, C.white, [960, 960], "c"); drawX(bl, t + 0.3, 1.1);
    var wc = wireCube(c, "end cube", 70, [960, 300], C.yellow, 7);
    pop(wc, t, 0.7, 120);
    T(wc, "pos").expression = "value + [0, Math.sin(time*2.1)*8]";
    txt(c, "AI HACKATHON", { s: 190, tr: -35, j: "c", p: [960, 600], t: t + 0.1, dy: 150, bl: 18, per: 0.035, d: 0.9 });
    txt(c, "2026", { s: 190, tr: -35, c: C.yellow, j: "c", p: [960, 780], t: t + 0.35, dy: 150, bl: 18, per: 0.06, d: 0.9 });
    txt(c, "AI for Education — ИИ-репетитор на локальной модели", { s: 32, f: F_SEMI, c: C.lilac, j: "c", p: [960, 890], t: t + 0.7, dy: 24, bl: 6, per: 0.008 });
  }

  // =====================================================================
  // MAIN
  // =====================================================================
  var scenes = [
    { n: "S1 Интро", d: 6, f: s1, bg: C.blue },
    { n: "S2 Задача", d: 10, f: s2, bg: C.blue },
    { n: "S3 Условия", d: 8, f: s3, bg: C.white },
    { n: "S4 Путь команды", d: 9, f: s4, bg: C.navy },
    { n: "S5 Данные", d: 7, f: s5, bg: C.blue },
    { n: "S6 Оценка", d: 8, f: s6, bg: C.white },
    { n: "S7 Призы", d: 6, f: s7, bg: C.navy },
    { n: "S8 Финал", d: 6, f: s8, bg: C.blue }
  ];
  var total = 0, si;
  for (si = 0; si < scenes.length; si++) total += scenes[si].d;

  var main = newComp("MAIN — AI Hackathon 2026", total);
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
  om.file = new File(root.fsName + "/AI_Hackathon_2026_60fps.mp4");
  proj.save(new File(root.fsName + "/AI_Hackathon_2026.aep"));
  main.openInViewer();
  app.endSuppressDialogs(false);
})();
