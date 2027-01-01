"""Portail R4 et commerce en navigateur. Deux Wasm, aucune requête externe."""
import json
import os
import subprocess
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
URL = 'http://127.0.0.1:4381/'
HTML = subprocess.check_output(['node', HERE / 'page.mjs'])
assert b"connect-src 'none'" in HTML


def scenario(browser, width):
    bank = subprocess.Popen(['node', HERE / 'banc.cjs'], stdin=subprocess.PIPE,
                            stdout=subprocess.PIPE, text=True)
    errors, calls, pages, ids = [], [], {}, {}
    ctx = browser.new_context(offline=True, service_workers='block',
                              viewport={'width': width, 'height': 860})

    def route(r):
        if r.request.url == URL and r.request.resource_type == 'document':
            return r.fulfill(body=HTML, content_type='text/html')
        errors.append(r.request.url)
        r.abort()

    def send(data):
        bank.stdin.write(json.dumps(data) + '\n')
        bank.stdin.flush()
        res = json.loads(bank.stdout.readline())
        if 'error' in res:
            errors.append(res['error'])
        return res

    reserve_keys, observations = [], []

    def call(line):
        data = json.loads(line)
        calls.append((data['service'], data['method'], data['principal']))
        result=send(data)
        if data['method']=='hello' and data['principal']==ids.get('client') and 'ok' in result.get('ok',{}):
            expiry=int(result['ok']['ok']['validUntil']['$n'])//1000000
            observations.append((expiry,expiry-int(result['serviceTime']['$n'])//1000000))
        if data['method']=='reserve':
            reserve_keys.append(data['args'][0])
            if width==320 and len(reserve_keys)==1:
                assert 'ok' in result['ok']
                return json.dumps({'error':'Réponse perdue après enregistrement'})
        return json.dumps(result)

    def ready(p):
        p.wait_for_selector("body:not([aria-busy]) #commerce:not([aria-busy])", state="attached")
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width, p.locator('body').inner_text()[:300])

    def click(p, selector):
        p.locator(selector).first.click()
        ready(p)

    def tab(p, name):
        click(p, f'[data-view="{name}"]')

    def act(p, name):
        click(p, f'[data-resa="{name}"]')

    def submit(p, name, field, value):
        group = f'details[data-resa="{name}"]'
        click(p, group+' summary')
        p.fill(group+' [name='+field+']', value)
        click(p, group+' button[type=submit]')

    def pdf(p, name):
        with p.expect_download() as download:
            act(p, name)
        data = download.value.path().read_bytes()
        assert data.startswith(b'%PDF-') and b'%%EOF' in data[-30:]

    def document(p):
        return p.locator('#content19').inner_text()

    ctx.route('**/*', route)
    try:
        for role in ('owner', 'chief', 'other', 'client'):
            p = pages[role] = ctx.new_page()
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.set_default_timeout(5000)
            p.expose_function('localCall19', call)
            p.goto(URL)
            ids[role] = p.locator('#public19').inner_text()
        assert len(set(ids.values())) == 4
        fixture = send(dict(init=True, **ids))['ok']
        client, chief, other, owner = (pages[n] for n in ['client', 'chief', 'other', 'owner'])
        for p in [client, chief, other, owner]:
            click(p, '#startPortal')
            click(p, 'header [data-act=account]')
            if p==client and width==390:
                click(p,'#panel [data-act=signup]')
                p.fill('#panel [name=end]','123')
                click(p,'#panel #submit')
                for f in ('pin','again'):
                    p.fill('#panel [name='+f+']','183407')
                click(p,'#panel #submit')
                device=next(u for _,m,u in calls if m=='declarePhone')
                assert device!=ids['client']
                ids['client']=device
            else:
                click(p, '#panel [data-act=ii]')
                if p == client:
                    click(p, '[data-act=register]')
                    click(p, '#panel #submit')
            click(p, '#open19')
            assert 'Séjour Essai' in document(p)
        assert not client.locator('[data-view=ventes],[data-view=admin]').count()
        assert not owner.locator('[data-view=ventes]').count()
        print(width, 'Inscription et identité commune, catalogue des quatre sessions', flush=True)
        title='Séjour Essai'
        if width==390:
            title='Omra du portail'
            tab(chief,'gestion')
            click(chief,'#content19 button:text-is("Créer une offre")')
            chief.fill('#offerForm [name=title]',title)
            chief.select_option('#offerForm [name=rubric]','lodging')
            chief.fill('#offerForm [name=departure]','2027-03-01')
            chief.fill('#offerForm [name=return]','2027-03-15')
            chief.select_option('#offerForm [name=makkah]','1')
            chief.fill('#offerForm [name=optionLabel]','La Mecque')
            chief.fill('#offerForm [name=priceXaf]','200000')
            click(chief,'#offerForm [type=submit]')
            card='#content19 article:has-text("'+title+'")'
            chief.fill(card+' [name=places]','10')
            click(chief,card+' .placesForm [type=submit]')
            click(chief,card+' button:text-is("Publier")')
            tab(client,'catalogue')
            assert title in document(client)
            print(width, 'Inscription sur appareil et publication depuis le portail', flush=True)
        click(client, '#content19 article:has-text("'+title+'") button')
        click(client, '#content19 button:text-is("Réserver")')
        client.fill('#bookForm [name=name0]', 'Client Fictif')
        client.select_option('#bookForm [name=gender0]', 'man')
        client.fill('#bookForm [name=contact]', '+23600000123')
        click(client, '#bookForm button[type=submit]')
        if width==320:
            assert client.locator('[data-resa=open]').count()==1
            act(client, 'retry')
            assert len(reserve_keys)==2 and len(set(reserve_keys))==1
        code = client.locator('#reservationCode').inner_text()
        if 'FIN_MS' in os.environ:
            # Viser la dernière seconde du vrai cache de Commerce. Retarder la
            # réponse du dossier, sans modifier l'heure ni les réponses des Wasm.
            target=int(os.environ['FIN_MS'])
            assert 0<target<1000
            expiry=observations[-1][0]
            client.evaluate('''() => {
              const call=window.localCall19;
              window.localCall19=async payload=>{
                const result=await call(payload);
                if(JSON.parse(payload).method==='myReservation'){
                  window.localCall19=call;
                  await new Promise(resolve=>setTimeout(resolve,1100));
                }
                return result;
              };
            }''')
            client.wait_for_timeout(max(0,expiry-time.time_ns()//1000000-target))
            first=len(observations)
            start=len(calls)
            act(client,'refresh')
            samples=observations[first:]
            assert samples and samples[0][0]==expiry and 0<samples[0][1]<1000, samples
            assert samples[-1][0]>expiry and code in document(client), samples
            reads=[m for _,m,u in calls[start:] if u==ids['client']]
            assert reads.count('myReservation')==1 and reads.count('hello')>=2, reads
            print(width, 'Relecture à',samples[0][1],'ms de la fin du cache, dossier relu une fois',flush=True)
        pdf(client, 'bon')
        submit(client, 'declare', 'ref', 'ESSAI-19')
        assert 'ESSAI-19' in document(client)
        click(client, '[data-resa=attach] summary')
        client.set_input_files('[name=photo]', {'name':'test.png','mimeType':'image/png',
                                               'buffer':client.locator('#reservationCode').screenshot()})
        client.wait_for_selector('[data-preview] img')
        click(client, '[data-resa=attach] [type=submit]')
        assert client.locator('[data-resa=proof]').count()
        print(width, 'Réservation, bon PDF, déclaration et preuve', flush=True)
        tab(other,'ventes')
        assert code not in document(other) and 'Client Fictif' not in document(other)
        tab(chief, 'ventes')
        act(chief, 'open')
        act(chief, 'proof')
        chief.wait_for_selector('#photoProof img')
        submit(chief, 'sell', 'paid', '100000')
        act(client, 'refresh')
        pdf(client, 'confirmation')
        assert not client.locator('[data-resa=remove],[data-resa=attach]').count()
        submit(chief, 'cancel', 'reason', 'Retour essai')
        act(client, 'refresh')
        assert 'Retour essai' in document(client)
        submit(client, 'claim', 'reason', 'Confidentiel 19')
        act(chief, 'refresh')
        assert 'Confidentiel 19' not in document(chief) and 'Réclamation ouverte' in document(chief)
        tab(owner, 'reclamations')
        act(owner,'open')
        assert 'Confidentiel 19' in document(owner)
        act(owner,'proof')
        owner.wait_for_selector('#photoProof img')
        tab(other,'verifier')
        other.fill('#checkForm [name=code]',code)
        click(other,'#checkForm [type=submit]')
        assert 'annul' in document(other).lower() and 'Client Fictif' not in document(other)
        print(width, 'Vente, confirmation PDF, annulation, réclamation, confidentialité et vérification', flush=True)
        agency = fixture['agency']
        def registry(method, *args):
            return send(dict(service='registry',method=method,principal=ids['owner'],args=args))['ok']['ok']
        registry('suspendChief',agency,registry('agency',agency)['version'])
        tab(chief,'catalogue')
        assert not chief.locator('[data-view=ventes],[data-view=gestion]').count()
        assert 'Client Fictif' not in document(chief)
        # Une lecture en vol ne doit rien réafficher après le verrouillage.
        client.evaluate('''() => {
          const transport=window.localCall19;
          window.localCall19=async payload=>{
            const reply=await transport(payload);
            if(JSON.parse(payload).method==='myReservation')
              await new Promise(resolve=>{window.deliverLate=resolve;});
            return reply;
          };
        }''')
        client.locator('[data-resa=refresh]').click()
        for _ in range(100):
            if client.evaluate('typeof window.deliverLate==="function"'):
                break
            client.wait_for_timeout(40)
        assert client.evaluate('typeof window.deliverLate==="function"')
        click(client,'#lock19')
        client.evaluate('window.deliverLate()')
        assert client.locator('#commerce').is_hidden() and not document(client)
        click(client,'#open19')
        assert not client.locator('[data-view=dossiers]').count()
        signup='declarePhone' if width==390 else 'register'
        assert [(m,u) for _,m,u in calls if m in (signup,'reserve')] == [(signup,ids['client'])]+[('reserve',ids['client'])]*len(reserve_keys)
        if width==390:
            click(client,'#back19')
            click(client,'header [data-act=account]')
            click(client,'[data-act=unlock]')
            client.fill('#panel [name=pin]','183407')
            click(client,'#panel #submit')
            click(client,'#open19')
            tab(client,'dossiers')
            assert code in document(client)
        assert not errors, errors
        print(width,'Retrait, verrouillage, aucune fuite ni requête HTTP',flush=True)
    except Exception:
        print('Erreurs',errors[:4], 'Appels', [c[1] for c in calls[-10:]])
        for role,p in pages.items():
            print(role,p.locator('body').inner_text()[:510])
        raise
    finally:
        ctx.close()
        bank.stdin.close()
        bank.wait(timeout=5)


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        try:
            for w in os.environ.get('WIDTHS','390 320 820 1366').split():
                scenario(browser,int(w))
        finally:
            browser.close()
