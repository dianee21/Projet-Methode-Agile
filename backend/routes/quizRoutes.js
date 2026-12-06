const express = require('express');
const { requireAuth } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');
const { getMesQuiz, publierQuiz, retirerPublicationQuiz, modifierQuiz, supprimerQuiz, verrouillerQuiz, deverrouillerQuiz, getResultatsQuiz } = require('../controllers/quizController');

const router = express.Router();
router.get('/', requireAuth, getMesQuiz);   // afficher les quiz de l'enseignant connecté
router.get('/:quizId/resultats', requireAuth, requireRole('enseignant'), getResultatsQuiz);
router.patch('/:quizId/publier', requireAuth, requireRole('enseignant'), publierQuiz);   // publier un quiz (bouton Publier)

router.put('/:quizId', requireAuth, requireRole('enseignant'), modifierQuiz);         // modifier un quiz (bouton Modifier)
router.patch('/:quizId/verrouiller', requireAuth, requireRole('enseignant'), verrouillerQuiz);      // page Modifier ouverte : caché aux étudiants
router.patch('/:quizId/deverrouiller', requireAuth, requireRole('enseignant'), deverrouillerQuiz);  // page Modifier quittée sans enregistrer
router.patch('/:quizId/depublier', requireAuth, requireRole('enseignant'), retirerPublicationQuiz);

router.delete('/:quizId', requireAuth, requireRole('enseignant'), supprimerQuiz);      // supprimer un quiz (bouton Supprimer)

module.exports = router;