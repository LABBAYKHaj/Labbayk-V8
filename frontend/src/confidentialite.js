import {I} from './icons.js';

const hash='#confidentialite';
export const privacyLink=`<a class="privacy-link" href="${hash}" aria-haspopup="dialog">${I('shield',16)}Confidentialité</a>`;

// La notice est autonome. Une ouverture directe attend sa fermeture avant
// d'initialiser l'application. Aucune lecture du compte ou du coffre ici.
export function installPrivacy(enabled,start){
  let notice=null;
  function open(){
    if(notice)return;
    const sheet=document.createElement('dialog');
    notice=sheet;
    sheet.id='confidentialite';
    sheet.setAttribute('aria-labelledby','privacyTitle');
    sheet.innerHTML=`<div class="dhead">
      <h2 id="privacyTitle" tabindex="-1" autofocus>Confidentialité</h2>
      <button type="button" class="icon" data-privacy-close aria-label="Fermer la notice">${I('close',19)}</button>
    </div>
    <article class="privacy-content">
      <p class="privacy-intro"><strong>Données fictives uniquement</strong>Le propriétaire de LABBAYK V8 gère cet essai des comptes et des droits d’accès.${enabled?'':' Cette version hors ligne ne contacte pas le registre.'}</p>
      <section><h3>Sur le réseau d’essai</h3>
        <p>Le registre conserve les identifiants techniques réels, les comptes, numéros fictifs, rôles, invitations et le journal des actions. Le témoin garde les opérations en attente et la dernière décision.</p>
        <p>Les fiches d’agence publiées sont consultables sans compte lorsque le propriétaire autorise la visite libre. Sinon, seuls les comptes autorisés peuvent y accéder. Les accès privés dépendent des droits de chacun.</p>
      </section>
      <section><h3>Dans ce navigateur</h3>
        <p>Votre code secret reste sur cet appareil. Ce navigateur garde la clé chiffrée de votre accès et, pendant un rattachement ou une inscription par code, une clé provisoire chiffrée. Il peut aussi conserver un compteur de questions et vos préférences de taille et de police. L’Assistance IA répond localement, sans modèle externe.</p>
      </section>
      <section><h3>Effacement</h3>
        <p>Les comptes et le journal ne s’effacent pas automatiquement. Demandez l’effacement au propriétaire par réponse privée à votre invitation, sans joindre de code.</p>
        <p>Vérifiez votre moyen de secours avant d’effacer les données du site. Vous perdrez votre clé locale. Le compte restera sur le serveur.</p>
      </section>
    </article>`;
    sheet.querySelector('[data-privacy-close]').addEventListener('click',()=>sheet.close());
    sheet.addEventListener('close',()=>{
      sheet.remove();
      notice=null;
      if(location.hash===hash){
        try{history.replaceState(history.state,'',location.href.split('#')[0])}
        catch{location.hash=''}
      }
      if(start){start();start=null}
    },{once:true});
    document.body.append(sheet);
    sheet.showModal();
  }
  // Garder le formulaire courant intact, y compris en milieu de saisie.
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    if(e.target.closest('a.privacy-link')){e.preventDefault();open()}
  });
  addEventListener('hashchange',()=>location.hash===hash?open():notice?.close());
  if(location.hash===hash)open();
  else {start();start=null}
}
