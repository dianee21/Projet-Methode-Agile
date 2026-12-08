// Sprint 4 : teste les différents scénarios du score (100 %, 0 %, 50 %, 75 %), une seule tentative,
// le détail par question (Q1 = 1, Q2 = 0...) côté étudiant et côté enseignant,
// la page résultats de l'enseignant (moyenne, réussite >= 60 %), puis delete
// Utilise des comptes temporaires : ne touche pas aux vrais étudiants ni aux quiz de la démo
// Exécution : node scripts/test-scenarios-sprint4.js
const pool = require('../config/db');
const quizModel = require('../models/quizModel');
const soumissionModel = require('../models/soumissionModel');
const { getResultatsQuiz } = require('../controllers/quizController');

let reussis = 0;
let echoues = 0;
function verifier(nom, ok) {
  if (ok) { reussis++; console.log('✔', nom); } else { echoues++; console.log('✖', nom); }
}

// Renvoie le code de l'erreur (400, 409...) ou null si ça a marché
async function codeErreur(action) {
  try { await action(); return null; } catch (err) { return err.status || err.code || 'erreur'; }
}

// Appelle la route GET /api/quiz/:quizId/resultats sans démarrer le serveur
async function voirResultats(quizId, enseignantId) {
  const req = { params: { quizId: String(quizId) }, session: { userId: enseignantId } };
  const res = {
    statut: 200,
    status(code) { this.statut = code; return this; },
    json(donnees) { this.donnees = donnees; return this; },
  };
  await getResultatsQuiz(req, res, (err) => { throw err; });
  return res;
}

// Comptes temporaires (supprimés à la fin)
const PREFIXE = 'test_scenario_';
const ETUDIANTS = ['tout_bon', 'tout_faux', 'moitie', 'trois_sur_quatre'];

