"""Écrans réels, registre Wasm 45B en mémoire et trois identités simulées. Aucun serveur HTTP."""
import os,subprocess,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from parcours_relation import parcours_relation
from parcours_relation_wasm import parcours_relation_wasm
here=Path(__file__).resolve().parent
cmd=['node',str(here/'parcours-45.cjs')]
html=subprocess.check_output(cmd+['--html'])
assert b"connect-src 'none'" in html
url='https://parcours.invalid/'
shots=os.environ.get('CAPTURES_45B')
def scenario(browser,width,height):
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    ctx=browser.new_context(offline=True,service_workers='block',viewport={'width':width,'height':height})
    errors=[]
    def route(r):
        if r.request.url==url and r.request.resource_type=='document':return r.fulfill(body=html,content_type='text/html')
        errors.append(r.request.url)
        r.abort()
    ctx.route('**/*',route)
    def send(data):
        proc.stdin.write(json.dumps(data)+'\n');proc.stdin.flush()
        return json.loads(proc.stdout.readline())
    def state():return send({'inspect':True})
    def ready(p):
        p.wait_for_selector('body:not([aria-busy])')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    def click(p,name,pre=''):
        ready(p)
        p.locator(pre+' [data-act="'+name+'"]:visible').first.click()
        ready(p)
    def enter(n):
        page=ctx.new_page();page.set_default_timeout(4000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script('window.testPerson='+str(n))
        page.expose_function('testCall',lambda req:send(dict(req,n=n if req['signed'] else 0)))
        page.goto(url)
        ready(page)
        assert not page.locator('[data-act=signup]').count()
        click(page,'account','header');click(page,'ii')
        return page
    def settings_geometry(p):
        # Provoquer la position à risque : chaque ligne alignée au bas du
        # conteneur défilant, au lieu de laisser Playwright choisir un centrage.
        # La barre doit être en dehors de ce conteneur, à toutes les tailles.
        old=p.locator('html').get_attribute('data-text-size')
        try:
            for size in ('normal','xl'):
                p.locator('html').evaluate('(el,size)=>el.dataset.textSize=size',size)
                rows=p.locator('main [data-act="cfg-edit"]')
                assert rows.count()>=10
                for i in range(rows.count()):
                    target=rows.nth(i)
                    target.evaluate("el=>el.scrollIntoView({block:'end',inline:'nearest',behavior:'instant'})")
                    result=target.evaluate("""el=>{
                        const r=el.getBoundingClientRect(), nav=document.querySelector('nav.bottom');
                        const b=nav.getBoundingClientRect(), mobile=getComputedStyle(nav).display!=='none';
                        return {name:el.dataset.v, top:r.top,bottom:r.bottom,navTop:mobile?b.top:innerHeight,
                          hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
                    }""")
                    assert result['top']>=-1 and result['bottom']<=result['navTop']+1 and result['hit'],(width,size,result)
                    target.click(trial=True)
        finally:
            p.locator('html').evaluate('(el,size)=>size===null?el.removeAttribute("data-text-size"):el.setAttribute("data-text-size",size)',old)
            p.locator('main').evaluate("el=>el.scrollIntoView({block:'start'})")
        print(width,'px • toutes les lignes propriétaire atteignables (100 % et 130 %, clics réels vérifiés ensuite).',flush=True)
    def toggle(on):
        admin.locator('[data-act="cfg-edit"][data-v="signup.free"]').click()
        ready(admin)
        assert ('fermeture est manuelle' if on else 'nouvelles agences') in admin.locator('#panel').inner_text()
        if on and shots and width==390:admin.screenshot(path=str(Path(shots)/'ouverture-simulee-390.png'))
        admin.click('#submit');ready(admin)
        assert ('Oui' if on else 'Non') in admin.locator('[data-act="cfg-edit"][data-v="signup.free"]').inner_text()
        assert state()['open']==int(on)
    try:
        admin=enter(2);chief=enter(3);other=enter(4)
        click(admin,'settings')
        assert 'Non' in admin.locator('[data-act="cfg-edit"][data-v="signup.free"]').inner_text()
        assert 'inscriptions sont fermées' in chief.locator('main').inner_text()
        assert state()['count']==0 and not state()['writes']
        settings_geometry(admin)
        toggle(True)
        # Un deuxième visiteur reste sur un formulaire périmé, sans valider.
        for p in (other,chief):
            click(p,'refresh','main');click(p,'register')
        chief.click('#submit');ready(chief)
        toggle(False)
        assert 'Compte nº' in chief.locator('main').inner_text()
        other.click('#submit');ready(other)
        assert 'inscriptions sont fermées' in other.locator('main').inner_text()
        s=state()
        assert s['open']==0 and s['count']==1 and s['chief'],s
        assert s['writes']==[[2,'setSetting',1],[3,'register',None],[2,'setSetting',0]],s
        assert s['events'][-3:]==['setting.signup.free','account.registered','setting.signup.free'],s
        # R4 en mémoire. L'ancien onglet de l'aide doit tenir compte de la fermeture.
        click(other,'lock','header')
        click(other,'assistant')
        assert other.locator('#askForm').is_visible()
        admin.locator('[data-act="cfg-edit"][data-v="assistant.visitor"]').click()
        ready(admin)
        assert 'Assistance IA pour les visiteurs' in admin.locator('#panel').inner_text()
        admin.click('#submit');ready(admin)
        click(other,'ask')
        assert not other.locator('#askForm,[data-act="assistant"]').count()
        click(other,'agencies')
        assert other.locator('#find').is_visible()
        click(chief,'assistant')
        assert chief.locator('#askForm').is_visible()
        click(chief,'lock','header')
        assert not chief.locator('#askForm,[data-act="assistant"]').count()
        assert state()['writes']==s['writes']+[[2,'setSetting',0]]
        # Fermeture de la visite avec les inscriptions libres déjà fermées.
        def browse(on):
            admin.locator('[data-act="cfg-edit"][data-v="public.browse"]').click()
            ready(admin)
            assert 'Visite libre des agences' in admin.locator('#panel').inner_text()
            admin.click('#submit');ready(admin)
            assert ('Oui' if on else 'Non') in admin.locator('[data-act="cfg-edit"][data-v="public.browse"]').inner_text()
        browse(False)
        click(other,'agencies')
        assert not other.locator('#find').count()
        assert 'inscriptions sont actuellement fermées' in other.locator('main').inner_text()
        assert 'Aucune agence active' not in other.locator('main').inner_text()
        # Un principal connecté sans compte n'obtient pas un droit de visite.
        click(other,'account','header');click(other,'ii');click(other,'agencies')
        assert 'Accès réservé aux comptes Labbayk' in other.locator('main').inner_text()
        assert not other.locator('#find').count()
        # Un compte véritable (fictif dans le Wasm) garde l'accès.
        click(chief,'account','header');click(chief,'ii');click(chief,'agencies')
        assert chief.locator('#find').is_visible()
        click(admin,'agencies');assert admin.locator('#find').is_visible()
        click(admin,'account','header');click(admin,'settings')
        toggle(True)
        click(other,'agencies')
        assert 'Inscrivez-vous pour consulter les agences' in other.locator('main').inner_text()
        assert not other.locator('#find').count()
        toggle(False)
        browse(True)
        click(other,'agencies')
        assert other.locator('#find').is_visible()
        assert 'Aucune agence active' in other.locator('main').inner_text()
        assert state()['count']==1
        assert not errors,errors
        print(width,'px • 3 sessions, Wasm 45B R4 : inscriptions, assistance, visite libre, identité non inscrite, compte, propriétaire, réouverture. Aucun réseau.')
    finally:
        ctx.close();proc.stdin.close();proc.wait(timeout=6)
        assert not proc.returncode
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True,args=['--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage'])
    print('Chromium',b.version,flush=True)
    for wh in ((390,844),(320,690),(820,1080),(1366,870)):scenario(b,*wh)
    parcours_relation(b)
    parcours_relation_wasm(b)
    b.close()
