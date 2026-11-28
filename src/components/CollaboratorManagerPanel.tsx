import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  MessageCircle,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import type {
  CollaboratorDevice,
  CollaboratorPermission,
  CollaboratorRole,
  CompanySettings,
} from '../types';
import { buildWhatsAppLink, formatDateTime } from '../utils/invoiceUtils';
import {
  COLLABORATOR_ROLE_LABELS,
  getPermissionLabel,
  PERMISSION_CATALOG,
  ROLE_DEFAULT_PERMISSIONS,
} from '../utils/servePermissions';
import { QrCodeBox } from './QrCodeBox';

interface CollaboratorManagerPanelProps {
  shopId: string;
  settings: CompanySettings;
  devices: CollaboratorDevice[];
  isOnline: boolean;
  onCreateDevice: (payload: {
    label: string;
    role: CollaboratorRole;
    permissions: CollaboratorPermission[];
  }) => Promise<{ device: CollaboratorDevice; accessCode: string }>;
  onUpdateDevice: (
    deviceId: string,
    patch: {
      label?: string;
      role?: CollaboratorRole;
      permissions?: CollaboratorPermission[];
      active?: boolean;
    }
  ) => Promise<void>;
  onRegenerateCode: (deviceId: string) => Promise<{
    device: CollaboratorDevice;
    accessCode: string;
  }>;
  onDeleteDevice: (deviceId: string) => Promise<void>;
}

export const CollaboratorManagerPanel: React.FC<
  CollaboratorManagerPanelProps
