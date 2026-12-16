# OCT Got Talent in demo mode: head of panel, judge, audience vote, results.
import asyncio, sys, os
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots_gt'; os.makedirs(OUT, exist_ok=True)
URL = 'http://127.0.0.1:8765/index.html'
async def staff(ctx, pin):
    pg = await ctx.new_page(); await pg.goto(URL + '#staff'); await pg.wait_for_timeout(400)
    await pg.fill('#pin', pin); await pg.click('#pinBtn'); await pg.wait_for_timeout(900); return pg
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []
        ctx.on('page', lambda pg: pg.on('pageerror', lambda e: errs.append(str(e))))
        head = await staff(ctx, '444444')
        await head.screenshot(path=f'{OUT}/01_head_start.png', full_page=True)
        await head.click('#cList li[data-team="1"] button[data-op=start]'); await head.wait_for_timeout(900)
        judge = await staff(ctx, '555555'); await judge.wait_for_timeout(600)
        assert 'ستوديو 1' in await judge.inner_text('#jStage')
        for k, n in (('message', 8), ('creativity', 9), ('participation', 7), ('stage', 6)):
            await judge.click(f'#jCrit [data-k={k}] button[data-n="{n}"]')
        assert (await judge.inner_text('#jTotal')).strip() == str(8*4+9*3+7*2+6)
        await judge.screenshot(path=f'{OUT}/02_judge.png', full_page=True)
        await judge.click('#jSend'); await judge.wait_for_timeout(700)
        await head.bring_to_front(); await head.click('#cList li[data-team="1"] button[data-op=end]'); await head.wait_for_timeout(900)
        aud = await ctx.new_page(); await aud.goto(URL + '#vote'); await aud.wait_for_timeout(900)
        assert await aud.is_visible('#vBox'), 'vote open'
        await aud.click('#vBox [data-k=message] button[data-n="9"]'); await aud.click('#vBox [data-k=creativity] button[data-n="10"]')
        await aud.screenshot(path=f'{OUT}/03_vote.png', full_page=True)
        await aud.click('#vSend'); await aud.wait_for_timeout(900)
        assert not await aud.is_visible('#vBox'), 'voted once'
        await aud.screenshot(path=f'{OUT}/04_voted.png', full_page=True)
        await head.bring_to_front(); await head.click('#cRefresh'); await head.wait_for_timeout(700)
        await head.click('#cList li[data-team="1"] button[data-op=close]'); await head.wait_for_timeout(700)
        await head.click('#forceClose'); await head.wait_for_timeout(700)
        await head.screenshot(path=f'{OUT}/05_head_after.png', full_page=True)
        await head.click('#cAnnounce'); await head.wait_for_timeout(700)
        await aud.goto(URL + '#board'); await aud.wait_for_timeout(600)
        assert await aud.is_visible('#v-home'), 'audience cannot open the board (v1.2.0)'
        await aud.goto(URL + '#staff'); await aud.wait_for_timeout(400); await aud.fill('#pin', '000000'); await aud.click('#pinBtn'); await aud.wait_for_timeout(600)
        await aud.goto(URL + '#board'); await aud.wait_for_timeout(600)
        await aud.click('#bTabs [data-t=gt]'); await aud.wait_for_timeout(700)
        txt = await aud.inner_text('#bBody'); assert 'فريق 1' in txt, txt
        await aud.screenshot(path=f'{OUT}/06_results.png', full_page=True)
        await aud.goto(URL + '#home'); await aud.wait_for_timeout(600); await aud.screenshot(path=f'{OUT}/07_home.png', full_page=True)
        print('errors:', errs); assert not errs
        await b.close()
asyncio.run(main()); print('GT UI OK')
