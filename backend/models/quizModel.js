// Requêtes SQL sur les quiz, les questions et les réponses
const pool = require('../config/db');

// crée un quiz pour un enseignant, renvoie l'id du nouveau quiz
async function createQuiz(enseignantId, titre, description) {
  const [result] = await pool.execute(
    'INSERT INTO quiz (enseignant_id, titre, description) VALUES (?, ?, ?)',
    [enseignantId, titre, description || null]
  );
  return result.insertId;
}
// Trouve un quiz seulement s'il appartient à cet enseignant (sinon null), avec son statut
async function findQuizById(quizId, enseignantId) {
  const [rows] = await pool.execute(
        'SELECT id, titre, description, statut, date_creation FROM quiz WHERE id = ? AND enseignant_id = ? LIMIT 1',
    [quizId, enseignantId]
  );
  return rows[0] || null;
}

// récupère tous les quiz appartenant à un enseignant, avec leur statut
async function findQuizzesByEnseignant(enseignantId) {
  const [rows] = await pool.execute(
        'SELECT id, titre, description, statut, date_creation FROM quiz WHERE enseignant_id = ? ORDER BY date_creation DESC, id DESC',
    [enseignantId]
  );
  return rows;
}

// US04 : vérifie qu'il y a exactement une bonne réponse
function verifierBonneReponse(reponses) {
  const nbCorrectes = reponses.filter((r) => r.est_correcte).length;
  if (nbCorrectes !== 1) throw new Error('Il faut choisir exactement une bonne réponse.');
}

const MAX_REPONSES = 5;

// Vérifie les réponses avant d'enregistrer : 2 à 5 réponses, Vrai/Faux = 2, une seule bonne
function verifierReponses(type, reponses) {
  if (!Array.isArray(reponses)) throw new Error('Les réponses sont obligatoires.');
  if (type === 'vrai_faux' && reponses.length !== 2) throw new Error('Une question Vrai/Faux a exactement 2 réponses.');
  if (reponses.length < 2 || reponses.length > MAX_REPONSES) throw new Error(`Il faut entre 2 et ${MAX_REPONSES} réponses.`);
  verifierBonneReponse(reponses);
}

