const quizModel = require('../models/quizModel');
const soumissionModel = require('../models/soumissionModel');

// Je lis l'identifiant du quiz dans l'adresse et je refuse une valeur invalide.
function readQuizId(req, res) {
  const value = req.params.quizId;
  if (!/^[1-9]\d*$/.test(value) || Number(value) > 4294967295) {
    res.status(400).json({ message: 'Identifiant du quiz invalide.' });
    return null;
  }
  return Number(value);
}

// J'envoie à l'étudiant seulement les quiz publiés.
async function listerQuizPublies(req, res, next) {
  try {
    const quiz = await quizModel.findPublishedQuizzes(req.session.userId);
    return res.json({ quiz });
  } catch (error) {
    return next(error);
  }
}

// Je bloque l'accès si le quiz n'est pas publié (brouillon ou inexistant).
// J'envoie les questions sans les bonnes réponses.
async function voirQuizPublie(req, res, next) {
  const quizId = readQuizId(req, res);
  if (quizId === null) return;
  try {
    const quiz = await quizModel.findPublishedQuiz(quizId);
    if (!quiz) return res.status(404).json({ message: "Ce quiz n'est pas disponible." });
    // Je bloque le quiz si l'étudiant l'a déjà soumis (même après un rafraîchissement ou une reconnexion).
    if (await soumissionModel.aDejaSoumis(req.session.userId, quizId)) {
      return res.status(409).json({ message: 'Vous avez déjà soumis ce quiz.' });
    }
    const questions = await quizModel.findQuestionsForStudent(quizId);
    return res.json({ quiz, questions });
  } catch (error) {
    return next(error);
  }
}

async function soumettreQuiz(req, res, next) {
    const quizId = readQuizId(req, res);
    if (quizId === null) return;

    const reponses = req.body?.reponses;

    if (!Array.isArray(reponses)) {
        return res.status(400).json({
            message: 'Les réponses sont invalides.'
        });
    }

    try {
        // Vérifier que le quiz est publié
        const quiz = await quizModel.findPublishedQuiz(quizId);

        if (!quiz) {
            return res.status(404).json({
                message: "Ce quiz n'est pas disponible."
            });
        }

        // Une seule tentative : refuser si l'étudiant a déjà soumis ce quiz
        if (await soumissionModel.aDejaSoumis(req.session.userId, quizId)) {
            return res.status(409).json({
                message: 'Vous avez déjà soumis ce quiz.'
            });
        }

        // Enregistrer la soumission de l'étudiant connecté
        const resultat = await soumissionModel.enregistrerSoumission(
            req.session.userId,
            quizId,
            reponses
        );

        // Détail par question pour l'étudiant (Q1 = 1, Q2 = 0...)
        const details = await soumissionModel.detailSoumission(resultat.soumissionId);

        return res.status(201).json({
            message: 'Quiz soumis avec succès.',
            ...resultat,
            details
        });

    } catch (error) {
        // 400 = réponses invalides, 409 = quiz déjà soumis (une seule tentative)
        if (error.status === 400 || error.status === 409) {
            return res.status(error.status).json({ message: error.message });
        }

        return next(error);
    }
}

module.exports = { listerQuizPublies, voirQuizPublie, soumettreQuiz };