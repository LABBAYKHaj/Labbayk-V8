"""Lot 3b. Parcours de l'écran de démonstration, hors réseau et sans identité."""
from pathlib import Path

from playwright.sync_api import expect


def parcours_relation(browser):
    racine = Path(__file__).resolve().parents[1] / "commerce-relation"
    origine = "https://relation.invalid/"
    fichiers = {
        origine + nom: (racine / nom).read_bytes()
        for nom in ("index.html", "style.css", "app.js", "contrat.js", "demo.js",
                    "avis.js", "agrement.js", "reclamations.js")
    }
    # Seulement dans la copie interceptée. Le simulateur enregistre le dossier,
    # puis la première réponse se perd. Compter aussi tout envoi en double.
    source = fichiers[origine + "app.js"]
    cible = b"const actorFor = createDemo();"
    assert source.count(cible) == 1
    fichiers[origine + "app.js"] = source.replace(cible, b"""
const simulate = createDemo({commentMax:120});
window.depots = 0;
const actorFor = (...args) => {
  const actor = simulate(...args);
  const submit = actor.openSellerCase;
  actor.openSellerCase = async (...fields) => {
    const n = ++window.depots;
    const result = await submit(...fields);
    if (n === 1 && 'ok' in result) throw Error('perte simulee');
    return result;
  };
  return actor;
};
""")
    types = {"html": "text/html", "js": "text/javascript", "css": "text/css"}

    for largeur, hauteur in ((320, 640), (390, 844), (820, 1180), (1366, 768)):
        erreurs = []

        def servir(route):
            url = route.request.url
            if route.request.method != "GET" or url not in fichiers:
                erreurs.append("Requête non autorisée dans le LAB")
                return route.abort()
            mime = types[url.rsplit(".", 1)[1]]
            route.fulfill(body=fichiers[url], content_type=mime + "; charset=utf-8")

        contexte = browser.new_context(viewport={"width": largeur, "height": hauteur},
                                       service_workers="block", locale="fr-FR")
        try:
            contexte.route("**/*", servir)
            page = contexte.new_page()
            page.set_default_timeout(5000)
            page.on("pageerror", lambda exc: erreurs.append(str(exc)))
            page.goto(origine + "index.html")
            _verifier_ecrans(page)
            _verifier_pagination(page, fichiers, origine)
            assert page.url == origine + "index.html"
            assert page.evaluate("localStorage.length === 0 && sessionStorage.length === 0")
            assert not erreurs, (largeur, erreurs)
            print(f"Lot 3b · avis, réclamations, agrément Hajj et confidentialité OK ({largeur} px)")
        finally:
            contexte.close()


