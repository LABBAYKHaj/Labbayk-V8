"""Essai de l'interface avec IndexedDB réel et registre T1-R2 simulé, sans réseau."""
import os
from pathlib import Path
from contextlib import contextmanager
from subprocess import PIPE, run
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = 'http://127.0.0.1/'
PIN, NEW_PIN, RESTART_PIN = '456789', '827364', '537682'
CODE_HINT = 'Ce code exclut les chiffres zéro et un ainsi que les lettres O et I.'

# Chaque contexte de test dispose de son propre registre fictif, persistant au
# rechargement. Seules les identités publiques et les opérations y sont consignées.
MOCK = """
import {checkRequest,error,unpack} from './policy.js';
export const enabled=true, waiting='';
let principal='';
export function logout(){ principal='' }
export function session(){ return principal ? {principal,ii:false} : null }
export function signInII(){ throw Error('Internet Identity hors de cet essai') }
export async function connectDevice(identity){
  await identity.sign(new Uint8Array([5,6,7]));
  principal=identity.getPrincipal().toText();
}
const settings=[
  ...['signup.free','signup.phone','phone.agencyConfirm','phone.autoVerify',
    'public.agencyContact','public.prices','messages.beforeBooking','assistant.visitor']
    .map(key=>({key,value:0,min:0,max:1})),
  {key:'assistant.visitorDaily',value:1,min:0,max:1000},
  {key:'lock.idleSeconds',value:300,min:30,max:86400},
  {key:'pin.minDigits',value:6,min:6,max:12}
];
const db=JSON.parse(sessionStorage.mock || '{"accounts":[],"events":[]}');
const save=()=>{sessionStorage.mock=JSON.stringify(db,(_,v)=>typeof v==='bigint'?String(v):v)};
function record(method,args,writing=false){
  checkRequest(method,args,writing,principal,false);
  db.events.push({method,args,principal}); save();
}
const missing=()=>unpack({err:{notFound:null}});
export async function read(method,...args){
  record(method,args);
  const account=db.accounts.find(a=>a.keys.includes(principal));
  switch(method){
    case 'settings':return settings;
    case 'publicAgencies':return {total:0n,items:[]};
    case 'myAdmin':return false;
    case 'myPhone':return [];
    case 'myAccess':return {sponsored:1n};
    case 'myMemberships':return [{agency:1n,account:BigInt(account.id),name:'Agence Essai',
      role:{[window.mockRole || "sales"]:null},active:true,permissions:[{sell:null}],agencyState:{active:null}}];
    case 'myAccount':return account ? {id:BigInt(account.id),version:BigInt(account.version),
      keys:account.keys.map(key=>({toText:()=>key})),recoveryReady:false,recovery:[],createdAt:1n} : missing();
    default:throw Error(method);
  }
}
export async function write(method,...args){
  record(method,args,true);
  if(method!=='redeem')throw Error(method);
  const [code]=args, account=db.accounts[0];
  if(code==='RELK6789' && !db.lost){db.lost=true;save();throw error('unknown','Envoi interrompu.')}
  switch(code){
    case 'ABCD2345':case 'ABCD6789':
      db.accounts.push({id:db.accounts.length+2,version:1,keys:[principal]});break;
    case 'DEVC2345':account.keys.push(principal);account.version++;break;
    case 'RELK2345':case 'LATE2345':case 'RELK6789':
      account.keys=[principal];account.version++;break;
    default:return missing();
  }
  save();
  if(code==='LATE2345')throw error('unknown','Confirmation non reçue.');
  return BigInt(db.accounts.find(a=>a.keys.includes(principal)).id);
}
"""
BUILD = r"""
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
const mock=readFileSync(0,'utf8');
const result=await build({entryPoints:['src/app.js'],format:'iife',bundle:true,write:false,
  plugins:[{name:'registre-simule',setup(b){
    b.onLoad({filter:/\/connection\.js$/},()=>({contents:mock,loader:'js'}));
  }}]});
process.stdout.write(result.outputFiles[0].text);
"""


