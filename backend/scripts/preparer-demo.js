// Sprint 4 : prépare la base pour la démonstration finale (tests d'acceptation du prof)
//  - efface tous les quiz et tous les comptes étudiants
//  - crée les comptes étudiants de scripts/comptes-test.json (jamais envoyé sur GitHub)
//  - crée et publie les 2 quiz du prof pour Farid
// Exécution : node scripts/preparer-demo.js --confirmer
const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const quizModel = require('../models/quizModel');
const { hashPassword } = require('../services/passwordService');

const FICHIER_COMPTES = path.join(__dirname, 'comptes-test.json');

// Les 2 quiz de la feuille du prof (une seule bonne réponse par question)
const QUIZ_DEMO = [
  {
    titre: 'Quiz : Approche Agile',
    questions: [
      { enonce: "L'approche Agile est une approche basée sur la prédiction.", type: 'vrai_faux',
        reponses: [['Faux', true], ['Vrai', false]] },
      { enonce: "L'objectif de chaque sprint est de produire des fonctionnalités entièrement fonctionnelles.", type: 'vrai_faux',
        reponses: [['Faux', false], ['Vrai', true]] },
      { enonce: 'En quelle année a été écrit le Manifeste Agile ?', type: 'qcm',
        reponses: [['2000', false], ['2013', false], ['2005', false], ['2001', true], ['2017', false]] },
      { enonce: "Quand une réunion est effectuée avec l'équipe Agile (exemple l'équipe de Scrum Master) ?", type: 'qcm',
        reponses: [["Chaque fois que l'équipe suggère", false], ['À la fin de chaque Sprint', true], ['En cas de besoin', false],
          ['Chaque fois que le Product Owner suggère', false], ['Chaque fois que le Scrum Master suggère', false]] },
    ],
  },
  {
    titre: 'Quiz : Approche traditionnelle',
    questions: [
      { enonce: 'Une définition du projet garantit :', type: 'qcm',
        reponses: [
          ["La compréhension des rôles et des responsabilités entre les différents membres de l'équipe du projet dans la réalisation des exigences du projet.", false],
          ["La compréhension commune de l'objectif, des exigences, des besoins financiers, des risques et des contraintes du projet.", true],
          ["La réduction des conflits entre les membres de l'équipe du projet.", false]] },
      { enonce: 'Qui est le principal décideur en cas de changement majeur dans la livraison du projet ?', type: 'qcm',
        reponses: [['Le mandataire.', false], ["L'équipe du projet", false], ['Le chef de projet.', false], ['Le promoteur.', true]] },
      { enonce: 'Parmi les informations suivantes, lesquelles sont de la responsabilité du chef de projet ?', type: 'qcm',
        reponses: [['Affecter le personnel', false], ['Planifier le projet', false], ['Identifier les tâches à réaliser', false],
          ["Évaluer la performance de l'équipe", false], ['Tous les choix sont corrects.', true]] },
      { enonce: 'Un projet est défini comme étant unique et temporaire, avec un début et une fin indéfinie.', type: 'vrai_faux',
        reponses: [['Faux', true], ['Vrai', false]] },
    ],
  },
];

// Lire les comptes étudiants dans le fichier local
function lireEtudiants() {
  if (!fs.existsSync(FICHIER_COMPTES)) {
    throw new Error('Fichier scripts/comptes-test.json introuvable. Copiez comptes-test.exemple.json en comptes-test.json.');
  }
  const comptes = JSON.parse(fs.readFileSync(FICHIER_COMPTES, 'utf8').replace(/^\uFEFF/, ''));
  const etudiants = comptes.filter((u) => u.role === 'etudiant');
  if (etudiants.length === 0) throw new Error('Aucun compte étudiant dans comptes-test.json.');
  // Même règle que la connexion : une majuscule obligatoire
  for (const u of etudiants) {
    if (typeof u.mot_de_passe !== 'string' || !/[A-Z]/.test(u.mot_de_passe)) {
      throw new Error(`Mot de passe invalide pour ${u.nom_utilisateur} (une majuscule obligatoire).`);
    }
  }
  return etudiants;
}

async function preparerDemo() {
  try {
    if (!process.argv.includes('--confirmer')) {
      console.log('Ce script efface TOUS les quiz et TOUS les comptes étudiants.');
      console.log('Pour continuer : node scripts/preparer-demo.js --confirmer');
      return;
    }

    const etudiants = lireEtudiants();
    const [[farid]] = await pool.query("SELECT id FROM users WHERE nom_utilisateur = 'Farid' AND role = 'enseignant'");
    if (!farid) throw new Error("Le compte enseignant Farid n'existe pas (lancez le seed).");

    // 1. Tout effacer (les questions, réponses et soumissions partent avec : ON DELETE CASCADE)
    const [quizEfface] = await pool.query('DELETE FROM quiz');
    const [etudiantsEfface] = await pool.query("DELETE FROM users WHERE role = 'etudiant'");
    console.log(`Effacé : ${quizEfface.affectedRows} quiz, ${etudiantsEfface.affectedRows} étudiant(s)`);

    // 2. Créer les comptes étudiants
    for (const u of etudiants) {
      await pool.execute(
        `INSERT INTO users (nom_utilisateur, mot_de_passe, prenom, nom, email, role)
         VALUES (?, ?, ?, ?, ?, 'etudiant')`,
        [u.nom_utilisateur, await hashPassword(u.mot_de_passe), u.prenom || null, u.nom || null, u.email || null]
      );
      console.log(`Étudiant créé : ${u.nom_utilisateur}`);
    }

    // 3. Créer et publier les 2 quiz
    for (const quiz of QUIZ_DEMO) {
      const quizId = await quizModel.createQuiz(farid.id, quiz.titre, null);
      for (const q of quiz.questions) {
        await quizModel.addQuestion(quizId, q.enonce, q.type,
          q.reponses.map(([texte, est_correcte]) => ({ texte, est_correcte })));
      }
      await quizModel.publishQuiz(quizId, farid.id);
      console.log(`Quiz publié : ${quiz.titre} (${quiz.questions.length} questions)`);
    }

    console.log('Base prête pour la démonstration.');
  } catch (err) {
    console.error('Erreur :', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

preparerDemo();
