'use strict';
/* Parcours de stage en trois temps (avant / pendant / fin) et page « Fin de stage » :
 * bilan d'évaluation (journal de bord, portfolio) et attestation de présence (PDF pré-rempli à faire signer
 * par l'entreprise, puis dépôt de l'attestation signée : photo ou PDF, rangée dans le dossier privé du Drive). */
const PHASES = [
  { id: 'avant', n: 1, titre: 'Avant le stage', sous: 'Trouver mon stage', ic: '🔎', c: '#2563eb',
    vues: [['cv', '📄 CV'], ['lettre', '✉️ Lettre'], ['profil', '👤 Mon profil'], ['memento', '📝 Memento'], ['entreprises', '🏢 Entreprises'], ['offres', '📢 Offres de stage'], ['suivi', '📞 Mes appels'], ['protocole', '🤝 Protocole et convention']] },
  { id: 'pendant', n: 2, titre: 'Pendant le stage', sous: 'Garder une trace', ic: '🛠️', c: '#0d9488',
    vues: [['bord', '📓 Journal de bord'], ['portfolio', '🗂️ Portfolio']] },
  { id: 'fin', n: 3, titre: 'Fin du stage', sous: 'Évaluation et attestation', ic: '🏁', c: '#7c3aed',
    vues: [['fin', '🏁 Évaluation et attestation']] },
];
function phaseEleve(d) {
  const dt = datesEleve(d);
  if (!dt || today() < dt.debut) return 'avant';
  return today() <= dt.fin ? 'pendant' : 'fin';
}
const phaseDeVue = v => (PHASES.find(p => p.vues.some(([x]) => x === v)) || {}).id;

// La convention n'apparaît qu'une fois un protocole signé (accord de l'entreprise) pour la période en cours.
const protocoleSigne = dem => !!dem && ['protocole', 'convention'].includes(dem.statut);
const libVue = (d, v, l) => v === 'protocole' && !demandesP(d).some(protocoleSigne) ? '🤝 Protocole' : l;

/* ---------- Menu élève groupé par étape ---------- */
function navEleve(d, pastilles) {
  const ici = phaseEleve(d), bouton = ([v, l]) => {
    const n = pastilles[v];
    return `<button data-a="aller" data-v="${v}" class="${S.vue === v ? 'actif' : ''}">${l}${n ? `<span class="pastille">${n}</span>` : ''}</button>`;
  };
  return bouton(['accueil', '🏠 Accueil']) + PHASES.map(p => `<div class="nav-groupe ${p.id === ici ? 'ici' : ''}" style="--ph:${p.c}" role="group" aria-label="${p.titre}">
    <span class="nav-etape">${p.n} · ${p.titre}</span>${p.vues.map(([v, l]) => bouton([v, libVue(d, v, l)])).join('')}</div>`).join('');
}

/* ---------- Avancement de chaque rubrique (barres de progression) ---------- */
function avDepot(doc, quoi) {
  if (!doc) return [0, 'à déposer'];
  if (doc.valide) return [100, 'validé par ton professeur'];
  if (doc.fichierLe) return nbAnnotations(doc) && !doc.aRelire ? [70, 'annoté : corrige et redépose'] : [60, 'déposé, en attente de relecture'];
  return doc.deposeLe ? [30, 'à déposer en PDF ici'] : [0, quoi];
}
const AVANCEMENT = {
  cv: d => avDepot(d.cv, 'à rédiger puis déposer'),
  lettre: d => avDepot(d.lettre, 'à rédiger puis déposer'),
  profil: d => { const n = d.profil.residences.filter(r => r.lat != null).length;
    return [Math.min(100, 34 + 33 * n), n ? `${n} commune(s) de résidence${n < 2 ? ' : ajoutes-en une 2e' : ''}` : 'indique tes communes de résidence']; },
  memento: d => { const m = d.memento; if (m.valide) return [100, 'validé par ton professeur'];
    const n = CHAMPS.memento.filter(([k]) => String(m[k] || '').trim()).length; return [Math.round(n / CHAMPS.memento.length * 90), `${n}/${CHAMPS.memento.length} parties remplies`]; },
  entreprises: d => { const n = demandesP(d).length; return [Math.min(100, Math.round(n / SEUIL_ACTIVE * 100)), `${n} entreprise(s) sélectionnée(s) · objectif ${SEUIL_ACTIVE}`]; },
  suivi: d => { if (niveau(d) >= 3) return [100, NIV[niveau(d)].l]; const n = nbContactees(d);
    return [Math.min(95, Math.round(n / SEUIL_TRES_ACTIVE * 100)), `${n} entreprise(s) contactée(s) · objectif ${SEUIL_TRES_ACTIVE}`]; },
  protocole: d => { const n = niveau(d), l = demandesP(d);
    if (n >= 4) return [100, n >= 5 ? 'convention signée' : 'protocole signé'];
    if (l.some(x => x.protocole && x.protocole.soumisLe)) return [75, 'envoyé au professeur référent'];
    if (l.some(x => x.protocole)) return [40, 'commencé'];
    return n === 3 ? [15, 'rendez-vous obtenu : prépare-le'] : [0, 'après un rendez-vous']; },
  bord: d => { const b = bilanBord(d), c = controleJours(d, periodeFin(d));
    // Stage terminé ou attestation signée : comparaison avec les jours déclarés par l'entreprise
    if (c && c.declares && (c.signe || c.fini)) return [Math.min(100, Math.round(c.complets / c.declares * 100)), `${c.complets}/${c.declares} jour(s) complété(s)${c.manque ? ' · jours manquants non indemnisables' : ''}`];
    return b.passes ? [Math.round(b.complets / b.passes * 100), `${b.complets}/${b.passes} jour(s) remplis`] : [0, 'dès le 1er jour du stage']; },
  portfolio: d => { const ev = d.prof.portfolio; if (ev && ev.valide) return [100, `noté ${fmtNote(ev.total)}/20`];
    const p = d.portfolio || {}; if (!Object.keys(p).length) return [0, 'à rédiger'];
    const s = totalPf(noteAutoPf(p)); return [Math.min(95, Math.round(s / 20 * 100)), `note indicative ${fmtNote(s)}/20`]; },
  fin: d => { const k = periodeFin(d), a = attP(d, k); return a.valide ? [100, 'attestation validée'] : a.fichierLe ? [80, 'attestation signée'] : lienAtt(k) ? [40, 'en attente de la signature'] : [0, 'attestation à faire signer']; },
};
const coulAv = p => p >= 100 ? '#16a34a' : p >= 60 ? '#0d9488' : p >= 30 ? '#ca8a04' : p > 0 ? '#ea580c' : '#cbd5e1';
function barresPhase(d, p, ici) {
  const lignes = p.vues.filter(([v]) => AVANCEMENT[v]).map(([v, l]) => [v, l, ...AVANCEMENT[v](d)]);
  const moy = lignes.length ? Math.round(lignes.reduce((s, x) => s + x[2], 0) / lignes.length) : 0;
  return { moy, html: `<div class="barres">${p.vues.map(([v, l0]) => { const a = AVANCEMENT[v], l = libVue(d, v, l0);
    if (!a) return `<button class="barre-ligne sans" data-a="aller" data-v="${v}"><span class="barre-nom">${l}</span><span class="petit doux">à consulter</span></button>`;
    const [pc, txt] = a(d);
    return `<button class="barre-ligne" data-a="aller" data-v="${v}" title="${esc(txt)}"><span class="barre-nom">${l}</span>
      <span class="barre-fond" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(l.replace(/^\S+\s/, ''))}"><span style="width:${pc}%;background:${coulAv(pc)}"></span></span>
      <b class="barre-pc">${pc} %</b><span class="barre-txt petit doux">${esc(txt)}</span></button>`; }).join('')}</div>` };
}

