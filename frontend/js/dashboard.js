// Vérifier si l'enseignant est connecté
async function verifierConnexion() {
    try {
        // Demander au serveur si la session est valide
        const response = await fetch('/api/dashboard');

        // Rediriger si l'utilisateur n'est pas connecté
        if (response.status === 401 || response.status === 403) {
            window.location.href = '/html/login.html';
            return;
        }

        // Vérifier si une autre erreur est survenue
        if (!response.ok) {
            throw new Error('Erreur lors de la vérification de la connexion.');
        }

        // Récupérer la réponse du serveur
        const data = await response.json();

        console.log(data.message);
        await afficherMesQuiz();    // garde vérifierConnexion à la fin du fichier
    } catch (error) {
        console.error(error);
    }
}

// Récupérer et afficher les quiz de l'enseignant connecté
async function afficherMesQuiz() {
    const listeQuiz = document.getElementById('listeQuiz');

    if (!listeQuiz) {
        return;
    }

    try {
        // Demander les quiz au backend
        const response = await fetch('/api/quiz');

        // Rediriger si la session n'est plus valide
        if (response.status === 401 || response.status === 403) {
            window.location.href = '/html/login.html';
            return;
        }

        if (!response.ok) {
            throw new Error('Erreur lors de la récupération des quiz.');
        }

        // Récupérer les données JSON
        const data = await response.json();

        // Vider la liste avant de la remplir
        listeQuiz.replaceChildren();

        // Aucun quiz enregistré
        if (data.quiz.length === 0) {
            listeQuiz.textContent = 'Vous n’avez pas encore créé de quiz.';
            return;
        }

        // Afficher chaque quiz
        for (const quiz of data.quiz) {
            const carte = document.createElement('div');
            carte.classList.add('carte-quiz');

            const titre = document.createElement('h3');
            titre.textContent = quiz.titre;
            carte.appendChild(titre);

            // Afficher la description si elle existe
            if (quiz.description) {
                const description = document.createElement('p');
                description.classList.add('description-quiz');
                description.textContent = quiz.description;
                carte.appendChild(description);
            }

            // Afficher le statut du quiz
            const statut = document.createElement('span');
            statut.classList.add('statut-quiz');
            if (quiz.statut === 'brouillon') {
                statut.classList.add('statut-brouillon');
                statut.textContent = 'Brouillon';
            } else if(quiz.statut === 'publie') {
                statut.classList.add('statut-publie');
                statut.textContent = 'Publié';
            }
            carte.appendChild(statut);

            const questions = await recupererQuestions(quiz.id);
            const listeQuestions = document.createElement('div');

            if (questions.length === 0) {
                listeQuestions.textContent = 'Aucune question ajoutée.';
            } else {
                questions.forEach((question, index) => {
                    const blocQuestion = document.createElement('div');
                    blocQuestion.classList.add('question-quiz');
    
                    // Afficher l'énoncé et le type de la question
                    const enonce = document.createElement('p');
                    const type = question.type === 'qcm'
                    ? 'QCM'
                    : 'Vrai/Faux';
    
                    enonce.textContent = `${index + 1}. ${question.enonce} (${type})`;
                    blocQuestion.appendChild(enonce);
            
                    // Afficher seulement la bonne réponse
                    const bonneReponse = question.reponses.find(reponse => reponse.est_correcte);
            
                    if (bonneReponse) {
                        const ligneReponse = document.createElement('p');
                        ligneReponse.classList.add('reponse-quiz', 'bonne-reponse');
                        ligneReponse.textContent = `Bonne réponse : ${bonneReponse.texte}`;
                        blocQuestion.appendChild(ligneReponse);
                    }
                    
                    listeQuestions.appendChild(blocQuestion);
                });
            }

            carte.appendChild(listeQuestions);
            carte.appendChild(creerBoutonsQuiz(quiz, carte));   // boutons Modifier et Supprimer
            listeQuiz.appendChild(carte);
        }

    } catch (error) {
        console.error(error);
        listeQuiz.textContent = 'Impossible de charger les quiz.';
    }
}

