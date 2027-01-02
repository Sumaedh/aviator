# A phone, driven with real touch events through the browser's own input pipeline (not by setting the game's variables), held sideways and upright.
# Needs Playwright, Chrome, and the game served with three.js from local files: usage  python3 tests/phone.py <folder being served> [aircraft]
import sys, subprocess, time
from playwright.sync_api import sync_playwright
ROOT, AC = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'peregrine'
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8768', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1); bad = []
def check(name, ok, detail=''): print(('  ok   ' if ok else '  FAIL ') + name, detail); bad.append(name) if not ok else None
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'])
        for W, H in ((844, 390), (390, 844)):
            print('screen', W, 'x', H)
            ctx = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')
            pg = ctx.new_page(); logs = []; cdp = ctx.new_cdp_session(pg)
            pg.on('console', lambda m: logs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') and 'ReadPixels' not in m.text and '404' not in m.text else None); pg.on('pageerror', lambda e: logs.append('PAGEERROR: ' + str(e)))
            pg.goto('http://127.0.0.1:8768/index.html?test=1&quality=0'); pg.wait_for_function('window.__ready === true', timeout=60000)
            box = lambda sel: pg.evaluate("s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, b: r.bottom }; }", sel)
            touch = lambda kind, pts: (cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, x, y in pts]}), pg.wait_for_timeout(200))  # the page hears a finger at its next frame: wait for it before stepping the game
            st = lambda: pg.evaluate("(() => { const p = __player(), f = p.pos.clone(); p.forward(f); return { x: +__pad.x.toFixed(2), y: +__pad.y.toFixed(2), thr: __pad.thr, hdg: Math.round((Math.atan2(f.x, -f.z) * 57.3 + 360) % 360), kt: Math.round(p.ias * 1.944), agl: Math.round(p.agl), ground: p.onGround, weapon: p.weapon, alive: p.alive }; })()")
            turned = lambda a, b: abs((b - a + 540) % 360 - 180)
            pg.evaluate("document.querySelector('#nav [data-tab=free]').click()"); pg.evaluate(f"__save.aircraft = '{AC}'; __save.thumbs = 'full'"); fb = box('#fly'); pg.touchscreen.tap(fb['x'], fb['y']); pg.wait_for_timeout(300)
            check('Fly button starts the flight and shows the controls', pg.evaluate("document.body.classList.contains('flying') && !document.getElementById('pad').hidden && !document.getElementById('zone').hidden"))
            check('nothing covers the screen when the phone is upright', pg.evaluate("document.elementFromPoint(innerWidth * 0.25, innerHeight * 0.5).id") == 'zone')
            s, t, w, btns = box('#stick'), box('#thr'), box('#pad [data-key=KeyR]'), box('#btns'); check('stick and buttons do not overlap', s['r'] < btns['l'] or s['t'] > btns['b'], f"stick right edge {round(s['r'])}, buttons left edge {round(btns['l'])}")
            fx, fy, top = W * 0.3, H * 0.45, (2, t['x'], t['t'] + 6)                                                       # a thumb put down away from where the stick is drawn; a second finger at the top of the throttle
            touch('touchStart', [(1, fx, fy)]); touch('touchMove', [(1, fx + 60, fy)]); a = st(); check('a thumb anywhere on the left moves the stick', a['x'] > 0.8, a)
            h0 = a['hdg']; touch('touchStart', [(1, fx + 60, fy), top]); pg.evaluate('__adv(4, false)'); a = st(); check('on the runway the stick steers, without rolling the aircraft over', a['ground'] and a['alive'] and turned(h0, a['hdg']) > 8, a)
            touch('touchEnd', []); pg.evaluate("__fly({ tab: 'free', sub: 'free', aircraft: '%s' })" % AC); touch('touchStart', [(1, fx, fy), top]); pg.evaluate('__adv(11, false)')
            touch('touchMove', [(1, fx, fy - 55), top]); pg.evaluate('__adv(1, false)'); n = 0
            while st()['ground'] and n < 12: pg.evaluate('__adv(1, false)'); n += 1
            a = st(); check('stick up takes off', not a['ground'] and a['alive'], a)
            touch('touchMove', [(1, fx + 60, fy), top]); pg.evaluate('__adv(3, false)'); a = st(); check('a hard turn straight after liftoff does not put a wing in the ground', a['alive'], a)
            touch('touchMove', [(1, fx, fy - 55), top]); n = 0
            while st()['agl'] < 110 and n < 20: pg.evaluate('__adv(1, false)'); n += 1
            touch('touchMove', [(1, fx, fy), top]); pg.evaluate('__adv(1.5, false)'); h0 = st()['hdg']
            touch('touchMove', [(1, fx + 60, fy), top]); pg.evaluate('__adv(4, false)'); a = st(); check('in the air the stick turns the aircraft', a['alive'] and turned(h0, a['hdg']) > 25, f"{turned(h0, a['hdg'])} degrees in 4 s at {a['agl']} m")
            touch('touchEnd', []); pg.wait_for_timeout(100); a = st(); check('letting go centres the stick', a['x'] == 0 and a['y'] == 0, a)
            before = a['weapon']; pg.touchscreen.tap(w['x'], w['y']); pg.evaluate('__adv(0.1, false)'); a = st(); label = pg.evaluate("document.querySelector('#pad [data-key=KeyR]').textContent")
            check('Weapon button changes the weapon and names it', a['weapon'] != before and label == {'aam': 'Missiles', 'rocket': 'Rockets', 'bomb': 'Bombs'}[a['weapon']], f"{before} -> {a['weapon']}, button reads {label}")
            # the easy thumbs, what a phone gets by itself: Take off, one thumb, three buttons, More, Land
            pg.evaluate("__save.thumbs = 'easy'; __fly({ tab: 'free', sub: 'free', aircraft: '%s', start: 'runway' })" % AC); pg.evaluate('__adv(0.5, false)'); seen = lambda: pg.evaluate("[...document.querySelectorAll('#pad button')].filter(b => b.getClientRects().length).map(b => b.innerText.replace(/\\s+/g, ' '))")
            check('on the runway there is one button to press', [t for t in seen() if t not in ('Pause', 'More')] == ['Take off'], seen()); g = box('#ezGo'); pg.touchscreen.tap(g['x'], g['y']); pg.evaluate('__adv(1, false)'); n = 0
            while st()['agl'] < 90 and n < 40: pg.evaluate('__adv(1, false)'); n += 1
            a = st(); check('Take off takes off without a thumb on the stick', a['alive'] and a['agl'] >= 90, a); pg.evaluate('__adv(4, false)'); h0 = st()['hdg']
            touch('touchStart', [(1, fx, fy)]); touch('touchMove', [(1, fx + 60, fy)]); pg.evaluate('__adv(4, false)'); a = st(); check('one thumb turns it', a['alive'] and turned(h0, a['hdg']) > 25, f"{turned(h0, a['hdg'])} degrees in 4 s"); touch('touchEnd', [])
            s, parts = box('#stick'), [box(k) for k in ('#ezFire', '#ezTarget') + (('#ezFlare',) if pg.evaluate('!!__player().spec.flares') else ())]; over = lambda a, b: (a['x'] - b['x']) ** 2 + (a['y'] - b['y']) ** 2 < ((a['w'] + b['w']) / 2) ** 2
            check('stick and round buttons do not overlap', not any(over(a, b) for i, a in enumerate([s] + parts) for b in parts[i:]) and all(q['r'] <= W and q['b'] <= H and q['w'] >= 60 for q in parts))
            m = box('#padTop [data-key=More]'); pg.touchscreen.tap(m['x'], m['y']); pg.evaluate('__adv(0.1, false)'); q = box('#btns [data-key=Land]'); pg.touchscreen.tap(q['x'], q['y']); pg.evaluate('__adv(0.1, false)'); check('More holds Land, and closes when it is pressed', pg.evaluate("__player().ez.home === 'field' && !document.getElementById('pad').classList.contains('more')")); n = 0
            while not (st()['ground'] and st()['kt'] < 20) and st()['alive'] and n < 50: pg.evaluate('__adv(5, false)'); n += 1
            a = st(); check('and then it lands by itself', a['alive'] and a['ground'] and a['kt'] < 20, a)
            pg.evaluate('__jpg()'); pg.screenshot(path=f'{ROOT}/phone_{W}.png'); check('no errors or warnings', not logs, logs[:5]); ctx.close()
        b.close()
finally: srv.terminate()
print('all passed' if not bad else f'{len(bad)} failed'); sys.exit(1 if bad else 0)
