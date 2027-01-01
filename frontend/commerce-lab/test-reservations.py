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

    def attach(png):
        get("#receipt").set_input_files({"name":"essai.png","mimeType":"image/png","buffer":base64.b64decode(png)})
        get("#preview img").wait_for()

    def pdf(button):
        with page.expect_download() as event:
            click(button)
        data = event.value.path().read_bytes()
        xref = int(data.split(b"startxref\n")[-1].splitlines()[0])
        assert data.startswith(b"%PDF-1.4") and data[xref:].startswith(b"xref\n") and data.endswith(b"%%EOF\n")
        for i, offset in enumerate(re.findall(rb"(\d{10}) 00000 n ", data), 1):
            assert data[int(offset):].startswith(f"{i} 0 obj\n".encode())
        return data

    # Motoko compte des points de code Unicode, y compris hors du plan de base.
    start(1, 2)
    samples = [("name1", 80), ("contact", 40), ("note", 500)]
    for field, limit in samples:
        control = get(f'[name="{field}"]')
        value = "𐍈" * limit
        control.fill(value)
        check(f"{field} conserve {limit} signes de quatre octets", control.input_value() == value)
        control.fill(value + "ع")
        check(f"{field} refuse le dépassement sans créer de dossier",
              not control.evaluate("el => el.checkValidity()") and
              js("!!createBooking(document.querySelector('#bookForm')).error && !bookingLab.rows.length && !bookingLab.keys.size"))
        control.fill(value)
    confirm()
    check("Les trois valeurs corrigées sont enregistrées intégralement", js("""() => {
        const b = bookingLab.rows[0];
        return b.travelers[1].name === "𐍈".repeat(80) && b.contact === "𐍈".repeat(40) && b.note === "𐍈".repeat(500);
    }"""))
    page.reload()

    start(1, 2)
    check("Entrée visiteur puis inscription simulée dans le parcours", get("#role").input_value()=="member")
    get('[name=couples]').fill("1")
    check("Tarif groupe", "3400000" in "".join(get("#quote").inner_text().split()))
    for w in (320, 360, 390, 768, 1280):
        check(f"Formulaire {w} px", fit(w))
    fit(390)
    js("window.savedForm=document.getElementById('bookForm')")
    # Le catalogue reste frais, seule la dernière réponse individuelle est périmée.
    js("""window.normalHello=helloReply;
          helloReply=()=>({ok:{account:[1n],admin:false,browseOpen:true,validUntil:nowNs()}})""")
    click("Confirmer la demande")
    check("Compte expiré, ni création ni clé", get("#bookForm").count()==1 and
          js("bookingLab.rows.length===0 && bookingLab.keys.size===0"))
    js("helloReply=window.normalHello")
    code = confirm()
    js("helloReply=()=>({err:variant('registry')})")
    check("Registre indisponible, rejeu refusé sans doublon",
          js("!!createBooking(savedForm).error && bookingLab.rows.length===1 && bookingLab.keys.size===1"))
    js("helloReply=window.normalHello")
    check("Même clé et saisie identique, un seul dossier", js("createBooking(savedForm).booking===bookingLab.rows[0]&&bookingLab.rows.length===1"))
    check("Même clé, contenu différent refusé", js("savedForm.elements.contact.value='Autre';!!createBooking(savedForm).error&&bookingLab.rows.length===1"))
    check("Code, demande sans débit, saisie protégée", re.fullmatch(r"LBK-[A-Z2-9]{12}",code) and
          js("offer(1).places")=={"1":10,"2":3} and get("#bookingDetail exemple").count()==0)
    check("Bon seul avant vente", get("[data-book=confirmation]").count()==0)
    before = pdf("Bon de réservation · PDF")
    check("Structure et index du bon PDF", before.count(b"/Type /Page ")>=1)
    check("Acompte du groupe figé", js("bookingLab.rows[0].depositTotalXaf===600000") and "600000" in "".join(get("#bookingDetail").inner_text().split()))
    click("J’ai payé")
    get('[name=ref]').fill("REF-ESSAI")
    image = js("""() => {const c=document.createElement("canvas");c.width=2000;c.height=1200;
                  c.getContext("2d").fillText("FACTICE",10,20);return c.toDataURL().split(",")[1]}""")
    attach(image)
    check("Aperçu réduit, format mobile", fit(320) and js("document.querySelector('#preview img').naturalWidth<=1440"))
    click("Enregistrer la déclaration")
    check("Photo compressée unique, toujours réservé sans débit",
          js("""bookingLab.rows[0].status==='reserved'&&offer(1).places[2]===3&&
            atob(bookingLab.rows[0].proof.split(',')[1]).length<=bookingLab.maxPhoto"""))
    click("Retirer la photo")
    click("Confirmer le retrait")
    check("Photo retirée sans perte de déclaration", js("!bookingLab.rows[0].proof&&!!bookingLab.rows[0].declaredPaidAt"))
    click("Référence et preuve")
    attach(image)
    click("Enregistrer la déclaration")
    click("Fermer")

    # Parcours du propriétaire sur une demande fictive avec preuve.
    role("admin")
    click("Réclamations")
    check("Sans réclamation, aucune lecture de dossier ni de preuve",
          get("[data-book=review]").count()==0 and js("!readClaim(bookingLab.rows[0].code,false)&&!readClaim(bookingLab.rows[0].code,true)"))
    role("member")
    click("Mes réservations")
    open_row(code)
    click("Ouvrir une réclamation")
    check("Avant ouverture, avertissement sur la photo déjà jointe",
          "ni remplacer ni retirer" in get("#changeBooking").inner_text())
    get('[name=reason]').fill("    ")
    click("Envoyer la réclamation")
    check("Réclamation vide refusée", js("!bookingLab.rows[0].claim"))
    get('[name=reason]').fill("PRIVE-X <i>exemple</i>")
    click("Envoyer la réclamation")
    check("Réclamation du titulaire uniquement, sans changement de places",
          "PRIVE-X" in get("#bookingDetail").inner_text() and not get("#bookingDetail i").count()
          and js("offer(1).places[2]===3&&!!changeBooking(bookingLab.rows[0],bookingLab.rows[0].version,'claim',{reason:'bis'})"))
    check("Photo présente à l’ouverture, seule la référence reste modifiable",
          not get("[data-book=remove]").count() and "Modifier la référence" in get("#bookingDetail").inner_text())
    click("Modifier la référence")
    check("Sélecteur de remplacement absent après ouverture", not get("#receipt, #preview").count())
    click("Retour au dossier")
    click("Fermer")
    role("admin")
    click("Réclamations")
    check("Liste minimale avec trace", get("[data-book=review]").count()==1 and
          all(t not in get("#view").inner_text() for t in ("PRIVE-X","000-FAUX","REF-ESSAI"))
          and js("bookingLab.audit.at(-1).kind==='Liste des réclamations'"))
    click("Consulter la réclamation")
    check("Dossier autorisé après ouverture, photo non chargée",
          all(x in get("#dialogBody").inner_text() for x in ("000-FAUX","PRIVE-X"))
          and not get("#dialogBody img").count() and js("bookingLab.audit.at(-1).kind==='Dossier consulté'"))
    check("Lecture du dossier à 320 px", fit(320))
    click("Consulter la preuve")
    check("Trace distincte pour la preuve sans contenu privé dans le journal",
          get("#dialogBody img").count()==1 and js("""bookingLab.audit.at(-1).kind==='Preuve consultée'&&
               !/PRIVE-X|000-FAUX|data:image|REF-ESSAI/.test(JSON.stringify(bookingLab.audit))"""))
    traces=js("bookingLab.audit.length")
    js("document.dispatchEvent(new Event('visibilitychange'))")
    check("Droit reconfirmé sans recharger la preuve ni débiter le journal",
          get("#dialogBody img").count()==1 and js("bookingLab.audit.length")==traces)
    js("""helloReply=()=>({err:variant("registry")});
          document.dispatchEvent(new Event('visibilitychange'))""")
    check("Au retour sans droit vérifiable, preuve et liste fermées sans clic",
          not get("dialog[open]").count() and not get("#dialogBody img").count()
          and not get("[data-book=review]").count() and js("bookingLab.audit.length")==traces)
    js("helloReply=window.normalHello;render()")
    click("Consulter la réclamation")
    traces=js("bookingLab.audit.length")
    js("helloReply=()=>({ok:{account:[],admin:true,browseOpen:true,validUntil:nowNs()}})")
    click("Consulter la preuve")
    check("Droit expiré après ouverture, photo et dossier masqués sans nouvelle trace",
          not get("#dialogBody img").count() and "PRIVE-X" not in get("#dialogBody").inner_text()
          and not get("[data-book=review]").count() and js("bookingLab.audit.length")==traces)
    js("helloReply=window.normalHello;render()")
    click("Consulter la réclamation")
    traces=js("bookingLab.audit.length")
    js("bookingLab.full=true")
    click("Consulter la preuve")
    check("Journal plein pendant la consultation, aucune photo et alerte persistante",
          not get("#dialogBody img").count() and "Journal plein" in get("#view").inner_text()
          and js("bookingLab.alert&&bookingLab.audit.length")==traces)
    check("Dossier et liste refusés si la trace ne passe pas", not get("[data-book=review]").count()
          and js("!readClaim(bookingLab.rows[0].code,false)&&bookingLab.audit.length")==traces)
    role("agency")
    click("Réservations")
    click("Moyens de paiement")
    methods = get('[name=methods]')
    methods.fill("𐍈" * 501)
    check("Modalités au-delà de 500 signes refusées", not methods.evaluate("el => el.checkValidity()"))
    methods.fill("𐍈" * 500)
    check("Modalités de 500 signes acceptées sans troncature",
          methods.input_value() == "𐍈" * 500 and methods.evaluate("el => el.checkValidity()"))
    get('[name=methods]').fill("Modification à refuser")
    click("Enregistrer les modalités")
    check("Aucun changement des modalités sans trace",
          js("bookingLab.methodVersion[1]===1&&!bookingLab.payment[1].includes('refuser')"))
    open_row(code)
    check("Agence sans texte de réclamation, preuve toujours lisible",
          "PRIVE-X" not in get("#dialogBody").inner_text() and get("#dialogBody img").count()==1)
    click("Fermer")
    role("admin")
    click("Réglages")
    get("#journalFull").uncheck()
    check("Simulation de reprise du journal", js("!bookingLab.full&&!bookingLab.alert"))
    fit(390)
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
    check("Deuxième vente refusée", js("!!changeBooking(bookingLab.rows[0],bookingLab.rows[0].version,'sell',{paid:3400000})&&offer(1).places[2]===1"))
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
    check("Annulation pèlerin, une seule restitution", js("""!!changeBooking(bookingLab.rows[0],bookingLab.rows[0].version,'cancel',{reason:'bis'})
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
    check("Voyageur seul sans minimum de versement", js("bookingLab.rows[1].paidXaf===1000"))
    check("Vente sans déclaration", js("isFull(offer(1))&&offer(1).places[1]===9"))
    click("Fermer")
    open_row(second)
    sell(1700000)
    signal=js("bookingLab.rows[0].placeAlertAt")
    version=js("bookingLab.rows[0].version")
    click("Confirmer « Vendu »")
    check("Signal conservé sans doublon ni hausse de version", signal and js("bookingLab.rows[0].placeAlertAt")==signal
          and js("bookingLab.rows[0].version")==version)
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

    # Acompte de groupe, vente à zéro et annulation après remplacement d'un hôtel.
    page.reload()
    role("member")
    start(1,3)
    code=confirm()
    check("Trois acomptes de 300 000", js("bookingLab.rows[0].depositTotalXaf===900000"))
    click("Fermer")
    role("agency")
    click("Réservations")
    open_row(code)
    click("Vendu")
    check("Montant obligatoire même si zéro est permis", js("document.querySelector('[name=paid]').validity.valueMissing"))
    get('[name=paid]').fill("5100001")
    check("Montant supérieur au total refusé", js("document.querySelector('[name=paid]').validity.rangeOverflow"))
    get('[name=paid]').fill("0")
    check("Reste calculé avant vente", "5100000" in "".join(get("#balance").inner_text().split()))
    click("Confirmer « Vendu »")
    check("Zéro explicitement saisi, vente confirmée", js("bookingLab.rows[0].paidXaf===0&&offer(1).places[2]===0"))
    click("Fermer")
    role("member")
    click("Mes réservations")
    open_row(code)
    js("""window.pdfText=[];
          const originalDraw=CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText=function(...args){
             window.pdfText.push(args[0]);return originalDraw.apply(this,args)
          };void 0""")
    pdf("Confirmation de réservation · PDF")
    lines=["".join(t.split()) for t in js("pdfText")]
    check("Confirmation PDF avec acompte du groupe, payé et reste",
          any("900000FCFA" in x and "300000FCFA" in x for x in lines)
          and "Montantreçuàlavente·0FCFA" in lines and "Resteàpayer·5100000FCFA" in lines)
    js("""const o=offer(1);o.options[0].hotels=[1,3];delete o.places[2];o.places[3]=8""")
    cancel()
    check("Annulation possible, restitution sur la ligne encore présente uniquement",
          js("bookingLab.rows[0].status==='cancelled'&&offer(1).places[1]===10&&offer(1).places[3]===8&&!(2 in offer(1).places)"))
    click("Fermer")
    role("agency")
    click("Réservations")
    open_row(code)
    check("L’agence repère la ligne à vérifier après le retrait d’un hôtel",
          "Places à vérifier" in get("#bookingDetail").inner_text() and js("!!bookingLab.rows[0].placesCheckAt"))
    click("Fermer")

    page.reload()
    # Valider les trois opérations sans modifier le dossier lors du refus.
    role("member")
    start()
    confirm()
    for label, name, limit, submit, prop in [
        ("J’ai payé", "ref", 80, "Enregistrer la déclaration", "paymentRef"),
        ("Ouvrir une réclamation", "reason", 1000, "Envoyer la réclamation", "claim.text"),
        ("Annuler la réservation", "reason", 300, "Confirmer l’annulation", "cancelReason"),
    ]:
        click(label)
        control = get(f'#changeBooking [name="{name}"]')
        version = js("bookingLab.rows[0].version")
        value = "𐍈" * limit
        control.fill(value + "ع")
        click(submit)
        check(f"{label} refuse un signe en trop sans modifier la version",
              js("bookingLab.rows[0].version") == version and not control.evaluate("el => el.checkValidity()"))
        control.fill(value)
        click(submit)
        check(f"{label} conserve les {limit} signes", js("bookingLab.rows[0]." + prop) == value)

    # A16. Répéter la déclaration et le même fichier ne consomme ni version ni correction.
    page.reload()
    role("member")
    start(1, 2)
    code = confirm()
    click("J’ai payé")
    get("[name=ref]").fill("REF-0")
    attach(image)
    click("Enregistrer la déclaration")
    js("window.b=bookingLab.rows[0];window.firstDate=b.declaredPaidAt;window.firstProof=b.proof")
    before_payment = js("[b.version,bookingLab.ordinaryUsed]")
    click("Référence et preuve")
    attach(image)
    click("Enregistrer la déclaration")
    check("Déclaration et photo identiques sans nouvel enregistrement",
          js("[b.version,bookingLab.ordinaryUsed]")==before_payment and
          js("b.declaredPaidAt===firstDate && b.proof===firstProof && b.paymentEdits===1"))
    for i in range(1, 4):
        click("Référence et preuve")
        get("[name=ref]").fill(f"REF-{i}")
        click("Enregistrer la déclaration")
    other_image = js("""() => {const c=document.createElement("canvas");
                     c.getContext("2d").fillRect(0,0,100,100);return c.toDataURL().split(",")[1]}""")
    click("Référence et preuve")
    get("[name=ref]").fill("REF-4")
    attach(other_image)
    check("Dernière modification, avertissement avant le double envoi",
          "Seule la référence" in get("#editSummary").inner_text() and fit(320))
    click("Enregistrer la déclaration")
    check("Une photo et quatre références corrigées épuisent le même plafond",
          js("b.paymentEdits===5 && b.declaredPaidAt===firstDate && b.paymentRef==='REF-4'"))
    check("Référence enregistrée en premier, refus de la deuxième photo explicite",
          js("b.proof===firstProof") and "Photo non enregistrée" in get("#bookingDetail").inner_text())
    click("Référence et preuve")
    attach(other_image)
    click("Enregistrer la déclaration")
    check("Photo seule au plafond, erreur dans le formulaire et aucune écriture",
          "Limite" in get("#reservationMessage").inner_text() and
          js("b.proof===firstProof && b.paymentEdits===5") and
          js("[b.version,bookingLab.ordinaryUsed]")==[v+4 for v in before_payment])
    click("Retour au dossier")
    click("Référence et preuve")
    get("[name=ref]").fill("REF-5")
    before_refusal = js("[b.version,bookingLab.ordinaryUsed]")
    click("Enregistrer la déclaration")
    check("Sixième correction refusée sans écraser la référence ni la preuve",
          "Limite" in get("#reservationMessage").inner_text() and
          js("[b.version,bookingLab.ordinaryUsed]")==before_refusal and
          js("b.paymentRef==='REF-4' && b.proof===firstProof && b.paymentEdits===5"))
    click("Fermer")

    # Deux hôtels débités par une seule vente, donc deux traces au total.
    role("agency")
    click("Réservations")
    open_row(code)
    js("bookingLab.ordinaryLimit=bookingLab.ordinaryUsed")
    sell(500)
    check("Journal plein, vente refusée sans changement de version ni de stock",
          "Journal" in get("#reservationMessage").inner_text() and
          js("[b.version,bookingLab.ordinaryUsed]")==before_refusal and
          js("bookingLab.alert && b.status==='reserved' && offer(1).places[1]===10 && offer(1).places[2]===3"))
    js("bookingLab.ordinaryLimit=bookingLab.ordinaryUsed+1")
    click("Confirmer « Vendu »")
    check("Une seule ligne libre, aucune vente partielle ni débit",
          "Journal" in get("#reservationMessage").inner_text() and
          js("[b.version,bookingLab.ordinaryUsed]")==before_refusal and
          js("b.status==='reserved' && !b.soldAt && !b.debits.length && offer(1).places[1]===10 && offer(1).places[2]===3"))
    js("bookingLab.ordinaryLimit=bookingLab.ordinaryUsed+2")
    click("Confirmer « Vendu »")
    check("Deux lignes exactement, vente et retrait des places enregistrés",
          js("b.status==='sold' && bookingLab.ordinaryUsed===bookingLab.ordinaryLimit && offer(1).places[1]===8 && offer(1).places[2]===1"))
    click("Fermer")
    role("member")
    click("Mes réservations")
    open_row(code)
    check("Vente sans réclamation, preuve visible mais figée",
          get("#bookingDetail .proof").count()==1 and not get("[data-book=remove],[data-book=declare]").count())
    js("bookingLab.placesMax=9")
    cancel()
    check("Journal plein, annulation possible et retour plafonné sur un seul hôtel",
          js("b.status==='cancelled' && !!b.placesCheckAt && offer(1).places[1]===9 && offer(1).places[2]===3"))
    check("Vente annulée, preuve encore figée",
          js("b.proof===firstProof") and get("#bookingDetail .proof").count()==1 and
          not get("[data-book=remove],[data-book=declare]").count())
    click("Fermer")
    role("agency")
    click("Réservations")
    check("Retour incomplet signalé dans la liste de l’agence", "Places à vérifier" in get("#view").inner_text())
    open_row(code)
    check("Alerte de places dans le dossier à 320 px", "Places à vérifier" in get("#bookingDetail").inner_text() and fit(320))

    # Réclamation sans photo, premier dépôt, correction de référence, puis annulation.
    page.reload()
    role("member")
    start()
    confirm()
    click("Ouvrir une réclamation")
    check("Avant ouverture, le pèlerin connaît la limite du premier dépôt",
          "une seule photo" in get("#changeBooking").inner_text() and fit(320))
    get("[name=reason]").fill("Vérification fictive")
    click("Envoyer la réclamation")
    click("J’ai payé")
    check("Encore réservé, un premier dépôt reste possible",
          get("#receipt").count()==1 and "une seule photo" in get("#changeBooking").inner_text())
    get("[name=ref]").fill("FICTIF-1")
    attach(image)
    click("Enregistrer la déclaration")
    js("window.b=bookingLab.rows[0];window.firstProof=b.proof")
    check("Preuve verrouillée dès le premier dépôt et toujours visible",
          js("!!firstProof && b.paymentEdits===1") and get("#bookingDetail .proof").count()==1
          and not get("[data-book=remove]").count() and "ni remplacer ni retirer" in get("#bookingDetail").inner_text())
    click("Modifier la référence")
    check("Aucun sélecteur de photo ni aperçu de remplacement pendant la réclamation",
          not get("#receipt, #preview").count() and "ni remplacer ni retirer" in get("#changeBooking").inner_text()
          and all(fit(w) for w in (320,390,768,1280)))
    get("[name=ref]").fill("FICTIF-2")
    click("Enregistrer la référence")
    check("La correction de référence laisse la photo intacte",
          js("b.paymentRef==='FICTIF-2' && b.paymentEdits===2 && b.proof===firstProof"))
    cancel()
    check("Preuve inchangée après annulation, sans retrait ni dépôt",
          js("b.proof===firstProof") and "ni remplacer ni retirer" in get("#bookingDetail").inner_text()
          and not get("[data-book=remove], [data-book=declare]").count())

    page.reload()
    role("member")
    start()
    confirm()
    cancel()
    click("Ouvrir une réclamation")
    check("Dossier annulé sans photo, aucun premier dépôt proposé",
          "une seule photo" not in get("#changeBooking").inner_text())
    get("[name=reason]").fill("Question après annulation")
    click("Envoyer la réclamation")
    check("Réclamation reçue après annulation, sans action de paiement",
          js("!!bookingLab.rows[0].claim && !bookingLab.rows[0].proof")
          and not get("[data-book=declare], [data-book=remove]").count()
          and "une seule photo" not in get("#bookingDetail").inner_text())

    # Les deux plafonds déjà présents avant A16 suivent le même contrôle que les autres.
    page.reload()
    role("admin")
    click("Réglages")
    def change_pair():
        for key in ("openLimit","partyLimit"):
            get("#"+key).fill("7")
            get("#"+key).press("Tab")
    def limits_state():
        return js("[bookingLab.openLimit,bookingLab.partyLimit,bookingLab.audit.length]")
    get("#registryFresh").uncheck()
    change_pair()
    check("Registre indisponible, plafonds et champs inchangés",
          limits_state()==[5,10,0] and get("#openLimit").input_value()=="5"
          and get("#partyLimit").input_value()=="10")
    get("#registryFresh").check()
    get("#journalFull").check()
    change_pair()
    check("Journal plein, deux refus et alerte", limits_state()==[5,10,0] and js("bookingLab.alert"))
    get("#journalFull").uncheck()
    change_pair()
    check("Reprise, exactement une trace par plafond", limits_state()==[7,7,2])

    # Limites réduites pour une seule demande, jamais vendue et sans réclamation.
    page.reload()
    role("admin")
    click("Réglages")
    check("Réglages A16 initiaux en unités affichées",
          [get("#"+key).input_value() for key in ("dailyLimit","editLimit","proofPerAccount","placesMax")]==["10","5","10","10000"])
    for key in ("dailyLimit","editLimit","proofPerAccount"):
        get("#"+key).fill("1")
        get("#"+key).press("Tab")
    check("Réglages modifiés et conversion du Mo en octets",
          js("bookingLab.dailyLimit===1 && bookingLab.editLimit===1 && bookingLab.proofPerAccount===1000000") and fit(320))
    role("member")
    start()
    confirm()
    click("J’ai payé")
    get("[name=ref]").fill("REF-ESSAI")
    attach(image)
    # Réduire la capacité disponible à un octet de moins que la pièce préparée.
    js("bookingLab.proofPerAccount=atob(document.getElementById('changeBooking').photo.split(',')[1]).length-1")
    click("Enregistrer la déclaration")
    check("Stockage insuffisant, déclaration conservée et refus de photo visible",
          "Limite de stockage" in get("#bookingDetail").inner_text() and
          js("bookingLab.rows[0].paymentRef==='REF-ESSAI' && !bookingLab.rows[0].proof && bookingLab.rows[0].paymentEdits===0"))
    js("bookingLab.proofPerAccount=1000000")
    click("Référence et preuve")
    attach(image)
    click("Enregistrer la déclaration")
    cancel()
    check("Annulation avant vente, photo conservée et retrait proposé",
          get("#bookingDetail .proof").count()==1 and get("[data-book=remove]").count()==1)
    click("Retirer la photo")
    click("Confirmer le retrait")
    check("Retrait après annulation possible au plafond sans effacer la déclaration",
          js("!bookingLab.rows[0].proof && bookingLab.rows[0].paymentEdits===1 && bookingLab.rows[0].paymentRef==='REF-ESSAI'"))
    click("Fermer")
    click("Catalogue")
    get('[data-book="start"][data-id="1"]').click()
    check("Annuler libère la demande ouverte mais pas la création du jour",
          "Plafond quotidien" in get("#flash").inner_text() and
          js("bookingLab.rows.length===1 && bookingLab.keys.size===1 && openCount(1n)===0"))
    page.reload()
    check("Aucune conservation au rechargement", js("bookingLab.rows.length===0"))
    check("Aucune erreur JavaScript", not errors)
    check("Aucune requête HTTP", not network)
    print(len(passed), "contrôles réussis")
    browser.close()