> = ({
  shopId,
  settings,
  devices,
  isOnline,
  onCreateDevice,
  onUpdateDevice,
  onRegenerateCode,
  onDeleteDevice,
}) => {
  const [label, setLabel] = useState('');
  const [role, setRole] = useState<CollaboratorRole>('chargeur');
  const [permissions, setPermissions] = useState<CollaboratorPermission[]>(
    ROLE_DEFAULT_PERMISSIONS.chargeur
  );
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pairing QR Modal state
  const [qrModal, setQrModal] = useState<{
    device: CollaboratorDevice;
    accessCode?: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Inline permission editing per device
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [editPermissions, setEditPermissions] = useState<
    CollaboratorPermission[]
  >([]);
  const [editActive, setEditActive] = useState(true);

  const handleRoleChange = (nextRole: CollaboratorRole) => {
    setRole(nextRole);
    setPermissions([...ROLE_DEFAULT_PERMISSIONS[nextRole]]);
  };

  const togglePerm = (
    list: CollaboratorPermission[],
    setList: React.Dispatch<React.SetStateAction<CollaboratorPermission[]>>,
    perm: CollaboratorPermission
  ) => {
    setList(
      list.includes(perm) ? list.filter((p) => p !== perm) : [...list, perm]
    );
  };

  const handleSubmitNewPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setErrorMsg(
        'Une connexion internet est requise pour enregistrer un téléphone collaborateur.'
      );
      return;
    }
    if (!label.trim() || permissions.length === 0) {
      setErrorMsg(
        'Indiquez un nom de téléphone et cochez au moins une opération autorisée.'
      );
      return;
    }

    setErrorMsg(null);
    setCreating(true);
    try {
      const res = await onCreateDevice({
        label: label.trim(),
        role,
        permissions,
      });
      setQrModal({ device: res.device, accessCode: res.accessCode });
      setLabel('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible d’ajouter ce téléphone pour le moment.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRegenerate = async (device: CollaboratorDevice) => {
    setErrorMsg(null);
    try {
      const res = await onRegenerateCode(device.id);
      setQrModal({ device: res.device, accessCode: res.accessCode });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors du renouvellement du code.'
      );
    }
  };

  const buildPairingUrl = (device: CollaboratorDevice) =>
    `${window.location.origin}/?pair=${encodeURIComponent(
      device.pairingId
    )}&shop=${encodeURIComponent(shopId)}`;

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {!isOnline && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          Connexion internet requise pour appairer des téléphones et synchroniser les commandes SERVIR en temps réel.
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-0.5 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Collaborator Phone + Pre-authorize Operations */}
        <form
          onSubmit={handleSubmitNewPhone}
          className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
            <Smartphone className="h-5 w-5 text-emerald-700" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Ajouter un téléphone collaborateur
              </h3>
              <p className="text-xs text-slate-500">
                Définissez les services autorisés avant de générer le code QR et le code d’accès.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nom du téléphone / Collaborateur *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ex : Chargeur Dépôt 1, Livreur Moto..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rôle principal
              </label>
              <select
                value={role}
                onChange={(e) =>
                  handleRoleChange(e.target.value as CollaboratorRole)
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                {Object.entries(COLLABORATOR_ROLE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-900">
                Opérations autorisées sur ce téléphone ({permissions.length})
              </p>
              <span className="text-[11px] text-slate-500">
                La caisse, les dettes et les paramètres restent masqués
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PERMISSION_CATALOG.map((perm) => {
                const checked = permissions.includes(perm.id);
                return (
                  <label
                    key={perm.id}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors cursor-pointer ${
                      checked
                        ? 'border-emerald-300 bg-emerald-50/70 text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        togglePerm(permissions, setPermissions, perm.id)
                      }
                      className="mt-0.5 h-4 w-4 accent-emerald-700 shrink-0"
                    />
                    <div>
                      <span className="block font-bold text-slate-900">
                        {perm.label}
                      </span>
                      <span className="block text-[11px] text-slate-500 leading-snug">
                        {perm.description}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={creating || !isOnline}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3.5 px-5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {creating
                ? 'Génération du QR et du code...'
                : 'Ajouter ce téléphone & Générer le QR'}
            </span>
          </button>
        </form>

        {/* Right: Configured Phones List */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Téléphones configurés ({devices.length})
              </h3>
              <p className="text-xs text-slate-500">
                Boutique : {settings.companyName}
              </p>
            </div>
          </div>

          {devices.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <QrCode className="mx-auto h-10 w-10 text-slate-300" />
              <p className="text-sm font-bold text-slate-900">
                Aucun téléphone collaborateur ajouté
              </p>
              <p className="text-xs text-slate-500">
                Ajoutez le téléphone de votre chargeur ou livreur à gauche pour afficher son QR et son code d’accès.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
              {devices.map((dev) => {
                const isEditing = editingDeviceId === dev.id;
                return (
                  <div key={dev.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900 text-sm">
                            {dev.label}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-600 font-semibold">
                            {COLLABORATOR_ROLE_LABELS[dev.role]}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`font-bold ${
                              dev.active ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {dev.active ? 'Actif' : 'Suspendu'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {dev.pairedAt
                            ? `Connecté le ${formatDateTime(dev.pairedAt)}`
                            : 'En attente de premier scan QR'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setQrModal({ device: dev })}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>Voir QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRegenerate(dev)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          title="Générer un nouveau code d’accès à 6 chiffres"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-slate-700" />
                          <span>Nouveau code</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteDevice(dev.id)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Supprimer ce téléphone"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600">
                      Autorisations :{' '}
                      {dev.permissions
                        .map((p) => getPermissionLabel(p))
                        .join(' · ')}
                    </p>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingDeviceId(null);
                          } else {
                            setEditingDeviceId(dev.id);
                            setEditPermissions([...dev.permissions]);
                            setEditActive(dev.active);
                          }
                        }}
                        className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        {isEditing
                          ? 'Fermer la modification'
                          : 'Modifier les autorisations / statut'}
                      </button>
                    </div>

                    {isEditing && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <span className="text-xs font-bold text-slate-900">
                            Modifier les accès · {dev.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingDeviceId(null)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-red-700 hover:bg-red-600 hover:text-white cursor-pointer"
                          >
                            <span>Fermer</span>
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editActive}
                            onChange={(e) => setEditActive(e.target.checked)}
                            className="h-4 w-4 accent-emerald-700"
                          />
                          <span>Téléphone autorisé à se connecter</span>
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {PERMISSION_CATALOG.map((perm) => (
                            <label
                              key={perm.id}
                              className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={editPermissions.includes(perm.id)}
                                onChange={() =>
                                  togglePerm(
                                    editPermissions,
                                    setEditPermissions,
                                    perm.id
                                  )
                                }
                                className="h-3.5 w-3.5 accent-emerald-700"
                              />
                              <span>{perm.label}</span>
                            </label>
                          ))}
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingDeviceId(null)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateDevice(dev.id, {
                                permissions: editPermissions,
                                active: editActive,
                              });
                              setEditingDeviceId(null);
                            }}
                            className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            Enregistrer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* QR Pairing & Access Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                <h3 className="text-base font-bold text-slate-900">
                  Connecter : {qrModal.device.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-center">
              <p className="text-xs text-slate-600">
                1. Le collaborateur scanne ce <strong>code QR</strong> avec son téléphone.
                <br />
                2. Il saisit ensuite le <strong>code d’accès</strong> généré ci-dessous.
              </p>

              <div className="flex justify-center">
                <QrCodeBox value={buildPairingUrl(qrModal.device)} size={210} />
              </div>

              {qrModal.accessCode ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Code généré par le gestionnaire principal
                  </p>
                  <p className="font-mono text-3xl font-extrabold tracking-[0.25em] text-slate-900 tabular-nums">
                    {qrModal.accessCode}
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    Communiquez ce code au collaborateur (il n’est affiché qu’ici par sécurité).
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <p className="text-xs text-slate-600">
                    Le code d’accès est chiffré. Si le collaborateur l’a oublié, cliquez ci-dessous pour en générer un nouveau :
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRegenerate(qrModal.device)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Générer un nouveau code à 6 chiffres</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyUrl(buildPairingUrl(qrModal.device))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Lien copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copier lien QR</span>
                    </>
                  )}
                </button>

                <a
                  href={buildWhatsAppLink(
                    '',
                    [
                      `*ESPO COMATIQUE — Accès ${qrModal.device.label}*`,
                      `Boutique : ${settings.companyName}`,
                      `Lien direct : ${buildPairingUrl(qrModal.device)}`,
                      qrModal.accessCode
                        ? `Code d’accès : *${qrModal.accessCode}*`
                        : '',
                    ]
                      .filter(Boolean)
                      .join('\n')
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Envoyer via WhatsApp</span>
                </a>
              </div>

              <div className="border-t border-slate-100 pt-3 text-left">
                <p className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Services autorisés sur ce téléphone :</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {qrModal.device.permissions
                    .map((p) => getPermissionLabel(p))
                    .join(' · ')}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-3 px-4 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
              >
                <span>Fermer / Retour</span>
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