def html():
    bundle = run(['node', '--input-type=module', '-e', BUILD], cwd=ROOT, input=MOCK,
                 stdout=PIPE, text=True, check=True).stdout
    style = ''.join((ROOT/'src'/file).read_text() for file in ['portail.css', 'accueil.css', 'essai.css'])
    return f"""<!DOCTYPE html><html lang="fr"><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="connect-src 'none'; img-src data:">
      <style>{style.replace('VISUEL_ARCHES','data:,')}</style><div id="page"></div><dialog id="panel"></dialog>
      <div id="toast" hidden></div><script>{bundle}</script></html>"""


def ready(p):
    p.wait_for_selector('body:not([aria-busy])')
    assert p.evaluate('''() => [document.documentElement,document.querySelector("dialog[open]")]
        .every(node => !node || node.scrollWidth <= node.clientWidth+1)''')


def click(p, action, scope=''):
    p.locator(f'{scope} [data-act="{action}"]:visible').first.click()
    ready(p)


def submit(p, form, **values):
    for name, value in values.items():
        p.locator(f'#{form} [name="{name}"]').fill(value)
    p.locator(f'#{form} [type=submit]').click()
    ready(p)


def key(p, slot="appareil"):
    return p.evaluate("""slot=>new Promise((resolve,reject)=>{
      const open=indexedDB.open('labbayk-essai-appareil-v1');
      open.onsuccess=()=>{
        const req=open.result.transaction('coffre').objectStore('coffre').get(slot);
        req.onsuccess=()=>{resolve(req.result?.pub??null);open.result.close()};
        req.onerror=()=>reject(req.error);
      };
    })""", slot)


def first_code(p, code):
    click(p, 'code', 'main')
    expect(p.locator('#entry .note + p')).to_contain_text('huit caractères')
    expect(p.locator('#entry .note')).to_contain_text('clé d’accès est liée à ce navigateur')
    expect(p.locator('#entry [name=code]')).to_have_attribute('aria-describedby', 'code-hint')
    expect(p.locator('#entry #code-hint')).to_have_text(CODE_HINT)
    submit(p, 'entry', code=code)
    expect(p.locator('#accept p')).to_contain_text('clé de ce navigateur')
    expect(p.locator('#accept p + label [name=pin]')).to_be_visible()
    submit(p, 'accept', pin=PIN, again=PIN)


def events(p):
    return p.evaluate('JSON.parse(sessionStorage.mock).events')


def codes(p):
    return [ev['args'] for ev in events(p) if ev['method'] == 'redeem']


