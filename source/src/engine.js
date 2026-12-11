/* engine.js: state, recommendation engine, recovery model, stats. No DOM access, so it can be tested in node. */

GL.num = function(v){ var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; };
GL.r2 = function(n){ return Math.round(n * 100) / 100; };
GL.uid = function(){ return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3); };
GL.gymName = function(id){ var g = GL.GYMS.filter(function(x){ return x.id === id; })[0]; return g ? g.name : id; };
GL.DAY = 86400000;
GL.localDay = function(ts){ var d = new Date(ts); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
GL.weekStart = function(ts){ var d = new Date(ts); d.setHours(0, 0, 0, 0); var dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return d.getTime(); };
GL.e1rm = function(w, r){ w = GL.num(w); r = GL.num(r); if (!w) return 0; return w * (1 + (r || 1) / 30); };
GL.fmtW = function(w){ return GL.num(w) ? GL.r2(GL.num(w)) + ' kg' : 'bodyweight'; };
GL.fmtReps = function(reps){
  if (reps.length > 1 && reps.every(function(r){ return r === reps[0]; })) return reps.length + ' × ' + reps[0];
  return reps.join(', ') + (reps.length === 1 ? ' reps' : '');
};
GL.kgToStLb = function(kg){ var lb = kg * 2.20462, st = Math.floor(lb / 14); return st + ' st ' + Math.round(lb - st * 14) + ' lb'; };

/* ---------- state ---------- */
GL.newState = function(){
  var S = {
    v: 1,
    profile: {age: 34, heightCm: 175, weightKg: 85.7, targetKg: 79.4},
    settings: {theme: 'dark', minutes: 45, weeklyTarget: 4, gym: 'roefield', restScale: 1},
    lib: {},
    templates: {},
    sessions: [],
    active: null,
    machine: {},
    body: [],
    checkins: [],
    lastBackup: 0,
    created: Date.now()
  };
  GL.LIB0.forEach(function(e){ S.lib[e.id] = JSON.parse(JSON.stringify(e)); });
  Object.keys(GL.TYPES).forEach(function(k){ S.templates[k] = GL.TYPES[k].ex.slice(); });
  GL.SEEDS.forEach(function(sd, i){
    S.sessions.push({
      id: 'imp' + i, imported: true, status: 'done', date: null, end: null,
      gym: sd.gym, type: 'imported', name: 'Imported record', ref: sd.ref, note: sd.note,
      exercises: [{exId: sd.ex, skipped: false, sets: (sd.reps.length ? sd.reps : [null]).map(function(r){
        return {w: sd.w, r: r, diff: sd.diff, warm: false, done: true};
      })}]
    });
  });
  return S;
};
/* make sure old saved data has everything newer code expects */
GL.fixState = function(S){
  var base = GL.newState();
  ['profile','settings'].forEach(function(k){ S[k] = Object.assign({}, base[k], S[k] || {}); });
  ['sessions','body','checkins'].forEach(function(k){ if (!Array.isArray(S[k])) S[k] = []; });
  if (!S.machine) S.machine = {};
  if (!S.lib) S.lib = {};
  GL.LIB0.forEach(function(e){
    if (!S.lib[e.id]) S.lib[e.id] = JSON.parse(JSON.stringify(e));
    else e.alt.forEach(function(a){ if (S.lib[e.id].alt.indexOf(a) < 0) S.lib[e.id].alt.push(a); });
  });
  if (!S.templates) S.templates = {};
  Object.keys(GL.TYPES).forEach(function(k){ if (!Array.isArray(S.templates[k])) S.templates[k] = GL.TYPES[k].ex.slice(); });
  return S;
};

/* ---------- history access ---------- */
GL.workSets = function(exEntry){
  return (exEntry.sets || []).filter(function(s){ return s.done && !s.warm && GL.num(s.r) > 0; });
};
GL.doneSessions = function(S){
  return S.sessions.filter(function(s){ return s.status === 'done' && !s.imported; })
    .sort(function(a, b){ return b.date - a.date; });
};
/* entries for one exercise, newest first. gym null = every gym. Imported records come last. */
GL.entries = function(S, exId, gym){
  var out = [];
  S.sessions.forEach(function(s, idx){
    if (s.status !== 'done') return;
    if (gym && s.gym !== gym) return;
    s.exercises.forEach(function(e){
      if (e.exId !== exId) return;
      var ws = GL.workSets(e);
      if (!ws.length) return;
      out.push({sid: s.id, date: s.date, gym: s.gym, sets: ws, imported: !!s.imported, ref: !!s.ref, note: s.note || '', idx: idx});
    });
  });
  out.sort(function(a, b){
    if (a.imported !== b.imported) return a.imported ? 1 : -1;
    if (a.imported) return a.idx - b.idx;
    return b.date - a.date;
  });
  return out;
};
GL.topWeight = function(sets){ return sets.reduce(function(m, s){ return Math.max(m, GL.num(s.w)); }, 0); };

/* ---------- double progression ---------- */
GL.recommend = function(S, exId, gym, opts){
  opts = opts || {};
  var ex = S.lib[exId], lo = ex.reps[0], hi = ex.reps[1], inc = ex.inc || 0;
  var n = opts.sets || ex.sets;
  var out = {mode: 'new', w: null, n: n, lo: lo, hi: hi, target: lo, rest: ex.rest, flag: '', text: ''};
  var prefix = '', ents = GL.entries(S, exId, gym);

  if (!ents.length) {
    var cross = GL.entries(S, exId, null)[0];
    if (cross && GL.FREE.indexOf(ex.eq) >= 0) {
      ents = [cross];
      prefix = 'At ' + GL.gymName(cross.gym) + ' (free weights are comparable): ';
    } else if (cross) {
      out.text = 'No record at ' + GL.gymName(gym) + ', and machine weights differ between gyms. Start light: choose a weight you can lift for ' + lo + '–' + hi + ' reps with about 2 reps left in the tank. (At ' + GL.gymName(cross.gym) + ' you did ' + GL.fmtW(GL.topWeight(cross.sets)) + '.)';
      return out;
    } else {
      out.text = 'New exercise: choose a weight you can lift for ' + lo + '–' + hi + ' reps with about 2 reps left in the tank.';
      return out;
    }
  }

  var real = ents.filter(function(e){ return !e.imported; });
  var clamp = function(v){ return Math.max(lo, Math.min(hi, v)); };

  if (!real.length) {
    var refs = ents.filter(function(e){ return e.ref; });
    if (!refs.length) refs = ents;
    refs = refs.slice().sort(function(a, b){ return GL.topWeight(b.sets) - GL.topWeight(a.sets); });
    var e0 = refs[0], tw0 = GL.topWeight(e0.sets);
    var reps0 = e0.sets.filter(function(s){ return GL.num(s.w) === tw0; }).map(function(s){ return GL.num(s.r); });
    var d0 = e0.sets[e0.sets.length - 1].diff;
    out.mode = 'imported'; out.w = tw0; out.target = clamp(Math.min.apply(null, reps0));
    out.text = prefix + 'Imported record: ' + GL.fmtW(tw0) + ' for ' + GL.fmtReps(reps0) + (d0 ? ' (' + d0 + ')' : '') +
      '. This is a starting point, not a maximum. Try ' + GL.fmtW(tw0) + ' for ' + n + ' × ' + out.target + ' and see how it feels.';
    return decorate(out);
  }

  var last = real[0];
  var tw = GL.topWeight(last.sets);
  var ts = last.sets.filter(function(s){ return GL.num(s.w) === tw; });
  var reps = ts.map(function(s){ return GL.num(s.r); });
  var minR = Math.min.apply(null, reps), maxR = Math.max.apply(null, reps);
  var finalSet = last.sets[last.sets.length - 1];
  var lastDiff = finalSet.diff || 'moderate';
  var failedAny = last.sets.some(function(s){ return s.diff === 'failed'; });
  var mean = reps.reduce(function(a, b){ return a + b; }, 0) / reps.length;
  var said = prefix + 'Last session: ' + GL.fmtW(tw) + ' for ' + GL.fmtReps(reps) + '. ';
  var struggled = function(e){
    if (!e) return false;
    var w = GL.topWeight(e.sets);
    var rr = e.sets.filter(function(s){ return GL.num(s.w) === w; }).map(function(s){ return GL.num(s.r); });
    var m = rr.reduce(function(a, b){ return a + b; }, 0) / rr.length;
    return m < lo || e.sets.some(function(s){ return s.diff === 'failed'; });
  };
  var prev = real[1];
  var allHi = ts.length >= n && minR >= hi;
  out.w = tw;

  if (allHi && !failedAny && lastDiff !== 'hard') {
    if (inc > 0) {
      out.mode = 'inc'; out.w = GL.r2(tw + inc); out.target = lo;
      out.text = said + 'You hit ' + hi + ' reps on every set and the last one was ' + lastDiff + '. Go up to ' + GL.fmtW(out.w) + ' and aim for ' + n + ' × ' + lo + '.';
    } else {
      out.mode = 'hold'; out.target = hi;
      out.text = said + 'You are at the top of the rep range. Slow the tempo or add load when you are ready, otherwise keep building reps.';
    }
  } else if ((failedAny && minR < lo) || (lastDiff === 'failed')) {
    if (struggled(prev) && prev && GL.topWeight(prev.sets) === tw && inc > 0) {
      out.mode = 'reduce'; out.w = GL.r2(Math.max(0, tw - inc)); out.target = lo;
      out.text = said + 'That is two sessions struggling at this weight. Drop to ' + GL.fmtW(out.w) + ' and aim for ' + n + ' × ' + lo + ', then build back up.';
    } else {
      out.mode = 'rest'; out.target = lo; out.rest = ex.rest + 30;
      out.text = said + 'A set failed. Stay at ' + GL.fmtW(tw) + ', rest 30 seconds longer and aim for ' + n + ' × ' + lo + '.';
    }
  } else if (maxR - minR >= 4) {
    out.mode = 'rest'; out.target = Math.max(lo, minR); out.rest = ex.rest + 30;
    out.text = said + 'Your reps dropped a lot across the sets. Stay at ' + GL.fmtW(tw) + ' and rest 30 seconds longer between sets.';
  } else if (lastDiff === 'hard') {
    out.mode = 'hold-hard'; out.target = clamp(minR);
    out.text = said + 'The final set was hard, so stay at ' + GL.fmtW(tw) + ' and match ' + n + ' × ' + out.target + ' before moving up.';
  } else {
    out.mode = 'hold'; out.target = clamp(minR + 1);
    out.text = said + 'Stay at ' + GL.fmtW(tw) + ' today and aim for ' + n + ' × ' + out.target + '.';
  }

  /* decline over three sessions: volume strictly falling by more than 3% each time */
  if (real.length >= 3) {
    var vol = function(e){ return e.sets.reduce(function(a, s){ return a + GL.num(s.w) * GL.num(s.r); }, 0) || e.sets.reduce(function(a, s){ return a + GL.num(s.r); }, 0); };
    var v0 = vol(real[0]), v1 = vol(real[1]), v2 = vol(real[2]);
    if (v0 < v1 * 0.97 && v1 < v2 * 0.97) {
      out.flag = 'dip';
      out.text += ' Performance here has dipped three sessions in a row, so consider a lighter week or extra recovery.';
    }
  }
  return decorate(out);

  function decorate(o){
    if (opts.lighter) {
      if (o.mode === 'inc') {
        o.mode = 'hold'; o.w = tw; o.target = lo;
        o.text = said + 'You earned an increase, but hold ' + GL.fmtW(tw) + ' on an easier day and aim for ' + n + ' × ' + lo + '.';
      }
      o.text = 'Easier day (from your check-in): ' + o.text;
    }
    return o;
  }
};

/* ---------- recovery model (estimates only) ---------- */
GL.muscleStatus = function(S, now){
  now = now || Date.now();
  var out = {};
  GL.MUSCLES.forEach(function(m){ out[m] = {last: 0, load: 0, hours: Infinity, state: 'ready'}; });
  S.sessions.forEach(function(s){
    if (s.imported || !s.date || s.date > now) return;
    s.exercises.forEach(function(e){
      var ws = GL.workSets(e); if (!ws.length || !S.lib[e.exId]) return;
      var ex = S.lib[e.exId], t = s.end || s.date;
      if (now - t < 3 * GL.DAY) {
        out[ex.p].load += ws.length;
        ex.s.forEach(function(m){ if (out[m]) out[m].load += ws.length * 0.5; });
      }
      if (t > out[ex.p].last) out[ex.p].last = t;
    });
  });
  GL.MUSCLES.forEach(function(m){
    var o = out[m];
    if (o.last) o.hours = (now - o.last) / 3600000;
    if (o.hours < 24) o.state = 'recovering';
    else if (o.hours < 48) o.state = o.load >= 8 ? 'recovering' : 'partial';
    else if (o.hours < 72 && o.load >= 8) o.state = 'partial';
  });
  return out;
};

/* ---------- picking the session ---------- */
GL.agoText = function(ts, now){
  var d = Math.round((GL.weekStart(now) === GL.weekStart(ts) ? 0 : 0) + (new Date(GL.localDay(now)) - new Date(GL.localDay(ts))) / GL.DAY);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago';
};
GL.pickSession = function(S, gym, now){
  now = now || Date.now();
  if (gym === 'home') return {type: 'abs', why: 'Home selected: bodyweight abs and push-ups.', lighter: false};
  var done = GL.doneSessions(S).filter(function(s){ return GL.CYCLE.indexOf(s.type) >= 0; });
  var last = done[0], next = 'ua', why;
  if (last) {
    next = GL.CYCLE[(GL.CYCLE.indexOf(last.type) + 1) % 4];
    why = 'You did ' + GL.TYPES[last.type].name + ' ' + GL.agoText(last.date, now) + ', so ' + GL.TYPES[next].name + ' is next in your rotation.';
  } else why = 'Starting your rotation with Upper body A.';
  var st = GL.muscleStatus(S, now);
  var legsTired = st.Quads.hours < 36 || st.Hamstrings.hours < 36;
  var upperTired = st.Chest.hours < 36 && (st.Shoulders.hours < 36 || st.Back.hours < 36);
  var pickOther = function(a, b){
    var lastOf = done.filter(function(s){ return s.type === a || s.type === b; })[0];
    return lastOf && lastOf.type === a ? b : a;
  };
  if (GL.TYPES[next].lower && legsTired) {
    next = pickOther('ua', 'ub');
    why = 'You trained legs recently. Today\'s session prioritises chest, shoulders and arms (' + GL.TYPES[next].name + ').';
  } else if (!GL.TYPES[next].lower && upperTired) {
    next = pickOther('la', 'lb');
    why = 'You trained your upper body recently, so today is ' + GL.TYPES[next].name + '.';
  }
  var lighter = false;
  if (last && (now - last.date) / GL.DAY >= 10) {
    lighter = true;
    why += ' It has been ' + Math.round((now - last.date) / GL.DAY) + ' days, so keep it lighter to ease back in.';
  }
  return {type: next, why: why, lighter: lighter};
};

/* ---------- building a workout ---------- */
GL.exMinutes = function(S, exId, n){ var ex = S.lib[exId]; return 1.5 + n * (0.75 + ex.rest / 60); };
GL.tpl = function(S, type){ return (S.templates && S.templates[type]) || GL.TYPES[type].ex; };
GL.build = function(S, type, gym, minutes, opts){
  opts = opts || {};
  var now = opts.now || Date.now(), notes = [];
  var items = [], used = {}, tpl = GL.tpl(S, type), skip = opts.skip || [], swaps = opts.swaps || {};
  var baseIds = tpl.filter(function(id){ return skip.indexOf(id) < 0; }).map(function(id){ return swaps[id] || id; });
  tpl.forEach(function(from){
    if (skip.indexOf(from) >= 0) return;
    var id = swaps[from] || from, ex = S.lib[id]; if (!ex) return;
    if (ex.gyms.indexOf(gym) < 0) {
      var alt = null;
      for (var i = 0; i < ex.alt.length; i++) {
        var a = S.lib[ex.alt[i]];
        if (a && a.gyms.indexOf(gym) >= 0 && !used[a.id] && baseIds.indexOf(a.id) < 0) { alt = a.id; break; }
      }
      if (!alt) { notes.push(ex.name + ' is not available at ' + GL.gymName(gym) + ' and has no alternative, so it was left out.'); return; }
      notes.push(ex.name + ' is not available at ' + GL.gymName(gym) + ', so ' + S.lib[alt].name + ' replaces it.');
      id = alt;
    }
    if (used[id]) return;
    used[id] = 1; items.push({id: id, from: from});
  });
  var st = GL.muscleStatus(S, now), fresh = [], tired = [];
  items.forEach(function(it){ (st[S.lib[it.id].p].state === 'recovering' ? tired : fresh).push(it); });
  if (tired.length && fresh.length) notes.push('Moved to the end because the muscles are still recovering: ' + tired.map(function(i){ return S.lib[i.id].name; }).join(', ') + '.');
  items = fresh.concat(tired);

  var list = items.map(function(it){
    var n = opts.lighter ? 2 : S.lib[it.id].sets;
    return {exId: it.id, from: it.from, n: n};
  });
  var total = function(){ return list.reduce(function(a, e){ return a + GL.exMinutes(S, e.exId, e.n); }, 0); };
  if (total() > minutes && minutes <= 30) list.forEach(function(e){ e.n = Math.min(e.n, 2); });
  var floor = minutes <= 20 ? 2 : 3, dropped = [];
  while (total() > minutes && list.length > floor) dropped.push(S.lib[list.pop().exId].name);
  if (dropped.length) notes.push('Left out to fit ' + minutes + ' minutes: ' + dropped.join(', ') + '.');

  var exercises = list.map(function(e){
    var rec = GL.recommend(S, e.exId, gym, {lighter: opts.lighter, sets: e.n});
    var mx = GL.makeExercise(S, e.exId, rec); mx.from = e.from; return mx;
  });
  var dips = exercises.filter(function(e){ return e.rec.flag === 'dip'; }).length;
  if (dips >= 2) notes.push('Several exercises have dipped for three sessions in a row. A lighter week might help.');
  return {exercises: exercises, notes: notes, minutes: Math.round(total())};
};
GL.makeExercise = function(S, exId, rec){
  var sets = [];
  for (var i = 0; i < rec.n; i++) sets.push({w: rec.w == null ? '' : rec.w, r: rec.target, diff: null, warm: false, done: false});
  return {exId: exId, skipped: false, rec: {mode: rec.mode, text: rec.text, w: rec.w, n: rec.n, target: rec.target, rest: rec.rest, flag: rec.flag}, sets: sets};
};
GL.warmupWeight = function(S, exId, w){
  var ex = S.lib[exId], step = ex.inc > 0 ? ex.inc : 2.5, x = GL.num(w) * 0.5;
  return Math.max(step, Math.round(x / step) * step);
};
/* in-workout: fit the remaining, not-yet-started exercises into minutesLeft */
GL.shortOnTime = function(S, session, minutesLeft){
  var rem = session.exercises.filter(function(e){ return !e.skipped && !e.sets.some(function(s){ return s.done; }); });
  var est = function(){ return rem.reduce(function(a, e){ return a + (e.dropped ? 0 : GL.exMinutes(S, e.exId, e.sets.length)); }, 0); };
  var reduced = 0, dropped = 0;
  rem.forEach(function(e){ while (est() > minutesLeft && e.sets.length > 2) { e.sets.pop(); reduced++; } });
  for (var i = rem.length - 1; i >= 1 && est() > minutesLeft; i--) { rem[i].skipped = true; rem[i].dropped = true; dropped++; }
  return {reduced: reduced, dropped: dropped, left: Math.round(est())};
};

/* ---------- safety ---------- */
GL.safety = function(ci){
  if (!ci) return {stop: false, lighter: false, msg: ''};
  if (ci.symptoms && ci.symptoms.length) {
    return {stop: true, lighter: false, msg: 'You reported: ' + ci.symptoms.join(', ') + '. Please do not train through this. Rest, and speak to a doctor or call NHS 111 if it continues. If it is severe or sudden (for example chest pain or fainting), call 999.'};
  }
  var low = [];
  if (ci.fatigue >= 4) low.push('high fatigue');
  if (ci.soreness >= 4) low.push('high soreness');
  if (ci.sleep <= 2) low.push('poor sleep');
  if (ci.energy <= 2) low.push('low energy');
  if (low.length) return {stop: false, lighter: true, msg: 'You reported ' + low.join(' and ') + '. Today is planned as an easier session: fewer sets and no weight increases.'};
  return {stop: false, lighter: false, msg: ''};
};
GL.todayCheckin = function(S, now){
  var day = GL.localDay(now || Date.now()), c = S.checkins.filter(function(x){ return x.day === day; });
  return c.length ? c[c.length - 1] : null;
};

/* ---------- stats ---------- */
GL.liveSessions = function(S){ return S.sessions.filter(function(s){ return !s.imported && s.date && (s.status === 'done' || s.status === 'active'); }); };
GL.weekSets = function(S, ts){
  var ws = GL.weekStart(ts), we = ws + 7 * GL.DAY, out = {};
  GL.MUSCLES.forEach(function(m){ out[m] = 0; });
  GL.liveSessions(S).forEach(function(s){
    if (s.date < ws || s.date >= we) return;
    s.exercises.forEach(function(e){
      var n = GL.workSets(e).length; if (!n || !S.lib[e.exId]) return;
      var ex = S.lib[e.exId];
      out[ex.p] += n; ex.s.forEach(function(m){ if (out[m] !== undefined) out[m] += n * 0.5; });
    });
  });
  return out;
};
GL.weeks = function(S, now, k){
  var start = GL.weekStart(now), out = [];
  for (var i = k - 1; i >= 0; i--) {
    var ws = new Date(start); ws.setDate(ws.getDate() - 7 * i);
    var a = ws.getTime(), b = new Date(a); b.setDate(b.getDate() + 7);
    var row = {start: a, sessions: 0, sets: 0, tonnage: 0};
    S.sessions.forEach(function(s){
      if (s.imported || s.status !== 'done' || s.date < a || s.date >= b.getTime()) return;
      row.sessions++;
      s.exercises.forEach(function(e){ GL.workSets(e).forEach(function(x){ row.sets++; row.tonnage += GL.num(x.w) * GL.num(x.r); }); });
    });
    out.push(row);
  }
  return out;
};
GL.neglected = function(S, now){
  var from = now - 14 * GL.DAY, sets = {};
  GL.MUSCLES.forEach(function(m){ sets[m] = 0; });
  GL.liveSessions(S).forEach(function(s){
    if (s.date < from || s.date > now) return;
    s.exercises.forEach(function(e){
      var n = GL.workSets(e).length; if (!n || !S.lib[e.exId]) return;
      sets[S.lib[e.exId].p] += n; S.lib[e.exId].s.forEach(function(m){ if (sets[m] !== undefined) sets[m] += n * 0.5; });
    });
  });
  var anyHistory = GL.doneSessions(S).length >= 2;
  if (!anyHistory) return [];
  return GL.MUSCLES.filter(function(m){ return GL.TARGETS[m] > 0 && sets[m] / 2 < GL.TARGETS[m] * 0.5; })
    .map(function(m){ return {muscle: m, perWeek: Math.round(sets[m] / 2 * 10) / 10, target: GL.TARGETS[m]}; });
};
/* personal records. Imported records set the bar but are not shown as new PRs. */
GL.prs = function(S){
  var score = function(w, r){ return GL.num(w) > 0 ? GL.e1rm(w, r) : GL.num(r); };
  var best = {}, events = [], key = function(ex, g){ return ex + '|' + g; };
  S.sessions.forEach(function(s){
    if (!s.imported || s.status !== 'done') return;
    s.exercises.forEach(function(e){ e.sets.forEach(function(x){
      if (x.warm) return; var k = key(e.exId, s.gym);
      best[k] = Math.max(best[k] || 0, score(x.w, x.r));
    }); });
  });
  var real = GL.doneSessions(S).slice().reverse();
  var table = {};
  real.forEach(function(s){
    s.exercises.forEach(function(e){
      var ws = GL.workSets(e); if (!ws.length) return;
      var k = key(e.exId, s.gym), top = ws[0], ts = -1;
      ws.forEach(function(x){ var sc = score(x.w, x.r); if (sc > ts) { ts = sc; top = x; } });
      if (best[k] === undefined) best[k] = 0;
      var first = !table[k]; table[k] = true;
      if (ts > best[k] * 1.005) {
        if (best[k] > 0 || !first) events.push({date: s.date, exId: e.exId, gym: s.gym, w: GL.num(top.w), r: GL.num(top.r)});
        best[k] = ts;
      }
    });
  });
  return events.reverse();
};
/* best lifts per exercise and gym, including imported ones */
GL.bests = function(S, exId, gym){
  var res = null;
  S.sessions.forEach(function(s){
    if (s.status !== 'done' || (gym && s.gym !== gym)) return;
    s.exercises.forEach(function(e){
      if (e.exId !== exId) return;
      e.sets.forEach(function(x){
        if (x.warm || !x.done) return;
        var w = GL.num(x.w), r = GL.num(x.r), sc = w ? GL.e1rm(w, r) : r;
        if (!res || sc > res.score) res = {score: sc, w: w, r: r, gym: s.gym, imported: !!s.imported, date: s.date};
      });
    });
  });
  return res;
};
/* top-set series for the strength chart */
GL.series = function(S, exId, gym){
  var pts = [];
  GL.doneSessions(S).slice().reverse().forEach(function(s){
    if (s.gym !== gym) return;
    s.exercises.forEach(function(e){
      if (e.exId !== exId) return;
      var ws = GL.workSets(e); if (!ws.length) return;
      var tw = GL.topWeight(ws), top = ws.filter(function(x){ return GL.num(x.w) === tw; });
      var reps = Math.max.apply(null, top.map(function(x){ return GL.num(x.r); }));
      pts.push({date: s.date, w: tw, r: reps, v: tw || reps});
    });
  });
  return pts;
};
GL.trend = function(S, now){
  now = now || Date.now();
  var pts = S.body.filter(function(b){ return GL.num(b.weight) > 0 && b.date >= now - 28 * GL.DAY; }).sort(function(a, b){ return a.date - b.date; });
  var latest = S.body.filter(function(b){ return GL.num(b.weight) > 0; }).sort(function(a, b){ return b.date - a.date; })[0];
  var res = {latest: latest ? GL.num(latest.weight) : null, perWeek: null};
  if (pts.length >= 2 && pts[pts.length - 1].date - pts[0].date >= 3 * GL.DAY) {
    var xs = pts.map(function(p){ return (p.date - pts[0].date) / GL.DAY; }), ys = pts.map(function(p){ return GL.num(p.weight); });
    var mx = xs.reduce(function(a, b){ return a + b; }, 0) / xs.length, my = ys.reduce(function(a, b){ return a + b; }, 0) / ys.length;
    var num = 0, den = 0; xs.forEach(function(x, i){ num += (x - mx) * (ys[i] - my); den += (x - mx) * (x - mx); });
    if (den > 0) res.perWeek = num / den * 7;
  }
  return res;
};
