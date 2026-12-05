/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Conformidade com a LGPD (Lei nº 13.709/2018) e o Marco Civil da Internet
 * (Lei nº 12.965/2014 e Decreto nº 8.771/2016).
 */

export const LEGAL_POLICY_VERSION = '2026.1';
export const LEGAL_PRIVACY_STORAGE_KEY = 'smb_legal_privacy_v1';

export type LegalConsentStatus = 'pending' | 'accepted_all' | 'essential_only';

export type ContentReportTargetType = 'community_level' | 'cloud_midi' | 'chat_message';

export type ContentReportReason =
  | 'personal_data_doxxing'
  | 'offensive_content'
  | 'illegal_content'
  | 'spam_abuse';

export interface LegalPrivacyPreferences {
  policyVersion: string;
  consentStatus: LegalConsentStatus;
  allowLocalPersistence: boolean;
  allowPublicProfilePhoto: boolean;
  anonymizePublicName: boolean;
  consentedAtIso: string | null;
}

export interface LegalRuleSection {
  id: string;
  law: 'LGPD' | 'Marco Civil';
  article: string;
  title: string;
  summary: string;
  gameAdaptation: string;
}

export interface DataInventoryEntry {
  keyOrPath: string;
  location: 'Navegador (localStorage)' | 'Firebase Firestore (Nuvem)' | 'RAM Volátil (WebSocket)';
  purpose: string;
  retention: string;
  optional: boolean;
}

export const ALL_GAME_LOCAL_STORAGE_KEYS: readonly string[] = [
  'smb_high_scores_v1',
  'smb_best_score_v1',
  'smb_last_player_name_v1',
  'smb_smw_save_slots_v1',
  'smb_smw_beta_progress_v1',
  'smb_achievements_v1',
  'smb_mp_sync_rate_hz',
  'smb_mp_adaptive_scaling',
  'smb_mobile_haptic',
  'smb_mobile_autorun',
  'smb_mobile_size',
  'smb_last_commercial_id',
  'smb_smart_tv_mode',
  'smb_smart_tv_jump_up',
  'smb_smart_tv_autorun',
  'smb_touch_overlay_mode',
  LEGAL_PRIVACY_STORAGE_KEY,
] as const;

export const OPTIONAL_GAME_LOCAL_STORAGE_KEYS: readonly string[] = [
  'smb_high_scores_v1',
  'smb_best_score_v1',
  'smb_last_player_name_v1',
  'smb_smw_save_slots_v1',
  'smb_smw_beta_progress_v1',
  'smb_achievements_v1',
  'smb_mp_sync_rate_hz',
  'smb_mp_adaptive_scaling',
  'smb_mobile_haptic',
  'smb_mobile_autorun',
  'smb_mobile_size',
  'smb_last_commercial_id',
  'smb_smart_tv_mode',
  'smb_smart_tv_jump_up',
  'smb_smart_tv_autorun',
  'smb_touch_overlay_mode',
] as const;

