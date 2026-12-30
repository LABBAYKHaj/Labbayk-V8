import os
"""Essais locaux. Aucune connexion réseau, aucune sauvegarde d’identité."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess,sys
base=Path(__file__).resolve().parent
bundle=subprocess.check_output(['node', '-e', "process.stdout.write(require('esbuild').buildSync({entryPoints:['src/vault.js'],bundle:true,format:'iife',globalName:'VaultModule',write:false}).outputFiles[0].text)"],cwd=base.parent)
source=bundle.decode()+'\nconst v=VaultModule.vault; const trap=async f=>{try{await f();return "UNEXPECTED"}catch(err){return err.code}};'
url='https://coffre.invalid/'
outgoing=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True,args=['--no-sandbox','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage'])
    ctx=browser.new_context(offline=True,service_workers='block')
    def fulfill(route):
        if route.request.url==url:
            route.fulfill(status=200,body='<html lang="fr"><head><meta charset="utf-8"></head><body></body></html>',content_type='text/html')
        else:
            outgoing.append(route.request.url)
            route.abort()
    ctx.route('**/*',fulfill)
    def load(p):
        p.goto(url)
        p.add_script_tag(content=source)
        return p.evaluate('v.init()')
    def ok(label, v):
        assert v,label
        print('OK',label)
    page = ctx.new_page()
    s=load(page)
    val=page.evaluate
    ok('coffre vide disponible',s['available'] and not s['exists'] and not s['unlocked'])
    ok('refus création PIN court',val('trap(()=>v.create("123",{}))')=='invalid')
    ok('refus création PIN sous minimum choisi',val('trap(()=>v.create("013579",{},7))')=='invalid')
    ok('valeur initiale',val('v.create("013579", {pending:true})')=={'pending':True})
    ok('clonage',val('() => {v.profile().pending=false;return v.profile().pending}'))
    ok('clé créée unique',val('trap(()=>v.create("999999",{}))')=='exists')
    val('window.user=v.identity(); window.pr=user.getPrincipal().toText()')
    previous=val('pr')
    ok('principal auto-authentifié',val('!user.getPrincipal().isAnonymous() && user.getPrincipal().toUint8Array().at(-1)===2'))
    ok('signature Ed25519 vérifiée localement par Web Crypto',val('''async () => {
      const m=crypto.getRandomValues(new Uint8Array(64));
      const sig=await user.sign(m);
      const pub=await crypto.subtle.importKey("raw",user.getPublicKey().toRaw(),"Ed25519",false,["verify"]);
      return sig.length===64 && await crypto.subtle.verify("Ed25519",pub,sig,m);
    }'''))
    ok('enveloppe de requête SDK',val('''async () => {
      const {body}=await user.transformRequest({body:{sender:user.getPrincipal(),method_name:'myAccount',arg:new Uint8Array()}});
      return body.sender_sig.length===64 && body.sender_pubkey.length===44;
    }'''))
    ok('écriture métadonnées',val('v.update({account:"26"})')=={'account':'26'})
    ok('agent reste valide après écriture', val('v.identity()===user'))
    ok('signature en cours interrompue',val('''async () => {
      const result=trap(()=>user.sign(new Uint8Array(37))); v.lock(); return result;
    }''')=='changed')
    ok('aucune information lisible en mémoire de session fermée',val('!v.profile()&&!v.status().unlocked'))
    ok('aucune signature verrouillée',val('trap(()=>user.sign(new Uint8Array(20)))')=='changed')
    ok('mauvais PIN',val('trap(()=>v.unlock("888888"))')=='pin')
    ok('réouverture',val('v.unlock("013579")')=={'account':'26'})
    ok('ancienne session définitivement inutilisable',val('trap(()=>user.sign(new Uint8Array(20)))')=='changed')
    ok('après rechargement la clé existe',load(page)['exists'])
    ok('après rechargement la clé est verrouillée',val('!v.status().unlocked'))
    ok('compte inchangé',val('v.unlock("013579")')=={'account':'26'})
    ok('même principal après réouverture',val('v.identity().getPrincipal().toText()')==previous)
    page2=ctx.new_page()
    ok('dans un autre onglet la clé existe',load(page2)['exists'])
    page2.evaluate('v.unlock("013579")')
    val('v.lock()')
    page2.wait_for_function('!v.status().unlocked',timeout=3000)
    ok('verrouillage propagé',not page2.evaluate('v.status().unlocked'))
    val('v.unlock("013579")')
    val('v.setIdle(1)')
    page.wait_for_function('!v.status().unlocked',timeout=3500)
    ok('inactivité',val('!v.status().unlocked'))
    for i,err in enumerate(('pin','pin','delay')):
        ok('mauvais PIN no '+str(i+1),val('trap(()=>v.unlock("444444"))')==err)
    ok('délai persistant',load(page)['remainingMs']>20000)
    ok('délai aussi dans le second onglet',page2.evaluate('trap(()=>v.unlock("013579"))')=='delay')
    # Le délai du coffre actif ne doit pas bloquer le nouveau code secret.
    val('v.prepare("739281","26",6)')
    val('window.nextId=v.identity().getPrincipal().toText()')
    ok('clé de travail distincte',val('nextId') != previous and val('v.status().provisional'))
    ok('pas de promotion avant relecture',val('trap(()=>v.promote("26",true))')=='profile')
    val('v.savePending({...v.profile(),phase:"verified",receipt:"26"})')
    ok('numéro attendu imposé',val('trap(()=>v.promote("27",true))')=='profile')
    ok('confirmation obligatoire',val('trap(()=>v.promote("26",false))')=='changed')
    ok('pas de suppression après acceptation',val('trap(()=>v.discardPending())')=='changed')
    ok('délai du coffre initial conservé',val('v.status().remainingMs>0'))
    page2.evaluate('v.resume("739281")')
    val('v.promote("26",true)')
    page2.wait_for_function('!v.status().unlocked',timeout=5000)
    ok('ancienne vérification fermée dans le deuxième onglet', not page2.evaluate('v.status().pending'))
    ok('remplacement atomique',val('!v.status().pending && nextId===v.identity().getPrincipal().toText() && v.profile().account==="26"'))
    # Oubli du secret provisoire. Une confirmation vaut pour une seule
    # révision, même si deux onglets utilisent ce navigateur.
    val('v.lock()')
    val('v.prepare("271828","26",6)')
    val('v.release()')
    val('window.abandon=v.prepareAbandonment(); void 0')
    ok('abandon sans confirmation refusé',val('trap(()=>abandon(false))')=='stalePending')
    page2.evaluate('v.resume("271828")')
    page2.evaluate('v.savePending({...v.profile(),phase:"sent"})')
    ok('ancienne confirmation refusée après modification',val('trap(()=>abandon(true))')=='stalePending')
    ok('tentative plus récente conservée',val('v.status().pending'))
    val('window.abandon=v.prepareAbandonment(); void 0')
    page2.evaluate("""() => new Promise(ready => {
        window.writing = v.withPendingLock(() => new Promise(done => {
            window.finishWrite=done; ready();
        }));
    })""")
    ok('abandon refusé pendant un envoi dans l’autre onglet',val('trap(()=>abandon(true))')=='busyPending')
    page2.evaluate('finishWrite(); writing')
    val('abandon(true)')
    page2.wait_for_function('!v.status().unlocked && !v.status().pending',timeout=5000)
    ok('aucun accès ouvert par abandon',val('!v.status().pending && !v.status().unlocked && v.status().exists'))
    ok('confirmation non réutilisable',val('trap(()=>abandon(true))')=='stalePending')
    val('v.unlock("739281")')
    ok('coffre initial et identité conservés',val('nextId===v.identity().getPrincipal().toText() && v.profile().account==="26"'))
    ok('aucune tentative de sortie',not outgoing)
    browser.close()
