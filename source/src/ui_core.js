/* ui_core.js: storage, ui state, helpers, charts, timers */
var KEY = 'fitcoach.v1', storageOK = true, S;
function loadState(){
  try {
    var t = '__t'; localStorage.setItem(t, '1'); localStorage.removeItem(t);
  } catch (e) { storageOK = false; }
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) return GL.fixState(JSON.parse(raw));
  } catch (e) { console.warn('load failed', e); }
  return GL.newState();
}
function save(){
  try { localStorage.setItem(KEY, JSON.stringify(S)); storageOK = true; }
  catch (e) { storageOK = false; }
}
S = loadState();

var UI = {view: 'home', progress: 'strength', more: 'menu', minutes: null, type: null, edit: null, summary: null,
  swaps: {}, skip: [], pswap: null, perm: false, tswap: null, checkin: false, short: false, symp: false, sympSel: [], swap: null, armed: null, exSel: null, gymSel: null, libEdit: null, ciDraft: null};
var $ = function(id){ return document.getElementById(id); };
var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); };
var num = GL.num;
function fmtDate(t){ return t ? new Date(t).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}) : 'Undated'; }
function fmtShort(t){ return new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}); }
function activeSession(){ return S.active ? S.sessions.filter(function(s){ return s.id === S.active; })[0] || null : null; }
function sessionById(id){ return S.sessions.filter(function(s){ return s.id === id; })[0] || null; }
function gymOptions(sel){ return GL.GYMS.map(function(g){ return '<option value="' + g.id + '"' + (g.id === sel ? ' selected' : '') + '>' + esc(g.name) + '</option>'; }).join(''); }
function libList(){ return Object.keys(S.lib).map(function(k){ return S.lib[k]; }).sort(function(a, b){ return a.name.localeCompare(b.name); }); }
function mkey(gym, exId){ return gym + '|' + exId; }

var toastT;
function toast(m){ var t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(function(){ t.style.display = 'none'; }, 2800); }

/* two-tap confirm for destructive actions */
var armT;
function arm(key, fn){
  if (UI.armed === key) { UI.armed = null; clearTimeout(armT); fn(); return; }
  UI.armed = key; clearTimeout(armT);
  armT = setTimeout(function(){ UI.armed = null; render(); }, 3500); render();
}
function armLabel(key, text, again){ return UI.armed === key ? (again || 'Tap again to confirm') : text; }

/* ---------- download / copy ---------- */
function copyText(txt, okMsg){
  try { navigator.clipboard.writeText(txt).then(function(){ toast(okMsg || 'Copied.'); }, function(){ toast('Copy blocked. Select the text in the box and copy it.'); }); }
  catch (e) { toast('Copy blocked. Select the text in the box and copy it.'); }
}
function downloadText(name, txt, mime){
  try {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], {type: mime}));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('Download started. If nothing happens, use Copy instead.');
  } catch (e) { toast('Downloads are blocked here. Use Copy instead.'); }
}

/* ---------- audio / rest timer ---------- */
var audio = null, restEnd = 0, restDone = 0, restTotal = 0, TKEY = 'fitcoach.timer';
function saveTimer(){ try { if (restEnd) localStorage.setItem(TKEY, String(restEnd)); else localStorage.removeItem(TKEY); } catch (e) {} }
try { var te = +localStorage.getItem(TKEY); if (te > Date.now()) restEnd = te; } catch (e) {}
function beep(){
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    var o = audio.createOscillator(), g = audio.createGain();
    o.connect(g); g.connect(audio.destination); o.frequency.value = 880; g.gain.value = 0.2;
    o.start(); o.stop(audio.currentTime + 0.35);
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
}
function startRest(sec){
  restTotal = sec; restEnd = Date.now() + sec * 1000; restDone = 0; saveTimer();
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  tick();
}
function tick(){
  var now = Date.now(), t = $('timer');
  if (restEnd) {
    var left = Math.ceil((restEnd - now) / 1000);
    if (left > 0) { t.classList.add('show'); $('tt').innerHTML = Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2) + '<small>Rest</small>'; }
    else {
      if (!restDone) { restDone = now; beep(); }
      if (now - restDone < 6000) { t.classList.add('show'); $('tt').innerHTML = 'Go<small>Rest over</small>'; }
      else { restEnd = 0; saveTimer(); t.classList.remove('show'); }
    }
  } else t.classList.remove('show');
  var el = $('elapsed'), a = activeSession();
  if (el && a) el.textContent = Math.floor((now - a.date) / 60000) + ' min';
}
setInterval(tick, 500);
$('tm').onclick = function(){ restEnd = Math.max(Date.now(), restEnd) - 15000; if (restEnd < Date.now()) restEnd = Date.now() + 1000; restDone = 0; saveTimer(); tick(); };
$('tp').onclick = function(){ restEnd = Math.max(Date.now(), restEnd) + 15000; restDone = 0; saveTimer(); tick(); };
$('tx').onclick = function(){ restEnd = 0; saveTimer(); tick(); };

