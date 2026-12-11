/* ui_events.js: render loop and event handling */
function render(){
  var y = window.scrollY, a = activeSession(), h = '';
  var gs = $('gym'); gs.innerHTML = gymOptions(S.settings.gym); gs.disabled = !!a;
  document.documentElement.setAttribute('data-gt', S.settings.theme);
  if (UI.checkin) h = vCheckin();
  else if (UI.summary) h = vSummary();
  else if (UI.view === 'home') h = vHome();
  else if (UI.view === 'train') h = a ? vLive(a) : vStart();
  else if (UI.view === 'history') h = vHistory();
  else if (UI.view === 'progress') h = vProgress();
  else h = vMore();
  var keep = {};
  ['bk', 'bw', 'bwa', 'addex', 'cts', 'altsel'].forEach(function(id){ if ($(id)) keep[id] = $(id).value; });
  $('app').innerHTML = h;
  Object.keys(keep).forEach(function(id){ if ($(id)) $(id).value = keep[id]; });
  Array.prototype.forEach.call(document.querySelectorAll('nav button'), function(b){
    if (b.dataset.v === UI.view && !UI.checkin && !UI.summary) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    if (b.dataset.v === 'train') b.classList.toggle('live', !!a);
  });
  window.scrollTo(0, y); tick();
}
function top(){ window.scrollTo(0, 0); }

function startWorkout(force, empty){
  var p = todayPlan(), now = Date.now(), ses;
  if (empty) ses = {id: GL.uid(), date: now, end: null, gym: p.gym, type: 'custom', name: 'Workout', status: 'active', minutes: 0, lighter: false, notes: [], exercises: []};
  else {
    var lighter = p.lighter || !!force;
    var b = force ? GL.build(S, p.type, p.gym, p.minutes, {lighter: true, now: now, swaps: UI.swaps, skip: UI.skip}) : p.b;
    ses = {id: GL.uid(), date: now, end: null, gym: p.gym, type: p.type, name: GL.TYPES[p.type].name, status: 'active', minutes: p.minutes, lighter: lighter, notes: b.notes, exercises: b.exercises};
  }
  UI.swaps = {}; UI.skip = []; UI.pswap = null; UI.perm = false;
  S.sessions.push(ses); S.active = ses.id; save(); UI.view = 'train'; UI.short = false; UI.symp = false; UI.swap = null; render(); top();
}
function finishWorkout(){
  var a = activeSession(); if (!a) return;
  var kept = [], work = 0;
  a.exercises.forEach(function(e){
    var sets = e.sets.filter(function(s){ return s.warm ? s.done : (s.done || num(s.r) > 0); });
    sets.forEach(function(s){ s.done = true; });
    if (!sets.length) return;
    e.skipped = false; e.sets = sets; work += sets.filter(function(s){ return !s.warm; }).length; kept.push(e);
  });
  if (!work) { toast('Log at least one set first, or use Discard.'); return; }
  a.exercises = kept; a.status = 'done'; a.end = Date.now(); S.active = null; restEnd = 0;
  save(); UI.summary = a.id; UI.short = false; UI.symp = false; render(); top();
}
function todayEntry(base, symptoms, note){
  var now = Date.now();
  return {id: GL.uid(), date: now, day: GL.localDay(now), sleep: base.sleep, energy: base.energy, soreness: base.soreness, fatigue: base.fatigue, symptoms: symptoms, note: note || ''};
}

