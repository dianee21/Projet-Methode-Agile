async function chargerResultats(){
    const quizId = new URLSearchParams(window.location.search).get('id');
    const message = document.getElementById('messageResultats');

    if (!quizId || !/^[1-9]\d*$/.test(quizId)) {
        message.textContent = 'Identifiant du quiz invalide. ';
        return;
    }

    try {
        const reponse = await fetch(`/api/quiz/${quizId}/resultats`);

        if (reponse.status === 401) {
            window.location.href = '/html/login.html';
            return;
        }

        const donnees = await reponse.json();

        if (!reponse.ok) {
            message.textContent = donnees.message || 'Impossible de charger les résultats. ';
            return;
        }

        document.getElementById('titreQuiz').textContent = `Résultats du quiz - ${donnees.titre}`;
        document.getElementById('moyenne').textContent = donnees.moyenne === null
            ? '-'
            : `${donnees.moyenne.toFixed(2)} %`;

        const liste = document.getElementById('listeResultats');
        const reussites = donnees.resultats.filter(resultat => resultat.pourcentage >= 60);

        if (donnees.resultats.length === 0) {
            message.textContent = "Aucun résultat n'est disponible pour ce quiz.";
        } else if (reussites.length === 0) {
            message.textContent = "Aucun étudiant n'a obtenu 60% ou plus."
        }

        const listeTous = document.getElementById('listeTousResultats');

        for (const resultat of reussites) {
            ajouterLigneResultat(liste, resultat);
        }

        for (const resultat of donnees.resultats) {
            ajouterLigneResultat(listeTous, resultat);
        }

        const detailReponses = document.getElementById('detailReponses');
        for (const resultat of donnees.resultats) {
            detailReponses.appendChild(creerDetailEtudiant(resultat));
        }

    } catch (erreur) {
        message.textContent = 'Impossible de charger les résultats. ';
        console.error(erreur);
    }
    
}

function ajouterLigneResultat(liste, resultat) {
    const nom = [resultat.prenom, resultat.nom].filter(Boolean).join(' ');
    const ligne = liste.insertRow();
    const total = resultat.total_questions ?? resultat.total;

    ligne.insertCell().textContent = nom || resultat.nom_utilisateur;
    ligne.insertCell().textContent = `${resultat.score} / ${total}`;
    ligne.insertCell().textContent = resultat.score;
    ligne.insertCell().textContent = total - resultat.score;
    ligne.insertCell().textContent = `${resultat.pourcentage.toFixed(2)} %`;
}

// Détail d'un étudiant : Question | Réponse donnée | Point (textContent seulement, jamais de HTML)
function creerDetailEtudiant(resultat) {
    const nom = [resultat.prenom, resultat.nom].filter(Boolean).join(' ') || resultat.nom_utilisateur;
    const details = Array.isArray(resultat.details) ? resultat.details : [];

    const bloc = document.createElement('details');
    const resume = document.createElement('summary');
    const points = details.map(ligne => `Q${ligne.numero} = ${ligne.point}`).join(', ');
    resume.textContent = `${nom} : ${resultat.score} / ${resultat.total_questions}` + (points ? ` (${points})` : '');
    bloc.appendChild(resume);

    const tableau = document.createElement('table');
    tableau.className = 'table-resultats';
    const entete = tableau.createTHead().insertRow();
    for (const texteEntete of ['Question', 'Réponse donnée', 'Point']) {
        const cellule = document.createElement('th');
        cellule.scope = 'col';
        cellule.textContent = texteEntete;
        entete.appendChild(cellule);
    }
    const corps = tableau.createTBody();
    for (const ligne of details) {
        const rangee = corps.insertRow();
        rangee.insertCell().textContent = `Q${ligne.numero}. ${ligne.enonce}`;
        rangee.insertCell().textContent = ligne.reponse;
        rangee.insertCell().textContent = ligne.point;
    }
    bloc.appendChild(tableau);
    return bloc;
}

chargerResultats();