// Créer les boutons Modifier et Supprimer d'une carte de quiz
function creerBoutonsQuiz(quiz, carte) {
    const actions = document.createElement('div');
    actions.classList.add('actions-quiz');

    const boutonModifier = document.createElement('button');
    boutonModifier.type = 'button';
    boutonModifier.classList.add('bouton-modifier');
    boutonModifier.textContent = 'Modifier';
    // Ouvrir la page du quiz avec tout son contenu (titre, questions, réponses)
    boutonModifier.addEventListener('click', () => {
        window.location.href = `/html/quiz.html?id=${quiz.id}`;
    });

    const boutonSupprimer = document.createElement('button');
    boutonSupprimer.type = 'button';
    boutonSupprimer.classList.add('bouton-supprimer');
    boutonSupprimer.textContent = 'Supprimer';
    boutonSupprimer.addEventListener('click', () => afficherConfirmation(quiz, carte));

    const boutonResultats = document.createElement('button');
    boutonResultats.type = 'button';
    boutonResultats.classList.add('bouton-modifier');
    boutonResultats.textContent = 'Résultats';

    boutonResultats.addEventListener('click', () => {
        window.location.href = `/html/resultats-quiz.html?id=${quiz.id}`;
    });

    actions.append(boutonModifier, boutonSupprimer, boutonResultats);

    // Afficher Publier ou Retirer la publication selon le statut
    const boutonPublication = document.createElement('button');
    boutonPublication.type = 'button';
    boutonPublication.classList.add('bouton-publier');

    if (quiz.statut === 'brouillon') {
        boutonPublication.textContent = 'Publier';

        boutonPublication.addEventListener('click', () => {
            afficherConfirmationPublication(quiz, boutonPublication);
        });
    } else if (quiz.statut === 'publie') {
        boutonPublication.textContent = 'Retirer la publication';

        boutonPublication.addEventListener('click', () => {
            afficherConfirmationRetrait(quiz, boutonPublication);
        });
    }

    if (quiz.statut === 'brouillon' || quiz.statut === 'publie') {
        actions.appendChild(boutonPublication);
    }

    return actions;
}

