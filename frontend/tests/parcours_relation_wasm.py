"""Les écrans du lot 3b utilisent deux modules Wasm en mémoire, sans serveur."""
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from selectors import DefaultSelector, EVENT_READ

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1] / "commerce-relation"
URL = "https://relation-wasm.invalid/"


def parcours_relation_wasm(browser):
    for width, height in ((320, 640), (390, 844), (820, 1180), (1366, 768)):
        with subprocess.Popen(["node", str(ROOT / "tests" / "pilote.mjs")],
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                              text=True, encoding="utf-8") as proc:
            try:
                _scenario(browser, width, height, proc)
            finally:
                proc.stdin.close()
                try:
                    proc.wait(timeout=6)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    raise
            assert proc.returncode == 0
        print(f"Lot 3b · Chromium et deux Wasm locaux, confidentialité et refus OK ({width} px)")


def _scenario(browser, width, height, proc):
    calls, errors = [], []

    def exchange(payload=None):
        if payload is not None:
            proc.stdin.write(payload + "\n")
            proc.stdin.flush()
        with DefaultSelector() as selector:
            selector.register(proc.stdout, EVENT_READ)
            if not selector.select(timeout=15):
                raise TimeoutError("Délai du banc local dépassé")
        line = proc.stdout.readline()
        if not line:
            raise RuntimeError("Banc local interrompu")
        return line

    def request(payload):
        # Réencoder une liste JSON. Aucun signal de commande ne passe ici.
        args = json.loads(payload)
        assert isinstance(args, list) and len(args) == 3
        calls.append(tuple(args[:2]))
        return exchange(json.dumps(args))

    ids = json.loads(exchange())
    files = {URL + name: (ROOT / name).read_bytes() for name in
             ("index.html", "style.css", "app.js", "contrat.js", "avis.js",
              "agrement.js", "reclamations.js")}
    files[URL + "demo.js"] = (ROOT / "tests" / "acteur.js").read_bytes()
    # Injecter les identifiants de la vente, sans supposer l'ordre de création.
    script = files[URL + "app.js"]
    for key in ("agency", "offer", "reservation"):
        value = ids[key]
        assert value.isdecimal() and (key + ":1n").encode() in script
        script = script.replace((key + ":1n").encode(), (key + ":" + value + "n").encode())
    files[URL + "app.js"] = script
    assert b"connect-src 'none'" in files[URL + "index.html"]

    def route(r):
        url = r.request.url
        if r.request.method != "GET" or url not in files:
            errors.append("Sortie inattendue")
            return r.abort()
        mime = {"html": "text/html", "css": "text/css", "js": "text/javascript"}
        r.fulfill(body=files[url], content_type=mime[url.rsplit(".", 1)[1]] + "; charset=utf-8")

    ctx = browser.new_context(offline=True, service_workers="block", locale="fr-FR",
                              viewport={"width": width, "height": height})
    try:
        ctx.route("**/*", route)
        page = ctx.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.expose_function("appelLab", request)
        # Même date fictive que celle des deux modules, y compris pour l’échéance.
        page.clock.set_fixed_time(datetime(2027, 1, 2, 12, tzinfo=timezone.utc))
        page.goto(URL + "index.html")
        page.set_default_timeout(5000)
        _views(page, calls, exchange)
        assert page.url == URL + "index.html"
        assert page.evaluate("!localStorage.length && !sessionStorage.length")
        assert not errors, errors
    finally:
        ctx.close()


