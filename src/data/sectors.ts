import congoAlimentImg from '../assets/images/congo_aliment_boissons_1795794544221.jpg';
import congoAutoImg from '../assets/images/congo_automobile_pieces_1795794547090.jpg';
import congoEpicesImg from '../assets/images/congo_epices_marche_1795794545080.jpg';
import congoPharmacieImg from '../assets/images/congo_pharmacie_sante_1795794545136.jpg';
import congoQuincaillerieImg from '../assets/images/congo_quincaillerie_outils_1795794546489.jpg';
import espoirMarcheImg from '../assets/images/espoir_marche_public_clients_1795857351770.jpg';

export interface BusinessSectorDefinition {
  id: string;
  label: string;
  subtitle: string;
  imageUrl: string;
  defaultCategories: string[];
  activities: string[];
}

export const COMMERCIAL_BANNER_IMAGE = congoAlimentImg;
export const MARKET_PRESENTATION_IMAGE = espoirMarcheImg;
export const WHATSAPP_ACTIVATION_DISPLAY = '0851797375';
export const WHATSAPP_ACTIVATION_INTL = '243851797375';

export const DEFAULT_PRODUCT_UNITS: string[] = [
  'pièce',
  'paquet',
  'carton',
  'sac',
  'boîte',
  'kilo',
  'gramme',
  'litre',
  'bouteille',
  'brique',
  'bidon',
  'palette',
];

export const DEFAULT_CURRENCIES: { code: 'CDF' | 'USD'; label: string }[] = [
  { code: 'CDF', label: 'CDF (Franc Congolais)' },
  { code: 'USD', label: 'USD (Dollar Américain)' },
];

export const DEFAULT_STOCK_IN_REASONS: string[] = [
  'Réapprovisionnement fournisseur',
  'Arrivage stock',
  'Retour client',
  'Ajustement inventaire (+)',
];

export const DEFAULT_STOCK_OUT_REASONS: string[] = [
  'Sortie manuelle',
  'Perte / Casse / Péremption',
  'Consommation interne',
  'Ajustement inventaire (-)',
];

export const DEFAULT_CASH_IN_CATEGORIES: string[] = [
  'Vente hors application (Comptoir / Sans facture App)',
  'Encaissement créance / Dette client',
  'Apport gérant / Renfort caisse',
  'Autre recette commerciale',
];

export const DEFAULT_CASH_OUT_CATEGORIES: string[] = [
  'Achat marchandise / Approvisionnement fournisseur',
  'Dépense — Transport & Livraison',
  'Dépense — Loyer, Électricité & Eau',
  'Dépense — Salaires, Commissions & Main-d’œuvre',
  'Dépense — Emballages, Crédit téléphone & Divers',
  'Remboursement dette fournisseur',
  'Retrait caisse / Versement banque',
];

