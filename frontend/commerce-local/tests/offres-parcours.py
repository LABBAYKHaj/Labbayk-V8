"""Parcours ciblés du vendeur et du propriétaire, Wasm locaux. Exécuter après npm run build."""
import base64
import json
import os
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parents[1]
def node(source):
    return subprocess.check_output(['node', '-e', source], cwd=here, text=True)

ids = json.loads(node("""
const {Principal}=require('@icp-sdk/core/principal');
const ids=Object.fromEntries(['owner','client','chief','other'].map(name=>
  [name,Principal.selfAuthenticating(Buffer.from('offres-'+name)).toText()]));
console.log(JSON.stringify(ids));
"""))
script = node("""
const {buildSync}=require('esbuild');
const bundle=buildSync({entryPoints:['offres.js'],bundle:true,globalName:'views',format:'iife',write:false});
console.log(bundle.outputFiles[0].text);
""")
# Seul le cadre de test est injecté. Les méthodes passent par le contrat et les deux modules du banc.
scenario = """
window.errors=[]; window.calls=[];
const root=document.querySelector('#commerce main');
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const encode=(k,x)=>typeof x==='bigint'?{$n:String(x)}:
  x instanceof Uint8Array?{$bytes:btoa(Array.from(x,n=>String.fromCharCode(n)).join(''))}:x;
const decode=(k,x)=>x?.$n?BigInt(x.$n):x?.$bytes?Uint8Array.from(atob(x.$bytes),c=>c.charCodeAt(0)):x;
async function call(method,...args){
  calls.push(method);
  const r=JSON.parse(await send(JSON.stringify({service:'commerce',method,args},encode)),decode);
  if(r.err)throw Error(method+' '+JSON.stringify(r.err));
  if(method==='createHotel'&&window.loseReply){
    window.loseReply=false;
    throw Object.assign(Error('confirmation absente'),{code:'unknown'});
  }
  return r.ok??r;
}
const pending=new Map();
async function go(page,args={}){
  const view={esc,call,go,root,show:html=>root.innerHTML=html,admin:window.isAdmin,account:window.account,
    notice:msg=>errors.push(msg),key:()=>'essai-'+(calls.length+1),pending,current:()=>true,
    run:async fn=>{try{await fn()}catch(e){errors.push(e.message)}},can:(_,p)=>!window.onlyRead||p==='readOffers'};
  await views.offres(view,page,args);
}
window.start=async (name,id)=>{
  const hello=await call('hello');
  window.account=hello.account[0]??null;
  window.isAdmin=hello.admin;
  await go(name,id?{seller:{agency:BigInt(id)}}:{});
};
"""

