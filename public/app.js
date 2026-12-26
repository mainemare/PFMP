'use strict';
/* ===== Suivi des stages — partie commune + espace élève ===== */

const S = {
  token: localStorage.getItem('stages_token') || '', user: null, vue: '', auth: 'connexion', pubClasses: [],
  classes: [], entreprises: [], profs: [],
  el: null, offset: 0,                                   // élève
  eleves: [], dossier: null, onglet: 'synthese', qEnt: '', secteurBase: '', fc: { secteur: '', classe: '', statut: '', toutes: false, moi: false }, f: { classe: '', niveau: '', q: '', urg: false }, // prof
};
const A = {}, C = {}, I = {};   // actions (clic), changements, saisies

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const maintenant = () => new Date().toISOString();
const fmt = s => s ? s.slice(0, 10).split('-').reverse().join('/') : '…';
const fmtDT = s => { const d = new Date(s); return d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
const jours = s => s ? Math.round((new Date(s + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5) : null;
const nomComplet = u => `${u.prenom} ${u.nom}`.trim();
const initiales = s => String(s || '').trim().toUpperCase().replace(/[^A-ZÀ-ÖØ-Þ]/g, '').slice(0, 2);

const ERR = {
  identifiants: 'Identifiant ou mot de passe incorrect.', identifiant_pris: 'Cet identifiant est déjà utilisé.',
  identifiant_invalide: 'Identifiant : 3 à 40 caractères (lettres sans accent, chiffres, point, tiret).',
  motdepasse_court: 'Le mot de passe doit contenir au moins 6 caractères.', code_prof: 'Code professeur incorrect.',
  classe_requise: 'Choisis ta classe.', nom_requis: 'Nom et prénom sont obligatoires.', interdit: 'Action non autorisée.',
  ancien_incorrect: 'Le mot de passe actuel est incorrect.', tel_invalide: 'Numéro de téléphone invalide.', email_pris: 'Cette adresse e-mail est déjà utilisée par un autre compte.', lien_reinit: 'Ce lien a expiré ou a déjà servi : refais une demande de nouveau mot de passe.',
  code_eleve: 'Code d’inscription élève incorrect : demande-le à ton professeur.', code_ddfpt: 'Code DDFPT incorrect.', code_chef: 'Code « chef d’établissement » incorrect.', convention_deja_signee: 'Cette convention a déjà été signée : elle ne peut plus être recréée. Demande à ton professeur référent de l’annuler si elle doit être corrigée.', convention_introuvable: 'Convention introuvable (elle a peut-être été annulée).', convention_indisponible: 'Les conventions ne sont disponibles qu’avec la version Google de l’application.', pas_lecteur: 'Votre compte ne permet pas d’ouvrir cette convention.', classe_autre_referent: 'Cette classe a d’autres professeurs référents : seuls eux (ou le DDFPT) peuvent la modifier.', nom_initiales: 'Pour le nom, indique seulement les 2 premières lettres.', referent_sans_email: 'Ton professeur référent n’a pas encore indiqué son adresse e-mail dans l’application.', pas_de_referent: 'Aucun professeur référent n’est désigné pour ta classe.', envoi_impossible: 'L’e-mail n’a pas pu être envoyé (service de messagerie indisponible).', envoi_indisponible: 'L’envoi par e-mail n’est pas disponible avec ce serveur.', email_invalide: 'Adresse e-mail invalide.', trop_gros: 'Fichier trop volumineux.', trop_essais: 'Trop de tentatives. Réessaie dans quelques minutes.', pas_un_pdf: 'Ce fichier n’est pas un PDF valide.', lba_non_configure: 'La clé de l’API apprentissage n’est pas configurée (LBA_API_KEY).', lba_cle: 'L’API apprentissage refuse la clé : vérifiez LBA_API_KEY.', lba_recherche: 'La recherche des offres en apprentissage a échoué : réessayez plus tard.', ft_non_configure: 'La connexion à France Travail n’est pas configurée (FT_CLIENT_ID et FT_CLIENT_SECRET dans les propriétés du script).', ft_identifiants: 'France Travail refuse les identifiants : vérifiez FT_CLIENT_ID, FT_CLIENT_SECRET et l’abonnement à l’API Offres d’emploi.', ft_recherche: 'La recherche France Travail a échoué : réessayez plus tard.', ft_indisponible: 'L’import France Travail n’est disponible qu’avec la version Google.', lien_expire: 'Ce lien a expiré ou a été annulé.', deja_signe: 'Ce protocole a déjà été signé.', protosig_indisponible: 'La signature à distance n’est disponible qu’avec la version Google de l’application.', mission_indisponible: 'Les ordres de mission ne sont disponibles qu’avec la version Google de l’application.', fichier_indisponible: 'Le dépôt de documents n’est disponible qu’avec la version Google de l’application.',
  creneaux_passes: 'Les dates proposées sont passées ou déjà prises par une autre de vos visites : proposez-en d’autres.', deja_choisi: 'Ce rendez-vous est déjà validé : rechargez la page.',
  agenda_indisponible: 'L’agenda en ligne n’est disponible qu’avec la version Google de l’application.',
  passe_invalide: 'L’ouverture depuis l’atelier a expiré : reviens dans l’atelier et touche de nouveau l’icône PFMP.', passe_role: 'Ce compte ne correspond pas : un élève ne peut relier qu’un compte élève, un professeur qu’un compte professeur ou DDFPT.',
  non_connecte: 'Session expirée, reconnecte-toi.', introuvable: 'Élément introuvable.',
};
const NIV = [
  { l: 'Pas de recherche', c: '#dc2626' }, { l: 'Un peu de recherche', c: '#ea580c' }, { l: 'Recherche active', c: '#ca8a04' },
  { l: 'Rendez-vous obtenu', c: '#2563eb' }, { l: 'Protocole signé', c: '#0d9488' }, { l: 'Convention signée', c: '#16a34a' },
];
const STATUTS = {
  a_appeler: ['À appeler', '#64748b'], sans_reponse: ['Appelé – pas de réponse', '#b45309'], a_rappeler: ['À rappeler / relancer', '#b45309'],
  attente: ['En attente de leur réponse', '#2563eb'], refus: ['Refus', '#b91c1c'], rdv: ['Rendez-vous obtenu', '#7c3aed'],
  protocole: ['Accord – protocole signé', '#0d9488'], convention: ['Convention signée', '#15803d'],
};
const DEF = {
  // Données minimales : prénom + 2 premières lettres du nom, pas d'e-mail ni de téléphone.
  profil: () => ({ nom: '', prenom: '', classeId: '', residences: [], nbSuggestions: 8 }),
  // CV et lettre : le PDF est dans un dossier privé du Drive de l'application ; ici, le suivi et les annotations du professeur.
  cv: () => ({ deposeLe: null, fichierLe: null, taille: 0, aRelire: false, valide: false, correction: null, annotations: null }),
  lettre: () => ({ deposeLe: null, fichierLe: null, taille: 0, aRelire: false, valide: false, correction: null, annotations: null }),
  memento: () => ({ accroche: '', perso: '', pro: '', motsCles: '', aRelire: false, valide: false, correction: null }),
  demandes: () => ({ liste: [] }),
  journal: () => ({ evenements: [] }),
  etat: () => ({ conseilsLus: [] }),
  prof: () => ({ conseils: [], propositions: [], niveauForce: null, dates: null, urgence: null, validations: {}, visites: [], bord: {}, dispensePhoto: null, portfolio: null }),
  bord: () => ({ jours: {} }),
  portfolio: () => ({}),
  // Attestation de stage signée (photo ou PDF) : même dépôt que le CV, dans le dossier privé du Drive.
  attestation: () => ({ deposeLe: null, fichierLe: null, taille: 0, aRelire: false, valide: false, correction: null, annotations: null }),
};
const normaliser = docs => { const o = {}; for (const k in DEF) o[k] = Object.assign(DEF[k](), (docs && docs[k]) || {}); return o; };
const CHAMPS = {
  memento: [['accroche', 'Ma phrase d’accroche au téléphone', 'Bonjour, je m’appelle (prénom)… Je suis élève en … Je vous appelle car je recherche un stage du … au …', 3],
    ['perso', 'Me présenter personnellement', 'Qui je suis, mes qualités, ce que j’aime faire…', 4],
    ['pro', 'Me présenter professionnellement', 'Ma formation, mon projet, ce que je sais faire, pourquoi cette entreprise m’intéresse…', 4],
    ['motsCles', 'Mes mots-clés à ne pas oublier', 'dates du stage · durée · convention · à qui envoyer mon CV · merci · au revoir', 3]],
};
// Professeurs référents d'une classe (plusieurs possibles ; referentId reste pour les anciennes données).
const referentsDe = cl => !cl ? [] : cl.referentIds && cl.referentIds.length ? cl.referentIds : cl.referentId ? [cl.referentId] : [];
const nomsReferents = cl => referentsDe(cl).map(id => { const p = (S.profs || []).find(x => x.id === id); return p ? nomComplet(p) : ''; }).filter(Boolean).join(', ');
// Un professeur ne voit que les classes dont il est référent (et celles sans référent) ; le DDFPT voit tout.
// Classes dont le professeur est référent (ou sans référent) : lui seul peut les modifier.
const classesReferent = () => S.user && S.user.role === 'prof' ? S.classes.filter(c => { const r = referentsDe(c); return !r.length || r.includes(S.user.id); }) : S.classes;
// Classes affichées : en plus, celles où un élève lui est confié pour la visite de stage.
const classesVisibles = () => S.user && S.user.role === 'prof' ? S.classes.filter(c => classesReferent().includes(c) || Object.values(c.visiteurs || {}).includes(S.user.id)) : S.classes;
const TITRES = { cv: 'CV', lettre: 'Lettre de motivation', memento: 'Memento d’appel', attestation: 'Attestation de stage' };

/* ---------- Serveur ---------- */
// Deux modes : API Google Apps Script (STAGES_API renseignée dans config.js, pages sur GitHub Pages)
// ou serveur classique (server.js / serveur.ps1) qui sert aussi les pages.
const API_GOOGLE = (window.STAGES_API || '').trim();
let requetesEnCours = 0;   // barre de chargement en haut de l'écran tant qu'une requête est en cours
function chargement(delta) { requetesEnCours += delta; document.body.classList.toggle('charge', requetesEnCours > 0); }
async function api(method, url, body) {
  chargement(1);
  try { return await appelApi(method, url, body); } finally { chargement(-1); }
}
async function appelApi(method, url, body) {
  let statut, j = null;
  try {
    if (API_GOOGLE) {
      // Requête « simple » (text/plain) : seule forme acceptée par Apps Script depuis un autre site.
      const r = await fetch(API_GOOGLE, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ m: method, p: url, t: S.token, b: body }) });
      const rep = await r.json(); statut = rep.s; j = rep.d;
    } else {
      const headers = { 'Content-Type': 'application/json' };
      if (S.token) headers.Authorization = 'Bearer ' + S.token;
      const r = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const t = await r.text(); statut = r.status;
      try { j = t ? JSON.parse(t) : null; } catch { /* réponse non JSON */ }
    }
  } catch { throw Object.assign(new Error('Serveur injoignable. Vérifie ta connexion Internet.'), { reseau: true }); }
  if (statut < 200 || statut >= 300) {
    if (statut === 401 && S.user) { sessionFermee(); render(); }
    throw Object.assign(new Error(ERR[j && j.erreur] || 'Erreur du serveur.'), { statut });
  }
  return j;
}
const getDoc = k => api('GET', '/api/doc/' + k);
const putDoc = (k, v) => api('PUT', '/api/doc/' + k, v);
const sauver = section => putDoc(`eleve/${S.user.id}/${section}`, S.el[section]);
function journal(texte) {
  const j = S.el.journal; j.evenements.push({ date: maintenant(), texte });
  j.evenements = j.evenements.slice(-150);
  sauver('journal').catch(() => {});
}
function sessionFermee() { try { if (S.user) sessionStorage.removeItem('stages_kek_' + S.user.id); } catch { /* */ } S.auth = 'connexion'; S.token = ''; S.user = null; S.vue = ''; S.el = null; S.eleves = []; S.dossier = null; localStorage.removeItem('stages_token'); modal(''); }

