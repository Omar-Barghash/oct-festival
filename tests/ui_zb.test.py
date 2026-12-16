# «ازاي تخنق زينب؟»: plays the game in demo mode on a phone-sized screen and saves screenshots.
import asyncio, sys, os
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots_zb'; os.makedirs(OUT, exist_ok=True)
URL = 'http://127.0.0.1:8765/index.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto(URL + '?demo=1#home'); await pg.evaluate("localStorage.clear()"); await pg.goto(URL + '?demo=1#home'); await pg.wait_for_timeout(900)
        await pg.screenshot(path=f'{OUT}/01_home.png', full_page=True)
        await pg.click('.tile.zbtile'); await pg.wait_for_timeout(500)
        assert await pg.is_visible('#v-register'), 'register first'
        await pg.fill('#rName', 'عمر برغش'); await pg.fill('#rMobile', '01225181610'); await pg.select_option('#rTeam', '1')
        await pg.click('#regBtn'); await pg.wait_for_timeout(900)
        assert await pg.is_visible('#v-zb'), 'back to the game after registering'
        await pg.screenshot(path=f'{OUT}/02_intro.png', full_page=True)
        await pg.click('#zbPlay'); await pg.wait_for_timeout(3600)
        assert await pg.is_visible('#zbGame')
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=f'{OUT}/03_game.png')
        # walk to the nearest item and pick it by tapping it
        box = await pg.locator('#zbCv').bounding_box()
        it = await pg.evaluate("(()=>{const s=ZBG._state(); const f=s.fl[0]; return [f.x,f.y,f.id]})()")
        await pg.mouse.click(box['x'] + it[0] * box['width'] / 960, box['y'] + it[1] * box['height'] / 720)
        await pg.wait_for_timeout(2500)
        st = await pg.evaluate("ZBG._state().carry")
        assert st == it[2], 'tap picks the item: %r %r' % (st, it)
        await pg.screenshot(path=f'{OUT}/04_carry.png')
        # wrong bin twice → chase
        for _ in range(2):
            await pg.evaluate("(()=>{const s=ZBG._state(); if(!s.carry){s.carry=s.fl.pop().id} const r=ZBRULES.ITEMS[ZBRULES.IDX[s.carry]][2]; s.px=524+((r+1)%5)*97; s.stun=0; ZBG._action();})()")
            await pg.wait_for_timeout(800)
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}/05_chase.png')
        assert await pg.evaluate("ZBG._state().chase > 0 || ZBG._state().lives < 3"), 'two mistakes start a chase'
        # sort the rest correctly (advance the game clock so the server timing check passes)
        await pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('octDemoDB_v1')); Object.values(d.runs).forEach(r=>r.t0-=60000); localStorage.setItem('octDemoDB_v1', JSON.stringify(d));})()")
        await pg.evaluate("""(()=>{const s=ZBG._state(); s.chase=0; s.inv=99; s.lives=3; s.ms+=30000;
          while(s.fl.length||s.carry){ if(!s.carry){s.carry=s.fl.pop().id} s.ms+=400; const r=ZBRULES.ITEMS[ZBRULES.IDX[s.carry]][2]; s.px=524+r*97; s.stun=0; ZBG._action(); }})()""")
        await pg.wait_for_timeout(1800)
        await pg.screenshot(path=f'{OUT}/06_win.png', full_page=True)
        assert await pg.is_visible('#zbWin'), 'win overlay'
        await pg.wait_for_timeout(800)
        txt = await pg.inner_text('#zbWin')
        assert 'نقطة' in txt, txt
        await pg.click('#zbWin .publiconly'); await pg.wait_for_timeout(500)
        await pg.click('.tile.zbtile'); await pg.wait_for_timeout(800)
        assert not await pg.is_visible('#zbPlay'), 'locked after the first win'
        await pg.screenshot(path=f'{OUT}/07_locked.png', full_page=True)
        # desktop size
        pg2 = await b.new_page(viewport={'width': 1280, 'height': 900})
        await pg2.goto(URL + '?demo=1#zb'); await pg2.wait_for_timeout(800)
        await pg2.screenshot(path=f'{OUT}/08_desktop_intro.png')
        print('errors:', errs)
        assert not [e for e in errs if 'favicon' not in e], errs
        print('zb UI OK')
        await b.close()
asyncio.run(main())
