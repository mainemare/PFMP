'use strict';
/* ===== Suivi des stages — console professeur ===== */

const PALETTE = ['#3b4cca', '#0d9488', '#c2410c', '#7c3aed', '#be185d', '#0369a1', '#4d7c0f', '#a16207'];
const classeDe = d => S.classes.find(c => c.id === d.profil.classeId);
const urgences = () => S.eleves.filter(e => enUrgence(e.d));
const nomEleve = e => `${e.d.profil.prenom} ${e.d.profil.nom}`.trim() || e.identifiant;
const nomProf = id => { const p = S.profs.find(x => x.id === id); return p ? nomComplet(p) : ''; };
const eleveOuvert = () => S.eleves.find(e => e.id === S.dossier);

async function chargerEleves() {
  S.eleves = (await api('GET', '/api/eleves')).map(e => ({ id: e.id, identifiant: e.identifiant, d: normaliser(e.docs), suivi: ((e.docs && e.docs.suiviprof) || {}).notes || [] }))
    .sort((a, b) => (a.d.profil.nom + a.d.profil.prenom).localeCompare(b.d.profil.nom + b.d.profil.prenom, 'fr'));
  if (S.codeEleve === undefined) { try { const c = (await api('GET', '/api/admin/codes')) || {}; S.codeEleve = c.codeEleve || ''; S.codeOffres = c.codeOffres || ''; } catch { S.codeEleve = ''; S.codeOffres = ''; } }
  await Promise.all([chargerConventions(), chargerEtab(), chargerPropositions(), chargerVisites(), chargerOffresProposees()]);
}
// Relit la version à jour sur le serveur avant de la modifier (plusieurs professeurs peuvent travailler en même temps).
async function mutProf(id, fn) {
  const k = `eleve/${id}/prof`, frais = Object.assign(DEF.prof(), await getDoc(k) || {});
  fn(frais); await putDoc(k, frais);
  const e = S.eleves.find(x => x.id === id); if (e) e.d.prof = frais;
}
async function mutCommun(nom, fn) {
  const frais = (await getDoc('commun/' + nom)) || { [nom]: [] };
  fn(frais[nom]); await putDoc('commun/' + nom, frais); S[nom] = frais[nom];
}

function vueProf() {
  switch (S.vue) {
    case 'classes': return vueClasses();
    case 'moncompte': return vueMonCompte();
    case 'entreprises': return vueBase();
    case 'carte': return vueCarteProf();
    case 'synthese': return vueSynthese();
    case 'visites': return vueVisites();
    case 'offres': return vueOffresProf();
    case 'alertes': return vueAlertes();
    default: return vueTableau();
  }
}