/* ---------- Calculs ---------- */
function dist(a, b) {
  const R = 6371, rad = x => x * Math.PI / 180, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Seuils de la recherche : « active » à partir de 10 entreprises contactées, « très active » à partir de 20.
const SEUIL_ACTIVE = 10, SEUIL_TRES_ACTIVE = 20;
/* ---------- Périodes de stage : chaque période a sa propre recherche ----------
 * Une demande appartient à une période (periodeId) ; les anciennes demandes sans période sont rangées
 * dans la période en cours au moment de leur création. Le niveau se calcule période par période. */
const cleP = p => p.id || p.debut;
const classeEleve = d => S.classes.find(c => c.id === d.profil.classeId);
function periodesEleve(d) { const cl = classeEleve(d); return cl && cl.periodes ? cl.periodes.filter(x => x.debut).sort((a, b) => a.debut.localeCompare(b.debut)) : []; }
function periodeActive(d) { const p = periodeCourante(classeEleve(d)); return p ? cleP(p) : ''; }
// Période où l'élève ajoute ses entreprises : celle ouverte dans « Mes appels » si elle n'est pas terminée, sinon la période en cours.
function periodeCible(d) {
  const p = S.periodeVue && periodesEleve(d).find(x => cleP(x) === S.periodeVue);
  return p && (p.fin || p.debut) >= today() ? cleP(p) : periodeActive(d);
}
function periodeDeDemande(d, x) {
  const ps = periodesEleve(d); if (!ps.length) return '';
  if (x.periodeId && ps.some(p => cleP(p) === x.periodeId)) return x.periodeId;
  const j = String(x.creeLe || '').slice(0, 10) || today();
  return cleP(ps.find(p => (p.fin || p.debut) >= j) || ps[ps.length - 1]);
}
const demandesP = (d, k = periodeActive(d)) => k ? d.demandes.liste.filter(x => periodeDeDemande(d, x) === k) : d.demandes.liste;
const nbContactees = (d, k) => demandesP(d, k).filter(x => x.statut !== 'a_appeler').length;
// Niveau fixé par un professeur : il ne vaut que pour la période où il a été fixé.
const niveauForceDe = (d, k = periodeActive(d)) => d.prof.niveauForce != null && (d.prof.niveauForceP || periodeActive(d)) === k ? d.prof.niveauForce : null;
function niveauAuto(d, k) {
  const l = demandesP(d, k), a = s => l.some(x => x.statut === s);
  if (a('convention')) return 5; if (a('protocole')) return 4; if (a('rdv')) return 3;
  if (nbContactees(d, k) >= SEUIL_ACTIVE) return 2;
  return l.length ? 1 : 0;
}
const tresActive = d => niveau(d) === 2 && nbContactees(d) >= SEUIL_TRES_ACTIVE;
const niveau = (d, k) => { const f = niveauForceDe(d, k); return f != null ? f : niveauAuto(d, k); };
function periodeCourante(cl) {
  if (!cl || !cl.periodes) return null;
  const p = cl.periodes.filter(x => x.debut).sort((a, b) => a.debut.localeCompare(b.debut));
  return p.find(x => (x.fin || x.debut) >= today()) || p[p.length - 1] || null;
}
function datesEleve(d) {
  const p = periodeCourante(S.classes.find(c => c.id === d.profil.classeId)), o = d.prof.dates;
  if (o && o.debut) return { debut: o.debut, fin: o.fin || o.debut, derog: true, motif: o.motif || '', label: p ? p.label : '' };
  return p ? { debut: p.debut, fin: p.fin || p.debut, derog: false, label: p.label } : null;
}
function enUrgence(d) {
  const dt = datesEleve(d);
  return !!dt && jours(dt.debut) <= 10 && dt.fin >= today() && niveau(d) < 5;
}
// d (facultatif) : dossier de l'élève, pour afficher « Recherche très active » au niveau 2.
function barre(n, compact, d, k) {
  const c = NIV[n].c, tres = d && n === 2 && nbContactees(d, k) >= SEUIL_TRES_ACTIVE, l = tres ? '🔥 Recherche très active' : NIV[n].l;
  return `<div class="barre${compact ? ' compact' : ''}${tres ? ' tres' : ''}" role="img" aria-label="Niveau ${n} sur 5 : ${l}"><div class="segs">${[1, 2, 3, 4, 5].map(i => `<i style="${i <= n ? `background:${c}` : ''}"></i>`).join('')}</div><span style="color:${c}"><b>${n}</b> · ${l}</span></div>`;
}
// Texte d'encouragement selon le nombre d'entreprises contactées.
function progressionRecherche(d) {
  const k = nbContactees(d);
  if (niveau(d) > 2 || niveauForceDe(d) != null) return '';   // niveau fixé par un professeur : pas de message contradictoire
  const s = k > 1 ? 's' : '';
  if (k >= SEUIL_TRES_ACTIVE) return `📞 <b>${k}</b> entreprise${s} contactée${s} : bravo, ta recherche est très active !`;
  if (k >= SEUIL_ACTIVE) return `📞 <b>${k}</b> entreprise${s} contactée${s} : encore <b>${SEUIL_TRES_ACTIVE - k}</b> pour une recherche très active.`;
  return `📞 <b>${k}</b> entreprise${s} contactée${s} : encore <b>${SEUIL_ACTIVE - k}</b> pour une recherche active.`;
}

/* ---------- Localisation des adresses (Base Adresse Nationale) ---------- */
// commune = true : ne cherche que des communes (pour les élèves, on n'enregistre jamais d'adresse précise).
async function geocoder(q, commune) {
  for (const u of ['https://data.geopf.fr/geocodage/search?limit=5', 'https://api-adresse.data.gouv.fr/search/?limit=5']) {
    try {
      const r = await fetch(u + (commune ? '&type=municipality' : '') + '&q=' + encodeURIComponent(q)); if (!r.ok) continue;
      const j = await r.json();
      return (j.features || []).filter(f => !commune || f.properties.type === 'municipality')
        .map(f => ({ label: commune ? `${f.properties.city || f.properties.label} (${f.properties.postcode || ''})` : f.properties.label, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }));
    } catch { /* essai suivant */ }
  }
  throw new Error('Service de localisation injoignable (connexion Internet nécessaire).');
}
async function assurerGeo(o) {
  if (o.lat != null || !o.adresse) return;
  try { const r = await geocoder(o.adresse); if (r.length) { o.lat = r[0].lat; o.lon = r[0].lon; } } catch { /* restera non localisée */ }
}
function champGeo(p, adresse, lat, lon, commune) {
  const ok = lat != null && lat !== '', quoi = commune ? 'Commune' : 'Adresse ou commune';
  return `<div class="geo"><div class="ligne"><input id="${p}_adr" class="geo-adr" data-p="${p}" value="${esc(adresse)}" placeholder="${commune ? 'Nom de la commune (pas d’adresse)' : quoi}" aria-label="${quoi}">
    <button type="button" class="btn sec" data-a="geo" data-p="${p}" ${commune ? 'data-commune="1"' : ''}>📍&nbsp;Localiser</button></div>
    <input type="hidden" id="${p}_lat" value="${ok ? lat : ''}"><input type="hidden" id="${p}_lon" value="${ok ? lon : ''}">
    <div class="geo-etat" id="${p}_etat">${ok ? '✔ Localisée' : `Saisis ${commune ? 'le nom de la commune' : 'l’adresse'} puis clique sur « Localiser ».`}</div></div>`;
}
const lireGeo = p => ({ adresse: val(p + '_adr'), lat: val(p + '_lat') === '' ? null : +val(p + '_lat'), lon: val(p + '_lon') === '' ? null : +val(p + '_lon') });
A.geo = async el => {
  const p = el.dataset.p, q = val(p + '_adr'), etat = $('#' + p + '_etat');
  if (q.length < 3) { etat.textContent = 'Saisis au moins 3 caractères.'; return; }
  etat.textContent = 'Recherche…';
  try {
    const res = await geocoder(q, !!el.dataset.commune);
    etat.innerHTML = res.length ? 'Choisis dans la liste :' + res.map(r => `<button type="button" class="lien" data-a="geoChoix" data-p="${p}" data-lat="${r.lat}" data-lon="${r.lon}" data-label="${esc(r.label)}">${esc(r.label)}</button>`).join('') : (el.dataset.commune ? 'Aucune commune trouvée : saisis seulement le nom de la commune.' : 'Aucune adresse trouvée.');
  } catch (e) { etat.textContent = e.message; }
};
A.geoChoix = el => {
  const p = el.dataset.p;
  $('#' + p + '_adr').value = el.dataset.label; $('#' + p + '_lat').value = el.dataset.lat; $('#' + p + '_lon').value = el.dataset.lon;
  $('#' + p + '_etat').textContent = '✔ Localisée';
};

/* ---------- Interface générale ---------- */
function toast(msg, err) {
  const t = $('#toast'); t.innerHTML = `<div class="${err ? 'err' : ''}" role="status">${esc(msg)}</div>`;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.innerHTML = ''; }, err ? 5000 : 2500);
}
function modal(html, large) {
  $('#modal').innerHTML = html ? `<div class="overlay" data-a="fond"><div class="fenetre${large ? ' large' : ''}" role="dialog" aria-modal="true"><button class="fermer" data-a="fermerModal" aria-label="Fermer">✕</button>${html}</div></div>` : '';
}
A.fermerModal = () => modal('');
A.fond = (el, ev) => { if (ev.target === el) { if (el.dataset.dossier) { S.dossier = null; render(); } else modal(''); } };
A.aller = el => { S.vue = el.dataset.v; S.offset = 0; S.dossier = null; modal(''); render(); window.scrollTo(0, 0); };
A.deconnexion = async () => { try { await api('POST', '/api/deconnexion'); } catch { /* déjà fermée */ } sessionFermee(); await chargerPublic(); render(); };

