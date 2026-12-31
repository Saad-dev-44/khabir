// Données entièrement inventées : sociétés, personnes, montants. Les adresses en « .example » ne peuvent pas exister.
window.DONNEES = {
  factures: [
    ["F-2041", "Papeterie Noroît", "facturation@noroit.example", "248,40 €", "12/01/2027", "À saisir"],
    ["F-2042", "Maison Verrières", "compta@verrieres.example", "1 890,00 €", "15/01/2027", "À saisir"],
    ["F-2043", "Transports Galerne", "factures@galerne.example", "612,00 €", "08/01/2027", "Payée"],
    ["F-2044", "Atelier Brisant", "contact@brisant.example", "3 420,00 €", "20/01/2027", "À saisir"],
    ["F-2045", "Imprimerie du Levant", "compta@levant.example", "975,60 €", "22/01/2027", "En litige"],
    ["F-2046", "Énergie Suroît", "pro@suroit.example", "1 134,72 €", "", "À saisir"],
    ["F-2047", "Nettoyage Embrun", "bureau@embrun.example", "540,00 €", "28/01/2027", "À saisir"],
    ["F-2048", "Outillage Misaine", "ventes@misaine.example", "2 075,00 €", "31/01/2027", "Payée"],
  ],
  devis: [
    ["D-318", "Copropriété Les Tilleuls", "syndic@tilleuls.example", "Ravalement de façade", "48 200,00 €", "21", "Envoyé"],
    ["D-319", "Boulangerie Fournil Clair", "bonjour@fournilclair.example", "Rénovation de boutique", "17 650,00 €", "14", "Envoyé"],
    ["D-320", "École Les Peupliers", "direction@peupliers.example", "Réfection de toiture", "63 900,00 €", "30", "Accepté"],
    ["D-321", "SCI Bellerive", "gestion@bellerive.example", "Isolation des combles", "9 480,00 €", "6", "Envoyé"],
    ["D-322", "Garage Mistral", "atelier@mistral.example", "Dalle béton", "12 300,00 €", "17", "Envoyé"],
    ["D-323", "Hôtel du Phare", "", "Salles de bains", "74 000,00 €", "25", "Envoyé"],
    ["D-324", "Cabinet Solstice", "accueil@solstice.example", "Cloisons de bureaux", "8 150,00 €", "19", "Refusé"],
  ],
  candidatures: [
    ["Camille Ormeau", "Assistante de gestion", "camille@candidats.example", "4", "11/01/2027", "09:30", "Présélection"],
    ["Noé Tarquin", "Assistant de gestion", "noe@candidats.example", "1", "11/01/2027", "11:00", "À étudier"],
    ["Inès Valdoré", "Conductrice de travaux", "ines@candidats.example", "7", "12/01/2027", "14:00", "Présélection"],
    ["Malo Kerhuon", "Conducteur de travaux", "malo@candidats.example", "2", "13/01/2027", "10:00", "Écartée"],
    ["Sacha Lorival", "Assistant de gestion", "sacha@candidats.example", "3", "13/01/2027", "15:30", "Présélection"],
    ["Alix Montrieux", "Conductrice de travaux", "alix@candidats.example", "5", "", "", "Présélection"],
  ],
  // Ce qui arrive le lendemain matin, quand la démonstration passe au jour suivant.
  demain: {
    factures: [
      ["F-2049", "Voilerie Tramontane", "compta@tramontane.example", "1 360,00 €", "04/02/2027", "À saisir"],
      ["F-2050", "Papeterie Noroît", "facturation@noroit.example", "89,90 €", "05/02/2027", "À saisir"],
      ["F-2051", "Électricité Zéphyr", "pro@zephyr.example", "2 480,00 €", "09/02/2027", "À saisir"],
    ],
    devis: [
      ["D-325", "Crèche Les Lutins", "bureau@lutins.example", "Sol souple", "6 300,00 €", "11", "Envoyé"],
      ["D-326", "Restaurant La Drisse", "salle@drisse.example", "Terrasse en bois", "21 900,00 €", "12", "Envoyé"],
    ],
    candidatures: [
      ["Lou Castellane", "Assistante de gestion", "lou@candidats.example", "6", "15/01/2027", "09:00", "Présélection"],
      ["Gaël Ruisseau", "Conducteur de travaux", "gael@candidats.example", "8", "15/01/2027", "10:30", "Présélection"],
    ],
  },
};