// US03 + US04 : ajoute une question et ses réponses d'un seul coup.
// Transaction : si une réponse plante, rien n'est enregistré (pas de question à moitié).
async function addQuestion(quizId, enonce, type, reponses) {
  verifierReponses(type, reponses);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute(
      'INSERT INTO questions (quiz_id, enonce, type) VALUES (?, ?, ?)',
      [quizId, enonce, type]
    );
    for (const r of reponses) {
      await conn.execute(
        'INSERT INTO reponses (question_id, texte, est_correcte) VALUES (?, ?, ?)',
        [result.insertId, r.texte, r.est_correcte ? 1 : 0]
      );
    }
    await conn.commit();
    return result.insertId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// Affiche les questions d'un quiz avec leurs réponses (pour l'aperçu à droite)
async function findQuestionsByQuiz(quizId) {
  const [rows] = await pool.execute(
    `SELECT qu.id AS question_id, qu.enonce, qu.type, r.id AS reponse_id, r.texte, r.est_correcte
     FROM questions qu
     LEFT JOIN reponses r ON r.question_id = qu.id
     WHERE qu.quiz_id = ?
     ORDER BY qu.id, r.id`,
    [quizId]
  );

  // On regroupe les lignes : une question avec la liste de ses réponses
  const questions = [];
  const parId = new Map();
  for (const row of rows) {
    if (!parId.has(row.question_id)) {
      const q = { id: row.question_id, enonce: row.enonce, type: row.type, reponses: [] };
      parId.set(row.question_id, q);
      questions.push(q);
    }
    if (row.reponse_id) {
      parId.get(row.question_id).reponses.push({
        id: row.reponse_id,
        texte: row.texte,
        est_correcte: row.est_correcte === 1,
      });
    }
  }
  return questions;
}


// publie un quiz (brouillon -> publié)
// Refusé si le quiz n'est pas à cet enseignant, s'il est déjà publié ou s'il n'a aucune question
async function publishQuiz(quizId, enseignantId) {
  const [result] = await pool.execute(
    `UPDATE quiz SET statut = 'publie'
     WHERE id = ? AND enseignant_id = ? AND statut = 'brouillon'
       AND EXISTS (SELECT 1 FROM questions WHERE questions.quiz_id = quiz.id)`,
    [quizId, enseignantId]
  );
  return result.affectedRows === 1;
}

 // Retirer la publication d'un quiz (publié -> brouillon)
async function unpublishQuiz(quizId, enseignantId) {
  const [result] = await pool.execute(
    `UPDATE quiz
     SET statut = 'brouillon', en_modification_depuis = NULL
     WHERE id = ? AND enseignant_id = ? AND statut = 'publie'`,
    [quizId, enseignantId]
  );

  return result.affectedRows === 1;
}

async function updateQuiz(quizId, enseignantId, titre, description, questions) {
  if (!questions) {
    const [result] = await pool.execute(
      'UPDATE quiz SET titre = ?, description = ?, en_modification_depuis = NULL WHERE id = ? AND enseignant_id = ?',
      [titre, description || null, quizId, enseignantId]
    );
    return result.affectedRows === 1;
  }

  for (const q of questions) verifierReponses(q.type, q.reponses);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.execute(
      'UPDATE quiz SET titre = ?, description = ?, en_modification_depuis = NULL WHERE id = ? AND enseignant_id = ?',
      [titre, description || null, quizId, enseignantId]
    );
    if (result.affectedRows !== 1) {
      await conn.rollback();
      return false;
    }

    // On supprime les anciennes questions (leurs réponses partent aussi : ON DELETE CASCADE)
    await conn.execute('DELETE FROM questions WHERE quiz_id = ?', [quizId]);

    // On enregistre les nouvelles questions avec leurs réponses
    for (const q of questions) {
      const [question] = await conn.execute(
        'INSERT INTO questions (quiz_id, enonce, type) VALUES (?, ?, ?)',
        [quizId, q.enonce, q.type]
      );
      for (const r of q.reponses) {
        await conn.execute(
          'INSERT INTO reponses (question_id, texte, est_correcte) VALUES (?, ?, ?)',
          [question.insertId, r.texte, r.est_correcte ? 1 : 0]
        );
      }
    }

    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// Sprint 3 (correction) : un quiz est disponible pour l'étudiant s'il est publié ET pas en modification.
// Si l'enseignant ferme la page sans enregistrer, le quiz redevient disponible après 30 minutes.
const DISPONIBLE_ETUDIANT = `q.statut = 'publie'
       AND (q.en_modification_depuis IS NULL OR q.en_modification_depuis < NOW() - INTERVAL 30 MINUTE)`;

// Sprint 3 (correction) : l'enseignant ouvre « Modifier » -> le quiz est caché aux étudiants
async function lockQuiz(quizId, enseignantId) {
  const [result] = await pool.execute(
    'UPDATE quiz SET en_modification_depuis = NOW() WHERE id = ? AND enseignant_id = ?',
    [quizId, enseignantId]
  );
  return result.affectedRows === 1;
}

// Sprint 3 (correction) : l'enseignant quitte « Modifier » sans enregistrer -> le quiz redevient disponible
// (s'il enregistre, updateQuiz le rend disponible aussi)
async function unlockQuiz(quizId, enseignantId) {
  const [result] = await pool.execute(
    'UPDATE quiz SET en_modification_depuis = NULL WHERE id = ? AND enseignant_id = ?',
    [quizId, enseignantId]
  );
  return result.affectedRows === 1;
}

// Sprint 3 : les étudiants voient seulement les quiz publiés (jamais les brouillons)
async function findPublishedQuizzes(etudiantId) {
  const [rows] = await pool.execute(
    `SELECT q.id, q.titre, q.description, u.prenom AS enseignant
     FROM quiz q
     JOIN users u ON u.id = q.enseignant_id
     WHERE ${DISPONIBLE_ETUDIANT}
       AND NOT EXISTS (
         SELECT 1 FROM soumissions s
         WHERE s.quiz_id = q.id AND s.etudiant_id = ?
       )
     ORDER BY q.date_creation DESC, q.id DESC`,
    [etudiantId]
  );
  return rows;
}

// Sprint 3 : un étudiant ouvre un quiz -> null s'il n'est pas publié (accès bloqué)
async function findPublishedQuiz(quizId) {
  const [rows] = await pool.execute(
    `SELECT q.id, q.titre, q.description FROM quiz q WHERE q.id = ? AND ${DISPONIBLE_ETUDIANT} LIMIT 1`,
    [quizId]
  );
  return rows[0] || null;
}
// Sprint 3 : les questions pour l'étudiant, SANS la bonne réponse (est_correcte reste dans la base)
// Renvoie une liste vide si le quiz n'est pas publié
async function findQuestionsForStudent(quizId) {
  const [rows] = await pool.execute(
    `SELECT qu.id AS question_id, qu.enonce, qu.type, r.id AS reponse_id, r.texte
     FROM questions qu
     JOIN quiz q ON q.id = qu.quiz_id
     LEFT JOIN reponses r ON r.question_id = qu.id
     WHERE qu.quiz_id = ? AND ${DISPONIBLE_ETUDIANT}
     ORDER BY qu.id, r.id`,
    [quizId]
  );
  // On regroupe les lignes : une question avec la liste de ses réponses
  const questions = [];
  const parId = new Map();
  for (const row of rows) {
    if (!parId.has(row.question_id)) {
      const q = { id: row.question_id, enonce: row.enonce, type: row.type, reponses: [] };
      parId.set(row.question_id, q);
      questions.push(q);
    }
    if (row.reponse_id) {
      parId.get(row.question_id).reponses.push({ id: row.reponse_id, texte: row.texte });
    }
  }
  return questions;
}

// Supprimer un quiz de l'enseignant (les questions et réponses partent avec, grâce au CASCADE)
async function deleteQuiz(quizId, enseignantId) {
  const [result] = await pool.execute(
    'DELETE FROM quiz WHERE id = ? AND enseignant_id = ?',
    [quizId, enseignantId]
  );
  return result.affectedRows === 1;
}

// Déconnexion : rend disponibles tous les quiz que l'enseignant avait ouverts en modification
async function unlockAllQuizzes(enseignantId) {
  await pool.execute(
    'UPDATE quiz SET en_modification_depuis = NULL WHERE enseignant_id = ?',
    [enseignantId]
  );
}

module.exports = {
  createQuiz, findQuizById, findQuizzesByEnseignant, verifierBonneReponse, addQuestion, findQuestionsByQuiz,
    publishQuiz, unpublishQuiz, deleteQuiz, findPublishedQuizzes, findPublishedQuiz, findQuestionsForStudent, updateQuiz,
    lockQuiz, unlockQuiz, unlockAllQuizzes, MAX_REPONSES
};