function render() {
  const app = $('#app');
  if (!S.user) { app.innerHTML = vueAuth(); return; }
  const prof = S.user.role !== 'eleve';   // personnel : professeur ou DDFPT
  if (carte) { carte.remove(); carte = null; }
  if (typeof fermerCarteProf === 'function') fermerCarteProf();
  const ph = !prof && S.vue !== 'fin' && PHASES.find(p => p.id === phaseDeVue(S.vue));
  app.innerHTML = entete(prof) + `<main class="${prof ? 'console' : 'ph-' + (S.vue === 'fin' ? 'fin' : phaseDeVue(S.vue) || 'accueil')}">${ph ? `<div class="bandeau-phase" style="--ph:${ph.c}"><span>${ph.n}</span><div><b>${ph.ic} ${ph.titre}</b><br>${ph.sous}</div></div>` : ''}${prof ? vueProf() : vueEleve()}</main>` + (prof && S.dossier ? vueDossier() : '');
  // Téléphone : le menu défile jusqu'à la rubrique ouverte (ou l'étape en cours depuis l'accueil).
  const nv = $('nav.nav-eleve'), cible = nv && (S.vue === 'accueil' ? nv.querySelector('.nav-groupe.ici') : nv.querySelector('.actif'));
  if (cible && nv.scrollWidth > nv.clientWidth) nv.scrollLeft = cible.offsetLeft - nv.offsetLeft - 10;
  if (!prof && S.vue === 'entreprises') afficherCarte();
  if (!prof && S.vue === 'protocole' && typeof majTotaux === 'function') { majTotaux(); initPadProtocole(); }
  if (!prof && S.vue === 'cv' && $('#cv_apercu')) majApercuCV().catch(e => toast(e.message, true));
  if (!prof && S.vue === 'lettre' && $('#lm_apercu')) majApercuLettre().catch(e => toast(e.message, true));
  if (prof && S.vue === 'carte' && !S.dossier) afficherCarteProf();
  if (prof && S.dossier && S.onglet === 'evaluation' && typeof brancherEvalProf === 'function') brancherEvalProf();
}
function entete(prof) {
  let nav;
  if (prof) {
    const nu = urgences().filter(e => !e.d.prof.urgence).length + protocolesAValider().filter(({ e }) => estReferentDe(e)).length;
    const np = (S.propositionsEnt || []).length, ns = missionsASigner().length, no = S.offresProposees.length;
    nav = S.user.role === 'ddfpt'
      ? [['synthese', '🏫 Vue d’ensemble'], ['tableau', '📊 Élèves'], ['classes', '📅 Classes et dates PFMP'], ['visites', '🗓️ Visites', ns], ['entreprises', '🏢 Entreprises', np], ['offres', '📢 Offres de stage', no], ['carte', '🗺️ Carte'], ['alertes', '🔔 Alertes', nu], ['moncompte', '👤 Mon profil']]
      : [['tableau', '📊 Tableau de bord'], ['alertes', '🔔 Alertes', nu], ['visites', '🗓️ Visites', ns], ['carte', '🗺️ Carte'], ['classes', '📅 Classes et dates'], ['entreprises', '🏢 Entreprises', np], ['offres', '📢 Offres de stage', no], ['moncompte', '👤 Mon profil']];
  } else {
    const d = S.el, nl = d.prof.conseils.filter(c => !d.etat.conseilsLus.includes(c.id)).length;
    nav = navEleve(d, { accueil: nl, offres: nbOffresEleve(), suivi: relancesDues(d).length, bord: nbBordEnRetard(d) });
  }
  return `<header class="top">${retourAtelier()}<div class="logo"><img src="icons/icon-192.png" alt="" class="logo-ico">Queneau PFMP${prof ? (S.user.role === 'ddfpt' ? ' · Console DDFPT' : ' · Console professeur') : ''}</div>
    <nav class="${prof ? '' : 'nav-eleve'}">${typeof nav === 'string' ? nav : nav.map(([v, l, n]) => `<button data-a="aller" data-v="${v}" class="${S.vue === v ? 'actif' : ''}">${l}${n ? `<span class="pastille">${n}</span>` : ''}</button>`).join('')}</nav>
    <div class="qui"><span>${esc(nomComplet(S.user))}</span><button data-a="deconnexion">Déconnexion</button></div></header>`;
}

/* ---------- Connexion / inscription ---------- */
function vueAuth() {
  const t = S.auth, tab = (k, l) => `<button data-a="auth" data-t="${k}" class="${t === k ? 'actif' : ''}">${l}</button>`;
  let corps;
  if (t === 'connexion') corps = `<label>Identifiant<input id="a_id" autocomplete="username"></label><label>Mot de passe<input id="a_pw" type="password" autocomplete="current-password"></label>
    <button class="btn" data-a="connexion">Se connecter</button>
    <p style="margin:12px 0 0"><button type="button" class="lien" data-a="auth" data-t="oubli">Mot de passe oublié ?</button></p>`;
  else if (t === 'oubli') corps = `<h3 style="margin-top:0">🔑 Mot de passe oublié</h3>
    <p class="petit">Indique ton identifiant (ou l’adresse e-mail enregistrée dans ton profil) : un lien pour choisir un nouveau mot de passe est envoyé à cette adresse. Il est valable 1 heure.</p>
    <label>Identifiant ou adresse e-mail<input id="o_id" autocomplete="username"></label>
    <button class="btn" data-a="oubli">Recevoir le lien</button>
    <p class="doux petit" style="margin-top:10px">Élève sans adresse e-mail enregistrée : demande à ton professeur de te donner un nouveau mot de passe.</p>
    <p><button type="button" class="lien" data-a="auth" data-t="connexion">← Revenir à la connexion</button></p>`;
  else if (t === 'reinit') corps = `<h3 style="margin-top:0">🔑 Choisir un nouveau mot de passe</h3>
    <label>Nouveau mot de passe <span class="doux petit">(6 caractères minimum)</span><input id="r_pw" type="password" autocomplete="new-password"></label>
    <label>Confirmer le mot de passe<input id="r_pw2" type="password" autocomplete="new-password"></label>
    <button class="btn" data-a="reinit">Enregistrer et me connecter</button>`;
  if (!corps) corps = `<div class="deux"><label>Prénom<input id="a_prenom" maxlength="40"></label>
    ${t === 'eleve' ? `<label>Nom <span class="doux petit">(2 premières lettres seulement)</span><input id="a_nom" maxlength="2" style="text-transform:uppercase" placeholder="ex. MA"></label>` : '<label>Nom<input id="a_nom"></label>'}</div>
    ${t === 'eleve' && S.codeEleveRequis ? `<label>Code d’inscription élève <span class="doux petit">(donné par ton professeur)</span><input id="a_codeEleve" autocomplete="off"></label>` : ''}
    ${t === 'eleve' ? (S.pubClasses.length ? `<label>Classe<select id="a_classe"><option value="">— Choisir —</option>${S.pubClasses.map(c => `<option value="${c.id}">${esc(c.nom)}</option>`).join('')}</select></label>`
      : `<div class="alerte attention">Aucune classe n’a encore été créée. Demande à ton professeur de créer ta classe avant de t’inscrire.</div>`)
      : t === 'ddfpt' ? `<label>Code DDFPT <span class="doux petit">${API_GOOGLE ? '(dans Google Apps Script : Paramètres du projet › Propriétés du script › CODE_DDFPT)' : '(affiché au démarrage du serveur)'}</span><input id="a_codeDdfpt" autocomplete="off"></label>`
      : `<label>Code professeur <span class="doux petit">${API_GOOGLE ? '(dans Google Apps Script : Paramètres du projet › Propriétés du script › CODE_PROF)' : '(affiché au démarrage du serveur)'}</span><input id="a_code" autocomplete="off"></label>`}
    <label>Identifiant de connexion <span class="doux petit">(ex. prenom.nom)</span><input id="a_id" autocomplete="username"></label>
    <label>Mot de passe <span class="doux petit">(6 caractères minimum)</span><input id="a_pw" type="password" autocomplete="new-password"></label>
    <button class="btn" data-a="inscription">Créer mon compte</button>`;
  const lier = S.lier ? `<div class="alerte info"><b>Première ouverture depuis l’atelier${S.lier.nom ? ' (' + esc(S.lier.nom) + ')' : ''}</b><br>Connexion au compte PFMP à faire une seule fois. Ensuite, l’icône PFMP de l’atelier ouvrira directement ce compte.</div>` : '';
  return `<div class="auth"><h1 class="logo-auth"><img src="icons/logo-pfmp.png" alt="Queneau PFMP" width="720" height="242"></h1>${lier}<p class="doux" style="text-align:center">Suivi des stages : trouver son stage, étape par étape.</p>
    <div class="carte"><div class="tabs">${tab('connexion', 'Connexion')}${tab('eleve', 'Inscription élève')}${tab('prof', 'Inscription professeur')}${tab('ddfpt', 'Inscription DDFPT')}</div>${corps}</div><div class="zone-installer" style="text-align:center">${blocInstaller()}</div>${retourAtelier() ? `<p style="text-align:center">${retourAtelier()}</p>` : ''}</div>`;
}
A.auth = el => { S.auth = el.dataset.t; render(); };
// À la connexion, la clé personnelle de l'élève (pour rouvrir sa convention chiffrée) est dérivée de son mot de passe.
A.connexion = async () => {
  const ident = val('a_id'), mdp = $('#a_pw').value, r = await api('POST', '/api/connexion', { identifiant: ident, motdepasse: mdp });
  await memoriserCle(r.user, mdp, r.user.identifiant); return ouvrirSession(r);
};
A.inscription = async () => {
  const mdp = $('#a_pw').value, r = await api('POST', '/api/inscription', {
    role: S.auth, prenom: val('a_prenom'), nom: S.auth === 'eleve' ? initiales(val('a_nom')) : val('a_nom'), identifiant: val('a_id'), motdepasse: mdp, classeId: val('a_classe'), codeProf: val('a_code'), codeDdfpt: val('a_codeDdfpt'), codeEleve: val('a_codeEleve'),
  });
  await memoriserCle(r.user, mdp, r.user.identifiant); return ouvrirSession(r);
};
async function ouvrirSession(r) {
  S.token = r.token; localStorage.setItem('stages_token', r.token); S.user = r.user; S.vue = '';
  if (S.lier) {   // première ouverture depuis l'atelier : relie les deux comptes
    const l = S.lier; S.lier = null;
    try { Object.assign(S.user, await api('POST', '/api/liaison/lier', { passe: l.passe })); toast('Compte relié à l’atelier'); }
    catch (e) { toast(e.message, true); }
  }
  await charger(); render(); rappelQuotidien();
}
async function chargerPublic() {
  // Le code élève n'existe que sur la version hébergée (server.js) ; la version Windows répond 404.
  try { S.codeEleveRequis = !!((await api('GET', '/api/public/info')) || {}).codeEleveRequis; } catch { S.codeEleveRequis = false; }
  try { S.pubClasses = ((await api('GET', '/api/public/classes')) || {}).classes || []; } catch { S.pubClasses = []; }
}
async function chargerCommun() {
  const [cl, en, pr, of] = await Promise.all([getDoc('commun/classes'), getDoc('commun/entreprises'), api('GET', '/api/profs'), getDoc('commun/offres').catch(() => null)]);
  S.classes = (cl && cl.classes) || []; S.entreprises = (en && en.entreprises) || []; S.profs = pr || []; S.offres = (of && of.offres) || [];
  S.fusionsEnt = (en && en.fusions) || {}; S.nonDoublonsEnt = (en && en.nonDoublons) || [];
  // Reprend le dernier secteur choisi s'il existe encore dans la base
  const sm = secteurMemo(); choisirSecteur(sm && S.entreprises.some(e => e.secteur === sm) ? sm : '');
}
// Secteur d'activité : le dernier choisi est gardé (sur cet appareil, pour chaque utilisateur) et repris partout.
const cleSecteur = () => 'stages_secteur_' + (S.user ? S.user.id : '');
function secteurMemo() { try { return localStorage.getItem(cleSecteur()) || ''; } catch { return ''; } }
function choisirSecteur(v) {
  try { if (v) localStorage.setItem(cleSecteur(), v); else localStorage.removeItem(cleSecteur()); } catch { /* stockage indisponible */ }
  S.secteur = S.secteurBase = v; S.fc.secteur = v;
  if (S.fo) S.fo.secteur = !v || S.offres.some(o => o.secteur === v) ? v : '';
}
// Fiches fusionnées : l'ancien identifiant renvoie vers la fiche gardée.
function idEnt(id) { let n = 0; while (id && S.fusionsEnt && S.fusionsEnt[id] && n++ < 20) id = S.fusionsEnt[id]; return id; }
async function charger() {
  await chargerCommun();
  if (S.user.role !== 'eleve') { await chargerEleves(); S.vue = S.vue || (S.user.role === 'ddfpt' ? 'synthese' : 'tableau'); return; }
  const docs = {};
  // Une section inconnue d'un ancien script Google ne doit pas empêcher la connexion.
  await Promise.all(Object.keys(DEF).map(async k => { docs[k] = await getDoc(`eleve/${S.user.id}/${k}`).catch(() => null); }));
  S.el = normaliser(docs);
  // Entreprises fusionnées par un professeur : les appels de l'élève sont reliés à la fiche gardée.
  if (S.el.demandes.liste.some(x => x.entrepriseId && idEnt(x.entrepriseId) !== x.entrepriseId)) {
    for (const x of S.el.demandes.liste) if (x.entrepriseId) x.entrepriseId = idEnt(x.entrepriseId);
    await sauver('demandes').catch(() => {});
  }
  await Promise.all([chargerEtab(), chargerConventions()]);
  S.vue = S.vue || (S.el.profil.residences.some(r => r.lat != null) ? 'accueil' : 'profil');
}