def check(browser,proc):
    def send(d):
        proc.stdin.write(json.dumps(d)+'\n')
        proc.stdin.flush()
        response=json.loads(proc.stdout.readline())
        assert 'ok' in response, response
        return response['ok']
    seed=send({'init':True,**ids})
    context=browser.new_context(offline=True,service_workers='block',viewport={'width':320,'height':800})
    styles=(here.parent/'dist/index.html').read_text(encoding='utf8').split('<style>')[1].split('</style>')[0]
    styles+=''.join((here/name).read_text(encoding='utf8') for name in ['commun.css','offres.css'])
    requests=[]
    context.route('**/*', lambda r: (requests.append(r.request.url),r.abort()))
    def page(actor):
        p=context.new_page()
        p.set_default_timeout(6500)
        p.set_content('<section id="commerce"><main class="wrap frame19"></main></section>')
        p.add_style_tag(content=styles)
        p.expose_function('send',lambda req: json.dumps(send({**json.loads(req),'principal':ids[actor]})))
        p.add_script_tag(content=script)
        p.add_script_tag(content=scenario)
        p.on('pageerror',lambda err: requests.append(str(err)))
        return p
    chief=page('chief')
    owner=page('owner')
    def enter(p,name='gestion'):
        p.evaluate('([name,id])=>start(name,id)', [name,seed['agency']['$n']])
    def click(p,label):
        p.get_by_role('button',name=label,exact=True).click()
    def submit(p,selector):
        p.locator(selector+' button[type=submit]').click()
    def fill(p,field,value):
        p.locator('[name="'+field+'"]').first.fill(value)
    def select(p,field,value):
        p.locator('[name="'+field+'"]').first.select_option(value)
    def fits(p):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.evaluate('document.documentElement.scrollWidth')
    def clean(p):
        fits(p)
        assert p.evaluate('errors')==[],p.evaluate('errors')
        assert not p.locator('main script').count()

    enter(chief)
    click(chief,'Ajouter un hôtel')
    chief.locator('#hotelForm').wait_for()
    fits(chief)
    fill(chief,'name','😀'*121)
    submit(chief,'#hotelForm')
    assert chief.evaluate("!calls.includes('createHotel')&&errors.pop().includes('120')")
    fill(chief,'name','😀'*120)
    select(chief,'city','madinah')
    fill(chief,'distance','640')
    chief.evaluate('window.loseReply=true')
    submit(chief,'#hotelForm')
    chief.wait_for_function("errors.length===1")
    assert chief.evaluate('errors.pop()')=='confirmation absente'
    enter(chief)
    click(chief,'Ajouter un hôtel')
    chief.locator('[type=checkbox]').check()
    click(chief,'Reprendre la même demande')
    # Le renvoi revient d'abord à la gestion. Attendre la fin de cette navigation.
    chief.get_by_role('button',name='Reprendre la même demande',exact=True).wait_for(state='detached')
    click(chief,'Mes hôtels')
    chief.locator('article [name=photo]').nth(1).wait_for()
    assert chief.locator('article').count()==2
    fits(chief)
    photo=chief.evaluate('''()=>{
      const c=document.createElement("canvas");
      c.width=30;c.height=30;
      return c.toDataURL().split(",")[1];
    }''')
    first=chief.locator('article').first
    first.locator('[name=photo]').set_input_files({'name':'test.png','mimeType':'image/png','buffer':base64.b64decode(photo)})
    click(first,'Ajouter la photo')
    click(first,'Photo 1')
    first.locator('img').wait_for()
    assert first.locator('img').get_attribute('src').startswith('data:image/jpeg;base64,')
    chief.on('dialog',lambda dialog: dialog.accept())
    click(first,'Supprimer la photo 1')
    first.locator('img').wait_for(state='detached')
    click(chief,'Moyens de paiement')
    fill(chief,'paymentInfo','Guichet fictif')
    submit(chief,'#paymentForm')
    click(chief,'Créer une offre')
    title='Hajj <script>indésirable</script>'
    fill(chief,'title',title)
    select(chief,'kind','hajj')
    fill(chief,'departure','2028-04-01')
    fill(chief,'return','2028-04-15')
    select(chief,'makkah','1')
    select(chief,'madinah','2')
    fill(chief,'optionLabel','Option A')
    fill(chief,'priceXaf','1550000')
    select(chief,'beds','2')
    click(chief,'Ajouter un tarif')
    chief.locator('[name=beds]').last.select_option('3')
    chief.locator('[name=priceXaf]').last.fill('1550000')
    # Une option appartient à l'offre. Retirer celle du milieu conserve les deux autres.
    options=chief.locator('#offerForm .offer-option')
    legends=options.locator('legend')
    assert chief.locator('.offer-guide').is_visible() and chief.locator('#optionHelp').is_visible()
    assert chief.locator('#addOption').get_attribute('aria-describedby')=='optionHelp'
    assert options.count()==1 and options.first.locator('.removeOption').is_hidden()
    click(chief,'Ajouter une option')
    options.last.locator('[name=optionLabel]').fill('À retirer')
    click(chief,'Ajouter une option')
    chief.locator('[name=optionLabel]').last.fill('Option B')
    assert legends.all_inner_texts()==['Option 1','Option 2','Option 3']
    # À 320 px, la commande d'enregistrement doit rester accessible en milieu de formulaire.
    options.nth(1).locator('[name=optionLabel]').evaluate("e=>e.scrollIntoView({block:'center'})")
    assert chief.locator('#offerForm button[type=submit]').evaluate('''b=>{
      const r=b.getBoundingClientRect();
      return r.top>=0 && r.bottom<=innerHeight && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }''')
    assert options.nth(1).evaluate('''box=>box.querySelector('.removeOption').getBoundingClientRect().top
        < box.querySelector('[name=optionLabel]').getBoundingClientRect().top''')
    options.nth(1).locator('.removeOption').click()
    assert legends.all_inner_texts()==['Option 1','Option 2']
    assert options.locator('[name=optionLabel]').evaluate_all('els=>els.map(e=>e.value)')==['Option A','Option B']
    assert options.first.locator('[name=priceXaf]').count()==2
    assert chief.evaluate("!calls.includes('createOffer')")
    chief.locator('[name=priceXaf]').last.fill('1300000')
    chief.locator('[name=makkah]').last.select_option('1')
    chief.locator('[name=madinah]').last.select_option('2')
    fits(chief)
    submit(chief,'#offerForm')
    card=chief.locator('article').filter(has_text=title)
    card.wait_for()
    assert chief.evaluate("calls.filter(m=>m==='createOffer').length===1 && !calls.includes('publishOffer')")
    assert chief.locator('[data-saved-offer]').count()==1 and card.locator('[data-saved-offer]').is_visible()
    assert card.locator('[data-saved-offer]').get_by_role('button',name='Publier',exact=True).is_enabled()
    assert 'Complet' in card.inner_text()
    fits(chief)
    for i,amount in enumerate(['12','5']):
        line=card.locator('form.placesForm').nth(i)
        line.locator('[name=places]').fill(amount)
        old=card.element_handle()
        submit(line,'')
        old.wait_for_element_state('hidden')
    assert '5 place(s)' in card.inner_text()
    click(card,'Modifier')
    fill(chief,'depositXaf','150000')
    fits(chief)
    submit(chief,'#offerForm')
    click(card,'Publier')
    click(card,'Retirer')
    assert chief.evaluate("calls.filter(m=>m==='publishOffer').length===1")
    click(card,'Reprendre')
    card.get_by_text('Publié',exact=True).wait_for()
    enter(chief,'catalogue')
    click(card,'Voir l’offre')
    chief.get_by_text('Option B',exact=True).wait_for()
    clean(chief)
    enter(owner,'admin')
    blocked=owner.locator('article').filter(has_text=title)
    fill(blocked,'reason','Suspendre pour contrôle')
    click(blocked,'Bloquer')
    blocked.locator('b').filter(has_text='Bloqué').wait_for()
    enter(chief)
    assert not card.locator('button').count()
    click(blocked,'Débloquer en brouillon')
    blocked.locator('b').filter(has_text='Brouillon').wait_for()
    enter(chief)
    card.get_by_text('Brouillon',exact=True).wait_for()
    chief.evaluate('window.onlyRead=true')
    enter(chief)
    assert not chief.locator('#commerce form.placesForm').count()
    click(chief,'Moyens de paiement')
    chief.get_by_text('Guichet fictif',exact=True).wait_for()
    assert not chief.locator('#paymentForm').count()
    owner.on('dialog',lambda dialog: dialog.accept())
    click(owner,'Agrément Hajj')
    fill(owner,'agency',seed['agency']['$n'])
    fill(owner,'version','1')
    select(owner,'decision','no')
    click(owner,'Confirmer')
    owner.get_by_text('Agrément retiré',exact=False).wait_for()
    click(owner,'Prestataires')
    owner.get_by_text('Ajouter un prestataire',exact=True).click()
    fill(owner,'account',seed['otherAccount']['$n'])
    fill(owner,'name','Prestataire Essai')
    owner.locator('[value=visa]').first.check()
    click(owner,'Inscrire')
    click(owner,'Désactiver')
    owner.get_by_text('Inactif',exact=True).wait_for()
    click(owner,'Réglages')
    setting=owner.locator('[data-setting="payment.changesPerDay"]')
    fill(setting,'value','4')
    old=setting.element_handle()
    click(setting,'Enregistrer')
    old.wait_for_element_state('hidden')
    assert setting.locator('input').input_value()=='4'
    clean(owner)
    clean(chief)
    assert not requests,requests
    context.close()
    print('OK · hôtel et rejeu, photo, paiement, Unicode, Hajj multi-options et tarifs, places, édition, publication, retrait, reprise, blocage, déblocage en brouillon, lecture seule, agrément, prestataire et réglages.')

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    with subprocess.Popen(['node','tests/banc.cjs'],cwd=here,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as proc:
        try:
            check(browser,proc)
        finally:
            proc.stdin.close()
            browser.close()
