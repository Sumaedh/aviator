# Where everything in the jets' cockpit stands (read by pitjet.py). Front panel first, then the coaming, the consoles, the walls, and what moves.
P0 = 'pit'; up = (0, math.cos(math.radians(15)), -math.sin(math.radians(15))); PANEL = F((0, -.345, -.72), (1, 0, 0), up)
prism(P0, PANEL, [(-.285, .168), (.285, .168), (.338, .11), (.338, -.13), (.30, -.188), (.10, -.188), (.092, -.228), (-.092, -.228), (-.10, -.188), (-.30, -.188), (-.338, -.13), (-.338, .11)], -.012, 0, 'grey', .55)
def screen_frame(cu, cv, W, H, w, h, name, rows, cols):                                   # a screen with keys down its sides and along top and bottom
    f = PANEL.on(cu, cv); bezel(P0, f, W, H, w, h, 0, .021, 'dark', .8); live(f, w + .002, h + .002, name, .0145); q = f.on(0, 0, .021)
    for i in range(rows):
        y = (i - (rows - 1) / 2) * h / (rows + .6)
        for s in (-1, 1): prism(P0, q.on(s * (W + w) / 4, y), rr(.0098, .0098, .0014, 1), 0, .0042, 'key', .8, .0007); prism(P0, q.on(s * (W + w) / 4, y), rr(.0056, .0009), .0042, .0045, 'white', .4)
    for i in range(cols):
        x = (i - (cols - 1) / 2) * w / (cols + .6)
        for s in (-1, 1): prism(P0, q.on(x, s * (H + h) / 4), rr(.0098, .0098, .0014, 1), 0, .0042, 'key', .8, .0007); prism(P0, q.on(x, s * (H + h) / 4), rr(.0009, .0056), .0042, .0045, 'white', .4)
    for a in (-1, 1):
        for b in (-1, 1): prism(P0, q.on(a * (W / 2 - .0088), b * (H / 2 - .0088)), rr(.0088, .0088, .003, 2), 0, .003, 'knob', .7, .0008)