export const LEGAL_COMPLIANCE_RULES: readonly LegalRuleSection[] = [
  {
    id: 'lgpd-minimizacao',
    law: 'LGPD',
    article: 'Art. 6º, I a III (Finalidade, Adequação e Necessidade)',
    title: 'Minimização de Dados e Zero Rastreamento',
    summary:
      'O tratamento de dados pessoais limita-se estritamente ao mínimo necessário para autenticação opcional Google, partidas multiplayer e publicação voluntária de fases ou músicas MIDI.',
    gameAdaptation:
      'Não há coleta de CPF, telefone, endereço, geolocalização, cookies publicitários ou telemetria de terceiros; logs de erro omitem e-mail em texto claro.',
  },
  {
    id: 'lgpd-bases-consentimento',
    law: 'LGPD',
    article: 'Art. 7º, I e V · Art. 8º, §5º (Consentimento e Revogação)',
    title: 'Consentimento Expresso, Granular e Revogável',
    summary:
      'O jogador decide livremente se deseja persistir recordes/saves no navegador, exibir sua foto de perfil em salas públicas ou publicar sob pseudônimo anônimo.',
    gameAdaptation:
      'A execução offline/essencial do jogo funciona mesmo quando o usuário escolhe "Apenas Essencial", podendo alterar ou revogar escolhas a qualquer momento.',
  },
  {
    id: 'lgpd-direitos-titular',
    law: 'LGPD',
    article: 'Art. 18, I a IX (Direitos do Titular)',
    title: 'Acesso, Portabilidade, Anonimização e Eliminação',
    summary:
      'Garantia de acesso transparente aos dados armazenados, exportação portátil em formato aberto (JSON) e exclusão definitiva local e em nuvem.',
    gameAdaptation:
      'Painel dedicado no jogo permite baixar todo o pacote de dados em JSON, limpar o navegador ou excluir perfil, fases, MIDIs e sessão na nuvem.',
  },
  {
    id: 'lgpd-seguranca',
    law: 'LGPD',
    article: 'Art. 46 (Segurança, Sigilo e Privacidade desde a Concepção)',
    title: 'Isolamento de PII e Regras Restritivas no Banco',
    summary:
      'Dados cadastrais privados (e-mail) ficam isolados exclusivamente ao titular autenticado via regras de segurança do Firebase Firestore.',
    gameAdaptation:
      'O endereço de e-mail nunca é exposto a outros jogadores, é mascarado na interface e sanitizado antes de qualquer exibição ou registro.',
  },
  {
    id: 'marco-civil-consentimento',
    law: 'Marco Civil',
    article: 'Art. 3º e Art. 7º, VII, VIII e IX',
    title: 'Transparência, Não Compartilhamento e Consentimento Destacado',
    summary:
      'Informações claras sobre coleta, armazenamento e exclusão, proibição de repasse a terceiros e autorização destacada das demais regras do jogo.',
    gameAdaptation:
      'Aviso destacado na tela inicial separa o aceite de privacidade dos termos gerais de uso e bloqueia o repasse de dados a terceiros.',
  },
  {
    id: 'marco-civil-sigilo-registros',
    law: 'Marco Civil',
    article: 'Art. 7º, II e III · Arts. 10, 15 e 16 · Decreto nº 8.771/2016',
    title: 'Sigilo das Comunicações e Guarda Mínima de Registros',
    summary:
      'Comunicações em chat de sala são efêmeras, restritas aos participantes da sala ativa e automaticamente descartadas ao término ou após 5 minutos de inatividade.',
    gameAdaptation:
      'Servidor WebSocket opera apenas em memória RAM volátil, não armazena endereços IP ou históricos de chat e aplica cabeçalhos de segurança HTTP.',
  },
  {
    id: 'marco-civil-neutralidade',
    law: 'Marco Civil',
    article: 'Art. 3º, IV e Art. 9º (Neutralidade de Rede)',
    title: 'Tráfego Neutro e Acesso Aberto',
    summary:
      'Os pacotes de sincronização multiplayer e o carregamento de mapas públicos são tratados de forma isonômica, sem discriminação ou limitação arbitrária.',
    gameAdaptation:
      'Sincronização de partidas e download de mapas/MIDIs usam rotas diretas e previsíveis sem priorização comercial.',
  },
  {
    id: 'marco-civil-moderacao',
    law: 'Marco Civil',
    article: 'Arts. 19 e 21 (Conteúdo de Terceiros e Canal de Denúncia)',
    title: 'Responsabilidade por Conteúdo Gerado por Usuários',
    summary:
      'É proibido publicar em fases da comunidade, músicas MIDI ou chats: conteúdo ilícito, discurso de ódio ou dados pessoais de terceiros (doxxing).',
    gameAdaptation:
      'Filtros automáticos removem padrões de e-mail/CPF/HTML em textos públicos e o Modo Comunidade inclui botão de denúncia direta para revisão.',
  },
] as const;