def _views(page, calls, exchange):
    root = page.locator("#result")
    status = page.get_by_role("status")
    role = page.locator("#role")

    def ready():
        expect(root).to_have_attribute("aria-busy", "false")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    def visit(profile, tab):
        if role.input_value() != profile:
            role.select_option(profile)
            ready()
        button = page.locator(f'nav [data-view="{tab}"]')
        if button.get_attribute("aria-current") != "page":
            button.click()
            ready()
        expect(button).to_have_attribute("aria-current", "page")

    def click(label, container=root):
        container.get_by_role("button", name=label, exact=True).click()
        ready()

    def fill(name, value):
        root.locator(f'[name="{name}"]').fill(value)

    def absent(*values):
        content = page.evaluate("""() => [document.body.textContent,
          ...Array.from(document.querySelectorAll('input,textarea'), f => f.value)]""")
        for value in values:
            assert all(value not in text for text in content), value

    visit("pilgrim", "personal")
    root.locator('[name="rating"][value="4"]').check()
    fill("displayName", "Démo")
    fill("comment", "Séjour <em>test</em>")
    click("Publier mon avis")
    visit("seller", "seller")
    review = root.locator("article").filter(has_text="Séjour <em>test</em>")
    review.get_by_role("textbox", name="Réponse publique de l’agence · avis 1 sur 1", exact=True).fill("Réponse fictive")
    click("Publier la réponse · avis 1 sur 1", review)
    visit("public", "public")
    expect(review).to_contain_text("Réponse fictive")
    expect(root.locator("em, form")).to_have_count(0)

    question, reason, answer = "Demande privée LAB", "Motif vendeur LAB", "Conclusion LAB"
    visit("pilgrim", "claims")
    fill("text", question)
    click("Envoyer la réclamation")
    expect(root).to_contain_text(question)
    visit("seller", "claims")
    absent(question)
    fill("text", reason)
    click("Ouvrir un dossier")
    expect(status).to_contain_text("Réponse incertaine")
    absent(reason)
    click("Relire mon espace")
    visit("seller", "claims")
    # La fiche est imbriquée dans la carte qui porte le bouton de reprise.
    expect(root.get_by_text(reason, exact=True)).to_have_count(1)
    recognize = page.get_by_role("button", name="Je reconnais le dossier")
    row = root.locator("article").filter(has_text=reason, has=recognize)
    expect(row).to_have_count(1)
    row.get_by_role("button", name="Je reconnais le dossier").click()
    ready()
    expect(root).not_to_contain_text("Réponse incertaine")
    assert calls.count(("seller", "openSellerCase")) == 1
    visit("pilgrim", "claims")
    expect(root.locator("li").filter(has_text="Dépôt le")).to_have_count(1)
    absent(reason)

    visit("admin", "claims")
    absent(question, reason)
    assert ("admin", "claimReservation") not in calls
    heading = root.get_by_role("heading", name="Réservation ").inner_text()
    code = heading.removeprefix("Réservation ")
    assert code and code != heading
    click("Examiner la réclamation · " + code)
    expect(root).to_contain_text(question)
    assert ("admin", "claimLedger") not in calls
    click("Consulter les versements")
    expect(root).to_contain_text("Reçu ")
    assert calls.count(("admin", "claimLedger")) == 1
    fill("conclusion", answer)
    click("Clôturer la réclamation")
    click("Clôturés")
    expect(root).to_contain_text(answer)
    absent(question, reason, "Reçu ")
    for reader in ("commercial", "files", "accounting", "logistics"):
        visit(reader, "claims")
        expect(root).to_contain_text(answer)
        assert (reader, "sellerClosedClaims") in calls
        expect(root.locator("form")).to_have_count(0)
        absent(question, reason, "Reçu ", "Clôturer la réclamation")

    assert json.loads(exchange("lecture-seule"))
    role.select_option("commercial")
    expect(status).to_contain_text("Action non autorisée")
    absent(question, reason, answer)
    visit("admin", "hajj")
    for key, value in dict(country="CF", authority="Autorité LAB", number="LAB-3B",
                           season="1448", validUntil="2027-12-31").items():
        fill(key, value)
    click("Enregistrer l’agrément")
    visit("public", "hajj")
    expect(root).to_contain_text("LAB-3B")
    visit("admin", "hajj")
    root.get_by_text("Retirer l’agrément", exact=True).click()
    click("Confirmer le retrait")
    visit("public", "hajj")
    expect(root).to_contain_text("Aucun agrément en cours")
    absent("LAB-3B")
    assert json.loads(exchange("fermer"))
    page.locator('nav [data-view="public"]').click()
    expect(status).to_contain_text("La visite libre est fermée")
    absent("Séjour <em>test</em>", "Réponse fictive", question, reason, answer)