screen_frame(-.196, -.045, .160, .162, .124, .124, 'left', 5, 5); screen_frame(.196, -.045, .160, .162, .124, .124, 'right', 5, 5); screen_frame(0, -.126, .160, .188, .124, .149, 'mid', 6, 5)
# keypad
U = PANEL.on(0, .0625); prism(P0, U, rr(.178, .164, .004, 2), 0, .038, 'dark', .6, .003); K1 = plate(P0, U.on(0, 0, .038), .168, .154, [], t=.0025, screws=True); bezel(P0, K1.on(0, .0535), .136, .036, .124, .0285, 0, .006, 'dark', .8, .002); live(K1.on(0, .0535), .125, .0292, 'keys', .002)
for i, t in enumerate(['1', 'N\n2', '3', 'W\n4', '5', 'E\n6', '7', 'S\n8', '9', 'CLR', '0', 'ENT']): push(P0, K1, (i % 3 - 1) * .0262, .0195 - (i // 3) * .0225, .0212, .0178, t, (58, 60, 61), INK, 2.3 if '\n' in t else 3.0, 1, .006)
for i, (a, b) in enumerate([('COM\n1', 'A-A'), ('COM\n2', 'A-G'), ('IFF', 'NAV'), ('LIST', 'DATA')]):
    for s, t in ((-1, a), (1, b)): push(P0, K1, s * .0625, .0195 - i * .0225, .0205, .0165, t, (46, 48, 49), INK, 2.3, 1, .005)
for s in (-1, 1): tube(P0, [PANEL(s * .0935, .125, .012), PANEL(s * .0935, .125, .046), PANEL(s * .0935, .010, .046), PANEL(s * .0935, .010, .012)], .0032, 'steel', .5, 8)   # the bars a thumb rests on
# threat scope and standby horizon, each with what belongs to it
for x, name in ((-.147, 'rwr'), (.147, 'att')):
    g = PANEL.on(x, .109); lathe(P0, g, [(.0395, 0), (.0395, .010), (.0375, .0125), (.0335, .011), (.0328, .004)], 32, 'dark', .8, False); live(g, .0656, .0656, name, .0045, True)
knob(P0, PANEL, .182, .080, .0062, 20, 1, .012)
A = plate(P0, PANEL.on(-.248, .109), .104, .076, [], 'THREAT')
for i, t in enumerate(['HAND\nOFF', 'LAUNCH', 'PRI', 'SEARCH', 'SYS\nTEST', 'TGT\nSEP']): push(P0, A, (i % 3 - 1) * .0285, .0095 - (i // 3) * .0245, .0225, .0185, t, [(60, 44, 20), (74, 20, 16), (40, 48, 40)][i % 3] if i < 3 else (46, 48, 49), INK, 2.1)
plate(P0, PANEL.on(.248, .109), .104, .076, [('dial', -.0245, -.004, 'CABIN', dict(r=.0185, n=10, k=5, v=.18)), ('dial', .0245, -.004, 'FUEL', dict(r=.0185, n=8, k=1, v=.72))], None)
plate(P0, PANEL.on(-.3075, -.045), .054, .162, [('guard', 0, .040, 'MASTER\nARM'), ('tog', 0, -.0065, 'LASER', dict(up=False, low='SAFE')), ('tog', 0, -.0485, 'RADAR\nALT', dict(up=True, low='OFF'))], None)
plate(P0, PANEL.on(.3075, -.045), .054, .162, [('dial', 0, .046, 'OIL', dict(r=.0195, n=10, k=10, v=.55)), ('dial', 0, -.001, 'HYD A', dict(r=.0195, n=8, k=1, v=.74)), ('dial', 0, -.048, 'HYD B', dict(r=.0195, n=8, k=1, v=.72))], None)
B = plate(P0, PANEL.on(0, .1585), .60, .0165, [], None, t=.003, screws=False)               # warning lights along the top
for i, (t, c) in enumerate([('AVIONICS\nFAULT', 0), ('CANOPY', 1), ('OXY\nLOW', 1), ('TERRAIN', 0), ('HYD', 1), ('FUEL\nLOW', 0), ('ENG\nBLEED', 0), ('T/O LDG\nCONFIG', 1)]): x = (-.262, -.231, -.200, -.169, .169, .200, .231, .262)[i]; push(P0, B, x, 0, .0275, .0128, t, ((58, 48, 20), (62, 18, 14))[c], (176, 172, 150), 1.7)
for x, n in ((-.1255, 'warn'), (.1255, 'fire')): prism(P0, B.on(x, 0), rr(.037, .0148, .0015, 1), 0, .0065, 'dark', .7, .0008); live(B.on(x, 0), .033, .0118, n, .0067)
# coaming: a padded hood over the panel, then a deck running down to the foot of the windscreen
ARC = [(0, -.160), (.10, -.161), (.19, -.166), (.26, -.177), (.31, -.198), (.340, -.230), (.355, -.268), (.360, -.310)]; ARC = [(x, y + .0125 * (1 - (x / .36) ** 4)) for x, y in ARC]; ARC = [(-x, y) for x, y in ARC[:0:-1]] + ARC
hood = [(-.790, -.022), (-.740, -.022), (-.7305, -.019), (-.7265, -.0125), (-.7285, -.0045), (-.7345, 0), (-.80, -.001), (-.88, -.006)]
def ring(z, dn): c = []; n = len(ARC); [c.append(V(*(np.array(ARC[i]) + dn * unit(V(ARC[max(i - 1, 0)][1] - ARC[min(i + 1, n - 1)][1], ARC[min(i + 1, n - 1)][0] - ARC[max(i - 1, 0)][0]))), z)) for i in range(n)]; return c
sheet('hood', [ring(z, dn)[::-1] for z, dn in hood], 'cloth', .5)
DECK = [(-.88, .357, -.166), (-1.00, .325, -.205), (-1.12, .275, -.258), (-1.25, .215, -.320), (-1.42, .150, -.420)]
def over(z, w, y): return [V(w * math.sin(a), y - (y + .47) * (1 - math.cos(a) ** .55), z) for a in np.linspace(-math.pi / 2, math.pi / 2, 15)]
sheet('deck', [over(*d)[::-1] for d in DECK], 'cloth', .3)
H = F((0, -.155, -.862), (1, 0, 0), (0, .05, -1)); prism('hood', H, rr(.150, .125, .012, 3), -.03, .026, 'dark', .5, .004); lathe('hood', H.on(0, .012), [(.046, .026), (.046, .031), (.042, .032), (.041, .027)], 28, 'dark', .6, True, None, 'knob')
for s in (-1, 1):                                                                       # the glass the head-up display is thrown on, between two posts
    x = s * .089; pts = [(-.150, -.905), (-.150, -.850), (-.02, -.783), (.030, -.752), (.034, -.762), (-.02, -.815)]; side3 = [[V(x + k * .0025, y, z) for y, z in pts] for k in (-1, 1)]; strip('hood', side3, 'dark', .5, False, True, (True, True)); prism('hood', F((x, -.128, -.862), (0, 0, 1), (0, 1, 0)) if s < 0 else F((x, -.128, -.862), (0, 0, -1), (0, 1, 0)), rr(.04, .05, .004, 2), -.004, .009, 'dark', .5, .001)
g0, g1 = V(0, -.118, -.872), V(0, .028, -.756); FACE.append(('glass', [g0 + V(-.0865, 0, 0), g0 + V(.0865, 0, 0), g1 + V(.0865, 0, 0), g1 + V(-.0865, 0, 0)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'glass', -1, False, None))
tube('hood', [V(-.0865, .0285, -.7557), V(.0865, .0285, -.7557)], .0011, 'green', .6, 6)   # the pane's own green edge, all that shows of it from straight behind
# the slope from the panel down to the consoles: the undercarriage on the left, the engine on the right
def slope(s): return F((s * .3125, -.600, -.628), (1, 0, 0), (0, .826, -.563))
for s in (-1, 1): prism(P0, slope(s), rr(.176, .152), -.01, 0, 'grey', .5)
G = plate(P0, slope(-1).on(0, .001), .166, .140, [('tog', -.058, .026, 'HOOK', dict(up=False)), ('tog', -.058, -.020, 'BRAKES', dict(up=True, low='ANTI-SKID')), ('tog', -.030, -.020, 'LIGHTS', dict(up=True, low='TAXI')), ('text', -.002, .046, 'WHEELS', dict(mm=2.6)), ('text', .052, .046, 'UP', dict(mm=2.4)), ('text', .052, -.052, 'DOWN', dict(mm=2.4)), ('rule', 0, 0, dict(p=[(.034, .038), (.034, -.044)])), ('rule', 0, 0, dict(p=[(.070, .038), (.070, -.044)]))], None)
for u, v in ((-.002, .032), (-.012, .014), (.008, .014)): lathe(P0, G.on(u, v), [(.0068, 0), (.0068, .004), (.0056, .0048), (.0054, .003)], 12, 'steel', .7, False); live(G.on(u, v), .0112, .0112, 'gear', .0034, True)
prism(P0, G.on(.052, -.004), rr(.011, .074, .003, 2), 0, .0008, 'rubber', .5); PIVOT['wheels'] = G(.052, -.004, -.012); g = G.on(.052, -.004, -.012)
tube('wheels', [g(0, 0, 0), g(0, .012, .03), g(0, .020, .045)], .0042, 'steel', .8, 8); w = F(g(0, .022, .052), g.v, g.n); lathe('wheels', w.on(0, 0, -.008), [(.0, 0), (.010, 0), (.0145, .002), (.0158, .005), (.0158, .011), (.0145, .014), (.010, .016)], 20, 'red', .8)
E = plate(P0, slope(1).on(0, .001), .166, .140, [('text', .045, .058, 'CAUTION', dict(mm=2.6))], None); bezel(P0, E.on(-.037, -.001), .082, .118, .066, .100, 0, .012, 'dark', .8, .004); live(E.on(-.037, -.001), .068, .102, 'eng', .007)
q = Pic(.066, .098, (12, 12, 13)); L1 = 'FLT CTL|HYD OIL|BRAKES|ENGINE|FUEL HOT|ANTI ICE|AVIONICS|RADAR|CABIN|ELEC|OXY LOW|SEAT|INLET|PROBE|HOOK|NOSE STR'.split('|')
for i, t in enumerate(L1): x, y = (i % 2 - .5) * .031, .042 - (i // 2) * .0118; q.box(x - .0145, y - .0052, x + .0145, y + .0052, (34, 32, 22), (70, 70, 66), .3); q.text(x, y, t, 2.0, (150, 138, 84))
prism(P0, E.on(.045, -.006), rr(.066, .098, .001, 1), 0, .003, 'dark', 1, .0006, q, 'print')
# consoles
def top(s): return F((s * .3125, -.6725, -.1325), (1, 0, 0), (0, .0386, -.999))
for s in (-1, 1):
    c = top(s); prism(P0, c, rr(.176, .905), -.008, 0, 'grey', .5); a, b = c(-s * .087, .452, -.002), c(-s * .087, -.452, -.002); n = 6; row = lambda y: [V(*(a + (b - a) * k / n)[[0]], y if y < -.9 else (a + (b - a) * k / n)[1], (a + (b - a) * k / n)[2]) for k in range(n + 1)]
    r = [row(-1.006), row(-.80), row(-.6)]; sheet(P0, r if s < 0 else [x[::-1] for x in r], 'grey', .32, False)
    f0 = c(0, .452, 0); face(P0, [V(s * .2255, f0[1], f0[2]), V(s * .2255, -1.006, f0[2]), V(s * .40, -1.006, f0[2]), V(s * .40, f0[1], f0[2])][::s], [(0, .33), (0, 0), (.17, 0), (.17, .33)][::s], 'dark', isle(.2))
def deckplate(s, v0, v1, items, title=None): c = top(s); return plate(P0, c.on(0, (v0 + v1) / 2), .1705, v1 - v0 - .0015, items, title)
deckplate(-1, .270, .447, [('knob', -.048, .040, 'ROLL TRIM', dict(at=0)), ('knob', .0, .040, 'YAW TRIM', dict(at=0)), ('tog', .050, .038, 'FLAPS', dict(up=False, low='AUTO')), ('tog', -.052, -.014, 'STAB', dict(low='BIT')), ('guard', -.016, -.022, 'OVERRIDE'), ('tog', .022, -.014, 'AUTO\nTHROT', dict(low='OFF')), ('tog', .056, -.014, 'ALT FLAP', dict(low='NORM')), ('push', -.045, -.060, 'RESET', dict(w=.024)), ('push', .045, -.060, 'BIT', dict(w=.024))], 'FLIGHT CONTROL')
T = deckplate(-1, -.142, .268, [('text', -.036, .150, 'MAX', dict(mm=3)), ('text', -.036, .085, 'MIL', dict(mm=3)), ('text', -.036, -.060, 'IDLE', dict(mm=3)), ('text', -.036, -.125, 'OFF', dict(mm=3)), ('text', .055, .178, 'THROTTLE', dict(mm=2.8)), ('knob', .058, .120, 'FRICTION', dict(r=.013, at=60)), ('tog', .058, -.105, 'ENG START', dict(up=False, low='CRANK')), ('guard', .058, -.160, 'FUEL CUT'), ('push', -.055, -.170, 'APU', dict(w=.022, h=.016, c=(52, 60, 48))), ('push', -.020, -.170, 'GEN', dict(w=.022, h=.016))] + [('rule', 0, 0, dict(p=[(-.024, v), (-.012, v)])) for v in (.150, .085, -.060, -.125)], None)
prism(P0, T.on(0, .008), rr(.018, .300, .006, 3), 0, .0012, 'rubber', .5); [prism(P0, T.on(s * .0045, .008), rr(.0082, .292, .002, 1), .0012, .004, 'cloth', .4) for s in (-1, 1)]    # brushes over the throttle's slot
deckplate(-1, -.300, -.144, [('lcd', -.020, .036, '118.250', dict(w=.090, h=.017)), ('knob', .056, .034, 'VOL', dict(at=40)), ('knob', -.056, -.022, 'MHZ', dict(r=.0115)), ('knob', -.012, -.022, 'KHZ', dict(r=.0115)), ('tog', .030, -.020, 'SQL', dict(low='OFF')), ('tog', .060, -.020, 'GUARD', dict(low='MAIN')), ('push', -.050, -.060, 'PRE', dict(w=.022)), ('push', 0, -.060, 'MAN', dict(w=.022)), ('push', .050, -.060, 'TONE', dict(w=.022))], 'RADIO')
deckplate(-1, -.450, -.302, [('knob', -.052, .022, 'CONSOLE', {}), ('knob', -.004, .022, 'PANEL', {}), ('knob', .046, .022, 'FLOOD', {}), ('knob', -.052, -.036, 'FORM', {}), ('tog', -.004, -.036, 'STROBE', dict(low='DIM')), ('tog', .046, -.036, 'POSITION', dict(low='FLASH'))], 'LIGHTS')
deckplate(1, .300, .447, [('tog', -.055, .024, 'LEFT\nPOD', dict(low='OFF')), ('tog', -.018, .024, 'RIGHT\nPOD', dict(low='OFF')), ('tog', .018, .024, 'RADAR', dict(up=True, low='OFF')), ('tog', .055, .024, 'RAD ALT', dict(up=True, low='STBY')), ('push', -.045, -.040, 'TEST', dict(w=.026)), ('push', 0, -.040, 'COOL', dict(w=.026)), ('push', .045, -.040, 'ALIGN', dict(w=.026, c=(48, 58, 48)))], 'SENSOR POWER')
deckplate(1, .152, .298, [('tog', -.057, .020, 'VV', {}), ('tog', -.029, .020, 'ATT', {}), ('tog', 0, .020, 'DED', dict(up=False)), ('tog', .029, .020, 'DEPR', {}), ('tog', .057, .020, 'SPEED', {}), ('tog', -.057, -.030, 'ALT', {}), ('tog', -.029, -.030, 'DAY', dict(up=True)), ('tog', 0, -.030, 'TEST', dict(up=False)), ('knob', .044, -.034, 'BRIGHT', dict(r=.011, at=70))], 'HEAD-UP DISPLAY')
deckplate(1, .0, .150, [('knob', -.048, .014, 'TEMP', dict(r=.013, at=-40)), ('knob', .006, .014, 'AIR FLOW', dict(r=.013, at=30)), ('tog', .056, .014, 'DEFOG', dict(low='NORM')), ('guard', .056, -.045, 'RAM AIR'), ('tog', -.048, -.045, 'ANTI-ICE', dict(low='AUTO')), ('tog', .006, -.045, 'PITOT', dict(up=True, low='AUTO'))], 'AIR CONDITIONING')
deckplate(1, -.172, -.002, [('lcd', 0, .046, 'N47 12.8 E011', dict(w=.120, h=.017)), ('knob', -.050, .0, 'NAV', dict(r=.0125, at=-30)), ('knob', .050, .0, 'FILL', dict(r=.0125, at=90))] + [('push', (i % 2 - .5) * .026, .008 - (i // 2) * .020, t, dict(w=.022, h=.0155)) for i, t in enumerate(['WPT', 'MARK', 'FIX', 'SYNC', 'LOAD', 'ZERO'])] + [('tog', -.056, -.052, 'GPS', dict(up=True)), ('tog', .056, -.052, 'LINK', dict(up=True))], 'NAVIGATION')
O2 = deckplate(1, -.450, -.174, [('dial', -.038, .078, 'OXYGEN', dict(r=.029, n=10, k=5, v=.62)), ('dial', .040, .078, 'CABIN ALT', dict(r=.029, n=10, k=5, v=.2)), ('text', -.050, .020, 'EMERGENCY', dict(mm=2.4)), ('text', 0, .020, '100%', dict(mm=2.4)), ('text', .050, .020, 'SUPPLY', dict(mm=2.4)), ('tog', -.055, -.072, 'G-SUIT', dict(up=True)), ('knob', 0, -.080, 'SEAT', {}), ('tog', .055, -.072, 'MASK', dict(up=True))], None)
for x, m in ((-.050, 'red'), (0, 'white'), (.050, 'green')): q = O2.on(x, -.010); prism(P0, q, rr(.024, .040, .003, 2), 0, .003, 'dark', .8, .0008); prism(P0, F(q.o, q.u, q.v).on(0, 0, .003).lean(-14), rr(.0165, .026, .003, 2), 0, .012, m, .8, .0015)
# side walls, with ribs, wiring, a map pouch and the canopy handle
SPAN = [(-1.19, .30), (-1.04, .345), (-.89, .378), (-.74, .396), (-.60, .405), (-.30, .4065), (0, .4055), (.31, .392), (.61, .362), (.72, .345)]
wide = lambda z: np.interp(z, *zip(*SPAN))
for s in (-1, 1):
    Z = np.linspace(-1.05, .72, 14); R = [[V(s * (wide(z) + dx), y, z) for z in Z] for y, dx in ((-1.006, -.012), (-.67, -.010), (-.60, -.004), (-.478, .004))]; sheet(P0, R if s < 0 else [r[::-1] for r in R], 'grey', .34, True)
    for z in np.arange(-.56, .5, .152): f = F((s * (wide(z) - .0055), -.575, z), (0, 0, s), (0, 1, .0)); prism(P0, f, rr(.016, .175, .002, 1), -.004, .008, 'grey', .4, .001); [lathe(P0, f.on(0, v, .008), [(.0028, 0), (.0024, .0014)], 6, 'steel', .5) for v in (-.07, -.035, 0, .035, .07)]
    tube(P0, [V(s * (wide(z) - .017), -.515 + .004 * math.sin(z * 19), z) for z in np.linspace(-.62, .60, 16)], .0052, 'rubber', .35, 8); tube(P0, [V(s * (wide(z) - .015), -.531 + .003 * math.sin(z * 14 + 1), z) for z in np.linspace(-.62, .60, 16)], .0034, 'dark', .3, 6)
    for z in np.arange(-.50, .5, .152): prism(P0, F((s * (wide(z) - .012), -.522, z + .02), (0, 0, s), (0, 1, 0)), rr(.012, .034, .003, 2), -.006, .013, 'steel', .5, .001)
    RAIL = [(-.014, -.484), (-.017, -.472), (-.008, -.463), (.020, -.459), (.050, -.462)]; Z = np.linspace(-1.10, .74, 16); R = [[V(s * (wide(z) + dx), y + max(0, z - .1) * .09, z) for z in Z] for dx, y in RAIL]; sheet('rail', R if s < 0 else [r[::-1] for r in R], 'dark', .5, True)
wl, wr = F((-.398, -.585, .055), (0, 0, -1), (0, 1, .0)), F((.398, -.585, .055), (0, 0, 1), (0, 1, 0))
prism(P0, wr, rr(.125, .105, .006, 2), -.004, .020, 'olive', .6, .006); prism(P0, wr.on(0, .036, .020), rr(.129, .040, .006, 2), 0, .003, 'olive', .6, .001); [lathe(P0, wr.on(u, .024, .023), [(.005, 0), (.0045, .0018)], 10, 'steel', .6) for u in (-.04, .04)]
W1 = plate(P0, wl.on(.165, .004), .092, .074, [('text', 0, -.026, 'PULL TO OPEN', dict(mm=2.3)), ('text', 0, .012, '', {})], 'CANOPY', t=.003); prism(P0, W1.on(0, 0), rr(.050, .018, .004, 2), 0, .012, 'yellow', .8, .002)
W2 = plate(P0, wl.on(-.03, .004), .100, .074, [('dial', -.022, -.004, 'EPU', dict(r=.0185, n=10, k=10, v=.8)), ('push', .026, .006, 'ARM', dict(w=.022, h=.015, c=(70, 22, 16))), ('push', .026, -.016, 'TEST', dict(w=.022, h=.013))], None, t=.003)
# floor, bulkhead and heel plates
# the light jet's fuselage stands higher than the rail: a lining up to the edge the canopy shuts on (measured with wall.mjs)
LX, LW = (-1.12, -1.0, -.8, -.6, -.4, -.2, 0, .2, .4, .6, .74), (.330, .370, .400, .420, .430, .420, .420, .410, .390, .370, .355); edge = lambda z: np.interp(z, (-1.12, -1, -.6, -.2, .2, .6, .74), (-.455, -.440, -.400, -.360, -.320, -.250, -.235))
for s in (-1, 1):
    Z = np.linspace(-1.12, .74, 16); w = np.interp(Z, LX, LW)
    sheet('lining', [[V(s * (x - dx), min(y, edge(z) - .012) if y is not None else edge(z) + dy, z) for x, z in zip(w, Z)] for dx, y, dy in ((.012, -.478, 0), (.012, None, -.024))], 'grey', .34, True)
    sheet('lining', [[V(s * (x - dx), edge(z) + dy, z) for x, z in zip(w, Z)] for dx, dy in ((.012, -.024), (.021, -.018), (.022, -.004), (.012, .002), (-.002, .001))], 'rubber', .5, True)
X = np.linspace(-.24, .24, 5); sheet(P0, [[V(x, -1.005, z) for x in X] for z in np.linspace(.12, -.62, 5)], 'floor', .3, False); sheet(P0, [[V(x * 1.68, -1.005 + max(0, -.98 - z) * .4, z) for x in X] for z in (-.62, -.80, -.98, -1.10)], 'floor', .25, False)
sheet(P0, [[V(x, y, -1.06 + (.12 if y > -.4 else 0)) for x in np.linspace(-.38, .38, 5)] for y in (-1.0, -.7, -.42)], 'dark', .15, False)
for s in (-1, 1): prism(P0, F((s * .13, -1.004, -.68), (1, 0, 0), (0, 0, -1)), rr(.115, .23, .01, 2), 0, .003, 'steel', .35, .001)
tube(P0, [(-.05, -1.0, -.06), (-.05, -.985, -.35), (-.055, -.985, -.62), (-.05, -.93, -.95)], .009, 'rubber', .3, 8); tube(P0, [(.055, -1.0, -.02), (.055, -.985, -.35), (.055, -.985, -.62), (.06, -.90, -.95)], .012, 'steel', .3, 8)
prism(P0, F((0, -.80, -.700), (1, 0, 0), (0, 1, -.12)), rr(.150, .40, .006, 2), -.10, 0, 'dark', .3, .004); [prism(P0, F((0, -.70 - .055 * i, -.698 + .007 * i), (1, 0, 0), (0, 1, -.12)), rr(.10, .012, .003, 1), 0, .004, 'rubber', .3) for i in range(5)]   # air for the feet
# pedals
for s, k in ((-1, 'pedalL'), (1, 'pedalR')):
    f = F((s * .130, -.925, -.835), (1, 0, 0), (0, .80, -.60)); PIVOT[k] = V(s * .130, -.72, -.93); prism(k, f, rr(.098, .150, .010, 2), 0, .010, 'dark', .4, .002)
    for i in range(6): prism(k, f.on(0, -.055 + i * .022, .010), rr(.082, .010, .003, 1), 0, .005, 'steel', .4, .001)
    for x in (-.040, .040): tube(k, [f(x, .06, -.004), V(s * .130 + x, -.80, -.915), V(s * .130 + x, -.72, -.93)], .007, 'steel', .3, 8)
# stick: a rubber boot, a bent steel stalk, a grip shaped for four fingers
boot = F((0, -1.004, -.285), (1, 0, 0), (0, 0, -1)); lathe(P0, boot, [(.092, 0), (.092, .006)], 24, 'grey', .4); lathe(P0, boot, [(.076, .006), (.080, .013), (.062, .021), (.068, .030), (.050, .039), (.055, .048), (.038, .057), (.042, .066), (.026, .075), (.029, .083), (.0165, .090)], 24, 'rubber', .4, False)
PIVOT['stick'] = V(0, -.985, -.285); tube('stick', [(0, -.985, -.285), (0, -.86, -.293), (0, -.74, -.283), (0, -.655, -.264), (0, -.60, -.262)], [.0145, .0145, .0145, .0145, .013], 'steel', .5, 14)
def egg(c, rx, rz, tilt=0, back=1.0, n=18): return [V(c[0] + rx * math.sin(a), c[1] + (rz * math.cos(a)) * math.sin(math.radians(tilt)), c[2] - (rz if math.cos(a) > 0 else rz * back) * math.cos(a) * math.cos(math.radians(tilt))) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
GRIP = [(-.652, -.264, .0165, .017, 1), (-.646, -.264, .0235, .025, 1), (-.636, -.264, .0245, .027, 1), (-.626, -.263, .0205, .0235, 1), (-.612, -.262, .0185, .0225, 1.05), (-.600, -.262, .0188, .0245, 1.05), (-.588, -.262, .0185, .0225, 1.05), (-.576, -.262, .0188, .0245, 1.05), (-.564, -.262, .0185, .0225, 1.05), (-.550, -.262, .0190, .0240, 1.05), (-.536, -.262, .0195, .0225, 1.1), (-.520, -.263, .0215, .0265, 1.1), (-.505, -.265, .0250, .0320, 1.0), (-.490, -.268, .0265, .0350, 1.0), (-.478, -.270, .0250, .0330, 1.0), (-.470, -.271, .0205, .0280, 1.0)]
rings = [egg((0, y, z), a, b, 0 if y < -.52 else (y + .52) * 440, c) for y, z, a, b, c in GRIP]; strip('stick', [r[::-1] for r in rings], 'knob', .9, True, True, (True, True))
Tp = F((0, -.4715, -.268), (1, 0, 0), (0, .37, -.93)); lathe('stick', Tp.on(-.0085, .010), [(.0072, 0), (.0066, .004), (.0052, .0065)], 12, 'steel', .8); lathe('stick', Tp.on(.0095, .013), [(.0056, 0), (.0056, .005), (.0046, .006)], 12, 'red', .8); lathe('stick', Tp.on(.006, -.011), [(.0062, 0), (.007, .004), (.005, .0066)], 8, 'knob', .8)
tube('stick', [(0, -.512, -.296), (0, -.522, -.305), (0, -.538, -.303), (0, -.549, -.294)], [.0045, .0055, .0055, .004], 'red', .8, 8, (True, True))
# throttle: a broad block on an arm that comes up through the slot
PIVOT['lever'] = V(-.3125, -.930, -.1405); arm = F((-.3125, -.78, -.1405), (0, 0, 1), (0, 1, 0)); prism('lever', arm, rr(.032, .28, .004, 2), -.0035, .0035, 'steel', .4)
def lump(x, a, b, y=-.612, z=-.145, n=20): return [V(x, y + b * math.copysign(abs(math.sin(t)) ** .72, math.sin(t)), z + a * math.copysign(abs(math.cos(t)) ** .72, math.cos(t))) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]
BLOCK = [(-.3700, .018, .013), (-.3685, .023, .018), (-.3640, .026, .0215), (-.3420, .0275, .0235), (-.3145, .0280, .0245), (-.3125, .0262, .0228), (-.3105, .0280, .0245), (-.2880, .0275, .0240), (-.2660, .0260, .0225), (-.2615, .023, .019), (-.2600, .018, .014)]
strip('lever', [lump(x, a, b) for x, a, b in BLOCK], 'knob', .8, True, True, (True, True))
Tf = F((-.300, -.603, -.1735), (-1, 0, 0), (0, 1, 0)); [lathe('lever', Tf.on(u, v), [(.0062, -.004), (.0062, .004), (.005, .0055)], 10, m, .8) for u, v, m in ((-.022, .004, 'steel'), (.004, .006, 'knob'), (.028, .002, 'steel'))]; Ti = F((-.2602, -.612, -.145), (0, 0, -1), (0, 1, 0)); lathe('lever', Ti.on(0, .003), [(.0085, 0), (.0085, .003), (.0065, .0055)], 14, 'steel', .8); lathe('lever', Ti.on(-.014, -.006), [(.004, 0), (.0036, .004)], 10, 'red', .8)
# what lies behind the seat in the single-seater
Q = [(.43, .382, -.395), (.60, .355, -.36), (.78, .330, -.31), (.98, .29, -.26), (1.22, .235, -.21), (1.60, .155, -.175)]
sheet('aft', [[V(x * w, y, z) for x in np.linspace(-1, 1, 7)] for z, w, y in Q], 'dark', .3, True); sheet('aft', [[V(x * .382, y, .43) for x in np.linspace(-1, 1, 3)] for y in (-.95, -.395)], 'dark', .15, False)
prism('aft', F((0, -.33, .82), (1, 0, 0), (0, .3, -1)), rr(.34, .40, .02, 3), -.02, .055, 'grey', .4, .006); [prism('aft', F((x, -.262, .80), (1, 0, 0), (0, .3, -1)), rr(.11, .15, .006, 2), 0, .03, 'dark', .4, .004) for x in (-.09, .09)]; tube('aft', [(.0, -.29, .60), (.0, -.12, 1.02), (.0, -.03, 1.22)], .022, 'steel', .4, 14, (True, True)); tube('aft', [(-.2, -.33, .55), (-.19, -.29, .8), (-.12, -.2, 1.1), (-.08, -.16, 1.4)], .010, 'rubber', .3, 8); tube('aft', [(.21, -.33, .55), (.2, -.27, .85), (.13, -.2, 1.1), (.06, -.16, 1.4)], .008, 'rubber', .3, 8)