@contextmanager
def scenario(browser, content, label, width=360):
    ctx = browser.new_context(viewport={'width':width,'height':740}, offline=True, service_workers='block')
    errors = []

    def route(r):
        if r.request.url == URL:
            return r.fulfill(content_type='text/html', body=content)
        errors.append(r.request.url)
        r.abort()

    ctx.route('**/*', route)
    p = ctx.new_page()
    p.set_default_timeout(12000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    try:
        p.goto(URL)
        ready(p)
        yield p
        assert not errors, errors
        for pin in [PIN, NEW_PIN, RESTART_PIN]:
            assert pin not in str(events(p)), 'Code secret communiqué au registre'
        print('OK', label, flush=True)
    except Exception:
        print(label, errors, p.locator('body').inner_text()[-900:])
        raise
    finally:
        ctx.close()


def check_account(p):
    expect(p.locator('main .profile')).to_contain_text('Compte nº 2')
    expect(p.locator('main .profile + .note')).to_contain_text('Chrome et Samsung Internet')
    expect(p.locator('main .member')).to_contain_text('Commercial')
    expect(p.locator('main .member')).to_contain_text('Agence Essai')
    assert key(p)


def locked_account(p):
    first_code(p, 'ABCD2345')
    check_account(p)
    click(p, 'lock', 'header')
    return key(p)


def unlock(p, pin):
    click(p, 'account', 'header')
    click(p, 'unlock', 'dialog')
    submit(p, 'unlock', pin=pin)


def relink(p, code, expected='2'):
    click(p, 'code', 'main')
    expect(p.locator('#unlock .note + label')).to_contain_text('Code secret de ce navigateur')
    click(p, 'forgot', 'dialog')
    expect(p.locator('#relink .note').first).to_contain_text('Chrome et Samsung Internet')
    expect(p.locator('#relink #code-hint')).to_have_text(CODE_HINT)
    submit(p, 'relink', expected=expected, code=code)
    submit(p, 'accept', pin=NEW_PIN, again=NEW_PIN)


def resume(p, pin=NEW_PIN):
    p.reload()
    ready(p)
    click(p, 'account', 'header')
    click(p, 'resume', 'dialog')
    submit(p, 'resume', pin=pin)


def confirm(p, old, new_pin=NEW_PIN):
    expect(p.locator('#replace')).to_contain_text('Agence Essai')
    expect(p.locator('#replace')).to_contain_text('Commercial')
    assert key(p) == old
    pending = key(p, 'en-attente')
    assert pending and pending != old
    submit(p, 'replace')
    check_account(p)
    assert key(p) == pending and key(p, 'en-attente') is None
    click(p, 'lock', 'header')
    unlock(p, PIN)
    expect(p.locator('#unlock #error')).to_be_visible()
    submit(p, 'unlock', pin=new_pin)
    check_account(p)


def forgotten_pending(browser, content):
    # Même oubli après un refus et après une réponse perdue. Dans ce dernier
    # cas, le registre a déjà coupé les anciennes clés du compte.
    for existing, code in [(False, 'REFU2345'), (True, 'REFU2345'), (True, 'LATE2345')]:
        label = 'Secret provisoire oublié · ' + ('coffre existant' if existing else 'navigateur vierge')
        label += ' · réponse perdue' if code == 'LATE2345' else ' · refus'
        with scenario(browser, content, label, 320) as p:
            old = locked_account(p) if existing else None
            if existing:
                relink(p, code)
            else:
                first_code(p, code)
            pending = key(p, 'en-attente')
            assert pending and pending != old
            sent = codes(p)
            resume(p, '908374')
            expect(p.locator('#resume #error')).to_be_visible()
            click(p, 'forgot-pending', '#resume')
            expect(p.locator('#abandon .warn')).to_be_visible()
            click(p, 'close', 'dialog')
            assert key(p, 'en-attente') == pending and key(p) == old
            click(p, 'code', 'main')
            click(p, 'forgot-pending', '#resume')
            box = p.locator('#abandon [name=understood]')
            assert box.evaluate('el => el.required && !el.checked && !el.checkValidity()')
            assert not p.locator('#abandon [name=pin]').count()
            box.check()
            submit(p, 'abandon')
            assert key(p, 'en-attente') is None and key(p) == old
            assert codes(p) == sent and not p.locator('main .profile').count()
            click(p, 'forgot' if existing else 'code', 'dialog')
            if existing:
                submit(p, 'relink', expected='2', code='RELK2345')
            else:
                submit(p, 'entry', code='ABCD2345')
            submit(p, 'accept', pin=RESTART_PIN, again=RESTART_PIN)
            if existing:
                confirm(p, old, RESTART_PIN)
            check_account(p)
            assert key(p) != pending and key(p, 'en-attente') is None
            assert codes(p) == sent + [['RELK2345' if existing else 'ABCD2345']]


def run_tests(browser, content):
    with scenario(browser, content, 'Premier code refusé, puis invitation valide', 320) as p:
        click(p, 'code', 'main')
        for symbol in '0O1I':
            submit(p, 'entry', code='ABCD234' + symbol)
            expect(p.locator('#entry #error')).to_contain_text(CODE_HINT)
        assert not codes(p)
        click(p, 'close', 'dialog')
        first_code(p, 'REFU2345')
        expect(p.locator('dialog')).to_contain_text('nouveau code')
        assert key(p) is None
        pending = key(p, 'en-attente')
        assert pending
        assert codes(p) == [['REFU2345']]
        resume(p, PIN)
        expect(p.locator('#retry #code-hint')).to_have_text(CODE_HINT)
        submit(p, 'retry', code='ABCD2345')
        check_account(p)
        assert codes(p) == [['REFU2345'], ['ABCD2345']]
        attempts = [ev['principal'] for ev in events(p) if ev['method'] == 'redeem']
        assert attempts[0] == attempts[1]
        trace = [ev['method'] for ev in events(p)]
        assert 'myAccount' in trace[trace.index('redeem'):trace.index('redeem', trace.index('redeem')+1)]
        assert key(p) == pending and key(p, 'en-attente') is None

    with scenario(browser, content, 'Annulation avant envoi et refus sans perte du coffre existant') as p:
        old = locked_account(p)
        unlock(p, NEW_PIN)
        expect(p.locator('#unlock #error')).to_contain_text('agence')
        click(p, 'forgot', 'dialog')
        submit(p, 'relink', expected='2', code='RELK2345')
        click(p, 'close', 'dialog')
        assert key(p) == old and codes(p) == [['ABCD2345']]
        assert key(p, 'en-attente') is None
        relink(p, 'REFU2345')
        assert key(p) == old
        assert codes(p) == [['ABCD2345'], ['REFU2345']]
        p.reload()
        ready(p)
        unlock(p, PIN)
        check_account(p)

    for code, expected, label in [
        ('ABCD6789', '3', 'Invitation consommée, compte créé distinct du compte existant'),
        ('DEVC2345', '2', 'Ajout d’appareil, anciennes clés conservées'),
        ('RELK2345', '3', 'Rattachement à un autre numéro que celui demandé'),
    ]:
        with scenario(browser, content, label) as p:
            old = locked_account(p)
            relink(p, code, expected)
            assert codes(p) == [['ABCD2345'], [code]]
            expect(p.locator('dialog')).to_contain_text('Accès non remplacé')
            assert not p.locator('#replace').count()
            assert not p.locator('main .profile').count()
            assert key(p) == old
            if code != 'RELK2345':
                click(p, 'discard', 'dialog')
                assert key(p, 'en-attente') and key(p) == old
                submit(p, 'discard')
                assert not key(p, 'en-attente') and key(p) == old
                p.reload()
                ready(p)
                unlock(p, PIN)
                check_account(p)

    with scenario(browser, content, 'Rattachement, fermeture avant validation locale puis reprise', 320) as p:
        old = locked_account(p)
        relink(p, 'RELK2345')
        expect(p.locator('#replace')).to_be_visible()
        click(p, 'close', 'dialog')
        assert key(p) == old
        resume(p)
        confirm(p, old)
        assert codes(p) == [['ABCD2345'], ['RELK2345']]

    with scenario(browser, content, 'Rôle modifié avant la confirmation locale') as p:
        old = locked_account(p)
        relink(p, 'RELK2345')
        expect(p.locator('#replace')).to_contain_text('Commercial')
        p.evaluate("window.mockRole = 'readOnly'")
        submit(p, 'replace')
        expect(p.locator('dialog')).to_contain_text('changé')
        assert key(p) == old and key(p, 'en-attente')
        assert codes(p) == [['ABCD2345'], ['RELK2345']]

    with scenario(browser, content, 'Réponse perdue après rattachement, lecture sans second envoi') as p:
        old = locked_account(p)
        relink(p, 'LATE2345')
        assert key(p) == old
        pending = key(p, 'en-attente')
        assert pending and pending != old
        before = len(events(p))
        resume(p)
        assert any(ev['method'] == 'myAccount' for ev in events(p)[before:])
        assert key(p, 'en-attente') == pending
        confirm(p, old)
        assert codes(p) == [['ABCD2345'], ['LATE2345']]

    with scenario(browser, content, 'Envoi interrompu avant traitement, seul le même code est accepté') as p:
        old = locked_account(p)
        relink(p, 'RELK6789')
        pending = key(p, 'en-attente')
        assert pending and key(p) == old
        resume(p)
        submit(p, 'retry', code='ABCD6789')
        assert codes(p) == [['ABCD2345'], ['RELK6789']]
        assert key(p) == old and key(p, 'en-attente') == pending
        submit(p, 'retry', code='RELK6789')
        assert codes(p) == [['ABCD2345'], ['RELK6789'], ['RELK6789']]
        assert key(p, 'en-attente') == pending
        confirm(p, old)

    forgotten_pending(browser, content)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,
            args=['--no-sandbox','--disable-background-networking'])
        run_tests(browser, html())
        browser.close()
