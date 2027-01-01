"""Parcours 3a. Les deux services et le navigateur restent sur la boucle locale."""
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parents[1]
URL = 'http://127.0.0.1:4393/'
NOTE = 'Versement fictif Alpha'
PRIVATE = 'Note interne fictive'
ROOM = 'Jasmin 204'


def check(browser, width):
    ctx = browser.new_context(viewport={'width': width, 'height': 844},
                              service_workers='block', accept_downloads=True)
    errors, calls = [], []

    def local(route):
        request = route.request
        if not request.url.startswith(URL):
            errors.append(request.url)
            return route.abort()
        if request.method == 'POST':
            assert request.url == URL + 'local'
            calls.append(request.post_data_json['method'])
        route.continue_()

    ctx.route('**/*', local)
    p = ctx.new_page()
    p.set_default_timeout(12000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    result = p.locator('#result')
    message = p.locator('#message')

    def ready(expect_error=False):
        p.wait_for_selector('#role:enabled', state='attached')
        p.wait_for_selector('#result:not([aria-busy=true])', state='attached')
        assert not errors, errors
        if not expect_error:
            assert not p.locator('#message.error:visible').count(), message.inner_text()
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), result.inner_text()[:280]

    def button(label, scope=p):
        return scope.get_by_role('button', name=label, exact=True)

    def click(label, scope=p, expect_error=False):
        button(label, scope).click()
        ready(expect_error)

    def role(name):
        p.select_option('#role', name)
        ready()
        assert p.input_value('#role') == name

    def dossier(name, tab):
        role(name)
        click('Ouvrir le dossier')
        click(tab)

    def proof(code, valid):
        role('visite')
        click('Vérifier un reçu')
        result.locator('[name=receipt]').fill(code)
        click('Vérifier le reçu')
        actual = result.locator('#receiptResult').inner_text()
        assert actual.startswith(('Reçu valide' if valid else 'Reçu annulé')+' · '+code+' · '), actual
        for hidden in [NOTE, PRIVATE, 'LBK-', 'FCFA', 'Voyageur', 'Agence', ROOM]:
            assert hidden not in result.text_content(), hidden

    try:
        p.goto(URL)
        ready()
        assert p.input_value('#role') == 'client'
        click('Ouvrir le dossier')
        click('Hébergement')
        result.locator('[name=homme0]').select_option('0')
        result.locator('[name=femme0]').select_option('1')
        click('Enregistrer les couples')
        assert 'Voyageur 1 et Voyageuse 2' in result.inner_text()

        dossier('commercial', 'Versements')
        result.get_by_text('Noter un versement', exact=True).click()
        result.locator('[name=amountXaf]').fill('300001')
        result.locator('[name=paidOn]').fill('2027-01-01')
        result.locator('[name=method]').select_option('cash')
        result.locator('[name=note]').fill(NOTE)
        click('Enregistrer le versement', expect_error=True)
        assert 'dépasse' in message.inner_text() and 'addPayment' not in calls
        result.locator('[name=amountXaf]').fill('50000')
        click('Enregistrer le versement')
        article = result.locator('article').filter(has_text=NOTE)
        code = re.search(r'LBR-[A-Z0-9]{12}', article.inner_text()).group()
        assert calls.count('addPayment') == 1
        assert '250000' in ''.join(result.inner_text().split())
        print('Commercial, dépassement refusé puis versement unique', flush=True)

        dossier('chef', 'Pièces et étapes')
        result.locator('[name=state]:visible').first.select_option('validated')
        click('Enregistrer la pièce')
        result.locator('[name=done]').check()
        result.locator('[name=note]').fill(PRIVATE)
        click('Enregistrer l’étape')
        assert result.locator('[name=note]').input_value() == PRIVATE
        click('Hébergement')
        result.get_by_text('Ajouter une chambre', exact=True).click()
        result.locator('details[open] [name=name]').fill(ROOM)
        click('Créer la chambre')
        for traveler in ('0', '1'):
            result.locator('[name=traveler]').select_option(traveler)
            result.locator('[name=place]').select_option(index=1)
            click('Attribuer le lit')
        assert result.get_by_role('button', name=re.compile('^Libérer le lit')).count() == 2
        dossier('client', 'Hébergement')
        assert ROOM not in result.text_content()
        dossier('chef', 'Hébergement')
        click('Publier les chambres')
        dossier('client', 'Hébergement')
        assert result.locator('li').filter(has_text=ROOM).count() == 2
        assert not result.locator('[name=homme0],[name=femme0]').count()
        click('Pièces et étapes')
        assert 'Validée' in result.inner_text() and PRIVATE not in result.text_content()
        assert not result.locator('textarea').count()
        click('Versements')
        assert NOTE in result.inner_text() and not result.locator('form').count()
        print('Dossier du pèlerin, deux lits publiés et note interne absente', flush=True)

        click('Mes documents')
        for label in ('Télécharger le bon', 'Télécharger la confirmation'):
            with p.expect_download() as doc:
                button(label).click()
            assert doc.value.path().read_bytes().startswith(b'%PDF-')
            ready()
        assert code in result.inner_text()
        downloads = button('Télécharger le reçu')
        assert downloads.count() == 2
        files = []
        for index in range(2):
            with p.expect_download() as event:
                downloads.nth(index).click()
            doc = event.value
            files.append(doc.suggested_filename)
            data = doc.path().read_bytes()
            assert data.startswith(b'%PDF-') and data.rstrip().endswith(b'%%EOF')
            ready()
        assert len(set(files)) == 2 and 'Recu-'+code+'.pdf' in files
        proof(code, True)

        for user in ('autre', 'owner'):
            role(user)
            assert not button('Ouvrir le dossier').count()
            for hidden in [NOTE, PRIVATE, code, 'Voyageur 1', ROOM, 'LBK-']:
                assert hidden not in result.text_content(), (user, hidden)

        dossier('chef', 'Versements')
        article.get_by_text('Annuler ce versement', exact=True).click()
        article.locator('[name=reason]').fill('Doublon de test')
        click('Confirmer l’annulation', article)
        assert calls.count('reversePayment') == 1
        assert 'Doublon de test' in article.inner_text()
        assert '300000' in ''.join(result.inner_text().split())
        role('client')
        click('Mes documents')
        assert button('Télécharger le reçu').count() == 1
        proof(code, False)
        assert calls.count('verifyReceipt') == 2
        role('owner')
        click('Ajouter une pièce')
        result.locator('[name=docs-1]').fill('Pièce de test')
        click('Enregistrer le modèle')
        assert result.locator('[name=docs-1]').input_value() == 'Pièce de test'
        click('État du service')
        assert 'Chambres' in result.inner_text() and ROOM not in result.text_content()
        dossier('chef', 'Plan de l’offre')
        assert not result.locator('[name=docs-1]').count()
        click('Ajouter une étape')
        result.locator('[name=steps-1]').fill('Nouvelle étape')
        click('Enregistrer le plan')
        assert result.locator('[name=steps-1]').input_value() == 'Nouvelle étape'
        click('Tableau de bord')
        assert '300000' in ''.join(result.inner_text().split())
        assert 'Séjour Essai' in result.inner_text()
        role('autre')
        click('Tableau de bord')
        assert 'Séjour Essai' not in result.inner_text()
        assert '300000' not in ''.join(result.inner_text().split())
        assert not errors, errors
        print('Deux reçus PDF, confidentialité, annulation et vérification publique. ', width, 'px sans débordement.')
    except Exception:
        print('Écran', result.inner_text()[:350], 'Message', message.text_content(),
              'Appels', calls[-10:], 'Erreurs', errors, flush=True)
        raise
    finally:
        ctx.close()


if __name__ == '__main__':
    server = subprocess.Popen(['node', 'service.mjs', '4393'], cwd=HERE, text=True,
                              stdout=subprocess.PIPE)
    try:
        for line in server.stdout:
            if 'prêt' in line and URL.rstrip('/') in line:
                break
        else:
            raise RuntimeError('Le banc local n’a pas démarré.')
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
            try:
                check(browser, int(os.environ.get('LARGEUR', '390')))
            finally:
                browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()
