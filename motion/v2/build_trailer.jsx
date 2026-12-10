#target aftereffects
// Ertis Devs — V2 в стиле киношного трейлера 60 с, 1920×1080, 60 fps.
// Запуск: After Effects → File → Scripts → Run Script File… → этот файл.
// Скрипт создаёт новый проект, все композиции, ставит MAIN в очередь рендера
// и сохраняет Ertis_Devs_trailer_v2.aep рядом с собой.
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
  var bin = proj.items.addFolder("Ertis Devs trailer v2");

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
  // V2 — трейлер: чёрный фон, полосы кино, зерно, свечение, удары титров
  // =====================================================================
  var BLACK = hex("050608"), SILVER = hex("D3D8E4");

  function fx(l, name) { return l.property("ADBE Effect Parade").addProperty(name); }
  function glow(l, thr, rad, inten) {
    try {
      var g = fx(l, "ADBE Glo2");
      g.property("ADBE Glo2-0002").setValue(thr);
      g.property("ADBE Glo2-0003").setValue(rad);
      g.property("ADBE Glo2-0004").setValue(inten);
    } catch (e) {}
  }
  function gblur(l, v) {
    try { fx(l, "ADBE Gaussian Blur 2").property("ADBE Gaussian Blur 2-0001").setValue(v); } catch (e) {}
  }
  function centerAnchor(l) {
    try {
      var r = l.sourceRectAtTime(0, false);
      var p = T(l, "pos").value;
      T(l, "anchor").setValue([r.left + r.width / 2, r.top + r.height / 2]);
      T(l, "pos").setValue([p[0], p[1] + r.top + r.height / 2]);
    } catch (e) {}
  }
  // медленное расхождение букв
  function trackOpen(l, t0, t1, a, b) {
    var an = l.property("ADBE Text Properties").property("ADBE Text Animators").addProperty("ADBE Text Animator");
    an.name = "Tracking";
    an.property("ADBE Text Animator Properties").addProperty("ADBE Text Tracking Amount");
    an.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    var tp = l.property("ADBE Text Properties").property("ADBE Text Animators").property("Tracking")
      .property("ADBE Text Animator Properties").property("ADBE Text Tracking Amount");
    kf(tp, [[t0, a], [t1, b]], [15, 40]);
  }
  // блик по тексту: белая полоса, видимая только внутри букв
  function shine(comp, textLayer, t0, d) {
    try {
      var sh = rect(comp, "shine", 140, 760, C.white, [-300, 540], "c");
      T(sh, "rot").setValue(18);
      gblur(sh, 50);
      T(sh, "op").setValue(85);
      kf(T(sh, "pos"), [[t0, [-300, 540]], [t0 + d, [2220, 540]]], [45, 45]);
      var m = textLayer.duplicate();
      m.name = "shine matte";
      m.moveBefore(sh);
      sh.setTrackMatte(m, TrackMatteType.ALPHA);
    } catch (e) {}
  }
  function blackComp(name, dur) { var c = newComp(name, dur); c.bgColor = BLACK; fullBg(c, BLACK); return c; }

  // ---------- B01 интро ----------
  function bIntro() {
    var c = blackComp("B01 Интро", 6);
    var ln = rect(c, "light line", 1300, 3, C.white, [960, 560], "c");
    kf(T(ln, "scale"), [[0.2, [0, 100, 100]], [1.3, [100, 100, 100]]], [20, 85]);
    kf(T(ln, "op"), [[1.3, 100], [1.9, 0]], [40, 40]);
    glow(ln, 40, 60, 2);
    var fl = circle(c, "flare", 16, C.white, [960, 560]);
    pop(fl, 0.15, 0.5, 160);
    kf(T(fl, "op"), [[1.2, 100], [1.8, 0]], [40, 40]);
    glow(fl, 20, 120, 3);
    var title = txt(c, "ERTIS DEVS", { s: 210, c: SILVER, j: "c", p: [960, 635], tr: -10, t: 1.15, dy: 0, bl: 40, per: 0.03, d: 1.3 });
    trackOpen(title, 1.15, 6, 0, 25);
    kf(T(title, "scale"), [[1.15, [94, 94, 100]], [6, [100, 100, 100]]], [30, 30]);
    shine(c, title, 2.5, 1.3);
    txt(c, "ПРЕДСТАВЛЯЕТ", { s: 28, f: F_SEMI, c: C.lilac, j: "c", p: [960, 740], tr: 900, t: 3.0, dy: 0, bl: 10, per: 0.03, d: 0.8 });
    return c;
  }

  // ---------- титры-истории ----------
  function bCard(name, dur, lines) {
    var c = blackComp(name, dur);
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      txt(c, L[0], { s: L[1] || 84, c: L[2] || C.white, f: L[5] || F_BLACK, j: "c", p: [960, L[3]], tr: -10, t: L[4], dy: 0, bl: 26, per: 0.025, d: 1.0 });
    }
    return c;
  }

  // ---------- удары: крупное слово + подпись, жёсткие склейки ----------
  function bSlam(name, items, each) {
    var c = blackComp(name, items.length * each);
    for (var i = 0; i < items.length; i++) {
      var t0 = i * each, it = items[i];
      var big = txt(c, it[0], { s: it[2] || 230, c: it[3] || C.white, j: "c", p: [960, 560], tr: -30 });
      centerAnchor(big);
      big.inPoint = t0; big.outPoint = t0 + each;
      kf(T(big, "scale"), [[t0, [140, 140, 100]], [t0 + 0.28, [102, 102, 100]], [t0 + each, [96, 96, 100]]], [10, 90]);
      kf(T(big, "op"), [[t0, 0], [t0 + 0.1, 100]], [10, 60]);
      var sm = txt(c, it[1], { s: 40, f: F_SEMI, c: C.lilac, j: "c", p: [960, 690], tr: 120, t: t0 + 0.25, dy: 0, bl: 10, per: 0.012, d: 0.5 });
      sm.inPoint = t0; sm.outPoint = t0 + each;
      trackOpen(sm, t0, t0 + each, 0, 40);
    }
    return c;
  }

  // ---------- вспышка предмета ----------
  function bSubject(name, dur, o) {
    var c = blackComp(name, dur);
    var w = txt(c, o.word, { s: o.ws || 220, c: C.blue, j: "c", p: [960, 650], tr: -20 });
    var sp = w.property("ADBE Text Properties").property("ADBE Text Document"), td = sp.value;
    td.applyFill = false; td.applyStroke = true; td.strokeColor = C.blue; td.strokeWidth = 3; sp.setValue(td);
    T(w, "op").setValue(35);
    trackOpen(w, 0, dur, 0, 30);
    kf(T(w, "scale"), [[0, [108, 108, 100]], [dur, [100, 100, 100]]], [30, 30]);
    txt(c, o.task, { s: 96, j: "c", p: [960, 450], t: 0.08, dy: 0, bl: 24, per: 0.02, d: 0.5 });
    txt(c, o.ans, { s: 120, c: C.red, j: "c", p: [960, 640], t: 0.4, dy: 0, bl: 24, per: 0.03, d: 0.4 });
    var st = line(c, "strike", 960 - o.sw / 2, 605, 960 + o.sw / 2, 590, C.red, 10);
    kf(st.trimEnd, [[0.8, 0], [1.05, 100]], [30, 80]);
    txt(c, o.diag, { s: 36, f: F_MONO, c: C.yellow, j: "c", p: [960, 800], t: 1.15, dy: 0, bl: 0, per: 0.018, d: 0.08 });
    return c;
  }

  // ---------- финальный титр ----------
  function bFinale() {
    var c = blackComp("B13 Финал", 5.5);
    var ln = rect(c, "light line", 1500, 3, C.white, [960, 470], "c");
    kf(T(ln, "scale"), [[0.05, [0, 100, 100]], [0.7, [100, 100, 100]]], [20, 85]);
    kf(T(ln, "op"), [[0.7, 100], [1.2, 0]], [40, 40]);
    glow(ln, 40, 60, 2);
    var title = txt(c, "ERTIS DEVS", { s: 230, c: SILVER, j: "c", p: [960, 560], tr: -10, t: 0.3, dy: 0, bl: 40, per: 0.03, d: 1.2 });
    trackOpen(title, 0.3, 5.5, 0, 20);
    kf(T(title, "scale"), [[0.3, [95, 95, 100]], [5.5, [100, 100, 100]]], [30, 30]);
    shine(c, title, 1.3, 1.2);
    txt(c, "ИИ-РЕПЕТИТОР", { s: 56, c: C.yellow, j: "c", p: [960, 670], tr: 900, t: 1.0, dy: 0, bl: 16, per: 0.03, d: 0.8 });
    txt(c, "МАТЕМАТИКА — ФИЗИКА — ХИМИЯ — ИНФОРМАТИКА", { s: 24, f: F_SEMI, c: C.lilac, j: "c", p: [960, 770], tr: 300, t: 1.7, dy: 0, bl: 8, per: 0.01, d: 0.5 });
    txt(c, "AI HACKATHON 2026", { s: 22, f: F_SEMI, c: C.white, j: "c", p: [960, 860], tr: 600, t: 2.2, dy: 0, bl: 8, per: 0.02, d: 0.6 });
    return c;
  }

  // =====================================================================
  // MAIN
  // =====================================================================
  var beats = [
    [bIntro(), "fade"],
    [bCard("B02 Ошибка", 3.5, [["У каждого ученика", 84, C.white, 500, 0.2], ["есть своя ошибка", 84, C.yellow, 610, 0.9]]), "fade"],
    [bCard("B03 Обычный ИИ", 3.5, [["Обычный ИИ", 84, C.white, 500, 0.2], ["просто выдаёт ответ", 84, C.lilac, 610, 0.9]]), "fade"],
    [bCard("B04 Наш ИИ", 3.5, [["Наш ИИ ведёт к решению", 84, C.white, 500, 0.2], ["и молчит об ответе", 84, C.yellow, 610, 0.9]]), "cut"],
    [bSubject("B05 Математика", 2.875, { word: "МАТЕМАТИКА", task: "1/3 + 1/4", ans: "2/7", sw: 230, diag: "Сложил отдельно числители и знаменатели" }), "cut"],
    [bSubject("B06 Физика", 2.875, { word: "ФИЗИКА", ws: 300, task: "R общ = ?", ans: "22 Ом", sw: 400, diag: "Сложил все резисторы как последовательные" }), "cut"],
    [bSubject("B07 Химия", 2.875, { word: "ХИМИЯ", ws: 320, task: "ω(O) в CaCO3", ans: "16%", sw: 280, diag: "Взял массу одного атома O — а их три" }), "cut"],
    [bSubject("B08 Информатика", 2.875, { word: "ИНФОРМАТИКА", ws: 200, task: "−11 → 8 бит", ans: "11110100", sw: 620, diag: "Записал обратный код и не прибавил единицу" }), "cut"],
    [bSlam("B09 Ограничения", [["800M", "параметров"], ["8 ГБ", "оперативной памяти"], ["0", "интернета"], ["4 CPU", "и никакого GPU"]], 2), "cut"],
    [bCard("B10 Сами", 1.9, [["Мы дообучили его сами", 84, C.white, 560, 0.1]]), "cut"],
    [bSlam("B11 Пайплайн", [["LoRA", "ранг 32 — 2 эпохи"], ["Q8_0", "GGUF для llama cpp"], ["Docker", "8 ГБ и 4 CPU"]], 1.7), "cut"],
    [bSlam("B12 Результат", [["100%", "валидный JSON"], ["0%", "утечек ответа"], ["91", "у локального LLM-судьи", 260, C.yellow]], 8 / 3), "fade"],
    [bCard("B13 Предметы", 3.5, [["Математика", 70, C.white, 380, 0.1], ["Физика", 70, C.white, 480, 0.5], ["Химия", 70, C.white, 580, 0.9], ["Информатика", 70, C.yellow, 680, 1.3]]), "fade"],
    [bFinale(), "fade"]
  ];
  var total = 0, si;
  for (si = 0; si < beats.length; si++) total += beats[si][0].duration;

  var main = newComp("MAIN — Ertis Devs trailer v2", total);
  main.bgColor = BLACK;
  fullBg(main, BLACK);
  var start = 0, cuts = [];
  for (si = 0; si < beats.length; si++) {
    var bc = beats[si][0], mode = beats[si][1], d = bc.duration;
    var L = main.layers.add(bc);
    L.startTime = start; L.inPoint = start; L.outPoint = start + d;
    L.motionBlur = true;
    T(L, "scale").expression = "var p=(time-inPoint)/Math.max(outPoint-inPoint,0.01); var k=100+p*5; [k,k]";
    if (mode == "fade") {
      kf(T(L, "op"), [[start, 0], [start + 0.35, 100], [start + d - 0.45, 100], [start + d, 0]], [40, 40]);
    }
    if (si > 0 && beats[si - 1][1] == "cut") cuts.push(start);
    glow(L, 70, 30, 0.6);
    start += d;
  }
  // вспышки на склейках
  for (si = 0; si < cuts.length; si++) {
    var f = rect(main, "flash " + si, W, H, C.white, [W / 2, H / 2], "c");
    f.motionBlur = false;
    kf(T(f, "op"), [[cuts[si] - 0.02, 0], [cuts[si] + 0.03, 70], [cuts[si] + 0.18, 0]], [20, 60]);
    f.inPoint = cuts[si] - 0.05; f.outPoint = cuts[si] + 0.25;
  }
  // виньетка
  try {
    var vg = main.layers.addSolid([1, 1, 1], "vignette", W, H, 1, total);
    var rp = fx(vg, "ADBE Ramp");
    rp.property("ADBE Ramp-0001").setValue([960, 540]);
    rp.property("ADBE Ramp-0002").setValue([1, 1, 1]);
    rp.property("ADBE Ramp-0003").setValue([2150, 1250]);
    rp.property("ADBE Ramp-0004").setValue([0, 0, 0]);
    rp.property("ADBE Ramp-0005").setValue(2);
    vg.blendingMode = BlendingMode.MULTIPLY;
    T(vg, "op").setValue(75);
  } catch (e) {}
  // зерно плёнки
  try {
    var gr = main.layers.addSolid([0.5, 0.5, 0.5], "film grain", W, H, 1, total);
    gr.adjustmentLayer = true;
    var nz = fx(gr, "ADBE Noise");
    nz.property("ADBE Noise-0001").setValue(5);
    try { nz.property("ADBE Noise-0002").setValue(0); } catch (e2) {}
  } catch (e) {}
  // полосы кино 2.39:1
  var bt = rect(main, "letterbox top", W, 138, BLACK, [960, 69], "c"); bt.motionBlur = false;
  var bb = rect(main, "letterbox bottom", W, 138, BLACK, [960, 1011], "c"); bb.motionBlur = false;

  var rq = proj.renderQueue.items.add(main);
  var om = rq.outputModule(1);
  var tpls = ["H.264 - Match Render Settings - 40 Mbps", "H.264 - Match Render Settings - 15 Mbps"];
  for (var ti = 0; ti < tpls.length; ti++) { try { om.applyTemplate(tpls[ti]); break; } catch (e) {} }
  om.file = new File(root.fsName + "/Ertis_Devs_trailer_v2_60fps.mp4");
  proj.save(new File(root.fsName + "/Ertis_Devs_trailer_v2.aep"));
  main.openInViewer();
  app.endSuppressDialogs(false);
})();
