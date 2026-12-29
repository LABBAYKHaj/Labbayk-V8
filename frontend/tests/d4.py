"""Après npm run build:d4. Serveur éphémère limité à la boucle locale."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import os

root = Path(__file__).resolve().parents[1] / 'dist-d4'
class Handler(SimpleHTTPRequestHandler):
    extensions_map = {'.webmanifest':'application/manifest+json', '.png':'image/png'}
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(root),**kwargs)

with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    origin = 'http://127.0.0.1:'+str(server.server_port)
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    ctx = browser.new_context(is_mobile=True,viewport={'width':360,'height':740})
    external, errors = [], []
    def allow_local(route):
        if route.request.url.startswith(origin+'/'):
            return route.continue_()
        external.append(route.request.url)
        route.abort()
    ctx.route('**/*',allow_local)
    page = ctx.new_page()
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text[:160]) if m.type=='error' else None)
    cdp = ctx.new_cdp_session(page)
    cdp.send('Page.enable')
    page.goto(origin+'/')
    page.locator('#titre-accueil').wait_for(timeout=5000)
    manifest = cdp.send('Page.getAppManifest')
    assert manifest['url']==origin+'/manifest.webmanifest' and not manifest['errors'],manifest
    assert manifest['manifest']['display'] in ('standalone','kStandalone'),manifest['manifest']
    assert manifest['manifest']['startUrl']==origin+'/',manifest['manifest']
    for icon in manifest['manifest']['icons']:
        w = int(icon['sizes'].split('x')[0])
        assert page.evaluate('''async src=>{
          const i=new Image();i.src=src;await i.decode();return [i.naturalWidth,i.naturalHeight]
        }''',icon['url'])==[w,w]
    assert len(manifest['manifest']['icons'])==3
    assert not errors and not external,(errors,external)
    print('Manifeste autonome, accueil, icônes et isolation OK.')
    report = cdp.send('Page.getInstallabilityErrors')
    assert not report['installabilityErrors'],report
    print(report)
    browser.close()
    server.shutdown()
