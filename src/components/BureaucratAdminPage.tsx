/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  Database,
  Flag,
  FolderTree,
  LogIn,
  Power,
  Puzzle,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { formatFirebaseUploadError } from '../firebase.ts';
import { ExtensionsOsExplorer } from './ExtensionsOsExplorer.tsx';
import { FirebaseDatabaseExplorer } from './FirebaseDatabaseExplorer.tsx';
import { MapConfigAuditPanel } from './MapConfigAuditPanel.tsx';
import {
  DEFAULT_GAME_EXTENSION_STATES,
  GAME_EXTENSIONS_CATALOG,
  GAME_EXTENSIONS_NOTES_MAX_LEN,
  GameExtensionCategory,
  GameExtensionId,
  GameExtensionsLoadResult,
  GameExtensionStates,
  getDisabledCriticalExtensions,
  isExtensionEnabled,
  saveGameExtensionsByBureaucrat,
} from '../game/extensions.ts';
import {
  AntiCheatBotConfig,
  AntiCheatIncidentRecord,
  AntiCheatIncidentStatus,
  DEFAULT_ANTI_CHEAT_BOT_CONFIG,
  deleteAntiCheatIncidentByBureaucrat,
  listAntiCheatIncidentsForBureaucrat,
  listUserModerationForBureaucrat,
  listUsersForBureaucrat,
  ManagedUserProfileRecord,
  PATROL_BOT_CATALOG,
  PatrolSweepResult,
  reviewAntiCheatIncidentByBureaucrat,
  saveAntiCheatBotConfigByBureaucrat,
  updateUserModerationByBureaucrat,
  UserModerationRecord,
  UserModerationStatus,
} from '../game/antiCheatBots.ts';

export type BureaucratAdminSection = 'overview' | 'users' | 'extensions' | 'database' | 'mapAudit' | 'bots';

interface BureaucratAdminPageProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: BureaucratAdminSection;
  isSignedIn: boolean;
  isBureaucrat: boolean;
  currentUserUid?: string | null;
  currentUserName?: string | null;
  onSignInGoogle: () => Promise<void>;
  extensionsState: GameExtensionsLoadResult;
  onExtensionsUpdated: (next: GameExtensionsLoadResult) => void;
  onReloadExtensions: () => Promise<GameExtensionsLoadResult>;
  botConfig: AntiCheatBotConfig;
  onBotConfigUpdated: (next: AntiCheatBotConfig) => void;
  onRunBotPatrolNow: () => Promise<PatrolSweepResult>;
  lastPatrolResult: PatrolSweepResult | null;
}

const EXT_CATEGORY_TABS: { id: 'all' | GameExtensionCategory; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'audio_graphics', label: 'Áudio e Gráficos' },
  { id: 'world_editor', label: 'Mundos e Editor' },
  { id: 'network_system', label: 'Rede e Sistema' },
];

type IncidentFilter =
  | 'all'
  | 'open'
  | 'suspicious_score'
  | 'suspicious_clear_time'
  | 'confirmed_cheat'
  | 'resolved';

