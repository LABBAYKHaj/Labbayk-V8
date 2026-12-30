"""Après tests/contrat.mjs. Interface et registre 45B, sans réseau ni ICP."""
import os
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
from rattachement import ready, check_account, relink, confirm, click, first_code, key

cmd = ['node', str(Path(__file__).with_suffix('.cjs'))]
page_html = subprocess.check_output(cmd + ['--html'])
url = 'https://rattachement.invalid/'
errors = []

with sync_playwright() as pw, subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as proc:
    def call(data):
        proc.stdin.write(json.dumps(data)+'\n')
        proc.stdin.flush()
        return json.loads(proc.stdout.readline())

    def route(r):
        if r.request.url == url and r.request.resource_type == 'document':
            return r.fulfill(body=page_html, content_type='text/html')
        errors.append(r.request.url)
        r.abort()

    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,
                                 args=['--no-sandbox', '--disable-background-networking'])
    ctx = browser.new_context(offline=True, service_workers='block', viewport={'width':360,'height':740})
    ctx.route('**/*', route)
    p = ctx.new_page()
    p.expose_function('testCall', call)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(10000)
    try:
        p.goto(url)
        ready(p)
        first_code(p, call({'step':'invite'}))
        check_account(p)
        click(p, 'lock', 'header')
        original = key(p)
        relink(p, call({'step':'relink'}))
        confirm(p, original)
        assert call({'step':'verify'})
        assert not errors, errors
        print('OK registre 45B en mémoire, compte nº 2 et rôle commercial conservés, deux anciens accès révoqués, un seul rattachement journalisé.')
    finally:
        browser.close()
        proc.stdin.close()
        assert proc.wait(timeout=6) == 0