function afficherConfirmationPublication(quiz, boutonPublier) {
    const fenetre = document.createElement('dialog');
    fenetre.classList.add('fenetre-confirmation');

    const question = document.createElement('h2');
    question.textContent = 'Voulez-vous publier ce quiz ?';

    const nomQuiz = document.createElement('p');
    nomQuiz.classList.add('nom-quiz-fenetre');
    nomQuiz.textContent = `« ${quiz.titre} »`;

    const avertissement = document.createElement('p');
    avertissement.textContent = 'Ce quiz sera accessible aux étudiants.';

    const actions = document.createElement('div');
    actions.classList.add('actions-fenetre');

    const boutonOui = document.createElement('button');
    boutonOui.type = 'button';
    boutonOui.classList.add('bouton-publier');
    boutonOui.textContent = 'Oui, publier';

    boutonOui.addEventListener('click', async () => {
        boutonOui.disabled = true;

        const succes = await publierQuiz(quiz.id, boutonPublier);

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

function afficherConfirmationRetrait(quiz, boutonPublication) {
    const fenetre = document.createElement('dialog');
    fenetre.classList.add('fenetre-confirmation');

    const question = document.createElement('h2');
    question.textContent = 'Voulez-vous retirer la publication de ce quiz ?';

    const nomQuiz = document.createElement('p');
    nomQuiz.classList.add('nom-quiz-fenetre');
    nomQuiz.textContent = `« ${quiz.titre} »`;

    const avertissement = document.createElement('p');
    avertissement.textContent = 'Ce quiz ne sera plus accessible aux étudiants.';

    const actions = document.createElement('div');
    actions.classList.add('actions-fenetre');

    const boutonOui = document.createElement('button');
    boutonOui.type = 'button';
    boutonOui.classList.add('bouton-publier');
    boutonOui.textContent = 'Oui, retirer';

    boutonOui.addEventListener('click', async () => {
        boutonOui.disabled = true;

        const succes = await retirerPublicationQuiz(quiz.id, boutonPublication);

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

// Publier un quiz
async function publierQuiz(quizId, bouton) {
    bouton.disabled = true;

    try {
        const response = await fetch(`/api/quiz/${quizId}/publier`, {
            method: 'PATCH'
        });

        if (response.status === 401 || response.status === 403) {
            window.location.href = '/html/login.html';
            return false;
        }

        if (!response.ok) {
            throw new Error('Impossible de publier le quiz.');
        }

        // Actualiser la liste pour afficher le statut Publié
        await afficherMesQuiz();
        return true;

    } catch (error) {
        console.error(error);
        alert('Impossible de publier le quiz.');
        bouton.disabled = false;
        return false;
    }
}

async function retirerPublicationQuiz(quizId, bouton) {
    bouton.disabled = true;

    try {
        const response = await fetch(`/api/quiz/${quizId}/depublier`, {
            method: 'PATCH'
        });

        if (response.status === 401 || response.status === 403) {
            window.location.href = '/html/login.html';
            return false;
        }

        if (!response.ok) {
            throw new Error('Impossible de retirer la publication du quiz.');
        }

        // Actualiser la liste pour afficher le statut Brouillon
        await afficherMesQuiz();

        return true;

    } catch (error) {
        console.error(error);
        alert('Impossible de retirer la publication du quiz.');
        bouton.disabled = false;
        return false;
    }
}

// Fenêtre de confirmation avant de supprimer
function afficherConfirmation(quiz, carte) {
    const fenetre = document.createElement('dialog');
    fenetre.classList.add('fenetre-confirmation');

    const question = document.createElement('h2');
    question.textContent = 'Voulez-vous supprimer ce quiz ?';

    const nomQuiz = document.createElement('p');
    nomQuiz.classList.add('nom-quiz-fenetre');
    nomQuiz.textContent = `« ${quiz.titre} »`;

    const avertissement = document.createElement('p');
    avertissement.textContent = 'Cette action est irréversible.';

    const actions = document.createElement('div');
    actions.classList.add('actions-fenetre');

    const boutonOui = document.createElement('button');
    boutonOui.type = 'button';
    boutonOui.classList.add('bouton-supprimer');
    boutonOui.textContent = 'Oui, supprimer';
    boutonOui.addEventListener('click', async () => {
        await supprimerQuiz(quiz, carte, boutonOui);
        fenetre.close();
    });

    const boutonNon = document.createElement('button');
    boutonNon.type = 'button';
    boutonNon.classList.add('bouton-annuler');
    boutonNon.textContent = 'Non';
    boutonNon.addEventListener('click', () => fenetre.close());

    actions.append(boutonOui, boutonNon);
    fenetre.append(question, nomQuiz, avertissement, actions);

    // Quand la fenêtre se ferme, on l'enlève de la page
    fenetre.addEventListener('close', () => fenetre.remove());

    document.body.appendChild(fenetre);
    fenetre.showModal();
}

// Supprimer un quiz (bouton Supprimer)
async function supprimerQuiz(quiz, carte, bouton) {
    bouton.disabled = true;

    try {
        const response = await fetch(`/api/quiz/${quiz.id}`, { method: 'DELETE' });

        if (response.status === 401 || response.status === 403) {
            window.location.href = '/html/login.html';
            return;
        }

        if (!response.ok) {
            throw new Error('Suppression impossible.');
        }

        // On enlève la carte de la page
        carte.remove();

        const listeQuiz = document.getElementById('listeQuiz');
        if (listeQuiz.children.length === 0) {
            listeQuiz.textContent = 'Vous n’avez pas encore créé de quiz.';
        }
    } catch (error) {
        console.error(error);
        bouton.disabled = false;
        alert('Impossible de supprimer le quiz.');
    }
}

async function recupererQuestions(quizId) {
    const response = await fetch(`/api/quizzes/${quizId}/questions`);

    if (!response.ok) {
        throw new Error('Impossible de récupérer les questions.');
    }

    const data = await response.json();
    return data.questions;
}

// Vérifier la connexion au chargement de la page
verifierConnexion();