$('app').addEventListener('click', function(ev){
  var b = ev.target.closest('[data-act]'); if (!b) return;
  var act = b.dataset.act, d = b.dataset, ses = d.s ? sessionById(d.s) : null, e = ses && d.e !== undefined ? ses.exercises[+d.e] : null;
  var live = ses && ses.status === 'active';
  switch (act) {
    case 'goto': UI.view = d.v; if (d.s) { if (d.v === 'more') UI.more = d.s; if (d.v === 'progress') UI.progress = d.s; } UI.edit = null; UI.summary = null; UI.checkin = false; render(); top(); break;
    case 'minutes': UI.minutes = +d.m; render(); break;
    case 'start': startWorkout(!!d.force, false); break;
    case 'startempty': startWorkout(false, true); break;
    case 'tick': {
      var s = e.sets[+d.j], ex = S.lib[e.exId];
      if (!s.done && !(num(s.r) > 0)) { toast('Enter the reps first.'); break; }
      if (!s.done && !s.warm && ex.inc > 0 && !(num(s.w) > 0)) { toast('Enter the weight first.'); break; }
      s.done = !s.done; save(); render();
      if (s.done && live) startRest(s.warm ? 30 : Math.round(((e.rec && e.rec.rest) || ex.rest) * 1));
      break; }
    case 'diff': { var s2 = e.sets[+d.j]; s2.diff = s2.diff === d.d ? null : d.d; save(); render(); break; }
    case 'addset': {
      var ws = e.sets.filter(function(x){ return !x.warm; }), l = ws[ws.length - 1] || {w: e.rec ? (e.rec.w == null ? '' : e.rec.w) : '', r: e.rec ? e.rec.target : ''};
      e.sets.push({w: l.w, r: l.r, diff: null, warm: false, done: false}); save(); render(); break; }
    case 'repeat': {
      var ws2 = e.sets.filter(function(x){ return !x.warm; }), l2 = ws2[ws2.length - 1];
      if (!l2 || !(num(l2.r) > 0)) { toast('Fill in a set first, then repeat it.'); break; }
      e.sets.push({w: l2.w, r: l2.r, diff: null, warm: false, done: true}); save(); render();
      if (live) startRest((e.rec && e.rec.rest) || S.lib[e.exId].rest);
      break; }
    case 'rmset': if (e.sets.length > 1) { e.sets.pop(); save(); render(); } break;
    case 'warm': {
      if (e.sets.length && e.sets[0].warm) { toast('Warm-up already added.'); break; }
      var work = e.sets.filter(function(x){ return !x.warm; }), ww = work.length ? work[0].w : '';
      e.sets.unshift({w: num(ww) > 0 ? GL.warmupWeight(S, e.exId, ww) : '', r: 8, diff: null, warm: true, done: false}); save(); render(); break; }
    case 'swap': UI.swap = UI.swap === d.s + ':' + d.e ? null : d.s + ':' + d.e; render(); break;
    case 'doswap': case 'doswapany': {
      var nx = act === 'doswapany' ? (b.parentNode.querySelector('.anysel') || {}).value : d.x;
      if (!nx) break;
      if (e.sets.some(function(x){ return x.done; })) { toast('This exercise already has logged sets.'); break; }
      var rec = GL.recommend(S, nx, ses.gym, {lighter: ses.lighter, sets: e.sets.filter(function(x){ return !x.warm; }).length || 3});
      var nex = GL.makeExercise(S, nx, rec), oldFrom = e.from || e.exId; nex.from = oldFrom;
      if (UI.perm && live && S.templates[ses.type]) {
        var ti = S.templates[ses.type].indexOf(oldFrom);
        if (ti >= 0) { S.templates[ses.type][ti] = nx; nex.from = nx; toast('Saved as your default for ' + ses.name + '.'); }
      }
      ses.exercises[+d.e] = nex; UI.swap = null; save(); render(); break; }
    case 'pswap': UI.pswap = UI.pswap === d.f ? null : d.f; render(); break;
    case 'ppick': case 'ppickany': {
      var px = act === 'ppickany' ? (b.parentNode.querySelector('.anysel') || {}).value : d.x;
      if (!px) break;
      var pt = todayPlan().type, tpl = S.templates[pt];
      if (UI.perm && tpl && tpl.indexOf(d.f) >= 0) { tpl[tpl.indexOf(d.f)] = px; delete UI.swaps[d.f]; toast('Saved as your default for ' + GL.TYPES[pt].name + '.'); }
      else UI.swaps[d.f] = px;
      UI.pswap = null; save(); render(); break; }
    case 'pskip': UI.skip.push(d.f); UI.pswap = null; render(); break;
    case 'prestore': UI.skip = UI.skip.filter(function(x){ return x !== d.f; }); render(); break;
    case 'rest': startRest(+d.sec); break;
    case 'restcustom': { var cs = Math.round(num($('cts').value)); if (cs >= 5 && cs <= 3600) startRest(cs); else toast('Enter 5 to 3600 seconds.'); break; }
    case 'tmove': { var tl = S.templates[d.t], ti2 = +d.i, tj = ti2 + (+d.d); if (tj >= 0 && tj < tl.length) { var tmp = tl[ti2]; tl[ti2] = tl[tj]; tl[tj] = tmp; UI.tswap = null; save(); render(); } break; }
    case 'tswap': UI.tswap = UI.tswap === d.t + ':' + d.i ? null : d.t + ':' + d.i; render(); break;
    case 'tpick': case 'tpickany': {
      var tx = act === 'tpickany' ? (b.parentNode.querySelector('.anysel') || {}).value : d.x;
      if (tx && S.templates[d.t].indexOf(tx) < 0) { S.templates[d.t][+d.i] = tx; UI.tswap = null; save(); render(); } else if (tx) toast('Already in this session.');
      break; }
    case 'trm': S.templates[d.t].splice(+d.i, 1); UI.tswap = null; save(); render(); break;
    case 'tadd': { var tv = $('tadd-' + d.t).value; if (tv) { S.templates[d.t].push(tv); save(); render(); } break; }
    case 'treset': arm('tr' + d.t, function(){ S.templates[d.t] = GL.TYPES[d.t].ex.slice(); UI.tswap = null; save(); render(); }); break;
    case 'altrm': { var lx = S.lib[UI.libEdit]; lx.alt = lx.alt.filter(function(a){ return a !== d.a; }); save(); render(); break; }
    case 'altadd': { var lx2 = S.lib[UI.libEdit], av = $('altsel') && $('altsel').value; if (av && lx2.alt.indexOf(av) < 0) { lx2.alt.push(av); save(); render(); } break; }
    case 'skip':
      if (live) {
        if (e.sets.some(function(x){ return x.done; })) { toast('This exercise has logged sets. Finish the workout to keep them.'); break; }
        e.skipped = true;
      } else ses.exercises.splice(+d.e, 1);
      save(); render(); break;
    case 'unskip': e.skipped = false; e.dropped = false; save(); render(); break;
    case 'addex': {
      var id = $('addex') && $('addex').value; if (!id) break;
      var r = GL.recommend(S, id, ses.gym, {lighter: ses.lighter});
      ses.exercises.push(GL.makeExercise(S, id, r)); save(); render(); break; }
    case 'finish': finishWorkout(); break;
    case 'discard': arm('discard', function(){ var a = activeSession(); S.sessions = S.sessions.filter(function(x){ return x !== a; }); S.active = null; restEnd = 0; save(); render(); }); break;
    case 'shortbtn': UI.short = !UI.short; UI.symp = false; render(); break;
    case 'doshort': { var a2 = activeSession(), res = GL.shortOnTime(S, a2, +d.m); UI.short = false; save(); render(); toast(res.dropped || res.reduced ? 'Trimmed: ' + res.dropped + ' exercise(s) dropped, ' + res.reduced + ' set(s) removed.' : 'No changes needed, you have time.'); break; }
    case 'sympbtn': UI.symp = !UI.symp; UI.short = false; UI.sympSel = []; render(); break;
    case 'savesymp': {
      if (!UI.sympSel.length) { toast('Tick what you are noticing first.'); break; }
      var a3 = activeSession(); a3.symptoms = UI.sympSel.slice();
      S.checkins.push(todayEntry(GL.todayCheckin(S) || {sleep: 3, energy: 3, soreness: 2, fatigue: 2}, UI.sympSel.slice(), 'Reported during a workout'));
      UI.symp = false; UI.sympSel = []; save(); render(); top(); break; }
    case 'checkin': {
      var c = GL.todayCheckin(S); UI.ciDraft = c ? {sleep: c.sleep, energy: c.energy, soreness: c.soreness, fatigue: c.fatigue, symptoms: c.symptoms.slice(), note: ''} : null;
      UI.checkin = true; render(); top(); break; }
    case 'cival': UI.ciDraft[d.k] = +d.n; render(); break;
    case 'saveci': {
      var dr = UI.ciDraft, day = GL.localDay(Date.now());
      S.checkins = S.checkins.filter(function(x){ return x.day !== day; });
      S.checkins.push(todayEntry(dr, dr.symptoms.slice(), dr.note));
      var sf = GL.safety(dr); UI.checkin = false; UI.ciDraft = null; save(); render(); top();
      toast(sf.stop ? 'Saved. Please rest today.' : 'Check-in saved.'); break; }
    case 'cancelci': UI.checkin = false; UI.ciDraft = null; render(); break;
    case 'closesummary': UI.summary = null; UI.view = 'home'; render(); top(); break;
    case 'openses': UI.edit = d.s; render(); top(); break;
    case 'closeedit': UI.edit = null; render(); break;
    case 'delses': arm('del' + d.s, function(){ S.sessions = S.sessions.filter(function(x){ return x.id !== d.s; }); if (S.active === d.s) S.active = null; UI.edit = null; save(); render(); }); break;
    case 'psub': UI.progress = d.s; render(); break;
    case 'msub': UI.more = d.s; UI.libEdit = null; render(); break;
    case 'gymsel': UI.gymSel = d.g; render(); break;
    case 'addbody': {
      var wv = num($('bw').value), wa = num($('bwa').value);
      if (!wv && !wa) { toast('Enter a weight or a waist measurement.'); break; }
      S.body.push({id: GL.uid(), date: Date.now(), weight: wv || '', waist: wa || ''}); save(); render(); toast('Saved.'); break; }
    case 'delbody': arm('b' + d.id, function(){ S.body = S.body.filter(function(x){ return x.id !== d.id; }); save(); render(); }); break;
    case 'libedit': UI.libEdit = d.x; render(); top(); break;
    case 'libclose': UI.libEdit = null; render(); break;
    case 'newex': {
      var nid = 'x' + GL.uid();
      S.lib[nid] = {id: nid, name: 'New exercise', p: 'Chest', s: [], eq: 'machine', inc: 2.5, reps: [8, 12], sets: 3, rest: 90, alt: [], gyms: ['roefield', 'padiham', 'peters'], note: ''};
      UI.libEdit = nid; save(); render(); top(); break; }
    case 'dljson': S.lastBackup = Date.now(); save(); downloadText('fitcoach-backup-' + GL.localDay(Date.now()) + '.json', JSON.stringify(S, null, 1), 'application/json'); render(); break;
    case 'cpjson': S.lastBackup = Date.now(); save(); copyText(JSON.stringify(S), 'Backup copied. Paste it somewhere safe.'); render(); break;
    case 'dlcsv': downloadText('fitcoach-history-' + GL.localDay(Date.now()) + '.csv', toCSV(), 'text/csv'); break;
    case 'cpcsv': copyText(toCSV(), 'CSV copied.'); break;
    case 'restore': arm('restore', function(){
      try {
        var o = JSON.parse($('bk').value);
        if (!o || !Array.isArray(o.sessions) || !o.lib) throw new Error('bad');
        S = GL.fixState(o); save(); UI.edit = null; UI.libEdit = null; render(); toast('Backup restored.');
      } catch (err) { toast('That is not a valid backup.'); }
    }); break;
    case 'persist':
      try { navigator.storage.persist().then(function(ok){ toast(ok ? 'The browser will keep your data.' : 'The browser did not promise that. Keep regular backups.'); }); } catch (err) { toast('Not supported here. Keep regular backups.'); }
      break;
    case 'wipe': arm('wipe', function(){ S = GL.newState(); save(); UI.edit = null; UI.libEdit = null; UI.summary = null; render(); toast('All data deleted.'); }); break;
  }
});

