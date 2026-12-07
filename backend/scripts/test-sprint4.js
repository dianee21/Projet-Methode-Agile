// Sprint 4 : teste l'enregistrement des réponses et la règle « une seule tentative », puis delete
// Exécution : node scripts/test-sprint4.js
const pool = require('../config/db');
const quizModel = require('../models/quizModel');
const soumissionModel = require('../models/soumissionModel');

let reussis = 0;
let echoues = 0;
function verifier(nom, ok) {
  if (ok) { reussis++; console.log('✔', nom); } else { echoues++; console.log('✖', nom); }
}

// Renvoie le code de l'erreur (400, 409...) ou null si ça a marché
async function codeErreur(action) {
  try { await action(); return null; } catch (err) { return err.status || err.code || 'erreur'; }
}

(async () => {
  let quizId = null;
  try {
    const [[farid]] = await pool.query("SELECT id FROM users WHERE nom_utilisateur = 'Farid'");
    const etudiants = (await pool.query("SELECT id FROM users WHERE role = 'etudiant' ORDER BY id LIMIT 2"))[0];
    if (etudiants.length < 2) throw new Error('Il faut au moins 2 comptes étudiants (lancez le seed).');
    const [etudiant, autreEtudiant] = etudiants;

    // 1. Farid publie un quiz de 2 questions
    quizId = await quizModel.createQuiz(farid.id, 'Quiz test Sprint 4', null);
    await quizModel.addQuestion(quizId, "L'approche Agile est une approche basée sur la prédiction.", 'vrai_faux', [
      { texte: 'Faux', est_correcte: true },
      { texte: 'Vrai', est_correcte: false },
    ]);
    await quizModel.addQuestion(quizId, 'En quelle année a été écrit le Manifeste Agile ?', 'qcm', [
      { texte: '2000', est_correcte: false },
      { texte: '2001', est_correcte: true },
      { texte: '2005', est_correcte: false },
    ]);
    await quizModel.publishQuiz(quizId, farid.id);
    const [q1, q2] = await quizModel.findQuestionsForStudent(quizId);
    const choix = [
      { questionId: q1.id, reponseId: q1.reponses[0].id },
      { questionId: q2.id, reponseId: q2.reponses[2].id },
    ];

    // 2. Les réponses refusées (rien n'est enregistré)
    verifier('une question sans réponse est refusée', (await codeErreur(() =>
      soumissionModel.enregistrerSoumission(etudiant.id, quizId, [choix[0]]))) === 400);
    verifier("une réponse d'une autre question est refusée", (await codeErreur(() =>
      soumissionModel.enregistrerSoumission(etudiant.id, quizId, [choix[0], { questionId: q2.id, reponseId: q1.reponses[1].id }]))) === 400);
    verifier("l'étudiant n'a encore rien soumis", !(await soumissionModel.aDejaSoumis(etudiant.id, quizId)));

    // 3. L'étudiant soumet : la tentative et ses 2 réponses sont enregistrées
    const { soumissionId } = await soumissionModel.enregistrerSoumission(etudiant.id, quizId, choix);
    const [enregistrees] = await pool.query(
      'SELECT question_id, reponse_id FROM reponses_etudiants WHERE soumission_id = ? ORDER BY question_id',
      [soumissionId]
    );
    verifier('la tentative est enregistrée', Number.isInteger(soumissionId));
    verifier('les 2 réponses données sont enregistrées', enregistrees.length === 2
      && enregistrees[0].reponse_id === choix[0].reponseId && enregistrees[1].reponse_id === choix[1].reponseId);

    // 4. Une seule tentative
    verifier("l'étudiant a déjà soumis ce quiz", await soumissionModel.aDejaSoumis(etudiant.id, quizId));
    verifier('une 2e soumission est refusée (409)', (await codeErreur(() =>
      soumissionModel.enregistrerSoumission(etudiant.id, quizId, choix))) === 409);
    const [[{ nb }]] = await pool.query(
      'SELECT COUNT(*) AS nb FROM soumissions WHERE etudiant_id = ? AND quiz_id = ?', [etudiant.id, quizId]);
    verifier('il reste une seule tentative dans la base', nb === 1);
    const autreSoumission = await soumissionModel.enregistrerSoumission(
      autreEtudiant.id, quizId, choix
    );
    verifier('un autre étudiant peut encore soumettre', 
      Number.isInteger(autreSoumission.soumissionId));

    // 5. La base refuse 2 réponses à la même question dans une tentative
    verifier('la base refuse 2 réponses à la même question', (await codeErreur(() => pool.query(
      'INSERT INTO reponses_etudiants (soumission_id, question_id, reponse_id) VALUES (?, ?, ?)',
      [soumissionId, q1.id, q1.reponses[1].id]))) === 'ER_DUP_ENTRY');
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
