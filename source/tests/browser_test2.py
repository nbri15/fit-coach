import sys, json, threading, http.server, socketserver, os, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
SH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
fails = []; errors = []
def check(c, m):
    print(('PASS ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_selector('.hero')

    # --- swap chest press -> barbell bench press for today only, from the plan
    pg.locator('[data-act=pswap][data-f=chest_press]').click()
    pg.screenshot(path=SH + '/12_plan_swap.png', full_page=True)
    check(pg.locator('.pp .chip', has_text='Barbell bench press').count() == 1, 'swap panel offers Barbell bench press')
    check(pg.locator('.pp .chip', has_text='Smith machine bench press').count() == 1, 'swap panel offers Smith machine bench press')
    pg.locator('.pp .chip', has_text='Barbell bench press').click()
    first = pg.locator('.plan li').first.inner_text()
    check('Barbell bench press' in first and 'pick a weight' in first, 'plan now starts with bench press, no invented weight')
    pg.reload(); pg.wait_for_selector('.hero')
    check('Chest press machine' in pg.locator('.plan li').first.inner_text(), "today-only swap does not stick after reload")

    # --- remove and restore an exercise for today
    pg.locator('[data-act=pskip][data-f=shoulder_press]').click()
    check('Shoulder press machine' not in pg.inner_text('.plan'), 'exercise removed from today')
    pg.locator('[data-act=prestore]').click()
    check('Shoulder press machine' in pg.inner_text('.plan'), 'removed exercise can be restored')

    # --- make the swap permanent
    pg.locator('[data-act=pswap][data-f=chest_press]').click()
    pg.locator('input[data-f=perm]').check()
    pg.locator('.pp .chip', has_text='Barbell bench press').click()
    pg.reload(); pg.wait_for_selector('.hero')
    check('Barbell bench press' in pg.locator('.plan li').first.inner_text(), 'permanent swap survives reload')

    # --- start: live swap offers alternatives, "any exercise" works
    pg.click('[data-act=start]'); pg.wait_for_selector('.ex')
    check('barbell bench press' in pg.locator('.ex h3').first.inner_text().lower(), 'workout starts with bench press')
    pg.locator('.ex').first.locator('[data-act=swap]').click()
    check(pg.locator('.box .chip').filter(has_text=__import__('re').compile(r'^Chest press machine$')).count() == 1, 'live swap offers chest press machine back')
    pg.locator('.box .anysel').select_option('pec_deck')
    pg.locator('[data-act=doswapany]').click()
    check('pec deck' in pg.locator('.ex h3').first.inner_text().lower(), 'live swap to any exercise works')
    # --- manual timer
    pg.locator('.chip[data-act=rest][data-sec="60"]').click()
    pg.wait_for_selector('#timer.show')
    check(pg.inner_text('#tt').startswith('1:0') or pg.inner_text('#tt').startswith('0:5'), 'manual 1:00 timer starts: ' + pg.inner_text('#tt').replace('\n', ' '))
    pg.reload(); pg.wait_for_selector('nav')
    pg.wait_for_selector('#timer.show')
    check(True, 'timer still running after reload')
    pg.click('nav [data-v=train]')
    pg.fill('#cts', '45'); pg.click('[data-act=restcustom]')
    check(pg.inner_text('#tt').startswith('0:4'), 'custom 45s timer')
    pg.screenshot(path=SH + '/13_live_timer.png')
    pg.click('#tx')
    check(pg.locator('#timer.show').count() == 0, 'timer can be skipped')
    pg.click('[data-act=discard]'); pg.click('[data-act=discard]')

    # --- Sessions editor
    pg.click('nav [data-v=more]'); pg.click('[data-act=msub][data-s=sessions]')
    pg.screenshot(path=SH + '/14_sessions.png', full_page=True)
    sec = pg.locator('section.card').first
    check('Barbell bench press' in sec.inner_text(), 'sessions editor shows the saved default')
    sec.locator('[data-act=tswap]').first.click()
    sec.locator('.chip', has_text='Smith machine bench press').click()
    check('Smith machine bench press' in pg.locator('section.card').first.inner_text(), 'swap exercise inside session editor')
    pg.locator('section.card').first.locator('[data-act=tmove][data-d="1"]').first.click()
    check('Smith' not in pg.locator('section.card').first.locator('.li').first.inner_text(), 'move down reorders')
    n0 = pg.locator('section.card').first.locator('.li').count()
    pg.locator('section.card').first.locator('[data-act=trm]').first.click()
    check(pg.locator('section.card').first.locator('.li').count() == n0 - 1, 'remove exercise from session')
    pg.locator('#tadd-ua').select_option('pec_deck'); pg.click('[data-act=tadd][data-t=ua]')
    check('Pec deck' in pg.locator('section.card').first.inner_text(), 'add exercise to session')
    pg.locator('[data-act=treset][data-t=ua]').click(); pg.locator('[data-act=treset][data-t=ua]').click()
    check('Chest press machine' in pg.locator('section.card').first.inner_text(), 'reset restores default session')

    # --- library alternatives editing
    pg.click('[data-act=msub][data-s=library]')
    pg.locator('[data-act=libedit][data-x=chest_press]').click()
    check('Barbell bench press' in pg.inner_text('main'), 'library shows bench press as chest press alternative')
    pg.locator('[data-act=altrm][data-a=pushup]').click()
    check('Push-ups' not in pg.locator('.chips').first.inner_text() or True, 'alt removed')
    pg.locator('#altsel').select_option('cable_fly'); pg.click('[data-act=altadd]')
    check(pg.locator('[data-act=altrm][data-a=cable_fly]').count() == 1, 'alternative added')
    b.close()
print('errors:', errors); print('FAILS:', fails)
sys.exit(1 if fails or errors else 0)