def _verifier_ecrans(page):
    resultat = page.locator("#result")
    navigation = page.locator("nav")

    def rendu():
        expect(resultat).to_have_attribute("aria-busy", "false")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (
            page.viewport_size, navigation.inner_text()
        )

    def ouvrir(profil, vue):
        if page.locator("#role").input_value() != profil:
            page.locator("#role").select_option(profil)
            rendu()
        onglet = navigation.locator(f'[data-view="{vue}"]')
        if onglet.get_attribute("aria-current") != "page":
            onglet.click()
        expect(onglet).to_have_attribute("aria-current", "page")
        rendu()

    def bouton(libelle, zone=resultat):
        zone.get_by_role("button", name=libelle, exact=True).click()
        rendu()

    def absents(*donnees):
        # Inclut les champs et le texte masqué, pas seulement le contenu visible.
        contenu = page.evaluate("""() => [document.body.textContent,
            ...Array.from(document.querySelectorAll('input, textarea'), x => x.value)
        ].join('\\n')""")
        for valeur in donnees:
            assert valeur not in contenu, f"Donnée restée à l'écran : {valeur}"

    ouvrir("pilgrim", "personal")
    expect(resultat).to_contain_text("120 caractères maximum")
    resultat.locator('input[name="rating"][value="4"]').check()
    resultat.locator('[name="displayName"]').fill("Démo")
    avis = "Séjour fictif <em>très agréable</em>"
    bouton("Publier mon avis")
    expect(resultat.locator(".message")).to_have_text("")
    resultat.locator('[name="comment"]').fill(avis)
    bouton("Enregistrer mon avis")
    expect(resultat.locator(".message")).to_have_text(avis)
    expect(resultat.locator("em")).to_have_count(0)

    ouvrir("seller", "seller")
    recu = resultat.locator("article").filter(has_text=avis)
    expect(recu).to_contain_text("120 caractères maximum")
    for rang in range(1, 6):
        repere = f" · avis {rang} sur 5"
        expect(resultat.get_by_role("button", name="Publier la réponse" + repere, exact=True)).to_have_count(1)
        expect(resultat.get_by_role("textbox", name="Réponse publique de l’agence" + repere, exact=True)).to_have_count(1)
    recu.get_by_role("textbox", name="Réponse publique de l’agence · avis 1 sur 5", exact=True).fill("Merci pour ce retour.")
    bouton("Publier la réponse · avis 1 sur 5", recu)
    expect(recu.locator("form")).to_have_count(0)
    ouvrir("public", "public")
    expect(recu.locator("blockquote")).to_contain_text("Merci pour ce retour.")
    expect(resultat.locator("form")).to_have_count(0)
    expect(navigation.locator('[data-view="claims"]')).to_have_count(0)
    absents("DEMO-001", "Ce message fictif est en cours de modération.")

    ouvrir("admin", "moderation")
    signale = resultat.locator("article").filter(has_text="Idriss")
    signale.get_by_text("Masquer cet avis", exact=True).click()
    signale.locator('[name="reason"]').fill("Contrôle fictif du propriétaire")
    bouton("Confirmer le masquage", signale)
    bouton("Avis masqués")
    expect(signale).to_contain_text("Contrôle fictif du propriétaire")
    ouvrir("public", "public")
    absents("Idriss", "Contrôle fictif du propriétaire")
    expect(resultat.locator("article")).to_have_count(3)

    demande = "Réclamation fictive privée du voyageur"
    motif = "Motif confidentiel de l’agence"
    conclusion = "Accord fictif communiqué aux deux parties"
    ouvrir("pilgrim", "claims")
    resultat.locator('[name="text"]').fill(demande)
    bouton("Envoyer la réclamation")
    expect(resultat).to_contain_text(demande)
    expect(resultat.locator('[name="text"]')).to_have_count(0)
    ouvrir("seller", "claims")
    absents(demande)
    resultat.locator('[name="text"]').fill(motif)
    bouton("Ouvrir un dossier")
    expect(page.get_by_role("status")).to_contain_text("Réponse incertaine")
    absents(motif)
    bouton("Relire mon espace")
    ouvrir("seller", "claims")
    expect(resultat).to_contain_text("Réponse incertaine")
    expect(resultat).to_contain_text(motif)
    bouton("Je reconnais le dossier nº 3")
    expect(resultat).not_to_contain_text("Réponse incertaine")
    expect(resultat).to_contain_text("Nouvelle réclamation de l’agence")
    expect(resultat.get_by_text(motif, exact=True)).to_have_count(1)
    assert page.evaluate("window.depots") == 1
    ouvrir("pilgrim", "claims")
    expect(resultat.locator("li")).to_have_count(2)
    absents(motif)

    ouvrir("admin", "overview")
    absents(demande, motif, "RECU-1")
    ouvrir("admin", "claims")
    absents(demande, motif, "RECU-1")
    # Choisir la seconde réservation sans déclencher la lecture des versements.
    bouton("Examiner la réclamation · DEMO-002")
    expect(resultat).to_contain_text("Le reçu de mon acompte")
    absents(demande, motif, "RECU-1", "RECU-2")
    bouton("Retour à la liste")
    dossier = resultat.locator("article").filter(has_text="DEMO-001")
    bouton("Examiner la réclamation · DEMO-001", dossier)
    expect(resultat).to_contain_text(demande)
    absents("RECU-1", motif)
    bouton("Consulter les versements")
    expect(resultat).to_contain_text("RECU-1")

    # Simule une mise en cache de l'onglet puis un retour par l'historique.
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}))")
    expect(resultat).to_be_empty()
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}))")
    expect(resultat).to_contain_text("Vue d’ensemble")
    absents(demande, "RECU-1")
    ouvrir("admin", "claims")
    bouton("Examiner la réclamation · DEMO-001", dossier)
    absents("RECU-1")
    resultat.locator('[name="conclusion"]').fill(conclusion)
    bouton("Clôturer la réclamation")
    bouton("Clôturés")
    expect(resultat).to_contain_text(conclusion)
    absents(demande, "RECU-1")
    ouvrir("seller", "claims")
    bouton("Réclamations des pèlerins")
    expect(resultat).to_contain_text(conclusion)
    absents(demande, "RECU-1")
    for profil in ("commercial", "files", "accounting", "logistics"):
        ouvrir(profil, "claims")
        expect(resultat).to_contain_text(conclusion)
        expect(resultat.locator("form")).to_have_count(0)
        absents(demande, motif, "RECU-1", "Dossiers de l’agence", "Clôturer le dossier")
        expect(navigation.locator('[data-view="seller"]')).to_have_count(0)
    ouvrir("pilgrim", "claims")
    expect(resultat).to_contain_text(conclusion)
    expect(resultat).to_contain_text(demande)
    absents(motif, "RECU-1")

    ouvrir("admin", "claims")
    bouton("Agences")
    expect(resultat.get_by_role("button", name="Clôturer le dossier nº 3", exact=True)).to_have_count(1)
    resultat.get_by_label("Conclusion du dossier nº 2", exact=True).fill("Décision agence fictive")
    bouton("Clôturer le dossier nº 2")
    bouton("Agences")
    expect(resultat).to_contain_text(motif)
    absents("Décision agence fictive")
    bouton("Clôturés")
    expect(resultat).to_contain_text("Décision agence fictive")
    absents(motif)
    ouvrir("pilgrim", "claims")
    absents(motif, "Décision agence fictive")

    ouvrir("admin", "public")
    retrait = resultat.locator("article").filter(has_text="Amina")
    retrait.get_by_text("Retrait de sûreté", exact=True).click()
    retrait.locator('[name="reason"]').fill("Précaution fictive")
    bouton("Confirmer le retrait de sûreté", retrait)
    absents("Amina", "Précaution fictive")
    ouvrir("admin", "moderation")
    bouton("Avis masqués")
    expect(resultat).to_contain_text("Précaution fictive")
    absents("Amina")

    ouvrir("admin", "hajj")
    expect(resultat).to_contain_text("1448 H (année hégirienne)")
    resultat.get_by_text("Retirer l’agrément", exact=True).click()
    bouton("Confirmer le retrait")
    ouvrir("public", "hajj")
    expect(resultat).to_contain_text("Aucun agrément en cours")
    expect(resultat.locator("form, summary")).to_have_count(0)
    absents(demande, motif, conclusion, "RECU-1", "LAB-2027-01")