/* ---------- charts ---------- */
function niceRange(min, max){
  if (min === max) { min -= 1; max += 1; }
  var pad = (max - min) * 0.12; return [min - pad, max + pad];
}
function lineChart(pts, o){
  o = o || {};
  if (!pts.length) return '<p class="mut">Nothing to chart yet.</p>';
  var W = 320, H = 170, pl = 38, pr = 14, pt = 12, pb = 24;
  var xs = pts.map(function(p){ return p.x; }), ys = pts.map(function(p){ return p.y; });
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs); if (x0 === x1) { x0 -= GL.DAY; x1 += GL.DAY; }
  var yr = niceRange(Math.min.apply(null, ys), Math.max.apply(null, ys));
  var sx = function(x){ return pl + (x - x0) / (x1 - x0) * (W - pl - pr); };
  var sy = function(y){ return H - pb - (y - yr[0]) / (yr[1] - yr[0]) * (H - pt - pb); };
  var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Chart') + '">';
  [0, 0.5, 1].forEach(function(f){
    var v = yr[0] + (yr[1] - yr[0]) * f, y = sy(v);
    s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" class="grid"/><text x="' + (pl - 6) + '" y="' + (y + 4) + '" class="axis" text-anchor="end">' + (Math.round(v * 10) / 10) + '</text>';
  });
  s += '<text x="' + pl + '" y="' + (H - 6) + '" class="axis">' + fmtShort(x0) + '</text><text x="' + (W - pr) + '" y="' + (H - 6) + '" class="axis" text-anchor="end">' + fmtShort(x1) + '</text>';
  if (pts.length > 1) s += '<polyline class="line" points="' + pts.map(function(p){ return sx(p.x).toFixed(1) + ',' + sy(p.y).toFixed(1); }).join(' ') + '"/>';
  if (o.trend && pts.length > 1) s += '<line class="trend" x1="' + sx(o.trend[0].x) + '" y1="' + sy(o.trend[0].y) + '" x2="' + sx(o.trend[1].x) + '" y2="' + sy(o.trend[1].y) + '"/>';
  pts.forEach(function(p, i){
    var last = i === pts.length - 1;
    s += '<circle cx="' + sx(p.x).toFixed(1) + '" cy="' + sy(p.y).toFixed(1) + '" r="' + (last ? 5 : 3) + '" class="dot' + (last ? ' last' : '') + '"/>';
  });
  var lp = pts[pts.length - 1];
  s += '<text x="' + Math.min(W - pr, sx(lp.x)) + '" y="' + (sy(lp.y) - 9) + '" class="axis strong" text-anchor="end">' + (Math.round(lp.y * 10) / 10) + (o.unit || '') + '</text>';
  return s + '</svg>';
}
function barChart(vals, labels, o){
  o = o || {};
  var W = 320, H = 150, pl = 8, pb = 22, pt = 18, n = vals.length;
  var max = Math.max.apply(null, vals.concat([o.target || 0, 1]));
  var bw = (W - pl * 2) / n, s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Bar chart') + '">';
  vals.forEach(function(v, i){
    var h = v / max * (H - pb - pt), x = pl + i * bw + bw * 0.15, y = H - pb - h;
    s += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.7).toFixed(1) + '" height="' + Math.max(h, 0).toFixed(1) + '" rx="3" class="bar' + (i === n - 1 ? ' last' : '') + '"/>';
    if (v) s += '<text x="' + (x + bw * 0.35).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" class="axis" text-anchor="middle">' + (o.fmt ? o.fmt(v) : v) + '</text>';
    s += '<text x="' + (x + bw * 0.35).toFixed(1) + '" y="' + (H - 6) + '" class="axis" text-anchor="middle">' + esc(labels[i]) + '</text>';
  });
  if (o.target) { var ty = H - pb - o.target / max * (H - pb - pt); s += '<line x1="' + pl + '" x2="' + (W - pl) + '" y1="' + ty + '" y2="' + ty + '" class="target"/><text x="' + (W - pl) + '" y="' + (ty - 4) + '" class="axis" text-anchor="end">goal ' + o.target + '</text>'; }
  return s + '</svg>';
}
function bodySvg(st){
  var col = function(m){ return 'fill="var(--st-' + (st[m] ? st[m].state : 'ready') + ')"'; };
  var neutral = 'fill="var(--st-none)"';
  function fig(ox, back){
    var g = '<g transform="translate(' + ox + ',0)">';
    g += '<circle cx="60" cy="16" r="12" ' + neutral + '/><rect x="54" y="27" width="12" height="9" ' + neutral + '/>';
    g += '<ellipse cx="33" cy="46" rx="13" ry="10" ' + col('Shoulders') + '/><ellipse cx="87" cy="46" rx="13" ry="10" ' + col('Shoulders') + '/>';
    if (!back) {
      g += '<rect x="41" y="39" width="38" height="27" rx="9" ' + col('Chest') + '/><rect x="47" y="68" width="26" height="40" rx="8" ' + col('Abs') + '/>';
      g += '<rect x="19" y="56" width="12" height="34" rx="6" ' + col('Biceps') + '/><rect x="89" y="56" width="12" height="34" rx="6" ' + col('Biceps') + '/>';
      g += '<rect x="38" y="114" width="20" height="60" rx="9" ' + col('Quads') + '/><rect x="62" y="114" width="20" height="60" rx="9" ' + col('Quads') + '/>';
      g += '<rect x="40" y="178" width="16" height="50" rx="8" ' + col('Calves') + '/><rect x="64" y="178" width="16" height="50" rx="8" ' + col('Calves') + '/>';
    } else {
      g += '<rect x="41" y="39" width="38" height="48" rx="10" ' + col('Back') + '/><rect x="41" y="89" width="38" height="22" rx="9" ' + col('Glutes') + '/>';
      g += '<rect x="19" y="56" width="12" height="34" rx="6" ' + col('Triceps') + '/><rect x="89" y="56" width="12" height="34" rx="6" ' + col('Triceps') + '/>';
      g += '<rect x="38" y="114" width="20" height="60" rx="9" ' + col('Hamstrings') + '/><rect x="62" y="114" width="20" height="60" rx="9" ' + col('Hamstrings') + '/>';
      g += '<rect x="40" y="178" width="16" height="50" rx="8" ' + col('Calves') + '/><rect x="64" y="178" width="16" height="50" rx="8" ' + col('Calves') + '/>';
    }
    g += '<rect x="17" y="92" width="10" height="32" rx="5" ' + neutral + '/><rect x="93" y="92" width="10" height="32" rx="5" ' + neutral + '/>';
    return g + '<text x="60" y="246" class="axis" text-anchor="middle">' + (back ? 'Back' : 'Front') + '</text></g>';
  }
  return '<svg class="chart body" viewBox="0 0 270 252" role="img" aria-label="Estimated muscle recovery, front and back">' + fig(5, false) + fig(145, true) + '</svg>';
}
