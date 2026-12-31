"""Parcours réservations fictives. Playwright et Chromium, sans réseau ni serveur."""
import base64
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": 390, "height": 844}, offline=True)
    errors, network, passed = [], [], []
    page = context.new_page()
    page.set_default_timeout(3000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: network.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    page.goto(Path(__file__).with_name("index.html").resolve().as_uri())
    get, js = page.locator, page.evaluate

    def check(name, ok):
        assert ok, (name, errors, get("body").inner_text()[-350:])
        passed.append(name)
        print("OK", name)

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    def role(name):
        get("#role").select_option(name)

    def fit(width):
        page.set_viewport_size({"width": width, "height": 800})
        return js("""[document.documentElement,...document.querySelectorAll('dialog[open],dialog[open] form')].every(e=>e.scrollWidth<=e.clientWidth+1)""")

    def start(offer=1, count=1):
        get(f'[data-book="start"][data-id="{offer}"]').click()
        if get("#joinLab").count():
            click("Continuer comme pèlerin inscrit")
        get("#party").select_option(str(count))
        for i in range(count):
            get(f'[name="name{i}"]').fill("Test <exemple>" if i==0 else "مسافر تجريبي")
            get(f'[name="gender{i}"]').select_option("Homme" if i==0 else "Femme")
        get('[name="contact"]').fill("000-FAUX")
        get('[name="note"]').fill("Essai du groupe privé")

    def confirm():
        click("Confirmer la demande")
        return get("#bookingDetail .code").inner_text()

    def open_row(code):
        get(f'[data-book="detail"][data-code="{code}"]').click()

    def sell(amount):
        get('[data-book=sell]').click()
        get('[name=paid]').fill(str(amount))
        click("Confirmer « Vendu »")

    def cancel():
        click("Annuler la réservation")
        get('[name=reason]').fill("Changement fictif")
        click("Confirmer l’annulation")

    def pdf(button):
        with page.expect_download() as event:
            click(button)
        data = event.value.path().read_bytes()
        xref = int(data.split(b"startxref\n")[-1].splitlines()[0])
        assert data.startswith(b"%PDF-1.4") and data[xref:].startswith(b"xref\n") and data.endswith(b"%%EOF\n")
        for i, offset in enumerate(re.findall(rb"(\d{10}) 00000 n ", data), 1):
            assert data[int(offset):].startswith(f"{i} 0 obj\n".encode())
        return data

    start(1, 2)
    check("Entrée visiteur puis inscription simulée dans le parcours", get("#role").input_value()=="member")
    get('[name=couples]').fill("1")
    check("Tarif groupe", "3400000" in "".join(get("#quote").inner_text().split()))
    for w in (320, 360, 390, 768, 1280):
        check(f"Formulaire {w} px", fit(w))
    fit(390)
    code = confirm()
    check("Code, demande sans débit, saisie protégée", re.fullmatch(r"LBK-[A-Z2-9]{12}",code) and
          js("offer(1).places")=={"1":10,"2":3} and get("#bookingDetail exemple").count()==0)
    check("Bon seul avant vente", get("[data-book=confirmation]").count()==0)
    before = pdf("Bon de réservation · PDF")
    check("Structure et index du bon PDF", before.count(b"/Type /Page ")>=1)
    click("J’ai payé")
    get('[name=ref]').fill("REF-ESSAI")
    image = js("""() => {const c=document.createElement("canvas");c.width=2000;c.height=1200;
                  c.getContext("2d").fillText("FACTICE",10,20);return c.toDataURL().split(",")[1]}""")
    get("#receipt").set_input_files({"name":"essai.png","mimeType":"image/png","buffer":base64.b64decode(image)})
    get("#preview img").wait_for()
    check("Aperçu réduit, format mobile", fit(320) and js("document.querySelector('#preview img').naturalWidth<=1440"))
    click("Enregistrer la déclaration")
    check("Photo compressée unique, toujours réservé sans débit",
          js("""bookingLab.rows[0].status==='reserved'&&offer(1).places[2]===3&&
            atob(bookingLab.rows[0].proof.split(',')[1]).length<=bookingLab.maxPhoto"""))
    click("Retirer la photo")
    click("Confirmer le retrait")
    check("Photo retirée sans perte de déclaration", js("!bookingLab.rows[0].proof&&!!bookingLab.rows[0].declaredPaidAt"))
    click("Référence et preuve")
    get("#receipt").set_input_files({"name":"essai.png","mimeType":"image/png","buffer":base64.b64decode(image)})
    get("#preview img").wait_for()
    click("Enregistrer la déclaration")
    click("Fermer")
    role("travel")
    click("Réservations")
    check("Labbayk Travel sans accès aux dossiers d’Horizon", get(".ticket").count()==0 and not js("mayRead(bookingLab.rows[0])")
          and "REF-ESSAI" not in page.content().split("<script>")[0])
    role("agency")
    click("Réservations")
    click("Moyens de paiement")
    get('[name=methods]').fill("Après changement")
    click("Enregistrer les modalités")
    check("Moyens de paiement de sa seule agence", js('bookingLab.payment[1]==="Après changement"&&bookingLab.payment[2]!=="Après changement"'))
    get("#bookingState").select_option("reserved")
    get("#bookingOffer").select_option("1")
    open_row(code)
    check("Vendeur concerné, preuve, contact et référence", "000-FAUX" in get("#bookingDetail").inner_text()
          and "REF-ESSAI" in get("#bookingDetail").inner_text() and get(".proof").count()==1)
    js("offer(1).options[0].rates[0].amounts[0]+=500")
    sell(3400000)
    check("Vendu, deux hôtels débités et prix et modalités figés", js("""offer(1).places[1]===8&&offer(1).places[2]===1&&
          bookingLab.rows[0].totalXaf===3400000&&!bookingLab.rows[0].paymentInfo.includes("Après")"""))
    check("Deuxième vente refusée", js("!!changeBooking(bookingLab.rows[0],4,'sell',{paid:3400000})&&offer(1).places[2]===1"))
    click("Fermer")
    role("member")
    click("Mes réservations")
    open_row(code)
    after = pdf("Confirmation de réservation · PDF")
    check("Deux PDF distincts disponibles après vente", after!=before and pdf("Bon de réservation · PDF")==before)
    for w in (320, 390, 768, 1280):
        check(f"Dossier {w} px", fit(w))
    click("Fermer")
    role("visitor")
    click("Vérifier")
    get('[name=code]').fill(code.lower())
    click("Vérifier le numéro")
    result=get("#view").inner_text()
    check("Vérification publique minimale", "Vendu" in result and "Horizon" in result and "2 voyageurs" in result
          and all(key not in result for key in ("Test","000-FAUX","FCFA","REF-ESSAI","privé de","مسافر"))
          and get("img").count()==0)
    role("member")
    click("Mes réservations")
    open_row(code)
    cancel()
    check("Annulation pèlerin, une seule restitution", js("""!!changeBooking(bookingLab.rows[0],6,'cancel',{reason:'bis'})
          &&offer(1).places[1]===10&&offer(1).places[2]===3"""))
    check("PDF actualisé après annulation", pdf("Confirmation de réservation · PDF")!=after)
    click("Fermer")

    page.reload()
    role("member")
    start()
    js("offer(1).version=2n")
    click("Confirmer la demande")
    check("Offre modifiée pendant la saisie, nouvelle lecture exigée", "a changé" in get("#reservationMessage").inner_text()
          and js("bookingLab.rows.length===0"))
    click("Fermer")
    page.reload()
    role("member")
    start(1, 4)
    click("Confirmer la demande")
    check("Groupe trop grand, offre encore disponible", "reste 3" in get("#reservationMessage").inner_text()
          and js("bookingLab.rows.length===0&&!isFull(offer(1))"))
    click("Fermer")
    js("offer(1).places[2]=1")
    for i in range(2):
        start()
        code=confirm()
        if i==0:
            first=code
        else:
            second=code
            click("J’ai payé")
            click("Enregistrer la déclaration")
        click("Fermer")
        click("Catalogue")
    check("Deux demandes pour la dernière place, déclaration sans image", js("""bookingLab.rows.length===2&&
          !!bookingLab.rows[0].declaredPaidAt&&!bookingLab.rows[0].proof&&offer(1).places[2]===1"""))
    role("agency")
    click("Réservations")
    open_row(first)
    sell(1000)
    check("Acompte insuffisant pour un seul voyageur", "inférieur" in get("#reservationMessage").inner_text() and js("offer(1).places[2]===1"))
    get('[name=paid]').fill("300000")
    click("Confirmer « Vendu »")
    check("Vente sans déclaration", js("isFull(offer(1))&&offer(1).places[1]===9"))
    click("Fermer")
    open_row(second)
    sell(1700000)
    check("Échec sans débit partiel", "Places insuffisantes" in get("#reservationMessage").inner_text()
          and js("offer(1).places[1]===9&&bookingLab.rows[0].status==='reserved'"))
    click("Fermer")
    role("member")
    click("Mes réservations")
    open_row(second)
    check("Alerte privée au pèlerin", "rembourse directement" in get("#bookingDetail").inner_text())
    click("Fermer")
    role("agency")
    click("Réservations")
    open_row(second)
    cancel()
    check("Annulation par le vendeur sans crédit pour une simple demande", js("offer(1).places[1]===9&&offer(1).places[2]===0"))
    click("Fermer")
    page.reload()
    role("member")
    start(1,2)
    code=confirm()
    click("Fermer")
    role("agency")
    click("Réservations")
    open_row(code)
    get("[data-book=sell]").click()
    get('[name=paid]').fill("3400000")
    js("offer(1).places[2]=1")
    click("Confirmer « Vendu »")
    check("Stock réduit entre ouverture et confirmation de vente", js("offer(1).places[1]===10&&offer(1).places[2]===1&&bookingLab.rows[0].status==='reserved'"))
    js("offer(1).places[2]=3;agency(1).approved=false")
    click("Confirmer « Vendu »")
    check("Agrément retiré avant confirmation", "agrément" in get("#reservationMessage").inner_text())
    js("agency(1).approved=true;changeBooking(bookingLab.rows[0],1,'cancel',{reason:'Annulé entre-temps'})")
    click("Confirmer « Vendu »")
    check("Annulation avant confirmation, ancien formulaire refusé", "a changé" in get("#flash").inner_text()
          and js("bookingLab.rows[0].status==='cancelled'&&offer(1).places[1]===10&&offer(1).places[2]===3"))
    page.reload()
    role("member")
    start(2,2)
    get("#rate").select_option("1")
    code=confirm()
    check("Choix Omra et tarif par voyageur", js("bookingLab.rows[0].beds===4&&bookingLab.rows[0].totalXaf===1160000"))
    click("Fermer")
    for i in range(4):
        click("Catalogue")
        start(3)
        visa=confirm()
        click("Fermer")
    click("Catalogue")
    get('[data-book="start"][data-id="3"]').click()
    check("Sixième demande bloquée", "Plafond" in get("#flash").inner_text() and js("bookingLab.rows.length===5"))
    role("travel")
    click("Réservations")
    open_row(visa)
    sell(85000)
    check("Vente sans compteur, une demande ouverte en moins", js("bookingLab.rows[0].status==='sold'&&Object.keys(offer(3).places).length===0&&openCount(1n)===4"))
    click("Fermer")
    role("admin")
    click("Réglages")
    get("#openLimit").fill("6")
    get("#openLimit").press("Tab")
    check("Plafond réglable et aucun dossier privé pour le profil propriétaire", js("bookingLab.openLimit===6&&!mayRead(bookingLab.rows[0])"))
    role("member")
    start(3,10)
    for i in range(10):
        get(f'[name="name{i}"]').fill("W"*80)
    confirm()
    large=pdf("Bon de réservation · PDF")
    check("PDF paginé pour dix noms longs", large.count(b"/Type /Page ")>1)
    page.reload()
    check("Aucune conservation au rechargement", js("bookingLab.rows.length===0"))
    check("Aucune erreur JavaScript", not errors)
    check("Aucune requête HTTP", not network)
    print(len(passed), "contrôles réussis")
    browser.close()
