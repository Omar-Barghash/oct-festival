# «الناظر»: one moderator + 4 player phones + the one-phone fallback, over two local brokers.
import asyncio, sys, os, json
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/nz'; os.makedirs(OUT, exist_ok=True)
B = 'http://127.0.0.1:8765/'; WS = 'demo=1&ws=ws://127.0.0.1:9001,ws://127.0.0.1:9002'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        errs = []
        async def phone(skew=0):
            c = await b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, service_workers='block')
            if skew: await c.add_init_script(f"(()=>{{const n=Date.now.bind(Date);Date.now=()=>n()+{skew}}})()")
            g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('dialog', lambda d: asyncio.ensure_future(d.accept())); return g
        h = await phone()
        await h.goto(B + 'index.html?demo=1#staff'); await h.fill('#pin', '000000'); await h.click('#pinBtn'); await h.wait_for_selector('#nzHostBox', state='visible')
        await h.goto(B + 'nazer/?host=1&' + WS); await h.wait_for_selector('#go')
        await h.select_option('#ta', '1'); await h.select_option('#tb', '9'); await h.screenshot(path=f'{OUT}/h1_setup.png')
        await h.click('#go'); await h.wait_for_selector('[data-x=open]')
        P = []
        for i, (n, t, sk) in enumerate([('محمد فريد', 1, 0), ('علي طنطاوي', 1, 47000), ('نسمة عبد النبي', 9, -90000), ('كريم كرم', 5, 0)]):
            g = await phone(sk); P.append(g)
            await g.goto(B + 'nazer/?' + WS); 
            if i == 0: assert await g.is_visible('a[href="../#nazer"]'), 'unregistered phone is sent to register'
            await g.goto(B + 'index.html?demo=1#nazer'); await g.wait_for_selector('#rTeam option[value="1"]', state='attached')
            await g.fill('#rName', n); await g.fill('#rMobile', f'0101111111{i}'); await g.select_option('#rTeam', str(t)); await g.click('#regBtn'); await g.wait_for_url('**/nazer/', timeout=8000)
            await g.goto(B + 'nazer/?' + WS); await g.wait_for_selector('[data-sit]', timeout=8000)
            assert await g.locator('[data-sit]').count() == (2 if t == 5 else 1), 'own team only; a visitor picks a side'
            if i == 0: await g.screenshot(path=f'{OUT}/p1_seat.png')
            await g.click('[data-sit=b]' if t != 1 else '[data-sit=a]'); await g.wait_for_selector('#bz')
        await h.wait_for_timeout(2500)
        assert 'سؤال تجربة' not in await P[0].inner_text('body'), 'players never see the question'
        assert await h.locator('.seats .dot.on').count() == 4
        await h.screenshot(path=f'{OUT}/h2_ready.png', full_page=True); await P[0].screenshot(path=f'{OUT}/p2_locked.png')
        await P[0].dispatch_event('#bz', 'pointerdown'); await h.wait_for_timeout(500); assert not await h.is_visible('.who'), 'locked buzzer does nothing'
        await h.click('[data-x=open]'); await P[2].wait_for_selector('.buzz.open'); await P[1].wait_for_selector('.buzz.open'); await P[1].screenshot(path=f'{OUT}/p3_open.png')
        await P[2].dispatch_event('#bz', 'pointerdown'); await P[1].dispatch_event('#bz', 'pointerdown')
        await h.wait_for_selector('.who'); await h.wait_for_timeout(500)
        assert 'نسمة' in await h.inner_text('.who b'), await h.inner_text('.who'); assert await h.evaluate('window.__buzz') == 'b', 'blue buzzer sounded once'
        await P[2].wait_for_selector('.buzz.win'); await h.screenshot(path=f'{OUT}/h3_buzz.png', full_page=True); await P[2].screenshot(path=f'{OUT}/p4_win.png'); await P[1].screenshot(path=f'{OUT}/p5_lost.png')
        await h.click('[data-x=wrong]'); await P[0].wait_for_selector('.buzz.win'); await h.screenshot(path=f'{OUT}/h4_steal.png'); await h.click('[data-x=sright]')
        assert await h.inner_text('.sd.a b') == '5'; await h.screenshot(path=f'{OUT}/h5_done.png')
        # one broker's press arrives late but was pressed first: the referee uses the press time
        await h.click('[data-x=next]'); await h.click('[data-x=open]'); await P[0].wait_for_selector('.buzz.open'); await P[2].wait_for_selector('.buzz.open')
        await P[0].dispatch_event('#bz', 'pointerdown'); await h.wait_for_selector('.who.a'); await h.click('[data-x=right]'); assert await h.inner_text('.sd.a b') == '15'
        await h.click('[data-x=redo]'); assert await h.inner_text('.sd.a b') == '5', 'redo takes the points back'
        await h.click('[data-x=open]'); await h.click('[data-x=mb]'); await h.click('[data-x=right]'); assert await h.inner_text('.sd.b b') == '10'
        # reload keeps the match
        await h.reload(); await h.wait_for_selector('.sd.b b'); assert await h.inner_text('.sd.b b') == '10'
        # a second moderator phone sees it is taken, takes it over, and the first one yields
        h2 = await phone(); await h2.goto(B + 'index.html?demo=1#staff'); await h2.fill('#pin', '000000'); await h2.click('#pinBtn'); await h2.wait_for_selector('#nzHostBox', state='visible')
        await h2.goto(B + 'nazer/?host=1&' + WS); await h2.wait_for_selector('[data-x=take]', timeout=8000); await h2.click('[data-x=take]'); assert await h2.inner_text('.sd.b b') == '10'
        await h.wait_for_selector('[data-x=take]', timeout=8000); await h.click('[data-x=take]'); await h2.wait_for_selector('[data-x=take]', timeout=8000); await h2.close()
        # last question → next session empties the seats
        await h.click('[data-q="12"]'); await h.click('[data-x=open]'); await h.click('[data-x=none]'); await h.click('[data-x=next]'); await h.screenshot(path=f'{OUT}/h6_end.png'); await h.click('[data-x=nses]')
        await P[3].wait_for_selector('[data-sit]'); assert await h.locator('.seats .empty').count() == 6
        await h.click('[data-ses="5"]'); await h.click('[data-q="12"]'); await h.click('[data-x=open]'); await h.click('[data-x=none]'); await h.click('[data-x=next]'); assert 'السكور النهائي' in await h.inner_text('#app')
        # a non-Nazer PIN is refused
        k = await phone(); await k.goto(B + 'nazer/?host=1&' + WS); await k.fill('#pin', '111111'); await k.click('#in'); await k.wait_for_timeout(500); assert 'مش بتاع' in await k.inner_text('#er')
        d = await phone(); await d.goto(B + 'nazer/?duel=1'); await d.dispatch_event('.half.b', 'pointerdown'); await d.dispatch_event('.half.a', 'pointerdown')
        assert await d.is_visible('.half.b.win') and await d.is_visible('.half.a.lose'); await d.screenshot(path=f'{OUT}/d1.png')
        assert not errs, errs
        print('ui nazer OK'); await b.close()
asyncio.run(main())
