"""Playwright hors réseau. Depuis frontend, python3 commerce-local/tests/reprise.py."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = "https://reprise.invalid/"
SESSION = """
const s={principal:'test',ii:true};
window.envois=[]; window.controles=0;
export const enabled=true,session=()=>s,acquire=async()=>s,localId=()=>s.principal;
export function onChange(fn){window.verrouiller=fn}
export async function read(method){
  if(method==='myAccount')return {id:1n,keys:[{toText:()=>s.principal}]};
  if(method==='myAdmin')return false;
  if(method==='myMemberships')return [{name:'Agence test',agency:window.autre?2n:1n,role:{chief:null},
    active:!window.retrait,agencyState:{active:null},permissions:[{readOffers:null},{sell:null}]}];
  throw Error(method);
}
export async function commerce(_,method,seller,token,input){
  if(method==='hello'){
    controles++;
    if(window.pause)await new Promise(resolve=>window.suite=resolve);
    return {account:[1n],admin:false,browseOpen:true,
      validUntil:60001000000n,certifiedAt:1000000n};
  }
  if(method==='sellerSheet'){
    if('provider' in seller)throw Object.assign(Error(),{code:'notFound'});
    return {profile:{seller,name:'Agence test',rubrics:[{ticket:null},{lodging:null}]}};
  }
  if(method==='sellerHotels'&&!window.absent)return {anchor:0n,total:1n,items:[
    {id:3n,seller,active:true,city:{makkah:null},photos:0n,distanceM:[],gps:[],name:'Test',about:''}]};
  if(['publicOffers','sellerOffers','sellerHotels'].includes(method))return {items:[],total:0n,anchor:0n};
  if(method==='settings')return [{key:'options.max',value:5n}];
  if(method==='createHotel'||method==='createOffer'){
    envois.push([method,input.name??input.title]);
    if(window.incertain)throw Object.assign(Error('Réponse perdue'),{code:'unknown'});
    if(window.attente)await new Promise(resolve=>window.reponse=resolve);
    return {id:1n};
  }
  throw Error(method);
}
"""
html = (ROOT/'portail.html').read_text().replace('CSP_LOCALE', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:")
html = html.replace('<script>SCRIPT_LOCAL</script>', '<script type="module" src="/entree.js"></script>')
html = html.replace('STYLE_LOCAL', (ROOT/'commun.css').read_text()+(ROOT/'offres.css').read_text())
files = {p.name:p.read_text() for p in ROOT.glob('*.js')}
files.update({'session.js':SESSION, 'src/vault.js':'export const vault={};',
              'src/policy.js':(ROOT.parent/'src/policy.js').read_text()})
files['entree.js'] = files['entree.js'].replace("require('../src/app.js');", "")


def essai(browser, cas, largeur):
    erreurs = []
    page = browser.new_page(offline=True, service_workers='block', locale='fr-FR',
                            viewport={'width':largeur,'height':700}, has_touch=True, is_mobile=True)
    page.on('pageerror', lambda e: erreurs.append(str(e)))
    page.set_default_timeout(2500)

    def route(r):
        url = r.request.url
        if url == URL:
            return r.fulfill(body=html, content_type='text/html; charset=utf-8')
        if url.startswith(URL) and url[len(URL):] in files:
            return r.fulfill(body=files[url[len(URL):]], content_type='text/javascript; charset=utf-8')
        erreurs.append(url)
        r.abort()

    def clic(nom):
        page.get_by_role('button', name=nom, exact=True).click()

    page.route('**/*', route)
    page.goto(URL)
    clic('Ouvrir le portail')
    clic('Offres et réservations')
    clic('Offres · Agence test')
    offre = cas in ('offre','indisponible')
    if cas == 'modification':
        clic('Mes hôtels')
        clic('Modifier')
    else:
        clic('Créer une offre' if offre else 'Ajouter un hôtel')
    champ = page.locator('[name=title]' if offre else '#hotelForm [name=name]')
    champ.fill('Essai <A>')
    if offre:
        page.locator('[name=makkah]').select_option('3')
        page.locator('#addOption').click()
        page.locator('.addRate').last.click()
        page.locator('.offer-rate').last.locator('details summary').click()
        page.locator('[name=priceXaf]').last.fill('23000')
        page.locator('[name=optionLabel]').last.fill('Famille')
    else:
        page.locator('[name=city]').select_option('madinah')
    if cas == 'envoi':
        page.evaluate('window.attente=true')
        clic('Enregistrer')
        page.wait_for_function('!!window.reponse')
    if cas == 'incertain':
        page.evaluate('window.incertain=true')
        clic('Enregistrer')
        expect(page.locator('#notice19')).to_have_text('Réponse perdue')
        champ.fill('Ne pas reprendre')
    avant = page.evaluate('controles')
    page.evaluate("""()=>{
      Object.defineProperty(document,'hidden',{value:true, configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    assert page.locator('#content19').inner_html() == ''
    if cas == 'envoi':
        page.evaluate('reponse()')
    if cas == 'indisponible':
        page.evaluate('window.absent=true')
    if cas == 'agence':
        page.evaluate('window.autre=true')
    if cas == 'retrait':
        page.evaluate('window.retrait=true')
    if cas == 'verrouillage':
        page.evaluate('verrouiller()')
    if cas == 'fermeture':
        page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
    page.evaluate("""()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      window.pause=true;
    }""")
    assert page.evaluate('controles') == avant
    clic('Offres et réservations')
    page.wait_for_function('!!window.suite')
    assert champ.count() == 0
    if cas == 'tardif':
        page.evaluate('verrouiller()')
    page.evaluate('window.pause=false; suite()')
    if cas == 'incertain':
        expect(page.get_by_role('heading',name='Confirmation non reçue')).to_be_visible()
        assert champ.count() == 0
        assert 'Ne pas reprendre' not in page.locator('#content19').inner_text()
        assert not page.locator('#content19 input[type=checkbox]').is_checked()
    elif cas not in ('hôtel','offre'):
        page.wait_for_function("!document.querySelector('#commerce').hasAttribute('aria-busy')")
        assert champ.count() == 0
        assert 'Essai <A>' not in page.locator('#content19').inner_text()
    else:
        expect(champ).to_have_value('Essai <A>', timeout=2000)
        assert page.evaluate('envois') == []
        if offre:
            assert page.locator('[name=makkah]').first.input_value() == '3'
            assert page.locator('.offer-option').count() == 2
            assert page.locator('.offer-rate').count() == 3
            assert page.locator('[name=optionLabel]').last.input_value() == 'Famille'
            assert page.locator('[name=priceXaf]').last.input_value() == '23000'
            assert page.locator('.offer-rate').last.locator('details').evaluate('e=>e.open')
        else:
            assert page.locator('[name=city]').input_value() == 'madinah'
            clic('Enregistrer')
            clic('Ajouter un hôtel')
            expect(champ).to_have_value('')
    assert page.evaluate('envois') == ([['createHotel','Essai <A>']] if cas in ('hôtel','envoi','incertain') else [])
    assert page.evaluate('!localStorage.length && !sessionStorage.length')
    assert not erreurs, erreurs
    print(cas, largeur, 'OK', flush=True)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--disable-gpu'])
        for largeur in (320,390,820,1366):
            for cas in ('hôtel','offre','retrait','verrouillage','fermeture','envoi',
                        'agence','indisponible','modification','tardif','incertain'):
                essai(browser,cas,largeur)
        browser.close()
