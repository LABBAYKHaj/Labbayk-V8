import os
import subprocess
from playwright.sync_api import sync_playwright
from pathlib import Path
base=Path(__file__).parent;url='https://essai.invalid/'
html=subprocess.check_output(['node',str(base.resolve()/'journey.cjs'),'--ancien-parcours'],cwd=base.resolve().parent)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True,args=['--no-sandbox','--disable-gpu','--disable-background-networking'])
 ctx=b.new_context(offline=True,service_workers='block',viewport={'width':390,'height':844})
 traffic=[];errors=[]
 def route(r):
  if r.request.url==url:return r.fulfill(body=html,content_type='text/html')
  traffic.append(r.request.url);r.abort()
 ctx.route('**/*',route);p=ctx.new_page();p.set_default_timeout(2700)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
 def ready():
  p.wait_for_selector('body:not([aria-busy])')
 def click(a,where=''):
  ready();p.locator(where+' [data-act="'+a+'"]:visible').first.click();ready()
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 def fill(n,v):p.fill('input[name="'+n+'"]',v)
 def submit():
  p.click('#submit');ready()
 def visible(s):assert s in p.locator('body').inner_text(),s
 try:
  p.goto(url);ready();click('signup');fill('end','123');submit();visible('Protéger')
  fill('pin','020304');fill('again','123456');submit();visible('ne correspondent')
  fill('again','020304');submit();visible('Compte nº 12')
  assert not p.locator('[data-act=settings]').count()
  click('team-device');submit();visible('Code à usage unique')
  click('close','dialog');click('lock','header');click('account','header');click('unlock');fill('pin','123456');submit();visible('incorrect')
  fill('pin','020304');submit();visible('Compte nº 12')
  click('code','main');fill('code','0I0I0I0I');submit();visible('huit caractères')
  fill('code','ABCD EFGH');submit();submit();visible('introuvable')
  assert p.evaluate("events.filter(x=>x==='redeem').length")==1
  click('lock','header');click('account','header');click('ii');visible('Propriétaire');click('settings');visible('nouvelles agences')
  click('cfg-edit');visible('Nouvelle valeur');assert 'nouvelles agences' in p.locator('dialog').inner_text()
  submit();visible('Inscription libre fermée');click('lock','header')
  assert not p.locator('[data-act=signup]').count()
  assert not traffic and not errors
  print('OK navigation isolée, compte, PIN, invitation invalide, droits, alerte, modification et déconnexion, avec doubles de test. Zéro sortie.')
 except:
  print(errors,traffic,p.locator('body').inner_text()[:800],p.evaluate('globalThis.events?.slice(-16)'));raise
 finally:b.close()