/* ---------- Accueil : « Mon parcours » ---------- */
function bilanBord(d) {
  const jours = joursBord(d).filter(j => j <= today()), complets = jours.filter(j => ['complet', 'absent'].includes(etatJour(d, j))).length;
  return { total: joursBord(d).length, passes: jours.length, complets };
}
function blocParcours(d) {
  const ici = phaseEleve(d), n = niveau(d);
  const etat = {
    avant: n >= 5 ? '✅ Convention signée' : `Niveau ${n} : ${NIV[n].l}`,
    pendant: 'Avancement',
    fin: 'Avancement',
  };
  return `<section class="carte parcours"><h2>Mon parcours de stage</h2><div class="parcours-etapes">${PHASES.map(p => `
    <div class="parcours-etape ${p.id === ici ? 'ici' : ''}" style="--ph:${p.c}">
      <div class="parcours-tete"><span class="parcours-num">${p.n}</span><div><b>${p.ic} ${p.titre}</b><div class="petit">${p.sous}</div></div>${p.id === ici ? '<span class="parcours-ici">📍 Tu es ici</span>' : ''}</div>
      <p class="petit parcours-etat">${etat[p.id]} · <b>${barresPhase(d, p).moy} %</b></p>
      ${barresPhase(d, p).html}
    </div>`).join('')}</div></section>`;
}

/* ---------- Attestation de stage (Annexe 3) : une par période ----------
 * Pré-remplie par l'application (demande et protocole de la période, fichier des entreprises, dates de la classe,
 * jours non travaillés du journal de bord), corrigeable par le professeur, complétée et signée par l'entreprise
 * avec un lien à durée limitée (même mécanisme chiffré que le protocole). Le nom de famille et la date de naissance
 * de l'élève restent sur son appareil ; l'attestation signée (PDF) est rangée dans le dossier privé du Drive. */
const villeDe = a => { const m = /\b\d{5}\s+(.+)$/.exec(String(a || '').trim()); return m ? m[1].replace(/\s*\bcedex\b.*$/i, '').trim() : ''; };
const JOURS_SEM = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
function joursEffectifs(d, debut, fin, js) {
  let n = 0;
  const avecJours = js && Object.values(js).some(Boolean);
  for (let x = new Date(debut + 'T12:00:00'); isoJour(x) <= fin; x.setDate(x.getDate() + 1)) {
    const travaille = avecJours ? !!js[JOURS_SEM[x.getDay()]] : x.getDay() >= 1 && x.getDay() <= 5, e = ((d.bord && d.bord.jours) || {})[isoJour(x)];
    if (travaille && !(e && e.absent)) n++;
  }
  return n;
}
// Période affichée sur la page « Fin du stage » : celle choisie, sinon la dernière commencée.
function periodeFin(d) {
  const ps = periodesEleve(d);
  if (S.periodeFinVue && ps.some(p => cleP(p) === S.periodeFinVue)) return S.periodeFinVue;
  const commencees = ps.filter(p => p.debut <= today());
  const p = commencees[commencees.length - 1] || ps[0];
  return p ? cleP(p) : '';
}
const attP = (d, k) => ((d.attestation && d.attestation.periodes) || {})[k] || {};
function demandeDePeriode(d, k) { const l = demandesP(d, k); return l.find(x => x.statut === 'convention') || l.find(x => x.statut === 'protocole') || null; }
function attDefaut(d, k) {
  const ps = periodesEleve(d), p = ps.find(x => cleP(x) === k) || {}, dem = demandeDePeriode(d, k);
  const base = (dem && S.entreprises.find(e => e.id === dem.entrepriseId)) || {}, bp = base.protocole || {}, pr = (dem && dem.protocole) || {}, pe = pr.ent || {};
  const o = k && k === periodeActive(d) && d.prof.dates && d.prof.dates.debut ? d.prof.dates : p;
  const adresse = pe.adresse || (dem && dem.adresse) || bp.adresse || base.adresse || '';
  const r = { entreprise: pe.entreprise || (dem && dem.nom) || '', adresse, siret: pe.siret || bp.siret || '', representant: pe.signataire || bp.signataire || '', fonction: pe.fonctionSignataire || bp.fonctionSignataire || '',
    numero: ps.indexOf(p) >= 0 ? String(ps.indexOf(p) + 1) : '', debut: o.debut || '', fin: o.fin || o.debut || '', jours: '', gratification: '', faitA: villeDe(adresse), faitLe: o.fin || '' };
  if (r.debut) r.jours = String(joursEffectifs(d, r.debut, r.fin, pr.jours));
  return r;
}
// Les corrections du professeur, puis les réponses de l'entreprise, passent devant le pré-remplissage.
function attDonnees(d, k) {
  const r = attDefaut(d, k), sauve = attP(d, k).donnees || {};
  for (const [c, v] of Object.entries(sauve)) if (v != null && String(v).trim() !== '') r[c] = String(v);
  return r;
}
function etabAtt() {
  const t = Object.assign({}, CONV.ETAB_DEFAUT, typeof etabCourant === 'function' ? etabCourant() : {});
  return { nom: String(t.nom || '').toUpperCase(), adresse: String(t.adressePostale || t.adresse || '').split('\n').map(s => s.trim()).filter(Boolean).join(' - '), chef: t.chef || '' };
}
function identiteAtt(d) { const i = identiteCV(), cl = classeEleve(d) || {}; return { nom: i.nom || '', prenom: d.profil.prenom || i.prenom || '', naissance: i.naissance || '', classe: cl.nom || '' }; }
function lireIdentiteAtt() {
  const nom = $('#att_nom') ? val('att_nom') : null, naissance = $('#att_naissance') ? val('att_naissance') : null;
  try { const i = identiteCV(); if (nom != null) i.nom = nom; if (naissance != null) i.naissance = naissance; localStorage.setItem(cleIdentite(), JSON.stringify(i)); } catch { /* stockage indisponible */ }
  return identiteAtt(S.el);
}
function etatAttestation(d) {
  const k = periodeFin(d), a = attP(d, k);
  return a.valide ? ['✅', 'Attestation validée'] : a.fichierLe ? ['🟣', 'Attestation signée, en attente de validation'] : lienAtt(k) ? ['⏳', 'En attente de la signature de l’entreprise'] : ['⬜', 'Attestation à faire signer'];
}

