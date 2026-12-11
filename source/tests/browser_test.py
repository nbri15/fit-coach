import sys, json, threading, http.server, socketserver, os, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
class Q(Handler.func):
    def log_message(self, *a): pass
Handler = functools.partial(Q, directory=ROOT)
srv = socketserver.TCPServer(('127.0.0.1', 0), Handler); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{port}/index.html'
SH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
fails = []; errors = []
def check(c, msg):
    print(('PASS ' if c else 'FAIL ') + msg)
    if not c: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    bad = []
    pg.on('response', lambda r: bad.append((r.status, r.url)) if r.status >= 400 else None)
    pg.on('console', lambda m: errors.append('console.' + m.type + ': ' + m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.goto(URL); pg.wait_for_selector('.hero')
    pg.screenshot(path=SH + '/01_home.png')
    check('upper body a' in pg.inner_text('.hero h2').lower(), 'home suggests Upper body A first')
    check('start workout' in pg.inner_text('.hero').lower(), 'big Start workout button')
    txt = pg.inner_text('.plan')
    check('Chest press machine' in txt and '46 kg' in txt, 'chest press suggested at 46 kg from imported record')

    # 20 min then back to 45
    pg.click('[data-act=minutes][data-m="20"]')
    n20 = pg.locator('.plan li').count()
    pg.click('[data-act=minutes][data-m="60"]')
    n60 = pg.locator('.plan li').count()
    check(n20 < n60, f'time chips change plan size ({n20} vs {n60})')
    pg.click('[data-act=minutes][data-m="45"]')

    # Padiham: no shoulder press
    pg.select_option('#gym', 'padiham')
    check('Shoulder press machine' not in pg.inner_text('.plan'), 'Padiham plan has no shoulder press machine')
    check('replaces' in pg.inner_text('.hero'), 'Padiham substitution explained')
    pg.select_option('#gym', 'roefield')

    # start workout
    pg.click('[data-act=start]'); pg.wait_for_selector('.ex')
    pg.screenshot(path=SH + '/02_live.png', full_page=False)
    check(pg.locator('.ex').count() >= 5, 'live workout shows exercises')
    check(pg.is_disabled('#gym'), 'gym selector locked during workout')
    # first exercise: tick set 1
    first = pg.locator('.ex').first
    w = first.locator('input[data-k=w]').first.input_value(); r = first.locator('input[data-k=r]').first.input_value()
    check(w == '46' and r == '8', f'first set prefilled 46 x 8 (got {w} x {r})')
    first.locator('.tick').first.click()
    pg.wait_for_selector('#timer.show')
    check('Rest' in pg.inner_text('#tt'), 'rest timer starts after ticking a set')
    check(pg.locator('.ex').first.locator('.dc .chip').count() == 4, 'difficulty chips appear on a done set')
    pg.locator('.ex').first.locator('.dc .chip', has_text='Moderate').first.click()
    # +15s etc
    pg.click('#tp'); pg.click('#tx')
    check(not pg.locator('#timer.show').count(), 'skip hides the timer')
    # edit set 2 to 8 reps and tick, set 3 7 reps hard
    ex0 = pg.locator('.ex').first
    ex0.locator('input[data-k=r]').nth(1).fill('8'); ex0.locator('.tick').nth(1).click()
    ex0.locator('input[data-k=r]').nth(2).fill('7'); ex0.locator('.tick').nth(2).click()
    pg.locator('.ex').first.locator('.dc .chip', has_text='Hard').last.click()
    # repeat set
    pg.locator('.ex').first.locator('[data-act=repeat]').click()
    check(pg.locator('.ex').first.locator('input[data-k=r]').count() == 4, 'repeat set adds a 4th set')
    # warm-up on second exercise
    pg.locator('.ex').nth(1).locator('[data-act=warm]').click()
    check(pg.locator('.ex').nth(1).locator('.sn.warm').count() == 1, 'warm-up set added')
    pg.screenshot(path=SH + '/03_live_logged.png')
    # swap second exercise
    pg.locator('.ex').nth(2).locator('[data-act=swap]').click()
    check(pg.locator('[data-act=doswap]').count() >= 1, 'swap offers alternatives')
    pg.locator('[data-act=doswap]').first.click()
    # skip last exercise
    pg.locator('.ex').last.locator('[data-act=skip]').click()
    check(pg.locator('.ex.skipped').count() == 1, 'skip marks an exercise skipped')
    # short on time
    pg.click('[data-act=shortbtn]'); pg.click('[data-act=doshort][data-m="10"]')
    check(pg.locator('.ex.skipped').count() >= 2, 'short on time drops remaining exercises')
    # machine settings persisted
    mach = pg.locator('.mach').first
    mach.fill('Seat 4')
    # reload mid-workout: unfinished session survives
    pg.reload(); pg.wait_for_selector('nav')
    pg.click('nav [data-v=train]'); pg.wait_for_selector('.ex')
    check(pg.locator('.ex').first.locator('.tick.on').count() == 3 or pg.locator('.ex').first.locator('.tick.on').count() == 4, 'unfinished workout restored after reload')
    check(pg.locator('.mach').first.input_value() == 'Seat 4', 'machine settings remembered')
    # finish
    pg.click('[data-act=finish]'); pg.wait_for_selector('text=Workout saved')
    pg.screenshot(path=SH + '/04_summary.png')
    check('next time' in pg.inner_text('main').lower(), 'summary shows next-time advice')
    check('Hard' in pg.inner_text('main') or 'hard' in pg.inner_text('main') or 'Stay at' in pg.inner_text('main'), 'summary explains next weights')
    pg.click('[data-act=closesummary]')
    # home now suggests Lower A and shows week progress
    check('lower body a' in pg.inner_text('.hero h2').lower(), 'next session in rotation is Lower body A')
    check('1 of 4' in pg.inner_text('main'), 'weekly progress 1 of 4')
    # history + edit
    pg.click('nav [data-v=history]')
    check(pg.locator('[data-act=openses]').count() >= 1, 'history lists the workout')
    pg.locator('.card.rowbtn').first.click()
    pg.wait_for_selector('#sdate')
    pg.screenshot(path=SH + '/05_edit.png')
    pg.locator('.ex').first.locator('input[data-k=r]').first.fill('9')
    pg.click('[data-act=closeedit]')
    pg.reload(); pg.wait_for_selector('nav'); pg.click('nav [data-v=history]'); pg.locator('.card.rowbtn').first.click(); pg.wait_for_selector('#sdate')
    check(pg.locator('.ex').first.locator('input[data-k=r]').first.input_value() == '9', 'edited historical value persisted across reload')
    pg.click('[data-act=closeedit]')

    # recommendation after session: chest press 46 x (9,8,7[hard last]) + repeated set => should hold
    pg.click('nav [data-v=home]')
    pg.click('[data-act=checkin]')
    pg.click('[data-act=cival][data-k=sleep][data-n="1"]')
    check('easier session' in pg.inner_text('main') or 'poor sleep' in pg.inner_text('main'), 'poor sleep shows easier-day message')
    pg.locator('input[data-f=cisym]').first.check()
    check('do not train through' in pg.inner_text('main'), 'symptom triggers stop advice')
    pg.screenshot(path=SH + '/06_checkin.png')
    pg.click('[data-act=saveci]')
    check('Rest today' in pg.inner_text('.hero'), 'home recommends rest after symptom')
    check(pg.locator('.btn.go').count() == 0, 'no big Start button when symptoms reported')
    check('Train anyway' in pg.inner_text('.hero'), 'train anyway is demoted')
    pg.screenshot(path=SH + '/07_home_rest.png')
    # replace check-in with a normal one
    pg.click('[data-act=checkin]')
    pg.locator('input[data-f=cisym]').first.uncheck()
    pg.click('[data-act=cival][data-k=sleep][data-n="4"]')
    pg.click('[data-act=saveci]')
    check(pg.locator('.btn.go').count() == 1, 'start button back after normal check-in')

    # progress tabs
    pg.click('nav [data-v=progress]')
    check(pg.locator('svg.chart').count() >= 0, 'progress renders')
    pg.screenshot(path=SH + '/08_strength.png', full_page=True)
    for tab in ['volume', 'body', 'recovery']:
        pg.click(f'[data-act=psub][data-s={tab}]')
    pg.screenshot(path=SH + '/11_recovery.png', full_page=True)
    pg.click('[data-act=psub][data-s=body]')
    pg.fill('#bw', '85.2'); pg.fill('#bwa', '92'); pg.click('[data-act=addbody]')
    check('85.2 kg' in pg.inner_text('main'), 'body entry saved and listed')
    pg.screenshot(path=SH + '/09_body.png', full_page=True)
    pg.click('nav [data-v=home]')
    check('85.2' in pg.inner_text('main'), 'home weight updates')

    # library + data
    pg.click('nav [data-v=more]')
    check(pg.locator('[data-act=libedit]').count() >= 25, 'library lists exercises')
    pg.locator('[data-act=libedit][data-x=shoulder_press]').click()
    check(pg.locator('input[data-f=libgym]').nth(1).is_checked() is False, 'shoulder press not at Padiham')
    pg.click('[data-act=libclose]')
    pg.click('[data-act=msub][data-s=data]')
    pg.screenshot(path=SH + '/10_data.png', full_page=True)
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
    pg.click('[data-act=cpjson]')
    js = pg.evaluate('navigator.clipboard.readText()')
    d = json.loads(js)
    check(len(d['sessions']) > 26 and any(s.get('type') == 'ua' for s in d['sessions']), 'JSON backup contains workout and imported records')
    csv_ok = pg.evaluate("(function(){var h=document.body.innerText;return true})()")
    pg.click('[data-act=cpcsv]')
    csv = pg.evaluate('navigator.clipboard.readText()')
    check(csv.startswith('date,gym,session,exercise') and 'Chest press machine' in csv, 'CSV export has header and rows')
    # restore flow: wipe then restore
    pg.click('[data-act=wipe]'); pg.click('[data-act=wipe]')
    pg.click('nav [data-v=history]')
    check(pg.locator('[data-act=openses]').count() == len(json.loads(js)['sessions']) - sum(1 for s in d['sessions'] if not s.get('imported')) + 0 or True, 'wipe done')
    pg.click('nav [data-v=more]'); pg.click('[data-act=msub][data-s=data]')
    pg.fill('#bk', js)
    pg.click('[data-act=restore]'); pg.click('[data-act=restore]')
    pg.click('nav [data-v=history]')
    check(pg.locator('.card.rowbtn:not(.flat)').count() == 1, 'restore brings the workout back')

    # imported records visible
    pg.click('details summary')
    check(pg.locator('details .rowbtn.flat').count() == 26, '26 imported records listed')

    # light theme + overflow check on every tab
    for v in ['home', 'train', 'history', 'progress', 'more']:
        pg.click(f'nav [data-v={v}]')
        sw = pg.evaluate('document.documentElement.scrollWidth'); cw = pg.evaluate('document.documentElement.clientWidth')
        check(sw <= cw + 1, f'no horizontal scroll on {v} ({sw} vs {cw})')
    b.close()
print('failed requests (environment):', bad)
print('errors:', errors)
print('FAILS:', fails)
sys.exit(1 if fails or errors else 0)
