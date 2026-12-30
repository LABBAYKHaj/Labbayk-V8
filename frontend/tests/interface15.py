"""Essais isolés avec le faux registre de rattachement.py et le vrai générateur D4."""
import base64
import json
import os
import subprocess
from playwright.sync_api import sync_playwright, expect
from rattachement import ROOT, PIN, html, scenario, first_code, ready, click, submit, unlock, key

# Signal de livraison produit par packageD4. Toutes les routes sont interceptées.
def package(content):
    fixture = content.replace("connect-src 'none'; img-src data:", "connect-src https://icp-api.io; img-src data:;")
    fixture = fixture.replace('<meta charset="utf-8">', '<meta charset="utf-8"><title>Essai</title><link rel="icon" href="data:,">')
    script = """
        import {packageD4} from './d4/build.mjs';
        import {readFileSync} from 'node:fs';
        const files=packageD4(readFileSync(0,'utf8'));
        console.log(JSON.stringify(Object.fromEntries(files.map(f=>['/'+f.name,[f.type,f.data.toString('base64')]]))));
    """
    data = subprocess.check_output(['node','--input-type=module','-e',script],cwd=ROOT,input=fixture,text=True)
    return {path:(mime,base64.b64decode(raw)) for path,(mime,raw) in json.loads(data).items()}


def versions(browser, content):
    a = package(content)
    b = package(content+'\n')
    url = 'https://lab.invalid/'
    ctx = browser.new_context(viewport={'width':320,'height':740},offline=True,service_workers='block')
    current = a
    documents, markers, errors = [], [], []

    def route(r):
        target = r.request.url
        if target == url:
            documents.append(target)
            mime, data = current['/index.html']
        elif target.startswith(url+'version.png?t='):
            markers.append(target)
            if '/version.png' not in current:
                return r.fulfill(status=404,body='')
            mime, data = current['/version.png']
        elif target in (url+'manifest.webmanifest',url+'labbayk-192.png'):
            mime, data = a['/'+target[len(url):]]
        else:
            errors.append(target)
            return r.abort()
        r.fulfill(content_type=mime,body=data)

    ctx.route('**/*',route)
    p = ctx.new_page()
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.set_default_timeout(15000)
    p.goto(url+'#confidentialite')
    expect(p.locator('#confidentialite')).to_be_visible()
    assert not markers
    p.locator('[data-privacy-close]').click()
    status = p.locator('#version-status')
    expect(status).to_contain_text('À jour')
    initial = status.inner_text()
    assert len(markers)==1
    assert p.evaluate("getComputedStyle(document.documentElement).fontFamily").startswith('Georgia')
    ready(p)

    click(p,'code','main')
    field = p.locator('#entry [name=code]')
    field.fill('ABCD')
    current = b
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(status).to_contain_text('Mise à jour disponible')
    expect(field).to_have_value('ABCD')
    assert len(documents)==1
    click(p,'close','dialog')
    expect(p.locator('#version-alert')).to_be_visible()
    click(p,'reload','#version-alert')
    p.keyboard.press('Escape')
    expect(p.locator('dialog')).to_be_hidden()
    assert len(documents)==1
    click(p,'reload','#version-alert')
    with p.expect_navigation():
        p.locator('#reload [type=submit]').click()
    expect(status).to_contain_text('À jour')
    assert status.inner_text()!=initial and len(documents)==2
    ready(p)
    # Une image étrangère au format attendu et une panne ne valent pas validation.
    current = {**b, '/version.png':b['/labbayk-192.png']}
    p.evaluate("window.dispatchEvent(new Event('online'))")
    expect(status).to_contain_text('Vérification indisponible')
    expect(p.locator('#version-alert')).to_be_hidden()
    current = a
    p.evaluate("window.dispatchEvent(new Event('online'))")
    expect(status).to_contain_text('Mise à jour disponible')
    current = {}
    p.evaluate("window.dispatchEvent(new Event('online'))")
    expect(status).to_contain_text('Vérification indisponible')
    expect(p.locator('#version-alert')).to_be_hidden()
    current = b
    first_code(p,'REFU2345')
    pending = key(p,'en-attente')
    assert pending
    click(p,'close','dialog')
    current = a
    p.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
    expect(status).to_contain_text('Mise à jour disponible')
    click(p,'reload','#version-alert')
    expect(p.locator('#toast')).to_contain_text('vérification en attente')
    assert len(documents)==2 and key(p,'en-attente')==pending
    assert not errors,errors
    ctx.close()
    print('OK version au démarrage et au retour, saisie intacte, annulation, rechargement confirmé, état inconnu et tentative protégée')


def preferences(browser, content):
    with scenario(browser,content,'Aa par défaut, préférence existante, choix explicite, reconnexion et remise à zéro',360) as p:
        root=p.locator('html')
        def style(font,size='normal'):
            expect(root).to_have_attribute('data-text-font',font)
            expect(root).to_have_attribute('data-text-size',size)
        style('serif')
        # Préférence déposée au format de la livraison précédente.
        p.evaluate("""async () => {
          const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('labbayk:display:account:2'));
          const k='labbayk.display.v1.'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
          localStorage.setItem(k, JSON.stringify({font:'system',size:'large'}));
        }""")
        first_code(p,'ABCD2345')
        style('system','large')
        click(p,'display','main')
        p.locator('#aa-reset').check()
        expect(p.locator('#aa-sample')).to_have_attribute('data-text-font','serif')
        click(p,'close','dialog')
        style('system','large')
        click(p,'display','main')
        p.select_option('#displayForm [name=size]','normal')
        p.select_option('#displayForm [name=font]','original')
        submit(p,'displayForm')
        style('original')
        click(p,'lock','header')
        style('serif')
        p.reload()
        ready(p)
        unlock(p,PIN)
        style('original')
        click(p,'display','main')
        p.locator('#aa-reset').check()
        submit(p,'displayForm')
        style('serif')
        assert p.evaluate('localStorage.length')==0


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
        content=html()
        versions(browser,content)
        preferences(browser,content)
        browser.close()
