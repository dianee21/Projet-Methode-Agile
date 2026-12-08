const { findQuizzesByEnseignant, publishQuiz, unpublishQuiz, updateQuiz, deleteQuiz, lockQuiz, unlockQuiz, findQuizById } = require('../models/quizModel');
const { validateQuestion } = require('../validators/questionValidator');
const { listerResultatsQuiz, listerReponsesQuiz } = require('../models/soumissionModel');

// récupérer la liste des quiz de l'enseignant connecté
async function getMesQuiz(req, res, next) {
    try {
        const enseignantId = req.session.userId;    // id du prof connecté
        const quiz = await findQuizzesByEnseignant(enseignantId);

        return res.status(200).json({quiz});
    } catch (error) {
        next(error);
    }
}

// publier un quiz de l'enseignant connecté (brouillon -> publié)
async function publierQuiz(req, res, next) {
    try {
        const quizId = Number(req.params.quizId);   // id du quiz dans l'adresse
        if (!Number.isInteger(quizId) || quizId < 1) {
            return res.status(400).json({ message: 'Identifiant du quiz invalide.' });
        }
        const publie = await publishQuiz(quizId, req.session.userId);
        if (!publie) {
            return res.status(400).json({
                message: 'Impossible de publier ce quiz (introuvable, déjà publié ou sans question).'
            });
        }
        return res.status(200).json({ message: 'Quiz publié.' });
    } catch (error) {
        next(error);
    }
}

// Retirer la publication d'un quiz de l'enseignant connecté
async function retirerPublicationQuiz(req, res, next) {
    try {
        const quizId = lireQuizId(req);

        if (quizId === null) {
            return res.status(400).json({
                message: 'Identifiant du quiz invalide.'
            });
        }

        const retire = await unpublishQuiz(quizId, req.session.userId);

        if (!retire) {
            return res.status(400).json({
                message: 'Impossible de retirer la publication de ce quiz.'
            });
        }

        return res.status(200).json({
            message: 'Publication retirée avec succès.'
        });

    } catch (error) {
        next(error);
    }
}

// lire l'identifiant du quiz dans l'adresse (null si invalide)
function lireQuizId(req) {
    const quizId = Number(req.params.quizId);
    return Number.isInteger(quizId) && quizId > 0 ? quizId : null;
}

// modifier un quiz de l'enseignant connecté : titre, description et (si envoyées) toutes les questions (bouton Modifier)
async function modifierQuiz(req, res, next) {
    try {
        const quizId = lireQuizId(req);
        if (quizId === null) {
            return res.status(400).json({ message: 'Identifiant du quiz invalide.' });
        }

        const { titre, description, questions } = req.body || {};

        if (typeof titre !== 'string' || !titre.trim() || titre.trim().length > 150) {
            return res.status(400).json({ message: 'Le titre est obligatoire (150 caractères maximum).' });
        }
        if (description != null && typeof description !== 'string') {
            return res.status(400).json({ message: 'La description doit être du texte.' });
        }

        // Si les questions sont envoyées : il en faut au moins une et chacune doit être valide
        let questionsPropres;
        if (questions !== undefined) {
            if (!Array.isArray(questions) || questions.length === 0) {
                return res.status(400).json({ message: 'Le quiz doit contenir au moins une question.' });
            }
            for (const question of questions) {
                const resultat = validateQuestion(question);
                if (!resultat.valid) {
                    return res.status(400).json({ message: 'Une question est invalide.', errors: resultat.errors });
                }
            }
            questionsPropres = questions.map(q => ({
                enonce: q.enonce.trim(),
                type: q.type,
                reponses: q.reponses.map(r => ({ texte: r.texte.trim(), est_correcte: r.est_correcte }))
            }));
        }

        const modifie = await updateQuiz(quizId, req.session.userId, titre.trim(), description?.trim() || null, questionsPropres);
        if (!modifie) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        return res.status(200).json({ message: 'Quiz modifié.' });
    } catch (error) {
        next(error);
    }
}

// supprimer un quiz de l'enseignant connecté (bouton Supprimer)
async function supprimerQuiz(req, res, next) {
    try {
        const quizId = lireQuizId(req);
        if (quizId === null) {
            return res.status(400).json({ message: 'Identifiant du quiz invalide.' });
        }

        const supprime = await deleteQuiz(quizId, req.session.userId);
        if (!supprime) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        return res.status(200).json({ message: 'Quiz supprimé.' });
    } catch (error) {
        next(error);
    }
}

// cacher un quiz aux étudiants pendant que l'enseignant le modifie (page Modifier ouverte)
async function verrouillerQuiz(req, res, next) {
    try {
        const quizId = lireQuizId(req);
        if (quizId === null) {
            return res.status(400).json({ message: 'Identifiant du quiz invalide.' });
        }

        const verrouille = await lockQuiz(quizId, req.session.userId);
        if (!verrouille) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        return res.status(200).json({ message: 'Quiz en modification.' });
    } catch (error) {
        next(error);
    }
}

// rendre un quiz aux étudiants quand l'enseignant quitte la page Modifier sans enregistrer
async function deverrouillerQuiz(req, res, next) {
    try {
        const quizId = lireQuizId(req);
        if (quizId === null) {
            return res.status(400).json({ message: 'Identifiant du quiz invalide.' });
        }

        const deverrouille = await unlockQuiz(quizId, req.session.userId);
        if (!deverrouille) {
            return res.status(404).json({ message: 'Quiz introuvable.' });
        }
        return res.status(200).json({ message: 'Quiz disponible.' });
    } catch (error) {
        next(error);
    }
}

async function getResultatsQuiz(req, res, next) {
    const quizId = lireQuizId(req);

    if (quizId === null) {
        return res.status(400).json({ message : 'Identifiant du quiz invalide. '})
    }

    try {
        const enseignantId = req.session.userId;
        const quiz = await findQuizById(quizId, enseignantId);

        if (!quiz) {
            return res.status(404).json({ message: 'Quiz introuvable. '});
        }

        const lignes = await listerResultatsQuiz(quizId, enseignantId);
        // Détail des réponses de chaque étudiant (Q1 = 1, Q2 = 0...)
        const reponsesParSoumission = await listerReponsesQuiz(quizId, enseignantId);
        const resultats = lignes
            .filter(ligne => ligne.score !== null && ligne.total_questions > 0)
            .map(ligne => ({
                ...ligne,
                pourcentage: (ligne.score / ligne.total_questions) * 100,
                details: reponsesParSoumission.get(ligne.soumission_id) || []
            }));

        const moyenne = resultats.length > 0
            ? resultats.reduce((somme, ligne) => somme + ligne.pourcentage, 0) / resultats.length
            : null;

            return res.json({ titre: quiz.titre, resultats, moyenne});
    } catch (erreur) {
        return next(erreur);
    }
    
}

module.exports = { getMesQuiz, publierQuiz, retirerPublicationQuiz, modifierQuiz, supprimerQuiz, verrouillerQuiz, deverrouillerQuiz, getResultatsQuiz };