/* ====================== ESPACE ÉLÈVE ====================== */
function vueEleve() {
  switch (S.vue) {
    case 'profil': return vueProfil();
    case 'entreprises': return vueEntreprises();
    case 'offres': return vueOffresEleve();
    case 'bord': return vueJournalBord();
    case 'portfolio': return vuePortfolio();
    case 'fin': return vueFinStage();
    case 'suivi': return vueSuivi();
    case 'memento': case 'cv': case 'lettre': return vueDoc(S.vue);
    case 'protocole': return vueProtocole();
    default: return vueAccueil();
  }
}
// Accueil : chaque période de stage avec sa propre recherche, séparée des autres.
function blocPeriodes(d) {
  const ps = periodesEleve(d), act = periodeActive(d);
  if (ps.length < 2) return '';
  return `<section class="carte"><h2>📅 Mes périodes de stage</h2><p class="doux petit">Chaque période a sa propre recherche d’entreprises et son propre niveau.</p>
    <div class="periodes-liste">${ps.map(p => { const k = cleP(p), l = demandesP(d, k), n = niveau(d, k), etat = k === act ? ['en cours', '#2563eb'] : (p.fin || p.debut) < today() ? ['terminée', '#64748b'] : ['à venir', '#7c3aed'];
      return `<div class="periode-ligne ${k === act ? 'ici' : ''}"><div><b>${esc(p.label || 'Stage')}</b> <span class="badge" style="background:${etat[1]}">${etat[0]}</span><br><span class="petit doux">${fmt(p.debut)} → ${fmt(p.fin)} · ${l.length} entreprise(s), ${nbContactees(d, k)} contactée(s)</span></div>
        ${barre(n, true, d, k)}<button class="btn mini sec" data-a="voirAppelsPeriode" data-p="${esc(k)}">Voir les appels</button></div>`; }).join('')}</div></section>`;
}
const relancesDues = d => demandesP(d, periodeCible(d)).filter(x => x.dateRelance && x.dateRelance <= today() && !['refus', 'convention'].includes(x.statut));

function alerteEleve(d) {
  const dt = datesEleve(d), n = niveau(d);
  if (!dt) return { c: 'info', h: '📅 Les dates de stage de ta classe ne sont pas encore fixées.' };
  const j = jours(dt.debut), per = `du <b>${fmt(dt.debut)}</b> au <b>${fmt(dt.fin)}</b>`;
  if (dt.fin < today()) return { c: 'info', h: `La période de stage (${per}) est terminée.` };
  if (n === 5) return { c: 'ok', h: `🎉 Bravo, ta convention est signée ! Stage ${per}.` };
  const quand = j > 0 ? `<b class="j">J-${j}</b> avant le début du stage (${per}).` : `<b class="j">Le stage a commencé</b> (${per}).`;
  if (j <= 10) return { c: 'urgent', h: `🚨 ${quand}<br>Tu n’as pas encore de convention signée : le plan d’urgence est déclenché. Va voir ton professeur référent dès aujourd’hui.` };
  if (j <= 30) return { c: 'alerte2', h: `⏰ ${quand}<br>Il reste moins d’un mois : appelle plusieurs entreprises cette semaine et relance celles qui n’ont pas répondu.` };
  if (j <= 60) return { c: 'attention', h: `📣 ${quand}<br>C’est le moment d’intensifier ta recherche.` };
  return { c: 'info', h: `📅 ${quand}<br>Commence ta recherche dès maintenant : les bonnes places partent vite.` };
}
function rappelQuotidien() {
  if (!S.user) return;
  const cle = 'stages_rappel_' + S.user.id;
  if (localStorage.getItem(cle) === today()) return;
  let html = '';
  if (S.user.role === 'eleve') {
    const al = alerteEleve(S.el);
    if (['attention', 'alerte2', 'urgent'].includes(al.c)) html = `<h2>Rappel : ton stage approche</h2><div class="alerte ${al.c}">${al.h}</div>${barre(niveau(S.el), false, S.el)}`;
  } else {
    const u = urgences();
    if (u.length) {
      const miens = u.filter(e => referentsDe(S.classes.find(c => c.id === e.d.profil.classeId)).includes(S.user.id));
      html = `<h2>🚨 Plan d’urgence à déclencher</h2><p><b>${u.length} élève(s)</b> sont à 10 jours ou moins du début du stage sans convention signée${miens.length ? `, dont <b>${miens.length}</b> dans une classe dont vous êtes référent` : ''}.</p>
        <button class="btn" data-a="aller" data-v="alertes">Voir les alertes</button>`;
    }
  }
  if (html) { modal(html); localStorage.setItem(cle, today()); }
}

function vueAccueil() {
  const d = S.el, n = niveau(d), al = alerteEleve(d);
  const nonLus = d.prof.conseils.filter(c => !d.etat.conseilsLus.includes(c.id)), rel = relancesDues(d);
  const todo = [[d.profil.residences.some(r => r.lat != null), 'Compléter mon profil et mes communes de résidence', 'profil'], [!!d.memento.accroche.trim(), 'Préparer mon memento d’appel', 'memento'],
    [!!d.cv.deposeLe, 'Déposer mon CV', 'cv'], [!!d.lettre.deposeLe, 'Déposer ma lettre de motivation', 'lettre'], [demandesP(d).length > 0, 'Sélectionner des entreprises à appeler', 'entreprises']];
  const ph = phaseEleve(d), recherche = ph === 'avant' || n < 5;
  return `<div class="alerte ${al.c}" role="alert">${al.h}</div>${blocVisiteEleve(d)}${blocRappelBord(d)}${alertesJoursBord(d)}${blocParcours(d)}${blocPeriodes(d)}
  ${recherche ? `<section class="carte"><h2>🔎 Ma recherche de stage${(() => { const p = periodesEleve(d).find(x => cleP(x) === periodeActive(d)); return p && periodesEleve(d).length > 1 ? ` (${esc(p.label || 'Stage')})` : ''; })()} : où j’en suis</h2>${barre(n, false, d)}${progressionRecherche(d) ? `<p style="margin:10px 0 0">${progressionRecherche(d)}</p>` : ''}
    <div class="etapes">${NIV.map((v, i) => `<div class="${i <= n ? 'fait' : ''}" style="${i <= n ? `background:${NIV[n].c}` : ''}"><b>${i}</b>${v.l}</div>`).join('')}</div>
    <p class="doux petit" style="margin-top:10px">Le niveau avance tout seul : 1 dès qu’une entreprise est sélectionnée, 2 (recherche active) à partir de ${SEUIL_ACTIVE} entreprises contactées — très active à partir de ${SEUIL_TRES_ACTIVE} —, puis selon le statut de tes demandes (rendez-vous, protocole, convention).</p></section>
  ` : ''}<div class="grille">
    ${recherche ? `<section class="carte"><h2>Mes prochaines actions</h2>
      ${rel.length ? `<p>📞 <b>${rel.length} relance(s) à faire :</b> ${rel.map(x => esc(x.nom)).join(', ')} <button class="btn mini" data-a="aller" data-v="suivi">Voir</button></p>` : ''}
      ${todo.map(([ok, l, v]) => `<p>${ok ? '✅' : '⬜'} ${ok ? `<span class="doux">${l}</span>` : `<button class="lien" style="display:inline" data-a="aller" data-v="${v}">${l}</button>`}</p>`).join('')}</section>` : ''}
    <section class="carte"><h2>Conseils de mes professeurs</h2>
      ${d.prof.conseils.length ? [...d.prof.conseils].reverse().map(c => `<div class="conseil ${nonLus.includes(c) ? 'nonlu' : ''}"><div class="petit doux">${esc(c.profNom)} · ${fmtDT(c.date)}${nonLus.includes(c) ? ' · <b>nouveau</b>' : ''}</div>${esc(c.texte)}</div>`).join('') : '<p class="doux">Aucun conseil pour le moment.</p>'}
      ${nonLus.length ? '<button class="btn mini" data-a="conseilsLus">J’ai lu</button>' : ''}</section>
  </div>`;
}
A.conseilsLus = async () => { S.el.etat.conseilsLus = S.el.prof.conseils.map(c => c.id); await sauver('etat'); render(); };

