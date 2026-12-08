
const pool = require('../config/db');

// Enregistrer les réponses d'un étudiant à un quiz
async function enregistrerSoumission(etudiantId, quizId, reponses) {
    const connexion = await pool.getConnection();

    try {
        await connexion.beginTransaction();

        // Récupérer les questions et les choix du quiz
        const [choix] = await connexion.execute(
            `SELECT q.id AS question_id, r.id AS reponse_id, r.est_correcte
             FROM questions q
             LEFT JOIN reponses r ON r.question_id = q.id
             WHERE q.quiz_id = ?`,
            [quizId]
        );

        const questions = new Map();

        for (const choixPossible of choix) {
            if (!questions.has(choixPossible.question_id)) {
                questions.set(choixPossible.question_id, new Map());
            }

            if (choixPossible.reponse_id !== null) {
                questions.get(choixPossible.question_id)
                    .set(choixPossible.reponse_id, choixPossible.est_correcte === 1);
            }
        }

        // Vérifier qu'il y a une réponse valide par question
        if (questions.size === 0 || reponses.length !== questions.size) {
            const erreur = new Error('Toutes les questions doivent avoir une réponse.');
            erreur.status = 400;
            throw erreur;
        }

        const questionsRepondues = new Set();
        let score = 0;

        for (const reponse of reponses) {
            if (!reponse ||
                !Number.isSafeInteger(reponse.questionId) ||
                !Number.isSafeInteger(reponse.reponseId) ||
                questionsRepondues.has(reponse.questionId) ||
                !questions.get(reponse.questionId)?.has(reponse.reponseId)) {
                const erreur = new Error('Réponse invalide.');
                erreur.status = 400;
                throw erreur;
            }

            questionsRepondues.add(reponse.questionId);
            
            const estCorrecte = questions.get(reponse.questionId).get(reponse.reponseId);
            if (estCorrecte){
                score += 1;
            }
        }

        const totalQuestions = questions.size;
        const pourcentage = (score / totalQuestions) * 100;

        // Créer la soumission
        const [resultat] = await connexion.execute(
            `INSERT INTO soumissions (etudiant_id, quiz_id, score, total_questions)
             VALUES (?, ?, ?, ?)`,
            [etudiantId, quizId, score, totalQuestions]
        );

        const soumissionId = resultat.insertId;

        // Enregistrer chaque réponse choisie
        for (const reponse of reponses) {
            await connexion.execute(
                `INSERT INTO reponses_etudiants
                 (soumission_id, question_id, reponse_id)
                 VALUES (?, ?, ?)`,
                [soumissionId, reponse.questionId, reponse.reponseId]
            );
        }

        await connexion.commit();
        return { soumissionId, score, total: totalQuestions, pourcentage };

    } catch (error) {
        await connexion.rollback();

        // Une seule tentative : la base refuse une 2e soumission (UNIQUE etudiant_id + quiz_id)
        if (error.code === 'ER_DUP_ENTRY') {
            const erreur = new Error('Vous avez déjà soumis ce quiz.');
            erreur.status = 409;
            throw erreur;
        }
        throw error;
    } finally {
        connexion.release();
    }
}

// Vérifier si l'étudiant a déjà soumis ce quiz (une seule tentative)
async function aDejaSoumis(etudiantId, quizId) {
    const [lignes] = await pool.execute(
        'SELECT 1 FROM soumissions WHERE etudiant_id = ? AND quiz_id = ? LIMIT 1',
        [etudiantId, quizId]
    );
    return lignes.length > 0;
}

async function listerResultatsQuiz(quizId, enseignantId) {
    const [lignes] = await pool.execute(
        `SELECT s.id AS soumission_id, u.nom_utilisateur, u.prenom, u.nom, s.score, s.total_questions
        FROM soumissions s
        JOIN users u ON u.id = s.etudiant_id
        JOIN quiz q ON q.id = s.quiz_id
        WHERE s.quiz_id = ? AND q.enseignant_id = ?
        ORDER BY u.nom, u.prenom, u.nom_utilisateur`,
        [quizId, enseignantId]
    );
return lignes;
}

// Détail par question (Q1 = 1, Q2 = 0...) : la réponse donnée et le point obtenu
function formaterDetails(lignes) {
    return lignes.map((ligne, index) => ({
        numero: index + 1,
        enonce: ligne.enonce,
        reponse: ligne.reponse,
        point: ligne.est_correcte === 1 ? 1 : 0
    }));
}

// Récupérer le détail d'une soumission, dans l'ordre des questions du quiz
async function detailSoumission(soumissionId) {
    const [lignes] = await pool.execute(
        `SELECT q.enonce, r.texte AS reponse, r.est_correcte
         FROM reponses_etudiants re
         JOIN questions q ON q.id = re.question_id
         JOIN reponses r ON r.id = re.reponse_id
         WHERE re.soumission_id = ?
         ORDER BY q.id`,
        [soumissionId]
    );
    return formaterDetails(lignes);
}

// Récupérer les réponses de tous les étudiants d'un quiz (page résultats de l'enseignant)
async function listerReponsesQuiz(quizId, enseignantId) {
    const [lignes] = await pool.execute(
        `SELECT re.soumission_id, q.enonce, r.texte AS reponse, r.est_correcte
         FROM reponses_etudiants re
         JOIN soumissions s ON s.id = re.soumission_id
         JOIN quiz qz ON qz.id = s.quiz_id
         JOIN questions q ON q.id = re.question_id
         JOIN reponses r ON r.id = re.reponse_id
         WHERE s.quiz_id = ? AND qz.enseignant_id = ?
         ORDER BY re.soumission_id, q.id`,
        [quizId, enseignantId]
    );

    // Regrouper par soumission : { soumissionId: [Q1, Q2...] }
    const parSoumission = new Map();
    for (const ligne of lignes) {
        if (!parSoumission.has(ligne.soumission_id)) {
            parSoumission.set(ligne.soumission_id, []);
        }
        parSoumission.get(ligne.soumission_id).push(ligne);
    }
    for (const [soumissionId, lignesSoumission] of parSoumission) {
        parSoumission.set(soumissionId, formaterDetails(lignesSoumission));
    }
    return parSoumission;
}

module.exports = { enregistrerSoumission, aDejaSoumis, listerResultatsQuiz, detailSoumission, listerReponsesQuiz };
