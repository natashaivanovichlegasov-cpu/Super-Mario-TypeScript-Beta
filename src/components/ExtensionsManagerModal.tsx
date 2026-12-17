/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderTree,
  LogIn,
  Power,
  Puzzle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { formatFirebaseUploadError } from '../firebase.ts';
import { ExtensionsOsExplorer } from './ExtensionsOsExplorer.tsx';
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

interface ExtensionsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  extensionsState: GameExtensionsLoadResult;
  onExtensionsUpdated: (next: GameExtensionsLoadResult) => void;
  onReloadFromServer: () => Promise<GameExtensionsLoadResult>;
  isSignedIn: boolean;
  isBureaucrat: boolean;
  onSignInGoogle?: () => Promise<void>;
}

const CATEGORY_TABS: { id: 'all' | GameExtensionCategory; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'audio_graphics', label: 'Áudio e Gráficos' },
  { id: 'world_editor', label: 'Mundos e Editor' },
  { id: 'network_system', label: 'Rede e Sistema' },
];

export const ExtensionsManagerModal: React.FC<ExtensionsManagerModalProps> = ({
  isOpen,
  onClose,
  extensionsState,
  onExtensionsUpdated,
  onReloadFromServer,
  isSignedIn,
  isBureaucrat,
  onSignInGoogle,
}) => {
  const [activeCategory, setActiveCategory] = useState<'all' | GameExtensionCategory>('all');
  const [displayMode, setDisplayMode] = useState<'explorer' | 'list'>('explorer');
  const [draftStates, setDraftStates] = useState<GameExtensionStates>(() => ({
    ...extensionsState.states,
  }));
  const [draftNotes, setDraftNotes] = useState<string>(extensionsState.notes || '');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftStates({ ...extensionsState.states });
      setDraftNotes(extensionsState.notes || '');
      setFeedbackError(null);
      setFeedbackSuccess(null);
    }
  }, [isOpen, extensionsState.states, extensionsState.notes]);

  const filteredCatalog = useMemo(() => {
    if (activeCategory === 'all') return GAME_EXTENSIONS_CATALOG;
    return GAME_EXTENSIONS_CATALOG.filter((ext) => ext.category === activeCategory);
  }, [activeCategory]);

  const enabledCount = useMemo(
    () =>
      GAME_EXTENSIONS_CATALOG.filter((ext) => isExtensionEnabled(draftStates, ext.id)).length,
    [draftStates]
  );

  const disabledCriticalList = useMemo(
    () => getDisabledCriticalExtensions(draftStates),
    [draftStates]
  );

  if (!isOpen) return null;

  const persistStates = async (
    nextStates: GameExtensionStates,
    nextNotes: string,
    actionKey: string,
    successMsg: string
  ) => {
    setBusyKey(actionKey);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const saved = await saveGameExtensionsByBureaucrat({
        states: nextStates,
        notes: nextNotes,
      });
      setDraftStates({ ...saved.states });
      setDraftNotes(saved.notes);
      onExtensionsUpdated(saved);
      setFeedbackSuccess(successMsg);
    } catch (error) {
      setFeedbackError(formatFirebaseUploadError(error, 'world_online'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleExtension = async (id: GameExtensionId) => {
    if (!isBureaucrat || busyKey) return;
    const nextEnabled = !draftStates[id];
    const nextStates: GameExtensionStates = {
      ...draftStates,
      [id]: nextEnabled,
    };
    const extMeta = GAME_EXTENSIONS_CATALOG.find((item) => item.id === id);
    await persistStates(
      nextStates,
      draftNotes,
      id,
      `${extMeta?.name || id} ${nextEnabled ? 'ativada' : 'desativada'} no servidor.`
    );
  };

  const handleEnableAllDefaults = async () => {
    if (!isBureaucrat || busyKey) return;
    const nextStates = { ...DEFAULT_GAME_EXTENSION_STATES };
    await persistStates(
      nextStates,
      draftNotes,
      'enable_all',
      'Todas as extensões padrão foram publicadas e ativadas.'
    );
  };

  const handleDisableOptional = async () => {
    if (!isBureaucrat || busyKey) return;
    const nextStates: GameExtensionStates = { ...draftStates };
    for (const ext of GAME_EXTENSIONS_CATALOG) {
      if (!ext.critical) {
        nextStates[ext.id] = false;
      }
    }
    await persistStates(
      nextStates,
      draftNotes,
      'minimal_mode',
      'Extensões opcionais desativadas (apenas essenciais mantidas).'
    );
  };

  const handleSaveNotes = async () => {
    if (!isBureaucrat || busyKey) return;
    await persistStates(
      draftStates,
      draftNotes,
      'save_notes',
      'Observação administrativa salva no registro de extensões.'
    );
  };

  const handleReload = async () => {
    if (reloading) return;
    setReloading(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const res = await onReloadFromServer();
      setDraftStates({ ...res.states });
      setDraftNotes(res.notes || '');
      if (res.loaded) {
        setFeedbackSuccess('Extensões recarregadas com sucesso do Firebase.');
      } else {
        setFeedbackError(
          res.warningMessage ||
            'Não foi possível carregar as extensões do servidor.'
        );
      }
    } finally {
      setReloading(false);
    }
  };

  const statusText =
    extensionsState.status === 'loaded'
      ? extensionsState.source === 'default'
        ? 'Ativas (padrão · aguardando publicação)'
        : 'Carregadas do Firebase'
      : extensionsState.status === 'missing'
      ? 'Não publicadas no servidor'
      : extensionsState.status === 'error'
      ? 'Falha ao carregar do servidor'
      : 'Verificando servidor';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gerenciador de Extensões do Burocrata"
        className="relative w-full max-w-5xl bg-stone-900 border border-stone-700 rounded-xl shadow-2xl p-5 sm:p-6 text-stone-100 max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-stone-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Puzzle className="w-5 h-5 text-amber-400 shrink-0" />
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-stone-100">
                Extensões do Jogo · Burocrata
              </h2>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-stone-400 tabular-nums">
              <span
                className={
                  extensionsState.loaded
                    ? 'text-emerald-300 font-medium'
                    : 'text-amber-300 font-medium'
                }
              >
                {statusText}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {enabledCount}/{GAME_EXTENSIONS_CATALOG.length} ativas
              </span>
              {extensionsState.updatedAtMs > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Atualizado às{' '}
                    {new Date(extensionsState.updatedAtMs).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gerenciador de extensões"
            className="min-h-[40px] min-w-[40px] p-2 rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white transition flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-5 pt-4 text-xs sm:text-sm">
          {/* Startup load failure / uninitialized warning */}
          {!extensionsState.loaded && extensionsState.status !== 'loading' && (
            <div
              role="alert"
              className="rounded-lg border border-amber-500/60 bg-amber-950/60 p-3.5 text-amber-100 space-y-2"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-amber-200">
                    {extensionsState.warningTitle || 'Extensões não carregadas'}
                  </div>
                  <p className="text-xs text-amber-100/90 leading-relaxed">
                    {extensionsState.warningMessage ||
                      'As extensões não puderam ser carregadas ao entrar no jogo. O jogo pode não funcionar corretamente.'}
                  </p>
                </div>
              </div>
              {isBureaucrat && extensionsState.status === 'missing' && (
                <p className="text-[11px] text-amber-200/85 pl-7">
                  Como administrador burocrata, clique em &ldquo;Publicar e Ativar Todas&rdquo; abaixo para inicializar as extensões no servidor.
                </p>
              )}
            </div>
          )}

          {/* Warning when critical extensions are disabled */}
          {extensionsState.loaded && disabledCriticalList.length > 0 && (
            <div className="rounded-lg border border-red-500/50 bg-red-950/45 p-3 text-red-100 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <span className="font-bold text-red-200">
                  {disabledCriticalList.length}{' '}
                  {disabledCriticalList.length === 1
                    ? 'extensão essencial desativada:'
                    : 'extensões essenciais desativadas:'}
                </span>{' '}
                {disabledCriticalList.map((e) => e.name).join(', ')}. O jogo pode ter recursos limitados.
              </div>
            </div>
          )}

          {/* Bureaucrat Access Gate Notice */}
          {!isBureaucrat && (
            <div className="rounded-lg border border-stone-700 bg-stone-800/75 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-stone-300 leading-relaxed">
                  {isSignedIn
                    ? 'Sua conta atual não tem permissão de administrador burocrata. Você está vendo o estado somente leitura.'
                    : 'Entre com uma conta Google de administrador burocrata para ativar ou desativar extensões no servidor.'}
                </div>
              </div>
              {!isSignedIn && onSignInGoogle && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={async () => {
                    setAuthBusy(true);
                    setFeedbackError(null);
                    try {
                      await onSignInGoogle();
                    } catch (err) {
                      setFeedbackError(
                        err instanceof Error ? err.message : 'Falha ao autenticar com Google'
                      );
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{authBusy ? 'Entrando...' : 'Entrar com Google'}</span>
                </button>
              )}
            </div>
          )}

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-stone-950 rounded-lg border border-stone-800">
                <button
                  type="button"
                  onClick={() => setDisplayMode('explorer')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    displayMode === 'explorer'
                      ? 'bg-amber-500 text-stone-950 font-bold'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <FolderTree className="w-3.5 h-3.5" />
                  <span>Navegador Sistema</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode('list')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    displayMode === 'list'
                      ? 'bg-amber-500 text-stone-950 font-bold'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Lista Rápida
                </button>
              </div>

              {displayMode === 'list' && (
                <div className="flex items-center gap-1 p-1 bg-stone-950 rounded-lg border border-stone-800 overflow-x-auto">
                  {CATEGORY_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveCategory(tab.id)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeCategory === tab.id
                          ? 'bg-stone-800 text-amber-300'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {displayMode === 'list' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={reloading}
                  onClick={() => void handleReload()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`} />
                  <span>{reloading ? 'Carregando...' : 'Recarregar'}</span>
                </button>

                {isBureaucrat && (
                  <>
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleDisableOptional()}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Power className="w-3.5 h-3.5 text-stone-400" />
                      <span>Só Essenciais</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleEnableAllDefaults()}
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {extensionsState.status === 'missing' || extensionsState.publishedOnServer === false
                          ? 'Publicar e Ativar Todas'
                          : 'Ativar Todas'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Inline Operation Feedback */}
          {feedbackError && (
            <div className="rounded-lg border border-red-500/50 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {feedbackError}
            </div>
          )}
          {feedbackSuccess && (
            <div className="rounded-lg border border-emerald-500/50 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
              {feedbackSuccess}
            </div>
          )}

          {/* Extensions Explorer or Quick List */}
          {displayMode === 'explorer' ? (
            <ExtensionsOsExplorer
              states={draftStates}
              notes={draftNotes}
              updatedAtMs={extensionsState.updatedAtMs}
              publishedOnServer={extensionsState.publishedOnServer}
              loaded={extensionsState.loaded}
              isBureaucrat={isBureaucrat}
              busyKey={busyKey}
              reloading={reloading}
              onPersistExtensions={persistStates}
              onReload={handleReload}
            />
          ) : (
            <div className="divide-y divide-stone-800 border border-stone-800 rounded-xl bg-stone-950/65">
              {filteredCatalog.map((ext) => {
                const enabled = isExtensionEnabled(draftStates, ext.id);
                const isBusy = busyKey === ext.id || busyKey === 'enable_all' || busyKey === 'minimal_mode';

                return (
                  <div
                    key={ext.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-bold text-sm text-stone-100">{ext.name}</span>
                        <span className="text-[11px] font-mono text-stone-400 tabular-nums">
                          v{ext.version}
                        </span>
                        <span className="text-[11px] text-stone-400">
                          · Arquivo de Aplicação Editável
                        </span>
                        {ext.critical && (
                          <>
                            <span aria-hidden="true" className="text-stone-600">
                              ·
                            </span>
                            <span className="text-[11px] font-medium text-amber-300">
                              Essencial
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-stone-400 leading-relaxed">{ext.description}</p>
                      {!enabled && (
                        <p className="text-[11px] text-amber-300/90 leading-relaxed">
                          Impacto atual: {ext.impactWhenDisabled}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-3 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          enabled ? 'text-emerald-300' : 'text-red-300'
                        }`}
                      >
                        {enabled ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-400" />
                        )}
                        <span>{enabled ? 'Ativada' : 'Desativada'}</span>
                      </span>

                      {isBureaucrat && (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          aria-pressed={enabled}
                          aria-label={`${enabled ? 'Desativar' : 'Ativar'} extensão ${ext.name}`}
                          onClick={() => void handleToggleExtension(ext.id)}
                          className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-bold transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                            enabled
                              ? 'bg-stone-800 hover:bg-red-950/80 border-stone-600 hover:border-red-500/70 text-stone-200 hover:text-red-200'
                              : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-stone-950'
                          }`}
                        >
                          {isBusy ? 'Salvando...' : enabled ? 'Desativar' : 'Ativar'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Optional Bureaucrat Note */}
          {isBureaucrat ? (
            <div className="space-y-2 pt-1">
              <label
                htmlFor="extensions-bureaucrat-note"
                className="block text-xs font-medium text-stone-300"
              >
                Observação administrativa opcional (máx. {GAME_EXTENSIONS_NOTES_MAX_LEN} caracteres)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="extensions-bureaucrat-note"
                  type="text"
                  maxLength={GAME_EXTENSIONS_NOTES_MAX_LEN}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Ex.: Extensão multiplayer em manutenção temporária."
                  className="flex-1 min-h-[42px] px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-stone-100 text-xs focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleSaveNotes()}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {busyKey === 'save_notes' ? 'Salvando...' : 'Salvar Nota'}
                </button>
              </div>
            </div>
          ) : (
            extensionsState.notes && (
              <div className="text-xs text-stone-300 bg-stone-950/70 border border-stone-800 rounded-lg px-3.5 py-2.5">
                <span className="font-bold text-stone-200">Nota da administração:</span>{' '}
                {extensionsState.notes}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