/* ---------- Page « Fin du stage » ---------- */
function vueFinStage() {
  const d = S.el, k = periodeFin(d), p = periodesEleve(d).find(x => cleP(x) === k), b = bilanBord(d), ev = d.prof.portfolio;
  const pf = d.portfolio || {}, pfCommence = Object.keys(pf).length > 0, auto = pfCommence ? totalPf(noteAutoPf(pf)) : 0, fini = p && (p.fin || p.debut) < today();
  return `<div class="bandeau-phase" style="--ph:#7c3aed"><span>3</span><div><b>🏁 Fin du stage</b><br>Évaluation et attestation de stage</div></div>
  ${ongletsPeriodes(d, k, 'voirPeriodeFin')}
  ${p && !fini ? `<div class="alerte info">Ce stage se termine le <b>${fmt(p.fin)}</b>. L’entreprise doit compléter et signer ton attestation <b>le dernier jour</b> : prépare le lien dès maintenant.</div>` : ''}
  <div class="grille">
  <section class="carte"><h2>📊 Mon évaluation</h2>
    <h3>📓 Journal de bord</h3>
    ${b.total ? `<p><b>${b.complets}</b> jour(s) complet(s) sur <b>${b.passes}</b> jour(s) passé(s)${b.passes < b.total ? ` (${b.total} jours de stage prévus)` : ''}.</p>
      ${nbBordEnRetard(d) ? `<p class="petit">⚠️ ${nbBordEnRetard(d)} jour(s) encore à compléter. <button class="lien" style="display:inline" data-a="aller" data-v="bord">Compléter</button></p>` : ''}`
      : '<p class="doux">Rien à afficher pour le moment.</p>'}
    <h3>🗂️ Portfolio (compte rendu d’activité)</h3>
    ${ev && ev.valide ? `<p class="note-finale">✅ Note de ton professeur : <b>${fmtNote(ev.total)} / 20</b></p>${ev.general ? `<div class="correction">💬 ${esc(ev.general)}</div>` : ''}`
      : pfCommence ? `<p>Note indicative : <b>${fmtNote(auto)} / 20</b> <span class="petit doux">(calcul automatique, en attente de la note de ton professeur)</span></p>`
      : '<p>⬜ Pas encore commencé.</p>'}
    <div class="actions"><button class="btn sec" data-a="aller" data-v="portfolio">Ouvrir mon portfolio</button></div>
    <h3>🧑‍🔧 Évaluation en entreprise <span class="petit doux">(grille remplie par ton tuteur et ton professeur)</span></h3>
    ${k ? blocEvalEleve(d, k) : '<p class="doux">Les dates de stage ne sont pas encore fixées.</p>'}
  </section>
  ${blocAttestation(d, k)}</div>`;
}
A.voirPeriodeFin = el => { S.periodeFinVue = el.dataset.p; render(); };

function blocAttestation(d, k) {
  if (!k) return '<section class="carte"><h2>📝 Attestation de stage</h2><p class="doux">Les dates de stage de ta classe ne sont pas encore fixées.</p></section>';
  const a = attP(d, k), at = attDonnees(d, k), id = identiteAtt(d), sg = a.signature;
  const ligne = (l, v) => `<tr><th>${l}</th><td>${v ? esc(v) : '<span class="doux">à compléter par l’entreprise</span>'}</td></tr>`;
  return `<section class="carte"><h2>📝 Attestation de stage</h2>
    <p class="petit doux">Obligatoire : complétée et signée par l’entreprise le dernier jour, elle prouve les jours effectués et permet le versement de l’allocation de stage de l’État. Seuls les jours dont l’activité est déclarée dans ton journal de bord peuvent être indemnisés.</p>${alerteJoursPeriode(d, k)}
    ${a.fichierLe ? `<div class="fichier-depose"><span class="icone-pdf" aria-hidden="true">PDF</span><div><b>Attestation signée</b>${sg ? ` par ${esc(sg.nom)}${sg.fonction ? ` (${esc(sg.fonction)})` : ''}` : ''} le ${fmtDT(sg ? sg.date : a.fichierLe)}
        <br>${a.valide ? '✅ Validée par ton professeur.' : '🟣 En attente de vérification par ton professeur.'}</div></div>${blocCorrection(a)}
      <div class="actions"><button class="btn sec" data-a="voirFichier" data-t="attestation" data-p="${esc(k)}">👁️ Voir l’attestation signée</button></div>` : ''}
    <h3>Pré-remplie par l’application</h3>
    <div class="table-scroll"><table class="att-resume">${ligne('Entreprise', at.entreprise)}${ligne('Adresse', at.adresse)}${ligne('N° SIRET', at.siret)}${ligne('Représentée par', [at.representant, at.fonction].filter(Boolean).join(', '))}
      ${ligne('Période', at.debut ? `n° ${at.numero || '…'} du ${dateAtt(at.debut)} au ${dateAtt(at.fin)}` : '')}${ligne('Durée effective', at.jours ? `${at.jours} jours` : '')}${(() => { const c = controleJours(d, k); return c && c.indemnises != null && (a.fichierLe || c.derog) ? ligne('Jours indemnisés', `${c.indemnises} jour(s)${c.derog ? ' (fixé par ton professeur)' : ' (jours complétés dans ton journal de bord)'}`) : ''; })()}</table></div>
    <p class="doux petit">Ton professeur peut corriger ces informations ; l’entreprise les vérifie et les complète avant de signer.</p>
    <div class="deux"><label>Ton nom de famille <span class="doux petit">(gardé sur cet appareil)</span><input id="att_nom" value="${esc(id.nom)}" autocomplete="family-name"></label>
      <label>Ta date de naissance <span class="doux petit">(gardée sur cet appareil)</span><input id="att_naissance" type="date" value="${esc(id.naissance)}"></label></div>
    <div class="actions"><button class="btn sec" data-a="attApercu" data-p="${esc(k)}">👁️ Aperçu de l’attestation</button></div>
    <h3>📱 Faire signer l’entreprise</h3>${blocLienAtt(k)}
    <details class="petit" style="margin-top:12px"><summary>Signée sur papier ? Dépose une photo ou un PDF</summary>
      <label class="btn sec depot-fichier" style="margin-top:8px">📷 Photo ou PDF de l’attestation signée<input type="file" accept="image/*,application/pdf,.pdf" data-c="deposerAttestation" data-p="${esc(k)}"></label></details>
    <p class="doux petit">🔒 L’attestation signée est rangée dans le dossier privé de l’application, visible seulement par tes professeurs.</p></section>`;
}

