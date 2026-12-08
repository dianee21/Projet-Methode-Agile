'use strict';
// Information temporaire enregistrée dans cet onglet, pas dans MySQL.
const texte = sessionStorage.getItem('confirmationQuiz');
sessionStorage.removeItem('confirmationQuiz');
const titre = document.getElementById('titreConfirmation');

// Tableau : Question | Votre réponse | Point (textContent seulement, jamais de HTML)
function creerTableauDetails(lignes) {
    const tableau = document.createElement('table');
    tableau.className = 'table-resultats';
    tableau.style.marginTop = '16px';

    const entete = tableau.createTHead().insertRow();
    for (const texteEntete of ['Question', 'Votre réponse', 'Point']) {
        const cellule = document.createElement('th');
        cellule.scope = 'col';
        cellule.textContent = texteEntete;
        entete.appendChild(cellule);
    }

    const corps = tableau.createTBody();
    for (const ligne of lignes) {
        const rangee = corps.insertRow();
        rangee.insertCell().textContent = `Q${ligne.numero}. ${ligne.enonce}`;
        rangee.insertCell().textContent = ligne.reponse;
        const point = rangee.insertCell();
        point.textContent = `Q${ligne.numero} = ${ligne.point}`;
        point.style.whiteSpace = 'nowrap';
    }
    return tableau;
}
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

            // Détail des points obtenus par question (Q1 = 1, Q2 = 0...)
            if (Array.isArray(data.details) && data.details.length > 0) {
                resultat.after(creerTableauDetails(data.details));
            }
        } 
    } catch (error) {
        titre.textContent = 'Confirmation indisponible';
        details.textContent = 'Les informations de confirmation sont invalides.';
    }
}
