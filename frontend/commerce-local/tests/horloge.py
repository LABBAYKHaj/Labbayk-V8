"""Décalage du téléphone, visite et compte inscrit. Chromium et deux Wasm hors ligne."""
import json
import os
import subprocess
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
URL = 'http://127.0.0.1:4381/'


def run(browser):
    html = subprocess.check_output(['node', HERE / 'page.mjs'])
    assert b"connect-src 'none'" in html
    bank = subprocess.Popen(['node', HERE / 'banc.cjs'], stdin=subprocess.PIPE,
                            stdout=subprocess.PIPE, text=True)
    views, errors, rejected = {}, [], []

    def send(data):
        bank.stdin.write(json.dumps(data) + '\n')
        bank.stdin.flush()
        reply = json.loads(bank.stdout.readline())
        assert 'error' not in reply, reply.get('error')
        return reply

    def call(payload):
        data = json.loads(payload)
        if rejected and data['method'] == 'hello':
            rejected.append(1)
            return json.dumps({'ok': {'err': {'registry': None}}})
        return json.dumps(send(data))

    def route(r):
        if r.request.url == URL and r.request.resource_type == 'document':
            return r.fulfill(body=html, content_type='text/html')
        errors.append(r.request.url)
        r.abort()

    def click(p, selector):
        p.locator(selector).first.click()
        p.wait_for_selector('body:not([aria-busy]) #commerce:not([aria-busy])', state='attached')

    try:
        for name, skew in [('visite', n) for n in (-40, 0, 10, 20, 40)] + [('chef', 20), ('chef', 40)]:
            p = browser.new_page(offline=True, service_workers='block', viewport={'width': 390, 'height': 860})
            views[name, skew] = p
            p.set_default_timeout(15000)
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.route('**/*', route)
            p.expose_function('localCall19', call)
            p.add_init_script('(() => {const now=Date.now; Date.now=()=>now()+('+str(skew*1000)+')})()')
            p.goto(URL)
        ids = [p.locator('#public19').inner_text() for p in views.values()]
        send(dict(init=True, owner=ids[0], client=ids[1], chief=ids[-2], other=ids[-1]))
        for (name, skew), p in views.items():
            click(p, '#startPortal')
            if name == 'chef':
                click(p, 'header [data-act=account]')
                click(p, '#panel [data-act=ii]')
            click(p, '#open19')
            click(p, '[data-view=verifier]')
            p.fill('#checkForm [name=code]', 'LBK-0123456789AB')

        # Les attentes Playwright laissent passer les échanges de renouvellement.
        start = time.monotonic()
        for seconds in (8, 45, 75, 110):
            p.wait_for_timeout(max(0, (seconds - (time.monotonic() - start))*1000))
            for (name, skew), page in views.items():
                assert page.locator('#checkForm').is_visible(), (seconds, name, skew, page.locator('#notice19').inner_text())
                assert page.locator('#checkForm [name=code]').input_value() == 'LBK-0123456789AB'
                assert page.locator('[data-view=ventes]').is_visible() == (name == 'chef')
            print(seconds, 's, 5 visiteurs et 2 chefs, vues et saisies conservées', flush=True)

        # Un vrai refus doit fermer la vue sans relance.
        rejected.append(0)
        click(p, '[data-view=catalogue]')
        assert rejected == [0, 1] and not p.locator('#checkForm').count()
        assert 'registre' in p.locator('#notice19').inner_text()
        assert not errors, errors
        print('Refus du registre, vue fermée et aucun nouvel appel hello')
    finally:
        for page in views.values():
            page.close()
        bank.stdin.close()
        bank.wait(timeout=10)


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        try:
            run(chromium)
        finally:
            chromium.close()