export const BUSINESS_SECTORS: BusinessSectorDefinition[] = [
  {
    id: 'aliment',
    label: 'Alimentation & Boissons',
    subtitle: 'Épicerie, superette, dépôt de boissons, frais & boulangerie',
    imageUrl: congoAlimentImg,
    defaultCategories: [
      'Boissons & Eaux',
      'Épicerie sèche',
      'Conserves & Sardines',
      'Riz, Farine & Céréales',
      'Produits frais & laitiers',
      'Boulangerie & Snacks',
    ],
    activities: [
      'Épicerie générale / Alimentation',
      'Superette & Libre-service',
      'Dépôt de boissons & eaux minérales',
      'Vente en gros & demi-gros alimentaire',
      'Boulangerie, Pâtisserie & Viennoiserie',
      'Fruits, légumes & produits frais',
      'Boucherie, Poissonnerie & Traiteur',
      'Crèmerie & Produits laitiers',
    ],
  },
  {
    id: 'epices',
    label: 'Épices, Condiments & Terroir',
    subtitle: 'Épices en gros/détail, huiles, herbes, céréales & condiments',
    imageUrl: congoEpicesImg,
    defaultCategories: [
      'Épices moulues',
      'Épices en grains',
      'Herbes & Infusions',
      'Huiles & Vinaigres',
      'Céréales & Légumineuses',
      'Sauces & Condiments',
    ],
    activities: [
      "Vente d'épices au détail & en vrac",
      'Grossiste épices & condiments',
      'Herboristerie, thés & infusions',
      'Vente d’huiles végétales & produits du terroir',
      'Conditionnement & mélange d’épices',
      'Commerce de céréales & denrées sèches',
    ],
  },
  {
    id: 'pharmacie',
    label: 'Pharmacie & Parapharmacie',
    subtitle: 'Officine, santé, hygiène, dermo-cosmétique & nutrition',
    imageUrl: congoPharmacieImg,
    defaultCategories: [
      'Médicaments & Soins',
      'Parapharmacie',
      'Hygiène & Bébé',
      'Dermo-cosmétique',
      'Vitamines & Compléments',
      'Matériel médical',
    ],
    activities: [
      "Pharmacie d'officine",
      'Parapharmacie & Bien-être',
      'Dermo-cosmétique & Soins du corps',
      'Vente de matériel médical & orthopédique',
      'Puériculture & Nutrition infantile',
      'Herboristerie & Compléments alimentaires',
    ],
  },
  {
    id: 'quincaillerie',
    label: 'Quincaillerie & Matériaux',
    subtitle: 'Outillage, plomberie, électricité, peinture & bâtiment',
    imageUrl: congoQuincaillerieImg,
    defaultCategories: [
      'Outillage à main & électroportatif',
      'Plomberie & Sanitaire',
      'Électricité & Éclairage',
      'Peinture & Droguerie',
      'Visserie & Serrurerie',
      'Matériaux de construction',
    ],
    activities: [
      'Quincaillerie générale & outillage',
      'Dépôt de matériaux de construction',
      'Plomberie, robinetterie & sanitaire',
      'Matériel électrique & éclairage LED',
      'Peinture, vernis & revêtements',
      'Serrurerie & menuiserie métallique',
    ],
  },
  {
    id: 'automobile',
    label: 'Automobile & Pièces détachées',
    subtitle: 'Pièces auto/moto, lubrifiants, filtres, pneus & accessoires',
    imageUrl: congoAutoImg,
    defaultCategories: [
      'Pièces moteur & filtration',
      'Freinage & Suspension',
      'Huiles & Lubrifiants',
      'Pneumatiques & Batteries',
      'Accessoires auto/moto',
      'Carrosserie & Éclairage',
    ],
    activities: [
      'Vente de pièces détachées auto',
      'Pièces & accessoires moto / scooter',
      'Lubrifiants, huiles moteur & fluides',
      'Pneumatiques, jantes & batteries',
      'Électricité automobile & diagnostic',
      'Accessoires, entretien & lavage auto',
    ],
  },
  {
    id: 'electronique',
    label: 'Électronique & Téléphonie',
    subtitle: 'Smartphones, informatique, électroménager & accessoires',
    imageUrl: congoAlimentImg,
    defaultCategories: [
      'Téléphones & Tablettes',
      'Accessoires & Chargeurs',
      'Informatique & Réseau',
      'Audio & TV',
      'Électroménager',
    ],
    activities: [
      'Vente de téléphones & accessoires',
      'Boutique informatique & bureautique',
      'Électroménager & équipements maison',
      'Réparation & vente de pièces mobiles',
      'Matériel solaire & groupes électrogènes',
    ],
  },
  {
    id: 'mode',
    label: 'Mode, Textile & Cosmétique',
    subtitle: 'Prêt-à-porter, chaussures, maroquinerie, parfumerie & beauté',
    imageUrl: congoEpicesImg,
    defaultCategories: [
      'Vêtements',
      'Chaussures',
      'Parfums & Cosmétiques',
      'Sacs & Accessoires',
      'Tissus & Pagnes',
    ],
    activities: [
      'Prêt-à-porter homme, femme & enfant',
      'Boutique chaussures & maroquinerie',
      'Parfumerie & produits de beauté',
      'Vente de tissus, pagnes & mercerie',
      'Bijouterie & accessoires de mode',
    ],
  },
  {
    id: 'custom',
    label: 'Autre secteur (Saisie manuelle)',
    subtitle: 'Définissez librement votre secteur et votre activité commerciale',
    imageUrl: congoAlimentImg,
    defaultCategories: ['Général', 'Produits phares', 'Accessoires', 'Services'],
    activities: [],
  },
];

export function getSectorById(sectorId?: string): BusinessSectorDefinition {
  return (
    BUSINESS_SECTORS.find((s) => s.id === sectorId) || BUSINESS_SECTORS[0]
  );
}