export const BureaucratAdminPage: React.FC<BureaucratAdminPageProps> = ({
  isOpen,
  onClose,
  initialSection = 'overview',
  isSignedIn,
  isBureaucrat,
  currentUserName,
  onSignInGoogle,
  extensionsState,
  onExtensionsUpdated,
  onReloadExtensions,
  botConfig,
  onBotConfigUpdated,
  onRunBotPatrolNow,
  lastPatrolResult,
}) => {
  const [activeSection, setActiveSection] = useState<BureaucratAdminSection>(initialSection);
  const [authBusy, setAuthBusy] = useState(false);
  const [loadingCloudData, setLoadingCloudData] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  // Users & moderation state
  const [users, setUsers] = useState<ManagedUserProfileRecord[]>([]);
  const [moderationMap, setModerationMap] = useState<Map<string, UserModerationRecord>>(new Map());
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | UserModerationStatus>('all');
  const [editingModUser, setEditingModUser] = useState<{
    uid: string;
    displayName: string;
    status: UserModerationStatus;
    flagsCount: number;
    lastIncidentReason: string;
    note: string;
  } | null>(null);
  const [userBusyUid, setUserBusyUid] = useState<string | null>(null);

  // Extensions state
  const [extCategory, setExtCategory] = useState<'all' | GameExtensionCategory>('all');
  const [extDisplayMode, setExtDisplayMode] = useState<'explorer' | 'list'>('explorer');
  const [draftExtStates, setDraftExtStates] = useState<GameExtensionStates>(() => ({
    ...extensionsState.states,
  }));
  const [draftExtNotes, setDraftExtNotes] = useState<string>(extensionsState.notes || '');
  const [extBusyKey, setExtBusyKey] = useState<string | null>(null);

  // Bots & incidents state
  const [draftBotConfig, setDraftBotConfig] = useState<AntiCheatBotConfig>(() => ({
    ...botConfig,
  }));
  const [botSaving, setBotSaving] = useState(false);
  const [patrolRunning, setPatrolRunning] = useState(false);
  const [incidents, setIncidents] = useState<AntiCheatIncidentRecord[]>([]);
  const [incidentFilter, setIncidentFilter] = useState<IncidentFilter>('all');
  const [incidentSearch, setIncidentSearch] = useState('');
  const [incidentBusyId, setIncidentBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveSection(initialSection);
      setFeedbackBanner(null);
      setCloudError(null);
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    setDraftExtStates({ ...extensionsState.states });
    setDraftExtNotes(extensionsState.notes || '');
  }, [extensionsState.states, extensionsState.notes]);

  useEffect(() => {
    setDraftBotConfig({ ...botConfig });
  }, [botConfig]);

  const loadAllAdminData = useCallback(async () => {
    if (!isSignedIn || !isBureaucrat) return;
    setLoadingCloudData(true);
    setCloudError(null);
    try {
      const [userDocs, modDocs, incidentDocs] = await Promise.all([
        listUsersForBureaucrat(60),
        listUserModerationForBureaucrat(60),
        listAntiCheatIncidentsForBureaucrat(80),
      ]);
      setUsers(userDocs);
      const nextModMap = new Map<string, UserModerationRecord>();
      for (const m of modDocs) {
        nextModMap.set(m.uid, m);
      }
      setModerationMap(nextModMap);
      setIncidents(incidentDocs);
    } catch (error) {
      setCloudError(formatFirebaseUploadError(error, 'world_online'));
    } finally {
      setLoadingCloudData(false);
    }
  }, [isSignedIn, isBureaucrat]);

  useEffect(() => {
    if (isOpen && isSignedIn && isBureaucrat) {
      void loadAllAdminData();
    }
  }, [isOpen, isSignedIn, isBureaucrat, loadAllAdminData]);

  // Derived lists & summaries
  const mergedUserRows = useMemo(() => {
    const byUid = new Map<
      string,
      {
        uid: string;
        displayName: string;
        emailMasked: string;
        preferredCharacter: 'mario' | 'wazzima';
        lgpdConsentStatus: string;
        updatedAtMs: number;
        moderation: UserModerationRecord | null;
      }
    >();

    for (const u of users) {
      byUid.set(u.uid, {
        uid: u.uid,
        displayName: u.displayName,
        emailMasked: u.emailMasked,
        preferredCharacter: u.preferredCharacter,
        lgpdConsentStatus: u.lgpdConsentStatus,
        updatedAtMs: u.updatedAtMs,
        moderation: moderationMap.get(u.uid) || null,
      });
    }

    for (const [uid, mod] of moderationMap.entries()) {
      if (!byUid.has(uid)) {
        byUid.set(uid, {
          uid,
          displayName: mod.displayName,
          emailMasked: 'sem perfil',
          preferredCharacter: 'wazzima',
          lgpdConsentStatus: 'essential_only',
          updatedAtMs: mod.updatedAtMs,
          moderation: mod,
        });
      }
    }

    const q = userSearch.trim().toLowerCase();
    return Array.from(byUid.values())
      .filter((row) => {
        const effStatus: UserModerationStatus = row.moderation?.status || 'active';
        if (userStatusFilter !== 'all' && effStatus !== userStatusFilter) return false;
        if (!q) return true;
        return (
          row.displayName.toLowerCase().includes(q) ||
          row.uid.toLowerCase().includes(q) ||
          row.emailMasked.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [users, moderationMap, userSearch, userStatusFilter]);

  const filteredExtensions = useMemo(() => {
    if (extCategory === 'all') return GAME_EXTENSIONS_CATALOG;
    return GAME_EXTENSIONS_CATALOG.filter((ext) => ext.category === extCategory);
  }, [extCategory]);

  const enabledExtensionsCount = useMemo(
    () =>
      GAME_EXTENSIONS_CATALOG.filter((ext) => isExtensionEnabled(draftExtStates, ext.id)).length,
    [draftExtStates]
  );

  const disabledCriticalExtensions = useMemo(
    () => getDisabledCriticalExtensions(draftExtStates),
    [draftExtStates]
  );

  const filteredIncidents = useMemo(() => {
    const q = incidentSearch.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (incidentFilter === 'open' && inc.status !== 'open') return false;
      if (incidentFilter === 'suspicious_score' && inc.category !== 'suspicious_score') return false;
      if (incidentFilter === 'suspicious_clear_time' && inc.category !== 'suspicious_clear_time') {
        return false;
      }
      if (incidentFilter === 'confirmed_cheat' && inc.status !== 'confirmed_cheat') return false;
      if (
        incidentFilter === 'resolved' &&
        inc.status !== 'resolved' &&
        inc.status !== 'false_positive'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        inc.targetName.toLowerCase().includes(q) ||
        inc.stageTitle.toLowerCase().includes(q) ||
        inc.details.toLowerCase().includes(q) ||
        inc.targetUid.toLowerCase().includes(q)
      );
    });
  }, [incidents, incidentFilter, incidentSearch]);

  const metrics = useMemo(() => {
    const totalUsers = Math.max(users.length, mergedUserRows.length);
    const flaggedUsers = Array.from(moderationMap.values()).filter(
      (m) => m.status === 'flagged'
    ).length;
    const suspendedUsers = Array.from(moderationMap.values()).filter(
      (m) => m.status === 'suspended'
    ).length;
    const openIncidents = incidents.filter((i) => i.status === 'open').length;
    const scoreAlerts = incidents.filter((i) => i.category === 'suspicious_score').length;
    const timeAlerts = incidents.filter((i) => i.category === 'suspicious_clear_time').length;
    const activeBotsCount = [
      draftBotConfig.scoreBotEnabled,
      draftBotConfig.timeBotEnabled,
      draftBotConfig.integrityBotEnabled,
    ].filter(Boolean).length;

    return {
      totalUsers,
      flaggedUsers,
      suspendedUsers,
      openIncidents,
      scoreAlerts,
      timeAlerts,
      activeBotsCount,
    };
  }, [users.length, mergedUserRows.length, moderationMap, incidents, draftBotConfig]);

  if (!isOpen) return null;

  // --- Handlers: Extensions ---
  const persistExt = async (
    nextStates: GameExtensionStates,
    nextNotes: string,
    key: string,
    successMsg: string
  ) => {
    setExtBusyKey(key);
    setFeedbackBanner(null);
    try {
      const saved = await saveGameExtensionsByBureaucrat({
        states: nextStates,
        notes: nextNotes,
      });
      setDraftExtStates({ ...saved.states });
      setDraftExtNotes(saved.notes);
      onExtensionsUpdated(saved);
      setFeedbackBanner({ kind: 'success', text: successMsg });
    } catch (error) {
      setFeedbackBanner({
        kind: 'error',
        text: formatFirebaseUploadError(error, 'world_online'),
      });
    } finally {
      setExtBusyKey(null);
    }
  };

  const handleToggleExt = async (id: GameExtensionId) => {
    if (!isBureaucrat || extBusyKey) return;
    const nextVal = !draftExtStates[id];
    const nextStates = { ...draftExtStates, [id]: nextVal };
    const meta = GAME_EXTENSIONS_CATALOG.find((e) => e.id === id);
    await persistExt(
      nextStates,
      draftExtNotes,
      id,
      `${meta?.name || id} ${nextVal ? 'ativada' : 'desativada'} no servidor.`
    );
  };

  // --- Handlers: Users ---
  const handleQuickModeration = async (
    uid: string,
    displayName: string,
    nextStatus: UserModerationStatus,
    reason: string,
    incrementFlags: boolean
  ) => {
    if (!isBureaucrat || userBusyUid) return;
    setUserBusyUid(uid);
    setFeedbackBanner(null);
    try {
      const current = moderationMap.get(uid);
      const nextFlags = incrementFlags
        ? (current?.flagsCount || 0) + 1
        : nextStatus === 'active'
        ? current?.flagsCount || 0
        : current?.flagsCount || 0;
      const saved = await updateUserModerationByBureaucrat({
        uid,
        displayName,
        status: nextStatus,
        flagsCount: nextFlags,
        lastIncidentReason: reason || current?.lastIncidentReason || '',
        note: current?.note || '',
      });
      setModerationMap((prev) => {
        const next = new Map(prev);
        next.set(uid, saved);
        return next;
      });
      setFeedbackBanner({
        kind: 'success',
        text: `Conta de ${displayName} atualizada para "${
          nextStatus === 'suspended'
            ? 'Suspensa'
            : nextStatus === 'flagged'
            ? 'Sinalizada'
            : 'Ativa'
        }".`,
      });
    } catch (error) {
      setFeedbackBanner({
        kind: 'error',
        text: formatFirebaseUploadError(error, 'world_online'),
      });
    } finally {
      setUserBusyUid(null);
    }
  };

  const handleSaveEditedModUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingModUser || !isBureaucrat) return;
    setUserBusyUid(editingModUser.uid);
    setFeedbackBanner(null);
    try {
      const saved = await updateUserModerationByBureaucrat(editingModUser);
      setModerationMap((prev) => {
        const next = new Map(prev);
        next.set(editingModUser.uid, saved);
        return next;
      });
      setEditingModUser(null);
      setFeedbackBanner({
        kind: 'success',
        text: `Registro administrativo de ${saved.displayName} salvo com sucesso.`,
      });
    } catch (error) {
      setFeedbackBanner({
        kind: 'error',
        text: formatFirebaseUploadError(error, 'world_online'),
      });
    } finally {
      setUserBusyUid(null);
    }
  };

  // --- Handlers: Anti-Cheat Bots & Incidents ---
  const handleSaveBotConfig = async () => {
    if (!isBureaucrat || botSaving) return;
    setBotSaving(true);
    setFeedbackBanner(null);
    try {
      const saved = await saveAntiCheatBotConfigByBureaucrat(draftBotConfig);
      setDraftBotConfig(saved);
      onBotConfigUpdated(saved);
      setFeedbackBanner({
        kind: 'success',
        text: 'Políticas e limites dos bots de patrulha salvos no servidor.',
      });
    } catch (error) {
      setFeedbackBanner({
        kind: 'error',
        text: formatFirebaseUploadError(error, 'world_online'),
      });
    } finally {
      setBotSaving(false);
    }
  };

  const handleExecutePatrolNow = async () => {
    if (!isBureaucrat || patrolRunning) return;
    setPatrolRunning(true);
    setFeedbackBanner(null);
    try {
      const result = await onRunBotPatrolNow();
      await loadAllAdminData();
      setFeedbackBanner({
        kind: 'success',
        text: `Patrulha concluída: ${result.summary}`,
      });
    } catch (error) {
      setFeedbackBanner({
        kind: 'error',
        text: formatFirebaseUploadError(error, 'world_online'),
      });
    } finally {
      setPatrolRunning(false);
    }
  };

  const handleReviewIncident = async (
    incident: AntiCheatIncidentRecord,
    nextStatus: AntiCheatIncidentStatus,
    userAction?: 'flag' | 'suspend'
  ) => {
    if (!isBureaucrat || incidentBusyId) return;
    setIncidentBusyId(incident.incidentId);
    setFeedbackBanner(null);
    try {
      const updated = await reviewAntiCheatIncidentByBureaucrat({
        incident,
        nextStatus,
      });
      setIncidents((prev) =>
        prev.map((item) => (item.incidentId === updated.incidentId ? updated : item))
      );

      if (
        userAction &&
        incident.targetUid &&
        incident.targetUid !== 'local_session' &&
        incident.targetUid !== 'local_ranking'
      ) {
        const currentMod = moderationMap.get(incident.targetUid);
        const modSaved = await updateUserModerationByBureaucrat({
          uid: incident.targetUid,
          displayName: incident.targetName,
          status: userAction === 'suspend' ? 'suspended' : 'flagged',
          flagsCount: (currentMod?.flagsCount || 0) + 1,
          lastIncidentReason: incident.details.slice(0, 240),
          note: currentMod?.note || '',
        });
        setModerationMap((prev) => {
          const next = new Map(prev);
          next.set(modSaved.uid, modSaved);
          return next;
        });
      }

      setFeedbackBanner({
        kind: 'success',
        text: `Incidente ${incident.stageTitle} marcado como "${
          nextStatus === 'confirmed_cheat'
            ? 'Trapaça Confirmada'
            : nextStatus === 'false_positive'
            ? 'Falso Positivo'
            : 'Resolvido'
        }".`,
      });
    } catch (error) {
      setFeedbackBanner({
        kind: 'error',
        text: formatFirebaseUploadError(error, 'world_online'),
      });
    } finally {
      setIncidentBusyId(null);
    }
  };

  const handleDeleteIncident = async (incident: AntiCheatIncidentRecord) => {
    if (!isBureaucrat || incidentBusyId) return;
    setIncidentBusyId(incident.incidentId);
    setFeedbackBanner(null);
    try {
      await deleteAntiCheatIncidentByBureaucrat(incident);
      setIncidents((prev) => prev.filter((item) => item.incidentId !== incident.incidentId));
      setFeedbackBanner({
        kind: 'success',
        text: 'Registro de incidente removido.',
      });
    } catch (error) {
      setFeedbackBanner({
        kind: 'error',
        text: formatFirebaseUploadError(error, 'world_online'),
      });
    } finally {
      setIncidentBusyId(null);
    }
  };

  // --- Restricted Gate for Non-Bureaucrats / Logged Out ---
  if (!isSignedIn || !isBureaucrat) {
    return (
      <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-stone-950/95 text-stone-100">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Acesso Restrito — Portal Burocrata"
          className="w-full max-w-lg rounded-xl bg-stone-900 border border-stone-700 p-6 shadow-2xl space-y-5"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-lg font-bold text-stone-100">
                Página Exclusiva dos Administradores Burocratas
              </h1>
              <p className="mt-1.5 text-sm text-stone-300 leading-relaxed">
                {!isSignedIn
                  ? 'Esta área gerencia contas de usuários, extensões do jogo e bots automáticos anti-trapaça. Entre com uma conta Google verificada com permissão de burocrata.'
                  : 'Sua conta Google atual não possui autorização de administrador burocrata nas regras de segurança do Firebase.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-stone-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-sm font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao Jogo</span>
            </button>

            {!isSignedIn && (
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthBusy(true);
                  try {
                    await onSignInGoogle();
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'Conectando...' : 'Entrar com Google'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Portal Administrativo dos Burocratas"
      className="fixed inset-0 z-[75] flex flex-col lg:flex-row bg-stone-950 text-stone-100 overflow-hidden"
    >
      {/* Left Sidebar Navigation */}
      <aside className="w-full lg:w-64 shrink-0 bg-stone-900 border-b lg:border-b-0 lg:border-r border-stone-800 flex flex-col justify-between p-4 gap-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <h1 className="text-sm font-bold tracking-tight text-stone-100 truncate">
                  Central Burocrata
                </h1>
                <p className="text-xs text-stone-400 truncate">
                  {currentUserName || 'Administrador Verificado'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden min-h-[44px] px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold text-stone-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
          </div>

          <nav
            aria-label="Seções administrativas"
            className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0"
          >
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition whitespace-nowrap shrink-0 ${
                activeSection === 'overview'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Activity className="w-4 h-4 shrink-0" />
                <span>Visão Geral</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('users')}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition whitespace-nowrap shrink-0 ${
                activeSection === 'users'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Users className="w-4 h-4 shrink-0" />
                <span>Usuários</span>
              </span>
              <span className="text-xs font-mono tabular-nums opacity-80">
                {metrics.totalUsers}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('extensions')}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition whitespace-nowrap shrink-0 ${
                activeSection === 'extensions'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Puzzle className="w-4 h-4 shrink-0" />
                <span>Extensões</span>
              </span>
              <span className="text-xs font-mono tabular-nums opacity-80">
                {enabledExtensionsCount}/{GAME_EXTENSIONS_CATALOG.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('database')}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition whitespace-nowrap shrink-0 ${
                activeSection === 'database'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Database className="w-4 h-4 shrink-0" />
                <span>Banco Firebase</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('mapAudit')}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition whitespace-nowrap shrink-0 ${
                activeSection === 'mapAudit'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Diagnóstico Mapas</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('bots')}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition whitespace-nowrap shrink-0 ${
                activeSection === 'bots'
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Bot className="w-4 h-4 shrink-0" />
                <span>Bots Anti-Trapaça</span>
              </span>
              {metrics.openIncidents > 0 && (
                <span className="text-xs font-mono tabular-nums font-bold">
                  {metrics.openIncidents}
                </span>
              )}
            </button>
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-2 pt-3 border-t border-stone-800">
          <button
            type="button"
            disabled={patrolRunning}
            onClick={() => void handleExecutePatrolNow()}
            className="min-h-[44px] w-full px-3.5 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-100 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Bot className={`w-4 h-4 text-amber-400 ${patrolRunning ? 'animate-spin' : ''}`} />
            <span>{patrolRunning ? 'Patrulhando...' : 'Executar Patrulha Agora'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full px-3.5 py-2 rounded-lg bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar ao Jogo</span>
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Bar Contract */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 bg-stone-900/70 border-b border-stone-800">
          <div className="text-xs sm:text-sm text-stone-300 font-medium truncate">
            <span>Administração</span>
            <span className="mx-2 text-stone-600">/</span>
            <span className="text-stone-100 font-semibold">
              {activeSection === 'overview'
                ? 'Visão Geral e Patrulha'
                : activeSection === 'users'
                ? 'Gestão de Usuários'
                : activeSection === 'extensions'
                ? 'Sistema / Extensões / Extensões'
                : activeSection === 'database'
                ? 'Gerenciamento do Banco Firebase'
                : activeSection === 'mapAudit'
                ? 'Diagnóstico de Configuração dos Mapas'
                : 'Bots Anti-Trapaça e Incidentes'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={loadingCloudData}
              onClick={() => void loadAllAdminData()}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingCloudData ? 'animate-spin' : ''}`} />
              <span>{loadingCloudData ? 'Atualizando...' : 'Atualizar Dados'}</span>
            </button>

            <button
              type="button"
              disabled={patrolRunning}
              onClick={() => void handleExecutePatrolNow()}
              className="lg:hidden min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{patrolRunning ? 'Varrida...' : 'Patrulhar'}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {cloudError && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/60 bg-red-950/60 px-4 py-3 text-xs sm:text-sm text-red-100 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
              <span>{cloudError}</span>
            </div>
          )}

          {feedbackBanner && (
            <div
              role={feedbackBanner.kind === 'error' ? 'alert' : 'status'}
              className={`rounded-lg border px-4 py-3 text-xs sm:text-sm flex items-start justify-between gap-3 ${
                feedbackBanner.kind === 'error'
                  ? 'border-red-500/60 bg-red-950/60 text-red-100'
                  : 'border-emerald-500/60 bg-emerald-950/60 text-emerald-100'
              }`}
            >
              <div className="flex items-start gap-2">
                {feedbackBanner.kind === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                )}
                <span>{feedbackBanner.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackBanner(null)}
                className="text-xs font-semibold underline shrink-0 cursor-pointer"
              >
                Dispensar
              </button>
            </div>
          )}

          {/* SECTION 1: OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl bg-stone-900 border border-stone-800 p-4">
                  <div className="text-xs text-stone-400">Usuários na Plataforma</div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-stone-100">
                    {metrics.totalUsers}
                  </div>
                  <div className="mt-1 text-xs text-stone-400 tabular-nums">
                    {metrics.flaggedUsers} sinalizados · {metrics.suspendedUsers} suspensos
                  </div>
                </div>

                <div className="rounded-xl bg-stone-900 border border-stone-800 p-4">
                  <div className="text-xs text-stone-400">Extensões Ativas</div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-stone-100">
                    {enabledExtensionsCount}/{GAME_EXTENSIONS_CATALOG.length}
                  </div>
                  <div
                    className={`mt-1 text-xs ${
                      extensionsState.loaded ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {extensionsState.loaded
                      ? extensionsState.publishedOnServer === false
                        ? 'Ativas (padrão · aguardando publicação)'
                        : 'Publicadas no servidor'
                      : 'Aguardando publicação'}
                  </div>
                </div>

                <div className="rounded-xl bg-stone-900 border border-stone-800 p-4">
                  <div className="text-xs text-stone-400">Bots de Patrulha Ativos</div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-stone-100">
                    {draftBotConfig.patrolActive ? `${metrics.activeBotsCount}/3` : 'Pausado'}
                  </div>
                  <div className="mt-1 text-xs text-stone-400 tabular-nums">
                    Ciclo a cada {draftBotConfig.patrolIntervalSec}s
                  </div>
                </div>

                <div className="rounded-xl bg-stone-900 border border-stone-800 p-4">
                  <div className="text-xs text-stone-400">Alertas Anti-Trapaça Abertos</div>
                  <div
                    className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                      metrics.openIncidents > 0 ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {metrics.openIncidents}
                  </div>
                  <div className="mt-1 text-xs text-stone-400 tabular-nums">
                    {metrics.scoreAlerts} pontuação · {metrics.timeAlerts} tempo de fase
                  </div>
                </div>
              </div>

              {/* Patrol summary & quick actions */}
              <div className="rounded-xl bg-stone-900 border border-stone-800 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-stone-100">
                      Patrulha Automática Contra Trapaças
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-stone-300">
                      {lastPatrolResult?.summary || draftBotConfig.lastPatrolSummary}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={patrolRunning}
                      onClick={() => void handleExecutePatrolNow()}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Bot className="w-4 h-4" />
                      <span>{patrolRunning ? 'Executando...' : 'Executar Patrulha Agora'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection('bots')}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Configurar Bots e Ver Alertas
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-stone-800">
                  {PATROL_BOT_CATALOG.map((bot) => {
                    const active =
                      bot.id === 'score_sentinel'
                        ? draftBotConfig.patrolActive && draftBotConfig.scoreBotEnabled
                        : bot.id === 'stage_time_watchdog'
                        ? draftBotConfig.patrolActive && draftBotConfig.timeBotEnabled
                        : draftBotConfig.patrolActive && draftBotConfig.integrityBotEnabled;
                    return (
                      <div
                        key={bot.id}
                        className="rounded-lg bg-stone-950/60 border border-stone-800 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-stone-100">
                            {bot.name}
                          </span>
                          <span
                            className={`text-xs font-semibold flex items-center gap-1 ${
                              active ? 'text-emerald-300' : 'text-stone-400'
                            }`}
                          >
                            {active ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            <span>{active ? 'Ativo' : 'Desativado'}</span>
                          </span>
                        </div>
                        <p className="text-xs text-stone-400 leading-relaxed">{bot.role}</p>
                        <div className="text-[11px] text-stone-400 font-mono">
                          Foco: {bot.targetAnomaly}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Latest Open Incidents Preview */}
              <div className="rounded-xl bg-stone-900 border border-stone-800 p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-stone-100">
                    Ocorrências Recentes Detectadas pelos Bots
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('bots')}
                    className="text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                  >
                    Ver todas ({incidents.length})
                  </button>
                </div>

                {incidents.length === 0 ? (
                  <p className="text-sm text-stone-400 py-3">
                    Nenhuma pontuação suspeita ou tempo de fase anômalo detectado até o momento.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-800">
                    {incidents.slice(0, 5).map((inc) => (
                      <div
                        key={inc.incidentId}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
                            <span
                              className={`font-semibold ${
                                inc.severity === 'critical'
                                  ? 'text-red-300'
                                  : inc.severity === 'high'
                                  ? 'text-amber-300'
                                  : 'text-sky-300'
                              }`}
                            >
                              {inc.category === 'suspicious_clear_time'
                                ? 'Tempo de Fase Suspeito'
                                : inc.category === 'suspicious_score'
                                ? 'Pontuação Suspeita'
                                : 'Integridade'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-stone-200 font-medium">{inc.targetName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{inc.stageTitle}</span>
                          </div>
                          <p className="mt-1 text-xs text-stone-300">{inc.details}</p>
                        </div>

                        <span className="text-xs font-mono text-stone-400 shrink-0 tabular-nums">
                          {inc.status === 'open'
                            ? 'Aberto'
                            : inc.status === 'confirmed_cheat'
                            ? 'Trapaça confirmada'
                            : inc.status === 'false_positive'
                            ? 'Falso positivo'
                            : 'Resolvido'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: USERS MANAGEMENT */}
          {activeSection === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Buscar usuário por nome, UID ou e-mail mascarado..."
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5 bg-stone-900 border border-stone-800 p-1 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'active', label: 'Ativos' },
                      { id: 'flagged', label: 'Sinalizados' },
                      { id: 'suspended', label: 'Suspensos' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setUserStatusFilter(tab.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                        userStatusFilter === tab.id
                          ? 'bg-amber-500 text-stone-950'
                          : 'text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {editingModUser && (
                <form
                  onSubmit={handleSaveEditedModUser}
                  className="rounded-xl bg-stone-900 border border-amber-500/60 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-stone-100">
                      Editar Situação Administrativa — {editingModUser.displayName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingModUser(null)}
                      className="text-xs text-stone-400 hover:text-stone-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-stone-400 mb-1">Status da Conta</label>
                      <select
                        value={editingModUser.status}
                        onChange={(e) =>
                          setEditingModUser({
                            ...editingModUser,
                            status: e.target.value as UserModerationStatus,
                          })
                        }
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm text-stone-100"
                      >
                        <option value="active">Ativa</option>
                        <option value="flagged">Sinalizada (Observação)</option>
                        <option value="suspended">Suspensa (Bloqueio Online)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs text-stone-400 mb-1">
                        Alertas Acumulados
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={9999}
                        value={editingModUser.flagsCount}
                        onChange={(e) =>
                          setEditingModUser({
                            ...editingModUser,
                            flagsCount: Math.max(0, Math.min(9999, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm font-mono tabular-nums text-stone-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-stone-400 mb-1">
                        Motivo Recente
                      </label>
                      <input
                        type="text"
                        maxLength={240}
                        value={editingModUser.lastIncidentReason}
                        onChange={(e) =>
                          setEditingModUser({
                            ...editingModUser,
                            lastIncidentReason: e.target.value.slice(0, 240),
                          })
                        }
                        placeholder="Ex: Pontuação atípica no modo 7 mundos"
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm text-stone-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-stone-400 mb-1">
                      Nota Interna do Burocrata (máx. 300)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={editingModUser.note}
                      onChange={(e) =>
                        setEditingModUser({
                          ...editingModUser,
                          note: e.target.value.slice(0, 300),
                        })
                      }
                      placeholder="Observação de moderação..."
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm text-stone-100"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={userBusyUid === editingModUser.uid}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>Salvar Situação</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl bg-stone-900 border border-stone-800 overflow-x-auto">
                {loadingCloudData && mergedUserRows.length === 0 ? (
                  <div className="p-6 text-sm text-stone-400">
                    Carregando perfis de usuários do Firestore...
                  </div>
                ) : mergedUserRows.length === 0 ? (
                  <div className="p-6 text-sm text-stone-400">
                    Nenhum usuário encontrado com os filtros atuais.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-stone-800 text-stone-400 text-xs">
                        <th className="py-3 px-4 font-semibold">Usuário</th>
                        <th className="py-3 px-4 font-semibold">Contato (LGPD)</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Alertas</th>
                        <th className="py-3 px-4 font-semibold text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800">
                      {mergedUserRows.map((row) => {
                        const effStatus: UserModerationStatus =
                          row.moderation?.status || 'active';
                        const flags = row.moderation?.flagsCount || 0;
                        const busy = userBusyUid === row.uid;
                        return (
                          <tr key={row.uid} className="hover:bg-stone-800/40">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-stone-100">
                                {row.displayName}
                              </div>
                              <div className="text-[11px] font-mono text-stone-400 truncate max-w-[200px]">
                                {row.uid}
                              </div>
                            </td>

                            <td className="py-3 px-4 text-xs text-stone-300">
                              <div>{row.emailMasked}</div>
                              <div className="text-[11px] text-stone-400">
                                {row.preferredCharacter === 'wazzima' ? 'WazzimaGiygg' : 'Mario'} ·{' '}
                                LGPD: {row.lgpdConsentStatus}
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                  effStatus === 'suspended'
                                    ? 'text-red-300'
                                    : effStatus === 'flagged'
                                    ? 'text-amber-300'
                                    : 'text-emerald-300'
                                }`}
                              >
                                {effStatus === 'suspended' ? (
                                  <ShieldBan className="w-3.5 h-3.5" />
                                ) : effStatus === 'flagged' ? (
                                  <Flag className="w-3.5 h-3.5" />
                                ) : (
                                  <UserCheck className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {effStatus === 'suspended'
                                    ? 'Suspensa'
                                    : effStatus === 'flagged'
                                    ? 'Sinalizada'
                                    : 'Ativa'}
                                </span>
                              </span>
                              {row.moderation?.lastIncidentReason && (
                                <div className="text-[11px] text-stone-400 truncate max-w-[220px]">
                                  {row.moderation.lastIncidentReason}
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-4 text-right font-mono tabular-nums text-stone-200">
                              {flags}
                            </td>

                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setEditingModUser({
                                      uid: row.uid,
                                      displayName: row.displayName,
                                      status: effStatus,
                                      flagsCount: flags,
                                      lastIncidentReason:
                                        row.moderation?.lastIncidentReason || '',
                                      note: row.moderation?.note || '',
                                    })
                                  }
                                  className="min-h-[38px] px-2.5 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  Detalhes
                                </button>

                                {effStatus !== 'suspended' ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleQuickModeration(
                                        row.uid,
                                        row.displayName,
                                        'suspended',
                                        'Suspensão aplicada no Painel Burocrata',
                                        true
                                      )
                                    }
                                    className="min-h-[38px] px-2.5 py-1.5 rounded-md bg-red-950/70 hover:bg-red-900 border border-red-700/60 text-red-200 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Suspender
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleQuickModeration(
                                        row.uid,
                                        row.displayName,
                                        'active',
                                        'Conta reativada por administrador burocrata',
                                        false
                                      )
                                    }
                                    className="min-h-[38px] px-2.5 py-1.5 rounded-md bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-200 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Reativar
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* SECTION 3: EXTENSIONS MANAGEMENT */}
          {activeSection === 'extensions' && (
            <div className="space-y-4">
              {!extensionsState.loaded && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-500/70 bg-amber-950/70 px-4 py-3 text-xs sm:text-sm text-amber-100 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    As extensões ainda não estão publicadas no servidor ou falharam ao carregar.
                    Publique agora para que todos os jogadores recebam a configuração oficial ao entrar.
                  </span>
                </div>
              )}

              {disabledCriticalExtensions.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-500/60 bg-amber-950/50 px-4 py-3 text-xs sm:text-sm text-amber-100"
                >
                  <strong>Atenção:</strong> {disabledCriticalExtensions.length}{' '}
                  extensão(ões) essencial(is) desativada(s) ({disabledCriticalExtensions.map((e) => e.name).join(', ')}).
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 bg-stone-900 border border-stone-800 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setExtDisplayMode('explorer')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                      extDisplayMode === 'explorer'
                        ? 'bg-amber-500 text-stone-950'
                        : 'text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    <FolderTree className="w-3.5 h-3.5" />
                    <span>Navegador Sistema</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExtDisplayMode('list')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                      extDisplayMode === 'list'
                        ? 'bg-amber-500 text-stone-950'
                        : 'text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    Lista Rápida
                  </button>
                </div>

                {extDisplayMode === 'list' && (
                  <div className="flex flex-wrap items-center gap-1.5 bg-stone-900 border border-stone-800 p-1 rounded-lg">
                    {EXT_CATEGORY_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setExtCategory(tab.id)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                          extCategory === tab.id
                            ? 'bg-amber-500 text-stone-950'
                            : 'text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                {extDisplayMode === 'list' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(extBusyKey)}
                      onClick={async () => {
                        const minimal = { ...draftExtStates };
                        for (const ext of GAME_EXTENSIONS_CATALOG) {
                          if (!ext.critical) minimal[ext.id] = false;
                        }
                        await persistExt(
                          minimal,
                          draftExtNotes,
                          'minimal',
                          'Apenas extensões essenciais mantidas ativas.'
                        );
                      }}
                      className="min-h-[42px] px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      Só Essenciais
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(extBusyKey)}
                      onClick={() =>
                        void persistExt(
                          { ...DEFAULT_GAME_EXTENSION_STATES },
                          draftExtNotes,
                          'enable_all',
                          'Todas as extensões foram ativadas e publicadas no servidor.'
                        )
                      }
                      className="min-h-[42px] px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {extensionsState.loaded && extensionsState.publishedOnServer !== false
                        ? 'Ativar Todas'
                        : 'Publicar e Ativar Todas'}
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(extBusyKey)}
                      onClick={() => void onReloadExtensions()}
                      className="min-h-[42px] px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Recarregar</span>
                    </button>
                  </div>
                )}
              </div>

              {extDisplayMode === 'explorer' ? (
                <ExtensionsOsExplorer
                  states={draftExtStates}
                  notes={draftExtNotes}
                  updatedAtMs={extensionsState.updatedAtMs}
                  publishedOnServer={extensionsState.publishedOnServer}
                  loaded={extensionsState.loaded}
                  isBureaucrat={isBureaucrat}
                  busyKey={extBusyKey}
                  onPersistExtensions={persistExt}
                  onReload={async () => {
                    await onReloadExtensions();
                  }}
                />
              ) : (
                <div className="space-y-2.5">
                  {filteredExtensions.map((ext) => {
                    const enabled = isExtensionEnabled(draftExtStates, ext.id);
                    const busy = extBusyKey === ext.id;
                    return (
                      <div
                        key={ext.id}
                        className="rounded-xl bg-stone-900 border border-stone-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-stone-100">{ext.name}</h3>
                            <span className="text-xs text-stone-400 font-mono tabular-nums">
                              v{ext.version}
                            </span>
                            <span className="text-xs text-stone-400">
                              · Arquivo de Aplicação Editável
                            </span>
                            {ext.critical && (
                              <span className="text-xs text-amber-300 font-medium">· Essencial</span>
                            )}
                          </div>
                          <p className="text-xs text-stone-300 leading-relaxed">{ext.description}</p>
                          {!enabled && (
                            <p className="text-xs text-amber-300">
                              Impacto desativada: {ext.impactWhenDisabled}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0 justify-end">
                          <span
                            className={`text-xs font-semibold flex items-center gap-1.5 ${
                              enabled ? 'text-emerald-300' : 'text-red-300'
                            }`}
                          >
                            {enabled ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <XCircle className="w-4 h-4" />
                            )}
                            <span>{enabled ? 'Ativa' : 'Desativada'}</span>
                          </span>

                          <button
                            type="button"
                            disabled={Boolean(extBusyKey)}
                            onClick={() => void handleToggleExt(ext.id)}
                            aria-pressed={enabled}
                            className={`min-h-[44px] min-w-[116px] px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                              enabled
                                ? 'bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-100'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{busy ? 'Salvando...' : enabled ? 'Desativar' : 'Ativar'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="rounded-xl bg-stone-900 border border-stone-800 p-4 space-y-2.5">
                <label className="block text-xs font-semibold text-stone-300">
                  Observação Administrativa de Extensões (máx. {GAME_EXTENSIONS_NOTES_MAX_LEN})
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={GAME_EXTENSIONS_NOTES_MAX_LEN}
                    value={draftExtNotes}
                    onChange={(e) => setDraftExtNotes(e.target.value.slice(0, GAME_EXTENSIONS_NOTES_MAX_LEN))}
                    placeholder="Ex: Manutenção temporária no World Online..."
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm text-stone-100"
                  />
                  <button
                    type="button"
                    disabled={Boolean(extBusyKey)}
                    onClick={() =>
                      void persistExt(
                        draftExtStates,
                        draftExtNotes,
                        'notes',
                        'Observação das extensões salva no servidor.'
                      )
                    }
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-100 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    Salvar Nota
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3.5: FIREBASE DATABASE OS FILE EXPLORER */}
          {activeSection === 'database' && (
            <div className="space-y-4">
              <FirebaseDatabaseExplorer
                isBureaucrat={isBureaucrat}
                onDataMutated={() => void loadAllAdminData()}
              />
            </div>
          )}

          {/* SECTION 3.7: MAP CONFIGURATION AUDIT (GEW.12.C.1634.7EA) */}
          {activeSection === 'mapAudit' && (
            <div className="space-y-4">
              <MapConfigAuditPanel />
            </div>
          )}

          {/* SECTION 4: ANTI-CHEAT BOTS & SUSPICIOUS SCORES / CLEAR TIMES */}
          {activeSection === 'bots' && (
            <div className="space-y-6">
              {/* Patrol Bots Settings */}
              <div className="rounded-xl bg-stone-900 border border-stone-800 p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-800">
                  <div>
                    <h2 className="text-base font-bold text-stone-100">
                      Configuração dos Bots Automáticos Anti-Trapaça
                    </h2>
                    <p className="mt-1 text-xs text-stone-400">
                      Monitoramento em tempo real e patrulha periódica para pontuações suspeitas e
                      tempos de finalização de fase impossíveis.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftBotConfig((prev) => ({
                          ...prev,
                          patrolActive: !prev.patrolActive,
                        }))
                      }
                      aria-pressed={draftBotConfig.patrolActive}
                      className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                        draftBotConfig.patrolActive
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                      <span>
                        {draftBotConfig.patrolActive
                          ? 'Patrulha Automática: ATIVA'
                          : 'Patrulha Automática: PAUSADA'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={botSaving}
                      onClick={() => void handleSaveBotConfig()}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Save className="w-4 h-4" />
                      <span>{botSaving ? 'Salvando...' : 'Salvar Regras dos Bots'}</span>
                    </button>
                  </div>
                </div>

                {/* Global Bot Tuning */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="rounded-lg bg-stone-950/60 border border-stone-800 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-amber-400" />
                        <h3 className="text-sm font-bold text-stone-100">
                          Bot de Pontuações Suspeitas
                        </h3>
                      </div>
                      <input
                        type="checkbox"
                        checked={draftBotConfig.scoreBotEnabled}
                        onChange={(e) =>
                          setDraftBotConfig((p) => ({ ...p, scoreBotEnabled: e.target.checked }))
                        }
                        aria-label="Ativar Bot de Pontuações Suspeitas"
                        className="w-5 h-5 accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <label className="block">
                        <span className="text-stone-400">Máx. Pontos por Partida (Run)</span>
                        <input
                          type="number"
                          min={10000}
                          max={10000000}
                          step={5000}
                          value={draftBotConfig.maxSingleRunScore}
                          onChange={(e) =>
                            setDraftBotConfig((p) => ({
                              ...p,
                              maxSingleRunScore: Math.max(
                                10000,
                                Math.min(10000000, Number(e.target.value) || 250000)
                              ),
                            }))
                          }
                          className="mt-1 w-full min-h-[40px] px-3 py-1.5 rounded-md bg-stone-900 border border-stone-700 font-mono tabular-nums text-stone-100"
                        />
                      </label>

                      <label className="block">
                        <span className="text-stone-400">Máx. Ganho em 1 Fase (Delta)</span>
                        <input
                          type="number"
                          min={5000}
                          max={5000000}
                          step={1000}
                          value={draftBotConfig.maxStageScoreDelta}
                          onChange={(e) =>
                            setDraftBotConfig((p) => ({
                              ...p,
                              maxStageScoreDelta: Math.max(
                                5000,
                                Math.min(5000000, Number(e.target.value) || 60000)
                              ),
                            }))
                          }
                          className="mt-1 w-full min-h-[40px] px-3 py-1.5 rounded-md bg-stone-900 border border-stone-700 font-mono tabular-nums text-stone-100"
                        />
                      </label>

                      <label className="block">
                        <span className="text-stone-400">Taxa Máxima (Pontos/Segundo)</span>
                        <input
                          type="number"
                          min={100}
                          max={50000}
                          step={100}
                          value={draftBotConfig.maxPointsPerSecond}
                          onChange={(e) =>
                            setDraftBotConfig((p) => ({
                              ...p,
                              maxPointsPerSecond: Math.max(
                                100,
                                Math.min(50000, Number(e.target.value) || 1800)
                              ),
                            }))
                          }
                          className="mt-1 w-full min-h-[40px] px-3 py-1.5 rounded-md bg-stone-900 border border-stone-700 font-mono tabular-nums text-stone-100"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="rounded-lg bg-stone-950/60 border border-stone-800 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-400" />
                        <h3 className="text-sm font-bold text-stone-100">
                          Bot de Tempo de Fase Suspeito
                        </h3>
                      </div>
                      <input
                        type="checkbox"
                        checked={draftBotConfig.timeBotEnabled}
                        onChange={(e) =>
                          setDraftBotConfig((p) => ({ ...p, timeBotEnabled: e.target.checked }))
                        }
                        aria-label="Ativar Bot de Tempo de Finalização de Fase"
                        className="w-5 h-5 accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <label className="block">
                        <span className="text-stone-400">Tempo Mínimo de Conclusão (segundos)</span>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          step={0.5}
                          value={draftBotConfig.minStageClearSec}
                          onChange={(e) =>
                            setDraftBotConfig((p) => ({
                              ...p,
                              minStageClearSec: Math.max(
                                1,
                                Math.min(120, Number(e.target.value) || 7)
                              ),
                            }))
                          }
                          className="mt-1 w-full min-h-[40px] px-3 py-1.5 rounded-md bg-stone-900 border border-stone-700 font-mono tabular-nums text-stone-100"
                        />
                      </label>

                      <label className="block">
                        <span className="text-stone-400">Ritmo Máximo Plausível (blocos/s)</span>
                        <input
                          type="number"
                          min={5}
                          max={100}
                          step={1}
                          value={draftBotConfig.maxClearTilesPerSec}
                          onChange={(e) =>
                            setDraftBotConfig((p) => ({
                              ...p,
                              maxClearTilesPerSec: Math.max(
                                5,
                                Math.min(100, Number(e.target.value) || 16)
                              ),
                            }))
                          }
                          className="mt-1 w-full min-h-[40px] px-3 py-1.5 rounded-md bg-stone-900 border border-stone-700 font-mono tabular-nums text-stone-100"
                        />
                      </label>

                      <p className="text-[11px] text-stone-400 leading-relaxed pt-1">
                        Compara a largura da fase em blocos com a duração real e detecta relógio
                        adulterado acima do limite.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg bg-stone-950/60 border border-stone-800 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Bot className="w-4 h-4 text-amber-400" />
                        <h3 className="text-sm font-bold text-stone-100">
                          Patrulha Automática e Integridade
                        </h3>
                      </div>
                      <input
                        type="checkbox"
                        checked={draftBotConfig.integrityBotEnabled}
                        onChange={(e) =>
                          setDraftBotConfig((p) => ({
                            ...p,
                            integrityBotEnabled: e.target.checked,
                          }))
                        }
                        aria-label="Ativar Patrulheiro de Integridade"
                        className="w-5 h-5 accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <label className="block">
                        <span className="text-stone-400">Intervalo Automático (segundos)</span>
                        <input
                          type="number"
                          min={15}
                          max={3600}
                          step={15}
                          value={draftBotConfig.patrolIntervalSec}
                          onChange={(e) =>
                            setDraftBotConfig((p) => ({
                              ...p,
                              patrolIntervalSec: Math.max(
                                15,
                                Math.min(3600, Number(e.target.value) || 60)
                              ),
                            }))
                          }
                          className="mt-1 w-full min-h-[40px] px-3 py-1.5 rounded-md bg-stone-900 border border-stone-700 font-mono tabular-nums text-stone-100"
                        />
                      </label>

                      <label className="flex items-center gap-2 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftBotConfig.autoFlagOnCritical}
                          onChange={(e) =>
                            setDraftBotConfig((p) => ({
                              ...p,
                              autoFlagOnCritical: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 accent-amber-500 cursor-pointer"
                        />
                        <span className="text-stone-300">
                          Recomendar sinalização imediata em alertas críticos
                        </span>
                      </label>

                      <div className="pt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBotConfig({
                              ...DEFAULT_ANTI_CHEAT_BOT_CONFIG,
                              lastPatrolSummary: draftBotConfig.lastPatrolSummary,
                              lastPatrolAtMs: draftBotConfig.lastPatrolAtMs,
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-md bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 text-xs cursor-pointer"
                        >
                          Restaurar Padrões
                        </button>

                        <button
                          type="button"
                          disabled={patrolRunning}
                          onClick={() => void handleExecutePatrolNow()}
                          className="min-h-[38px] px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {patrolRunning ? 'Varrida...' : 'Varrer Agora'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Incidents Queue */}
              <div className="rounded-xl bg-stone-900 border border-stone-800 p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-stone-100">
                      Ocorrências de Trapaça, Pontuação Suspeita e Tempo de Fase
                    </h2>
                    <p className="text-xs text-stone-400">
                      {filteredIncidents.length} registro(s) exibido(s)
                    </p>
                  </div>

                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={incidentSearch}
                      onChange={(e) => setIncidentSearch(e.target.value)}
                      placeholder="Filtrar por jogador, fase ou detalhe..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-sm text-stone-100 placeholder:text-stone-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 bg-stone-950/70 border border-stone-800 p-1 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'open', label: 'Abertos' },
                      { id: 'suspicious_score', label: 'Pontuação Suspeita' },
                      { id: 'suspicious_clear_time', label: 'Tempo de Fase' },
                      { id: 'confirmed_cheat', label: 'Confirmados' },
                      { id: 'resolved', label: 'Resolvidos' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setIncidentFilter(tab.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                        incidentFilter === tab.id
                          ? 'bg-amber-500 text-stone-950'
                          : 'text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {filteredIncidents.length === 0 ? (
                  <div className="py-8 text-center text-sm text-stone-400 space-y-2">
                    <p>Nenhum incidente encontrado para o filtro selecionado.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredIncidents.map((inc) => {
                      const busy = incidentBusyId === inc.incidentId;
                      return (
                        <div
                          key={inc.incidentId}
                          className="rounded-lg bg-stone-950/60 border border-stone-800 p-4 space-y-3"
                        >
                          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span
                                  className={`font-bold ${
                                    inc.severity === 'critical'
                                      ? 'text-red-300'
                                      : inc.severity === 'high'
                                      ? 'text-amber-300'
                                      : 'text-sky-300'
                                  }`}
                                >
                                  {inc.severity === 'critical'
                                    ? 'CRÍTICO'
                                    : inc.severity === 'high'
                                    ? 'ALTO'
                                    : 'MÉDIO'}
                                </span>
                                <span aria-hidden="true" className="text-stone-600">
                                  ·
                                </span>
                                <span className="font-semibold text-stone-100">
                                  {inc.category === 'suspicious_clear_time'
                                    ? 'Tempo de Finalização Suspeito'
                                    : inc.category === 'suspicious_score'
                                    ? 'Pontuação Suspeita'
                                    : 'Integridade de Estado'}
                                </span>
                                <span aria-hidden="true" className="text-stone-600">
                                  ·
                                </span>
                                <span className="text-stone-300">{inc.targetName}</span>
                                <span aria-hidden="true" className="text-stone-600">
                                  ·
                                </span>
                                <span className="font-mono text-stone-400">{inc.stageTitle}</span>
                              </div>

                              <p className="text-xs sm:text-sm text-stone-200 leading-relaxed">
                                {inc.details}
                              </p>

                              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-stone-400">
                                <span>Pontos: {inc.score.toLocaleString('pt-BR')}</span>
                                <span>Delta: +{inc.scoreDelta.toLocaleString('pt-BR')}</span>
                                <span>
                                  Tempo: {inc.clearDurationSec.toFixed(1)}s (mín.{' '}
                                  {inc.minExpectedSec.toFixed(1)}s)
                                </span>
                                <span>Ritmo: {Math.round(inc.pointsPerSec)} pts/s</span>
                                <span>Origem: {inc.source === 'firestore' ? 'Nuvem' : 'Local'}</span>
                              </div>
                            </div>

                            <div className="text-xs font-semibold text-stone-300 shrink-0">
                              {inc.status === 'open'
                                ? 'Em aberto'
                                : inc.status === 'confirmed_cheat'
                                ? 'Trapaça confirmada'
                                : inc.status === 'false_positive'
                                ? 'Falso positivo'
                                : 'Resolvido'}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-stone-800/80">
                            {inc.status === 'open' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReviewIncident(inc, 'confirmed_cheat', 'flag')
                                  }
                                  className="min-h-[38px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  Confirmar & Sinalizar
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReviewIncident(inc, 'confirmed_cheat', 'suspend')
                                  }
                                  className="min-h-[38px] px-3 py-1.5 rounded-md bg-red-900 hover:bg-red-800 text-red-100 text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  Suspender Usuário
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleReviewIncident(inc, 'false_positive')}
                                  className="min-h-[38px] px-3 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  Falso Positivo
                                </button>
                              </>
                            )}

                            {inc.status !== 'resolved' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleReviewIncident(inc, 'resolved')}
                                className="min-h-[38px] px-3 py-1.5 rounded-md bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-200 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                Marcar Resolvido
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteIncident(inc)}
                              aria-label="Excluir incidente"
                              className="min-h-[38px] px-2.5 py-1.5 rounded-md bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Excluir</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
