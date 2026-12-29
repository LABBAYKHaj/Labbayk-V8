import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parent
html=base.parent/'dist/index.html'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True,args=['--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage'])
 for w,h in [(390,844),(820,1080),(1366,870),(320,690)]:
  ctx=browser.new_context(service_workers='block',viewport={'width':w,'height':h},offline=True)
  urls=[];errors=[]
  def deny(r):
   if r.request.url.startswith('file:'): return r.continue_()
   urls.append(r.request.url);r.abort()
  ctx.route('**/*',deny)
  p=ctx.new_page();p.set_default_timeout(2500)
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m:errors.append(m.text[:140]) if m.type=='error' else None)
  p.goto(html.as_uri())
  p.evaluate('()=>document.fonts.ready')
  print(w,errors,urls,p.locator('body').inner_text()[:55],flush=True)
  def ck():
   assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),str(w)
  def click(a,where=''):
   p.locator(where+' [data-act="'+a+'"]:visible').first.click()
   ck()
  assert 'Connexion en attente' in p.locator('body').inner_text()
  ck();click('account','header');assert not p.locator('input').count()
  click('close','dialog');assert not p.locator('[data-act=signup]').count()
  click('agencies','main');click('home','header')
  click('code');click('close','dialog')
  click('countries');click('guide','dialog');click('agencies','dialog')
  assert 'Trouver une agence' in p.locator('h1').inner_text()
  click('home','header');click('assistant','main')
  click('ask','main')
  assert 'autorisation' in p.locator('.bubbles').inner_text()
  p.fill('input[name=question]','Où trouver une agence ?')
  p.keyboard.press('Enter');click('agencies','main')
  click('home','header')
  assert not urls and not errors,(urls,errors)
  assert not p.evaluate('localStorage.length')
  print('OK navigation, accès fermé, aide, annuaire, adaptation, zéro sortie',w)
  ctx.close()
 browser.close()