(async () => {
  let quizId = null;
  try {
    // 0. La base doit avoir les colonnes du score (sinon la soumission plante)
    const [colonnes] = await pool.query("SHOW COLUMNS FROM soumissions WHERE Field IN ('score', 'total_questions')");
    if (colonnes.length < 2) {
      throw new Error("Colonnes score manquantes. Exécuter une fois dans phpMyAdmin : ALTER TABLE soumissions ADD COLUMN score INT UNSIGNED NULL AFTER date_soumission, ADD COLUMN total_questions INT UNSIGNED NULL AFTER score;");
    }

    const [[farid]] = await pool.query("SELECT id FROM users WHERE nom_utilisateur = 'Farid' AND role = 'enseignant'");
    if (!farid) throw new Error("Le compte enseignant Farid n'existe pas (lancez le seed).");

    // Nettoyer un test précédent qui aurait planté
    await pool.query('DELETE FROM users WHERE LEFT(nom_utilisateur, ?) = ?', [PREFIXE.length, PREFIXE]);

    // 1. Créer 4 étudiants et 1 autre enseignant temporaires (ils ne peuvent pas se connecter)
    const ids = {};
    for (const nom of [...ETUDIANTS, 'autre_prof']) {
      const [resultat] = await pool.query(
        "INSERT INTO users (nom_utilisateur, mot_de_passe, role) VALUES (?, 'aucun', ?)",
        [PREFIXE + nom, nom === 'autre_prof' ? 'enseignant' : 'etudiant']
      );
      ids[nom] = resultat.insertId;
    }

    // 2. Farid publie un quiz de 4 questions (une seule bonne réponse par question)
    quizId = await quizModel.createQuiz(farid.id, 'Quiz test scénarios Sprint 4', null);
    await quizModel.addQuestion(quizId, "L'approche Agile est une approche basée sur la prédiction.", 'vrai_faux', [
      { texte: 'Faux', est_correcte: true }, { texte: 'Vrai', est_correcte: false },
    ]);
    await quizModel.addQuestion(quizId, 'En quelle année a été écrit le Manifeste Agile ?', 'qcm', [
      { texte: '2000', est_correcte: false }, { texte: '2001', est_correcte: true }, { texte: '2005', est_correcte: false },
    ]);
    await quizModel.addQuestion(quizId, 'Un sprint produit des fonctionnalités entièrement fonctionnelles.', 'vrai_faux', [
      { texte: 'Vrai', est_correcte: true }, { texte: 'Faux', est_correcte: false },
    ]);
    await quizModel.addQuestion(quizId, 'Qui écrit tout le code en Scrum ?', 'qcm', [
      { texte: 'Le Scrum Master', est_correcte: false }, { texte: "L'équipe de développement", est_correcte: true },
      { texte: 'Le Product Owner', est_correcte: false },
    ]);
    await quizModel.publishQuiz(quizId, farid.id);

    // Bonnes et mauvaises réponses (l'étudiant ne reçoit jamais est_correcte : on choisit par le texte)
    const questions = await quizModel.findQuestionsForStudent(quizId);
    const BONNES = ['Faux', '2001', 'Vrai', "L'équipe de développement"];
    const choisir = (nbBonnes) => questions.map((q, i) => ({
      questionId: q.id,
      reponseId: q.reponses.find((r) => (i < nbBonnes ? r.texte === BONNES[i] : r.texte !== BONNES[i])).id,
    }));

    // 3. Les scores : tout bon, tout faux, la moitié, 3 sur 4
    const attendus = { tout_bon: [4, 100], tout_faux: [0, 0], moitie: [2, 50], trois_sur_quatre: [3, 75] };
    for (const [nom, [score, pourcentage]] of Object.entries(attendus)) {
      const resultat = await soumissionModel.enregistrerSoumission(ids[nom], quizId, choisir(score));
      verifier(`${nom} : ${score} / 4 (${pourcentage} %)`,
        resultat.score === score && resultat.total === 4 && resultat.pourcentage === pourcentage);
      const [[ligne]] = await pool.query(
        'SELECT score, total_questions FROM soumissions WHERE etudiant_id = ? AND quiz_id = ?', [ids[nom], quizId]);
      verifier(`${nom} : le score est enregistré dans la base`, ligne.score === score && ligne.total_questions === 4);
    }

    // 4. Détail par question côté étudiant : moitie = Q1 = 1, Q2 = 1, Q3 = 0, Q4 = 0
    const [[soumissionMoitie]] = await pool.query(
      'SELECT id FROM soumissions WHERE etudiant_id = ? AND quiz_id = ?', [ids.moitie, quizId]);
    const detail = await soumissionModel.detailSoumission(soumissionMoitie.id);
    verifier('étudiant : le détail a les 4 questions dans l\'ordre', detail.map((d) => d.numero).join() === '1,2,3,4'
      && detail[0].enonce === questions[0].enonce);
    verifier('étudiant : Q1 = 1, Q2 = 1, Q3 = 0, Q4 = 0', detail.map((d) => d.point).join() === '1,1,0,0');
    verifier('étudiant : le détail montre la réponse donnée', detail[0].reponse === 'Faux' && detail[2].reponse !== BONNES[2]);

    // 5. Une seule tentative : l'étudiant à 0 % ne peut pas refaire le quiz pour avoir 100 %
    verifier('une 2e tentative est refusée (409)', (await codeErreur(() =>
      soumissionModel.enregistrerSoumission(ids.tout_faux, quizId, choisir(4)))) === 409);
    const [[apres]] = await pool.query(
      'SELECT score FROM soumissions WHERE etudiant_id = ? AND quiz_id = ?', [ids.tout_faux, quizId]);
    verifier('le score de la 1re tentative ne change pas', apres.score === 0);

    // 6. Page résultats de Farid : 4 étudiants, moyenne (100 + 0 + 50 + 75) / 4 = 56,25 %
    const page = await voirResultats(quizId, farid.id);
    const { resultats, moyenne } = page.donnees;
    verifier('Farid voit les résultats de son quiz', page.statut === 200);
    verifier('les 4 étudiants sont dans les résultats', resultats.length === 4);
    verifier('la moyenne de la classe est 56,25 %', moyenne === 56.25);
    // Même filtre que la page resultats-quiz.js
    const reussites = resultats.filter((r) => r.pourcentage >= 60).map((r) => r.nom_utilisateur).sort();
    verifier('réussite (60 % ou plus) : seulement tout_bon et trois_sur_quatre',
      reussites.join() === [PREFIXE + 'tout_bon', PREFIXE + 'trois_sur_quatre'].sort().join());
    // Détail des réponses de chaque étudiant
    const parNom = Object.fromEntries(resultats.map((r) => [r.nom_utilisateur, r]));
    verifier('enseignant : chaque étudiant a le détail de ses 4 réponses', resultats.every((r) => r.details.length === 4));
    verifier('enseignant : trois_sur_quatre = Q1 = 1, Q2 = 1, Q3 = 1, Q4 = 0',
      parNom[PREFIXE + 'trois_sur_quatre'].details.map((d) => d.point).join() === '1,1,1,0');
    verifier('enseignant : tout_faux = Q1 = 0, Q2 = 0, Q3 = 0, Q4 = 0',
      parNom[PREFIXE + 'tout_faux'].details.map((d) => d.point).join() === '0,0,0,0');

    // 7. Sécurité de la page résultats
    verifier("un autre enseignant ne voit pas les résultats (404)", (await voirResultats(quizId, ids.autre_prof)).statut === 404);
    verifier('un identifiant de quiz invalide est refusé (400)', (await voirResultats('abc', farid.id)).statut === 400);

    // 8. Supprimer le quiz supprime aussi les tentatives et les réponses (ON DELETE CASCADE)
    await pool.query('DELETE FROM quiz WHERE id = ?', [quizId]);
    const [[{ nb }]] = await pool.query('SELECT COUNT(*) AS nb FROM soumissions WHERE quiz_id = ?', [quizId]);
    verifier('supprimer le quiz supprime ses résultats', nb === 0);
    quizId = null;
  } catch (err) {
    echoues++;
    console.log('✖ erreur :', err.message);
  } finally {
    // Nettoyer (les tentatives et réponses partent avec : ON DELETE CASCADE)
    try {
      if (quizId) await pool.query('DELETE FROM quiz WHERE id = ?', [quizId]);
      await pool.query('DELETE FROM users WHERE LEFT(nom_utilisateur, ?) = ?', [PREFIXE.length, PREFIXE]);
    } catch (err) {
      console.log('✖ nettoyage impossible :', err.message);
    }
    console.log(`\n${reussis} réussi(s), ${echoues} échoué(s)`);
    process.exitCode = echoues > 0 ? 1 : 0;
    await pool.end();
  }
})();