export const GAME_DATA_INVENTORY: readonly DataInventoryEntry[] = [
  {
    keyOrPath: 'smb_high_scores_v1 · smb_smw_save_slots_v1 · smb_achievements_v1 · preferências de tela/controles',
    location: 'Navegador (localStorage)',
    purpose: 'Guardar recordes locais, 3 slots do Modo World, conquistas e preferências de áudio/TV/controle.',
    retention: 'Até exclusão pelo jogador ou ao ativar "Apenas Essencial".',
    optional: true,
  },
  {
    keyOrPath: 'smb_legal_privacy_v1',
    location: 'Navegador (localStorage)',
    purpose: 'Registrar suas preferências de consentimento LGPD/Marco Civil neste dispositivo.',
    retention: 'Até revogação ou limpeza completa.',
    optional: false,
  },
  {
    keyOrPath: 'users/{uid}',
    location: 'Firebase Firestore (Nuvem)',
    purpose: 'Perfil opcional Google (UID, nome de exibição, e-mail privado, personagem preferido e registro de consentimento).',
    retention: 'Enquanto houver conta vinculada ou até exclusão pelo titular.',
    optional: true,
  },
  {
    keyOrPath: 'community_levels · midi_tracks · content_reports',
    location: 'Firebase Firestore (Nuvem)',
    purpose: 'Fases e trilhas MIDI publicadas voluntariamente pelo usuário e denúncias de moderação (Marco Civil).',
    retention: 'Até exclusão pelo autor ou remoção por moderação.',
    optional: true,
  },
  {
    keyOrPath: 'rooms/{roomId} · /ws WebSocket',
    location: 'RAM Volátil (WebSocket)',
    purpose: 'Sincronização em tempo real de posição, eventos e chat efêmero entre jogadores na mesma sala.',
    retention: 'Removido ao desconectar ou automaticamente após 5 minutos sem atividade (zero histórico ou IP retido).',
    optional: true,
  },
] as const;

export function getDefaultLegalPrivacyPreferences(): LegalPrivacyPreferences {
  return {
    policyVersion: LEGAL_POLICY_VERSION,
    consentStatus: 'pending',
    allowLocalPersistence: true,
    allowPublicProfilePhoto: false,
    anonymizePublicName: false,
    consentedAtIso: null,
  };
}

let inMemoryLegalPreferences: LegalPrivacyPreferences = getDefaultLegalPrivacyPreferences();

export function sanitizeLegalPrivacyPreferences(raw: unknown): LegalPrivacyPreferences {
  const def = getDefaultLegalPrivacyPreferences();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const consentStatus: LegalConsentStatus =
    obj.consentStatus === 'accepted_all' || obj.consentStatus === 'essential_only'
      ? obj.consentStatus
      : 'pending';
  const allowLocalPersistence =
    typeof obj.allowLocalPersistence === 'boolean'
      ? obj.allowLocalPersistence
      : consentStatus !== 'essential_only';
  const allowPublicProfilePhoto =
    typeof obj.allowPublicProfilePhoto === 'boolean'
      ? obj.allowPublicProfilePhoto
      : false;
  const anonymizePublicName =
    typeof obj.anonymizePublicName === 'boolean'
      ? obj.anonymizePublicName
      : consentStatus === 'essential_only';
  const consentedAtIso =
    typeof obj.consentedAtIso === 'string' && obj.consentedAtIso.length <= 40
      ? obj.consentedAtIso
      : null;

  return {
    policyVersion: LEGAL_POLICY_VERSION,
    consentStatus,
    allowLocalPersistence,
    allowPublicProfilePhoto,
    anonymizePublicName,
    consentedAtIso,
  };
}

export function getLegalPrivacyPreferences(
  storage?: Pick<Storage, 'getItem'>
): LegalPrivacyPreferences {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (store) {
      const raw = store.getItem(LEGAL_PRIVACY_STORAGE_KEY);
      if (raw) {
        const parsed = sanitizeLegalPrivacyPreferences(JSON.parse(raw));
        inMemoryLegalPreferences = parsed;
        return { ...parsed };
      }
    }
  } catch {
    // Fallback to in-memory preference state
  }
  return { ...inMemoryLegalPreferences };
}

