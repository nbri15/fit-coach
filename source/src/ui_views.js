/* ui_views.js: screens */
var CHIP_DIFF = [['easy', 'Easy'], ['moderate', 'Moderate'], ['hard', 'Hard'], ['failed', 'Failed']];
var TYPE_ORDER = ['ua', 'la', 'ub', 'lb', 'abs'];

function todayPlan(){
  var gym = S.settings.gym, now = Date.now(), pick = GL.pickSession(S, gym, now);
  var type = (gym === 'home') ? 'abs' : (UI.type || pick.type);
  var ci = GL.todayCheckin(S, now), sf = GL.safety(ci);
  var lighter = pick.lighter || sf.lighter, minutes = UI.minutes || S.settings.minutes;
  var why = (UI.type && UI.type !== pick.type && gym !== 'home') ? 'You chose ' + GL.TYPES[type].name + ' instead of the suggested ' + GL.TYPES[pick.type].name + '.' : pick.why;
  return {gym: gym, pick: pick, type: type, ci: ci, sf: sf, lighter: lighter, minutes: minutes, why: why, b: GL.build(S, type, gym, minutes, {lighter: lighter, now: now, swaps: UI.swaps, skip: UI.skip})};
}
function recLine(e){
  var ex = S.lib[e.exId], r = e.rec;
  var w = r.w ? GL.fmtW(r.w) + ' · ' : (r.mode === 'new' ? 'pick a weight · ' : '');
  return w + r.n + ' × ' + r.target + (r.mode === 'inc' ? ' · up' : '');
}
function vToday(forceTitle){
  var p = todayPlan(), T = GL.TYPES[p.type], h = '';
  h += '<section class="card hero"><div class="eyebrow">' + esc(forceTitle || 'Today') + ' · ' + esc(GL.gymName(p.gym)) + '</div>';
  h += '<h2>' + esc(T.name) + '</h2><p class="why">' + esc(p.why) + '</p>';
  if (p.sf.stop) h += '<div class="box bad" role="alert"><b>Rest today.</b> ' + esc(p.sf.msg) + '</div>';
  else if (p.sf.lighter) h += '<div class="box warn">' + esc(p.sf.msg) + '</div>';
  else if (p.lighter) h += '<div class="box warn">Lighter session: fewer sets and no weight increases.</div>';
  p.b.notes.forEach(function(n){ h += '<p class="note">' + esc(n) + '</p>'; });
  h += '<div class="row wrap"><label class="mut" for="typesel">Session</label><select id="typesel" data-f="type" class="sel">' +
    TYPE_ORDER.map(function(t){ return '<option value="' + t + '"' + (t === p.type ? ' selected' : '') + '>' + esc(GL.TYPES[t].name) + '</option>'; }).join('') + '</select></div>';
  h += '<div class="chips" role="group" aria-label="Time available">' + [20, 30, 45, 60].map(function(m){
    return '<button type="button" class="chip' + (m === p.minutes ? ' on' : '') + '" data-act="minutes" data-m="' + m + '">' + m + ' min</button>';
  }).join('') + '</div>';
  var inPlan = p.b.exercises.map(function(e){ return e.exId; });
  h += '<ol class="plan">' + p.b.exercises.map(function(e, i){
    var from = e.from || e.exId, nm = S.lib[e.exId].name;
    var li = '<li><span class="pnum">' + (i === 0 ? 'Next' : (i + 1)) + '</span><span class="pt"><b>' + esc(nm) + '</b><small>' + esc(recLine(e)) + '</small></span>' +
      '<span class="pa"><button type="button" class="btn sm" data-act="pswap" data-f="' + from + '" aria-expanded="' + (UI.pswap === from) + '">Swap</button><button type="button" class="x" data-act="pskip" data-f="' + from + '" aria-label="Remove ' + esc(nm) + ' from today">&times;</button></span></li>';
    if (UI.pswap === from) li += '<li class="pp">' + swapPanel(e.exId, p.gym, inPlan, 'ppick', 'ppickany', from, GL.TYPES[p.type].name, S.templates[p.type] ? true : false) + '</li>';
    return li;
  }).join('') + '</ol>';
  if (UI.skip.length) h += '<div class="mut">Removed for today: ' + UI.skip.map(function(id){ return '<button type="button" class="chip sm" data-act="prestore" data-f="' + id + '">' + esc(S.lib[id] ? S.lib[id].name : id) + ' &#8634;</button>'; }).join(' ') + '</div>';
  h += '<div class="mut">About ' + p.b.minutes + ' min · ' + p.b.exercises.length + ' exercises</div>';
  if (p.sf.stop) h += '<button class="btn ghost full" type="button" data-act="start" data-force="1">Train anyway (not recommended)</button>';
  else h += '<button class="btn go full" type="button" data-act="start">Start workout</button>';
  return h + '</section>';
}