/* ---------- Tableau de bord ---------- */
function vueTableau() {
  const f = S.f, base = f.classe ? S.eleves.filter(e => e.d.profil.classeId === f.classe) : S.eleves;
  const u = urgences().filter(e => !f.classe || e.d.profil.classeId === f.classe), par = NIV.map((_, n) => base.filter(e => niveau(e.d) === n).length);
  return `${u.length ? `<div class="alerte urgent" role="alert">🚨 <b>Plan d’urgence à déclencher</b> : ${u.length} élève(s) à 10 jours ou moins du stage sans convention signée. <button class="btn mini" data-a="aller" data-v="alertes">Voir les alertes</button></div>` : ''}
  <div class="stats">${NIV.map((v, n) => `<div class="stat" style="--c:${v.c}"><b>${par[n]}</b><span>${n} · ${v.l}${n === 2 && par[n] ? `<br>dont ${base.filter(e => tresActive(e.d)).length} très active(s)` : ''}</span></div>`).join('')}</div>
  ${statsParClasse()}
  <section class="carte filtres">
    <label>Rechercher un élève<input data-i="filtre" data-k="q" value="${esc(f.q)}" placeholder="Nom ou prénom"></label>
    <label>Classe<select data-c="filtre" data-k="classe"><option value="">Toutes</option>${classesVisibles().map(c => `<option value="${c.id}" ${f.classe === c.id ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>
    <label>Niveau<select data-c="filtre" data-k="niveau"><option value="">Tous</option>${NIV.map((v, n) => `<option value="${n}" ${f.niveau === String(n) ? 'selected' : ''}>${n} · ${v.l}</option>`).join('')}</select></label>
    <label style="align-self:center"><input type="checkbox" data-c="filtre" data-k="urg" ${f.urg ? 'checked' : ''}>Urgences seulement</label>
  </section>
  <div id="liste">${listeClasses()}</div>`;
}
function listeClasses() {
  const f = S.f, q = f.q.trim().toLowerCase(), filtre = !!(q || f.niveau !== '' || f.urg);
  const vus = S.eleves.filter(e => (!q || nomEleve(e).toLowerCase().includes(q)) && (f.niveau === '' || niveau(e.d) === +f.niveau) && (!f.urg || enUrgence(e.d)));
  const groupes = classesVisibles().filter(c => !f.classe || c.id === f.classe).map(c => ({ c, els: vus.filter(e => e.d.profil.classeId === c.id) }));
  const orphelins = vus.filter(e => !classeDe(e.d));
  if (orphelins.length && !f.classe) groupes.push({ c: { nom: 'Sans classe', couleur: '#64748b', periodes: [] }, els: orphelins });
  const html = groupes.filter(g => g.els.length || !filtre).map(g => {
    const p = periodeCourante(g.c), j = p ? jours(p.debut) : null;
    return `<section class="classe" style="--cc:${esc(g.c.couleur)}"><header><h2>${esc(g.c.nom)}</h2><span>${g.els.length} élève(s)</span>
      ${p ? `<span>📅 ${esc(p.label || 'Stage')} : ${fmt(p.debut)} → ${fmt(p.fin)}${j > 0 ? ` · <b>J-${j}</b>` : ''}</span>` : '<span>Dates non fixées</span>'}
      ${nomsReferents(g.c) ? `<span>Référent${referentsDe(g.c).length > 1 ? 's' : ''} : ${esc(nomsReferents(g.c))}</span>` : ''}</header>
      <div class="cartes">${g.els.length ? g.els.map(carteEleve).join('') : '<p class="doux">Aucun élève inscrit dans cette classe.</p>'}</div></section>`;
  }).join('');
  return html || `<section class="carte"><p>${S.classes.length ? 'Aucun élève ne correspond à ces critères.' : 'Commencez par créer vos classes et leurs dates de stage dans « Classes et dates ». Les élèves pourront ensuite s’inscrire.'}</p></section>`;
}
function carteEleve(e) {
  const d = e.d, n = niveau(d), dt = datesEleve(d), dern = d.journal.evenements[d.journal.evenements.length - 1];
  const relire = ['cv', 'lettre', 'memento'].filter(t => d[t].aRelire).length;
  return `<article class="eleve" style="--c:${NIV[n].c}" data-a="ouvrir" data-id="${e.id}" tabindex="0" role="button" aria-label="Ouvrir le dossier de ${esc(nomEleve(e))}">
    <h3>${esc(nomEleve(e))}</h3>${barre(n, true, d)}
    <div class="infos">${demandesP(d).length} entreprise(s) suivie(s)${periodesEleve(d).length > 1 ? ` (${esc((periodesEleve(d).find(p => cleP(p) === periodeActive(d)) || {}).label || 'période en cours')})` : ''}<br>${dern ? `Dernière activité : ${fmt(dern.date)}` : 'Aucune activité'}</div>
    <div class="tags">${enUrgence(d) ? `<span class="badge urg">🚨 URGENCE${dt ? ` J${jours(dt.debut) > 0 ? '-' + jours(dt.debut) : ''}` : ''}</span>` : ''}
      ${d.prof.urgence ? `<span class="badge" style="background:#0d9488">Pris en main</span>` : ''}
      ${relire ? `<span class="badge" style="background:#7c3aed">${relire} doc. à relire</span>` : ''}
      ${d.demandes.liste.some(x => protocoleAValider(e, x)) ? '<span class="badge" style="background:#7c3aed">🤝 protocole à valider</span>' : ''}
      ${d.demandes.liste.some(x => x.pronote && x.pronote.declareLe && x.statut !== 'convention') ? '<span class="badge" style="background:#0369a1">🏁 convention Pronote à confirmer</span>' : ''}
      ${typeof badgeConvention === 'function' ? badgeConvention(e) : ''}
      ${dt && dt.derog ? '<span class="badge clair">Dates dérogatoires</span>' : ''}
      ${niveauForceDe(d) != null ? '<span class="badge clair">Niveau fixé par le prof</span>' : ''}</div></article>`;
}
function majListe() { const l = $('#liste'); if (l) l.innerHTML = listeClasses(); }
C.filtre = el => { S.f[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; if (el.dataset.k === 'classe') render(); else majListe(); };
I.filtre = C.filtre;
A.ouvrir = el => { S.dossier = el.dataset.id; S.onglet = el.dataset.o || 'synthese'; render(); };
A.fermerDossier = () => { S.dossier = null; render(); };
A.onglet = el => { S.onglet = el.dataset.o; render(); };

/* ---------- Dossier d'un élève ---------- */
function vueDossier() {
  const e = eleveOuvert(); if (!e) { S.dossier = null; return ''; }
  const d = e.d, n = niveau(d), dt = datesEleve(d), cl = classeDe(d);
  const onglets = [['synthese', 'Synthèse'], ['suivi', `Demandes (${d.demandes.liste.length})`], ['cv', 'CV'], ['lettre', 'Lettre'], ['memento', 'Memento'], ['conseils', 'Conseils et entreprises'], ['activite', 'Activité']];
  // Journal de bord : pour les professeurs seulement (inutile pour le DDFPT).
  if (S.user.role !== 'ddfpt') { const nb = nbBordALire(d); onglets.splice(4, 0, ['bord', `Journal de bord${nb ? ` (${nb})` : ''}`]); }
  { const pf = d.prof.portfolio, aValider = d.portfolio && (d.portfolio.raison || d.portfolio.cdc) && (!pf || !pf.valide || String(d.portfolio.majLe) > String(pf.date));
    onglets.splice(onglets.findIndex(o => o[0] === 'memento'), 0, ['portfolio', `Portfolio${pf && pf.valide ? ` (${String(pf.total).replace('.', ',')}/20)` : aValider ? ' 🟣' : ''}`]); }
  { const pa = Object.values((d.attestation && d.attestation.periodes) || {}); onglets.splice(onglets.findIndex(o => o[0] === 'conseils'), 0, ['attestation', `Attestation${pa.some(x => x.fichierLe && !x.valide) ? ' 🟣' : pa.some(x => x.valide) ? ' ✅' : ''}`]); }
  { const evs = Object.values((d.prof && d.prof.evaluations) || {}), v = evs.filter(x => x.valide).map(x => noteEval(x)).filter(x => x.n).pop();
    onglets.splice(onglets.findIndex(o => o[0] === 'attestation') + 1, 0, ['evaluation', `Évaluation${v ? ` (${fmtN(v.sur20)}/20)` : evs.length ? ' ✏️' : ''}`]); }
  if (voitSuivi(e)) onglets.splice(onglets.findIndex(o => o[0] === 'suivi') + 1, 0, ['suiviprof', `🗒️ Suivi profs${e.suivi.length ? ` (${e.suivi.length})` : ''}`]);
  if ((S.onglet === 'bord' && S.user.role === 'ddfpt') || (S.onglet === 'suiviprof' && !voitSuivi(e))) S.onglet = 'synthese';
  const corps = { synthese: dosSynthese, suivi: dosSuivi, cv: () => dosDoc(e, 'cv'), lettre: () => dosDoc(e, 'lettre'), memento: () => dosDoc(e, 'memento'), attestation: dosAttestation, evaluation: dosEvaluation, conseils: dosConseils, activite: dosActivite, bord: dosBord, portfolio: dosPortfolio, suiviprof: dosSuiviProf }[S.onglet](e);
  return `<div class="overlay" data-a="fond" data-dossier="1"><div class="fenetre large" role="dialog" aria-modal="true"><button class="fermer" data-a="fermerDossier" aria-label="Fermer">✕</button>
    <div class="dossier-tete" style="--c:${NIV[n].c}"><h2>${esc(nomEleve(e))} <span class="badge" style="background:${esc(cl ? cl.couleur : '#64748b')}">${esc(cl ? cl.nom : 'Sans classe')}</span>
      ${enUrgence(d) ? '<span class="badge urg">🚨 PLAN D’URGENCE</span>' : ''}</h2>${barre(n, false, d)}
      <p class="petit" style="margin:8px 0 0">${dt ? `📅 Stage du ${fmt(dt.debut)} au ${fmt(dt.fin)}${jours(dt.debut) > 0 ? ` · J-${jours(dt.debut)}` : ''}${dt.derog ? ` · <b>dates dérogatoires</b>${dt.motif ? ` (${esc(dt.motif)})` : ''}` : ''}` : 'Dates de stage non fixées'}</p></div>
    <div class="onglets">${onglets.map(([k, l]) => `<button data-a="onglet" data-o="${k}" class="${S.onglet === k ? 'actif' : ''}">${l}${d[k] && d[k].aRelire ? ' 🟣' : ''}</button>`).join('')}</div>${corps}</div></div>`;
}
function dosSynthese(e) {
  const d = e.d, p = d.profil, o = d.prof.dates || {}, u = d.prof.urgence;
  return `<div class="grille"><div>
    <h3>Profil</h3><p>Identifiant : <b>${esc(e.identifiant)}</b></p>
    <h3>Communes de résidence</h3>${p.residences.length ? p.residences.map(r => `<p>📍 <b>${esc(r.label)}</b> — ${esc(r.adresse)} · rayon ${r.rayon} km</p>`).join('') : '<p class="doux">Non renseignés.</p>'}
    <h3>Dossier</h3><p>${['cv', 'lettre', 'memento'].map(t => `${TITRES[t]} : ${d[t].valide ? '✅ validé' : d[t].aRelire ? '🟣 à relire' : d[t].correction ? 'corrigé' : t === 'memento' ? (d[t].majLe ? 'rédigé' : '⬜ non commencé') : '⬜ non déposé'}`).join('<br>')}</p>
    ${enUrgence(d) ? `<div class="alerte urgent"><b>🚨 Plan d’urgence</b><br>${u ? `Pris en main par ${esc(u.par)} le ${fmtDT(u.date)}${u.note ? `<br>« ${esc(u.note)} »` : ''}` : 'Personne n’a encore pris ce dossier en main.'}
      <label style="margin-top:8px">Note<input id="u_note" value="${esc(u ? u.note : '')}" placeholder="Actions engagées…"></label><button class="btn mini" data-a="prendreEnMain">${u ? 'Mettre à jour' : 'Je prends ce dossier en main'}</button></div>` : ''}
  </div><div>
    ${blocPeriodesProf(e)}<h3>Niveau d’avancement${periodesEleve(d).length > 1 ? ' (période en cours)' : ''}</h3><label>Niveau affiché<select data-c="niveauForce"><option value="">Automatique (actuellement ${niveauAuto(d)})</option>
      ${NIV.map((v, n) => `<option value="${n}" ${niveauForceDe(d) === n ? 'selected' : ''}>Fixer à ${n} · ${v.l}</option>`).join('')}</select></label>
    <h3>Dates de stage dérogatoires</h3><p class="doux petit">À utiliser à la marge : remplace les dates de la classe pour cet élève uniquement.</p>
    <div class="deux"><label>Début<input type="date" id="o_debut" value="${esc(o.debut || '')}"></label><label>Fin<input type="date" id="o_fin" value="${esc(o.fin || '')}"></label></div>
    <label>Motif<input id="o_motif" value="${esc(o.motif || '')}"></label>
    <div class="actions"><button class="btn mini" data-a="derogUn">Appliquer</button>${d.prof.dates ? '<button class="btn mini sec" data-a="derogUnRetirer">Revenir aux dates de la classe</button>' : ''}</div>
    <h3 style="margin-top:18px">Compte de l’élève</h3><div class="ligne"><input id="n_mdp" placeholder="Nouveau mot de passe provisoire" aria-label="Nouveau mot de passe provisoire"><button class="btn mini sec" data-a="resetMdp">Réinitialiser</button></div>
    <div class="actions"><button class="btn mini danger" data-a="supEleve">Supprimer ce compte élève</button></div>
  </div></div>`;
}
C.niveauForce = async el => { const e = eleveOuvert(); await mutProf(S.dossier, p => { p.niveauForce = el.value === '' ? null : +el.value; p.niveauForceP = el.value === '' ? null : periodeActive(e.d); }); render(); toast('Niveau mis à jour'); };
A.prendreEnMain = async () => { const note = val('u_note'); await mutProf(S.dossier, p => { p.urgence = { par: nomComplet(S.user), parId: S.user.id, date: maintenant(), note }; }); render(); toast('Dossier pris en main'); };
function lireDerog(pd, pf, pm) {
  const d = { debut: val(pd), fin: val(pf), motif: val(pm) };
  if (!d.debut || !d.fin) throw new Error('Indiquez la date de début et la date de fin.');
  if (d.fin < d.debut) throw new Error('La date de fin est avant la date de début.');
  return d;
}
A.derogUn = async () => { const dates = lireDerog('o_debut', 'o_fin', 'o_motif'); await mutProf(S.dossier, p => { p.dates = dates; }); render(); toast('Dates dérogatoires appliquées'); };
A.derogUnRetirer = async () => { await mutProf(S.dossier, p => { p.dates = null; }); render(); };
A.resetMdp = async () => { await api('POST', '/api/admin/motdepasse', { id: S.dossier, motdepasse: $('#n_mdp').value }); $('#n_mdp').value = ''; toast('Mot de passe réinitialisé'); };
A.supEleve = async () => {
  const e = eleveOuvert();
  if (!confirm(`Supprimer définitivement le compte et le dossier de ${nomEleve(e)} ?`)) return;
  await api('POST', '/api/admin/supprimer', { id: e.id }); S.dossier = null; await chargerEleves(); render();
};
const dosSuivi = e => blocPriseEnMain(e) + dosSuiviListe(e);
const dosSuiviListe = e => {
  const d = e.d, ps = periodesEleve(d), carte = x => blocProtocoleProf(e, x) + blocPronoteProf(e, x) + blocValiderSansDoc(e, x) + blocConventionProf(e, x) + carteDemande(x, true) + blocSuiviDemande(e, x);
  if (!d.demandes.liste.length) return '<p class="doux">L’élève n’a encore sélectionné aucune entreprise.</p>';
  if (ps.length < 2) return [...d.demandes.liste].reverse().map(carte).join('');
  // Plusieurs périodes : les demandes sont séparées, période par période (la période en cours d'abord).
  const act = periodeActive(d), ordre = [...ps].sort((a, b) => (cleP(b) === act) - (cleP(a) === act) || b.debut.localeCompare(a.debut));
  return ordre.map(p => { const k = cleP(p), l = demandesP(d, k);
    return `<div class="titre-periode"><h3>📅 ${esc(p.label || 'Stage')} <span class="petit doux">${fmt(p.debut)} → ${fmt(p.fin)}</span>${k === act ? ' <span class="badge" style="background:#2563eb">en cours</span>' : ''}</h3>${barre(niveau(d, k), true, d, k)}</div>
      ${l.length ? [...l].reverse().map(carte).join('') : '<p class="doux">Aucune entreprise pour cette période.</p>'}`; }).join('');
};
// Synthèse du dossier : avancement de la recherche pour chaque période.
function blocPeriodesProf(e) {
  const d = e.d, ps = periodesEleve(d), act = periodeActive(d);
  if (ps.length < 2) return '';
  return `<h3>Recherche par période</h3><div class="periodes-liste">${ps.map(p => { const k = cleP(p);
    return `<div class="periode-ligne ${k === act ? 'ici' : ''}"><div><b>${esc(p.label || 'Stage')}</b>${k === act ? ' <span class="badge" style="background:#2563eb">en cours</span>' : ''}<br><span class="petit doux">${fmt(p.debut)} → ${fmt(p.fin)} · ${demandesP(d, k).length} entreprise(s), ${nbContactees(d, k)} contactée(s)</span></div>${barre(niveau(d, k), true, d, k)}</div>`; }).join('')}</div>`;
}

/* ---------- Validation du protocole d'accord (professeur référent) ---------- */
const protocoleAValider = (e, x) => { const p = x.protocole, v = validationDe(e.d, x.id); return !!(p && p.soumisLe && (!v || p.soumisLe > v.date)); };
const protocolesAValider = () => S.eleves.flatMap(e => e.d.demandes.liste.filter(x => protocoleAValider(e, x)).map(x => ({ e, x })));
const estReferentDe = e => { const r = referentsDe(classeDe(e.d)); return !r.length || r.includes(S.user.id); };
function blocProtocoleProf(e, x) {
  const p = x.protocole; if (!p || !p.soumisLe) return '';
  const v = validationDe(e.d, x.id), attente = protocoleAValider(e, x), n = p.ent || {}, h = p.horaires || {};
  const li = (t, val) => val ? `<dt>${t}</dt><dd>${esc(val)}</dd>` : '';
  const horaires = JOURS.map(([j, l]) => { const m = [h[j + '_matin_de'], h[j + '_matin_a']], a = [h[j + '_apresmidi_de'], h[j + '_apresmidi_a']];
    const t = [m[0] && `${m[0]}–${m[1] || '?'}`, a[0] && `${a[0]}–${a[1] || '?'}`].filter(Boolean).join(' / '); return t ? `${l} ${t}` : ''; }).filter(Boolean).join(' · ');
  const cl = classeDe(e.d), ref = nomsReferents(cl);
  return `<div class="demande protocole-prof ${attente ? 'attente' : ''}" style="--c:${attente ? '#7c3aed' : v && v.avis === 'favorable' ? '#15803d' : '#b91c1c'}">
    <div class="tete"><b>🤝 Protocole d’accord — ${esc(n.entreprise || x.nom)}</b>
      <span class="badge" style="background:${attente ? '#7c3aed' : v.avis === 'favorable' ? '#15803d' : '#b91c1c'}">${attente ? 'À valider' : v.avis === 'favorable' ? 'Validé' : 'Refusé'}</span></div>
    <p class="petit doux">Soumis le ${fmtDT(p.soumisLe)}${x.protocoleEnvoyeLe ? ' · PDF envoyé par e-mail au référent' : ''}.</p>
    <dl>${li('Adresse', n.adresse)}${li('Téléphone', n.tel)}${li('SIRET', n.siret)}${li('Signataire', [n.signataire, n.fonctionSignataire].filter(Boolean).join(', '))}
      ${li('Tuteur', [n.tuteur, n.fonctionTuteur].filter(Boolean).join(', '))}${li('Domaine', n.domaine)}${li('Lieu si différent', n.lieu)}
      ${li('Signature électronique', p.signElec === 'oui' ? 'Acceptée' : p.signElec === 'non' ? 'Refusée' : '')}${li('Horaires', horaires)}${horaires ? li('Total par semaine', fmtHeures(JOURS.reduce((s, [j]) => s + CONV.dureeJour(h, j), 0))) : ''}</dl>
    ${v && !attente ? `<p class="petit">${v.avis === 'favorable' ? '✅ Avis favorable' : '❌ Avis défavorable'} de ${esc(v.par)} le ${fmtDT(v.date)}${v.motif ? ` — « ${esc(v.motif)} »` : ''}</p>` : ''}
    ${estReferentDe(e) ? `<label class="petit" style="margin-top:8px">Motif / commentaire${attente ? '' : ' (pour modifier l’avis)'}<input id="vp_${x.id}" placeholder="Facultatif pour un avis favorable"></label>
      <div class="actions"><button class="btn mini" data-a="validerProtocole" data-id="${x.id}" data-avis="favorable">✅ Avis favorable</button>
        <button class="btn mini danger" data-a="validerProtocole" data-id="${x.id}" data-avis="defavorable">❌ Avis défavorable</button></div>`
      : `<p class="petit doux">Seul le professeur référent de la classe${ref ? ` (${esc(ref)})` : ''} peut valider ce protocole.</p>`}</div>`;
}
A.validerProtocole = async el => {
  const e = eleveOuvert(), id = el.dataset.id, avis = el.dataset.avis, motif = val('vp_' + id);
  if (avis === 'defavorable' && !motif) throw new Error('Indiquez le motif de l’avis défavorable : il sera montré à l’élève.');
  await mutProf(e.id, p => { p.validations = p.validations || {}; p.validations[id] = { avis, motif, date: maintenant(), par: nomComplet(S.user), parId: S.user.id }; });
  // Avis favorable : la demande passe à « Accord – protocole signé » (niveau 4).
  const k = `eleve/${e.id}/demandes`, dem = Object.assign(DEF.demandes(), await getDoc(k) || {});
  const x = dem.liste.find(d => d.id === id);
  if (x && avis === 'favorable' && !['convention'].includes(x.statut)) { x.statut = 'protocole'; x.majLe = maintenant(); await putDoc(k, dem); e.d.demandes = dem; }
  render(); toast(avis === 'favorable' ? 'Protocole validé' : 'Avis défavorable enregistré');
};
const dosActivite = e => e.d.journal.evenements.length ? `<ul class="journal">${[...e.d.journal.evenements].reverse().map(v => `<li><time>${fmtDT(v.date)}</time>${esc(v.texte)}</li>`).join('')}</ul>` : '<p class="doux">Aucune activité enregistrée.</p>';
function dosDoc(e, t) {
  const doc = e.d[t], memento = t === 'memento';
  const intro = memento
    ? (doc.majLe ? `Dernière modification par l’élève : ${fmtDT(doc.majLe)}.` : 'L’élève n’a pas encore travaillé son memento.') + ' Vous pouvez corriger directement le texte et laisser un commentaire.'
    : doc.fichierLe ? `📄 PDF déposé par l’élève le ${fmtDT(doc.fichierLe)}${doc.taille ? ` (${tailleLisible(doc.taille)})` : ''}. Ouvrez-le pour l’annoter : remarques numérotées, surligneur, stylo. L’élève voit vos annotations sur son document.`
      : doc.deposeLe ? `Dépôt sur l’ENT signalé le ${fmtDT(doc.deposeLe)} (ancienne méthode). L’élève peut maintenant déposer son PDF directement dans l’application.`
      : 'L’élève n’a pas encore déposé son document.';
  const nb = nbAnnotations(doc);
  return `<p class="doux">${intro}</p>
    ${!memento && doc.fichierLe ? `<div class="actions" style="margin-top:0"><button class="btn" data-a="annoterFichier" data-t="${t}">✏️ Ouvrir et annoter</button>${nb ? `<span class="petit doux">${nb} annotation${nb > 1 ? 's' : ''} · ${esc(doc.annotations.par)}, ${fmtDT(doc.annotations.date)}</span>` : ''}</div>` : ''}
    ${blocCorrection(doc)}${memento ? formDoc(t, doc) : ''}
    <label>Commentaire pour l’élève<textarea id="f_commentaire" rows="3">${esc(doc.correction ? doc.correction.commentaire : '')}</textarea></label>
    <label><input type="checkbox" id="f_valide" ${doc.valide ? 'checked' : ''}>Document validé</label>
    <button class="btn" data-a="corriger" data-t="${t}">Enregistrer la correction</button>`;
}
A.corriger = async el => {
  const t = el.dataset.t, e = eleveOuvert(), doc = e.d[t]; if (CHAMPS[t]) lireDoc(t, doc);
  // CV / lettre : on repart de la version enregistrée (l'élève a pu déposer une nouvelle version entre-temps).
  else Object.assign(doc, await getDoc(`eleve/${e.id}/${t}`) || {});
  doc.correction = { par: nomComplet(S.user), date: maintenant(), commentaire: val('f_commentaire') };
  doc.valide = $('#f_valide').checked; doc.aRelire = false;
  await putDoc(`eleve/${e.id}/${t}`, doc); render(); toast('Correction enregistrée');
};
function dosConseils(e) {
  const d = e.d;
  return `<div class="grille"><div><h3>Conseils donnés</h3>
    ${d.prof.conseils.length ? [...d.prof.conseils].reverse().map(c => `<div class="conseil"><div class="petit doux">${esc(c.profNom)} · ${fmtDT(c.date)} · ${d.etat.conseilsLus.includes(c.id) ? 'lu' : 'non lu'}
      <button class="lien" style="display:inline" data-a="supConseil" data-id="${c.id}">supprimer</button></div>${esc(c.texte)}</div>`).join('') : '<p class="doux">Aucun conseil.</p>'}
    <label>Nouveau conseil<textarea id="k_texte" rows="3" placeholder="Pense à rappeler…, ton accroche est trop longue…"></textarea></label><button class="btn" data-a="conseil">Envoyer le conseil</button>
  </div><div><h3>Entreprises proposées à l’élève</h3>
    ${d.prof.propositions.length ? d.prof.propositions.map(p => { const en = S.entreprises.find(x => x.id === idEnt(p.entrepriseId)); const pris = d.demandes.liste.some(x => idEnt(x.entrepriseId) === idEnt(p.entrepriseId));
      return `<p>🏢 <b>${esc(en ? en.nom : 'Entreprise supprimée')}</b> <span class="badge clair">${pris ? 'ajoutée à ses appels' : 'pas encore retenue'}</span><br><span class="petit doux">${esc(p.profNom)} · ${fmt(p.date)}${p.message ? ` · « ${esc(p.message)} »` : ''}</span></p>`; }).join('') : '<p class="doux">Aucune proposition.</p>'}
    <div class="deux"><label>Secteur<select id="k_secteur" data-c="secteurProposer">${optionsSecteur(S.secteurBase)}</select></label>
      <label>Proposer une entreprise de la base <span class="doux petit">(les plus proches de l’élève d’abord)</span><select id="k_ent">${optionsProposer(e)}</select></label></div>
    <details style="margin-bottom:12px"><summary>…ou saisir une nouvelle adresse d’entreprise</summary>
      <label style="margin-top:8px">Nom<input id="kn_nom"></label><div style="font-weight:600;font-size:.88rem">Adresse</div>${champGeo('kn', '', null, null)}
      <div class="deux" style="margin-top:10px"><label>Téléphone<input id="kn_tel"></label><label>Contact<input id="kn_contact"></label></div></details>
    <label>Message pour l’élève<input id="k_msg" placeholder="Appelle de ma part, demande M. …"></label><button class="btn" data-a="proposer">Proposer cette entreprise</button>
  </div></div>`;
}
A.conseil = async () => {
  const texte = val('k_texte'); if (!texte) throw new Error('Écrivez votre conseil.');
  await mutProf(S.dossier, p => p.conseils.push({ id: uid(), date: maintenant(), profNom: nomComplet(S.user), texte })); render(); toast('Conseil envoyé');
};
A.supConseil = async el => { await mutProf(S.dossier, p => { p.conseils = p.conseils.filter(c => c.id !== el.dataset.id); }); render(); };
A.proposer = async () => {
  let id = val('k_ent');
  if (val('kn_nom')) {
    const n = { id: uid(), nom: val('kn_nom'), secteur: '', ...lireGeo('kn'), tel: val('kn_tel'), email: '', contact: val('kn_contact'), notes: `Ajoutée par ${nomComplet(S.user)}` };
    await assurerGeo(n); await mutCommun('entreprises', l => l.push(n)); id = n.id;
  }
  if (!id) throw new Error('Choisissez une entreprise ou saisissez-en une nouvelle.');
  const message = val('k_msg');
  await mutProf(S.dossier, p => { if (!p.propositions.some(x => x.entrepriseId === id)) p.propositions.push({ id: uid(), entrepriseId: id, date: maintenant(), profNom: nomComplet(S.user), message }); });
  render(); toast('Entreprise proposée à l’élève');
};

/* ---------- Alertes ---------- */
function vueAlertes() {
  const u = urgences().sort((a, b) => jours(datesEleve(a.d).debut) - jours(datesEleve(b.d).debut));
  const relire = S.eleves.flatMap(e => ['cv', 'lettre', 'memento'].filter(t => e.d[t].aRelire).map(t => ({ e, t })));
  const inactifs = S.eleves.filter(e => { const d = e.d, ev = d.journal.evenements, dt = datesEleve(d);
    return niveau(d) < 5 && dt && dt.fin >= today() && !enUrgence(d) && (!ev.length || jours(ev[ev.length - 1].date.slice(0, 10)) <= -14); });
  const bouton = (e, o) => `<button class="btn mini sec" data-a="ouvrir" data-id="${e.id}" data-o="${o}">Ouvrir le dossier</button>`;
  const aValider = protocolesAValider(), mesValidations = aValider.filter(({ e }) => estReferentDe(e));
  return `<section class="carte"><h2>🤝 Protocoles d’accord à valider (${aValider.length})</h2>
    ${aValider.length ? aValider.map(({ e, x }) => `<p><b>${esc(nomEleve(e))}</b> <span class="petit doux">${esc((classeDe(e.d) || {}).nom || '')}</span> — ${esc((x.protocole.ent || {}).entreprise || x.nom)}
      <span class="petit doux">· soumis le ${fmt(x.protocole.soumisLe)}</span>${estReferentDe(e) ? ' <span class="badge" style="background:#7c3aed">Vous êtes référent</span>' : ''} ${bouton(e, 'suivi')}</p>`).join('')
      : '<p class="doux">Aucun protocole en attente.</p>'}
    ${mesValidations.length ? '' : ''}</section>
  ${typeof sectionConventionsAlertes === 'function' ? sectionConventionsAlertes() : ''}
  <section class="carte"><h2>🚨 Plan d’urgence (${u.length})</h2><p class="doux">Élèves à 10 jours ou moins du début du stage sans convention signée : le professeur référent prend le dossier en main.</p>
    ${u.length ? `<div class="table-scroll"><table><tr><th>Élève</th><th>Échéance</th><th>Avancement</th><th>Référent</th><th>Prise en main</th><th></th></tr>${u.map(e => { const d = e.d, cl = classeDe(d), j = jours(datesEleve(d).debut), moi = referentsDe(cl).includes(S.user.id);
      return `<tr><td><b>${esc(nomEleve(e))}</b><br><span class="petit doux">${esc(cl ? cl.nom : '')}</span></td><td><b style="color:#dc2626">${j > 0 ? 'J-' + j : 'Stage commencé'}</b><br><span class="petit doux">${fmt(datesEleve(d).debut)}</span></td>
        <td style="min-width:170px">${barre(niveau(d), true, d)}</td><td>${moi ? '<span class="badge" style="background:#dc2626">Vous</span>' : esc(nomsReferents(cl) || 'Non désigné')}</td>
        <td>${d.prof.urgence ? `✅ ${esc(d.prof.urgence.par)}<br><span class="petit doux">${fmt(d.prof.urgence.date)}</span>` : '<b>À prendre en main</b>'}</td><td>${bouton(e, 'synthese')}</td></tr>`; }).join('')}</table></div>` : '<p>✅ Aucun élève en situation d’urgence.</p>'}</section>
  <section class="carte"><h2>🟣 Documents à relire (${relire.length})</h2>
    ${relire.length ? relire.map(({ e, t }) => `<p><b>${esc(nomEleve(e))}</b> — ${TITRES[t]} ${e.d[t].deposeLe ? 'déposé sur l’ENT' : 'modifié'} le ${fmt(e.d[t].deposeLe || e.d[t].majLe)} ${bouton(e, t)}</p>`).join('') : '<p class="doux">Rien à relire.</p>'}</section>
  <section class="carte"><h2>😴 Sans activité depuis 14 jours (${inactifs.length})</h2>
    ${inactifs.length ? inactifs.map(e => `<p><b>${esc(nomEleve(e))}</b> <span class="petit doux">${esc((classeDe(e.d) || {}).nom || '')} · niveau ${niveau(e.d)}</span> ${bouton(e, 'conseils')}</p>`).join('') : '<p class="doux">Tous les élèves concernés sont actifs.</p>'}</section>`;
}

/* ---------- Classes et dates ---------- */
function vueClasses() {
  return `<section class="carte"><h2>Classes et dates de stage</h2><p class="doux">Chaque classe a une couleur, un ou plusieurs professeurs référents et une ou plusieurs périodes de stage. Les alertes des élèves et le plan d’urgence (J-10) se calculent sur la prochaine période.</p>
    <div class="alerte info petit">🔒 Une classe et ses élèves ne sont visibles que par ses professeurs référents (et par le DDFPT).${S.user.role === 'prof' ? ' Vous ne voyez ici que vos classes et celles qui n’ont pas encore de référent.' : ''}</div>
    ${S.codeEleve ? `<div class="alerte info">🔑 Code d’inscription à communiquer aux élèves : <b>${esc(S.codeEleve)}</b></div>` : ''}
    ${carteEtablissement()}
    <div class="carte" style="margin:0 0 14px"><h3>✉️ Réception des protocoles d’accord</h3>
      <p class="doux petit">Les élèves des classes dont vous êtes le professeur référent peuvent vous envoyer leur protocole d’accord rempli (PDF) à cette adresse. Elle n’est jamais montrée aux élèves.</p>
      <div class="ligne"><input id="moi_email" type="email" value="${esc(S.user.email || '')}" placeholder="prenom.nom@ac-normandie.fr" aria-label="Votre adresse e-mail">
        <button class="btn" data-a="sauverEmail">Enregistrer</button></div>
      ${S.user.email ? '' : '<p class="petit" style="color:#b45309;margin-top:6px">⚠️ Sans adresse, vos élèves ne pourront pas vous envoyer leur protocole : ils devront vous le remettre en main propre ou via l’ENT.</p>'}</div>
    <button class="btn" data-a="nouvelleClasse">➕ Nouvelle classe</button></section>${classesReferent().map(carteClasse).join('')}`;
}
function carteClasse(cl) {
  const els = S.eleves.filter(e => e.d.profil.classeId === cl.id);
  return `<section class="classe" style="--cc:${esc(cl.couleur)}" data-cl="${cl.id}"><header><h2>${esc(cl.nom || 'Nouvelle classe')}</h2><span>${els.length} élève(s)</span>${cl.neuf ? '<span>non enregistrée</span>' : ''}</header><div style="padding:16px">
    <div class="deux"><label>Nom de la classe<input class="c_nom" value="${esc(cl.nom)}" placeholder="ex. 3e B"></label><label>Couleur<input type="color" class="c_couleur" value="${esc(cl.couleur)}"></label><label>Diplôme préparé <span class="doux petit">(sur la convention)</span><input class="c_diplome" value="${esc(cl.diplome || '')}" placeholder="ex. TLEPRO METIERS ELECT. ENVIRON. CONNECTES"></label>
      <fieldset class="c_refs"><legend>Professeurs référents <span class="doux petit">(eux seuls voient la classe)</span></legend>${S.profs.map(p => `<label><input type="checkbox" class="c_ref" value="${p.id}" ${referentsDe(cl).includes(p.id) ? 'checked' : ''}>${esc(nomComplet(p))}${p.id === S.user.id ? ' <span class="doux">(vous)</span>' : ''}</label>`).join('')}</fieldset></div>
    <h3>Périodes de stage</h3>
    <div class="table-scroll"><table><tr><th>Intitulé</th><th>Début</th><th>Fin</th><th></th></tr>${cl.periodes.map(p => `<tr data-p="${p.id}"><td><input class="p_label" value="${esc(p.label)}" aria-label="Intitulé"></td><td><input type="date" class="p_debut" value="${esc(p.debut)}" aria-label="Début"></td>
      <td><input type="date" class="p_fin" value="${esc(p.fin)}" aria-label="Fin"></td><td><button class="btn mini danger" data-a="supPeriode" data-p="${p.id}">Retirer</button></td></tr>`).join('')}</table></div>
    <div class="actions"><button class="btn sec mini" data-a="ajouterPeriode">➕ Ajouter une période</button><button class="btn" data-a="sauverClasse">Enregistrer la classe</button><button class="btn danger mini" data-a="supClasse">Supprimer la classe</button></div>
    ${els.length ? `<details style="margin-top:14px"><summary><b>Modifier les dates pour un ou plusieurs élèves</b> (dérogation, à la marge)</summary>
      <div class="liste-coche" style="margin-top:8px">${els.map(e => { const o = e.d.prof.dates; return `<label><input type="checkbox" class="d_sel" value="${e.id}">${esc(nomEleve(e))}${o ? ` <span class="badge clair">${fmt(o.debut)} → ${fmt(o.fin)}</span>` : ''}</label>`; }).join('')}</div>
      <div class="deux" style="margin-top:10px"><label>Début<input type="date" id="g_debut_${cl.id}"></label><label>Fin<input type="date" id="g_fin_${cl.id}"></label><label>Motif<input id="g_motif_${cl.id}"></label></div>
      <div class="actions"><button class="btn mini" data-a="derogGroupe">Appliquer aux élèves cochés</button><button class="btn mini sec" data-a="derogGroupeRetirer">Remettre les dates de la classe</button></div></details>` : ''}
  </div></section>`;
}
function lireClasse(el) {
  const sec = el.closest('[data-cl]'), cl = S.classes.find(c => c.id === sec.dataset.cl);
  cl.nom = $('.c_nom', sec).value.trim(); cl.couleur = $('.c_couleur', sec).value; cl.referentIds = [...$$('.c_ref:checked', sec)].map(x => x.value); cl.referentId = cl.referentIds[0] || ''; cl.diplome = $('.c_diplome', sec).value.trim();
  for (const tr of $$('tr[data-p]', sec)) { const p = cl.periodes.find(x => x.id === tr.dataset.p); Object.assign(p, { label: $('.p_label', tr).value.trim(), debut: $('.p_debut', tr).value, fin: $('.p_fin', tr).value }); }
  return { cl, sec };
}
A.nouvelleClasse = () => { const moi = S.user.role === 'prof' ? [S.user.id] : []; S.classes.push({ id: uid(), nom: '', couleur: PALETTE[S.classes.length % PALETTE.length], referentIds: moi, referentId: moi[0] || '', periodes: [{ id: uid(), label: 'Stage', debut: '', fin: '' }], neuf: true }); render(); window.scrollTo(0, document.body.scrollHeight); };
A.ajouterPeriode = el => { lireClasse(el).cl.periodes.push({ id: uid(), label: 'Stage', debut: '', fin: '' }); render(); };
A.supPeriode = el => { const { cl } = lireClasse(el); cl.periodes = cl.periodes.filter(p => p.id !== el.dataset.p); render(); };
A.sauverClasse = async el => {
  const { cl } = lireClasse(el);
  if (!cl.nom) throw new Error('Donnez un nom à la classe.');
  if (S.user.role === 'prof' && cl.referentIds.length && !cl.referentIds.includes(S.user.id) && !confirm('Vous n’êtes plus référent de cette classe : vous ne la verrez plus, ni ses élèves. Continuer ?')) return;
  for (const p of cl.periodes) { if (!p.debut || !p.fin) throw new Error('Chaque période doit avoir une date de début et de fin.'); if (p.fin < p.debut) throw new Error('Une période se termine avant son début.'); }
  const propre = { ...cl }; delete propre.neuf;
  await mutCommun('classes', l => { const i = l.findIndex(c => c.id === cl.id); if (i >= 0) l[i] = propre; else l.push(propre); });
  render(); toast('Classe enregistrée');
};
A.supClasse = async el => {
  const { cl } = lireClasse(el);
  if (!confirm(`Supprimer la classe « ${cl.nom} » ? Les élèves inscrits se retrouveront « sans classe ».`)) return;
  if (cl.neuf) S.classes = S.classes.filter(c => c.id !== cl.id); else await mutCommun('classes', l => { const i = l.findIndex(c => c.id === cl.id); if (i >= 0) l.splice(i, 1); });
  render();
};
async function derogGroupe(el, retirer) {
  const sec = el.closest('[data-cl]'), id = sec.dataset.cl, ids = $$('.d_sel:checked', sec).map(c => c.value);
  if (!ids.length) throw new Error('Cochez au moins un élève.');
  const dates = retirer ? null : lireDerog('g_debut_' + id, 'g_fin_' + id, 'g_motif_' + id);
  for (const i of ids) await mutProf(i, p => { p.dates = dates; });
  render(); toast(`Dates mises à jour pour ${ids.length} élève(s)`);
}
A.derogGroupe = el => derogGroupe(el, false);
A.derogGroupeRetirer = el => derogGroupe(el, true);

/* ---------- Base d'entreprises ---------- */
function vueBase() {
  const sansGeo = S.entreprises.filter(e => e.lat == null).length;
  return `${sectionPropositions()}<section class="carte"><h2>Base d’entreprises (${S.entreprises.length})</h2>
    <p class="doux">Les élèves reçoivent 5 à 10 propositions parmi les entreprises localisées situées dans leur rayon de déplacement.</p>
    <div class="actions"><button class="btn" data-a="editEnt">➕ Ajouter une entreprise</button><button class="btn sec" data-a="importEnt">📥 Importer une liste</button>
      <button class="btn sec" data-a="choisirFichierEnt">📂 Importer un fichier préparé (.json)</button>
      ${S.entreprises.length > 1 ? '<button class="btn sec" data-a="doublonsEnt">🔁 Repérer et fusionner les doublons</button>' : ''}<input type="file" id="fichierEnt" accept=".json,application/json" hidden data-c="fichierEnt">
      ${sansGeo ? `<button class="btn sec" data-a="geoManquantes">📍 Localiser les ${sansGeo} adresse(s) non localisée(s)</button>` : ''}
      ${S.entreprises.length ? '' : '<button class="btn sec" data-a="demo">🧪 Charger des données de démonstration</button>'}</div>
    <div class="deux" style="margin-top:12px"><label>Rechercher<input data-i="qEnt" value="${esc(S.qEnt)}" placeholder="Nom, activité, ville…"></label>
      <label>Secteur d’activité<select data-c="secteurBase">${optionsSecteur(S.secteurBase)}</select></label></div>
    <div class="table-scroll" id="tableEnt">${tableEnt()}</div></section>`;
}
function tableEnt() {
  const q = S.qEnt.trim().toLowerCase();
  const tous = S.entreprises.filter(e => (!S.secteurBase || e.secteur === S.secteurBase) && (!q || `${e.nom} ${e.secteur} ${e.activite || ''} ${e.adresse} ${e.contact}`.toLowerCase().includes(q))).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  if (!tous.length) return '<p class="doux">Aucune entreprise.</p>';
  const MAX = 200, l = tous.slice(0, MAX);   // au-delà, le tableau devient trop lourd à afficher
  return `${tous.length > MAX ? `<p class="doux petit">${tous.length} résultats : seuls les ${MAX} premiers sont affichés. Affinez la recherche (nom, ville, secteur…).</p>` : ''}
    <table><tr><th>Entreprise</th><th>Adresse</th><th>Contact</th><th></th></tr>${l.map(e => `<tr><td><b>${esc(e.nom)}</b>${e.secteur ? `<br><span class="badge clair">${esc(e.secteur)}</span>` : ''}</td>
    <td>${esc(e.adresse)}${e.lat == null ? '<br><span class="badge" style="background:#b45309">non localisée</span>' : ''}</td><td>${esc(e.tel)}${e.contact ? `<br>${esc(e.contact)}` : ''}${e.email ? `<br>${esc(e.email)}` : ''}</td>
    <td style="white-space:nowrap"><button class="btn mini sec" data-a="editEnt" data-id="${e.id}">Modifier</button> <button class="btn mini danger" data-a="supEnt" data-id="${e.id}">Supprimer</button></td></tr>`).join('')}</table>`;
}
I.qEnt = el => { S.qEnt = el.value; $('#tableEnt').innerHTML = tableEnt(); };
C.secteurBase = el => { choisirSecteur(el.value); $('#tableEnt').innerHTML = tableEnt(); };
// Dossier élève : la liste « Proposer une entreprise » se filtre par secteur et se trie par distance de l'élève.
const simplifierNom = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function optionsProposer(e, champ = 'k_secteur', q = '') {
  const sect = $('#' + champ) ? $('#' + champ).value : S.secteurBase, mots = simplifierNom(q).split(/\s+/).filter(Boolean);
  const l = S.entreprises.filter(x => (!sect || x.secteur === sect) && mots.every(m => simplifierNom([x.nom, x.adresse].join(' ')).includes(m)))
    .map(x => ({ x, km: (plusProche(e.d, x) || {}).km }))
    .sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9) || a.x.nom.localeCompare(b.x.nom, 'fr')).slice(0, 300);
  return `<option value="">${!l.length && mots.length ? '— Aucune entreprise trouvée : saisissez-la ci-dessous —' : `— Choisir (${l.length}${l.length === 300 ? ' plus proches' : ''}) —`}</option>${l.map(({ x, km }) => `<option value="${x.id}">${esc(x.nom)}${x.secteur && !sect ? ` (${esc(x.secteur)})` : ''}${km != null ? ` — ${km.toFixed(1)} km` : ''}</option>`).join('')}`;
}
C.secteurProposer = el => { choisirSecteur(el.value); $('#k_ent').innerHTML = optionsProposer(eleveOuvert()); };
// Import d'un fichier préparé (liste déjà localisée) : ajoute les entreprises absentes de la base.
A.choisirFichierEnt = () => $('#fichierEnt').click();
C.fichierEnt = async el => {
  const f = el.files && el.files[0]; el.value = '';
  if (!f) return;
  let doc;
  try { doc = JSON.parse(await f.text()); } catch { throw new Error('Ce fichier n’est pas un fichier d’import valide (.json).'); }
  const liste = Array.isArray(doc) ? doc : doc && doc.entreprises;
  if (!Array.isArray(liste) || !liste.length || !liste.every(e => e && typeof e.nom === 'string' && e.nom.trim())) throw new Error('Fichier non reconnu : il doit contenir une liste d’entreprises.');
  const champs = ['id', 'nom', 'secteur', 'activite', 'adresse', 'ville', 'lat', 'lon', 'precision', 'tel', 'email', 'web', 'contact', 'notes'];
  const propre = e => { const o = {}; for (const k of champs) if (e[k] !== undefined && e[k] !== '') o[k] = k === 'lat' || k === 'lon' ? (e[k] == null ? null : +e[k]) : String(e[k]).slice(0, 300); o.id = o.id || uid(); if (o.lat === undefined) { o.lat = null; o.lon = null; } return o; };
  const cle = e => `${e.nom}|${e.adresse || ''}`.toLowerCase().replace(/\s+/g, ' ');
  if (!confirm(`Importer ${liste.length} entreprise(s) depuis « ${f.name} » ? Celles déjà présentes dans la base seront ignorées.`)) return;
  let ajoutees = 0;
  await mutCommun('entreprises', l => {
    const ids = new Set(l.map(e => e.id)), cles = new Set(l.map(cle));
    for (const e of liste.map(propre)) { if (ids.has(e.id) || cles.has(cle(e))) continue; l.push(e); ids.add(e.id); cles.add(cle(e)); ajoutees++; }
  });
  render(); toast(`${ajoutees} entreprise(s) ajoutée(s), ${liste.length - ajoutees} déjà présente(s)`);
};
A.editEnt = el => {
  const prop = el.dataset.prop && (S.propositionsEnt || []).find(p => p.id === el.dataset.prop);
  const e = S.entreprises.find(x => x.id === el.dataset.id) || (prop ? { id: '', nom: prop.nom, secteur: prop.secteur || '', adresse: prop.adresse, lat: null, lon: null, tel: prop.tel, email: '', contact: prop.contact, notes: `Trouvée par ${prop.eleve}` }
    : { id: '', nom: '', secteur: secteurMemo(), adresse: '', lat: null, lon: null, tel: '', email: '', contact: '', notes: '' });
  modal(`<h2>${e.id ? 'Modifier' : 'Ajouter'} une entreprise</h2><div class="deux"><label>Nom<input id="e_nom" value="${esc(e.nom)}"></label><label>Secteur d’activité<input id="e_secteur" value="${esc(e.secteur)}"></label></div>
    <div style="font-weight:600;font-size:.88rem">Adresse</div>${champGeo('e', e.adresse, e.lat, e.lon)}
    <div class="deux" style="margin-top:12px"><label>Téléphone<input id="e_tel" value="${esc(e.tel)}"></label><label>E-mail<input id="e_email" value="${esc(e.email)}"></label><label>Personne à contacter<input id="e_contact" value="${esc(e.contact)}"></label></div>
    <label>Notes<textarea id="e_notes" rows="2">${esc(e.notes)}</textarea></label><button class="btn" data-a="sauverEnt" data-id="${e.id}" data-prop="${esc(el.dataset.prop || '')}">${el.dataset.prop ? '✅ Valider et ajouter à la base' : 'Enregistrer'}</button>`);
};
A.sauverEnt = async el => {
  const ancien = S.entreprises.find(x => x.id === el.dataset.id) || {};   // garde les champs non affichés (activité, site web…)
  const n = { ...ancien, id: el.dataset.id || uid(), nom: val('e_nom'), secteur: val('e_secteur'), ...lireGeo('e'), tel: val('e_tel'), email: val('e_email'), contact: val('e_contact'), notes: val('e_notes') };
  if (ancien.adresse !== n.adresse || ancien.lat !== n.lat) n.precision = n.lat != null ? 'adresse' : '';
  if (!n.nom) throw new Error('Indiquez le nom de l’entreprise.');
  if (n.secteur) try { localStorage.setItem(cleSecteur(), n.secteur); } catch { /* */ }
  await assurerGeo(n);
  await mutCommun('entreprises', l => { const i = l.findIndex(x => x.id === n.id); if (i >= 0) l[i] = n; else l.push(n); });
  if (el.dataset.prop) await retirerProposition(el.dataset.prop, n);
  modal(''); render(); toast(n.lat == null ? 'Enregistrée, mais adresse non localisée' : 'Entreprise enregistrée', n.lat == null);
};
A.supEnt = async el => {
  const e = S.entreprises.find(x => x.id === el.dataset.id);
  if (!e || !confirm(`Supprimer « ${e.nom} » de la base ?`)) return;
  await mutCommun('entreprises', l => { const i = l.findIndex(x => x.id === e.id); if (i >= 0) l.splice(i, 1); }); render();
};
A.importEnt = () => modal(`<h2>Importer une liste d’entreprises</h2><p class="doux">Une entreprise par ligne, champs séparés par un point-virgule (copier-coller depuis un tableur accepté) :<br><code>Nom ; Secteur ; Adresse complète ; Téléphone ; E-mail ; Contact</code></p>
  <textarea id="i_txt" rows="10" placeholder="Boulangerie Martin ; Alimentation ; 12 rue de la Paix 69002 Lyon ; 04 00 00 00 00 ; ; Mme Martin"></textarea>
  <p id="i_etat" class="doux"></p><button class="btn" data-a="importer">Importer et localiser</button>`);
A.importer = async () => {
  const lignes = $('#i_txt').value.split('\n').map(l => l.split(/;|\t/).map(c => c.trim())).filter(c => c[0]);
  if (!lignes.length) throw new Error('Collez au moins une ligne.');
  const nouv = lignes.map(c => ({ id: uid(), nom: c[0], secteur: c[1] || '', adresse: c[2] || '', lat: null, lon: null, tel: c[3] || '', email: c[4] || '', contact: c[5] || '', notes: '' }));
  for (let i = 0; i < nouv.length; i++) { $('#i_etat').textContent = `Localisation ${i + 1}/${nouv.length}…`; await assurerGeo(nouv[i]); }
  await mutCommun('entreprises', l => l.push(...nouv));
  modal(''); render(); toast(`${nouv.length} entreprise(s) importée(s), dont ${nouv.filter(e => e.lat == null).length} non localisée(s)`);
};
A.geoManquantes = async el => {
  el.disabled = true; el.textContent = 'Localisation en cours…';
  const trouves = {};
  for (const e of S.entreprises.filter(x => x.lat == null)) { const c = { ...e }; await assurerGeo(c); if (c.lat != null) trouves[e.id] = c; }
  await mutCommun('entreprises', l => { for (const x of l) if (trouves[x.id]) { x.lat = trouves[x.id].lat; x.lon = trouves[x.id].lon; } });
  render(); toast(`${Object.keys(trouves).length} adresse(s) localisée(s)`);
};
A.demo = async () => {
  const D = [['Boulangerie des Terreaux', 'Alimentation', '4 place des Terreaux, 69001 Lyon', 45.7676, 4.8344], ['Garage Bellecour Auto', 'Mécanique', '18 rue de la Charité, 69002 Lyon', 45.7553, 4.8336],
    ['Pharmacie Part-Dieu', 'Santé', '25 rue Servient, 69003 Lyon', 45.7602, 4.8540], ['Imprimerie Croix-Rousse', 'Imprimerie', '12 grande rue de la Croix-Rousse, 69004 Lyon', 45.7767, 4.8318],
    ['Cabinet vétérinaire Gratte-Ciel', 'Santé animale', '30 avenue Henri Barbusse, 69100 Villeurbanne', 45.7690, 4.8795], ['Menuiserie Charpennes', 'Artisanat', '9 rue Gabriel Péri, 69100 Villeurbanne', 45.7712, 4.8650],
    ['Informatique Service Bron', 'Informatique', '120 avenue Franklin Roosevelt, 69500 Bron', 45.7394, 4.9100], ['Fleuriste des Essarts', 'Commerce', '50 avenue Camille Rousset, 69500 Bron', 45.7340, 4.9200],
    ['Médiathèque de Vénissieux', 'Culture', '2 avenue Marcel Houël, 69200 Vénissieux', 45.6977, 4.8867], ['Carrosserie du Moulin', 'Mécanique', '15 avenue de la République, 69200 Vénissieux', 45.7030, 4.8810],
    ['Cabinet d’architecture Carré de Soie', 'Architecture', '5 avenue des Canuts, 69120 Vaulx-en-Velin', 45.7650, 4.9210], ['Restaurant Le Caluire', 'Restauration', '60 rue Jean Moulin, 69300 Caluire-et-Cuire', 45.7953, 4.8424],
    ['Clinique vétérinaire d’Oullins', 'Santé animale', '80 grande rue, 69600 Oullins', 45.7146, 4.8078], ['Agence immobilière de Décines', 'Immobilier', '210 avenue Jean Jaurès, 69150 Décines-Charpieu', 45.7689, 4.9594],
    ['Électricité Saint-Priest', 'Bâtiment', '14 grande rue, 69800 Saint-Priest', 45.6969, 4.9439], ['École maternelle d’Écully', 'Enseignement', '3 chemin du Randin, 69130 Écully', 45.7747, 4.7775]];
  await mutCommun('entreprises', l => D.forEach(([nom, secteur, adresse, lat, lon], i) => l.push({ id: uid() + i, nom, secteur, adresse, lat, lon, tel: `04 00 00 00 ${String(i + 10)}`, email: '', contact: '', notes: 'Entreprise fictive (démonstration)' })));
  if (!S.classes.length) {
    const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    await mutCommun('classes', l => l.push({ id: uid() + 'a', nom: '3e A (démo)', couleur: PALETTE[0], referentIds: [S.user.id], referentId: S.user.id, periodes: [{ id: uid(), label: 'Stage d’observation', debut: plus(45), fin: plus(49) }] },
      { id: uid() + 'b', nom: '2de Pro (démo)', couleur: PALETTE[1], referentIds: [S.user.id], referentId: S.user.id, periodes: [{ id: uid(), label: 'PFMP 1', debut: plus(8), fin: plus(29) }] }));
  }
  render(); toast('Données de démonstration chargées (région lyonnaise)');
};

/* ---------- Carte des entreprises sélectionnées par les élèves ---------- */
// Avancement d'une demande, du moins au plus abouti : sert à colorer l'entreprise selon la meilleure demande.
const RANG = { refus: 0, a_appeler: 1, sans_reponse: 2, a_rappeler: 3, attente: 4, rdv: 5, protocole: 6, convention: 7 };
const secteursBase = () => [...new Set(S.entreprises.map(e => e.secteur).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
const optionsSecteur = actuel => `<option value="">Tous les secteurs</option>${secteursBase().map(s => `<option ${s === actuel ? 'selected' : ''}>${esc(s)}</option>`).join('')}`;

// Regroupe les demandes des élèves par entreprise, selon les filtres choisis.
function entreprisesSelectionnees() {
  const f = S.fc, parEnt = new Map(), horsCarte = [];
  for (const el of S.eleves) {
    const d = el.d;
    if (f.classe && d.profil.classeId !== f.classe) continue;
    if (f.moi && visiteurDe(el) !== S.user.id) continue;   // élèves dont la visite m'est attribuée (page « Visites »)
    for (const x of d.demandes.liste) {
      if (f.statut && x.statut !== f.statut) continue;
      const e = ficheDemande(x);
      const secteur = (e && e.secteur) || x.secteur || '';
      if (f.secteur && secteur !== f.secteur) continue;
      if (!e || e.lat == null) { horsCarte.push({ el, x }); continue; }
      if (!parEnt.has(e.id)) parEnt.set(e.id, { e, eleves: [] });
      parEnt.get(e.id).eleves.push({ el, x });
    }
  }
  const liste = [...parEnt.values()];
  for (const g of liste) g.meilleur = g.eleves.reduce((m, v) => (RANG[v.x.statut] ?? 1) > (RANG[m] ?? 1) ? v.x.statut : m, g.eleves[0].x.statut);
  return { liste, horsCarte };
}

function vueCarteProf() {
  const f = S.fc, { liste, horsCarte } = entreprisesSelectionnees();
  const parStatut = {}; for (const g of liste) for (const v of g.eleves) parStatut[v.x.statut] = (parStatut[v.x.statut] || 0) + 1;
  const nbDemandes = liste.reduce((n, g) => n + g.eleves.length, 0);
  return `<section class="carte"><h2>🗺️ Entreprises sélectionnées par les élèves</h2>
    <div class="filtres">
      <label>Secteur d’activité<select data-c="filtreCarte" data-k="secteur">${optionsSecteur(f.secteur)}</select></label>
      <label>Classe<select data-c="filtreCarte" data-k="classe"><option value="">Toutes</option>${S.classes.map(c => `<option value="${c.id}" ${f.classe === c.id ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>
      <label>Statut de la demande<select data-c="filtreCarte" data-k="statut"><option value="">Tous</option>${Object.entries(STATUTS).map(([k, [l]]) => `<option value="${k}" ${f.statut === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${S.user.role === 'prof' ? `<label style="align-self:center"><input type="checkbox" data-c="filtreCarte" data-k="moi" ${f.moi ? 'checked' : ''}>Seulement les élèves qui me sont attribués (${S.eleves.filter(e => visiteurDe(e) === S.user.id).length})</label>` : ''}
      <label style="align-self:center"><input type="checkbox" data-c="filtreCarte" data-k="toutes" ${f.toutes ? 'checked' : ''}>Afficher aussi les autres entreprises de la base</label>
    </div>
    <p style="margin:12px 0 8px"><b>${liste.length}</b> entreprise(s) sur la carte, pour <b>${nbDemandes}</b> demande(s) d’élèves.
      ${horsCarte.length ? `<span class="doux petit">${horsCarte.length} demande(s) ne sont pas encore placées : corrigez-les sous la carte.</span>` : ''}</p>
    ${f.moi && !S.eleves.some(e => visiteurDe(e) === S.user.id) ? '<p class="petit doux">Aucun élève ne vous est attribué : l’attribution se fait dans la page « Visites », colonne « Visite par ».</p>' : ''}
    <div id="carteProf" class="carte-map grande" role="region" aria-label="Carte des entreprises sélectionnées par les élèves"><p class="doux" style="padding:12px">Chargement de la carte…</p></div>
    <div class="legende petit">${Object.entries(STATUTS).filter(([k]) => parStatut[k]).map(([k, [l, c]]) => `<span><i class="pt" style="background:${c}"></i>${l} (${parStatut[k]})</span>`).join('')}
      ${f.toutes ? '<span><i class="pt" style="background:#94a3b8"></i>Autres entreprises de la base</span>' : ''}
      <span class="doux">Le chiffre = nombre d’élèves ; la couleur = la demande la plus avancée.</span></div></section>
  ${horsCarte.length ? `<section class="carte"><h3>Demandes hors carte</h3><p class="petit doux">« Placer sur la carte » permet de corriger l’adresse, de relier la demande à la fiche de la base ou de poser le repère à la main.</p>${horsCarte.map(({ el, x }) => `<p class="petit">• <b>${esc(x.nom)}</b> — ${esc(nomEleve(el))} · ${(STATUTS[x.statut] || STATUTS.a_appeler)[0]}<br><span class="doux">${esc(adresseDemande(x) || 'adresse non renseignée')} · ${ficheDemande(x) ? 'adresse non localisée' : 'non reliée à une fiche de la base'}</span><br><button class="btn mini" data-a="placerEnt" data-e="${el.id}" data-d="${x.id}">📍 Placer sur la carte</button> <button class="lien" style="display:inline" data-a="ouvrir" data-id="${el.id}" data-o="suivi">ouvrir le dossier</button></p>`).join('')}</section>` : ''}`;
}
C.filtreCarte = el => { if (el.dataset.k === 'secteur') choisirSecteur(el.value); else S.fc[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; render(); };

let carteProf = null;
function fermerCarteProf() { if (carteProf) { carteProf.remove(); carteProf = null; } }
async function afficherCarteProf() {
  const zone = $('#carteProf'); if (!zone) return;
  let L;
  try { L = await chargerLeaflet(); } catch (e) { zone.innerHTML = `<p class="doux" style="padding:12px">${esc(e.message)}</p>`; return; }
  if (!document.body.contains(zone)) return;
  fermerCarteProf(); zone.innerHTML = '';
  carteProf = L.map(zone, { scrollWheelZoom: false, preferCanvas: true });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; contributeurs <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(carteProf);
  const { liste } = entreprisesSelectionnees(), points = [], pris = new Set(liste.map(g => g.e.id));
  if (S.fc.toutes) {   // fond : les autres entreprises de la base (petits points gris)
    for (const e of S.entreprises) {
      if (e.lat == null || pris.has(e.id) || (S.fc.secteur && e.secteur !== S.fc.secteur)) continue;
      L.circleMarker([e.lat, e.lon], { radius: 3, color: '#64748b', weight: 1, fillColor: '#94a3b8', fillOpacity: .7 })
        .bindPopup(`<b>${esc(e.nom)}</b>${e.secteur ? `<br><i>${esc(e.secteur)}</i>` : ''}<br>${esc(e.adresse)}${e.tel ? `<br>☎ ${esc(e.tel)}` : ''}<br>Aucun élève ne l’a encore sélectionnée.`).addTo(carteProf);
    }
  }
  for (const g of liste) {
    const e = g.e, [, couleur] = STATUTS[g.meilleur] || STATUTS.a_appeler, n = g.eleves.length;
    const taille = Math.min(22 + 4 * (n - 1), 40);
    L.marker([e.lat, e.lon], { icon: L.divIcon({ className: '', html: `<span class="pin" style="background:${couleur};width:${taille}px;height:${taille}px">${n}</span>`, iconSize: [taille, taille], iconAnchor: [taille / 2, taille / 2] }) })
      .bindPopup(`<b>${esc(e.nom)}</b>${e.secteur ? `<br><i>${esc(e.secteur)}</i>` : ''}<br>${esc(e.adresse)}${e.tel ? `<br>☎ ${esc(e.tel)}` : ''}<br><button type="button" class="lien" data-a="placerEnt" data-ent="${e.id}">📍 Corriger l’adresse ou l’emplacement</button>
        <div class="popup-eleves">${g.eleves.map(({ el, x }) => { const [l, c] = STATUTS[x.statut] || STATUTS.a_appeler; const cl = classeDe(el.d);
          return `<div><span class="badge" style="background:${c}">${l}</span> <b>${esc(nomEleve(el))}</b>${cl ? ` <span class="doux">(${esc(cl.nom)})</span>` : ''}
            <button type="button" class="lien" style="display:inline" data-a="ouvrir" data-id="${el.id}" data-o="suivi">dossier</button></div>`; }).join('')}</div>`, { maxWidth: 320 })
      .addTo(carteProf);
    points.push([e.lat, e.lon]);
  }
  if (points.length) carteProf.fitBounds(points, { padding: [30, 30], maxZoom: 13 }); else carteProf.setView([49.6175, 0.7536], 10);
}
A.sauverEmail = async () => {
  const u = await api('POST', '/api/moi/email', { email: val('moi_email') });
  S.user.email = u.email || ''; render(); toast(S.user.email ? 'Adresse enregistrée' : 'Adresse supprimée');
};

/* ---------- Entreprises proposées par les élèves : validation par un professeur ou le DDFPT ---------- */
async function chargerPropositions() { try { S.propositionsEnt = ((await getDoc('commun/entreprises_proposees')) || {}).liste || []; } catch { S.propositionsEnt = []; } }
const normaliserNom = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
function sectionPropositions() {
  const l = S.propositionsEnt || []; if (!l.length) return '';
  return `<section class="carte propositions"><h2>🆕 Entreprises proposées par les élèves (${l.length})</h2>
    <p class="doux petit">Ces entreprises ont été trouvées par des élèves. Vérifiez-les (et localisez l’adresse) avant de les ajouter à la base : elles seront alors proposées aux autres élèves.</p>
    <div class="table-scroll"><table><tr><th>Entreprise</th><th>Adresse / contact</th><th>Proposée par</th><th></th></tr>
    ${l.map(p => { const cl = S.classes.find(c => c.id === p.classeId), sim = entreprisesSimilaires(p);
      return `<tr><td><b>${esc(p.nom)}</b>${sim.length ? `<br><span class="badge" style="background:#b45309">déjà dans la base ?</span>${sim.slice(0, 3).map(e => `<br><span class="petit doux">≈ ${esc(e.nom)} · ${esc(e.adresse || '')}</span>`).join('')}` : ''}</td>
        <td>${esc(p.adresse || '—')}<br><span class="petit doux">${esc([p.tel, p.contact].filter(Boolean).join(' · '))}</span></td>
        <td>${esc(p.eleve)}<br><span class="petit doux">${esc(cl ? cl.nom : '')} · ${fmt(p.date)}</span></td>
        <td style="white-space:nowrap"><button class="btn mini" data-a="editEnt" data-prop="${p.id}">✅ Vérifier et valider</button>
          <button class="btn mini danger" data-a="refuserProposition" data-id="${p.id}">Refuser</button>
          <div class="doublon-prof"><input list="dl_base_ent" class="dbl_choix" aria-label="Entreprise de la base" placeholder="Choisir dans la base…" value="${sim.length ? esc(libelleEnt(sim[0])) : ''}">
            <button class="btn mini sec" data-a="propDoublon" data-id="${p.id}">🔁 Déjà dans la base : prévenir l’élève</button></div></td></tr>`; }).join('')}</table></div>
    <datalist id="dl_base_ent">${S.entreprises.map(e => `<option value="${esc(libelleEnt(e))}">`).join('')}</datalist></section>`;
}
// Retire la proposition et, si elle est validée, relie la demande de l'élève à la fiche de la base (carte, secteur…).
async function retirerProposition(id, entreprise) {
  const d = (await getDoc('commun/entreprises_proposees')) || { liste: [] };
  const prop = (d.liste || []).find(p => p.id === id); d.liste = (d.liste || []).filter(p => p.id !== id);
  await putDoc('commun/entreprises_proposees', d); S.propositionsEnt = d.liste;
  if (prop && entreprise && prop.eleveId && prop.demandeId) {
    const k = `eleve/${prop.eleveId}/demandes`, dem = (await getDoc(k)) || { liste: [] }, x = (dem.liste || []).find(y => y.id === prop.demandeId);
    if (x) { Object.assign(x, { entrepriseId: entreprise.id, secteur: entreprise.secteur || x.secteur || '', adresse: entreprise.adresse || x.adresse, tel: x.tel || entreprise.tel }); await putDoc(k, dem); }
  }
  return prop;
}
const libelleEnt = e => `${e.nom}${e.adresse ? ' · ' + e.adresse : ''}`;
// La proposition est un doublon : elle est retirée et l'élève est prévenu ; c'est lui qui choisit la fiche de la base.
A.propDoublon = async el => {
  const p = (S.propositionsEnt || []).find(x => x.id === el.dataset.id); if (!p) return;
  const saisi = el.closest('td').querySelector('.dbl_choix').value.trim(), b = S.entreprises.find(e => libelleEnt(e) === saisi) || S.entreprises.find(e => e.nom === saisi);
  if (!b) throw new Error('Choisissez l’entreprise dans la liste de la base.');
  await retirerProposition(p.id, null);
  if (p.eleveId) {
    if (p.demandeId) {
      const k = `eleve/${p.eleveId}/demandes`, dem = (await getDoc(k)) || { liste: [] }, x = (dem.liste || []).find(y => y.id === p.demandeId);
      if (x) { x.doublonDe = { entrepriseId: b.id, nom: b.nom, adresse: b.adresse || '', par: nomComplet(S.user), date: maintenant() }; await putDoc(k, dem); }
    }
    await mutProf(p.eleveId, q => q.conseils.push({ id: uid(), date: maintenant(), profNom: nomComplet(S.user),
      texte: `L’entreprise « ${p.nom} » que tu as ajoutée est déjà dans la base du lycée sous le nom « ${b.nom} »${b.adresse ? ` (${b.adresse})` : ''}. Dans « Mes appels », choisis la fiche du lycée : tes appels et tes notes sont conservés.` }));
  }
  render(); toast(`Proposition retirée : ${p.eleve || 'l’élève'} est prévenu(e)`);
};
A.refuserProposition = async el => {
  const p = (S.propositionsEnt || []).find(x => x.id === el.dataset.id);
  if (!p || !confirm(`Refuser « ${p.nom} » ? Elle restera dans les appels de l’élève, mais ne sera pas ajoutée à la base.`)) return;
  await retirerProposition(p.id, null); render(); toast('Proposition refusée');
};

/* ---------- Console DDFPT : vue d'ensemble de toutes les classes ---------- */
function vueSynthese() {
  const tout = S.eleves, signees = tout.filter(e => niveau(e.d) === 5).length, urg = urgences().length;
  const tuiles = [['Classes', S.classes.length, '#3b4cca'], ['Élèves inscrits', tout.length, '#0369a1'], ['Conventions signées', signees, '#16a34a'],
    ['Plan d’urgence', urg, '#dc2626'], ['Entreprises dans la base', S.entreprises.length, '#7c3aed'], ['Entreprises à valider', (S.propositionsEnt || []).length, '#b45309']];
  const lignes = S.classes.map(cl => {
    const els = tout.filter(e => e.d.profil.classeId === cl.id), par = NIV.map((_, n) => els.filter(e => niveau(e.d) === n).length);
    const periodes = (cl.periodes || []).filter(p => p.debut).sort((a, b) => a.debut.localeCompare(b.debut));
    const pc = periodeCourante(cl), j = pc ? jours(pc.debut) : null, u = els.filter(e => enUrgence(e.d)).length;
    return `<tr><td><span class="pastille-classe" style="background:${esc(cl.couleur)}"></span><b>${esc(cl.nom)}</b>${cl.diplome ? `<br><span class="petit doux">${esc(cl.diplome)}</span>` : ''}</td>
      <td>${esc(nomsReferents(cl) || '—')}</td>
      <td>${periodes.length ? periodes.map(p => `<div class="petit">${esc(p.label || 'PFMP')} : ${fmt(p.debut)} → ${fmt(p.fin)}${pc && p.id === pc.id && j > 0 ? ` <b>(J-${j})</b>` : ''}</div>`).join('') : '<span class="doux">Non fixées</span>'}</td>
      <td class="centre">${els.length}</td>
      <td><div class="mini-niveaux">${par.map((n, i) => n ? `<span title="${n} élève(s) : ${NIV[i].l}" style="background:${NIV[i].c};flex:${n}">${n}</span>` : '').join('') || '<span class="vide">aucun élève</span>'}</div>
        <span class="petit doux">${par[5]}/${els.length} convention(s) signée(s)${u ? ` · <b style="color:#dc2626">${u} en urgence</b>` : ''}</span></td>
      <td style="white-space:nowrap"><button class="btn mini sec" data-a="voirClasse" data-id="${cl.id}">Voir les élèves</button>
        <button class="btn mini sec" data-a="aller" data-v="classes">Dates</button></td></tr>`;
  }).join('');
  return `<div class="stats">${tuiles.map(([l, n, c]) => `<div class="stat" style="--c:${c}"><b>${n}</b><span>${l}</span></div>`).join('')}</div>
    <section class="carte"><h2>🏫 Toutes les classes (${S.classes.length})</h2>
      ${S.classes.length ? `<div class="table-scroll"><table class="synthese"><tr><th>Classe</th><th>Référent</th><th>Périodes de PFMP</th><th>Élèves</th><th>Avancement (niveaux 0 à 5)</th><th></th></tr>${lignes}</table></div>`
        : '<p>Aucune classe pour le moment. Créez-les dans « Classes et dates PFMP ».</p>'}
      <div class="actions"><button class="btn" data-a="aller" data-v="classes">📅 Gérer les classes et les dates de PFMP</button><button class="btn sec" data-a="aller" data-v="entreprises">🏢 Gérer la base d’entreprises</button></div></section>`;
}
A.voirClasse = el => { S.f.classe = el.dataset.id; S.f.niveau = ''; S.f.q = ''; S.f.urg = false; S.vue = 'tableau'; render(); window.scrollTo(0, 0); };

/* ---------- Doublons dans la base d'entreprises : repérage et fusion ----------
 * Fiches proches (même nom simplifié, nom inclus dans l'autre, mots communs, même téléphone) regroupées.
 * Fusion : la fiche gardée est complétée avec les informations des autres, les appels des élèves, les propositions
 * des professeurs et les offres sont reliés à elle, puis les autres fiches sont supprimées. Les anciens identifiants
 * sont gardés (« fusions ») pour relier aussi les élèves des autres classes à leur prochaine connexion. */
const paireEnt = (a, b) => [a, b].sort().join('|');
const usagesEnt = id => S.eleves.filter(e => e.d.demandes.liste.some(x => idEnt(x.entrepriseId) === id)).length;
function groupesDoublons() {
  const ignore = new Set(S.nonDoublonsEnt || []), parent = {};
  const racine = x => { while (parent[x] && parent[x] !== x) x = parent[x]; return x; };
  for (const e of S.entreprises) for (const s of entreprisesSimilaires(e, 10)) {
    if (s.id === e.id || ignore.has(paireEnt(e.id, s.id))) continue;
    const a = racine(e.id), b = racine(s.id); if (a !== b) parent[b] = a;
  }
  const g = {};
  for (const e of S.entreprises) { const r = racine(e.id); (g[r] = g[r] || []).push(e); }
  // Fiche proposée par défaut : localisée, la plus utilisée, la plus complète
  const poids = e => (e.lat != null ? 100 : 0) + usagesEnt(e.id) * 10 + ['secteur', 'adresse', 'tel', 'email', 'contact', 'activite', 'siteWeb'].filter(k => e[k]).length + (e.protocole ? 5 : 0);
  return Object.values(g).filter(l => l.length > 1).map(l => l.sort((a, b) => poids(b) - poids(a)));
}
A.doublonsEnt = () => {
  const g = S.groupesDbl = groupesDoublons();
  modal(`<h2>🔁 Doublons dans la base d’entreprises</h2>${g.length ? `<p class="doux">${g.length} groupe(s) de fiches qui se ressemblent. Pour chacun, choisissez la fiche à garder : elle est complétée avec les informations des autres (téléphone, e-mail, contact, protocole…), les appels des élèves et les offres sont reliés à elle, puis les autres fiches sont supprimées.</p>`
    + g.map((l, i) => `<div class="groupe-doublon">${l.map((e, j) => `<label class="doublon-ligne"><input type="radio" name="garder_${i}" value="${e.id}" ${j === 0 ? 'checked' : ''}>
        <div><b>${esc(e.nom)}</b>${e.secteur ? ` <span class="badge clair">${esc(e.secteur)}</span>` : ''}${e.lat == null ? ' <span class="badge" style="background:#b45309">non localisée</span>' : ''}
          <br><span class="petit doux">${esc([e.adresse, e.tel, e.email, e.contact].filter(Boolean).join(' · ') || '—')}</span>
          <br><span class="petit">${usagesEnt(e.id)} élève(s) de vos classes l’ont dans leurs appels</span></div></label>`).join('')}
      <div class="actions"><button class="btn mini" data-a="fusionnerEnt" data-g="${i}">🔁 Fusionner ces ${l.length} fiches</button><button class="btn mini sec" data-a="pasDoublonEnt" data-g="${i}">Ce ne sont pas des doublons</button></div></div>`).join('')
    : '<p>✅ Aucun doublon repéré dans la base.</p>'}`, true);
};
A.fusionnerEnt = async el => {
  const l = (S.groupesDbl || [])[+el.dataset.g]; if (!l) return;
  const garde = el.closest('.groupe-doublon').querySelector('input:checked').value, autres = l.filter(e => e.id !== garde).map(e => e.id);
  if (!confirm(`Fusionner ${l.length} fiches en une seule ? Les ${autres.length} autre(s) fiche(s) seront supprimées de la base.`)) return;
  const doc = Object.assign({ entreprises: [] }, (await getDoc('commun/entreprises')) || {}), k = doc.entreprises.find(e => e.id === garde);
  if (!k) throw new Error('La fiche à garder n’existe plus : rechargez la page.');
  for (const id of autres) {
    const o = doc.entreprises.find(e => e.id === id); if (!o) continue;
    for (const [c, v] of Object.entries(o)) if (!['id', 'nom', 'notes', 'protocole', 'lat', 'lon', 'precision'].includes(c) && (k[c] == null || k[c] === '') && v != null && v !== '') k[c] = v;
    if (k.lat == null && o.lat != null) Object.assign(k, { lat: o.lat, lon: o.lon, precision: o.precision || '' });
    if (o.notes && !String(k.notes || '').includes(o.notes)) k.notes = [k.notes, o.notes].filter(Boolean).join(' · ');
    if (o.protocole) k.protocole = Object.assign({}, o.protocole, k.protocole || {});
  }
  doc.entreprises = doc.entreprises.filter(e => !autres.includes(e.id));
  doc.fusions = doc.fusions || {}; for (const id of autres) doc.fusions[id] = garde;
  await putDoc('commun/entreprises', doc); S.entreprises = doc.entreprises; S.fusionsEnt = doc.fusions;
  // Élèves de vos classes : appels et propositions reliés tout de suite (les autres le seront à leur connexion)
  let n = 0;
  for (const e of S.eleves) {
    if (e.d.demandes.liste.some(x => autres.includes(x.entrepriseId))) {
      const kd = `eleve/${e.id}/demandes`, frais = Object.assign(DEF.demandes(), (await getDoc(kd)) || {});
      for (const x of frais.liste) if (autres.includes(x.entrepriseId)) x.entrepriseId = garde;
      await putDoc(kd, frais); e.d.demandes = frais; n++;
    }
    if ((e.d.prof.propositions || []).some(p => autres.includes(p.entrepriseId))) await mutProf(e.id, p => p.propositions.forEach(x => { if (autres.includes(x.entrepriseId)) x.entrepriseId = garde; }));
  }
  if (S.offres.some(o => autres.includes(o.entrepriseId))) await mutCommun('offres', lo => lo.forEach(o => { if (autres.includes(o.entrepriseId)) o.entrepriseId = garde; }));
  render(); A.doublonsEnt(); toast(`Fiches fusionnées${n ? ` · appels de ${n} élève(s) reliés` : ''}`);
};
A.pasDoublonEnt = async el => {
  const l = (S.groupesDbl || [])[+el.dataset.g]; if (!l) return;
  const doc = Object.assign({ entreprises: [] }, (await getDoc('commun/entreprises')) || {}), s = new Set(doc.nonDoublons || []);
  for (const a of l) for (const b of l) if (a.id < b.id) s.add(paireEnt(a.id, b.id));
  doc.nonDoublons = [...s]; await putDoc('commun/entreprises', doc); S.nonDoublonsEnt = doc.nonDoublons; S.entreprises = doc.entreprises;
  A.doublonsEnt(); toast('Noté : ces fiches ne seront plus proposées comme doublons');
};

/* ---------- Convention sur Pronote : édition et confirmation de la signature ---------- */
function blocPronoteProf(e, x) {
  const v = validationDe(e.d, x.id), signee = x.statut === 'convention';
  if (!(v && v.avis === 'favorable') && !signee && !(x.pronote && x.pronote.declareLe)) return '';
  const pr = x.pronote || {}, coul = signee ? '#15803d' : pr.declareLe ? '#0369a1' : '#64748b';
  return `<div class="demande" style="--c:${coul}"><div class="tete"><b>🏁 Convention sur Pronote — ${esc(x.nom)}</b>
      <span class="badge" style="background:${coul}">${signee ? 'Signée' : pr.declareLe ? 'Signée selon l’élève' : pr.editeeLe ? 'Éditée' : 'À éditer'}</span></div>
    ${etapesPronote(x, !!(v && v.avis === 'favorable'))}
    ${signee ? (estReferentDe(e) ? `<div class="actions"><button class="btn mini sec" data-a="pronoteAnnuler" data-id="${x.id}">Annuler la confirmation</button></div>` : '')
      : `<div class="actions">${pr.editeeLe ? '' : `<button class="btn mini sec" data-a="pronoteEditee" data-id="${x.id}">📝 Convention éditée sur Pronote</button>`}
        <button class="btn mini" data-a="pronoteConfirmer" data-id="${x.id}">✅ Confirmer : convention signée sur Pronote</button></div>`}</div>`;
}
async function majDemandeEleveProf(e, id, fn) {
  const k = `eleve/${e.id}/demandes`, dem = Object.assign(DEF.demandes(), (await getDoc(k)) || {}), x = dem.liste.find(d => d.id === id);
  if (!x) throw new Error('Demande introuvable : l’élève l’a peut-être retirée.');
  fn(x); x.majLe = maintenant(); await putDoc(k, dem); e.d.demandes = dem;
}
A.pronoteEditee = async el => {
  const e = eleveOuvert();
  await majDemandeEleveProf(e, el.dataset.id, x => { x.pronote = Object.assign(x.pronote || {}, { editeeLe: maintenant(), editeePar: nomComplet(S.user) }); });
  render(); toast('Noté : convention éditée sur Pronote (l’élève le voit)');
};
A.pronoteConfirmer = async el => {
  const e = eleveOuvert();
  if (!confirm('Confirmer que la convention est signée par toutes les parties sur Pronote ? La recherche de stage de l’élève sera terminée (niveau 5).')) return;
  await majDemandeEleveProf(e, el.dataset.id, x => { x.pronote = Object.assign(x.pronote || {}, { confirmeLe: maintenant(), confirmePar: nomComplet(S.user) }); if (!x.pronote.editeeLe) x.pronote.editeeLe = x.pronote.confirmeLe;
    x.statut = 'convention'; x.conventionSigneeLe = maintenant(); });
  render(); toast('✅ Convention signée : parcours de recherche terminé');
};
A.pronoteAnnuler = async el => {
  const e = eleveOuvert();
  if (!confirm('Annuler la confirmation de la convention ? La demande repassera à « Accord – protocole signé ».')) return;
  await majDemandeEleveProf(e, el.dataset.id, x => { if (x.pronote) { delete x.pronote.confirmeLe; delete x.pronote.confirmePar; delete x.pronote.declareLe; } x.statut = 'protocole'; delete x.conventionSigneeLe; });
  render(); toast('Confirmation annulée');
};

/* ---------- Prise en main par le professeur (élève qui ne fait pas sa recherche) ----------
 * Le professeur référent ajoute lui-même une entreprise aux appels de l'élève, et peut valider le protocole
 * et la convention sans qu'ils aient été remplis ou édités dans l'application (papier, Pronote, élève défaillant). */
function blocPriseEnMain(e) {
  if (!estReferentDe(e)) return '';
  const ps = periodesEleve(e.d), act = periodeActive(e.d);
  return `<details class="prise-main"><summary>👩‍🏫 Ajouter une entreprise pour l’élève <span class="petit doux">(s’il ne fait pas sa recherche)</span></summary>
    <p class="petit doux">L’entreprise est ajoutée directement à ses appels (il la voit dans « Mes appels », avec votre nom). Choisissez « Accord – protocole signé » ou « Convention signée » si c’est déjà réglé : le protocole est alors validé sans document.</p>
    <label>🔍 Rechercher une entreprise par son nom <span class="doux petit">(ou sa commune)</span><input id="ka_q" type="search" data-i="cherchePrise" placeholder="ex. Dupont, électricité, Yvetot…" autocomplete="off"></label>
    <div class="deux"><label>Secteur<select id="ka_secteur" data-c="secteurPrise">${optionsSecteur(S.secteurBase)}</select></label>
      <label>Entreprise de la base<select id="ka_ent">${optionsProposer(e, 'ka_secteur')}</select></label></div>
    <details style="margin-bottom:12px"><summary>…ou saisir une nouvelle entreprise (ajoutée aussi à la base)</summary>
      <label style="margin-top:8px">Nom<input id="ka_nom"></label><div style="font-weight:600;font-size:.88rem">Adresse</div>${champGeo('ka', '', null, null)}
      <div class="deux" style="margin-top:10px"><label>Téléphone<input id="ka_tel"></label><label>Contact<input id="ka_contact"></label></div></details>
    <div class="deux">${ps.length > 1 ? `<label>Période<select id="ka_per">${ps.map(p => `<option value="${esc(cleP(p))}" ${cleP(p) === act ? 'selected' : ''}>${esc(p.label || 'Stage')} (${fmt(p.debut)} → ${fmt(p.fin)})</option>`).join('')}</select></label>` : ''}
      <label>Où en est-on ?<select id="ka_statut">${Object.entries(STATUTS).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select></label></div>
    <div class="actions"><button class="btn" data-a="priseAjouter">➕ Ajouter à ses appels</button></div></details>`;
}
function majChoixPrise() {
  const q = val('ka_q'), s = $('#ka_ent'); s.innerHTML = optionsProposer(eleveOuvert(), 'ka_secteur', q);
  // Une recherche qui ne donne qu'une entreprise la sélectionne directement
  if (q && s.options.length === 2) s.selectedIndex = 1;
}
C.secteurPrise = el => { choisirSecteur(el.value); majChoixPrise(); };
I.cherchePrise = () => majChoixPrise();
const validationSansDoc = () => ({ avis: 'favorable', motif: 'Validé par le professeur sans protocole rempli dans l’application', sansDoc: true, date: maintenant(), par: nomComplet(S.user), parId: S.user.id });
// Statut « protocole » ou « convention » posé par le professeur : protocole validé (sans document), et convention confirmée.
async function forcerStatut(e, id, statut) {
  if (!['protocole', 'convention'].includes(statut)) return;
  const v = validationDe(e.d, id);
  if (!(v && v.avis === 'favorable')) await mutProf(e.id, p => { p.validations = p.validations || {}; p.validations[id] = validationSansDoc(); });
  await majDemandeEleveProf(e, id, x => {
    if (statut === 'convention') {
      const t = maintenant();
      x.pronote = Object.assign(x.pronote || {}, { confirmeLe: t, confirmePar: nomComplet(S.user), sansEdition: true }); if (!x.pronote.editeeLe) x.pronote.editeeLe = t;
      x.statut = 'convention'; x.conventionSigneeLe = t;
    } else if (x.statut !== 'convention') x.statut = 'protocole';
  });
}
A.priseAjouter = async () => {
  const e = eleveOuvert(); let en = S.entreprises.find(x => x.id === val('ka_ent'));
  if (val('ka_nom')) {
    en = { id: uid(), nom: val('ka_nom'), secteur: val('ka_secteur'), ...lireGeo('ka'), tel: val('ka_tel'), email: '', contact: val('ka_contact'), notes: `Ajoutée par ${nomComplet(S.user)}` };
    await assurerGeo(en); await mutCommun('entreprises', l => l.push(en));
  }
  if (!en) throw new Error('Choisissez une entreprise de la base ou saisissez-en une nouvelle.');
  const per = $('#ka_per') ? val('ka_per') : periodeActive(e.d), statut = val('ka_statut') || 'a_appeler';
  const k = `eleve/${e.id}/demandes`, dem = Object.assign(DEF.demandes(), (await getDoc(k)) || {});
  if (dem.liste.some(x => idEnt(x.entrepriseId) === en.id && periodeDeDemande(e.d, x) === per)) throw new Error('Cette entreprise est déjà dans les appels de l’élève pour cette période.');
  const x = Object.assign(nouvelleDemande(en), { periodeId: per, ajouteePar: nomComplet(S.user) });
  x.statut = ['protocole', 'convention'].includes(statut) ? 'rdv' : statut;
  dem.liste.push(x); await putDoc(k, dem); e.d.demandes = dem;
  await forcerStatut(e, x.id, statut);
  render(); toast('Entreprise ajoutée aux appels de l’élève');
};
function blocValiderSansDoc(e, x) {
  const v = validationDe(e.d, x.id);
  if (!estReferentDe(e) || x.statut === 'convention' || (v && v.avis === 'favorable') || protocoleAValider(e, x)) return '';
  return `<div class="actions sans-doc"><span class="petit doux">Élève qui ne fait pas les démarches ?</span>
    <button class="btn mini sec" data-a="validerSansDoc" data-id="${x.id}" data-s="protocole">🤝 Valider le protocole sans document</button>
    <button class="btn mini sec" data-a="validerSansDoc" data-id="${x.id}" data-s="convention">🏁 Valider la convention sans édition</button></div>`;
}
A.validerSansDoc = async el => {
  const e = eleveOuvert(), s = el.dataset.s;
  if (!confirm(s === 'convention' ? 'Valider le protocole et la convention de cette entreprise sans document dans l’application ? La recherche de stage de l’élève sera terminée (niveau 5).'
    : 'Valider le protocole d’accord de cette entreprise sans protocole rempli dans l’application ? La demande passe à « Accord – protocole signé ».')) return;
  await forcerStatut(e, el.dataset.id, s);
  render(); toast(s === 'convention' ? '✅ Convention validée : parcours de recherche terminé' : '✅ Protocole validé');
};

/* ---------- Tableau de bord : avancement par classe (professeur : ses classes ; DDFPT : toutes) ---------- */
function statsParClasse() {
  const cls = classesVisibles().map(c => ({ c, els: S.eleves.filter(e => e.d.profil.classeId === c.id) })).filter(g => g.els.length);
  if (!cls.length || (cls.length < 2 && !S.f.classe)) return '';
  return `<section class="carte stats-classes"><h2>📊 Avancement par classe</h2>
    <p class="petit doux">Cliquez sur un nombre pour afficher les élèves de ce niveau dans la liste.</p>${cls.map(({ c, els }) => {
      const par = NIV.map((_, n) => els.filter(e => niveau(e.d) === n).length), urg = els.filter(e => enUrgence(e.d)).length, choisie = S.f.classe === c.id;
      return `<div class="stats-classe ${choisie ? 'choisie' : ''}" style="--cc:${esc(c.couleur)}"><div class="nom-classe"><button type="button" class="lien" data-a="statsClasse" data-cl="${c.id}"><b>${esc(c.nom)}</b></button>
          <span class="petit doux">${els.length} élève(s) · ${par[5]} convention(s)</span>${urg ? `<span class="badge" style="background:#dc2626">🚨 ${urg} en urgence</span>` : ''}</div>
        <div class="stats mini">${NIV.map((v, n) => `<button type="button" class="stat" style="--c:${v.c}" data-a="statsClasse" data-cl="${c.id}" data-n="${n}" title="${esc(c.nom)} : ${par[n]} élève(s) — ${v.l}" ${par[n] ? '' : 'disabled'}><b>${par[n]}</b><span>${n} · ${v.l}</span></button>`).join('')}</div></div>`; }).join('')}
    ${S.f.classe ? '<div class="actions"><button class="btn mini sec" data-a="statsClasse" data-cl="">Toutes les classes</button></div>' : ''}</section>`;
}
A.statsClasse = el => {
  S.f.classe = el.dataset.cl; S.f.niveau = el.dataset.n == null ? '' : el.dataset.n; S.f.q = ''; S.f.urg = false;
  render(); if (el.dataset.n != null) { const l = $('#liste'); if (l) l.scrollIntoView({ behavior: 'smooth' }); }
};

/* ---------- Commentaires de suivi des professeurs (appels aux entreprises) ----------
 * Rangés à part (eleve/<id>/suiviprof) : visibles et modifiables par les professeurs référents de la classe et le DDFPT,
 * jamais par l'élève ni par un professeur seulement chargé de la visite (contrôlé par le serveur). */
const voitSuivi = e => S.user.role === 'ddfpt' || estReferentDe(e);
const libEnt = (e, id) => { const x = e.d.demandes.liste.find(d => d.id === id); return x ? x.nom : ''; };
function noteSuiviHTML(e, n, avecEnt) {
  return `<div class="note-suivi"><div class="petit doux">📞 ${fmt(n.date)}${avecEnt && n.demandeId ? ` · <b>${esc(libEnt(e, n.demandeId) || n.entreprise || 'Entreprise retirée')}</b>` : avecEnt && !n.demandeId ? ' · <b>Suivi général</b>' : ''}${n.interlocuteur ? ` · avec ${esc(n.interlocuteur)}` : ''} · ${esc(n.par)}
      ${n.parId === S.user.id || S.user.role === 'ddfpt' ? `<button type="button" class="lien" style="display:inline" data-a="suiviSup" data-id="${n.id}">supprimer</button>` : ''}</div>${esc(n.texte).replace(/\n/g, '<br>')}</div>`;
}
function blocSuiviDemande(e, x) {
  if (!voitSuivi(e)) return '';
  const l = e.suivi.filter(n => n.demandeId === x.id).sort((a, b) => b.date.localeCompare(a.date) || b.creeLe.localeCompare(a.creeLe));
  return `<div class="suivi-demande"><div class="tete-suivi"><b>🗒️ Suivi des professeurs — ${esc(x.nom)}</b><span class="petit doux">visible des référents et du DDFPT, pas de l’élève</span>
      <button type="button" class="btn mini sec" data-a="suiviNouveau" data-d="${x.id}">📞 Ajouter un commentaire</button></div>
    ${l.length ? l.map(n => noteSuiviHTML(e, n, false)).join('') : '<p class="petit doux" style="margin:4px 0 0">Aucun commentaire de suivi pour cette entreprise.</p>'}</div>`;
}
function dosSuiviProf(e) {
  const l = [...e.suivi].sort((a, b) => b.date.localeCompare(a.date) || b.creeLe.localeCompare(a.creeLe));
  return `<p class="doux">Commentaires des professeurs quand ils appellent l’entreprise (ou sur le suivi de l’élève). 🔒 Visibles seulement par les professeurs référents de la classe et le DDFPT : l’élève ne les voit pas.</p>
    <div class="actions" style="margin-top:0"><button class="btn" data-a="suiviNouveau" data-d="">📞 Ajouter un commentaire de suivi</button></div>
    ${l.length ? l.map(n => noteSuiviHTML(e, n, true)).join('') : '<p class="doux">Aucun commentaire de suivi pour le moment.</p>'}`;
}
A.suiviNouveau = el => {
  const e = eleveOuvert(), d0 = el.dataset.d || '';
  modal(`<h2>📞 Commentaire de suivi — ${esc(nomEleve(e))}</h2>
    <p class="petit doux">🔒 Visible par les professeurs référents de la classe et le DDFPT seulement.</p>
    <div class="deux"><label>Entreprise<select id="sv_dem"><option value="">— Suivi général de l’élève —</option>${e.d.demandes.liste.map(x => `<option value="${x.id}" ${x.id === d0 ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}</select></label>
      <label>Date de l’appel<input id="sv_date" type="date" value="${today()}" max="${today()}"></label></div>
    <label>Personne jointe <span class="doux petit">(facultatif)</span><input id="sv_qui" maxlength="120" placeholder="ex. M. Durand, chef d’atelier"></label>
    <label>Commentaire<textarea id="sv_texte" rows="5" maxlength="3000" placeholder="Ce qui a été dit, ce qui est convenu, la suite à donner…"></textarea></label>
    <div class="actions"><button class="btn" data-a="suiviSauver">Enregistrer</button><button class="btn sec" data-a="fermerModal">Annuler</button></div>`);
  setTimeout(() => { const t = $('#sv_texte'); if (t) t.focus(); }, 50);
};
async function mutSuivi(e, fn) {
  const k = `eleve/${e.id}/suiviprof`, frais = Object.assign({ notes: [] }, (await getDoc(k)) || {});
  fn(frais.notes); await putDoc(k, frais); e.suivi = frais.notes;
}
A.suiviSauver = async () => {
  const e = eleveOuvert(), texte = val('sv_texte'), dem = val('sv_dem');
  if (!texte) throw new Error('Écrivez le commentaire.');
  await mutSuivi(e, l => l.push({ id: uid(), demandeId: dem, entreprise: libEnt(e, dem), date: val('sv_date') || today(), interlocuteur: val('sv_qui'), texte,
    par: nomComplet(S.user), parId: S.user.id, creeLe: maintenant() }));
  modal(''); render(); toast('Commentaire de suivi enregistré');
};
A.suiviSup = async el => {
  if (!confirm('Supprimer ce commentaire de suivi ?')) return;
  await mutSuivi(eleveOuvert(), l => { const i = l.findIndex(n => n.id === el.dataset.id); if (i >= 0) l.splice(i, 1); });
  render(); toast('Commentaire supprimé');
};

/* ---------- Corriger l'adresse d'une entreprise et la placer sur la carte ----------
 * Une demande est « hors carte » si elle n'est reliée à aucune fiche de la base, ou si la fiche n'est pas localisée.
 * La fenêtre relie la demande à une fiche (existante ou créée) et enregistre l'adresse et la position, cherchées ou posées à la main. */
const ficheDemande = x => (x.entrepriseId && S.entreprises.find(b => b.id === idEnt(x.entrepriseId))) || null;
const adresseDemande = x => x.adresse || ((x.protocole || {}).ent || {}).adresse || (ficheDemande(x) || {}).adresse || '';
let cartePl = null;   // { L, map, pin }
A.placerEnt = async el => {
  const e = el.dataset.e && S.eleves.find(y => y.id === el.dataset.e), x = e && e.d.demandes.liste.find(d => d.id === el.dataset.d);
  const fiche = x ? ficheDemande(x) : S.entreprises.find(b => b.id === el.dataset.ent);
  if (!x && !fiche) throw new Error('Entreprise introuvable : rechargez la page.');
  // Demande non reliée : la fiche de même nom est proposée d'office (modifiable).
  const memes = fiche ? [] : S.entreprises.filter(b => normaliserNom(b.nom) === normaliserNom(x.nom)), propose = memes.length === 1 ? memes[0] : null;
  const o = fiche || propose || { adresse: adresseDemande(x), lat: null, lon: null };
  modal(`<h2>📍 ${esc(fiche ? fiche.nom : x.nom)}</h2>${x ? `<p class="petit doux">Demande de ${esc(nomEleve(e))}${adresseDemande(x) ? ` · adresse indiquée : ${esc(adresseDemande(x))}` : ''}</p>` : ''}
    ${fiche ? '' : `<label>Fiche de la base <span class="doux petit">(laissez vide pour créer la fiche « ${esc(x.nom)} »)</span>
      <input id="pl_fiche" list="dl_placer" data-c="plFiche" value="${propose ? esc(libelleEnt(propose)) : ''}" placeholder="Chercher par le nom ou la commune…" autocomplete="off"></label>
      <datalist id="dl_placer">${S.entreprises.map(b => `<option value="${esc(libelleEnt(b))}">`).join('')}</datalist>`}
    <div style="font-weight:600;font-size:.88rem">Adresse</div>${champGeo('pl', o.adresse || (x ? adresseDemande(x) : ''), o.lat, o.lon)}
    <p class="petit" style="margin:10px 0 6px">Adresse introuvable ou repère mal placé ? <b>Cliquez sur la carte</b> (ou déplacez le repère) à l’endroit exact.</p>
    <div id="cartePlacer" class="carte-map" style="height:300px"></div>
    <div class="actions"><button class="btn" data-a="placerSauver" data-e="${e ? e.id : ''}" data-d="${x ? x.id : ''}" data-ent="${fiche ? fiche.id : ''}">Enregistrer</button><button class="btn sec" data-a="fermerModal">Annuler</button></div>`, true);
  const zone = $('#cartePlacer'); let L;
  try { L = await chargerLeaflet(); } catch (err) { zone.innerHTML = `<p class="doux" style="padding:12px">${esc(err.message)}</p>`; return; }
  if (!document.body.contains(zone)) return;
  const map = L.map(zone).setView([49.6175, 0.7536], 10);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; contributeurs <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  cartePl = { L, map, pin: null };
  map.on('click', ev => plPosition(ev.latlng));
  plMontrer();
};
// Position posée à la main : l'adresse écrite est gardée telle quelle.
function plPosition(p) {
  $('#pl_lat').value = p.lat.toFixed(6); $('#pl_lon').value = p.lng.toFixed(6);
  $('#pl_etat').textContent = '✔ Position placée à la main sur la carte'; plMontrer(true);
}
// Met le repère à la position des champs (ou le retire si l'adresse n'est plus localisée).
function plMontrer(garderVue) {
  if (!cartePl || !$('#cartePlacer')) return;
  const { L, map } = cartePl, { lat, lon } = lireGeo('pl');
  if (lat == null) { if (cartePl.pin) { cartePl.pin.remove(); cartePl.pin = null; } return; }
  if (!cartePl.pin) {
    cartePl.pin = L.marker([lat, lon], { draggable: true, icon: L.divIcon({ className: '', html: '<span class="pin" style="background:#dc2626;width:26px;height:26px">●</span>', iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(map);
    cartePl.pin.on('dragend', () => plPosition(cartePl.pin.getLatLng()));
  } else cartePl.pin.setLatLng([lat, lon]);
  if (!garderVue) map.setView([lat, lon], 15);
}
{ const choix = A.geoChoix; A.geoChoix = el => { choix(el); if (el.dataset.p === 'pl') plMontrer(); }; }
const ficheSaisie = () => { const s = val('pl_fiche'); return s ? S.entreprises.find(b => libelleEnt(b) === s) || null : null; };
C.plFiche = () => {
  const b = ficheSaisie(); if (!b) return;
  $('#pl_adr').value = b.adresse || ''; $('#pl_lat').value = b.lat ?? ''; $('#pl_lon').value = b.lon ?? '';
  $('#pl_etat').textContent = b.lat != null ? '✔ Localisée' : 'Fiche non localisée : cliquez sur « Localiser » ou sur la carte.'; plMontrer();
};
A.placerSauver = async el => {
  const e = el.dataset.e && S.eleves.find(y => y.id === el.dataset.e), x = e && e.d.demandes.liste.find(d => d.id === el.dataset.d), geo = lireGeo('pl');
  if (!el.dataset.ent && val('pl_fiche') && !ficheSaisie()) throw new Error('Choisissez la fiche dans la liste, ou videz le champ pour en créer une.');
  if (geo.lat == null) throw new Error('Cliquez sur « Localiser » et choisissez l’adresse, ou cliquez sur la carte pour placer l’entreprise.');
  const ancienne = el.dataset.ent ? S.entreprises.find(b => b.id === el.dataset.ent) : ficheSaisie();
  const id = ancienne ? ancienne.id : uid();
  const change = !ancienne || ancienne.adresse !== geo.adresse || ancienne.lat !== geo.lat || ancienne.lon !== geo.lon;
  if (change) await mutCommun('entreprises', l => {
    let b = l.find(y => y.id === id);
    if (!b) { if (ancienne) throw new Error('Cette fiche a été supprimée de la base : rechargez la page.'); b = { id, nom: x.nom, secteur: x.secteur || '', tel: x.tel || '', email: x.email || '', contact: x.contact || '', notes: `Ajoutée par ${nomComplet(S.user)}` }; l.push(b); }
    Object.assign(b, geo, { precision: 'adresse' });
  });
  // Les demandes reliées qui reprenaient l'ancienne adresse (visites, ordre de mission) suivent la correction.
  const suit = d => x && d.id === x.id || (idEnt(d.entrepriseId) === id && (!d.adresse || (ancienne && d.adresse === ancienne.adresse)));
  for (const y of S.eleves) {
    if (!y.d.demandes.liste.some(d => suit(d) && (idEnt(d.entrepriseId) !== id || d.adresse !== geo.adresse))) continue;
    const k = `eleve/${y.id}/demandes`, dem = Object.assign(DEF.demandes(), (await getDoc(k)) || {});
    for (const d of dem.liste) if (suit(d)) { d.entrepriseId = id; if (geo.adresse) d.adresse = geo.adresse; }
    await putDoc(k, dem); y.d.demandes = dem;
  }
  // La proposition en attente de l'élève est réglée : la demande a maintenant sa fiche.
  const prop = x && (S.propositionsEnt || []).find(p => p.demandeId === x.id);
  if (prop) await retirerProposition(prop.id, null);
  modal(''); render(); toast('Entreprise placée sur la carte');
};
