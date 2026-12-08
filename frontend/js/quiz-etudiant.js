const titreQuiz = document.getElementById('titreQuiz');
const descriptionQuiz = document.getElementById('descriptionQuiz');
const etatQuiz = document.getElementById('etatQuiz');
const formulaireQuiz = document.getElementById('formulaireQuiz');
const questionsQuiz = document.getElementById('questionsQuiz');

function creerCarteQuestion(question){
    const carte = document.createElement('div');
    carte.className = 'carte-question';

    const groupe = document.createElement('fieldset');
    const enonce = document.createElement('legend');
    enonce.textContent = question.enonce;
    groupe.appendChild(enonce);

    for (const reponse of question.reponses) {
        const choix = document.createElement('label');
        const bouton = document.createElement('input');

        bouton.type = 'radio';
        bouton.name = `question-${question.id}`;
        bouton.value = reponse.id;

        choix.append(bouton, document.createTextNode(reponse.texte));
        groupe.appendChild(choix);
    }

    carte.appendChild(groupe);
    return carte;
}

async function chargerQuiz() {
    const parametres = new URLSearchParams(window.location.search);
    const id = parametres.get('id');

    if (!id || !/^[1-9]\d*$/.test(id)) {
        etatQuiz.textContent = 'Identifiant du quiz invalide.';
        return;
    }

    try {
        const reponse = await fetch(`/api/etudiant/quiz/${id}`);

        if (reponse.status === 401 || reponse.status === 403){
            window.location.replace('/html/login.html');
            return;
        }

        if (reponse.status === 404) {
            etatQuiz.textContent = "Ce quiz est introuvable ou n'existe pas.";
            return;
        }

        // Une seule tentative : le quiz a déjà été soumis
        if (reponse.status === 409) {
            const data = await reponse.json();
            etatQuiz.textContent = data.message;
            return;
        }

        if (!reponse.ok) {
            throw new Error('Erreur lors du chargement du quiz.');
        }

        const {quiz, questions} = await reponse.json();

        titreQuiz.textContent = quiz.titre;
        descriptionQuiz.textContent = quiz.description || '';
        descriptionQuiz.hidden = !quiz.description;

        if (questions.length === 0) {
            etatQuiz.textContent = 'Ce quiz ne contient aucune question.';
            return;
        }

        for (const question of questions) {
            questionsQuiz.appendChild(creerCarteQuestion(question));
        }

        etatQuiz.textContent = '';
        formulaireQuiz.hidden = false;
    } catch (erreur) {
        console.error(erreur);
        etatQuiz.textContent = 'Impossible de charger le quiz pour le moment.';
    }

}

chargerQuiz();

// Étudiant confirme qu'il a terminé le quiz
function afficherConfirmationQuiz() {
    const fenetre = document.createElement('dialog');
    fenetre.classList.add('fenetre-confirmation');

    const question = document.createElement('h2');
    question.textContent = 'Voulez-vous terminer ce quiz ?';

    const nomQuiz = document.createElement('p');
    nomQuiz.classList.add('nom-quiz-fenetre');
    nomQuiz.textContent = `« ${titreQuiz.textContent} »`;

    const avertissement = document.createElement('p');
    avertissement.textContent = 'Vos réponses seront envoyées et enregistrées.';

    const actions = document.createElement('div');
    actions.classList.add('actions-fenetre');

    const boutonOui = document.createElement('button');
    boutonOui.type = 'button';
    boutonOui.classList.add('bouton-publier');
    boutonOui.textContent = 'Oui, terminer';

    boutonOui.addEventListener('click', async () => {
        boutonOui.disabled = true;

        const succes = await soumettreQuiz();

        if (succes) {
            fenetre.close();
        } else {
            boutonOui.disabled = false;
        }
    });

    const boutonNon = document.createElement('button');
    boutonNon.type = 'button';
    boutonNon.classList.add('bouton-annuler');
    boutonNon.textContent = 'Non';
    boutonNon.addEventListener('click', () => fenetre.close());

    actions.append(boutonOui, boutonNon);
    fenetre.append(question, nomQuiz, avertissement, actions);

    fenetre.addEventListener('close', () => fenetre.remove());

    document.body.appendChild(fenetre);
    fenetre.showModal();
}


 // Vérifier que l'étudiant a répondu à toutes les questions
document.getElementById('terminerQuiz').addEventListener('click', () => {
    const questionsManquantes = questionsSansReponse();

    if (questionsManquantes.length > 0) {
        etatQuiz.textContent = `Il reste ${questionsManquantes.length} question(s) sans reponse.`;
        questionsManquantes[0].scrollIntoView({
            behavior: 'smooth',
            block: 'center'
        });
        return;
    }

    etatQuiz.textContent = '';
    afficherConfirmationQuiz();
});



async function soumettreQuiz() {
    // Récupérer l'identifiant du quiz
    const id = new URLSearchParams(window.location.search).get('id');

    // Récupérer les réponses sélectionnées
    const reponses = [];

    document.querySelectorAll('.carte-question').forEach(carte => {
        const choix = carte.querySelector('input[type="radio"]:checked');

        reponses.push({
            questionId: Number(choix.name.replace('question-', '')),
            reponseId: Number(choix.value)
        });
    });

    const bouton = document.getElementById('terminerQuiz');
    bouton.disabled = true;

    try {
        // Envoyer les réponses au backend
        const response = await fetch(`/api/etudiant/quiz/${id}/soumettre`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ reponses })
        });

        if (response.status === 401 || response.status === 403) {
            window.location.replace('/html/login.html');
            return false;
        }

        if (!response.ok) {
            const data = await response.json();
            throw new Error(data.message || 'Impossible de soumettre le quiz.');
        }

        const note = await response.json();

        // Conserver les informations pour la page de confirmation
        sessionStorage.setItem('confirmationQuiz', JSON.stringify({
            titre: titreQuiz.textContent,
            nombreQuestions: reponses.length,
            score: note.score,
            total: note.total,
            pourcentage: note.pourcentage,
            details: note.details
        }));

        // Rediriger uniquement après l'enregistrement réussi
        window.location.href = '/html/confirmation-quiz.html';

        return true;

    } catch (erreur) {
        console.error(erreur);
        etatQuiz.textContent = erreur.message;
        bouton.disabled = false;
        return false;
    }
}