function vHome(){
  var now = Date.now(), a = activeSession(), h = '';
  var real = GL.doneSessions(S);
  if (!storageOK) h += '<div class="box bad" role="alert">This browser is not saving data. Workouts will be lost when you close the page. Open the app in Chrome as an installed app.</div>';
  if (real.length >= 1 && (!S.lastBackup || now - S.lastBackup > 14 * GL.DAY))
    h += '<div class="box warn">Time for a backup. <button class="link" type="button" data-act="goto" data-v="more" data-s="data">Open backup</button></div>';
  if (a) {
    h += '<section class="card hero"><div class="eyebrow">Workout in progress · ' + esc(GL.gymName(a.gym)) + '</div><h2>' + esc(a.name) + '</h2><p class="why">Started ' + Math.floor((now - a.date) / 60000) + ' minutes ago. Everything is saved as you go.</p><button class="btn go full" type="button" data-act="goto" data-v="train">Resume workout</button></section>';
  } else h += vToday();

  var ws = GL.weekStart(now), done = real.filter(function(s){ return s.date >= ws; }), target = S.settings.weeklyTarget;
  h += '<section class="card"><div class="row sp"><h3>This week</h3><span class="mut">' + done.length + ' of ' + target + ' workouts</span></div><div class="pips">';
  for (var i = 0; i < Math.max(target, done.length); i++) h += '<i class="' + (i < done.length ? 'on' : '') + '"></i>';
  h += '</div></section>';

  var cs = GL.neglected(S, now);
  if (cs.length) h += '<div class="box warn"><b>Neglected lately:</b> ' + cs.map(function(c){ return esc(c.muscle) + ' (' + c.perWeek + '/' + c.target + ' sets a week)'; }).join(', ') + '.</div>';

  var wk = GL.weekSets(S, now), tr = GL.MUSCLES.filter(function(m){ return wk[m] > 0; });
  h += '<section class="card"><h3>Muscles trained this week</h3>' + (tr.length ? '<div class="chips">' + tr.map(function(m){ return '<span class="tag">' + esc(m) + ' <b>' + (Math.round(wk[m] * 2) / 2) + '</b></span>'; }).join('') + '</div>' : '<p class="mut">Nothing logged yet this week.</p>') + '</section>';

  var prs = GL.prs(S).slice(0, 3);
  h += '<section class="card"><h3>Recent personal records</h3>' + (prs.length ? prs.map(function(p){
    return '<div class="li"><span>' + esc(S.lib[p.exId] ? S.lib[p.exId].name : p.exId) + ' <small class="mut">' + esc(GL.gymName(p.gym)) + '</small></span><b>' + (p.w ? p.w + ' kg × ' + p.r : p.r + ' reps') + '</b></div>';
  }).join('') : '<p class="mut">Records appear here once you beat your imported history.</p>') + '</section>';

  var tw = GL.trend(S, now), wt = tw.latest || S.profile.weightKg;
  h += '<section class="card"><div class="row sp"><h3>Weight</h3><button class="link" type="button" data-act="goto" data-v="progress" data-s="body">Log</button></div><div class="big">' + (Math.round(wt * 10) / 10) + ' kg <small>' + GL.kgToStLb(wt) + (tw.latest ? '' : ' · from profile') + '</small></div>' +
    '<div class="mut">' + (tw.perWeek != null ? (tw.perWeek > 0 ? '+' : '') + (Math.round(tw.perWeek * 100) / 100) + ' kg a week over the last 4 weeks' : 'Log your weight a few times to see a trend.') + ' Target ' + S.profile.targetKg + ' kg.</div></section>';

  var ci = GL.todayCheckin(S, now);
  h += '<section class="card"><h3>Recovery check-in</h3>' + (ci ? '<p class="mut">Today: sleep ' + ci.sleep + '/5, energy ' + ci.energy + '/5, soreness ' + ci.soreness + '/5, fatigue ' + ci.fatigue + '/5' + (ci.symptoms.length ? ', symptoms reported' : '') + '.</p>' : '<p class="mut">A 20 second check-in lets the coach adjust today\'s session.</p>') +
    '<button class="btn full" type="button" data-act="checkin">' + (ci ? 'Update check-in' : 'Check in') + '</button></section>';
  return h;
}

function vCheckin(){
  var d = UI.ciDraft || (UI.ciDraft = {sleep: 3, energy: 3, soreness: 2, fatigue: 2, symptoms: [], note: ''}), h = '';
  h += '<div class="row sp"><h2>Check-in</h2><button class="link" type="button" data-act="cancelci">Close</button></div>';
  [['sleep', 'Sleep quality', '1 poor, 5 great'], ['energy', 'Energy', '1 flat, 5 high'], ['soreness', 'Muscle soreness', '1 none, 5 severe'], ['fatigue', 'General fatigue', '1 fresh, 5 exhausted']].forEach(function(f){
    h += '<section class="card"><div class="row sp"><b>' + f[1] + '</b><span class="mut">' + f[2] + '</span></div><div class="chips" role="group" aria-label="' + f[1] + '">' +
      [1, 2, 3, 4, 5].map(function(n){ return '<button type="button" class="chip big' + (d[f[0]] === n ? ' on' : '') + '" data-act="cival" data-k="' + f[0] + '" data-n="' + n + '">' + n + '</button>'; }).join('') + '</div></section>';
  });
  h += '<section class="card"><b>Any symptoms?</b><p class="mut">Tick anything that applies. If you report a symptom the coach will recommend resting.</p>' +
    GL.SYMPTOMS.map(function(s, i){ return '<label class="check"><input type="checkbox" data-f="cisym" data-i="' + i + '"' + (d.symptoms.indexOf(s) >= 0 ? ' checked' : '') + '> ' + esc(s) + '</label>'; }).join('') + '</section>';
  var sf = GL.safety(Object.assign({}, d));
  if (sf.msg) h += '<div class="box ' + (sf.stop ? 'bad' : 'warn') + '" role="status">' + esc(sf.msg) + '</div>';
  return h + '<button class="btn go full" type="button" data-act="saveci">Save check-in</button>';
}

