# Live edition: the presenter's screen + real phone pages, a whole session, over two local brokers. usage: ui_live.test.py OUT PASSCODE BANK.json A|B
# needs: python3 -m http.server 8765 --bind 127.0.0.1   and   node tests/nazer_broker.js
import asyncio, sys, os, json
from playwright.async_api import async_playwright
OUT, PW, BANK = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3])); os.makedirs(OUT, exist_ok=True)
SES = sys.argv[4] if len(sys.argv) > 4 else 'A'; NQ = sum(len(r['qs']) for r in BANK[SES]); T0 = 0 if SES == 'A' else 6
B = 'http://127.0.0.1:8765/live/'; WS = 'ws=ws://127.0.0.1:9001,ws://127.0.0.1:9002'
WIN = [["R","V"],["R"],["P","W"],["V"],["R","S"],["R","P"],["R","G"],["W"],["V","P"],["R"],["R","W"]]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--mute-audio']); errs = []
        async def page(w, h, skew=0):
            c = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, service_workers='block', has_touch=w < 500)
            if skew: await c.add_init_script(f"(()=>{{const n=Date.now.bind(Date);Date.now=()=>n()+{skew}}})()")
            g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('dialog', lambda d: asyncio.ensure_future(d.accept())); return g
        h = await page(1366, 768); await h.goto(B + '?host=1&' + WS); await h.fill('#pw', '1'); await h.click('#in'); await h.wait_for_function("document.querySelector('.err')?.textContent.includes('غلط')", timeout=20000)
        await h.fill('#pw', PW); await h.click('#in'); await h.wait_for_selector('[data-g=D]', timeout=20000); await h.click(f'[data-g=D][data-s={SES}]'); await h.wait_for_selector('.qr svg')
        async def G(): await h.wait_for_timeout(650); return await h.evaluate("JSON.parse(localStorage.getItem('lvG3_D'))")
        url = B + '?' + WS + '#' + (await G())['sec']; P = []
        async def reg(g, name, no, team):
            await g.goto(url); await g.wait_for_selector('#nm0', timeout=15000); await g.fill('#nm0', name); await g.fill('#no0', no); await g.click(f'[data-t="{team}"]'); await g.click('#go')
        for i in range(5):
            g = await page(375, 667, [0, 60000, -45000, 0, 0][i]); P.append(g)
            if i == 0:
                await reg(g, 'كابتن', '123', T0); assert 'رقم الموبايل' in await g.inner_text('.err'); await g.screenshot(path=f'{OUT}/p_reg.png', full_page=True)
            await reg(g, f'كابتن رقم {i+1}', f'0100000000{i}', T0 + i); await g.wait_for_selector('#mt')
        m = await page(375, 667); await reg(m, 'زميل بموبايل', '٠١٠٠٠٠٠٠٠١٠'[:11], T0); await m.wait_for_selector('#mkcap')
        assert await m.locator('#mkcap').count(); aw = await page(375, 667); await aw.goto(url); await aw.wait_for_selector('[data-t]'); assert await aw.locator('[data-t]').count() == 6 and await aw.locator(f'[data-t="{6-T0}"]').count() == 0, 'only the six teams of this room'
        for n in ['أحمد', 'محمود', 'سارة', 'كريم', 'منى']: await P[0].fill('#mt', n); await P[0].click('#mtb'); await P[0].wait_for_function(f"document.querySelector('.mem').textContent.includes('{n}')")
        x = await page(375, 667); await x.goto(url); await x.wait_for_selector('#nm0'); assert await x.locator(f'[data-t="{T0}"]').is_disabled(), 'team of 7 is closed'
        body = await P[1].evaluate('document.body.innerHTML'); assert '0100000000' not in body.replace('01000000001', ''), 'numbers never reach other phones'
        await P[0].fill('#tn', 'ستوديو الأمان'); await P[0].click('#tnb'); await h.wait_for_function("document.body.textContent.includes('ستوديو الأمان')"); await P[0].screenshot(path=f'{OUT}/p_lobby.png', full_page=True); await h.screenshot(path=f'{OUT}/h_lobby.png')
        done = 0; types = set(); W = P + [m]
        async def fit(name):
            o = await h.evaluate("(()=>{const m=document.querySelector('.main');return [m.scrollHeight-m.clientHeight,document.documentElement.scrollWidth-innerWidth]})()")
            if o[0] > 1 or o[1] > 1: errs.append(f'overflow {name} {o}')
        ph = lambda s: h.wait_for_function(f"JSON.parse(localStorage.getItem('lvG3_D')).ph==='{s}'", timeout=9000)
        for step in range(400):
            await h.click('#nx'); g = await G(); st = g['ph']
            if st == 'final': break
            if st == 'story' and not types & {'film'}:
                types.add('film'); await h.wait_for_timeout(3500); assert await h.evaluate("document.querySelector('.film .fr img').naturalWidth>0 && parseFloat(document.querySelector('.film .pg').style.width)>1"); a0 = await h.inner_text('.cap'); await h.keyboard.press('Space'); await h.wait_for_timeout(500); w0 = await h.evaluate("document.querySelector('.film .pg').style.width"); await h.wait_for_timeout(700); assert w0 == await h.evaluate("document.querySelector('.film .pg').style.width"), 'space pauses the film'; await h.screenshot(path=f'{OUT}/h_film.png'); assert a0; await P[1].click('[data-e="2"]'); await h.wait_for_selector('.fly')
            if st != 'open': await fit(st); continue
            r, q = next((r, q) for r in BANK[SES] for q in r['qs'] if q['id'] == next(k for k in reversed(list(g['ans'])) if not g['res'].get(k) and k in g['ans'])); qid = q['id']; key = g['d'][qid]['key']; t = q['t']; first = t not in types; types.add(t); await fit('open ' + qid)
            assert int((await h.inner_text('.clk')).replace(':', '') or 0) > 0, 'the clock runs by itself'
            for f in P: await f.wait_for_function("(a)=>document.body.textContent.includes(a)", arg=q['q'][:25], timeout=6000); assert '"key"' not in await f.evaluate('document.body.innerHTML')
            right = lambda i: (i + done) % 5 != 0
            async def shot(n):
                if first: await P[1].screenshot(path=f'{OUT}/p_{t}{n}.png', full_page=True); await h.screenshot(path=f'{OUT}/h_{t}{n}.png')
            if t in ('mcq', 'multi', 'order'):
                for i, f in enumerate(P):
                    n = len(g['d'][qid]['pub']['o']); ks = [key if right(i) else (key + 1) % n] if t == 'mcq' else (key if right(i) else key[::-1])
                    if q.get('half') and i == 1 and not g['half']: await f.click('#hlf'); await f.wait_for_function("document.querySelectorAll('[data-o]').length===2"); ks = [key]
                    for k in ks: await f.click(f'[data-o="{k}"]')
                    if i == 1: await shot('')
                    await f.click('#send')
                await ph('shut')
            elif t == 'buzz':
                await shot(''); w = (key + 1) % len(q['o'])
                if done % 3 == 1:   # first team is wrong, then the button opens again and another team is right
                    await P[2].locator('#bz').dispatch_event('pointerdown'); await P[2].wait_for_selector('[data-o]:not([disabled])'); await shot('_who'); assert await P[1].locator('#bz').count() == 0; await P[2].click(f'[data-o="{w}"]'); await P[2].wait_for_function("document.body.textContent.includes('راحت عليكم')")
                f = m if done % 3 == 2 else P[3]; await f.wait_for_selector('#bz:not([disabled])'); await f.locator('#bz').dispatch_event('pointerdown'); await f.wait_for_selector('[data-o]:not([disabled])'); await f.click(f'[data-o="{key}"]'); await ph('show')
            elif t == 'vote':
                await shot('')
                for i, f in enumerate(W): await f.click(f'[data-o="{key if i < 4 else 1-key}"]')
                await ph('shut')
            elif t == 'quest':
                async def openb(f, b, off=0):
                    await f.locator(f'[data-b="{b}"]:not([disabled])').click()
                    for d in range(3): await f.click(f'[data-d="{d}"]'); await f.click(f'[data-v="{(key[b][d] + off) % 6}"]')
                    await f.locator('[data-open]:not([disabled])').click()
                await shot(''); await openb(P[0], 0, 1); await P[0].wait_for_function("document.body.textContent.includes('ما فتحش')"); await P[0].click('[data-back]')
                await openb(m, 0); await P[0].wait_for_function("document.querySelectorAll('.ring .has').length===1"); await openb(P[0], 1); await openb(m, 2)   # two phones of one team share the boxes
                for f in P[1:4]:
                    for bx in range(3): await openb(f, bx); await f.wait_for_function(f"document.querySelectorAll('.ring .has').length==={bx+1}||document.querySelector('.turn')"); await f.wait_for_timeout(200)
                await openb(P[4], 2)
                await P[1].wait_for_selector('.turn button')
                for k in range(3): await P[1].locator(f'[data-k="{k}"]:not([disabled])').click()
                await P[1].wait_for_selector('.cx.open .mir'); await h.click('#nx')
            elif t == 'power':
                L = q['L']; seen = {}; best = []
                for l in L:
                    if l['t'] != 'lamp': best.append(l['k'])
                    else: seen[l['r']] = seen.get(l['r'], 0) + 1; best.append(1 if seen[l['r']] <= q['R'][l['r']]['c'][0] else 0)
                assert await m.locator('.plant').count() == 1 and await m.locator('.sws').count() == 0 and await P[0].locator('.sws').count() == 1 and await P[0].locator('.plant').count() == 0   # one phone the switches, the other the plant
                for i, f in enumerate(P):
                    for s, l in enumerate(key['perm']):
                        if not best[l] and (right(i) or s < 8): await f.click(f'[data-s="{s}"]')
                    if i == 0: await m.wait_for_function("(n)=>document.querySelectorAll('.plant .on').length===n", arg=sum(best) if right(0) else 26 - sum(1 for s in range(8) if not best[key['perm'][s]])); await m.screenshot(path=f'{OUT}/p_power_map.png')
                    if i == 1: await shot('')
                    if i < 3: await f.click('#fin')
                await h.wait_for_timeout(1500); await h.click('#nx')
            elif t == 'river':
                await shot('')
                async def solve(f):
                    for mv in WIN:
                        for k in mv: await f.click(f'[data-k="{k}"]')
                        await f.click('[data-go]:not([disabled])'); await f.wait_for_timeout(800)
                    await f.wait_for_function("document.querySelector('.rvm').textContent.includes('عدّيتوا')")
                await P[3].click('[data-k="R"]'); await P[3].click('[data-k="S"]'); await P[3].click('[data-go]'); await P[3].wait_for_function("document.querySelector('.rvm').textContent.includes('اختل')")
                await solve(P[1]); await h.wait_for_function("document.querySelector('.lns').textContent.includes('✓ 1')"); await h.screenshot(path=f'{OUT}/h_river_win.png'); await h.click('#nx')
            elif t == 'race':
                await P[1].wait_for_selector('.rcb button', timeout=6000)
                async def play(f, n, bad=0):
                    for z in range(n):
                        await f.wait_for_function("document.querySelector('.rci') && document.querySelector('.rci').className==='rci'"); k = int(await f.get_attribute('.rci', 'data-bin')); await f.locator(f'[data-b="{k}"]' if z >= bad else f'.rcb button:not([data-b="{k}"])').first.dispatch_event('pointerdown'); await f.wait_for_timeout(30)
                await asyncio.gather(*[play(f, [6, 9, 4, 5, 3, 6][i], 1 if i == 4 else 0) for i, f in enumerate(W)]); await P[1].screenshot(path=f'{OUT}/p_race_{done}.png'); await h.wait_for_timeout(1300); await h.screenshot(path=f'{OUT}/h_race_{done}.png'); await h.click('#nx')
            if t != 'buzz': await h.wait_for_timeout(100); await h.click('#nx')
            await h.wait_for_selector('#qc' if t == 'quest' else '.ex'); await fit('show ' + qid); done += 1; g = await G(); R = g['res'][qid]
            if t in ('mcq', 'order', 'multi'): assert len(R) == 5, (qid, R)
            if t == 'mcq' and r['x']: assert all((R[str(T0 + i)]['p'] > 0) == ((i + done - 1) % 5 != 0) or q.get('half') for i in range(5)), (qid, R)
            if t == 'buzz': assert R[str(T0 if (done - 1) % 3 == 2 else T0 + 3)]['p'] > 100 and sum(1 for v in R.values() if v['p']) == 1, (qid, R)
            if t == 'vote': assert R[str(T0 + 1)]['p'] > 100 and R[str(T0 + 4)]['p'] == 0 and R[str(T0)]['p'] == 50, (qid, R)
            if t == 'quest': assert all(R[str(T0 + i)]['p'] > 400 for i in range(4)) and R[str(T0 + 4)]['p'] == 100 and R[str(T0)]['p'] < 445, (qid, R)
            if t == 'power': assert R[str(T0 + 1)]['h'] == ([180, 180] if (done) % 5 != 0 else R[str(T0 + 1)]['h']) and len(R) == 5, (qid, R)
            if t == 'river': assert R[str(T0 + 1)]['p'] > 200, (qid, R)
            if t == 'race': assert R[str(T0 + 1)]['p'] == 100 and R[str(T0)]['p'] == round(100 * 6 / 9) and R[str(T0 + 4)]['avg'] == 1, (qid, R)
            if first: await P[1].wait_for_timeout(400); await P[1].screenshot(path=f'{OUT}/p_{t}_show.png', full_page=True); await h.screenshot(path=f'{OUT}/h_{t}_show.png')
            if done == 5:   # laptop reload in the middle of the show keeps everything
                s0 = (await G())['res']; await h.reload(); await h.click(f'[data-g=D][data-s={SES}]'); await h.wait_for_selector('.st'); assert (await G())['res'] == s0
            if done == 6: await P[2].reload(); await P[2].wait_for_function("document.body.textContent.includes('متصل')")
        assert done == NQ, done; await h.wait_for_timeout(900); await fit('final'); await h.screenshot(path=f'{OUT}/h_final.png'); await P[0].wait_for_function("document.body.textContent.includes('شكراً')")
        # quality points and the day's champion
        await h.click('#tms'); await h.fill(f'[data-q="{T0+2}"]', '99999'); await h.locator(f'[data-q="{T0+2}"]').blur(); await h.screenshot(path=f'{OUT}/h_teams.png'); await h.click('dialog [data-x]')
        if SES == 'B': await h.click('#nx'); await h.wait_for_function("document.body.textContent.includes('بطل اليوم')"); assert f'فريق {T0+3}' in await h.inner_text('.nm'); await h.wait_for_timeout(500); await fit('day'); await h.screenshot(path=f'{OUT}/h_day.png')
        # no internet: the presenter types the answers; then pause, and the exit button
        await h.click('#jm'); await h.click('[data-j]:nth-child(2)'); await h.click('#nx'); await h.wait_for_timeout(300); await h.click('#rd'); await h.context.set_offline(True)
        await h.click('#pz'); c0 = await h.inner_text('.clk'); await h.wait_for_timeout(2200); assert c0 == await h.inner_text('.clk'); await h.click('#pz')
        for i in range(5): await h.click(f'[data-tm="{T0+i}"]'); await h.click('dialog [data-v="1"]'); await h.wait_for_selector('dialog', state='detached')
        await ph('shut'); await h.click('#nx'); await h.wait_for_selector('.ex')
        async with h.expect_download() as dl: await h.click('#tms'); await h.click('#csv')
        f = await (await dl.value).path(); t = open(f, encoding='utf-8-sig').read(); assert 'سارة' in t and '01000000001' in t and t.count('\n') == 11, t
        await h.click('dialog [data-x]'); await h.click('#xx'); await h.wait_for_selector('[data-g=T]'); assert 'متسجلين' in await h.inner_text(f'[data-g=D][data-s={SES}]')
        assert not errs, errs; print('ui live OK', SES, done, sorted(types)); await b.close()
asyncio.run(main())
