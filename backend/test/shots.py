import sys, os
from playwright.sync_api import sync_playwright
key = open(os.path.join(os.path.dirname(__file__), 'key.txt')).read().strip()
out = os.path.join(os.path.dirname(__file__), 'shots'); os.makedirs(out, exist_ok=True)
sizes = {'phone': (390, 844), 'ipad': (820, 1180), 'desktop': (1440, 900)}
routes = sys.argv[1].split(',') if len(sys.argv) > 1 else ['today', 'clients/CL-001', 'work', 'money', 'more/access']
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, (w, h) in sizes.items():
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
        pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(f'{m.type}: {m.text}') if m.type in ('error',) else None)
        pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        pg.goto(f'http://localhost:8765/?k={key}#today'); pg.wait_for_timeout(800)
        for r in routes:
            pg.evaluate(f"location.hash='{r}'"); pg.wait_for_timeout(700)
            pg.screenshot(path=f'{out}/{name}-{r.replace("/", "_")}.png', full_page=(name != 'desktop'))
        ctx.close()
    b.close()
print('\n'.join(errors) or 'no console errors')
