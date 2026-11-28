import type { CollaboratorPermission, CollaboratorRole } from '../types';

export const COLLABORATOR_ROLE_LABELS: Record<CollaboratorRole, string> = {
  chargeur: 'Chargeur / Magasinier',
  livreur: 'Livreur',
  facturier: 'Facturier / Vendeur comptoir',
  polyvalent: 'Polyvalent (Chargeur & Livreur)',
};

export const PERMISSION_CATALOG: {
  id: CollaboratorPermission;
  label: string;
  description: string;
}[] = [
  {
    id: 'view_orders',
    label: 'Voir commandes & factures SERVIR',
    description: 'Reçoit en temps réel toutes les commandes et factures envoyées.',
  },
  {
    id: 'claim_order',
    label: 'Appuyer sur « Reçu »',
    description:
      'Prend la commande en charge exclusivement (elle disparaît des autres téléphones).',
  },
  {
    id: 'prepare_order',
    label: 'Rassembler & marquer « Préparé »',
    description: 'Coche les produits rassemblés et valide que le colis est prêt.',
  },
  {
    id: 'deliver_order',
    label: 'Cocher « Livré »',
    description: 'Confirme la remise finale au client après livraison.',
  },
  {
    id: 'send_order',
    label: 'Envoyer une commande / facture',
    description: 'Permet de dicter ou envoyer un nouveau besoin au dépôt.',
  },
  {
    id: 'view_invoices',
    label: 'Voir les montants & factures',
    description: 'Affiche les numéros de facture et totaux sur chaque bon SERVIR.',
  },
  {
    id: 'calcul_auto',
    label: 'Accéder à Calcul Auto',
    description: 'Autorise l’accès à la calculatrice vocale rapide (+, -, ×, :).',
  },
  {
    id: 'scan_qr',
    label: 'Accéder au Scannage QR & Photo',
    description: 'Autorise la lecture de codes QR/barres depuis l’application.',
  },
];

export const ROLE_DEFAULT_PERMISSIONS: Record<
  CollaboratorRole,
  CollaboratorPermission[]
> = {
  chargeur: ['view_orders', 'claim_order', 'prepare_order', 'view_invoices'],
  livreur: ['view_orders', 'deliver_order', 'view_invoices'],
  facturier: ['view_orders', 'send_order', 'view_invoices', 'calcul_auto', 'scan_qr'],
  polyvalent: [
    'view_orders',
    'claim_order',
    'prepare_order',
    'deliver_order',
    'view_invoices',
  ],
};

export function getPermissionLabel(id: CollaboratorPermission): string {
  return PERMISSION_CATALOG.find((p) => p.id === id)?.label || id;
}