function vueProfil() {
  const p = S.el.profil, res = [0, 1, 2].map(i => p.residences[i] || { label: '', adresse: '', lat: null, lon: null, rayon: 10 });
  return `<section class="carte"><h2>Mon profil</h2><div class="deux">
      <label>Prénom<input id="p_prenom" value="${esc(p.prenom)}" maxlength="40"></label>
      <label>Nom <span class="doux petit">(2 premières lettres)</span><input id="p_nom" value="${esc(p.nom)}" maxlength="2" style="text-transform:uppercase"></label>
      <label>Classe<select id="p_classe">${S.classes.map(c => `<option value="${c.id}" ${c.id === p.classeId ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label></div>
    <p class="doux petit">🔒 Pour protéger tes données, l’application ne garde que ton prénom et les 2 premières lettres de ton nom : ni téléphone, ni adresse. Ton e-mail seulement si tu choisis de l’indiquer (ci-dessous), pour récupérer ton mot de passe.</p></section>
  <section class="carte"><h2>Mes communes de résidence possibles</h2>
    <p class="doux">Indique 2 ou 3 communes d’où tu peux partir en stage (chez tes parents, un grand-parent, un internat…) et, pour chacune, la distance que tu peux parcourir.
      <b>Seul le nom de la commune est enregistré, jamais ton adresse.</b> Les distances sont calculées depuis le centre de la commune.</p>
    <div class="grille">${res.map((r, i) => `<div class="carte" style="margin:0"><h3>Lieu ${i + 1}${i === 2 ? ' <span class="doux">(facultatif)</span>' : ''}</h3>
      <label>Nom du lieu<input id="r${i}_label" value="${esc(r.label)}" placeholder="ex. Chez mes parents"></label>
      <div style="font-weight:600;font-size:.88rem">Commune</div>${champGeo('r' + i, r.adresse, r.lat, r.lon, true)}
      <label style="margin-top:12px">Distance de déplacement possible : <b id="r${i}_km">${r.rayon}</b> km
        <input type="range" min="1" max="50" value="${r.rayon}" id="r${i}_rayon" data-i="rayon" data-k="r${i}_km"></label></div>`).join('')}</div>
    <div class="actions"><button class="btn" data-a="sauverProfil">Enregistrer mon profil</button></div></section>${blocsCompte()}`;
}
I.rayon = el => { $('#' + el.dataset.k).textContent = el.value; };
A.sauverProfil = async () => {
  const p = S.el.profil, res = [];
  for (let i = 0; i < 3; i++) {
    const g = lireGeo('r' + i); if (!g.adresse) continue;
    if (g.lat == null) throw new Error(`Lieu ${i + 1} : clique sur « Localiser » et choisis la commune dans la liste.`);
    res.push({ label: val(`r${i}_label`) || `Lieu ${i + 1}`, ...g, rayon: +val(`r${i}_rayon`) });
  }
  const nom = initiales(val('p_nom'));
  if (!nom || !val('p_prenom')) throw new Error('Prénom et 2 premières lettres du nom sont obligatoires.');
  if (!res.length) throw new Error('Indique au moins une commune de résidence (2 ou 3 de préférence).');
  Object.assign(p, { prenom: val('p_prenom'), nom, classeId: val('p_classe') || p.classeId, residences: res });
  delete p.tel; delete p.email;
  await sauver('profil'); journal('Profil mis à jour'); toast('Profil enregistré'); render();
};

/* --- Entreprises proposées --- */
function plusProche(d, e) {
  let best = null;
  for (const r of d.profil.residences) { if (r.lat == null || e.lat == null) continue; const km = dist(r, e); if (!best || km < best.km) best = { km, res: r.label, dans: km <= r.rayon }; }
  return best;
}
function suggestions(d) {
  const pris = new Set(demandesP(d, periodeCible(d)).map(x => x.entrepriseId)), out = [];
  for (const e of S.entreprises) {
    if (pris.has(e.id) || e.lat == null || (S.secteur && e.secteur !== S.secteur)) continue;
    let best = null;
    for (const r of d.profil.residences) { if (r.lat == null) continue; const km = dist(r, e); if (km <= r.rayon && (!best || km < best.km)) best = { km, res: r.label }; }
    if (best) out.push({ e, ...best });
  }
  // Adresse précise d'abord (par distance), puis les entreprises situées seulement « au centre de la commune ».
  const approx = x => x.e.precision === 'commune' ? 1 : 0;
  return out.sort((a, b) => approx(a) - approx(b) || a.km - b.km);
}
// Lien vers la fiche Google Maps de l'entreprise (aucune clé d'API nécessaire).
const lienMaps = e => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${e.nom} ${e.adresse || ''}`.trim());
const lienWeb = u => /^https?:\/\//i.test(u) ? u : 'https://' + u;
function ligneEnt(e, pos, p, num) {
  return `<div class="ent ${p ? 'prof' : ''}" data-ent="${e.id}"><input type="checkbox" class="sel" value="${e.id}" data-km="${pos ? pos.km.toFixed(1) : ''}" aria-label="Sélectionner ${esc(e.nom)}">
    ${num ? `<span class="num ${p ? 'prof' : ''}">${num}</span>` : ''}
    <div class="corps"><b>${esc(e.nom)}</b> ${e.secteur ? `<span class="badge clair">${esc(e.secteur)}</span>` : ''}
      ${e.activite ? `<div class="petit">${esc(e.activite)}</div>` : ''}
      <div class="petit doux">${esc(e.adresse)}${e.precision === 'commune' ? ' <span title="Position approximative : centre de la commune">(position approximative)</span>' : ''}</div>
      <div class="petit">☎ ${esc(e.tel || 'non renseigné')}${e.contact ? ` · Contact : ${esc(e.contact)}` : ''}${e.email ? ` · ${esc(e.email)}` : ''}</div>
      <div class="petit liens-ent">${e.lat != null ? `<button type="button" class="lien" data-a="voirSurCarte" data-id="${e.id}">🗺️ Voir sur la carte</button>` : ''}
        <a href="${esc(lienMaps(e))}" target="_blank" rel="noopener">📍 Google Maps</a>${e.web ? ` <a href="${esc(lienWeb(e.web))}" target="_blank" rel="noopener">🌐 Site web</a>` : ''}</div>
      ${p ? `<div class="petit">💡 Proposée par ${esc(p.profNom)}${p.message ? ` : « ${esc(p.message)} »` : ''}</div>` : ''}</div>
    ${pos ? `<div class="km">${e.precision === 'commune' ? (pos.km < 1 ? 'Dans la commune' : `≈ ${pos.km.toFixed(0)} km`) : `${pos.km.toFixed(1)} km`}<div class="petit doux" style="font-weight:400">de « ${esc(pos.res)} »</div></div>` : ''}</div>`;
}
function vueEntreprises() {
  const d = S.el, loc = d.profil.residences.filter(r => r.lat != null);
  if (!loc.length) return `<section class="carte"><h2>Entreprises proches de chez moi</h2><p>Indique d’abord tes communes de résidence pour recevoir des propositions.</p><button class="btn" data-a="aller" data-v="profil">Compléter mon profil</button></section>`;
  const tout = suggestions(d), nb = d.profil.nbSuggestions || 8;
  if (S.offset >= tout.length) S.offset = 0;
  const page = tout.slice(S.offset, S.offset + nb), pris = new Set(demandesP(d, periodeCible(d)).map(x => x.entrepriseId));
  const props = d.prof.propositions.filter(p => !pris.has(idEnt(p.entrepriseId))).map(p => ({ p, e: S.entreprises.find(e => e.id === idEnt(p.entrepriseId)) })).filter(x => x.e);
  const secteurs = [...new Set(S.entreprises.map(e => e.secteur).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  // Points affichés sur la carte : mêmes numéros que dans la liste ; « P1, P2… » pour les propositions des professeurs.
  S.pointsCarte = [...props.map((x, i) => ({ e: x.e, num: 'P' + (i + 1), type: 'prof' })), ...page.map((x, i) => ({ e: x.e, num: String(i + 1), type: 'sugg' })),
    ...d.demandes.liste.map(x => ({ e: S.entreprises.find(e => e.id === x.entrepriseId), statut: x.statut, type: 'demande' })).filter(x => x.e && x.e.lat != null)];
  return `${props.length ? `<section class="carte"><h2>💡 Proposées par mes professeurs</h2>${props.map((x, i) => ligneEnt(x.e, plusProche(d, x.e), x.p, 'P' + (i + 1))).join('')}</section>` : ''}
  <section class="carte"><h2>🗺️ Carte</h2>
    <div id="carte" class="carte-map" role="region" aria-label="Carte de mes communes et des entreprises proposées"><p class="doux" style="padding:12px">Chargement de la carte…</p></div>
    <div class="legende petit"><span><i class="pt maison"></i>Mes communes (cercle = distance possible)</span><span><i class="pt sugg"></i>Entreprises proposées</span>
      ${props.length ? '<span><i class="pt prof"></i>Proposées par un professeur</span>' : ''}${demandesP(d, periodeCible(d)).length ? '<span><i class="pt demande"></i>Déjà dans mes appels</span>' : ''}</div></section>
  <section class="carte"><h2>Entreprises proches de chez moi</h2>
    <p class="doux">Autour de ${loc.map(r => `« ${esc(r.label)} » (${r.rayon} km)`).join(', ')} — ${tout.length} entreprise(s) disponible(s), distances à vol d’oiseau.
      <button class="lien" style="display:inline" data-a="aller" data-v="profil">Modifier mes distances</button></p>
    <div class="deux">${secteurs.length ? `<label>Secteur d’activité<select data-c="secteur"><option value="">Tous les secteurs</option>${secteurs.map(s => `<option ${s === S.secteur ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>` : ''}
      <label>Nombre de propositions affichées<select data-c="nbSugg">${[5, 6, 7, 8, 9, 10].map(n => `<option ${n === nb ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    ${page.length ? page.map((x, i) => ligneEnt(x.e, x, null, String(i + 1))).join('') : `<p>Aucune entreprise${S.secteur ? ' de ce secteur' : ''} de la base ne se trouve dans tes zones. ${S.secteur ? 'Choisis un autre secteur, ou ' : ''}augmente ta distance de déplacement ou demande conseil à ton professeur.</p>`}
    <div class="actions">${page.length || props.length ? '<button class="btn" data-a="ajouterSelection">📞 Ajouter la sélection à mes appels</button>' : ''}
      ${tout.length > nb ? '<button class="btn sec" data-a="autres">🔄 Voir d’autres propositions</button>' : ''}
      <button class="btn sec" data-a="ajoutManuel">➕ J’ai trouvé une entreprise moi-même</button></div></section>`;
}
C.nbSugg = async el => { S.el.profil.nbSuggestions = +el.value; S.offset = 0; await sauver('profil'); render(); };
C.secteur = el => { choisirSecteur(el.value); S.offset = 0; render(); };

/* --- Carte (Leaflet + OpenStreetMap : gratuit, sans clé ; chargée seulement sur cette page) --- */
const LEAFLET = { js: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', css: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  jsSri: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=', cssSri: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=' };
let promesseLeaflet = null;
function chargerLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!promesseLeaflet) promesseLeaflet = new Promise((ok, ko) => {
    const css = document.createElement('link'); Object.assign(css, { rel: 'stylesheet', href: LEAFLET.css, integrity: LEAFLET.cssSri, crossOrigin: '' });
    const js = document.createElement('script'); Object.assign(js, { src: LEAFLET.js, integrity: LEAFLET.jsSri, crossOrigin: '' });
    js.onload = () => ok(window.L); js.onerror = () => { promesseLeaflet = null; ko(new Error('Carte indisponible (connexion Internet ?)')); };
    document.head.append(css, js);
  });
  return promesseLeaflet;
}
let carte = null, marqueurs = {};
async function afficherCarte() {
  const zone = $('#carte'); if (!zone) return;
  let L;
  try { L = await chargerLeaflet(); } catch (e) { zone.innerHTML = `<p class="doux" style="padding:12px">${esc(e.message)}</p>`; return; }
  if (!document.body.contains(zone)) return;   // la page a changé entre-temps
  if (carte) { carte.remove(); carte = null; }
  if (typeof fermerCarteProf === 'function') fermerCarteProf();
  zone.innerHTML = '';
  carte = L.map(zone, { scrollWheelZoom: false });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; contributeurs <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(carte);
  const zoneVue = [];
  for (const r of S.el.profil.residences.filter(r => r.lat != null)) {
    L.circle([r.lat, r.lon], { radius: r.rayon * 1000, color: '#2563eb', weight: 2, fillOpacity: .06 }).addTo(carte);
    L.marker([r.lat, r.lon], { icon: L.divIcon({ className: '', html: '<span class="pin maison">🏠</span>', iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: -500 })
      .bindPopup(`<b>${esc(r.label)}</b><br>${esc(r.adresse)}<br>Distance possible : ${r.rayon} km`).addTo(carte);
    const dLat = r.rayon / 111, dLon = r.rayon / (111 * Math.cos(r.lat * Math.PI / 180));
    zoneVue.push([r.lat - dLat, r.lon - dLon], [r.lat + dLat, r.lon + dLon]);
  }
  marqueurs = {};
  // Plusieurs entreprises au même point (souvent « centre de la commune ») : on les écarte en spirale pour qu'elles restent visibles.
  const occupes = { };
  for (const r of S.el.profil.residences) if (r.lat != null) occupes[r.lat.toFixed(3) + ',' + r.lon.toFixed(3)] = 1;
  const placer = e => {
    const k = e.lat.toFixed(3) + ',' + e.lon.toFixed(3), n = occupes[k] = (occupes[k] || 0) + 1;
    if (n === 1) return [e.lat, e.lon];
    const a = n * 2.4, d = 0.006 * Math.sqrt(n);   // environ 650 m × √n : visible au zoom de la commune
    return [e.lat + d * Math.sin(a), e.lon + d * Math.cos(a) / Math.cos(e.lat * Math.PI / 180)];
  };
  for (const p of S.pointsCarte || []) {
    const e = p.e, pos = plusProche(S.el, e);
    const couleur = p.type === 'demande' ? (STATUTS[p.statut] || STATUTS.a_appeler)[1] : null;
    const html = p.type === 'demande' ? `<span class="pin demande" style="background:${couleur}">✓</span>` : `<span class="pin ${p.type}${e.precision === 'commune' ? ' approx' : ''}">${esc(p.num)}</span>`;
    marqueurs[e.id] = L.marker(placer(e), { icon: L.divIcon({ className: '', html, iconSize: [28, 28], iconAnchor: [14, 14] }), zIndexOffset: p.type === 'demande' ? 0 : 500 })
      .bindPopup(`<b>${esc(e.nom)}</b>${e.secteur ? `<br><i>${esc(e.secteur)}</i>` : ''}<br>${esc(e.adresse)}${e.precision === 'commune' ? '<br><i>Position approximative (centre de la commune)</i>' : ''}${pos ? `<br>${e.precision === 'commune' ? '≈ ' : ''}${pos.km.toFixed(1)} km de « ${esc(pos.res)} »` : ''}
        ${e.tel ? `<br>☎ <a href="tel:${esc(e.tel.replace(/[^\d+]/g, ''))}">${esc(e.tel)}</a>` : ''}${p.type === 'demande' ? `<br>Dans mes appels : ${(STATUTS[p.statut] || STATUTS.a_appeler)[0]}` : ''}
        <br><a href="${esc(lienMaps(e))}" target="_blank" rel="noopener">📍 Ouvrir dans Google Maps</a>`).addTo(carte);
  }
  if (zoneVue.length) carte.fitBounds(zoneVue, { padding: [10, 10] }); else carte.setView([49.6175, 0.7536], 11);
}
A.voirSurCarte = el => {
  const m = marqueurs[el.dataset.id]; if (!carte || !m) return;
  $('#carte').scrollIntoView({ behavior: 'smooth', block: 'center' });
  carte.setView(m.getLatLng(), Math.max(carte.getZoom(), 14)); m.openPopup();
};
A.autres = () => { S.offset += S.el.profil.nbSuggestions || 8; render(); };
const nouvelleDemande = (e, km) => ({
  id: uid(), entrepriseId: e.id || null, nom: e.nom, secteur: e.secteur || '', adresse: e.adresse || '', tel: e.tel || '', email: e.email || '', contact: e.contact || '',
  periodeId: S.el ? periodeCible(S.el) : '', km: km === '' || km == null ? null : +km, statut: 'a_appeler', interlocuteur: '', reponse: '', suite: '', dateRelance: '', appels: [], creeLe: maintenant(), majLe: maintenant(),
});
A.ajouterSelection = async () => {
  const sel = $$('.sel:checked'); if (!sel.length) throw new Error('Coche au moins une entreprise.');
  for (const c of sel) { const e = S.entreprises.find(x => x.id === c.value); if (e && !demandesP(S.el, periodeCible(S.el)).some(x => x.entrepriseId === e.id)) S.el.demandes.liste.push(nouvelleDemande(e, c.dataset.km)); }
  await sauver('demandes'); journal(`${sel.length} entreprise(s) ajoutée(s) à la liste d’appels`);
  S.vue = 'suivi'; render(); toast('Entreprises ajoutées à tes appels');
};
/* ---------- Doublons : une entreprise proposée qui est déjà dans la base du lycée ---------- */
// Nom simplifié : sans accents, ponctuation ni forme juridique (SARL, SAS, Ets…)
const MOTS_VIDES_ENT = new Set(['sarl', 'sas', 'sasu', 'eurl', 'sa', 'sci', 'snc', 'ets', 'etablissements', 'etablissement', 'societe', 'ste', 'entreprise', 'groupe', 'et', 'de', 'des', 'du', 'la', 'le', 'les', 'l', 'd']);
const motsEnt = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(m => m && !MOTS_VIDES_ENT.has(m));
const chiffresTel = s => String(s || '').replace(/\D/g, '').replace(/^33/, '0').slice(-9);
// Entreprises de la base qui ressemblent à celle proposée (nom proche ou même téléphone), les plus proches d'abord
function entreprisesSimilaires(p, max = 5) {
  const a = motsEnt(p.nom), ja = a.join(''), tel = chiffresTel(p.tel), ville = motsEnt(String(p.adresse || '').replace(/.*\b\d{5}\b/, '')).join(' ');
  if (!ja && !tel) return [];
  return S.entreprises.map(e => {
    const b = motsEnt(e.nom), jb = b.join(''); let score = 0;
    if (ja && ja === jb) score = 10;
    else if (ja.length >= 4 && jb.length >= 4 && (ja.includes(jb) || jb.includes(ja))) score = 7;
    else if (a.length && b.length) { const communs = a.filter(m => m.length >= 3 && b.includes(m)).length; score = communs ? 3 + 3 * communs / Math.max(a.length, b.length) : 0; }
    if (tel.length === 9 && chiffresTel(e.tel) === tel) score += 6;
    if (score && ville && motsEnt(e.adresse).join(' ').includes(ville)) score += 1;
    return { e, score };
  }).filter(x => x.score >= 5).sort((x, y) => y.score - x.score).slice(0, max).map(x => x.e);
}
A.ajoutManuel = () => modal(`<h2>Ajouter une entreprise trouvée par moi-même</h2><label>Nom de l’entreprise<input id="m_nom"></label><label>Adresse<input id="m_adresse"></label>
  <div class="deux"><label>Téléphone<input id="m_tel"></label><label>Personne à contacter<input id="m_contact"></label></div>
  <p class="doux petit">Elle est ajoutée à tes appels tout de suite, et proposée pour la base d’entreprises du lycée : un professeur ou le DDFPT la vérifiera avant qu’elle soit proposée aux autres élèves.</p>
  <button class="btn" data-a="sauverManuel">Ajouter à mes appels</button>`);
A.sauverManuel = async el => {
  const e = el && el.dataset.force ? S.manuelEnCours : { nom: val('m_nom'), adresse: val('m_adresse'), tel: val('m_tel'), contact: val('m_contact') };
  if (!e || !e.nom) throw new Error('Indique le nom de l’entreprise.');
  // Déjà dans la base ? L'élève choisit la fiche du lycée plutôt que d'en créer une nouvelle.
  const sim = el && el.dataset.force ? [] : entreprisesSimilaires(e);
  if (sim.length) {
    S.manuelEnCours = e;
    return modal(`<h2>🔎 Cette entreprise est peut-être déjà dans la base du lycée</h2>
      <p>Tu as saisi <b>${esc(e.nom)}</b>${e.adresse ? ` (${esc(e.adresse)})` : ''}. Si c’est l’une de celles-ci, choisis-la : tu profites de sa fiche (adresse, carte, contact) et la base ne contiendra pas deux fois la même entreprise.</p>
      <div class="liste-doublons">${sim.map(x => `<div class="doublon-ligne"><div><b>${esc(x.nom)}</b>${x.secteur ? ` <span class="badge clair">${esc(x.secteur)}</span>` : ''}<br><span class="petit doux">${esc(x.adresse || '')}${x.tel ? ` · ${esc(x.tel)}` : ''}</span></div>
        <button class="btn mini" data-a="choisirBaseManuel" data-id="${x.id}">✅ C’est celle-ci</button></div>`).join('')}</div>
      <div class="actions"><button class="btn sec" data-a="sauverManuel" data-force="1">Non, c’est une autre entreprise : l’ajouter quand même</button></div>`);
  }
  const dem = nouvelleDemande(e);
  S.el.demandes.liste.push(dem);
  try { dem.propositionId = (await api('POST', '/api/entreprises/proposer', { ...e, demandeId: dem.id })).id; } catch { /* serveur sans cette fonction : ajout aux appels seulement */ }
  await sauver('demandes'); journal(`Entreprise ajoutée par l’élève : ${e.nom}${dem.propositionId ? ' (proposée pour la base)' : ''}`); modal(''); S.vue = 'suivi'; render();
  toast(dem.propositionId ? 'Ajoutée à tes appels et proposée pour la base du lycée' : 'Ajoutée à tes appels');
};
A.choisirBaseManuel = async el => {
  const b = S.entreprises.find(x => x.id === el.dataset.id); if (!b) return;
  const p = S.manuelEnCours || {};
  if (demandesP(S.el, periodeCible(S.el)).some(x => x.entrepriseId === b.id)) { modal(''); S.vue = 'suivi'; render(); return toast('Elle est déjà dans tes appels'); }
  const dem = nouvelleDemande(b); if (!dem.contact && p.contact) dem.contact = p.contact; if (!dem.tel && p.tel) dem.tel = p.tel;
  S.el.demandes.liste.push(dem); S.manuelEnCours = null;
  await sauver('demandes'); journal(`Entreprise de la base ajoutée aux appels : ${b.nom}`); modal(''); S.vue = 'suivi'; render(); toast('Ajoutée à tes appels');
};
// Le professeur a signalé que l'entreprise proposée est déjà dans la base : l'élève choisit la fiche du lycée.
A.choisirDoublon = async el => {
  const x = S.el.demandes.liste.find(d => d.id === el.dataset.id); if (!x || !x.doublonDe) return;
  const b = S.entreprises.find(e => e.id === x.doublonDe.entrepriseId);
  if (!b) { delete x.doublonDe; await sauver('demandes'); render(); throw new Error('Cette fiche n’existe plus dans la base.'); }
  Object.assign(x, { entrepriseId: b.id, nom: b.nom, secteur: b.secteur || x.secteur || '', adresse: b.adresse || x.adresse, tel: x.tel || b.tel || '', email: x.email || b.email || '', contact: x.contact || b.contact || '', majLe: maintenant() });
  delete x.doublonDe; delete x.propositionId;
  await sauver('demandes'); journal(`Entreprise reliée à la fiche de la base : ${b.nom}`); render(); toast('C’est fait : ton appel utilise maintenant la fiche du lycée');
};
A.refuserDoublon = async el => {
  const x = S.el.demandes.liste.find(d => d.id === el.dataset.id); if (!x || !x.doublonDe) return;
  if (!confirm('Garder ta propre fiche ? Préviens ton professeur si ce n’est pas la même entreprise.')) return;
  x.doublonDe.refuseLe = maintenant(); await sauver('demandes'); render();
};

/* --- Suivi des appels --- */
function carteDemande(x, lecture) {
  const [l, c] = STATUTS[x.statut] || STATUTS.a_appeler, li = (t, v) => v ? `<dt>${t}</dt><dd>${esc(v)}</dd>` : '';
  const retard = x.dateRelance && x.dateRelance <= today() && !['refus', 'convention'].includes(x.statut);
  return `<div class="demande" style="--c:${c}"><div class="tete"><div><b>${esc(x.nom)}</b>${x.secteur ? ` <span class="badge clair">${esc(x.secteur)}</span>` : ''}${x.km != null ? ` <span class="petit doux">· ${(+x.km).toFixed(1)} km</span>` : ''}</div>
      <span class="badge" style="background:${c}">${l}</span></div>
    <dl>${li('Ajoutée par', x.ajouteePar)}${li('Téléphone', x.tel)}${li('Adresse', x.adresse)}${li('Qui j’ai eu', x.interlocuteur)}${li('Réponse', x.reponse)}${li('Suite à donner', x.suite)}
      ${x.dateRelance ? `<dt>Relance prévue</dt><dd>${fmt(x.dateRelance)}${retard ? ' <span class="badge" style="background:#dc2626">à faire</span>' : ''}</dd>` : ''}</dl>
    ${x.doublonDe && !x.doublonDe.refuseLe && !x.entrepriseId ? (lecture ? `<p class="petit">🔁 Signalée comme déjà dans la base (${esc(x.doublonDe.nom)}) : en attente du choix de l’élève.</p>` : `<div class="alerte attention petit doublon-alerte">📌 <b>${esc(x.doublonDe.par)}</b> t’indique que cette entreprise est déjà dans la base du lycée : <b>${esc(x.doublonDe.nom)}</b>${x.doublonDe.adresse ? ` (${esc(x.doublonDe.adresse)})` : ''}. Choisis la fiche du lycée pour ne pas créer de doublon : tes appels et notes sont conservés.
      <div class="actions"><button class="btn mini" data-a="choisirDoublon" data-id="${x.id}">✅ Choisir l’entreprise de la base</button><button class="btn mini sec" data-a="refuserDoublon" data-id="${x.id}">Ce n’est pas la même</button></div></div>`) : ''}
    ${x.appels.length ? `<details class="petit"><summary>Historique (${x.appels.length} appel(s))</summary>${x.appels.map(a => `<div>• ${fmtDT(a.date)} — ${(STATUTS[a.statut] || [''])[0]}${a.interlocuteur ? ` — ${esc(a.interlocuteur)}` : ''}${a.reponse ? ` : ${esc(a.reponse)}` : ''}</div>`).join('')}</details>` : ''}
    ${lecture ? (x.protocoleEnvoyeLe ? `<p class="petit">🤝 Protocole d’accord envoyé le ${fmtDT(x.protocoleEnvoyeLe)}</p>` : '') : `<div class="actions"><button class="btn mini" data-a="fiche" data-id="${x.id}">📞 Fiche d’appel</button><button class="btn mini sec" data-a="protocolePour" data-id="${x.id}">🤝 Protocole d’accord${x.protocoleEnvoyeLe ? " ✓" : ""}</button><button class="btn mini danger" data-a="supDemande" data-id="${x.id}">Retirer</button></div>`}</div>`;
}
function ongletsPeriodes(d, k, action = 'voirPeriode') {
  const ps = periodesEleve(d), act = periodeActive(d);
  if (ps.length < 2) return '';
  return `<div class="onglets-periodes" role="tablist" aria-label="Périodes de stage">${ps.map(p => { const c = cleP(p), n = niveau(d, c);
    return `<button role="tab" aria-selected="${c === k}" class="${c === k ? 'actif' : ''}" data-a="${action}" data-p="${esc(c)}"><b>${esc(p.label || 'Stage')}</b>${c === act ? ' <span class="badge" style="background:#2563eb">en cours</span>' : ''}
      <span class="petit">${fmt(p.debut)} → ${fmt(p.fin)}</span><span class="mini-niv" style="background:${NIV[n].c}">${n} · ${NIV[n].l}</span></button>`; }).join('')}</div>`;
}
A.voirPeriode = el => { S.periodeVue = el.dataset.p; render(); };
A.voirAppelsPeriode = el => { S.periodeVue = el.dataset.p; S.vue = 'suivi'; render(); window.scrollTo(0, 0); };
function vueSuivi() {
  const d = S.el, ps = periodesEleve(d), k = S.periodeVue && ps.some(p => cleP(p) === S.periodeVue) ? S.periodeVue : periodeActive(d);
  const l = demandesP(d, k), p = ps.find(x => cleP(x) === k), courante = k === periodeActive(d), finie = p && (p.fin || p.debut) < today();
  return `${ongletsPeriodes(d, k)}<section class="carte"><h2>Ma console d’appels${p && ps.length > 1 ? ` · ${esc(p.label || 'Stage')}` : ''}</h2>${barre(niveau(d, k), false, d, k)}
    ${!courante ? `<div class="alerte info petit" style="margin-top:8px">${finie ? '📦 Période terminée : ces appels sont gardés pour mémoire.' : '🔜 Période à venir : tu peux déjà chercher, les entreprises choisies maintenant sont comptées pour cette période.'}</div>` : ''}${courante && progressionRecherche(S.el) ? `<p class="petit" style="margin:8px 0 0">${progressionRecherche(S.el)}</p>` : ''}
    <p class="doux" style="margin-top:8px">Ouvre la « fiche d’appel » avant de téléphoner : ton memento s’affiche à côté, et tu notes qui tu as eu, la réponse et la suite à donner.</p>
    <div class="actions"><button class="btn sec" data-a="aller" data-v="entreprises">🏢 Choisir d’autres entreprises</button><button class="btn sec" data-a="ajoutManuel">➕ Ajouter une entreprise</button></div></section>
  ${l.length ? [...l].reverse().map(x => carteDemande(x)).join('') : `<section class="carte"><p>${ps.length > 1 ? 'Aucune entreprise pour cette période.' : 'Tu n’as encore sélectionné aucune entreprise.'}</p></section>`}`;
}
function blocMemento(m) {
  const vide = !CHAMPS.memento.some(([k]) => (m[k] || '').trim());
  return `<div class="memo"><b>📝 Mon memento</b>${vide ? '<p class="doux">Ton memento est vide : prépare-le avant d’appeler.</p>' : CHAMPS.memento.map(([k, l]) => m[k] ? `<h4>${l}</h4><p>${esc(m[k])}</p>` : '').join('')}</div>`;
}
A.fiche = el => {
  const x = S.el.demandes.liste.find(d => d.id === el.dataset.id); if (!x) return;
  modal(`<h2>📞 ${esc(x.nom)}</h2><div class="grille"><div>${blocMemento(S.el.memento)}</div><div>
    <p>${x.tel ? `<a class="tel" href="tel:${esc(x.tel.replace(/[^\d+]/g, ''))}">☎ ${esc(x.tel)}</a>` : '<span class="doux">Téléphone non renseigné</span>'}<br><span class="petit doux">${esc(x.adresse)}${x.contact ? ` · Demander : ${esc(x.contact)}` : ''}</span></p>
    <label>Où en est cette demande ?<select id="d_statut">${Object.entries(STATUTS).map(([k, [l]]) => `<option value="${k}" ${k === x.statut ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Qui ai-je eu au téléphone ?<input id="d_interlocuteur" value="${esc(x.interlocuteur)}" placeholder="Nom et fonction"></label>
    <label>Quelle réponse ai-je eue ?<textarea id="d_reponse" rows="3">${esc(x.reponse)}</textarea></label>
    <label>Quelle suite dois-je donner ?<textarea id="d_suite" rows="2" placeholder="Envoyer mon CV, rappeler jeudi, me présenter le…">${esc(x.suite)}</textarea></label>
    <label>Date de relance ou de rendez-vous<input type="date" id="d_relance" value="${esc(x.dateRelance)}"></label>
    <button class="btn" data-a="sauverFiche" data-id="${x.id}">Enregistrer</button></div></div>`, true);
};
A.sauverFiche = async el => {
  const x = S.el.demandes.liste.find(d => d.id === el.dataset.id), avant = niveau(S.el);
  Object.assign(x, { statut: val('d_statut'), interlocuteur: val('d_interlocuteur'), reponse: val('d_reponse'), suite: val('d_suite'), dateRelance: val('d_relance'), majLe: maintenant() });
  if (x.statut !== 'a_appeler') x.appels.push({ date: maintenant(), statut: x.statut, interlocuteur: x.interlocuteur, reponse: x.reponse });
  await sauver('demandes');
  const apres = niveau(S.el);
  journal(`${x.nom} : ${STATUTS[x.statut][0]}${x.interlocuteur ? ` (contact : ${x.interlocuteur})` : ''}${apres !== avant ? ` — niveau ${avant} → ${apres}` : ''}`);
  modal(''); render(); toast(apres > avant ? `Bravo ! Tu passes au niveau ${apres} : ${NIV[apres].l}` : 'Fiche enregistrée');
};
A.supDemande = async el => {
  const l = S.el.demandes.liste, x = l.find(d => d.id === el.dataset.id);
  if (!x || !confirm(`Retirer « ${x.nom} » de tes appels ?`)) return;
  l.splice(l.indexOf(x), 1); await sauver('demandes'); journal(`Entreprise retirée : ${x.nom}`); render();
};

/* --- CV, lettre, memento --- */
function blocCorrection(doc) {
  const c = doc.correction; if (!c && !doc.valide) return '';
  return `<div class="correction ${doc.valide ? 'valide' : ''}"><b>${doc.valide ? '✅ Document validé' : '💬 Corrigé'}${c ? ` par ${esc(c.par)} le ${fmtDT(c.date)}` : ''}</b>${c && c.commentaire ? `\n${esc(c.commentaire)}` : ''}</div>`;
}
function formDoc(type, doc) {
  return CHAMPS[type].map(([k, l, ph, rows]) => `<label>${l}${rows === 1 ? `<input id="f_${k}" value="${esc(doc[k])}" placeholder="${esc(ph)}">` : `<textarea id="f_${k}" rows="${rows}" placeholder="${esc(ph)}">${esc(doc[k])}</textarea>`}</label>`).join('');
}
function lireDoc(type, doc) { for (const [k] of CHAMPS[type]) doc[k] = $('#f_' + k).value; }
function vueDoc(type) {
  const doc = S.el[type];
  if (type === 'cv') return vueCV(doc);
  if (type === 'lettre') return vueLettre(doc);
  if (type !== 'memento') return vueDepot(type, doc);
  return `<section class="carte"><h2>${TITRES[type]}</h2><p class="doux">Ton aide-mémoire pour téléphoner : quelques mots ou un texte pour te présenter personnellement et professionnellement. Il s’affiche dans chaque fiche d’appel.</p>
    <div class="alerte info petit">🔒 N’écris ici ni ton nom de famille, ni ton adresse, ni ton numéro de téléphone.</div>
    ${blocCorrection(doc)}${formDoc(type, doc)}
    <div class="actions"><button class="btn" data-a="sauverDoc" data-t="${type}">Enregistrer</button></div></section>`;
}
// CV et lettre : rédigés par l'élève, déposés en PDF dans l'application, annotés par le professeur.
function vueDepot(type, doc) {
  const quoi = type === 'cv' ? 'ton CV' : 'ta lettre de motivation', nb = nbAnnotations(doc);
  return `<section class="carte"><h2>${TITRES[type]}</h2>${blocCorrection(doc)}
    ${doc.fichierLe ? `<div class="fichier-depose"><span class="icone-pdf" aria-hidden="true">PDF</span><div><b>${TITRES[type]}</b> déposé le ${fmtDT(doc.fichierLe)}${doc.taille ? ` · ${tailleLisible(doc.taille)}` : ''}
        <br>${nb ? `✏️ <b>${nb} annotation${nb > 1 ? 's' : ''}</b> de ${esc(doc.annotations.par)} : regarde-les et corrige ton document.` : doc.aRelire ? '🟣 En attente de relecture par ton professeur.' : ''}</div></div>
      <div class="actions"><button class="btn" data-a="voirFichier" data-t="${type}">👁️ ${nb ? 'Voir les annotations' : 'Voir mon document'}</button></div>`
      : `<p>⬜ Pas encore déposé.${doc.deposeLe ? ` <span class="doux petit">(dépôt sur l’ENT signalé le ${fmtDT(doc.deposeLe)} : dépose-le maintenant ici)</span>` : ''}</p>`}
    <h3>${doc.fichierLe ? 'Déposer une nouvelle version' : 'Déposer ' + quoi}</h3>
    <ol>
      <li>Rédige ${quoi} (traitement de texte, modèle conseillé par ton professeur…) et enregistre-le <b>en PDF</b> : Fichier › Enregistrer sous (ou Exporter) › PDF.</li>
      <li>Choisis le fichier ci-dessous : ton professeur est prévenu et pourra l’annoter.${doc.fichierLe ? ' La nouvelle version remplace l’ancienne (et ses annotations).' : ''}</li>
    </ol>
    <label class="btn depot-fichier">📤 Choisir le PDF<input type="file" accept="application/pdf,.pdf" data-c="deposerFichier" data-t="${type}"></label>
    <p class="doux petit">🔒 Ton document est rangé dans un dossier privé de l’application, visible seulement par tes professeurs (4 Mo maximum). Il est supprimé avec ton compte.
      ${doc.fichierLe ? `<button type="button" class="lien" style="display:inline" data-a="retirerFichier" data-t="${type}">Retirer mon document</button>` : ''}</p></section>`;
}
A.sauverDoc = async el => {
  const t = el.dataset.t, doc = S.el[t]; lireDoc(t, doc);
  doc.aRelire = true; doc.valide = false; doc.majLe = maintenant();
  await sauver(t); journal(`${TITRES[t]} mis à jour`); toast('Enregistré — ton professeur pourra le relire'); render();
};

/* ---------- Événements ---------- */
// Retour visuel : le bouton cliqué affiche un indicateur d'attente et ne peut pas être recliqué
// tant que l'action (souvent 1 à 2 s avec Google) n'est pas terminée.
function lancer(f, el, ev) {
  const bouton = el && el.tagName === 'BUTTON' ? el : null;
  if (bouton && bouton.classList.contains('occupe')) return;
  let minuteur = null;
  if (bouton) minuteur = setTimeout(() => { bouton.classList.add('occupe'); bouton.setAttribute('aria-busy', 'true'); }, 120);
  (async () => f(el, ev))().catch(e => toast(e.message || 'Erreur', true)).finally(() => {
    clearTimeout(minuteur);
    if (bouton) { bouton.classList.remove('occupe'); bouton.removeAttribute('aria-busy'); }
  });
}
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-a]'); if (!el || !A[el.dataset.a]) return;
  if (el.tagName === 'BUTTON' || el.tagName === 'A') ev.preventDefault();
  lancer(A[el.dataset.a], el, ev);
});
document.addEventListener('change', ev => { const f = C[ev.target.dataset.c]; if (f) lancer(f, ev.target, ev); });
document.addEventListener('input', ev => {
  const t = ev.target, f = I[t.dataset.i]; if (f) lancer(f, t, ev);
  if (t.classList.contains('geo-adr')) { const p = t.dataset.p; $('#' + p + '_lat').value = ''; $('#' + p + '_lon').value = ''; $('#' + p + '_etat').textContent = 'Saisie modifiée : clique sur « Localiser ».'; }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && $('#modal').innerHTML) modal('');
  if (ev.key !== 'Enter') return;
  if (ev.target.matches('.auth input')) { const b = $('.auth .btn'); if (b) b.click(); }
  else if (ev.target.matches('.geo-adr')) { ev.preventDefault(); ev.target.parentElement.querySelector('button').click(); }
  else if (ev.target.matches('.eleve')) ev.target.click();
});

// Rafraîchissement périodique (conseils reçus côté élève, activité des élèves côté professeur)
setInterval(async () => {
  if (!S.user || $('#modal').innerHTML || S.dossier || document.hidden || $('#visio')) return;
  try {
    if (S.user.role !== 'eleve') { if (S.vue === 'tableau') { await chargerEleves(); majListe(); } else if (S.vue === 'visites') await majDemandes(); }
    else if (S.vue === 'accueil') {
      await chargerCommun(); S.el.prof = Object.assign(DEF.prof(), await getDoc(`eleve/${S.user.id}/prof`) || {});
      if (S.vue === 'accueil' && !$('#modal').innerHTML) render();
    }
  } catch { /* prochain essai */ }
}, 60000);

// Ouverture par l'icône PFMP de l'atelier électricité (même site) : laissez-passer déposé dans le navigateur, valable 90 secondes.
// Il remplace toujours la session en cours : sur un poste partagé, on n'ouvre jamais le compte du camarade précédent.
(() => {
  try {
    const p = localStorage.getItem('pfmp_passe'); if (!p) return;
    localStorage.removeItem('pfmp_passe'); localStorage.removeItem('stages_token'); S.token = ''; S.passe = p;
    Object.keys(sessionStorage).filter(k => k.startsWith('stages_kek_')).forEach(k => sessionStorage.removeItem(k));
    sessionStorage.setItem('pfmp_atelier', '1');
  } catch { /* stockage indisponible */ }
})();
// Toujours affiché (élèves et professeurs) ; pour le DDFPT, qui n'utilise pas l'atelier, seulement s'il en vient.
function retourAtelier() {
  let vient = false; try { vient = !!sessionStorage.getItem('pfmp_atelier'); } catch { /* */ }
  return vient || !S.user || S.user.role !== 'ddfpt' ? '<a class="retour-atelier" href="../schema/">← Retour à l’atelier</a>' : '';
}
window.addEventListener('DOMContentLoaded', async () => {
  if (S.passe) {
    const passe = S.passe; S.passe = '';
    try {
      const r = await api('POST', '/api/liaison/entrer', { passe });
      if (r.token) { S.token = r.token; localStorage.setItem('stages_token', r.token); } else S.lier = { passe: r.lien, nom: r.nom };
    } catch (e) { toast(e.message, true); }
  }
  if (S.token) {
    try { S.user = await api('GET', '/api/moi'); await charger(); }
    catch (e) {
      S.user = null;
      if (e.reseau) horsLigne = true;   // coupure réseau : on garde la session pour la prochaine ouverture
      else { S.token = ''; localStorage.removeItem('stages_token'); }
    }
  }
  if (horsLigne) { $('#app').innerHTML = `<div class="auth"><div class="carte" style="text-align:center"><h1 class="logo-auth"><img src="icons/logo-pfmp.png" alt="Queneau PFMP" width="720" height="242"></h1><p>📡 Pas de connexion au serveur.</p><p class="doux">Vérifie ta connexion Internet puis réessaie.</p><button class="btn" data-a="recharger">Réessayer</button></div></div>`; return; }
  if (!S.user) await chargerPublic();
  render(); rappelQuotidien();
});
let horsLigne = false;
A.recharger = () => location.reload();

/* ---------- Application installable (PWA) ---------- */
let invite = null;   // proposition d'installation du navigateur (Chrome, Edge, Android)
const installee = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const surIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
function blocInstaller() {
  if (installee()) return '';
  if (invite) return `<div class="installer"><button class="btn sec" data-a="installer">📲 Installer l’application</button></div>`;
  if (surIOS()) return `<div class="installer petit doux">📲 Pour installer l’application : bouton <b>Partager</b> de Safari, puis « Sur l’écran d’accueil ».</div>`;
  return '';
}
function majInstaller() { for (const z of $$('.zone-installer')) z.innerHTML = blocInstaller(); }
window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); invite = ev; majInstaller(); });
window.addEventListener('appinstalled', () => { invite = null; majInstaller(); toast('Application installée'); });
A.installer = async () => { if (!invite) return; invite.prompt(); await invite.userChoice; invite = null; majInstaller(); };
if ('serviceWorker' in navigator && window.isSecureContext) window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });

/* ---------- Mon compte : e-mail, téléphone (personnel), mot de passe ; mot de passe oublié ---------- */
function blocsCompte() {
  const u = S.user, perso = u.role !== 'eleve';
  return `<section class="carte"><h2>✉️ ${perso ? 'Mes coordonnées' : 'Récupérer mon mot de passe'}</h2>
    ${perso ? '<p class="doux petit">Votre adresse sert à recevoir les protocoles d’accord de vos classes et un lien si vous oubliez votre mot de passe. Votre téléphone n’est visible que par vous. Rien n’est montré aux élèves.</p>'
      : '<p class="doux petit">Facultatif : si tu indiques une adresse e-mail, tu pourras recevoir un lien pour choisir un nouveau mot de passe si tu l’oublies. Elle ne sert à rien d’autre et n’est visible que par toi. Sans adresse, ton professeur peut te donner un nouveau mot de passe.</p>'}
    <div class="deux"><label>Adresse e-mail${perso ? '' : ' <span class="doux petit">(facultatif)</span>'}<input id="c_email" type="email" value="${esc(u.email || '')}" autocomplete="email" placeholder="${perso ? 'prenom.nom@ac-normandie.fr' : 'ton.adresse@exemple.fr'}"></label>
      ${perso ? `<label>Téléphone<input id="c_tel" type="tel" value="${esc(u.tel || '')}" autocomplete="tel" placeholder="06 12 34 56 78"></label>` : ''}</div>
    <div class="actions"><button class="btn" data-a="sauverCompte">Enregistrer</button></div></section>
  <section class="carte"><h2>🔐 Changer mon mot de passe</h2>
    <div class="deux"><label>Mot de passe actuel<input id="c_ancien" type="password" autocomplete="current-password"></label>
      <label>Nouveau mot de passe <span class="doux petit">(6 caractères minimum)</span><input id="c_nouveau" type="password" autocomplete="new-password"></label>
      <label>Confirmer le nouveau mot de passe<input id="c_nouveau2" type="password" autocomplete="new-password"></label></div>
    <div class="actions"><button class="btn" data-a="changerMdp">Changer mon mot de passe</button></div>
    <p class="doux petit">Tes autres appareils connectés seront déconnectés.${u.atelier ? ' L’ouverture directe depuis l’atelier sera à refaire une fois.' : ''}</p></section>${u.atelier ? `
  <section class="carte"><h2>🔗 Atelier électricité</h2><p>L’icône PFMP de l’atelier ouvre ce compte sans mot de passe.</p>
    <div class="actions"><button class="btn sec" data-a="rompreAtelier">Ne plus relier ce compte</button></div></section>` : ''}`;
}
function vueMonCompte() {
  const u = S.user;
  return `<section class="carte"><h2>👤 Mon profil</h2>
    <p><b>${esc(nomComplet(u))}</b> · ${u.role === 'ddfpt' ? 'DDFPT' : 'Professeur'}${u.chef ? ' · signe pour le chef d’établissement' : ''}<br><span class="doux">Identifiant de connexion : <b>${esc(u.identifiant)}</b></span></p></section>${blocsCompte()}`;
}
A.rompreAtelier = async () => { Object.assign(S.user, await api('POST', '/api/liaison/rompre')); render(); toast('Compte séparé de l’atelier'); };
A.sauverCompte = async () => {
  const u = await api('POST', '/api/moi/profil', { email: val('c_email'), tel: $('#c_tel') ? val('c_tel') : '' });
  Object.assign(S.user, u); render(); toast('Enregistré');
};
// Changement du mot de passe : la session continue ; pour un élève, la clé de ses conventions est re-chiffrée avec le nouveau mot de passe.
A.changerMdp = async () => {
  const ancien = $('#c_ancien').value, nouveau = $('#c_nouveau').value;
  if (!ancien) throw new Error('Indique ton mot de passe actuel.');
  if (nouveau.length < 6) throw new Error(ERR.motdepasse_court);
  if (nouveau !== $('#c_nouveau2').value) throw new Error('Les deux nouveaux mots de passe ne sont pas identiques.');
  const r = await api('POST', '/api/moi/motdepasse', { ancien, nouveau });
  S.token = r.token; localStorage.setItem('stages_token', r.token); Object.assign(S.user, r.user);
  if (S.user.role === 'eleve') {
    try {
      const vieille = await CONV.cleDepuisMotDePasse(ancien, S.user.identifiant), neuve = await CONV.cleDepuisMotDePasse(nouveau, S.user.identifiant);
      for (const m of (await api('GET', '/api/conventions')) || []) {
        if (!m.cleEleve) continue;
        try { await api('POST', '/api/convention/cle', { id: m.id, cleEleve: await CONV.chiffrer(await CONV.dechiffrer(m.cleEleve, vieille), neuve) }); } catch { /* convention illisible : ignorée */ }
      }
    } catch { /* conventions indisponibles sur ce serveur */ }
    await memoriserCle(S.user, nouveau, S.user.identifiant);
  }
  render(); toast('Mot de passe changé');
};
A.oubli = async () => {
  const id = val('o_id'); if (!id) throw new Error('Indique ton identifiant ou ton adresse e-mail.');
  await api('POST', '/api/public/oubli', { identifiant: id });
  $('#app').querySelector('.carte').insertAdjacentHTML('beforeend', '<div class="alerte ok" style="margin-top:12px">📧 Si ce compte a une adresse e-mail enregistrée, un lien vient d’y être envoyé (pense à regarder dans les indésirables). Il est valable 1 heure.</div>');
};
A.reinit = async () => {
  const mdp = $('#r_pw').value;
  if (mdp.length < 6) throw new Error(ERR.motdepasse_court);
  if (mdp !== $('#r_pw2').value) throw new Error('Les deux mots de passe ne sont pas identiques.');
  const r = await api('POST', '/api/public/reinit', { jeton: S.jetonReinit, motdepasse: mdp });
  S.jetonReinit = ''; await memoriserCle(r.user, mdp, r.user.identifiant); await ouvrirSession(r); toast('Nouveau mot de passe enregistré');
};
// Lien reçu par e-mail : « #reinit=<jeton> » (retiré aussitôt de la barre d'adresse)
(() => { const m = /^#reinit=([a-f0-9]{32})$/.exec(location.hash); if (m) { S.jetonReinit = m[1]; S.auth = 'reinit'; S.token = ''; localStorage.removeItem('stages_token'); history.replaceState(null, '', location.pathname + location.search); } })();