/* Lien de signature pour l'entreprise (lien et clé gardés sur cet appareil le temps de récupérer la signature) */
const cleLienAtt = k => 'attsig_' + (S.user && S.user.id) + '_' + k;
// Gardé 30 jours après l'expiration : une signature faite à temps peut être récupérée plus tard (le serveur dit si le lien est perdu).
function lireLienAtt(cle) { try { const x = JSON.parse(localStorage.getItem(cle) || 'null'); return x && new Date(x.expire).getTime() + 30 * 864e5 > Date.now() ? x : null; } catch { return null; } }
const lienAtt = k => lireLienAtt(cleLienAtt(k));
const hrefSms = (tel, texte) => `sms:${(tel || '').replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(texte)}`;
const hrefMail = (mail, prenom, texte) => `mailto:${encodeURIComponent(mail || '').replace('%40', '@')}?subject=${encodeURIComponent('Attestation de stage de ' + prenom + ' à compléter et à signer')}&body=${encodeURIComponent(texte.replace(/\n/g, '\r\n\r\n'))}`;
function verifierContactAtt(tel, mail, parMail) {
  if (tel && !/^[\d\s+.()-]{8,20}$/.test(tel)) throw new Error('Numéro de téléphone invalide.');
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new Error('Adresse e-mail invalide.');
  if (parMail && !mail) throw new Error('Indique l’adresse e-mail du tuteur.');
}
function memoriserLienAtt(k, x) { try { if (x) localStorage.setItem(cleLienAtt(k), JSON.stringify(x)); else localStorage.removeItem(cleLienAtt(k)); } catch { /* stockage indisponible */ } }
const texteSmsAtt = x => `Bonjour, voici l’attestation de stage de ${S.el.profil.prenom} (lycée Raymond Queneau, Yvetot) à vérifier et à signer avant le ${fmtDT(x.expire)}. Merci !\n${urlLienTuteur(x)}`;
function blocLienAtt(k) {
  const x = lienAtt(k);
  if (!x) return `<p class="petit">Le dernier jour, envoie un lien par SMS ou par e-mail à ton tuteur : sur son téléphone ou son ordinateur, l’entreprise vérifie l’attestation, indique le nombre de jours effectués, signe avec le doigt et peut ajouter la photo de son tampon. L’attestation signée revient ici et chez ton professeur.</p>
    <div class="deux"><label>Téléphone portable du tuteur <span class="doux petit">(n’est pas enregistré)</span><input id="att_tel" type="tel" placeholder="06 12 34 56 78"></label>
      <label>E-mail du tuteur <span class="doux petit">(n’est pas enregistré)</span><input id="att_mail" type="email" placeholder="tuteur@entreprise.fr"></label>
      <label>Le lien expire dans<select id="att_duree"><option value="24">24 heures</option><option value="48" selected>48 heures</option><option value="72">72 heures</option><option value="168">7 jours</option></select></label></div>
    <div class="actions"><button type="button" class="btn" data-a="attLienCreer" data-m="sms" data-p="${esc(k)}">📱 Envoyer par SMS</button><button type="button" class="btn" data-a="attLienCreer" data-m="mail" data-p="${esc(k)}">✉️ Envoyer par e-mail</button></div>`;
  return `<div class="lien-tuteur" id="attSigAttente" data-p="${esc(k)}"><p>⏳ <b>En attente de la signature de l’entreprise</b> · lien valable jusqu’au ${fmtDT(x.expire)}</p>
    <div class="actions"><a class="btn sec" href="${esc(hrefSms(x.tel, texteSmsAtt(x)))}">📱 SMS</a><a class="btn sec" href="${esc(hrefMail(x.mail, S.el.profil.prenom, texteSmsAtt(x)))}">✉️ E-mail</a>
      <button type="button" class="btn sec" data-a="attLienCopier" data-p="${esc(k)}">📋 Copier le lien</button><button type="button" class="btn" data-a="attLienVerifier" data-p="${esc(k)}">🔄 Vérifier si c’est signé</button>
      <button type="button" class="lien petit" style="display:inline" data-a="attLienAnnuler" data-p="${esc(k)}">Annuler le lien</button></div>
    <p class="doux petit">La page vérifie toute seule toutes les 20 secondes.</p></div>`;
}
A.attApercu = async el => {
  const k = el.dataset.p, id = lireIdentiteAtt();
  ouvrirPdf(await fabriquerPdfAttestation(Object.assign(attDonnees(S.el, k), { eleve: id, etab: etabAtt() })), `Attestation de stage ${S.el.profil.prenom}.pdf`);
};
A.attLienCreer = async el => {
  const k = el.dataset.p, d = S.el, id = lireIdentiteAtt(), tel = val('att_tel'), mail = val('att_mail').trim(), heures = +val('att_duree') || 48, parMail = el.dataset.m === 'mail';
  if (!id.nom) throw new Error('Indique ton nom de famille : il est écrit sur l’attestation.');
  verifierContactAtt(tel, mail, parMail);
  toast('Préparation du lien…');
  const cle = CONV.nouvelleCle(), att = attDonnees(d, k), dem = demandeDePeriode(d, k);
  const chiffre = await CONV.chiffrer({ att, ident: id, etab: etabAtt(), eleve: `${id.prenom} ${id.nom.toUpperCase()}`.trim(), classe: id.classe, entreprise: att.entreprise }, cle);
  const r = await api('POST', '/api/protosig/creer', { chiffre, heures, entrepriseId: (dem && dem.entrepriseId) || undefined });
  const x = { id: r.id, cle, expire: r.expire, tel, mail, ident: id };
  memoriserLienAtt(k, x); journal(`Attestation de stage envoyée à l’entreprise pour signature (${att.entreprise || 'entreprise'})`); render();
  location.href = parMail ? hrefMail(mail, d.profil.prenom, texteSmsAtt(x)) : hrefSms(tel, texteSmsAtt(x));
};
A.attLienCopier = async el => {
  const x = lienAtt(el.dataset.p); if (!x) return;
  try { await navigator.clipboard.writeText(urlLienTuteur(x)); toast('Lien copié : colle-le dans un SMS ou un e-mail au tuteur'); } catch { prompt('Copie ce lien :', urlLienTuteur(x)); }
};
A.attLienAnnuler = async el => {
  const k = el.dataset.p, x = lienAtt(k); if (!x || !confirm('Annuler ce lien ? L’entreprise ne pourra plus signer avec.')) return;
  try { await api('POST', '/api/protosig/supprimer', { id: x.id }); } catch { /* déjà expiré */ }
  memoriserLienAtt(k, null); render(); toast('Lien annulé');
};
// Signature reçue : l'attestation signée est fabriquée sur cet appareil (avec le nom de l'élève) puis déposée pour le professeur.
async function verifierLienAtt(k, silencieux) {
  const x = lienAtt(k); if (!x) return;
  let r;
  try { r = await api('POST', '/api/protosig/etat', { id: x.id }); }
  catch (e) { if (/expir|introuvable/i.test(e.message)) { memoriserLienAtt(k, null); render(); } if (!silencieux) throw e; return; }
  if (!r.signe) { if (!silencieux) toast('Pas encore signé.'); return; }
  const s = await CONV.dechiffrer(r.sig, x.cle), donnees = Object.assign(attDonnees(S.el, k), s.att || {});
  const pdf = new Uint8Array(await fabriquerPdfAttestation(Object.assign({}, donnees, { eleve: x.ident || identiteAtt(S.el), etab: etabAtt(), sig: { img: s.img, cachet: s.cachet, nom: s.nom, fonction: s.fonction, date: s.date } })));
  S.el.attestation = Object.assign(DEF.attestation(), await api('POST', '/api/fichier/deposer', { type: 'attestation', periode: k, pdf: enBase64(pdf) }));
  const per = S.el.attestation.periodes = S.el.attestation.periodes || {};
  per[k] = Object.assign(per[k] || {}, { donnees: s.att || {}, signature: { nom: s.nom, fonction: s.fonction, date: s.date, mode: 'lien' } });
  await sauver('attestation');
  try { await api('POST', '/api/protosig/supprimer', { id: x.id }); } catch { /* */ }
  memoriserLienAtt(k, null); journal('Attestation de stage complétée et signée à distance par l’entreprise'); render();
  toast('✅ L’entreprise a signé : ton attestation est transmise à ton professeur');
}
A.attLienVerifier = el => verifierLienAtt(el.dataset.p, false);
setInterval(() => { const z = document.getElementById('attSigAttente'); if (z && !document.hidden) verifierLienAtt(z.dataset.p, true).catch(() => {}); }, 20000);

