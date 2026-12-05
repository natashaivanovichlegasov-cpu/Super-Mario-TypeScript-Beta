/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  EyeOff,
  FileText,
  Lock,
  Scale,
  Shield,
  ShieldCheck,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import {
  buildPortableUserDataExportBundle,
  GAME_DATA_INVENTORY,
  getLegalPrivacyPreferences,
  LEGAL_COMPLIANCE_RULES,
  LEGAL_POLICY_VERSION,
  LegalPrivacyPreferences,
  maskEmailForDisplay,
  purgeAllLocalGameData,
  saveLegalPrivacyPreferences,
} from '../game/legalCompliance.ts';
import { syncUserPrivacyConsentToCloud } from '../firebase.ts';
import {
  fetchUserCloudExportSummary,
  purgeAllUserCloudData,
} from '../game/communityLevels.ts';
import { clearHighScores } from '../game/scoreboard.ts';
import { clearAllSmwSaveSlots } from '../game/smwWorldMap.ts';

export type LegalModalTab = 'rules' | 'privacy' | 'rights';

interface LegalComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  authUid?: string | null;
  authEmail?: string | null;
  initialTab?: LegalModalTab;
  onPrivacyPreferencesChanged?: (prefs: LegalPrivacyPreferences) => void;
  onDataPurged?: (scope: 'local' | 'all') => void;
}

