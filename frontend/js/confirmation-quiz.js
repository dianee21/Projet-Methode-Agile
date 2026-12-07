'use strict';
// Information temporaire enregistrée dans cet onglet, pas dans MySQL.
const texte = sessionStorage.getItem('confirmationQuiz');
sessionStorage.removeItem('confirmationQuiz');
const titre = document.getElementById('titreConfirmation');
const details = document.getElementById('detailsConfirmation');

if (!texte) {
    titre.textContent = 'Aucune confirmation disponible';
    details.textContent = 'Terminez un quiz depuis la page étudiante pour voir la confirmation.';
} else {
    try {
        const data = JSON.parse(texte);
        if (typeof data.titre !== 'string' || !Number.isInteger(data.nombreQuestions) || data.nombreQuestions < 1) {
            throw new Error('Confirmation invalide');
        }
        const mot = data.nombreQuestions === 1 ? 'question' : 'questions';
        titre.textContent = 'Bravo, quiz terminé !';
        details.textContent = 'Vous avez répondu à ' + data.nombreQuestions + ' ' + mot + ' du quiz « ' + data.titre + ' ».';
        
        if (Number.isInteger(data.score) && Number.isInteger(data.total)
        && data.total > 0 && Number.isFinite(data.pourcentage)) {
            const resultat = document.createElement('p');
            const pourcentage = Number(data.pourcentage.toFixed(2));
        
            resultat.textContent = `Votre score : ${data.score} / ${data.total} (${pourcentage} %)`;
            details.after(resultat);
        } 
    } catch (error) {
        titre.textContent = 'Confirmation indisponible';
        details.textContent = 'Les informations de confirmation sont invalides.';
    }
}