/* Attestation signée sur papier : une photo est mise en page dans un PDF (A4) avant l'envoi. */
async function imageVersPdf(fichier) {
  const url = URL.createObjectURL(fichier), img = new Image();
  try { await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error('Image illisible : reprends la photo.')); img.src = url; }); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  const r = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  const L = await chargerPdfLib(), doc = await L.PDFDocument.create(), jpg = await doc.embedJpg(await (await fetch(c.toDataURL('image/jpeg', 0.82))).arrayBuffer());
  const [W, H] = jpg.width > jpg.height ? [841.89, 595.28] : [595.28, 841.89], s = Math.min((W - 40) / jpg.width, (H - 40) / jpg.height);
  doc.addPage([W, H]).drawImage(jpg, { x: (W - jpg.width * s) / 2, y: (H - jpg.height * s) / 2, width: jpg.width * s, height: jpg.height * s });
  return new Uint8Array(await doc.save());
}
C.deposerAttestation = async el => {
  const f = el.files[0], k = el.dataset.p; el.value = '';
  if (!f) return;
  toast('Préparation du document…');
  const o = /^image\//.test(f.type) ? await imageVersPdf(f) : new Uint8Array(await f.arrayBuffer());
  if (String.fromCharCode(...o.subarray(0, 5)) !== '%PDF-') throw new Error('Choisis une photo ou un fichier PDF.');
  if (o.length > MAX_PDF) throw new Error(`Fichier trop lourd (${tailleLisible(o.length)}) : 4 Mo maximum.`);
  toast('Envoi de l’attestation…');
  S.el.attestation = Object.assign(DEF.attestation(), await api('POST', '/api/fichier/deposer', { type: 'attestation', periode: k, pdf: enBase64(o) }));
  journal('Attestation de stage signée déposée (papier)'); render(); toast('Attestation déposée : ton professeur est prévenu');
};

