# Quality room next to the Safety room: two laptops, the same phones. usage: ui_quality.test.py OUT PASSCODE BANK.json A|B   (servers as in ui_live.test.py)
import asyncio, sys, os, json
from playwright.async_api import async_playwright
OUT, PW, BANK = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3])); os.makedirs(OUT, exist_ok=True)
SES = sys.argv[4]; T0 = 5 if SES == 'A' else 0; B = 'http://127.0.0.1:8765/live/'; WS = 'ws=ws://127.0.0.1:9001,ws://127.0.0.1:9002'; QS = [(r, q) for r in BANK['Q' + SES] for q in r['qs']]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--mute-audio']); errs = []
        async def page(w, h):
            c = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', has_touch=w < 500); g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('dialog', lambda d: asyncio.ensure_future(d.accept())); g.on('response', lambda r: errs.append(f'{r.status} {r.url}') if r.status >= 400 and 'favicon' not in r.url else None); return g
        async def host(room, w=1366, hh=768):
            h = await page(w, hh); await h.goto(B + f'?host=1&room={room}&' + WS); await h.fill('#pw', PW); await h.click('#in'); await h.wait_for_selector('[data-g=D]', timeout=20000); await h.screenshot(path=f'{OUT}/h_pick_{room}.png'); await h.click(f'[data-g=D][data-s={SES}]'); await h.wait_for_selector('.qr svg'); return h
        s, h = await host('s'), await host('q')
        async def G(x=None, k='lvG3_QD'): x = x or h; await x.wait_for_timeout(650); return await x.evaluate(f"JSON.parse(localStorage.getItem('{k}'))")
        us, uq = [B + '?' + WS + '#' + g['sec'] for g in (await G(s, 'lvG3_D'), await G())]; assert us != uq; P = []
        for i in range(5):   # register in the Safety room, then only scan in the Quality room
            g = await page(375, 667); P.append(g); await g.goto(us); await g.wait_for_selector('#nm0', timeout=15000); await g.fill('#nm0', f'لاعب {i+1}'); await g.fill('#no0', f'0100000000{i}'); await g.click(f'[data-t="{T0+i}"]'); await g.click('#go'); await g.wait_for_selector('#mt')
            await g.goto('about:blank'); await g.goto(uq); await g.wait_for_selector('#mt', timeout=15000); assert await g.locator('#nm0').count() == 0
        m = await page(375, 667); await m.goto(uq); await m.wait_for_selector('#nm0'); await m.screenshot(path=f'{OUT}/p_reg.png', full_page=True); await m.fill('#nm0', 'زميل'); await m.fill('#no0', '01200000009'); await m.click(f'[data-t="{T0}"]'); await m.click('#go'); await m.wait_for_selector('#mkcap')
        aw = await page(375, 667); await aw.goto(uq); await aw.wait_for_selector('#nm0'); await aw.fill('#nm0', 'من السيفتي'); await aw.fill('#no0', '01200000008'); await aw.click(f'[data-t="{5-T0}"]'); await aw.click('#go'); await aw.wait_for_selector('#mt')
        await P[1].screenshot(path=f'{OUT}/p_lobby.png', full_page=True); await h.wait_for_timeout(5200); await h.screenshot(path=f'{OUT}/h_lobby.png'); assert 'السيفتي' in await h.inner_text('#peer') and 'مش متصل' not in await h.inner_text('#peer')
        async def fit(n):
            o = await h.evaluate("(()=>{const m=document.querySelector('.main');return [m.scrollHeight-m.clientHeight,document.documentElement.scrollWidth-innerWidth]})()")
            if o[0] > 1 or o[1] > 1: errs.append(f'overflow {n} {o}')
        async def pfit(f, n):
            o = await f.evaluate("document.documentElement.scrollWidth-innerWidth")
            if o > 1: errs.append(f'phone overflow {n} {o}')
        ph = lambda x: h.wait_for_function(f"JSON.parse(localStorage.getItem('lvG3_QD')).ph==='{x}'", timeout=15000)
        done = 0; types = set(); W = P + [m]
        for step in range(300):
            await h.click('#nx'); g = await G(); st = g['ph']
            if st == 'final': break
            if st != 'open': await fit(st); (await h.screenshot(path=f'{OUT}/h_{st}_{step}.png')) if st == 'intro' else None; continue
            r, q = QS[done]; qid = q['id']; t = q['t']; key = g['d'][qid]['key']; pub = g['d'][qid]['pub']; first = t not in types or t in ('path', 'sort') and done % 2; types.add(t); await fit('open ' + qid); right = lambda i: (i + done) % 5 != 0
            for f in P: await f.wait_for_function("(a)=>document.body.textContent.includes(a)", arg=q['q'][:22], timeout=6000)
            if done == 0: await aw.wait_for_function("document.body.textContent.includes('مع السيفتي')"); await aw.screenshot(path=f'{OUT}/p_away.png')
            async def shot(n=''):
                if first or (t == 'mcq' and 'ppe' in qid): await P[1].screenshot(path=f'{OUT}/p_{t}_{done}{n}.png', full_page=True); await h.screenshot(path=f'{OUT}/h_{t}_{done}{n}.png')
            if t in ('mcq', 'order'):
                for i, f in enumerate(P):
                    ks = [key if right(i) else (key + 1) % len(pub['o'])] if t == 'mcq' else (key if right(i) else key[::-1])
                    for k in ks: await f.click(f'[data-o="{k}"]')
                    if i == 1: await shot(); await pfit(f, qid)
                    await f.click('#send')
                await ph('shut')
            elif t == 'vote':
                await shot()
                for i, f in enumerate(W): await f.click(f'[data-o="{key if i < 4 else 1-key}"]')
                await ph('shut')
            elif t == 'buzz':
                bad = [i for i in range(3) if i != key]
                async def press(f, o): await f.wait_for_selector('#bz:not([disabled])'); await f.locator('#bz').dispatch_event('pointerdown'); await f.wait_for_selector('[data-o]:not([disabled])'); await f.click(f'[data-o="{o}"]')
                await shot()
                if done % 3 == 0:   # one wrong → open for the rest, choice struck out, enough time → another team is right
                    await press(P[2], bad[0]); await P[2].wait_for_function("document.body.textContent.includes('راحت عليكم')"); await P[3].wait_for_selector('#bz:not([disabled])'); await h.wait_for_timeout(300); await h.screenshot(path=f'{OUT}/h_buzz_wrong.png'); assert await h.locator('.op.no').count() == 1
                    await P[3].locator('#bz').dispatch_event('pointerdown'); await P[3].wait_for_selector('[data-o]:not([disabled])'); assert await P[3].locator('[data-o][disabled]').count() == 1; await P[3].screenshot(path=f'{OUT}/p_buzz_second.png'); await P[3].click(f'[data-o="{key}"]'); await ph('show')
                elif done % 3 == 1: await press(P[0], bad[0]); await press(P[4], bad[1]); await ph('shut'); await h.click('#nx')   # the choices ran out
                else: await press(m, key); await ph('show')
            elif t in ('erase', 'bins'):
                await P[1].wait_for_selector('.eg button' if t == 'erase' else '.kb button', timeout=8000); by = {c[1]: c[0] for c in q['it']}
                async def play(f, n, bad=0):
                    for z in range(n):
                        if t == 'erase':
                            await f.wait_for_function("document.querySelector('.clue')?.textContent && !document.querySelector('.eg .good,.eg .was')"); k = by[await f.inner_text('.clue')]; await f.click(f'[data-p="{k}"]' if z >= bad else f'.eg button:not(.gone):not([data-p="{k}"])')
                        else:
                            await f.wait_for_function("document.querySelector('.rci')?.className==='rci'"); k = await f.get_attribute('.rci', 'data-bin'); await f.click(f'.kb [data-c="{k}"]' if z >= bad else f'.kb button:not([data-c="{k}"])')
                        await f.wait_for_timeout(40)
                await asyncio.gather(*[play(f, [6, 9, 4, 5, 3, 6][i], 1 if i == 4 else 0) for i, f in enumerate(W)]); await shot(); await pfit(P[1], qid); await h.wait_for_timeout(1300); await h.click('#nx')
            elif t == 'spot':
                for i, f in enumerate(W):
                    bx = await f.locator('.spt').bounding_box()
                    for j, (x, y) in enumerate(q['h']):
                        if i == 4 and j == 0: x, y = 50, 6
                        await f.locator('.spt').dispatch_event('click', {'clientX': bx['x'] + bx['width'] * (x + 1) / 100, 'clientY': bx['y'] + bx['height'] * y / 100})
                    if i == 1: await shot(); await pfit(f, qid)
                await ph('shut')
            elif t == 'path':
                for i, f in enumerate(P):
                    ks = key if right(i) else key[::-1]
                    for j, k in enumerate(ks):
                        await f.click(f'[data-k="{k}"]')
                        if i == 0 and j == 2: await m.wait_for_function("document.querySelectorAll('.sls img').length===3", timeout=8000); (await m.screenshot(path=f'{OUT}/p_path_mate.png', full_page=True)) if first else None
                        if i == 1 and j == 3: await shot(); await pfit(f, qid)
                    if i == 4 and done % 2: continue   # time runs out before the captain confirms: what is on the board counts
                    await f.click('#fin')
                if done % 2: await h.wait_for_timeout(1500); await h.click('#nx')
                else: await ph('shut')
            elif t == 'sort':
                for i, f in enumerate(P):
                    for j in range(len(pub['o'])):
                        now = await f.inner_text('.now'); c = next(z for z, o in enumerate(pub['o']) if o in now); await f.click(f'.bn [data-c="{key[c][-1] if right(i) else (key[c][0]+3)%6}"]')
                        if i == 1 and j == 4: await shot(); await pfit(f, qid)
                    await f.click('#fin')
                await ph('shut')
            if t != 'buzz': await h.wait_for_timeout(100); await h.click('#nx')
            await h.wait_for_selector('.ex'); await fit('show ' + qid); done += 1; g = await G(); R = g['res'][qid]
            await h.evaluate("Promise.all([...document.images].map(i=>i.decode().catch(()=>0)))"); assert await h.evaluate("[...document.images].every(i=>i.naturalWidth>0)"), qid
            d0 = done - 1
            if t in ('path', 'sort'): assert len(R) == 5 and all((R[str(T0+i)]['h'][0] == R[str(T0+i)]['h'][1]) == ((i + d0) % 5 != 0) for i in range(5)), (qid, R)
            if t == 'buzz': assert sum(1 for v in R.values() if v['p']) == (0 if d0 % 3 == 1 else 1), (qid, R)
            if t == 'spot': assert R[str(T0+1)]['h'] == [5, 5] and R[str(T0+4)]['h'] == [4, 5], R
            if t in ('erase', 'bins') and not q['lim']: assert R[str(T0+1)]['p'] == 100 and R[str(T0+4)]['avg'] == 1, (qid, R)
            if first: await h.wait_for_timeout(300); await h.screenshot(path=f'{OUT}/h_{t}_{d0}_show.png'); await P[1].wait_for_timeout(300); await P[1].screenshot(path=f'{OUT}/p_{t}_{d0}_show.png', full_page=True)
            if done == 7: r0 = (await G())['res']; await h.reload(); await h.click(f'[data-g=D][data-s={SES}]'); await h.wait_for_selector('.st'); assert (await G())['res'] == r0
        assert done == len(QS), done; await h.wait_for_timeout(5600); await fit('final'); await h.screenshot(path=f'{OUT}/h_final.png'); g = await G(); tot = [sum(r.get(str(i), {'p': 0})['p'] for r in g['res'].values()) for i in range(10)]
        sg = await G(s, 'lvG3_D'); assert [t['qs'] for t in sg['t']] == tot, ('scores reach the Safety laptop', tot, [t['qs'] for t in sg['t']]); assert 'خلصوا' in await s.inner_text('#peer')
        if SES == 'B': await h.click('#nx'); await h.wait_for_function("document.body.textContent.includes('لسه ما خلصوش')"); await h.screenshot(path=f'{OUT}/h_day.png')
        await h.click('#tms'); await h.screenshot(path=f'{OUT}/h_teams.png'); await h.click('dialog [data-x]')
        # rehearsal with made-up players, whole session on its own
        await h.click('#xx'); await h.click(f'[data-g=T][data-s={SES}]'); await h.click('#bt'); n = 0
        while n < 60 and (await G(None, 'lvG3_QT'))['ph'] not in ('final',):
            a = await h.evaluate("JSON.parse(localStorage.getItem('lvG3_QT')).ph"); n += 1
            if a == 'open': await h.wait_for_timeout(700)
            if n > 45: break
            await h.click('#nx')
        assert not errs, errs; print('ui quality OK', SES, done, sorted(types)); await b.close()
asyncio.run(main())
