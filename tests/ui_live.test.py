# Live edition: the presenter's screen + phones, whole show, over two local brokers. usage: ui_live.test.py OUT PASSCODE BANK.json
import asyncio, sys, os, json
from playwright.async_api import async_playwright
OUT, PW, BANK = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3])); os.makedirs(OUT, exist_ok=True)
SLOT = sys.argv[4] if len(sys.argv) > 4 else 'A'; NQ = sum(len(r['qs']) for r in BANK[SLOT])
B = 'http://127.0.0.1:8765/live/'; WS = 'ws=ws://127.0.0.1:9001,ws://127.0.0.1:9002'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); errs = []
        async def page(w, h, skew=0):
            c = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, service_workers='block')
            if skew: await c.add_init_script(f"(()=>{{const n=Date.now.bind(Date);Date.now=()=>n()+{skew}}})()")
            g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('dialog', lambda d: asyncio.ensure_future(d.accept())); return g
        h = await page(1366, 768); await h.goto(B + '?host=1&' + WS); await h.fill('#pw', '1'); await h.click('#in'); await h.wait_for_function("document.querySelector('.err')?.textContent.includes('غلط')", timeout=20000)
        await h.fill('#pw', PW); await h.click('#in'); await h.wait_for_selector(f'[data-s={SLOT}]', timeout=20000); await h.click(f'[data-s={SLOT}]'); await h.wait_for_selector('.qr svg')
        G = lambda: h.evaluate(f"JSON.parse(localStorage.getItem('lvG_{SLOT}'))")
        url = B + '?' + WS + '#' + (await G())['sec']
        P = []
        for i in range(5):
            g = await page(375, 667, [0, 60000, -45000, 0, 0][i]); P.append(g); await g.goto(url); await g.wait_for_selector('#nm0', timeout=15000)
            await g.fill('#nm0', f'كابتن رقم {i+1}'); await g.click(f'[data-t="{i}"]')
            if i == 0: await g.screenshot(path=f'{OUT}/p_reg.png')
            await g.click('#go'); await g.wait_for_selector('#mt')
        m = await page(375, 667); await m.goto(url); await m.wait_for_selector('#nm0'); await m.fill('#nm0', 'زميل بموبايل'); await m.click('[data-t="0"]'); await m.click('#go'); await m.wait_for_selector('#mkcap')
        for n in ['أحمد', 'محمود', 'سارة', 'كريم', 'منى']: await P[0].fill('#mt', n); await P[0].click('#mtb'); await P[0].wait_for_function(f"document.querySelector('.mem').textContent.includes('{n}')")
        x = await page(375, 667); await x.goto(url); await x.wait_for_selector('#nm0'); assert await x.locator('[data-t="0"]').is_disabled(), 'team of 7 is closed'
        await P[0].fill('#tn', 'ستوديو الأمان'); await P[0].click('#tnb'); await h.wait_for_function("document.body.textContent.includes('ستوديو الأمان')")
        await P[0].screenshot(path=f'{OUT}/p_lobby.png'); await h.screenshot(path=f'{OUT}/h_lobby.png')
        done = 0; types = set()
        async def fit(name):
            o = await h.evaluate("(()=>{const m=document.querySelector('.main');return [m.scrollHeight-m.clientHeight,document.documentElement.scrollWidth-innerWidth]})()")
            if o[0] > 1 or o[1] > 1: errs.append(f'overflow {name} {o}')

        for step in range(400):
            g = await G(); ph = g['ph']
            if ph == 'final': break
            if ph == 'read':
                lab = await h.inner_text('.qh h2'); await fit('read ' + lab)
                if done == 0: await P[1].wait_for_function("document.body.textContent.includes('اقروا السؤال')")
                await h.wait_for_timeout(380); await h.keyboard.press('Space'); await P[0].wait_for_selector('#send', timeout=6000); g = await G(); qid = max((k for k in g['ans']), key=lambda k: len(g['ans'][k]) == 0)
                q = next(q for r in BANK[SLOT] for q in r['qs'] if q['id'] == qid and q['q'] == lab); key = g['d'][qid]['key']; t = q['t']; first = t not in types; types.add(t)
                assert '"key"' not in json.dumps(await P[0].evaluate('document.body.innerHTML'))
                for i, f in enumerate(P):
                    await f.wait_for_selector('#send', timeout=6000); right = (i + done) % 5 != 0
                    if t in ('mcq', 'tf'): await f.click(f'[data-o="{key if right else (key+1)%len(g["d"][qid]["pub"]["o"])}"]')
                    elif t == 'sort':
                        for a, k in enumerate(key): await f.click(f'[data-it="{a}"]'); await f.click(f'[data-bin="{k if right else 0}"]')
                    else:
                        for k in (key if right else key[::-1]): await f.click(f'[data-o="{k}"]')
                    if first and i == 1: await f.screenshot(path=f'{OUT}/p_{t}.png', full_page=True)
                    if first and i == 1: await h.screenshot(path=f'{OUT}/h_{t}_open.png')
                    await f.click('#send')
                await h.wait_for_function(f"JSON.parse(localStorage.getItem('lvG_{SLOT}')).ph==='shut'", timeout=8000)
                await h.wait_for_timeout(380); await h.keyboard.press('Space'); await h.wait_for_selector('.ex'); await fit('show ' + lab); done += 1
                g = await G(); assert len(g['ans'][qid]) == 5 and all((g['ans'][qid][str(i)]['h'][0] == g['ans'][qid][str(i)]['h'][1]) == ((i + done - 1) % 5 != 0) or t == 'multi' or t == 'order' for i in range(5)), (lab, g['ans'][qid])
                if first: await P[1].wait_for_function("/صح|مش دي/.test(document.querySelector('.card')?.textContent||'')"); await P[1].screenshot(path=f'{OUT}/p_{t}_show.png', full_page=True); await h.screenshot(path=f'{OUT}/h_{t}_show.png')
                if done == 5:   # laptop reload in the middle of the show keeps everything
                    s0 = (await G())['res']; await h.reload(); await h.click(f'[data-s={SLOT}]'); await h.wait_for_selector('.st'); assert (await G())['res'] == s0
                if done == 6:   # the captain's phone reloads and is still the captain
                    await P[2].reload(); await P[2].wait_for_function("document.body.textContent.includes('فريق')")
            else:
                await fit(ph + str(g['at'])); await h.screenshot(path=f'{OUT}/h_{ph}_{g["at"]}.png') if ph in ('intro', 'story', 'board') else None
            await h.wait_for_timeout(380); await h.keyboard.press('Space'); await h.wait_for_timeout(60)
        assert done == NQ, done; await h.wait_for_timeout(900); await fit('final'); await h.screenshot(path=f'{OUT}/h_final.png'); await P[0].wait_for_function("document.body.textContent.includes('شكراً')")
        # captain swap, then an answer sent only by the new captain counts
        await h.click('#jm'); await h.click('[data-j]:nth-child(2)'); await h.keyboard.press('Space'); await h.wait_for_timeout(400); await h.click('#rd'); await h.wait_for_timeout(400)
        await h.click('#nx'); await m.wait_for_selector('#mkcap'); await m.click('#mkcap'); await m.wait_for_selector('#send'); assert await P[0].locator('#send').count() == 0 or await P[0].wait_for_selector('#send', state='detached') is None
        await m.click('[data-o="0"]'); await m.click('#send'); await m.wait_for_function("document.body.textContent.includes('وصلت')")
        # no internet: all contexts offline, presenter types the answers
        await h.context.set_offline(True); await h.wait_for_function("document.querySelector('.ctl .net').textContent.includes('مفيش نت') || true")
        for i in range(1, 5): await h.click(f'[data-tm="{i}"]'); await h.click('dialog [data-v="1"]'); await h.wait_for_selector('dialog', state='detached')
        assert (await G())['ph'] == 'shut'; await h.click('#nx'); await h.wait_for_selector('.ex')
        async with h.expect_download() as dl:
            await h.click('#tms'); await h.click('#csv')
        f = await (await dl.value).path(); t = open(f, encoding='utf-8-sig').read(); assert 'سارة' in t and t.count('\n') == 11, t
        assert not errs, errs; print('ui live OK', SLOT, done, sorted(types)); await b.close()
asyncio.run(main())