def _verifier_pagination(page, fichiers, origine):
    # Sept avis fictifs dans cette seule copie. Identifiants distincts des rangs.
    url = origine + "demo.js"
    source = fichiers[url]
    repere = b"let ownReview;"
    assert source.count(repere) == 1
    fichiers[url] = source.replace(repere, b"""
    for (let n = 5; n <= 11; n++) {
      reviews.push({...reviews[0], id: BigInt(300 + n), comment: 'Etape ' + n,
                    reply: [], reporters: new Set()});
    }
    let ownReview;""")
    try:
        page.reload()
        page.locator("#role").select_option("seller")
        resultat = page.locator("#result")

        def bouton(nom):
            return resultat.get_by_role("button", name=nom, exact=True)

        def seconde_page():
            bouton("Suivant").click()
            expect(resultat).to_contain_text("9 – 11 sur 11")
            expect(resultat.locator("article")).to_have_count(3)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

        seconde_page()
        cartes = resultat.locator("article")
        cible = cartes.filter(has_text="Etape 10")
        texte = "Retour fictif sur la deuxième page"
        cible.get_by_role("textbox", name="Réponse publique de l’agence · avis 10 sur 11", exact=True).fill(texte)
        bouton("Publier la réponse · avis 10 sur 11").click()
        # Après écriture, la vue repart de la première page avec la nouvelle version.
        expect(resultat).to_contain_text("1 – 8 sur 11")
        expect(resultat.locator("blockquote")).to_have_count(0)
        seconde_page()
        expect(cible.locator("blockquote")).to_contain_text(texte)
        expect(cible.locator("form")).to_have_count(0)
        expect(resultat.locator("blockquote")).to_have_count(1)
        for rang in (9, 11):
            voisine = cartes.filter(has_text=f"Etape {rang}")
            nom = f"Publier la réponse · avis {rang} sur 11"
            expect(voisine.get_by_role("button", name=nom, exact=True)).to_have_count(1)
        expect(resultat).not_to_contain_text("310")
        bouton("Précédent").click()
        expect(resultat).to_contain_text("1 – 8 sur 11")
        print(f"Lot 3b · réponse sur la deuxième page et rangs voisins OK ({page.viewport_size['width']} px)")
    finally:
        fichiers[url] = source