/* ---------- Professeur : attestation de chaque période (correction, consultation, validation) ---------- */
const zoneAtt = k => [...document.querySelectorAll('.att-prof')].find(z => z.dataset.k === k);
async function mutAttestation(eleveId, k, fn) {
  const cle = `eleve/${eleveId}/attestation`, doc = Object.assign(DEF.attestation(), (await getDoc(cle)) || {});
  doc.periodes = doc.periodes || {}; doc.periodes[k] = doc.periodes[k] || {}; fn(doc.periodes[k]);
  await putDoc(cle, doc); return doc;
}
function dosAttestation(e) {
  const d = e.d, ps = periodesEleve(d);
  if (!ps.length) return '<p class="doux">Les dates de stage de la classe ne sont pas encore fixées.</p>';
  return `<p class="doux">Une attestation par période (modèle Annexe 3), pré-remplie par l’application. Corrigez-la si besoin <b>avant</b> l’envoi du lien à l’entreprise, par l’élève ou par vous : l’entreprise la vérifie, la complète et la signe. Le nom de famille et la date de naissance de l’élève ne sont pas enregistrés sur le serveur : ils sont ajoutés sur l’appareil qui envoie le lien.</p>`
    + ps.map(p => {
      const k = cleP(p), a = attP(d, k), at = attDonnees(d, k), sg = a.signature;
      return `<div class="att-prof" data-k="${esc(k)}"><h3>📅 ${esc(p.label || 'Stage')} <span class="petit doux">${fmt(p.debut)} → ${fmt(p.fin)}</span></h3>
        <p>${a.fichierLe ? `✅ Signée${sg ? ` par <b>${esc(sg.nom)}</b>${sg.fonction ? ` (${esc(sg.fonction)})` : ''} le ${fmtDT(sg.date)}` : ` (document déposé le ${fmtDT(a.fichierLe)})`}
          <button class="btn mini" data-a="voirAttProf" data-p="${esc(k)}">👁️ Voir l’attestation signée</button>` : '⬜ Pas encore signée.'}</p>${ligneJoursProf(d, k)}
        <details ${a.fichierLe ? '' : 'open'}><summary><b>Informations de l’attestation</b>${a.majProf ? ` <span class="petit doux">(corrigées par ${esc(a.majProf.par)} le ${fmtDT(a.majProf.date)})</span>` : ''}</summary>
          <div class="deux">${[...CHAMPS_ATT_ENT, ...CHAMPS_ATT_PERIODE].map(([c, l, type]) => `<label>${esc(l)}<input class="att_c" data-champ="${c}" ${type === 'date' ? 'type="date"' : type === 'number' ? 'type="number" min="0"' : ''} value="${esc(at[c] || '')}"></label>`).join('')}</div>
          <div class="actions"><button class="btn mini" data-a="attSauverProf" data-p="${esc(k)}">Enregistrer les informations</button><button class="btn mini sec" data-a="attApercuProf" data-p="${esc(k)}">👁️ Aperçu</button></div></details>
        ${blocLienAttProf(e, k, !!a.fichierLe)}
        ${blocCorrection(a)}
        <label>Commentaire pour l’élève<textarea class="att_com" rows="2">${esc(a.correction ? a.correction.commentaire : '')}</textarea></label>
        <label><input type="checkbox" class="att_valide" ${a.valide ? 'checked' : ''}>Attestation vérifiée et validée</label>
        <button class="btn mini" data-a="attValiderProf" data-p="${esc(k)}">Enregistrer</button></div>`;
    }).join('');
}
A.attSauverProf = async el => {
  const e = eleveOuvert(), k = el.dataset.p, z = zoneAtt(k), def = attDefaut(e.d, k);
  // Seules les valeurs différentes du pré-remplissage sont gardées : le reste suit les données de l'application.
  const v = Object.fromEntries([...z.querySelectorAll('.att_c')].map(i => [i.dataset.champ, i.value.trim()]).filter(([c, x]) => x !== (def[c] || '')));
  e.d.attestation = await mutAttestation(e.id, k, pa => { pa.donnees = v; pa.majProf = { par: nomComplet(S.user), date: maintenant() }; });
  render(); toast('Attestation mise à jour');
};
A.attApercuProf = async el => {
  const e = eleveOuvert(), k = el.dataset.p;
  ouvrirPdf(await fabriquerPdfAttestation(Object.assign(attDonnees(e.d, k), { eleve: { prenom: e.d.profil.prenom, nom: e.d.profil.nom, classe: (classeEleve(e.d) || {}).nom || '' }, etab: etabAtt() })), `Attestation ${nomEleve(e)}.pdf`);
};
A.attValiderProf = async el => {
  const e = eleveOuvert(), k = el.dataset.p, z = zoneAtt(k);
  e.d.attestation = await mutAttestation(e.id, k, pa => { pa.correction = { par: nomComplet(S.user), date: maintenant(), commentaire: z.querySelector('.att_com').value.trim() }; pa.valide = z.querySelector('.att_valide').checked; pa.aRelire = false; });
  render(); toast('Enregistré');
};
A.voirAttProf = el => { const e = eleveOuvert(); return ouvrirVisionneuse({ eleveId: e.id, type: 'attestation', periode: el.dataset.p, prof: false, titre: `Attestation de stage de ${nomEleve(e)}` }); };

/* ---------- Professeur : lien de l'attestation envoyé au tuteur, par SMS ou e-mail ----------
 * Même lien chiffré que celui de l'élève. La clé n'est que dans le lien : le message part donc du téléphone ou de la
 * messagerie du professeur, jamais du serveur. Lien, clé et identité de l'élève restent sur cet appareil jusqu'à la signature. */