export function saveLegalPrivacyPreferences(
  nextPartial: Partial<LegalPrivacyPreferences>,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
): LegalPrivacyPreferences {
  const current = getLegalPrivacyPreferences(storage);
  const next = sanitizeLegalPrivacyPreferences({
    ...current,
    ...nextPartial,
    policyVersion: LEGAL_POLICY_VERSION,
    consentedAtIso: nextPartial.consentedAtIso ?? new Date().toISOString(),
  });
  inMemoryLegalPreferences = { ...next };

  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (store) {
      if (!next.allowLocalPersistence) {
        for (const key of OPTIONAL_GAME_LOCAL_STORAGE_KEYS) {
          store.removeItem(key);
        }
      }
      store.setItem(LEGAL_PRIVACY_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors in restricted environments
  }

  return { ...next };
}

export function canPersistOptionalLocalData(
  storage?: Pick<Storage, 'getItem'>
): boolean {
  return getLegalPrivacyPreferences(storage).allowLocalPersistence;
}

export function resetLegalPrivacyPreferencesForTest(): void {
  inMemoryLegalPreferences = getDefaultLegalPrivacyPreferences();
}

export function maskEmailForDisplay(email?: string | null): string {
  if (!email || typeof email !== 'string') return '';
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function getSafePublicDisplayName(options: {
  displayName?: string | null;
  fallback?: string;
  anonymize?: boolean;
  maxLength?: number;
}): string {
  const maxLen = Math.max(8, options.maxLength ?? 32);
  const anonymize = options.anonymize ?? getLegalPrivacyPreferences().anonymizePublicName;
  if (anonymize) {
    return 'Jogador Anônimo'.slice(0, maxLen);
  }
  const raw = (options.displayName || '').trim();
  // Never expose raw email addresses as a public display name.
  const withoutEmail = raw.includes('@') ? raw.split('@')[0].trim() : raw;
  const cleaned = sanitizePublicTextForLgpdAndMarcoCivil(withoutEmail, maxLen);
  return cleaned || (options.fallback || 'Jogador').slice(0, maxLen);
}

export function getSafePublicPhotoUrl(
  rawUrl?: string | null,
  allowPublicPhoto?: boolean
): string {
  const allowed = allowPublicPhoto ?? getLegalPrivacyPreferences().allowPublicProfilePhoto;
  if (!allowed || !rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim().slice(0, 300);
  return /^https:\/\/.+/i.test(trimmed) ? trimmed : '';
}

export function sanitizePublicTextForLgpdAndMarcoCivil(
  input: string,
  maxLength: number = 160
): string {
  if (typeof input !== 'string') return '';
  let text = input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim();

  // Redact accidental personal e-mail addresses and Brazilian CPF patterns in public texts.
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[e-mail ocultado]');
  text = text.replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf ocultado]');

  return text.slice(0, Math.max(0, maxLength)).trim();
}

export function purgeAllLocalGameData(
  storage?: Pick<Storage, 'removeItem'>
): string[] {
  const removed: string[] = [];
  inMemoryLegalPreferences = getDefaultLegalPrivacyPreferences();
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return removed;
    for (const key of ALL_GAME_LOCAL_STORAGE_KEYS) {
      store.removeItem(key);
      removed.push(key);
    }
  } catch {
    // Ignore restricted storage environments
  }
  return removed;
}

export function collectLocalGameDataSnapshot(
  storage?: Pick<Storage, 'getItem'>
): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {};
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return snapshot;
    for (const key of ALL_GAME_LOCAL_STORAGE_KEYS) {
      const val = store.getItem(key);
      if (val === null) continue;
      try {
        snapshot[key] = JSON.parse(val);
      } catch {
        snapshot[key] = val;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return snapshot;
}

export function buildPortableUserDataExportBundle(options?: {
  cloudProfile?: Record<string, unknown> | null;
  cloudLevels?: Array<Record<string, unknown>>;
  cloudMidiTracks?: Array<Record<string, unknown>>;
  storage?: Pick<Storage, 'getItem'>;
}): string {
  const bundle = {
    schema: 'super-mario-typescript-lgpd-portabilidade-v1',
    policyVersion: LEGAL_POLICY_VERSION,
    exportedAtIso: new Date().toISOString(),
    legalBasis: 'LGPD Art. 18, V (Portabilidade de dados) & Marco Civil Art. 7º, VIII',
    privacyPreferences: getLegalPrivacyPreferences(options?.storage),
    localData: collectLocalGameDataSnapshot(options?.storage),
    cloudData: {
      profile: options?.cloudProfile ?? null,
      communityLevels: options?.cloudLevels ?? [],
      cloudMidiTracks: options?.cloudMidiTracks ?? [],
    },
  };
  return JSON.stringify(bundle, null, 2);
}