/* ---------- live workout and session editor ---------- */
function lastFor(ses, exId){
  var list = GL.entries(S, exId, ses.gym).filter(function(e){ return e.sid !== ses.id && (ses.date == null || e.imported || e.date < ses.date || ses.status === 'active'); });
  if (!list.length && GL.FREE.indexOf(S.lib[exId].eq) >= 0) list = GL.entries(S, exId, null).filter(function(e){ return e.sid !== ses.id; });
  return list[0] || null;
}
function vExercise(ses, i, live){
  var e = ses.exercises[i], ex = S.lib[e.exId], id = ses.id, h = '';
  if (!ex) return '';
  if (e.skipped) {
    return '<section class="card ex skipped"><div class="row sp"><div><h3>' + esc(ex.name) + '</h3><span class="mut">' + (e.dropped ? 'Dropped to save time' : 'Skipped') + '</span></div><button class="btn sm" type="button" data-act="unskip" data-s="' + id + '" data-e="' + i + '">Undo</button></div></section>';
  }
  var last = lastFor(ses, e.exId), lw = last ? last.sets : [];
  h += '<section class="card ex"><div class="row sp"><h3>' + esc(ex.name) + '</h3><span class="tag">' + esc(ex.p) + '</span></div>';
  if (live && e.rec && e.rec.text) h += '<p class="rec">' + esc(e.rec.text) + '</p>';
  if (last) h += '<div class="last">Last' + (last.imported ? ' (imported)' : '') + ' at ' + esc(GL.gymName(last.gym)) + (last.date ? ', ' + fmtShort(last.date) : '') + ': ' + esc(last.sets.map(function(s){ return (num(s.w) ? s.w + '×' : '') + s.r; }).join(', ')) + (last.sets[0].w ? ' kg' : '') + '</div>';
  if (ex.note) h += '<div class="last">' + esc(ex.note) + '</div>';
  if (ex.eq === 'machine' || ex.eq === 'cable' || ex.eq === 'smith')
    h += '<input class="mach" data-f="mach" data-k="' + esc(mkey(ses.gym, e.exId)) + '" value="' + esc(S.machine[mkey(ses.gym, e.exId)] || '') + '" placeholder="Seat / machine settings" aria-label="Machine settings for ' + esc(ex.name) + '">';
  h += '<div class="sets"><span class="hd"></span><span class="hd">kg</span><span class="hd">Reps</span><span></span>';
  var wi = 0;
  e.sets.forEach(function(s, j){
    if (!s.warm) wi++;
    var pw = (!s.warm && lw[wi - 1]) ? lw[wi - 1].w : '', pr = (!s.warm && lw[wi - 1]) ? lw[wi - 1].r : '';
    h += '<span class="sn' + (s.warm ? ' warm' : '') + '">' + (s.warm ? 'W' : wi) + '</span>' +
      '<input inputmode="decimal" class="' + (s.done ? 'on' : '') + '" data-f="set" data-k="w" data-s="' + id + '" data-e="' + i + '" data-j="' + j + '" value="' + esc(s.w) + '" placeholder="' + esc(pw) + '" aria-label="' + esc(ex.name) + ' set ' + (j + 1) + ' kg">' +
      '<input inputmode="numeric" class="' + (s.done ? 'on' : '') + '" data-f="set" data-k="r" data-s="' + id + '" data-e="' + i + '" data-j="' + j + '" value="' + esc(s.r == null ? '' : s.r) + '" placeholder="' + esc(pr) + '" aria-label="' + esc(ex.name) + ' set ' + (j + 1) + ' reps">' +
      '<button type="button" class="tick' + (s.done ? ' on' : '') + '" data-act="tick" data-s="' + id + '" data-e="' + i + '" data-j="' + j + '" aria-pressed="' + (s.done ? 'true' : 'false') + '" aria-label="Set ' + (j + 1) + ' done">&#10003;</button>';
    if (s.done && !s.warm) {
      h += '<span class="dc chips" role="group" aria-label="Difficulty">' + CHIP_DIFF.map(function(d){
        return '<button type="button" class="chip sm' + (s.diff === d[0] ? ' on ' + d[0] : '') + '" data-act="diff" data-s="' + id + '" data-e="' + i + '" data-j="' + j + '" data-d="' + d[0] + '">' + d[1] + '</button>';
      }).join('') + '</span>';
    }
  });
  h += '</div><div class="chips acts">' +
    '<button type="button" class="btn sm" data-act="addset" data-s="' + id + '" data-e="' + i + '">+ Set</button>' +
    '<button type="button" class="btn sm" data-act="repeat" data-s="' + id + '" data-e="' + i + '">Repeat set</button>' +
    '<button type="button" class="btn sm" data-act="rmset" data-s="' + id + '" data-e="' + i + '">&minus; Set</button>' +
    '<button type="button" class="btn sm" data-act="warm" data-s="' + id + '" data-e="' + i + '">Warm-up</button>' +
    '<button type="button" class="btn sm" data-act="swap" data-s="' + id + '" data-e="' + i + '">Swap</button>' +
    '<button type="button" class="btn sm" data-act="skip" data-s="' + id + '" data-e="' + i + '">' + (live ? 'Skip' : 'Remove') + '</button></div>';
  if (UI.swap === id + ':' + i) {
    var inUse = ses.exercises.map(function(x){ return x.exId; });
    h += swapPanel(e.exId, ses.gym, inUse, 'doswap', 'doswapany', e.from || e.exId, ses.name, live && !!S.templates[ses.type], ' data-s="' + id + '" data-e="' + i + '"');
  }
  return h + '</section>';
}
function swapOptions(ses, e){
  var ex = S.lib[e.exId], inUse = ses.exercises.map(function(x){ return x.exId; }), out = [], seen = {};
  var ok = function(o){ return o && o.gyms.indexOf(ses.gym) >= 0 && inUse.indexOf(o.id) < 0 && !seen[o.id]; };
  ex.alt.forEach(function(a){ var o = S.lib[a]; if (ok(o)) { seen[o.id] = 1; out.push(o); } });
  libList().forEach(function(o){ if (o.p === ex.p && ok(o)) { seen[o.id] = 1; out.push(o); } });
  return out;
}
function addExerciseBox(ses){
  var inUse = ses.exercises.map(function(x){ return x.exId; });
  var opts = libList().filter(function(o){ return o.gyms.indexOf(ses.gym) >= 0 && inUse.indexOf(o.id) < 0; });
  return '<section class="card"><label class="mut" for="addex">Add an exercise</label><div class="add"><select id="addex" class="sel">' +
    opts.map(function(o){ return '<option value="' + o.id + '">' + esc(o.name) + ' (' + esc(o.p) + ')</option>'; }).join('') + '</select><button class="btn sm" type="button" data-act="addex" data-s="' + ses.id + '">Add</button></div></section>';
}
function vLive(ses){
  var h = '<section class="card"><div class="row sp"><div><div class="eyebrow">' + esc(GL.gymName(ses.gym)) + '</div><h2>' + esc(ses.name) + '</h2></div><div class="big sm"><span id="elapsed">0 min</span></div></div>';
  h += '<div class="chips"><button type="button" class="btn sm" data-act="shortbtn">Short on time</button><button type="button" class="btn sm warnb" data-act="sympbtn">Something feels wrong</button></div></section>';
  h += vTimerCard();
  if (ses.symptoms && ses.symptoms.length) h += '<div class="box bad" role="alert"><b>Stop and rest.</b> ' + esc(GL.safety({symptoms: ses.symptoms}).msg) + '</div>';
  if (UI.short) h += '<section class="card"><b>How long have you got left?</b><div class="chips">' + [10, 15, 20, 30].map(function(m){ return '<button type="button" class="chip" data-act="doshort" data-m="' + m + '">' + m + ' min</button>'; }).join('') + '</div></section>';
  if (UI.symp) {
    h += '<section class="card"><b>What are you noticing?</b><p class="mut">If any of these apply, stop exercising.</p>' +
      GL.SYMPTOMS.map(function(s, i){ return '<label class="check"><input type="checkbox" data-f="livesym" data-i="' + i + '"' + (UI.sympSel.indexOf(s) >= 0 ? ' checked' : '') + '> ' + esc(s) + '</label>'; }).join('') +
      '<button class="btn warnb full" type="button" data-act="savesymp">Record and get advice</button></section>';
  }
  ses.exercises.forEach(function(e, i){ h += vExercise(ses, i, true); });
  h += addExerciseBox(ses);
  h += '<div class="bar"><button class="btn warnb" type="button" data-act="discard">' + armLabel('discard', 'Discard', 'Tap again to discard') + '</button><button class="btn go" type="button" data-act="finish">Finish workout</button></div>';
  return h;
}
function vStart(){
  var h = vToday('Plan');
  return h + '<button class="btn full" type="button" data-act="startempty">Start an empty workout</button>' + vTimerCard();
}
function vTimerCard(){
  return '<section class="card"><div class="row sp"><h3>Timer</h3><span class="mut">Starts by itself when you tick a set</span></div><div class="chips" role="group" aria-label="Start a countdown">' +
    [[30, '0:30'], [45, '0:45'], [60, '1:00'], [90, '1:30'], [120, '2:00'], [180, '3:00']].map(function(t){ return '<button type="button" class="chip" data-act="rest" data-sec="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
    '</div><div class="add"><input id="cts" inputmode="numeric" placeholder="Seconds" aria-label="Custom timer in seconds"><button class="btn sm" type="button" data-act="restcustom">Start</button></div></section>';
}
/* shared swap panel. mode acts: today-plan swap, live swap, session editor */
function choicesFor(exId, gym, exclude){
  var ex = S.lib[exId], seen = {}, out = [];
  var ok = function(o){ return o && o.id !== exId && (!gym || o.gyms.indexOf(gym) >= 0) && exclude.indexOf(o.id) < 0 && !seen[o.id]; };
  ex.alt.forEach(function(a){ var o = S.lib[a]; if (ok(o)) { seen[o.id] = 1; out.push(o); } });
  libList().forEach(function(o){ if (o.p === ex.p && ok(o)) { seen[o.id] = 1; out.push(o); } });
  return out;
}
function swapPanel(exId, gym, exclude, pickAct, anyAct, from, sessName, canSave, extra){
  var ch = choicesFor(exId, gym, exclude), all = libList().filter(function(o){ return o.id !== exId && (!gym || o.gyms.indexOf(gym) >= 0) && exclude.indexOf(o.id) < 0; });
  var attrs = ' data-f="' + esc(from) + '"' + (extra || '');
  return '<div class="box"><b>Swap ' + esc(S.lib[exId].name) + ' for</b>' +
    (canSave ? '<label class="check"><input type="checkbox" data-f="perm"' + (UI.perm ? ' checked' : '') + '> Make this my default in ' + esc(sessName) + '</label>' : '') +
    '<div class="chips">' + (ch.length ? ch.map(function(o){ return '<button type="button" class="chip" data-act="' + pickAct + '"' + attrs + ' data-x="' + o.id + '">' + esc(o.name) + '</button>'; }).join('') : '<span class="mut">No listed alternatives.</span>') + '</div>' +
    '<div class="add"><select class="sel anysel" aria-label="Any exercise">' + all.map(function(o){ return '<option value="' + o.id + '">' + esc(o.name) + ' (' + esc(o.p) + ')</option>'; }).join('') + '</select><button type="button" class="btn sm" data-act="' + anyAct + '"' + attrs + '>Use</button></div></div>';
}
function sessionStats(s){
  var sets = 0, vol = 0;
  s.exercises.forEach(function(e){ GL.workSets(e).forEach(function(x){ sets++; vol += num(x.w) * num(x.r); }); });
  return {sets: sets, vol: Math.round(vol)};
}
function vSummary(){
  var s = sessionById(UI.summary); if (!s) return '';
  var st = sessionStats(s), prs = GL.prs(S).filter(function(p){ return p.date === s.date; });
  var h = '<h2>Workout saved</h2><section class="card"><div class="stat"><span><b>' + Math.max(1, Math.round((s.end - s.date) / 60000)) + '</b> min</span><span><b>' + st.sets + '</b> sets</span><span><b>' + st.vol.toLocaleString('en-GB') + '</b> kg total</span></div></section>';
  if (prs.length) h += '<section class="card"><h3>New records</h3>' + prs.map(function(p){ return '<div class="li"><span>' + esc(S.lib[p.exId].name) + '</span><b>' + (p.w ? p.w + ' kg × ' + p.r : p.r + ' reps') + '</b></div>'; }).join('') + '</section>';
  h += '<section class="card"><h3>Next time</h3>' + s.exercises.map(function(e){
    var r = GL.recommend(S, e.exId, s.gym); return '<div class="nt"><b>' + esc(S.lib[e.exId].name) + '</b><small>' + esc(r.text) + '</small></div>';
  }).join('') + '</section>';
  return h + '<button class="btn go full" type="button" data-act="closesummary">Done</button>';
}

/* ---------- history ---------- */
function vHistory(){
  if (UI.edit) return vEdit(sessionById(UI.edit));
  var real = GL.doneSessions(S), h = '<h2>History</h2>';
  if (!real.length) h += '<div class="card"><p class="mut">No workouts yet. Finish one and it appears here. Your imported records are listed below.</p></div>';
  real.forEach(function(s){
    var st = sessionStats(s);
    h += '<button type="button" class="card rowbtn" data-act="openses" data-s="' + s.id + '"><div><b>' + esc(s.name) + '</b><div class="mut">' + fmtDate(s.date) + ' · ' + esc(GL.gymName(s.gym)) + '</div></div><div class="mut r">' + st.sets + ' sets<br>' + st.vol.toLocaleString('en-GB') + ' kg</div></button>';
  });
  var imp = S.sessions.filter(function(s){ return s.imported; });
  h += '<details class="card"><summary><b>Imported reference records</b> <span class="mut">(' + imp.length + ')</span></summary><p class="mut">From your brief. They are starting points, not current maximums. Tap one to correct it.</p>';
  imp.forEach(function(s){
    var e = s.exercises[0], ex = S.lib[e.exId];
    h += '<button type="button" class="li rowbtn flat" data-act="openses" data-s="' + s.id + '"><span>' + esc(ex ? ex.name : e.exId) + ' <small class="mut">' + esc(GL.gymName(s.gym)) + '</small></span><span class="mut">' + esc(e.sets.map(function(x){ return x.r == null ? '?' : x.r; }).join(', ')) + ' @ ' + esc(e.sets[0].w) + ' kg</span></button>';
  });
  return h + '</details>';
}
function vEdit(s){
  if (!s) { UI.edit = null; return vHistory(); }
  var h = '<div class="row sp"><button class="link" type="button" data-act="closeedit">&larr; Back</button><button class="btn warnb sm" type="button" data-act="delses" data-s="' + s.id + '">' + armLabel('del' + s.id, 'Delete', 'Tap again') + '</button></div>';
  h += '<section class="card"><h2>' + esc(s.name) + '</h2><div class="row wrap"><label class="mut" for="sdate">Date</label><input id="sdate" type="date" class="sel" data-f="sdate" data-s="' + s.id + '" value="' + (s.date ? GL.localDay(s.date) : '') + '"><label class="mut" for="sgym">Gym</label><select id="sgym" class="sel" data-f="sgym" data-s="' + s.id + '">' + gymOptions(s.gym) + '</select></div>' +
    (s.note ? '<p class="mut">' + esc(s.note) + '</p>' : '') + '<p class="mut">Edits save automatically.</p></section>';
  s.exercises.forEach(function(e, i){ h += vExercise(s, i, false); });
  return h;
}

/* ---------- progress ---------- */
function seg(cur, items, act){
  return '<div class="seg" role="tablist">' + items.map(function(i){ return '<button type="button" role="tab" aria-selected="' + (i[0] === cur) + '" class="' + (i[0] === cur ? 'on' : '') + '" data-act="' + act + '" data-s="' + i[0] + '">' + i[1] + '</button>'; }).join('') + '</div>';
}
function vProgress(){
  var h = '<h2>Progress</h2>' + seg(UI.progress, [['strength', 'Strength'], ['volume', 'Volume'], ['body', 'Body'], ['recovery', 'Recovery']], 'psub');
  if (UI.progress === 'strength') return h + vStrength();
  if (UI.progress === 'volume') return h + vVolume();
  if (UI.progress === 'body') return h + vBody();
  return h + vRecovery();
}
function vStrength(){
  var used = {}; GL.doneSessions(S).forEach(function(s){ s.exercises.forEach(function(e){ if (GL.workSets(e).length) used[e.exId] = 1; }); });
  var ids = libList().filter(function(x){ return used[x.id]; });
  var h = '';
  if (!ids.length) return h + '<section class="card"><p class="mut">Charts start after your first finished workout. Your imported records already count as the starting point for personal records.</p></section>' + vBestList();
  var exId = (UI.exSel && used[UI.exSel]) ? UI.exSel : ids[0].id;
  var gyms = GL.GYMS.filter(function(g){ return GL.series(S, exId, g.id).length; });
  var gym = (UI.gymSel && gyms.some(function(g){ return g.id === UI.gymSel; })) ? UI.gymSel : (gyms[0] ? gyms[0].id : S.settings.gym);
  var pts = GL.series(S, exId, gym).map(function(p){ return {x: p.date, y: p.v}; }), ex = S.lib[exId];
  h += '<section class="card"><label class="mut" for="exsel">Exercise</label><select id="exsel" class="sel full" data-f="exsel">' + ids.map(function(x){ return '<option value="' + x.id + '"' + (x.id === exId ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>';
  h += '<div class="chips">' + gyms.map(function(g){ return '<button type="button" class="chip' + (g.id === gym ? ' on' : '') + '" data-act="gymsel" data-g="' + g.id + '">' + esc(g.name) + '</button>'; }).join('') + '</div>';
  h += '<div class="mut">Top set ' + (num(pts.length && pts[0].y) && ex.inc !== 0 ? 'weight (kg)' : 'reps') + ' per session at ' + esc(GL.gymName(gym)) + '. Machine weights differ between gyms, so each gym has its own line.</div>' + lineChart(pts, {unit: ex.inc === 0 ? '' : ' kg', label: ex.name + ' progress'}) + '</section>';
  var b = GL.bests(S, exId, gym);
  if (b) h += '<section class="card"><h3>Best at ' + esc(GL.gymName(gym)) + '</h3><div class="big">' + (b.w ? b.w + ' kg × ' + b.r : b.r + ' reps') + '</div><div class="mut">' + (b.w ? 'Estimated 1RM about ' + Math.round(GL.e1rm(b.w, b.r)) + ' kg (a rough guide only). ' : '') + (b.imported ? 'From your imported records.' : fmtDate(b.date)) + '</div></section>';
  return h + vBestList();
}
function vBestList(){
  var rows = [];
  libList().forEach(function(ex){
    GL.GYMS.forEach(function(g){ var b = GL.bests(S, ex.id, g.id); if (b) rows.push({n: ex.name, g: g.name, b: b}); });
  });
  if (!rows.length) return '';
  return '<details class="card"><summary><b>All personal bests</b> <span class="mut">(' + rows.length + ')</span></summary>' + rows.map(function(r){
    return '<div class="li"><span>' + esc(r.n) + ' <small class="mut">' + esc(r.g) + (r.b.imported ? ' · imported' : '') + '</small></span><b>' + (r.b.w ? r.b.w + ' kg × ' + (r.b.r || '?') : r.b.r + ' reps') + '</b></div>';
  }).join('') + '</details>';
}
function vVolume(){
  var now = Date.now(), h = '', wk = GL.weekSets(S, now);
  h += '<section class="card"><h3>Sets this week</h3><p class="mut">Secondary muscles count as half a set.</p>' + GL.MUSCLES.filter(function(m){ return GL.TARGETS[m] > 0; }).map(function(m){
    var t = GL.TARGETS[m], v = Math.round(wk[m] * 2) / 2, pct = Math.min(100, v / t * 100);
    return '<div class="mrow"><span>' + m + '</span><div class="track"><i style="width:' + pct + '%"></i></div><b>' + v + ' / ' + t + '</b></div>';
  }).join('') + '</section>';
  var w8 = GL.weeks(S, now, 8), lab = w8.map(function(w){ return fmtShort(w.start); });
  h += '<section class="card"><h3>Workouts per week</h3>' + barChart(w8.map(function(w){ return w.sessions; }), lab, {target: S.settings.weeklyTarget, label: 'Workouts per week'}) + '</section>';
  h += '<section class="card"><h3>Weekly training volume</h3><p class="mut">Total kg lifted (weight × reps).</p>' + barChart(w8.map(function(w){ return Math.round(w.tonnage / 100) / 10; }), lab, {label: 'Weekly volume in tonnes', fmt: function(v){ return v + 't'; }}) + '</section>';
  var d = new Date(now), m0 = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), m1 = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
  var agg = function(a, b){ var r = {n: 0, sets: 0, kg: 0}; GL.doneSessions(S).forEach(function(s){ if (s.date >= a && s.date < b) { r.n++; var st = sessionStats(s); r.sets += st.sets; r.kg += st.vol; } }); return r; };
  var cur = agg(m0, Infinity), prev = agg(m1, m0);
  h += '<section class="card"><h3>This month and last</h3><table class="tbl"><tr><th></th><th>This month</th><th>Last month</th></tr><tr><td>Workouts</td><td>' + cur.n + '</td><td>' + prev.n + '</td></tr><tr><td>Sets</td><td>' + cur.sets + '</td><td>' + prev.sets + '</td></tr><tr><td>Total kg</td><td>' + cur.kg.toLocaleString('en-GB') + '</td><td>' + prev.kg.toLocaleString('en-GB') + '</td></tr></table></section>';
  var ng = GL.neglected(S, now);
  h += '<section class="card"><h3>Neglected muscle groups</h3>' + (ng.length ? ng.map(function(c){ return '<div class="li"><span>' + esc(c.muscle) + '</span><span class="mut">' + c.perWeek + ' of ' + c.target + ' sets a week (last 14 days)</span></div>'; }).join('') : '<p class="mut">Nothing is being neglected, or there is not enough history yet.</p>') + '</section>';
  return h;
}
function vBody(){
  var now = Date.now(), h = '', rows = S.body.slice().sort(function(a, b){ return a.date - b.date; });
  h += '<section class="card"><h3>Log measurements</h3><div class="add"><input id="bw" inputmode="decimal" placeholder="Weight kg" aria-label="Weight in kg"><input id="bwa" inputmode="decimal" placeholder="Waist cm" aria-label="Waist in cm"><button class="btn sm" type="button" data-act="addbody">Save</button></div></section>';
  var wp = rows.filter(function(r){ return num(r.weight) > 0; }).map(function(r){ return {x: r.date, y: num(r.weight)}; });
  var tr = GL.trend(S, now), trendLine = null;
  if (wp.length >= 2 && tr.perWeek != null) { var a = wp[wp.length - 1]; trendLine = [{x: a.x - 28 * GL.DAY, y: a.y - tr.perWeek * 4}, {x: a.x, y: a.y}]; }
  h += '<section class="card"><h3>Body weight</h3>' + lineChart(wp, {unit: ' kg', label: 'Body weight', trend: trendLine}) + '<div class="mut">' + (tr.perWeek != null ? 'Trend ' + (tr.perWeek > 0 ? '+' : '') + (Math.round(tr.perWeek * 100) / 100) + ' kg a week. Body composition matters more than the scale.' : 'Log a few weigh-ins to see a trend. Profile weight ' + S.profile.weightKg + ' kg.') + '</div></section>';
  var wa = rows.filter(function(r){ return num(r.waist) > 0; }).map(function(r){ return {x: r.date, y: num(r.waist)}; });
  h += '<section class="card"><h3>Waist</h3>' + lineChart(wa, {unit: ' cm', label: 'Waist measurement'}) + '</section>';
  if (rows.length) h += '<section class="card"><h3>Entries</h3>' + rows.slice().reverse().map(function(r){
    return '<div class="li"><span>' + fmtDate(r.date) + '</span><span>' + (num(r.weight) ? r.weight + ' kg ' : '') + (num(r.waist) ? r.waist + ' cm' : '') + '</span><button class="x" type="button" data-act="delbody" data-id="' + r.id + '" aria-label="Delete entry">' + (UI.armed === 'b' + r.id ? '?' : '&times;') + '</button></div>';
  }).join('') + '</section>';
  return h + '<p class="mut">Progress photographs arrive in the next phase.</p>';
}
function vRecovery(){
  var st = GL.muscleStatus(S, Date.now());
  var h = '<section class="card"><h3>Estimated recovery</h3>' + bodySvg(st) +
    '<div class="legend"><span><i class="k ready"></i>Ready</span><span><i class="k partial"></i>Partly recovered</span><span><i class="k recovering"></i>Recovering</span></div>' +
    '<p class="mut">These are rough estimates from how much you trained recently, not medical measurements. How you feel matters more.</p></section>';
  h += '<section class="card">' + GL.MUSCLES.map(function(m){
    var o = st[m]; return '<div class="li"><span>' + m + '</span><span class="mut">' + (o.hours === Infinity ? 'not trained yet' : (o.hours < 48 ? Math.round(o.hours) + ' h ago' : Math.round(o.hours / 24) + ' days ago')) + '</span><span class="tag ' + o.state + '">' + o.state + '</span></div>';
  }).join('') + '</section>';
  return h;
}

/* ---------- more: library, settings, data ---------- */
function vMore(){
  var h = '<h2>More</h2>' + seg(UI.more, [['library', 'Exercises'], ['sessions', 'Sessions'], ['settings', 'Settings'], ['data', 'Data']], 'msub');
  if (UI.more === 'sessions') return h + vTemplates();
  if (UI.more === 'settings') return h + vSettings();
  if (UI.more === 'data') return h + vData();
  return h + vLibrary();
}
function vLibrary(){
  if (UI.libEdit) return vLibEdit(S.lib[UI.libEdit]);
  var h = '<div class="row sp"><span class="mut">' + libList().length + ' exercises</span><button class="btn sm" type="button" data-act="newex">+ New exercise</button></div>';
  GL.MUSCLES.forEach(function(m){
    var l = libList().filter(function(x){ return x.p === m; }); if (!l.length) return;
    h += '<section class="card"><h3>' + m + '</h3>' + l.map(function(x){
      return '<button type="button" class="li rowbtn flat" data-act="libedit" data-x="' + x.id + '"><span>' + esc(x.name) + '</span><span class="mut">' + esc(x.eq) + ' · ' + x.reps[0] + '–' + x.reps[1] + ' · +' + x.inc + ' kg</span></button>';
    }).join('') + '</section>';
  });
  return h;
}
function vLibEdit(x){
  if (!x) { UI.libEdit = null; return vLibrary(); }
  var h = '<button class="link" type="button" data-act="libclose">&larr; Back</button><section class="card"><input class="pn" data-f="lib" data-k="name" value="' + esc(x.name) + '" aria-label="Exercise name">';
  h += '<div class="grid2"><label>Primary muscle<select class="sel" data-f="libsel" data-k="p">' + GL.MUSCLES.map(function(m){ return '<option' + (m === x.p ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>' +
    '<label>Equipment<select class="sel" data-f="libsel" data-k="eq">' + ['machine', 'cable', 'dumbbell', 'barbell', 'smith', 'bodyweight'].map(function(m){ return '<option' + (m === x.eq ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>' +
    '<label>Weight step (kg)<input inputmode="decimal" data-f="libnum" data-k="inc" value="' + x.inc + '"></label>' +
    '<label>Sets<input inputmode="numeric" data-f="libnum" data-k="sets" value="' + x.sets + '"></label>' +
    '<label>Reps from<input inputmode="numeric" data-f="libnum" data-k="lo" value="' + x.reps[0] + '"></label>' +
    '<label>Reps to<input inputmode="numeric" data-f="libnum" data-k="hi" value="' + x.reps[1] + '"></label>' +
    '<label>Rest (seconds)<input inputmode="numeric" data-f="libnum" data-k="rest" value="' + x.rest + '"></label></div>';
  h += '<b>Available at</b>' + GL.GYMS.map(function(g){ return '<label class="check"><input type="checkbox" data-f="libgym" data-g="' + g.id + '"' + (x.gyms.indexOf(g.id) >= 0 ? ' checked' : '') + '> ' + esc(g.long) + '</label>'; }).join('');
  h += '<b>Alternatives</b><div class="chips">' + (x.alt.length ? x.alt.filter(function(a){ return S.lib[a]; }).map(function(a){ return '<span class="tag">' + esc(S.lib[a].name) + ' <button type="button" class="x sm" data-act="altrm" data-a="' + a + '" aria-label="Remove ' + esc(S.lib[a].name) + '">&times;</button></span>'; }).join('') : '<span class="mut">None set</span>') + '</div>' +
    '<div class="add"><select id="altsel" class="sel" aria-label="Add an alternative">' + libList().filter(function(o){ return o.id !== x.id && x.alt.indexOf(o.id) < 0; }).map(function(o){ return '<option value="' + o.id + '">' + esc(o.name) + '</option>'; }).join('') + '</select><button type="button" class="btn sm" data-act="altadd">Add</button></div>';
  h += '<label>Technique notes<textarea data-f="lib" data-k="note" rows="3">' + esc(x.note) + '</textarea></label></section>';
  var any = GL.GYMS.map(function(g){ var b = GL.bests(S, x.id, g.id); return b ? '<div class="li"><span>' + esc(g.name) + '</span><b>' + (b.w ? b.w + ' kg × ' + (b.r || '?') : b.r + ' reps') + '</b></div>' : ''; }).join('');
  h += '<section class="card"><h3>Personal bests</h3>' + (any || '<p class="mut">No history yet.</p>') + '</section>';
  return h;
}
function vSettings(){
  var p = S.profile, st = S.settings;
  return '<section class="card"><h3>Profile</h3><div class="grid2">' +
    '<label>Age<input inputmode="numeric" data-f="prof" data-k="age" value="' + p.age + '"></label>' +
    '<label>Height (cm)<input inputmode="decimal" data-f="prof" data-k="heightCm" value="' + p.heightCm + '"></label>' +
    '<label>Weight (kg)<input inputmode="decimal" data-f="prof" data-k="weightKg" value="' + p.weightKg + '"></label>' +
    '<label>Target weight (kg)<input inputmode="decimal" data-f="prof" data-k="targetKg" value="' + p.targetKg + '"></label></div></section>' +
    '<section class="card"><h3>Training</h3><div class="grid2">' +
    '<label>Workouts a week<input inputmode="numeric" data-f="sett" data-k="weeklyTarget" value="' + st.weeklyTarget + '"></label>' +
    '<label>Default session length<select class="sel" data-f="settsel" data-k="minutes">' + [20, 30, 45, 60].map(function(m){ return '<option' + (m === st.minutes ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>' +
    '<label>Theme<select class="sel" data-f="settsel" data-k="theme"><option value="dark"' + (st.theme === 'dark' ? ' selected' : '') + '>Dark</option><option value="light"' + (st.theme === 'light' ? ' selected' : '') + '>Light</option></select></label></div>' +
    '<p class="mut">Weight steps, rep ranges, rest times and which gym has which machine are set per exercise on the Exercises tab.</p></section>';
}
function toCSV(){
  var rows = [['date', 'gym', 'session', 'exercise', 'set', 'warmup', 'weight_kg', 'reps', 'difficulty', 'imported']];
  var q = function(v){ v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  S.sessions.filter(function(s){ return s.status === 'done'; }).sort(function(a, b){ return (a.date || 0) - (b.date || 0); }).forEach(function(s){
    s.exercises.forEach(function(e){ e.sets.forEach(function(x, j){
      rows.push([s.date ? GL.localDay(s.date) : '', GL.gymName(s.gym), s.name, S.lib[e.exId] ? S.lib[e.exId].name : e.exId, j + 1, x.warm ? 'yes' : '', x.w, x.r == null ? '' : x.r, x.diff || '', s.imported ? 'yes' : '']);
    }); });
  });
  return rows.map(function(r){ return r.map(q).join(','); }).join('\n');
}
function vData(){
  var nSes = GL.doneSessions(S).length;
  return '<section class="card"><h3>Your data</h3><p class="mut">' + nSes + ' workouts, ' + S.body.length + ' body entries. Everything is saved on this phone automatically and is never deleted unless you delete it. ' + (S.lastBackup ? 'Last backup ' + fmtDate(S.lastBackup) + '.' : 'No backup yet.') + '</p>' +
    '<div class="chips"><button class="btn sm" type="button" data-act="dljson">Download backup</button><button class="btn sm" type="button" data-act="cpjson">Copy backup</button><button class="btn sm" type="button" data-act="dlcsv">Download CSV</button><button class="btn sm" type="button" data-act="cpcsv">Copy CSV</button></div></section>' +
    '<section class="card"><h3>Restore</h3><p class="mut">Paste a backup below. This replaces everything on this phone.</p><textarea id="bk" rows="4" aria-label="Backup text" placeholder="Paste backup here"></textarea><button class="btn warnb full" type="button" data-act="restore">' + armLabel('restore', 'Restore from pasted backup', 'Tap again to replace all data') + '</button></section>' +
    '<section class="card"><h3>Storage</h3><p class="mut">' + (storageOK ? 'Saving to this browser works.' : 'Saving is blocked in this browser.') + '</p><button class="btn sm" type="button" data-act="persist">Ask the browser to keep my data</button></section>' +
    '<section class="card"><h3>Delete everything</h3><button class="btn warnb full" type="button" data-act="wipe">' + armLabel('wipe', 'Delete all data', 'Tap again. This cannot be undone') + '</button></section>';
}

/* ---------- session editor (More > Sessions) ---------- */
function vTemplates(){
  var h = '<p class="mut">Choose which exercises each session uses. Today\'s plan follows this list, in this order, and skips anything your gym does not have.</p>';
  TYPE_ORDER.forEach(function(t){
    var list = S.templates[t] || [];
    h += '<section class="card"><div class="row sp"><h3>' + esc(GL.TYPES[t].name) + '</h3><button class="btn warnb sm" type="button" data-act="treset" data-t="' + t + '">' + armLabel('tr' + t, 'Reset', 'Tap again') + '</button></div>';
    list.forEach(function(id, i){
      var ex = S.lib[id]; if (!ex) return;
      h += '<div class="li"><span>' + esc(ex.name) + ' <small class="mut">' + esc(ex.p) + '</small></span><span class="pa">' +
        '<button type="button" class="x sm up" data-act="tmove" data-t="' + t + '" data-i="' + i + '" data-d="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>&uarr;</button>' +
        '<button type="button" class="x sm up" data-act="tmove" data-t="' + t + '" data-i="' + i + '" data-d="1" aria-label="Move down"' + (i === list.length - 1 ? ' disabled' : '') + '>&darr;</button>' +
        '<button type="button" class="btn sm" data-act="tswap" data-t="' + t + '" data-i="' + i + '">Swap</button>' +
        '<button type="button" class="x" data-act="trm" data-t="' + t + '" data-i="' + i + '" aria-label="Remove ' + esc(ex.name) + '">&times;</button></span></div>';
      if (UI.tswap === t + ':' + i) h += swapPanel(id, null, list, 'tpick', 'tpickany', id, '', false, ' data-t="' + t + '" data-i="' + i + '"');
    });
    h += '<div class="add"><select class="sel" id="tadd-' + t + '" aria-label="Add exercise to ' + esc(GL.TYPES[t].name) + '">' + libList().filter(function(o){ return list.indexOf(o.id) < 0; }).map(function(o){ return '<option value="' + o.id + '">' + esc(o.name) + ' (' + esc(o.p) + ')</option>'; }).join('') + '</select><button type="button" class="btn sm" data-act="tadd" data-t="' + t + '">Add</button></div></section>';
  });
  return h;
}