export const LegalComplianceModal: React.FC<LegalComplianceModalProps> = ({
  isOpen,
  onClose,
  isSignedIn,
  authUid = null,
  authEmail = null,
  initialTab = 'rules',
  onPrivacyPreferencesChanged,
  onDataPurged,
}) => {
  const [activeTab, setActiveTab] = useState<LegalModalTab>(initialTab);
  const [lawFilter, setLawFilter] = useState<'all' | 'LGPD' | 'Marco Civil'>('all');
  const [prefs, setPrefs] = useState<LegalPrivacyPreferences>(() => getLegalPrivacyPreferences());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmCloudPurge, setConfirmCloudPurge] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setPrefs(getLegalPrivacyPreferences());
    setConfirmCloudPurge(false);
    setFeedbackMsg(null);
  }, [isOpen, initialTab]);

  const filteredRules = useMemo(() => {
    if (lawFilter === 'all') return LEGAL_COMPLIANCE_RULES;
    return LEGAL_COMPLIANCE_RULES.filter(r => r.law === lawFilter);
  }, [lawFilter]);

  if (!isOpen) return null;

  const applyAndPersistPreferences = async (
    partial: Partial<LegalPrivacyPreferences>,
    message: string
  ) => {
    setBusyAction('save');
    setFeedbackMsg(null);
    try {
      const next = saveLegalPrivacyPreferences({
        ...partial,
        consentedAtIso: new Date().toISOString(),
      });
      setPrefs(next);
      onPrivacyPreferencesChanged?.(next);
      if (isSignedIn) {
        await syncUserPrivacyConsentToCloud(next);
      }
      setFeedbackMsg({ type: 'ok', text: message });
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao salvar preferências de privacidade.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportPortableJson = async () => {
    setBusyAction('export');
    setFeedbackMsg(null);
    try {
      let cloudProfile: Record<string, unknown> | null = null;
      let cloudLevels: Array<Record<string, unknown>> = [];
      let cloudMidiTracks: Array<Record<string, unknown>> = [];
      if (isSignedIn && authUid) {
        const cloud = await fetchUserCloudExportSummary(authUid);
        cloudProfile = cloud.profile;
        cloudLevels = cloud.levels;
        cloudMidiTracks = cloud.midiTracks;
      }
      const jsonBundle = buildPortableUserDataExportBundle({
        cloudProfile,
        cloudLevels,
        cloudMidiTracks,
      });
      const blob = new Blob([jsonBundle], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dados-lgpd-super-mario-ts-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedbackMsg({
        type: 'ok',
        text: 'Pacote portátil JSON gerado e baixado com sucesso (LGPD Art. 18, V).',
      });
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível exportar os dados.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePurgeLocalOnly = () => {
    setBusyAction('purge-local');
    setFeedbackMsg(null);
    try {
      clearHighScores();
      clearAllSmwSaveSlots();
      purgeAllLocalGameData();
      const fresh = getLegalPrivacyPreferences();
      setPrefs(fresh);
      onPrivacyPreferencesChanged?.(fresh);
      onDataPurged?.('local');
      setFeedbackMsg({
        type: 'ok',
        text: 'Todos os dados locais (recordes, slots do Modo World, conquistas e preferências) foram excluídos.',
      });
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao limpar dados locais.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePurgeAllData = async () => {
    setBusyAction('purge-all');
    setFeedbackMsg(null);
    try {
      let cloudMsg = '';
      if (isSignedIn) {
        const result = await purgeAllUserCloudData();
        cloudMsg = ` Nuvem removida: ${result.deletedLevels} fase(s), ${result.deletedMidis} MIDI(s)${result.deletedProfile ? ' e perfil vinculado' : ''}.`;
      }
      clearHighScores();
      clearAllSmwSaveSlots();
      purgeAllLocalGameData();
      const fresh = getLegalPrivacyPreferences();
      setPrefs(fresh);
      setConfirmCloudPurge(false);
      onPrivacyPreferencesChanged?.(fresh);
      onDataPurged?.('all');
      setFeedbackMsg({
        type: 'ok',
        text: `Eliminação completa concluída (LGPD Art. 18, VI).${cloudMsg}`,
      });
    } catch (err) {
      setFeedbackMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao eliminar dados na nuvem.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const consentBadge =
    prefs.consentStatus === 'accepted_all'
      ? {
          label: 'Consentimento Completo Ativo',
          cls: 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200',
        }
      : prefs.consentStatus === 'essential_only'
      ? {
          label: 'Modo Apenas Essencial (Minimização Ativa)',
          cls: 'bg-sky-950/80 border-sky-400/60 text-sky-200',
        }
      : {
          label: 'Consentimento Pendente de Escolha',
          cls: 'bg-amber-950/80 border-amber-400/60 text-amber-200',
        };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div
        role="dialog"
        aria-label="Privacidade, LGPD e Marco Civil da Internet"
        className="w-full max-w-4xl max-h-[92dvh] bg-stone-950 border-2 border-emerald-500/70 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-stone-100"
      >
        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-emerald-950 via-stone-900 to-sky-950 border-b border-emerald-500/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Scale className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-['Press_Start_2P',monospace] text-[11px] sm:text-xs text-emerald-300 leading-snug truncate">
                LGPD &amp; MARCO CIVIL DA INTERNET
              </h2>
              <p className="text-[11px] font-mono text-stone-300 truncate">
                Lei nº 13.709/2018 (LGPD) · Lei nº 12.965/2014 (Marco Civil) · Política v{LEGAL_POLICY_VERSION}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de privacidade e regras"
            className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-4 py-2 bg-stone-900/90 border-b border-stone-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition ${
                activeTab === 'rules'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'bg-stone-800 hover:bg-stone-700 text-stone-300'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Regras &amp; Inventário</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition ${
                activeTab === 'privacy'
                  ? 'bg-sky-600 text-white shadow'
                  : 'bg-stone-800 hover:bg-stone-700 text-stone-300'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacidade &amp; Consentimento</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('rights')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition ${
                activeTab === 'rights'
                  ? 'bg-amber-600 text-white shadow'
                  : 'bg-stone-800 hover:bg-stone-700 text-stone-300'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>Meus Direitos (Art. 18)</span>
            </button>
          </div>

          <span className={`px-2.5 py-1 rounded-md border text-[10px] font-mono ${consentBadge.cls}`}>
            {consentBadge.label}
          </span>
        </div>

        {/* Feedback Banner */}
        {feedbackMsg && (
          <div
            className={`mx-4 mt-3 px-3 py-2 rounded-lg border text-xs font-mono flex items-center gap-2 shrink-0 ${
              feedbackMsg.type === 'ok'
                ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
                : 'bg-red-950/80 border-red-500/60 text-red-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg.text}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs font-mono">
          {activeTab === 'rules' && (
            <>
              {/* Transparency Header */}
              <div className="p-3 rounded-xl bg-stone-900/90 border border-stone-700 space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-amber-300 flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-emerald-400" />
                    Compromisso de Transparência do Projeto (WazzimaGiygg)
                  </span>
                  <span className="text-[10px] text-stone-400">
                    Versão {LEGAL_POLICY_VERSION} · Projeto não oficial de fãs
                  </span>
                </div>
                <p className="text-stone-300 leading-relaxed">
                  Este jogo foi adaptado tecnicamente às normas da{' '}
                  <strong className="text-emerald-300">LGPD (Lei nº 13.709/2018)</strong> e do{' '}
                  <strong className="text-sky-300">Marco Civil da Internet (Lei nº 12.965/2014 e Decreto nº 8.771/2016)</strong>.
                  Não vendemos dados, não usamos cookies publicitários e não exibimos seu e-mail para outros jogadores.
                </p>
              </div>

              {/* Filter Bar */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-stone-400 text-[11px]">Filtrar legislação:</span>
                {(['all', 'LGPD', 'Marco Civil'] as const).map(item => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setLawFilter(item)}
                    className={`px-2.5 py-1 rounded border text-[11px] cursor-pointer transition ${
                      lawFilter === item
                        ? 'bg-emerald-900/90 border-emerald-400 text-emerald-100 font-bold'
                        : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    {item === 'all' ? 'Todas as Regras' : item}
                  </button>
                ))}
              </div>

              {/* Rules List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredRules.map(rule => (
                  <div
                    key={rule.id}
                    className="p-3 rounded-xl bg-stone-900/95 border border-stone-700/90 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                          rule.law === 'LGPD'
                            ? 'bg-emerald-950 border-emerald-500/60 text-emerald-300'
                            : 'bg-sky-950 border-sky-500/60 text-sky-300'
                        }`}
                      >
                        {rule.law}
                      </span>
                      <span className="text-[10px] text-amber-300 text-right">{rule.article}</span>
                    </div>
                    <h3 className="font-bold text-stone-100 text-xs">{rule.title}</h3>
                    <p className="text-[11px] text-stone-300 leading-relaxed">{rule.summary}</p>
                    <div className="mt-auto pt-2 border-t border-stone-800 text-[11px] text-emerald-200/90">
                      <strong className="text-emerald-400">Adaptação no jogo:</strong> {rule.gameAdaptation}
                    </div>
                  </div>
                ))}
              </div>

              {/* Data Inventory */}
              <div className="space-y-2 pt-2">
                <h3 className="font-bold text-amber-300 flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-sky-400" />
                  Inventário de Dados Tratados no Jogo (Art. 9º LGPD &amp; Art. 7º, VIII Marco Civil)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-stone-800">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-stone-900 text-stone-300">
                      <tr>
                        <th className="p-2.5 border-b border-stone-800">Registro / Coleção</th>
                        <th className="p-2.5 border-b border-stone-800">Local</th>
                        <th className="p-2.5 border-b border-stone-800">Finalidade</th>
                        <th className="p-2.5 border-b border-stone-800">Retenção</th>
                        <th className="p-2.5 border-b border-stone-800">Opcional?</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800 bg-stone-950">
                      {GAME_DATA_INVENTORY.map(entry => (
                        <tr key={entry.keyOrPath}>
                          <td className="p-2.5 font-bold text-amber-200">{entry.keyOrPath}</td>
                          <td className="p-2.5 text-sky-300">{entry.location}</td>
                          <td className="p-2.5 text-stone-300">{entry.purpose}</td>
                          <td className="p-2.5 text-stone-400">{entry.retention}</td>
                          <td className="p-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] border ${
                                entry.optional
                                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                                  : 'bg-stone-800 border-stone-600 text-stone-200'
                              }`}
                            >
                              {entry.optional ? 'Sim (Controlável)' : 'Essencial'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-sky-950/40 border border-sky-500/50 text-sky-100 leading-relaxed">
                <strong className="text-sky-300">Consentimento Destacado (Marco Civil Art. 7º, IX &amp; LGPD Art. 8º):</strong>{' '}
                Você pode jogar o modo clássico e explorar fases sem ativar gravações opcionais. Altere ou revogue suas
                permissões a qualquer instante abaixo.
              </div>

              {/* Granular Toggles */}
              <div className="space-y-2.5">
                <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-stone-900 border border-stone-700 cursor-pointer">
                  <div>
                    <div className="font-bold text-stone-100">
                      Armazenamento Local Opcional (Navegador)
                    </div>
                    <p className="text-[11px] text-stone-400 mt-0.5">
                      Salva recordes, 3 slots do Modo World, conquistas e preferências de tela/Smart TV/controle.
                      Ao desativar, os dados opcionais locais já salvos são apagados imediatamente.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.allowLocalPersistence}
                    onChange={e =>
                      setPrefs(prev => ({
                        ...prev,
                        allowLocalPersistence: e.target.checked,
                      }))
                    }
                    className="mt-1 w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-stone-900 border border-stone-700 cursor-pointer">
                  <div>
                    <div className="font-bold text-stone-100">
                      Exibir Foto de Perfil Google em Fases Públicas
                    </div>
                    <p className="text-[11px] text-stone-400 mt-0.5">
                      Permite anexar o avatar público do Google ao publicar fases na Comunidade ou entrar em salas.
                      Desativado por padrão (Privacidade desde a Concepção — Art. 46 LGPD).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.allowPublicProfilePhoto}
                    onChange={e =>
                      setPrefs(prev => ({
                        ...prev,
                        allowPublicProfilePhoto: e.target.checked,
                      }))
                    }
                    className="mt-1 w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-stone-900 border border-stone-700 cursor-pointer">
                  <div>
                    <div className="font-bold text-stone-100 flex items-center gap-1.5">
                      <EyeOff className="w-3.5 h-3.5 text-amber-300" />
                      <span>Modo Anônimo em Recursos Públicos (LGPD Art. 18, IV)</span>
                    </div>
                    <p className="text-[11px] text-stone-400 mt-0.5">
                      Substitui seu nome de exibição por &quot;Jogador Anônimo&quot; ao publicar fases, trilhas MIDI ou usar o multiplayer.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.anonymizePublicName}
                    onChange={e =>
                      setPrefs(prev => ({
                        ...prev,
                        anonymizePublicName: e.target.checked,
                      }))
                    }
                    className="mt-1 w-4 h-4 accent-amber-500 cursor-pointer shrink-0"
                  />
                </label>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void applyAndPersistPreferences(
                      {
                        consentStatus: 'accepted_all',
                        allowLocalPersistence: true,
                        allowPublicProfilePhoto: true,
                        anonymizePublicName: false,
                      },
                      'Consentimento completo salvo.'
                    )
                  }
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Aceitar Tudo
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void applyAndPersistPreferences(
                      {
                        consentStatus: 'essential_only',
                        allowLocalPersistence: false,
                        allowPublicProfilePhoto: false,
                        anonymizePublicName: true,
                      },
                      'Modo Apenas Essencial ativado: gravações opcionais desativadas e dados locais opcionais removidos.'
                    )
                  }
                  className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Apenas Essencial (Minimizar Dados)
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void applyAndPersistPreferences(
                      {
                        consentStatus: prefs.allowLocalPersistence ? 'accepted_all' : 'essential_only',
                        allowLocalPersistence: prefs.allowLocalPersistence,
                        allowPublicProfilePhoto: prefs.allowPublicProfilePhoto,
                        anonymizePublicName: prefs.anonymizePublicName,
                      },
                      'Preferências personalizadas de privacidade aplicadas.'
                    )
                  }
                  className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-amber-200 font-bold cursor-pointer disabled:opacity-50"
                >
                  Salvar Preferências Personalizadas
                </button>
              </div>

              {prefs.consentedAtIso && (
                <p className="text-[10px] text-stone-400">
                  Última atualização de consentimento registrada em: {new Date(prefs.consentedAtIso).toLocaleString('pt-BR')}
                </p>
              )}
            </div>
          )}

          {activeTab === 'rights' && (
            <div className="space-y-4">
              {/* Session Summary (PII Masked) */}
              <div className="p-3 rounded-xl bg-stone-900 border border-stone-700 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="font-bold text-stone-100">
                      {isSignedIn ? 'Conta Google Conectada' : 'Sessão Local (Sem Login Google)'}
                    </div>
                    <div className="text-[11px] text-stone-400">
                      {isSignedIn
                        ? `E-mail protegido (mascarado): ${maskEmailForDisplay(authEmail) || 'Conta vinculada'}`
                        : 'Nenhum dado pessoal na nuvem está vinculado a este dispositivo.'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 1: Data Portability */}
              <div className="p-3.5 rounded-xl bg-stone-900/95 border border-sky-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-sky-300">
                    Portabilidade e Acesso aos Dados (LGPD Art. 18, II e V)
                  </h3>
                  <p className="text-[11px] text-stone-300 mt-0.5">
                    Baixe um arquivo JSON aberto contendo preferências de consentimento, saves/recordes locais e resumo do seu perfil/publicações na nuvem.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleExportPortableJson()}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>{busyAction === 'export' ? 'Gerando...' : 'Exportar JSON'}</span>
                </button>
              </div>

              {/* Right 2: Local Deletion */}
              <div className="p-3.5 rounded-xl bg-stone-900/95 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-amber-300">
                    Limpar Dados Locais do Navegador
                  </h3>
                  <p className="text-[11px] text-stone-300 mt-0.5">
                    Remove imediatamente placares locais, slots salvos do Modo World, conquistas e configurações armazenadas neste dispositivo.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handlePurgeLocalOnly}
                  className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Limpar Local</span>
                </button>
              </div>

              {/* Right 3: Full Deletion (Local + Cloud) */}
              <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-red-300 flex items-center gap-1.5">
                      <UserX className="w-4 h-4" />
                      <span>Eliminação Definitiva Local + Nuvem (LGPD Art. 18, VI)</span>
                    </h3>
                    <p className="text-[11px] text-stone-300 mt-0.5">
                      Apaga todos os dados locais, exclui seu perfil, fases da comunidade e trilhas MIDI enviadas por você no Firebase e encerra a sessão Google.
                    </p>
                  </div>

                  {!confirmCloudPurge ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmCloudPurge(true)}
                      className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Excluir Tudo</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handlePurgeAllData()}
                        className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        {busyAction === 'purge-all' ? 'Excluindo...' : 'Confirmar Exclusão'}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => setConfirmCloudPurge(false)}
                        className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
