# Quality, session B: names from the morning fill every team, still anybody can register and the score stays. Safety stays closed. usage: ui_reopen.test.py PASSCODE
import asyncio, sys
from playwright.async_api import async_playwright
PW = sys.argv[1]; B = 'http://127.0.0.1:8765/live/'; WS = 'ws=ws://127.0.0.1:9001,ws://127.0.0.1:9002'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--mute-audio']); errs = []
        async def page(w=375, h=667): c = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block'); g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); return g
        async def host(room, k):
            h = await page(1366, 768); await h.goto(B + f'?host=1&room={room}&' + WS); await h.fill('#pw', PW); await h.click('#in'); await h.click('[data-g=D][data-s=B]'); await h.wait_for_selector('.qr svg'); await h.click('#xx')
            await h.evaluate("([k,a])=>{const g=JSON.parse(localStorage.getItem(k));g.rx=1;for(let i=a;i<a+6;i++){g.t[i].adj=100+i;g.t[i].cap='oldphone'+i+'_0';for(let j=0;j<7;j++)g.t[i].m.push({id:'oldphone'+i+'_'+j,n:'قديم '+j,no:'0101'+i+'00000'.slice(String(i).length-1)+j+'0',at:1})}localStorage.setItem(k,JSON.stringify(g))}", [k, 0 if room == 'q' else 6])
            await h.reload(); await h.click('[data-g=D][data-s=B]'); await h.wait_for_selector('.qr svg'); return h
        q, s = await host('q', 'lvG3_QD'), await host('s', 'lvG3_D'); G = lambda h, k: h.evaluate(f"JSON.parse(localStorage.getItem('{k}'))"); await q.wait_for_timeout(18500)
        uq, us = [B + '?' + WS + '#' + (await G(h, k))['sec'] for h, k in ((q, 'lvG3_QD'), (s, 'lvG3_D'))]; P = []
        for j in range(7):   # seven new phones, one team: all get in, the eighth is one too many
            g = await page(); await g.goto(uq); await g.wait_for_selector('[data-t="2"]:not([disabled])', timeout=9000); await g.fill('#nm0', f'جديد {j}'); await g.fill('#no0', f'0122222000{j}'); await g.click('[data-t="2"]'); await g.click('#go'); await g.wait_for_selector('#nm0', state='detached', timeout=9000); P.append(g)
        await q.wait_for_timeout(900); g0 = await G(q, 'lvG3_QD'); assert [x['n'] for x in g0['t'][2]['m']] == [f'جديد {j}' for j in range(7)] and g0['t'][2]['adj'] == 102 and all(len(t['m']) == 7 for t in g0['t'][:6]), g0['t'][2]
        x = await page(); await x.goto(uq); await x.wait_for_selector('[data-t]'); await x.wait_for_timeout(3000); assert await x.locator('[data-t="2"]').is_disabled() and await x.locator('[data-t="3"]').is_enabled()
        y = await page(); await y.goto(us); await y.wait_for_selector('#nm0'); assert await y.locator('[data-t]').count() == 0, 'Safety must stay as it is'
        await q.click('#nx'); await q.click('#nx'); await P[0].wait_for_selector('[data-o]'); assert not errs, errs; print('reopen OK'); await b.close()
asyncio.run(main())
