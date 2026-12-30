# 12 teams, the swap: register once in session A, both laptops open session B, every phone moves by itself. usage: ui_swap.test.py OUT PASSCODE
import asyncio, sys, os
from playwright.async_api import async_playwright
OUT, PW = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); B = 'http://127.0.0.1:8765/live/'; WS = 'ws=ws://127.0.0.1:9001,ws://127.0.0.1:9002'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--mute-audio']); errs = []
        async def page(w, h):
            c = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block'); g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); return g
        async def G(h, k): await h.wait_for_timeout(650); return await h.evaluate(f"JSON.parse(localStorage.getItem('{k}'))")
        async def host(room, k):
            h = await page(1366, 768); await h.goto(B + f'?host=1&room={room}&' + WS); await h.fill('#pw', PW); await h.click('#in'); await h.click('[data-g=D][data-s=A]'); await h.wait_for_selector('.qr svg')
            # a game saved this morning by the version with ten teams keeps its names
            await h.click('#xx'); await h.evaluate(f"(()=>{{const g=JSON.parse(localStorage.getItem('{k}'));g.t=g.t.slice(0,10);localStorage.setItem('{k}',JSON.stringify(g))}})()"); await h.reload(); await h.click('[data-g=D][data-s=A]'); await h.wait_for_selector('.qr svg'); assert len((await G(h, k))['t']) == 12; return h
        s, q = await host('s', 'lvG3_D'), await host('q', 'lvG3_QD'); us, uq = [B + '?' + WS + '#' + (await G(h, k))['sec'] for h, k in ((s, 'lvG3_D'), (q, 'lvG3_QD'))]
        async def reg(u, i, name, no):
            g = await page(375, 667); await g.goto(u); await g.wait_for_selector('#nm0'); assert await g.locator('[data-t]').count() == 6; await g.fill('#nm0', name); await g.fill('#no0', no); await g.click(f'[data-t="{i}"]'); await g.click('#go'); await g.wait_for_selector('#mt'); return g
        P = [await reg(us if i < 6 else uq, i, f'كابتن {i+1}', f'010000000{i:02}') for i in range(12)]
        await P[0].fill('#mt', 'سعيد'); await P[0].click('#mtb'); await P[6].fill('#tn', 'أبطال الجودة'); await P[6].click('#tnb'); await s.wait_for_timeout(6000)
        for h, n in ((s, 'S'), (q, 'Q')): await h.screenshot(path=f'{OUT}/h_A_{n}.png')
        assert 'أبطال الجودة' in str(await G(s, 'lvG3_D')) and 'سعيد' in str(await G(q, 'lvG3_QD'))
        # Safety opens session B first: its phones move and wait, the others stay
        await s.click('#xx'); await s.click('[data-g=D][data-s=B]'); await s.wait_for_selector('.qr svg'); sec = uq.split('#')[1]
        for g in P[:6]: await g.wait_for_function("(x)=>location.hash==='#'+x&&document.body.textContent.includes('متسجلين خلاص')", arg=sec, timeout=20000)
        await P[0].screenshot(path=f'{OUT}/p_wait.png'); assert sec in P[6].url
        await q.click('#xx'); await q.click('[data-g=D][data-s=B]'); await q.wait_for_selector('.qr svg'); sec2 = us.split('#')[1]
        for g in P[6:]: await g.wait_for_function("(x)=>location.hash==='#'+x&&document.querySelector('#mt')", arg=sec2, timeout=20000)
        for g in P[:6]: await g.wait_for_selector('#mt', timeout=15000)
        for h, n in ((s, 'S'), (q, 'Q')): await h.wait_for_timeout(500); await h.screenshot(path=f'{OUT}/h_B_{n}.png')
        gq, gs = await G(q, 'lvG3_QD'), await G(s, 'lvG3_D'); assert [len(t['m']) for t in gq['t'][:6]] == [2, 1, 1, 1, 1, 1] and [len(t['m']) for t in gs['t'][6:]] == [1] * 6 and all(t['cap'] for t in gq['t'][:6] + gs['t'][6:])
        # nobody new in session B; a lost phone comes back with its number
        x = await page(375, 667); await x.goto(uq); await x.wait_for_selector('#nm0'); assert await x.locator('[data-t]').count() == 0; await x.fill('#nm0', 'غريب'); await x.fill('#no0', '01111111111'); await x.click('#go'); await x.wait_for_function("document.querySelector('.err').textContent.includes('مش متسجّل')"); await x.screenshot(path=f'{OUT}/p_closed.png')
        await x.fill('#no0', '01000000002'); await x.click('#go'); await x.wait_for_selector('#mt'); gq = await G(q, 'lvG3_QD'); assert len(gq['t'][2]['m']) == 1 and sum(len(t['m']) for t in gq['t'][:6]) == 7
        # both rooms play a question after the swap
        for h, ps in ((s, P[6:]), (q, P[:2] + [x] + P[3:6])):
            await h.click('#nx'); await h.click('#nx')
            for g in ps: await g.wait_for_selector('[data-o]:not([disabled])', timeout=9000); await g.click('[data-o="0"]'); await g.click('#send')
            await h.wait_for_function("document.querySelectorAll('.tb.ok,.tb.in,[data-tm]').length>=6"); await h.wait_for_timeout(500); await h.screenshot(path=f'{OUT}/h_play_{"S" if h is s else "Q"}.png')
        for h, k, a in ((s, 'lvG3_D', 6), (q, 'lvG3_QD', 0)): g = await G(h, k); assert sorted(map(int, list(g['ans'].values())[-1])) == list(range(a, a + 6)), g['ans']
        assert not errs, errs; print('swap OK'); await b.close()
asyncio.run(main())
