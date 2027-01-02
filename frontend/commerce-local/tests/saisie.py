"""Depuis frontend, avec Playwright Python installé, exécuter node build.mjs
puis python3 commerce-local/tests/saisie.py (variable CHROMIUM facultative).
Horloge simulée et données fictives. Aucun serveur ni accès réseau.
"""
import os
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = 'https://simulation.invalid/'
HTML = subprocess.check_output(['node', Path(__file__).with_suffix('.mjs')])
assert b"connect-src 'none'" in HTML


def essai(browser, vue, cas, largeur=390):
    erreurs = []
    page = browser.new_page(offline=True, service_workers='block', locale='fr-FR',
                            viewport={'width': largeur, 'height': 680}, is_mobile=True, has_touch=True)
    page.set_default_timeout(3500)
    page.on('pageerror', lambda e: erreurs.append(str(e)))

    def route(r):
        if r.request.url == URL and r.request.resource_type == 'document':
            return r.fulfill(body=HTML, content_type='text/html; charset=utf-8')
        erreurs.append(r.request.url)
        r.abort()

    def clic(nom):
        page.get_by_role('button', name=nom, exact=True).click()

    def avance(ms):
        page.clock.run_for(int(page.evaluate('t=>debut+t-performance.now()', ms)))

    def saisie(texte, curseur):
        assert champ.is_visible()
        etat = page.evaluate('''()=>[document.activeElement===cible, cible.value,
                                cible.selectionStart, cible.selectionEnd, scrollY]''')
        assert etat == [True, texte, curseur, curseur, position], etat

    try:
        page.route('**/*', route)
        origine = datetime(2027, 1, 2, tzinfo=timezone.utc)
        page.clock.install(time=origine)
        page.clock.pause_at(origine + timedelta(seconds=1))
        page.goto(URL)
        clic('Ouvrir le portail')
        clic('Offres et réservations')
        numero = vue == 'numéro'
        clic('Vérifier un numéro' if numero else 'Offres · Agence test')
        if vue != 'liste':
            hotel = vue == 'hôtel'
            texte = 'LBK-0123456789AB' if numero else 'Essai fictif'
            if numero:
                champ = page.locator('#checkForm [name=code]')
                champ.fill(texte)
                clic('Vérifier le numéro')
                assert 'Réservé' in page.locator('#checkResult').inner_text()
            else:
                clic('Ajouter un hôtel' if hotel else 'Créer une offre')
                if not hotel:
                    page.locator('[name=priceXaf]').fill('10000')
                champ = page.locator('#hotelForm [name=name]' if hotel else '#offerForm [name=title]')
                champ.fill(texte)
            champ.evaluate('''el=>{window.cible=el;el.focus();el.setSelectionRange(5,5);
                              el.scrollIntoView({block:'center'})}''')
            position = page.evaluate('scrollY')
            assert (numero or position > 0) and champ.evaluate('el=>el.form.checkValidity()')
            saisie(texte, 5)
        avance(55500)
        page.evaluate('appels.length=0')
        if cas == 'délai':
            page.evaluate('window.delai=11000')
        if cas == 'échec':
            page.evaluate('window.echec=true')
        if cas == 'retrait':
            page.evaluate('window.retrait=true')
        avance(60500)
        assert page.evaluate('appels') == ['hello']
        if vue == 'liste':
            assert page.locator('#content19').is_hidden()
            avance(63800)
            assert page.get_by_role('button', name='Ajouter un hôtel').is_visible()
        else:
            saisie(texte, 5)
            assert page.locator('#commerce[data-draft-check] #nav19 [role=status]').is_visible()
            assert page.locator('#who19').is_hidden()
            assert not page.locator('#content19 :is(button,select):enabled').count()
            assert page.locator('#checkResult' if numero else '.offers-view>h2').is_hidden()
            page.keyboard.insert_text(' ABC')
            texte = texte[:5] + ' ABC' + texte[5:]
            page.keyboard.press('Enter')
            page.evaluate('''() => {
                cible.form.requestSubmit();
                cible.form.querySelector('button[type=submit]').click();
                document.querySelector('[data-view=catalogue]').click();
            }''')
            avance(63200)
            saisie(texte, 9)
            assert page.evaluate('appels') == ['hello']
            if cas == 'fermeture':
                page.evaluate('fermer()')
                assert not champ.count()
            if cas == 'délai':
                avance(70200)
                assert not champ.count()
            avance(71500 if cas == 'délai' else 63800)
            assert page.evaluate('envois') == []
            if cas == 'succès':
                saisie(texte, 9)
                assert page.locator('#who19').is_visible()
                assert page.locator('#content19 button[type=submit]').is_enabled()
                assert page.evaluate('appels') == ['hello', 'myAccount', 'myAdmin', 'myMemberships', 'sellerSheet']
                if vue == 'offre':
                    # Un formulaire long peut traverser plusieurs échéances.
                    avance(115500)
                    page.evaluate('appels.length=0')
                    avance(120500)
                    saisie(texte, 9)
                    page.keyboard.insert_text(' 2')
                    texte = texte[:9] + ' 2' + texte[9:]
                    page.evaluate('document.querySelector("#addOption").click()')
                    assert page.locator('.offer-option').count() == 1
                    assert page.evaluate('appels') == ['hello']
                    avance(123800)
                    saisie(texte, 11)
                    assert page.evaluate('envois') == []
                    assert page.locator('#addOption').is_enabled()
                if not numero:
                    clic('Enregistrer' if hotel else 'Enregistrer le brouillon')
                    assert page.evaluate('envois') == [['createHotel' if hotel else 'createOffer', texte]]
            else:
                assert not champ.count()
                if cas != 'retrait':
                    assert page.evaluate('appels') == ['hello']
        assert not erreurs, erreurs
        print(vue, cas, largeur, 'OK', flush=True)
    finally:
        page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        try:
            for vue in ('hôtel', 'offre'):
                for largeur in (320, 390, 820, 1280):
                    essai(chromium, vue, 'succès', largeur)
            for cas in ('échec', 'retrait', 'fermeture', 'délai'):
                essai(chromium, 'hôtel', cas)
            essai(chromium, 'liste', 'succès')
            essai(chromium, 'numéro', 'succès')
        finally:
            chromium.close()
