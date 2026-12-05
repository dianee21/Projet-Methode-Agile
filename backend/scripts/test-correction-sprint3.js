// Sprint 3 (correction) : teste qu'un quiz déjà fait par un étudiant peut encore être modifié et supprimé,
// pis qu'un quiz en modification est caché aux étudiants, puis delete
// Exécution : node scripts/test-correction-sprint3.js
const pool = require('../config/db');
const quizModel = require('../models/quizModel');

// La liste des quiz cache ceux que l'étudiant a déjà soumis : 0 = un étudiant qui n'a rien soumis
const AUCUN_ETUDIANT = 0;
const soumissionModel = require('../models/soumissionModel');

let reussis = 0;
let echoues = 0;
function verifier(nom, ok) {
  if (ok) { reussis++; console.log('✔', nom); } else { echoues++; console.log('✖', nom); }
}

const VRAI_FAUX = [
  { texte: 'Vrai', est_correcte: false },
  { texte: 'Faux', est_correcte: true },
];

(async () => {
  let quizId = null;
  try {
    const [[farid]] = await pool.query("SELECT id FROM users WHERE nom_utilisateur = 'Farid'");
    const [[etudiant]] = await pool.query("SELECT id FROM users WHERE role = 'etudiant' LIMIT 1");

    // 1. Farid publie un quiz, un étudiant le fait
    quizId = await quizModel.createQuiz(farid.id, 'Quiz test correction Sprint 3', null);
    await quizModel.addQuestion(quizId, 'Le Scrum Master écrit tout le code.', 'vrai_faux', VRAI_FAUX);
    await quizModel.publishQuiz(quizId, farid.id);
    const [question] = await quizModel.findQuestionsForStudent(quizId);
    await soumissionModel.enregistrerSoumission(etudiant.id, quizId, [
      { questionId: question.id, reponseId: question.reponses[1].id },
    ]);
    const [[avant]] = await pool.query('SELECT COUNT(*) AS nb FROM soumissions WHERE quiz_id = ?', [quizId]);
    verifier("la soumission de l'étudiant est enregistrée", avant.nb === 1);

    // 2. Farid peut encore modifier le quiz
    const modifie = await quizModel.updateQuiz(quizId, farid.id, 'Quiz test correction Sprint 3 (modifié)', null, [
      { enonce: 'Un Sprint dure de 1 à 4 semaines.', type: 'vrai_faux', reponses: VRAI_FAUX },
    ]);
    verifier('Farid peut modifier un quiz déjà fait par un étudiant', modifie);

    // 3. Pendant que Farid est dans « Modifier », l'étudiant a pas accès au quiz
    await quizModel.lockQuiz(quizId, farid.id);
    verifier("en modification : le quiz n'est plus dans la liste de l'étudiant", !(await quizModel.findPublishedQuizzes(AUCUN_ETUDIANT)).some((q) => q.id === quizId));
    verifier("en modification : l'étudiant ne peut pas ouvrir le quiz", (await quizModel.findPublishedQuiz(quizId)) === null);
    verifier("en modification : l'étudiant ne reçoit aucune question", (await quizModel.findQuestionsForStudent(quizId)).length === 0);
    await pool.query('UPDATE quiz SET en_modification_depuis = NOW() - INTERVAL 31 MINUTE WHERE id = ?', [quizId]);
    verifier('page fermée sans enregistrer : le quiz revient après 30 minutes', (await quizModel.findPublishedQuiz(quizId)) !== null);
    await quizModel.lockQuiz(quizId, farid.id);
    await quizModel.unlockQuiz(quizId, farid.id);
    verifier('Farid quitte sans enregistrer : le quiz revient tout de suite', (await quizModel.findPublishedQuiz(quizId)) !== null);
    await quizModel.lockQuiz(quizId, farid.id);
    await quizModel.updateQuiz(quizId, farid.id, 'Quiz test correction Sprint 3 (modifié 2)', null);
    verifier('Farid enregistre : le quiz revient tout de suite', (await quizModel.findPublishedQuiz(quizId)) !== null);

    // 4. Farid peut encore supprimer le quiz, ses soumissions partent avec
    verifier('Farid peut supprimer un quiz déjà fait par un étudiant', await quizModel.deleteQuiz(quizId, farid.id));
    const [[apres]] = await pool.query('SELECT COUNT(*) AS nb FROM soumissions WHERE quiz_id = ?', [quizId]);
    verifier('les soumissions du quiz sont supprimées aussi', apres.nb === 0);
    quizId = null;
  } catch (err) {
    echoues++;
    console.log('✖ erreur :', err.message);
  } finally {
    if (quizId) await pool.query('DELETE FROM quiz WHERE id = ?', [quizId]);
    console.log(`\n${reussis} réussi(s), ${echoues} échoué(s)`);
    process.exitCode = echoues > 0 ? 1 : 0;
    await pool.end();
  }
})();