$('app').addEventListener('input', function(ev){
  var t = ev.target, f = t.dataset.f; if (!f) return;
  var d = t.dataset;
  if (f === 'set') { var s = sessionById(d.s), st = s.exercises[+d.e].sets[+d.j]; st[d.k] = t.value; save(); }
  else if (f === 'mach') { S.machine[d.k] = t.value; save(); }
  else if (f === 'sdate') {
    var ss = sessionById(d.s);
    if (t.value) { var nd = new Date(t.value + 'T12:00:00').getTime(); if (!isNaN(nd)) { var dur = ss.date && ss.end ? ss.end - ss.date : 0; ss.date = nd; if (dur) ss.end = nd + dur; else if (!ss.imported) ss.end = nd + 45 * 60000; save(); } }
    else if (ss.imported) { ss.date = null; ss.end = null; save(); }
  }
  else if (f === 'lib') { S.lib[UI.libEdit][d.k] = t.value; save(); }
  else if (f === 'libnum') {
    var x = S.lib[UI.libEdit], v = num(t.value);
    if (d.k === 'lo') { if (v >= 1 && v <= x.reps[1]) x.reps[0] = v; }
    else if (d.k === 'hi') { if (v >= x.reps[0]) x.reps[1] = v; }
    else if (d.k === 'sets') { if (v >= 1 && v <= 10) x.sets = Math.round(v); }
    else if (d.k === 'rest') { if (v >= 10 && v <= 600) x.rest = Math.round(v); }
    else if (d.k === 'inc') { if (v >= 0) x.inc = v; }
    save();
  }
  else if (f === 'prof') { S.profile[d.k] = num(t.value); save(); }
  else if (f === 'sett') { var n = Math.round(num(t.value)); if (n >= 1 && n <= 7) { S.settings[d.k] = n; save(); } }
});
$('app').addEventListener('change', function(ev){
  var t = ev.target, f = t.dataset.f; if (!f) return;
  var d = t.dataset;
  if (f === 'type') { UI.type = t.value; UI.swaps = {}; UI.skip = []; UI.pswap = null; render(); }
  else if (f === 'perm') { UI.perm = t.checked; }
  else if (f === 'sgym') { sessionById(d.s).gym = t.value; save(); render(); }
  else if (f === 'exsel') { UI.exSel = t.value; UI.gymSel = null; render(); }
  else if (f === 'libsel') { S.lib[UI.libEdit][d.k] = t.value; save(); render(); }
  else if (f === 'libgym') {
    var x = S.lib[UI.libEdit], i = x.gyms.indexOf(d.g);
    if (t.checked && i < 0) x.gyms.push(d.g); else if (!t.checked && i >= 0) x.gyms.splice(i, 1);
    save();
  }
  else if (f === 'settsel') { S.settings[d.k] = d.k === 'minutes' ? +t.value : t.value; save(); render(); }
  else if (f === 'cisym') { var sy = GL.SYMPTOMS[+d.i], dr = UI.ciDraft, k = dr.symptoms.indexOf(sy); if (t.checked && k < 0) dr.symptoms.push(sy); else if (!t.checked && k >= 0) dr.symptoms.splice(k, 1); render(); }
  else if (f === 'livesym') { var sy2 = GL.SYMPTOMS[+d.i], k2 = UI.sympSel.indexOf(sy2); if (t.checked && k2 < 0) UI.sympSel.push(sy2); else if (!t.checked && k2 >= 0) UI.sympSel.splice(k2, 1); }
});
$('gym').onchange = function(){ S.settings.gym = this.value; UI.type = null; UI.swaps = {}; UI.skip = []; UI.pswap = null; save(); render(); };
document.querySelector('nav').onclick = function(ev){
  var b = ev.target.closest('button'); if (!b) return;
  UI.view = b.dataset.v; UI.edit = null; UI.summary = null; UI.checkin = false; UI.swap = null; render(); top();
};

try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
try { if (window.__PWA && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js'); } catch (e) {}
/* test hook */
window.__gl = {GL: GL, state: function(){ return S; }, ui: UI, render: render};
render();