const prefixeAttProf = () => `attprof_${S.user && S.user.id}_`;
const cleLienAttProf = (id, k) => `${prefixeAttProf()}${id}_${k}`;
const lienAttProf = (id, k) => lireLienAtt(cleLienAttProf(id, k));
function memoriserLienAttProf(id, k, x) { try { if (x) localStorage.setItem(cleLienAttProf(id, k), JSON.stringify(x)); else localStorage.removeItem(cleLienAttProf(id, k)); } catch { throw new Error('Cet appareil ne peut pas garder le lien (navigation privée ?) : utilisez un autre navigateur.'); } }
const texteAttProf = (e, x) => `Bonjour, voici l’attestation de stage de ${e.d.profil.prenom} (lycée Raymond Queneau, Yvetot) à compléter et à signer avant le ${fmtDT(x.expire)}. Merci ! ${nomComplet(S.user)}\n${urlLienTuteur(x)}`;
function blocLienAttProf(e, k, signee) {
  const x = lienAttProf(e.id, k);
  if (x) return `<div class="lien-tuteur attprof-attente" data-e="${e.id}" data-p="${esc(k)}"><p>⏳ <b>En attente de la signature de l’entreprise</b> · lien valable jusqu’au ${fmtDT(x.expire)}</p>
    <div class="actions"><a class="btn mini sec" href="${esc(hrefSms(x.tel, texteAttProf(e, x)))}">📱 SMS</a><a class="btn mini sec" href="${esc(hrefMail(x.mail, e.d.profil.prenom, texteAttProf(e, x)))}">✉️ E-mail</a>
      <button class="btn mini sec" data-a="attProfCopier" data-p="${esc(k)}">📋 Copier le message</button><button class="btn mini" data-a="attProfVerifier" data-p="${esc(k)}">🔄 Vérifier si c’est signé</button>
      <button class="lien petit" style="display:inline" data-a="attProfAnnuler" data-p="${esc(k)}">Annuler le lien</button></div>
    <p class="doux petit">Si aucun message ne s’ouvre, copiez-le et collez-le dans votre messagerie. L’attestation signée est récupérée <b>sur cet appareil</b> : rouvrez l’application ici après la signature.</p></div>`;
  const n = ((demandeDePeriode(e.d, k) || {}).protocole || {}).ent || {}, nom = (S.perso && S.perso.nomsComplets && S.perso.nomsComplets[e.id]) || '';
  return `<details class="petit attprof-envoi"><summary><b>📨 Envoyer l’attestation à compléter au tuteur</b> (SMS ou e-mail)</summary>
    <p>Le tuteur ouvre le lien, vérifie l’attestation, indique les jours effectués, puis signe et ajoute le tampon. Enregistrez d’abord vos corrections ci-dessus.${signee ? ' <b>Cette attestation est déjà signée : la nouvelle la remplacera.</b>' : ''}</p>
    <div class="deux"><label>Nom de famille de l’élève <span class="doux">(gardé sur cet appareil)</span><input class="ap_nom" value="${esc(nom)}" autocomplete="off"></label>
      <label>Date de naissance <span class="doux">(gardée sur cet appareil ; vide : à écrire à la main)</span><input class="ap_naissance" type="date"></label>
      <label>Portable du tuteur<input class="ap_tel" type="tel" value="${esc(n.telTuteur || '')}" placeholder="06 12 34 56 78"></label>
      <label>E-mail du tuteur<input class="ap_mail" type="email" value="${esc(n.mailTuteur || '')}" placeholder="tuteur@entreprise.fr"></label>
      <label>Le lien expire dans<select class="ap_duree"><option value="48">48 heures</option><option value="72">72 heures</option><option value="168" selected>7 jours</option></select></label></div>
    <div class="actions"><button class="btn mini" data-a="attProfCreer" data-m="sms" data-p="${esc(k)}">📱 Envoyer par SMS</button><button class="btn mini" data-a="attProfCreer" data-m="mail" data-p="${esc(k)}">✉️ Envoyer par e-mail</button></div></details>`;
}
A.attProfCreer = async el => {
  const e = eleveOuvert(), k = el.dataset.p, z = zoneAtt(k), v = c => z.querySelector('.ap_' + c).value.trim(), parMail = el.dataset.m === 'mail';
  const ident = { prenom: e.d.profil.prenom, nom: v('nom'), naissance: v('naissance'), classe: (classeEleve(e.d) || {}).nom || '' }, tel = v('tel'), mail = v('mail');
  if (!ident.nom) throw new Error('Indiquez le nom de famille de l’élève : il est écrit sur l’attestation.');
  verifierContactAtt(tel, mail, parMail);
  if (attP(e.d, k).fichierLe && !confirm('Cette attestation est déjà signée. En demander une nouvelle ? Elle remplacera l’actuelle une fois signée.')) return;
  toast('Préparation du lien…');
  const cle = CONV.nouvelleCle(), att = attDonnees(e.d, k), dem = demandeDePeriode(e.d, k);
  const chiffre = await CONV.chiffrer({ att, ident, etab: etabAtt(), eleve: `${ident.prenom} ${ident.nom.toUpperCase()}`.trim(), classe: ident.classe, entreprise: att.entreprise, prof: nomComplet(S.user) }, cle);
  const r = await api('POST', '/api/protosig/creer', { chiffre, heures: +v('duree') || 168, eleveId: e.id, entrepriseId: (dem && dem.entrepriseId) || undefined });
  const x = { id: r.id, cle, expire: r.expire, tel, mail, ident };
  memoriserLienAttProf(e.id, k, x); render();
  location.href = parMail ? hrefMail(mail, e.d.profil.prenom, texteAttProf(e, x)) : hrefSms(tel, texteAttProf(e, x));
};
A.attProfCopier = async el => { const e = eleveOuvert(), x = lienAttProf(e.id, el.dataset.p); if (!x) return; try { await navigator.clipboard.writeText(texteAttProf(e, x)); toast('Message copié'); } catch { prompt('Copiez ce lien :', urlLienTuteur(x)); } };
A.attProfAnnuler = async el => {
  const e = eleveOuvert(), k = el.dataset.p, x = lienAttProf(e.id, k); if (!x || !confirm('Annuler ce lien ? Le tuteur ne pourra plus signer avec.')) return;
  try { await api('POST', '/api/protosig/supprimer', { id: x.id }); } catch { /* déjà expiré */ }
  memoriserLienAttProf(e.id, k, null); render(); toast('Lien annulé');
};
const attProfEnCours = new Set();   // évite deux récupérations en même temps
async function verifierLienAttProf(eleveId, k, silencieux) {
  const x = lienAttProf(eleveId, k), c = cleLienAttProf(eleveId, k), e = S.eleves.find(y => y.id === eleveId);
  if (!x || !e || attProfEnCours.has(c)) return;
  attProfEnCours.add(c);
  try {
    let r;
    try { r = await api('POST', '/api/protosig/etat', { id: x.id }); }
    catch (er) { if (/expir|introuvable/i.test(er.message)) { memoriserLienAttProf(eleveId, k, null); if (!silencieux) render(); } if (!silencieux) throw er; return; }
    if (!r.signe) { if (!silencieux) toast('Le tuteur n’a pas encore signé.'); return; }
    const s = await CONV.dechiffrer(r.sig, x.cle), donnees = Object.assign(attDonnees(e.d, k), s.att || {});
    const pdf = new Uint8Array(await fabriquerPdfAttestation(Object.assign({}, donnees, { eleve: x.ident, etab: etabAtt(), sig: { img: s.img, cachet: s.cachet, nom: s.nom, fonction: s.fonction, date: s.date } })));
    await api('POST', '/api/fichier/deposer', { type: 'attestation', eleveId, periode: k, pdf: enBase64(pdf) });
    e.d.attestation = await mutAttestation(eleveId, k, pa => { pa.donnees = s.att || {}; pa.signature = { nom: s.nom, fonction: s.fonction, date: s.date, mode: 'lien' }; });
    memoriserLienAttProf(eleveId, k, null);
    try { await api('POST', '/api/protosig/supprimer', { id: x.id }); } catch { /* purgé plus tard */ }
    // Pas de réaffichage si le professeur est en train de saisir ailleurs.
    if (!silencieux || document.querySelector('.attprof-attente')) render();
    toast(`✅ Attestation signée reçue : ${nomEleve(e)}`);
  } finally { attProfEnCours.delete(c); }
}
A.attProfVerifier = el => verifierLienAttProf(eleveOuvert().id, el.dataset.p, false);
setInterval(() => { if (document.hidden) return; for (const z of document.querySelectorAll('.attprof-attente')) verifierLienAttProf(z.dataset.e, z.dataset.p, true).catch(() => {}); }, 30000);
// Les autres liens en attente sur cet appareil : peu après l'ouverture, puis toutes les 10 minutes.
async function verifierTousLiensAttProf() {
  if (document.hidden || !S.user || !(S.eleves || []).length) return;
  const pre = prefixeAttProf();
  for (const c of Object.keys(localStorage).filter(c => c.startsWith(pre))) { const m = /^([a-f0-9]{12})_(.+)$/.exec(c.slice(pre.length)); if (m) await verifierLienAttProf(m[1], m[2], true).catch(() => {}); }
}
setTimeout(verifierTousLiensAttProf, 30000); setInterval(verifierTousLiensAttProf, 600000);

/* ---------- Croisement : jours déclarés par l'entreprise / jours complétés dans le journal de bord ----------
 * Seuls les jours dont l'activité est déclarée dans le journal de bord (journée complète) peuvent être indemnisés. */
