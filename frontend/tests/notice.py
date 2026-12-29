import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
html=(root/'dist/index.html').as_uri()
shots=os.environ.get('CAPTURES_45B')
if shots: Path(shots).mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True,args=['--no-sandbox','--disable-gpu','--disable-background-networking'])
 for w,h in [(390,844),(820,1080),(1366,870),(320,690)]:
  ctx=b.new_context(offline=True,service_workers='block',viewport={'width':w,'height':h})
  traffic=[];errors=[]
  def route(r):
   if r.request.url.startswith('file:'):return r.continue_()
   traffic.append(r.request.url);r.abort()
  ctx.route('**/*',route);p=ctx.new_page();p.set_default_timeout(2700)
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
  p.goto(html);assert not p.locator('[data-act=signup]').count();p.evaluate('()=>document.fonts.ready')
  if shots and w in (390,820,1366):p.screenshot(path=str(Path(shots)/f'accueil-{w}.png'),full_page=True)
  def ck():
   p.wait_for_selector('#confidentialite[open]')
   assert p.locator('#privacyTitle').inner_text()=='Confidentialité'
   assert p.evaluate('document.activeElement.id') in ['confidentialite','privacyTitle'],p.evaluate('document.activeElement.outerHTML')[:300]
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert p.evaluate('confidentialite.scrollWidth<=confidentialite.clientWidth')
   assert 'Effacement' in p.locator('#confidentialite').inner_text()
  p.click('footer a[href="#confidentialite"]');ck()
  if shots and w in (390,820,1366):p.screenshot(path=str(Path(shots)/f'confidentialite-{w}.png'))
  p.locator('#confidentialite h3').last.scroll_into_view_if_needed()
  p.click('[data-privacy-close]');p.wait_for_selector('#confidentialite',state='detached')
  p.click('header [data-act=account]');p.click('#panel a[href="#confidentialite"]');ck()
  p.keyboard.press('Escape');p.wait_for_selector('#confidentialite',state='detached')
  assert p.locator('#panel[open]').count()==1
  p.click('#panel [data-act=close]')
  p.goto(html+'#confidentialite');ck()
  p.click('[data-privacy-close]');p.wait_for_selector('#confidentialite',state='detached')
  assert p.url==html,p.url
  p.goto('about:blank');p.goto(html+'#confidentialite');ck()
  assert not traffic and not errors,(traffic,errors)
  assert p.evaluate('localStorage.length')==0
  print(w,'OK • accès par le pied de page, depuis la connexion et par lien direct. Fermeture, largeur, zéro requête et aucun stockage localStorage.')
  ctx.close()
 b.close()
