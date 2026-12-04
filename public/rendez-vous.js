'use strict';
/* ===== Page du tuteur : choisir le rendez-vous de bilan de stage parmi les dates du professeur =====
 * Lien reçu par SMS ou e-mail, sans compte : rendez-vous.html#<identifiant de 16 caractères>. */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const API = (window.STAGES_API || '').trim();
const id = (/^#([a-f0-9]{16})/i.exec(location.hash) || ['', ''])[1].toLowerCase();
const ERREURS = { lien_expire: 'Ce rendez-vous a été annulé ou le lien n’est plus valable. Contactez le professeur ou le lycée.', deja_choisi: 'Le rendez-vous a déjà été validé.',
  creneau_pris: 'Cette date n’est plus disponible : choisissez-en une autre.', trop_essais: 'Trop d’essais : réessayez dans un quart d’heure.', invalide: 'Écrivez vos disponibilités.' };
async function api(p, b) {
  let s, j;
  try {
    const r = API ? await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ m: 'POST', p, b }) })
      : await fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    j = await r.json(); s = r.status; if (API) { s = j.s; j = j.d; }
  } catch { throw new Error('Serveur injoignable : vérifiez votre connexion Internet puis réessayez.'); }
  if (s < 200 || s >= 300) throw Object.assign(new Error(ERREURS[j && j.erreur] || 'Erreur du serveur, réessayez plus tard.'), { code: j && j.erreur });
  return j;
}
const quand = c => new Date(c.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + (c.heure ? ' à ' + c.heure.replace(':', ' h ') : '');
const carte = (titre, html) => { $('#app').innerHTML = `<section class="carte"><h1 style="margin-top:0">${titre}</h1>${html}</section>`; window.scrollTo(0, 0); };
const erreur = m => { const z = $('#erreur'); if (z) { z.textContent = m; z.hidden = !m; } };

// Envoi d'un formulaire : bouton bloqué pendant l'attente ; si la situation a changé, la page est relue.
async function envoyer(f, fn) {
  const b = f.querySelector('button'), texte = b.textContent; if (b.disabled) return;
  b.disabled = true; b.textContent = 'Envoi…'; erreur('');
  try { await fn(); } catch (e) {
    b.disabled = false; b.textContent = texte;
    if (e.code === 'creneau_pris' || e.code === 'deja_choisi') await ouvrir();
    erreur(e.message);
  }
}
function afficher(d) {
  if (d.choisi) return carte('✅ Rendez-vous validé', `<p class="rdv-date">${esc(quand(d.choisi))}</p><p>📍 ${esc(d.ou)}</p>
    <p>Bilan du stage de <b>${esc(d.eleve)}</b> avec ${esc(d.prof)}.</p><p>Merci. En cas d’empêchement, prévenez le professeur ou le lycée.</p>`);
  const n = d.creneaux.length;
  carte('🗓️ Bilan de stage', `<p><b>${esc(d.prof)}</b>, professeur, souhaite vous rencontrer afin de faire le bilan du stage de <b>${esc(d.eleve)}</b>.</p><p>📍 ${esc(d.ou)}</p>
    ${n ? `<form id="choix"><fieldset class="creneaux"><legend>${n > 1 ? 'Choisissez la date qui vous convient' : 'Date proposée'}</legend>
      ${d.creneaux.map((c, i) => `<label class="creneau"><input type="radio" name="c" value="${i}" ${n === 1 ? 'checked' : ''} required><span>${esc(quand(c))}</span></label>`).join('')}</fieldset>
      <button class="btn" style="width:100%">✅ Valider ce rendez-vous</button></form>` : '<p><b>Les dates proposées ne sont plus disponibles.</b> Indiquez vos disponibilités au professeur.</p>'}
    <p id="erreur" class="alerte attention petit" role="alert" hidden></p>
    <details ${n ? '' : 'open'}><summary>${n ? 'Aucune date ne me convient' : 'Mes disponibilités'}</summary><form id="autre">
      <label>Vos disponibilités<textarea id="msg" rows="3" maxlength="300" required placeholder="Plutôt le jeudi après-midi, ou le vendredi matin…"></textarea></label>
      <button class="btn sec" style="margin-top:8px">Envoyer au professeur</button></form></details>`);
  if (n) $('#choix').onsubmit = ev => {
    ev.preventDefault(); const c = d.creneaux[+$('input[name=c]:checked').value];
    envoyer(ev.target, async () => afficher(await api('/api/public/rdv/choisir', { id, date: c.date, heure: c.heure })));
  };
  $('#autre').onsubmit = ev => {
    ev.preventDefault(); const message = $('#msg').value.trim();
    envoyer(ev.target, async () => { await api('/api/public/rdv/autre', { id, message }); carte('Message envoyé', '<p>Vos disponibilités sont transmises au professeur, qui vous recontactera. Merci.</p>'); });
  };
}
async function ouvrir() {
  if (!id) return carte('Lien incomplet', '<p>Le lien n’a pas été ouvert en entier. Touchez-le à nouveau, ou copiez-le en entier dans le navigateur.</p>');
  try { afficher(await api('/api/public/rdv/lire', { id })); } catch (e) { carte('Lien indisponible', `<p>${esc(e.message)}</p>`); }
}
window.addEventListener('hashchange', () => location.reload());
ouvrir();