function controleJours(d, k) {
  const p = periodesEleve(d).find(x => cleP(x) === k); if (!p) return null;
  const at = attDonnees(d, k), a = attP(d, k), debut = at.debut || p.debut, fin = at.fin || p.fin || p.debut;
  const bord = Object.keys((d.bord && d.bord.jours) || {}).filter(j => j >= debut && j <= fin);
  const complets = bord.filter(j => etatJour(d, j) === 'complet').length, declares = parseInt(at.jours, 10);
  // Premier jour travaillé de la période sans activité complète dans le journal
  const js = ((demandeDePeriode(d, k) || {}).protocole || {}).jours, avecJours = js && Object.values(js).some(Boolean);
  let aCompleter = '';
  for (let x = new Date(debut + 'T12:00:00'); isoJour(x) <= fin && isoJour(x) <= today(); x.setDate(x.getDate() + 1)) {
    const travaille = avecJours ? !!js[JOURS_SEM[x.getDay()]] : x.getDay() >= 1 && x.getDay() <= 5;
    if (travaille && !['complet', 'absent'].includes(etatJour(d, isoJour(x)))) { aCompleter = isoJour(x); break; }
  }
  // Dérogation du professeur (dans la partie « prof » du dossier : l'élève ne peut pas la modifier)
  const derog = ((d.prof && d.prof.indemnisation) || {})[k] || null, manque = !isNaN(declares) && complets < declares ? declares - complets : 0;
  const auto = isNaN(declares) ? null : Math.min(complets, declares);
  return { label: p.label || 'Stage', complets, declares: isNaN(declares) ? null : declares, parEntreprise: !!a.fichierLe && !!a.signature,
    signe: !!a.fichierLe, fini: fin < today(), manque, aCompleter, derog, auto, indemnises: derog ? derog.n : auto };
}
function alerteJoursPeriode(d, k, titre) {
  const c = controleJours(d, k);
  if (c && c.derog) {
    if (c.declares != null && c.derog.n >= c.declares) return '';
    return `<div class="alerte ${c.derog.n < (c.declares || 0) ? 'attention' : 'info'}" role="status">📓 <b>${titre ? esc(c.label) + ' : ' : ''}ton professeur a retenu ${c.derog.n} jour(s) indemnisé(s)</b>${c.declares != null ? ` sur ${c.declares} jour(s) déclaré(s) par l’entreprise` : ''}.${c.derog.motif ? ` Motif : « ${esc(c.derog.motif)} ».` : ''}</div>`;
  }
  if (!c || !c.manque || !(c.signe || c.fini)) return '';
  const qui = c.parEntreprise ? `L’entreprise a déclaré <b>${c.declares} jour(s)</b> effectué(s)` : `L’attestation compte <b>${c.declares} jour(s)</b> de stage`;
  return `<div class="alerte alerte2" role="alert">📓 <b>${titre ? esc(c.label) + ' : ' : ''}ton journal de bord ne contient que ${c.complets} jour(s) complété(s).</b>
    ${qui}. Les jours où aucune activité n’est déclarée dans le journal de bord <b>ne peuvent pas être indemnisés</b> : complète les ${c.manque} jour(s) manquant(s).
    ${c.aCompleter ? `<button class="btn mini" data-a="bordAllerJour" data-j="${c.aCompleter}">Compléter le ${esc(jourCourt(c.aCompleter))}</button>` : ''}</div>`;
}
const alertesJoursBord = d => periodesEleve(d).map(p => alerteJoursPeriode(d, cleP(p), periodesEleve(d).length > 1)).join('');
A.bordAllerJour = el => { S.bordJour = el.dataset.j; S.vue = 'bord'; render(); window.scrollTo(0, 0); };
// Professeur : rappel du croisement dans l'onglet « Attestation »
function ligneJoursProf(d, k) {
  const c = controleJours(d, k); if (!c || c.declares == null) return '';
  return `<div class="indemn"><b>💶 Jours indemnisés : ${c.indemnises}</b> ${c.derog ? `<span class="badge" style="background:#7c3aed">dérogation</span> <span class="petit doux">fixée par ${esc(c.derog.par)} le ${fmtDT(c.derog.date)}${c.derog.motif ? ` · « ${esc(c.derog.motif)} »` : ''} · calcul automatique : ${c.auto}</span>` : '<span class="petit doux">(calcul automatique : jours déclarés, limités aux jours complétés dans le journal de bord)</span>'}
    <div class="indemn-form"><label class="petit">Déroger : jours indemnisés retenus<input type="number" min="0" max="366" class="ind_n" value="${c.derog ? c.derog.n : ''}" placeholder="${c.auto}"></label>
      <label class="petit">Motif<input class="ind_motif" value="${esc(c.derog ? c.derog.motif || '' : '')}" placeholder="ex. journal rempli sur papier, panne de téléphone…"></label>
      <button class="btn mini" data-a="indemnFixer" data-p="${esc(k)}">Enregistrer la dérogation</button>${c.derog ? `<button class="btn mini sec" data-a="indemnAuto" data-p="${esc(k)}">Revenir au calcul automatique</button>` : ''}</div></div>
  <p class="petit" style="color:${c.manque && (c.signe || c.fini) && !c.derog ? '#b45309' : 'inherit'}">📓 Journal de bord : <b>${c.complets}</b> jour(s) complété(s) pour <b>${c.declares}</b> jour(s) ${c.parEntreprise ? 'déclarés par l’entreprise' : 'prévus'}${c.manque && (c.signe || c.fini) && !c.derog ? ` · ⚠️ ${c.manque} jour(s) sans activité déclarée, non indemnisables` : c.derog && c.manque ? ' · dérogation appliquée' : c.manque ? '' : ' ✅'}</p>`;
}

// Professeur : dérogation au nombre de jours indemnisés (gardée dans la partie « prof », non modifiable par l'élève)
A.indemnFixer = async el => {
  const e = eleveOuvert(), k = el.dataset.p, z = zoneAtt(k), n = z.querySelector('.ind_n').value.trim(), motif = z.querySelector('.ind_motif').value.trim();
  if (!/^\d{1,3}$/.test(n)) throw new Error('Indiquez un nombre de jours indemnisés.');
  if (!motif) throw new Error('Indiquez le motif de la dérogation : il est montré à l’élève.');
  await mutProf(e.id, p => { p.indemnisation = p.indemnisation || {}; p.indemnisation[k] = { n: +n, motif, par: nomComplet(S.user), parId: S.user.id, date: maintenant() }; });
  render(); toast('Dérogation enregistrée');
};
A.indemnAuto = async el => {
  const e = eleveOuvert(), k = el.dataset.p;
  await mutProf(e.id, p => { if (p.indemnisation) delete p.indemnisation[k]; });
  render(); toast('Calcul automatique rétabli');
};
