#!/usr/bin/env python3
"""Vérification d'interface locale. Exécuter python tests/rights-browser.py.
Les doubles de transport et les données restent en mémoire et hors de l’interface."""
import os,sys
reprise="--reprise" in sys.argv
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

base=Path(__file__).resolve().parent
origin='https://droits.invalid/'
html=subprocess.check_output(['node',str(base/'rights-browser.cjs')])
assert b"connect-src 'none'" in html
outgoing=[]
errors=[]
cases=[]
def route(r):
    if r.request.url==origin and r.request.resource_type=='document':
        return r.fulfill(body=html,content_type='text/html; charset=utf-8')
    outgoing.append(r.request.url)
    r.abort()

def run_suite(b, width, height):
    ctx=b.new_context(offline=True,service_workers='block',viewport={'width':width,'height':height})
    ctx.route('**/*',route)
    p=ctx.new_page()
    if reprise:p.clock.install()
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
    p.set_default_timeout(3800)
    def state(**values):
        p.evaluate('opts=>{Object.assign(test41,opts)}',values)
    def ready():
        p.wait_for_selector('body:not([aria-busy])')
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Débordement de page'
        assert p.evaluate('!document.querySelector("dialog[open]") || document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth+1'), 'Débordement de dialogue'
    def capture(s):
        if width==390 and os.environ.get('CAPTURES')=='1' and not reprise:
            p.screenshot(path=str(base.parent/'preuves'/(s+'.png')))
    def selector(name, value=None):
        return f'[data-act="{name}"]'+(f'[data-v="{value}"]' if value is not None else '')+':visible'
    def click(name, where='', value=None):
        ready()
        p.locator(where+' '+selector(name,value)).first.click()
        ready()
    def absent(name, value=None):
        assert p.locator(selector(name,value)).count()==0, f'Bouton inattendu {name}, {value}'
    def submit():
        p.click('#submit')
        ready()
    def status(t):
        p.wait_for_function("s=>document.body.innerText.toLowerCase().includes(s.toLowerCase())",arg=t)
    def writes(*expected):
        actual=p.evaluate('test41.writes')
        assert actual==list(expected), (expected,actual)
    def passed(t):
        assert not outgoing and not errors,(outgoing,errors)
        assert p.evaluate('test41.errors')==[]
        print(f'OK {width} px · {t}',flush=True)
        cases.append(t)
    def login(**options):
        p.goto(origin)
        ready()
        state(**options)
        absent('rights-open')
        absent('adm-open')
        click('account','header')
        click('ii','dialog')
        assert p.evaluate("test41.calls.includes('myAdmin')")
    def pick():
        click('rights-open','main','71')
        absent('rights-pick','12')
        click('rights-pick','dialog','34')
        assert '34' in p.locator('dialog').inner_text()
        assert p.locator('#submit:visible').count()==1
    def accept():
        click('adm-open')
        capture('05-transfert')
        assert p.locator('#adm-accept .key-id').inner_text()==p.evaluate('test41.principal')
        writes()
        submit()
        writes('acceptAdmin')
    try:
        if reprise:
            login()
            pick()
            p.evaluate("member41.version=10n")
            submit()
            writes()
            status('La situation a changé')
            passed('Version périmée avant confirmation, aucune écriture')

            login()
            pick()
            state(deny=True)
            submit()
            writes()
            status('Vérification indisponible')
            passed('Chef désactivé avant confirmation, aucune écriture')

            login(hold=True)
            pick()
            p.click('#submit')
            p.wait_for_function("typeof test41.release==='function'")
            status('Retrait demandé')
            writes('revokeMember')
            p.clock.fast_forward(56_000)
            status('Vérification indisponible')
            writes('revokeMember')
            p.evaluate("()=>{test41.hold=false;test41.release()}")
            ready()
            p.wait_for_function('member41.active===false')
            status('Vérification indisponible')
            click('rights-check')
            status('Retrait confirmé')
            writes('revokeMember')
            passed('Horloge de test avancée de 56 s, réponse tardive et relecture manuelle sans écriture supplémentaire')
            return
        login(hold=True)
        absent('adm-open')
        pick()
        capture('01-personnel')
        click('close','dialog')
        writes()
        pick()
        p.click('#submit')
        p.wait_for_function("typeof test41.release==='function'")
        status('Retrait demandé')
        capture('02-demande')
        assert 'retrait confirmé' not in p.locator('dialog').inner_text().lower()
        writes('revokeMember')
        p.evaluate("()=>{test41.hold=false;test41.release()}")
        ready()
        status('Retrait confirmé')
        capture('03-confirmation')
        assert p.evaluate('member41.active===false && member41.version===10n')
        writes('revokeMember')
        passed('Annulation, demande maintenue en attente puis retrait confirmé, sans auto-retrait du chef')
        click('close','dialog')
        pick()
        submit()
        assert p.evaluate('member41.active===true && member41.version===11n')
        writes('revokeMember','restoreMember')
        passed('Rétablissement avec confirmation explicite sur agence active')

        login(state='suspended')
        pick()
        submit()
        status('Retrait confirmé')
        writes('restrictMember')
        click('close','dialog')
        click('rights-open','main','71')
        assert not p.locator('[data-act="rights-pick"][data-v="34"]:enabled:visible').count()
        passed('Agence suspendue, retrait restrictif disponible et rétablissement interdit')

        login(lose=True)
        pick()
        submit()
        status('Vérification indisponible')
        capture('04-indisponible')
        assert 'retrait confirmé' not in p.locator('dialog').inner_text().lower()
        writes('revokeMember')
        click('rights-check')
        status('Vérification indisponible')
        writes('revokeMember')
        state(offline=False,lose=False)
        click('rights-check')
        status('Retrait confirmé')
        writes('revokeMember')
        passed('Réponse perdue et panne, vérification manuelle en lecture seule après retour du registre')

        login(deny=True)
        absent('rights-open')
        absent('adm-open')
        writes()
        login(role='readOnly')
        absent('rights-open')
        absent('adm-open')
        writes()
        passed('Droits de gestion masqués pour une direction sans droit et un lecteur')

        login(linked=False)
        absent('rights-open')
        accept()
        status('Transfert refusé')
        absent('settings')
        passed('Absence de proposition, transfert refusé')

        for lost in [False,True]:
            login(linked=False,proposal=True,lose=lost)
            accept()
            status('Propriétaire')
            absent('adm-open')
            click('settings')
            status('nouvelles agences')
            writes('acceptAdmin')
            passed('Administration et réglages après transfert'+(' malgré une confirmation perdue' if lost else ''))
    except Exception:
        print('État du banc',outgoing,errors,p.locator('body').inner_text()[:1600],
              p.evaluate('globalThis.test41 && [test41.calls.slice(-15),test41.writes,test41.errors]'),flush=True)
        raise
    finally:
        ctx.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True,
                   args=['--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage'])
    try:
        for size in [(390,844),(820,1080),(1366,870)]:
            run_suite(browser,*size)
    finally:
        browser.close()
assert not outgoing and not errors
print(len(cases),'contrôles de parcours avec transport simulé, aucune sortie réseau. Aucune mesure du délai sur ICP.')
