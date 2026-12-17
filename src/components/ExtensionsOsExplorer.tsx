/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Folder,
  FolderOpen,
  HardDrive,
  LayoutGrid,
  List,
  Lock,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  XCircle,
} from 'lucide-react';
import {
  buildSystemExtensionsFileTree,
  EXTENSION_APP_FILE_CLASSIFICATION,
  ExtensionAppFileEntry,
  EXTENSIONS_INNER_FOLDER_ID,
  EXTENSIONS_PARENT_FOLDER_ID,
  formatOsBytes,
  getSystemFolderApplicationFiles,
  getSystemFolderBreadcrumbs,
  getSystemFolderDirectSubfolders,
  OsViewMode,
  parseEditableExtensionAppJson,
  SYSTEM_ROOT_FOLDER_ID,
} from '../game/adminFileExplorer.ts';
import {
  DEFAULT_GAME_EXTENSION_STATES,
  GAME_EXTENSIONS_CATALOG,
  GameExtensionCategory,
  GameExtensionId,
  GameExtensionStates,
} from '../game/extensions.ts';

interface ExtensionsOsExplorerProps {
  states: GameExtensionStates;
  notes: string;
  updatedAtMs: number;
  publishedOnServer?: boolean;
  loaded: boolean;
  isBureaucrat: boolean;
  busyKey: string | null;
  reloading?: boolean;
  onPersistExtensions: (
    nextStates: GameExtensionStates,
    nextNotes: string,
    actionKey: string,
    successMsg: string
  ) => Promise<void>;
  onReload?: () => Promise<void>;
}

const CATEGORY_LABELS: Record<GameExtensionCategory, string> = {
  audio_graphics: 'Áudio e Gráficos',
  world_editor: 'Mundos e Editor',
  network_system: 'Rede e Sistema',
};

export const ExtensionsOsExplorer: React.FC<ExtensionsOsExplorerProps> = ({
  states,
  notes,
  updatedAtMs,
  publishedOnServer,
  loaded,
  isBureaucrat,
  busyKey,
  reloading = false,
  onPersistExtensions,
  onReload,
}) => {
  const [currentFolderId, setCurrentFolderId] = useState<string>(EXTENSIONS_INNER_FOLDER_ID);
  const [history, setHistory] = useState<string[]>([EXTENSIONS_INNER_FOLDER_ID]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [viewMode, setViewMode] = useState<OsViewMode>('details');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedAppId, setSelectedAppId] = useState<GameExtensionId | null>(null);
  const [editorJsonText, setEditorJsonText] = useState<string>('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const tree = useMemo(
    () => buildSystemExtensionsFileTree({ states, notes, updatedAtMs }),
    [states, notes, updatedAtMs]
  );

  const breadcrumbs = useMemo(
    () => getSystemFolderBreadcrumbs(currentFolderId, tree),
    [currentFolderId, tree]
  );

  const subfolders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const dirs = getSystemFolderDirectSubfolders(currentFolderId, tree);
    if (!q) return dirs;
    return dirs.filter(
      (d) => d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)
    );
  }, [currentFolderId, tree, searchTerm]);

  const appFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const files = getSystemFolderApplicationFiles(currentFolderId, tree);
    if (!q) return files;
    return files.filter(
      (f) =>
        f.fileName.toLowerCase().includes(q) ||
        f.displayName.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        CATEGORY_LABELS[f.category].toLowerCase().includes(q)
    );
  }, [currentFolderId, tree, searchTerm]);

  const selectedFile = useMemo(
    () =>
      selectedAppId
        ? tree.extensionFiles.find((f) => f.extensionId === selectedAppId) || null
        : null,
    [selectedAppId, tree]
  );

  const navigateFolder = (nextFolderId: string) => {
    if (!tree.folders[nextFolderId]) return;
    setCurrentFolderId(nextFolderId);
    setSelectedFolderId(null);
    if (nextFolderId !== EXTENSIONS_INNER_FOLDER_ID) {
      setSelectedAppId(null);
      setEditorJsonText('');
    }
    setEditorError(null);
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      if (sliced[sliced.length - 1] === nextFolderId) return sliced;
      return [...sliced, nextFolderId];
    });
    setHistoryIndex((prev) => {
      const sliced = history.slice(0, prev + 1);
      if (sliced[sliced.length - 1] === nextFolderId) return prev;
      return sliced.length;
    });
  };

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const currentFolder = tree.folders[currentFolderId];
  const canGoUp = Boolean(currentFolder?.parentId);

  const handleBack = () => {
    if (!canGoBack) return;
    const idx = historyIndex - 1;
    setHistoryIndex(idx);
    setCurrentFolderId(history[idx]);
    setSelectedFolderId(null);
    setEditorError(null);
  };

  const handleForward = () => {
    if (!canGoForward) return;
    const idx = historyIndex + 1;
    setHistoryIndex(idx);
    setCurrentFolderId(history[idx]);
    setSelectedFolderId(null);
    setEditorError(null);
  };

  const handleUp = () => {
    if (!currentFolder?.parentId) return;
    navigateFolder(currentFolder.parentId);
  };

  const openAppFile = (entry: ExtensionAppFileEntry) => {
    setSelectedFolderId(null);
    setSelectedAppId(entry.extensionId);
    setEditorJsonText(entry.appJsonText);
    setEditorError(null);
  };

  const jsonSyntaxError = useMemo(() => {
    if (!selectedFile) return null;
    try {
      parseEditableExtensionAppJson({
        rawJsonText: editorJsonText,
        extensionId: selectedFile.extensionId,
        fallbackEnabled: selectedFile.enabled,
        fallbackNotes: selectedFile.notes,
      });
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'JSON inválido.';
    }
  }, [selectedFile, editorJsonText]);

  const isDirty = selectedFile ? editorJsonText !== selectedFile.appJsonText : false;

  const handleToggleAppEnabled = async (entry: ExtensionAppFileEntry) => {
    if (!isBureaucrat || busyKey) return;
    const nextEnabled = !entry.enabled;
    const nextStates: GameExtensionStates = {
      ...states,
      [entry.extensionId]: nextEnabled,
    };
    await onPersistExtensions(
      nextStates,
      notes,
      entry.extensionId,
      `${entry.displayName} ${nextEnabled ? 'ativada' : 'desativada'} em Sistema/Extensões/Extensões.`
    );
    if (selectedAppId === entry.extensionId) {
      const updated = buildSystemExtensionsFileTree({
        states: nextStates,
        notes,
        updatedAtMs: Date.now(),
      }).extensionFiles.find((f) => f.extensionId === entry.extensionId);
      if (updated) {
        setEditorJsonText(updated.appJsonText);
      }
    }
  };

  const handleSaveEditedAppFile = async () => {
    if (!selectedFile || !isBureaucrat || busyKey) return;
    setEditorError(null);
    try {
      const parsed = parseEditableExtensionAppJson({
        rawJsonText: editorJsonText,
        extensionId: selectedFile.extensionId,
        fallbackEnabled: selectedFile.enabled,
        fallbackNotes: selectedFile.notes,
      });
      const nextStates: GameExtensionStates = {
        ...states,
        [selectedFile.extensionId]: parsed.enabled,
      };
      await onPersistExtensions(
        nextStates,
        parsed.notes,
        selectedFile.extensionId,
        `Aplicação editável "${selectedFile.fileName}" salva e sincronizada.`
      );
      const refreshed = buildSystemExtensionsFileTree({
        states: nextStates,
        notes: parsed.notes,
        updatedAtMs: Date.now(),
      }).extensionFiles.find((f) => f.extensionId === selectedFile.extensionId);
      if (refreshed) {
        setEditorJsonText(refreshed.appJsonText);
      }
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : 'Falha ao salvar aplicação editável.'
      );
    }
  };

  const handleCopyAppJson = async (entry: ExtensionAppFileEntry) => {
    try {
      const text = selectedFile?.extensionId === entry.extensionId ? editorJsonText : entry.appJsonText;
      await navigator.clipboard.writeText(text);
      setCopiedId(entry.extensionId);
      setTimeout(() => setCopiedId((cur) => (cur === entry.extensionId ? null : cur)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadAppJson = (entry: ExtensionAppFileEntry) => {
    const text = selectedFile?.extensionId === entry.extensionId ? editorJsonText : entry.appJsonText;
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = entry.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-xl bg-stone-900 border border-stone-800 overflow-hidden flex flex-col">
      {/* Explorer Header */}
      <div className="px-4 py-3 bg-stone-950/90 border-b border-stone-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <AppWindow className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="text-sm font-bold text-stone-100 truncate">
            Navegador de Sistema · Extensões
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onReload && (
            <button
              type="button"
              disabled={reloading || Boolean(busyKey)}
              onClick={() => void onReload()}
              className="min-h-[36px] px-3 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`} />
              <span>Recarregar</span>
            </button>
          )}

          {isBureaucrat && (
            <>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={async () => {
                  const minimal = { ...states };
                  for (const ext of GAME_EXTENSIONS_CATALOG) {
                    if (!ext.critical) minimal[ext.id] = false;
                  }
                  await onPersistExtensions(
                    minimal,
                    notes,
                    'minimal',
                    'Apenas extensões essenciais mantidas ativas.'
                  );
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Power className="w-3.5 h-3.5 text-stone-400" />
                <span>Só Essenciais</span>
              </button>

              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() =>
                  void onPersistExtensions(
                    { ...DEFAULT_GAME_EXTENSION_STATES },
                    notes,
                    'enable_all',
                    'Todas as extensões em Sistema/Extensões/Extensões foram ativadas.'
                  )
                }
                className="min-h-[36px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {loaded && publishedOnServer !== false
                    ? 'Ativar Todas'
                    : 'Publicar e Ativar Todas'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Navigation & Address Bar */}
      <div className="px-3 py-2.5 bg-stone-900 border-b border-stone-800 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={handleBack}
            aria-label="Voltar pasta"
            className="min-h-[36px] min-w-[36px] px-2 rounded-md bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-200 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={handleForward}
            aria-label="Avançar pasta"
            className="min-h-[36px] min-w-[36px] px-2 rounded-md bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-200 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canGoUp}
            onClick={handleUp}
            aria-label="Subir para pasta pai"
            className="min-h-[36px] min-w-[36px] px-2 rounded-md bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-200 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Breadcrumbs */}
        <nav
          aria-label="Caminho das extensões no sistema"
          className="flex-1 min-w-[200px] min-h-[36px] px-3 py-1 rounded-md bg-stone-950 border border-stone-700 flex items-center flex-wrap gap-1 text-xs font-mono"
        >
          <HardDrive className="w-3.5 h-3.5 text-amber-400 shrink-0 mr-1" />
          {breadcrumbs.map((folder, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={folder.id}>
                {idx > 0 && (
                  <ChevronRight className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                )}
                <button
                  type="button"
                  onClick={() => navigateFolder(folder.id)}
                  className={`px-1.5 py-0.5 rounded hover:bg-stone-800 cursor-pointer ${
                    isLast ? 'text-amber-300 font-bold' : 'text-stone-300'
                  }`}
                >
                  {folder.name}
                </button>
              </React.Fragment>
            );
          })}

          {selectedFile && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-stone-600 shrink-0" />
              <span className="text-emerald-300 font-semibold">{selectedFile.fileName}</span>
            </>
          )}
        </nav>

        {/* Search & View Switcher */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar aplicação..."
              className="min-h-[36px] w-40 sm:w-48 pl-8 pr-2.5 py-1 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center rounded-md bg-stone-950 border border-stone-700 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('details')}
              aria-label="Lista com detalhes"
              className={`min-h-[32px] px-2 rounded flex items-center text-xs cursor-pointer ${
                viewMode === 'details'
                  ? 'bg-amber-500 text-stone-950 font-semibold'
                  : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('icons')}
              aria-label="Grade de ícones"
              className={`min-h-[32px] px-2 rounded flex items-center text-xs cursor-pointer ${
                viewMode === 'icons'
                  ? 'bg-amber-500 text-stone-950 font-semibold'
                  : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Split Workspace: Left System Folder Tree + Center Files + Right Application Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
        {/* Left Directory Tree: Sistema > Extensões > Extensões */}
        <aside
          aria-label="Árvore de diretórios do Sistema"
          className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-stone-800 bg-stone-950/40 p-2.5 space-y-1"
        >
          <button
            type="button"
            onClick={() => navigateFolder(SYSTEM_ROOT_FOLDER_ID)}
            className={`w-full px-2.5 py-2 rounded-md text-left text-xs font-semibold flex items-center gap-2 cursor-pointer ${
              currentFolderId === SYSTEM_ROOT_FOLDER_ID
                ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                : 'text-stone-200 hover:bg-stone-800/70'
            }`}
          >
            {currentFolderId === SYSTEM_ROOT_FOLDER_ID ? (
              <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>Sistema</span>
          </button>

          <div className="pl-4 space-y-1">
            <button
              type="button"
              onClick={() => navigateFolder(EXTENSIONS_PARENT_FOLDER_ID)}
              className={`w-full px-2.5 py-1.5 rounded-md text-left text-xs font-medium flex items-center gap-2 cursor-pointer ${
                currentFolderId === EXTENSIONS_PARENT_FOLDER_ID
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'text-stone-300 hover:bg-stone-800/70'
              }`}
            >
              {currentFolderId === EXTENSIONS_PARENT_FOLDER_ID ? (
                <FolderOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
              )}
              <span>Extensões</span>
            </button>

            <div className="pl-4">
              <button
                type="button"
                onClick={() => navigateFolder(EXTENSIONS_INNER_FOLDER_ID)}
                className={`w-full px-2.5 py-1.5 rounded-md text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer ${
                  currentFolderId === EXTENSIONS_INNER_FOLDER_ID
                    ? 'bg-stone-800 text-amber-300 font-semibold'
                    : 'text-stone-300 hover:bg-stone-800/60'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {currentFolderId === EXTENSIONS_INNER_FOLDER_ID ? (
                    <FolderOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <Folder className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                  )}
                  <span className="truncate">Extensões</span>
                </span>
                <span className="text-[10px] font-mono tabular-nums text-stone-400">
                  {tree.extensionFiles.length}
                </span>
              </button>
            </div>
          </div>
        </aside>

        {/* Center File / Folder Listing */}
        <section
          aria-label="Arquivos e pastas de extensões"
          className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-stone-800 flex flex-col max-h-[420px] lg:max-h-[560px] overflow-hidden"
        >
          <div className="px-3.5 py-2 bg-stone-950/60 border-b border-stone-800 flex items-center justify-between text-[11px] text-stone-400 font-mono tabular-nums">
            <span>
              {subfolders.length > 0
                ? `${subfolders.length} pasta(s)`
                : `${appFiles.length} arquivo(s) de aplicação editável`}
            </span>
            <span>{currentFolder?.name}</span>
          </div>

          <div className="flex-1 overflow-y-auto">
            {viewMode === 'details' ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-stone-950 border-b border-stone-800 text-stone-400">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Nome</th>
                    <th className="py-2 px-3 font-semibold">Tipo</th>
                    <th className="py-2 px-3 font-semibold text-right">Estado / Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800/70">
                  {subfolders.map((dir) => (
                    <tr
                      key={dir.id}
                      onClick={() => setSelectedFolderId(dir.id)}
                      onDoubleClick={() => navigateFolder(dir.id)}
                      className={`cursor-pointer transition ${
                        selectedFolderId === dir.id
                          ? 'bg-amber-500/15 text-amber-100'
                          : 'hover:bg-stone-800/50 text-stone-200'
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2 font-semibold">
                          <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>{dir.name}</span>
                        </div>
                        <div className="text-[11px] text-stone-400 pl-6 truncate">
                          {dir.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-stone-300 whitespace-nowrap">
                        {dir.classification}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigateFolder(dir.id);
                          }}
                          className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-[11px] font-semibold text-stone-100 cursor-pointer"
                        >
                          Abrir
                        </button>
                      </td>
                    </tr>
                  ))}

                  {appFiles.map((file) => {
                    const isSelected = selectedAppId === file.extensionId;
                    const busy = busyKey === file.extensionId || busyKey === 'enable_all' || busyKey === 'minimal';
                    return (
                      <tr
                        key={file.extensionId}
                        onClick={() => openAppFile(file)}
                        onDoubleClick={() => openAppFile(file)}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? 'bg-amber-500/15 text-amber-100'
                            : 'hover:bg-stone-800/50 text-stone-200'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <AppWindow className="w-4 h-4 text-emerald-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold text-stone-100 truncate">
                                {file.displayName}
                              </div>
                              <div className="text-[11px] font-mono text-stone-400 truncate">
                                {file.fileName} · v{file.version}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-stone-300">
                          {file.classification}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                file.enabled ? 'text-emerald-300' : 'text-red-300'
                              }`}
                            >
                              {file.enabled ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5" />
                              )}
                              <span>{file.enabled ? 'Ativa' : 'Off'}</span>
                            </span>
                            {isBureaucrat && (
                              <button
                                type="button"
                                disabled={Boolean(busyKey)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleToggleAppEnabled(file);
                                }}
                                className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                                  file.enabled
                                    ? 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-200'
                                    : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-stone-950'
                                }`}
                              >
                                {busy ? '...' : file.enabled ? 'Desativar' : 'Ativar'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {subfolders.map((dir) => (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => setSelectedFolderId(dir.id)}
                    onDoubleClick={() => navigateFolder(dir.id)}
                    className={`p-3 rounded-lg border text-left flex flex-col items-start gap-2 cursor-pointer transition ${
                      selectedFolderId === dir.id
                        ? 'bg-amber-500/15 border-amber-500/60 text-amber-100'
                        : 'bg-stone-950/60 border-stone-800 hover:bg-stone-800/60 text-stone-200'
                    }`}
                  >
                    <Folder className="w-7 h-7 text-amber-400" />
                    <div className="w-full min-w-0">
                      <div className="text-xs font-bold truncate">{dir.name}</div>
                      <div className="text-[10px] text-stone-400">{dir.classification}</div>
                    </div>
                  </button>
                ))}

                {appFiles.map((file) => {
                  const isSelected = selectedAppId === file.extensionId;
                  return (
                    <button
                      key={file.extensionId}
                      type="button"
                      onClick={() => openAppFile(file)}
                      onDoubleClick={() => openAppFile(file)}
                      className={`p-3 rounded-lg border text-left flex flex-col items-start gap-2 cursor-pointer transition ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-100'
                          : 'bg-stone-950/60 border-stone-800 hover:bg-stone-800/60 text-stone-200'
                      }`}
                    >
                      <AppWindow
                        className={`w-7 h-7 ${
                          file.enabled ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      />
                      <div className="w-full min-w-0">
                        <div className="text-xs font-bold truncate">{file.fileName}</div>
                        <div className="text-[10px] text-stone-400 truncate">
                          {file.classification}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Application File Inspector & Editor */}
        <section
          aria-label="Inspetor e editor de aplicação editável"
          className="lg:col-span-4 bg-stone-950/30 flex flex-col max-h-[560px] overflow-hidden"
        >
          {selectedFile ? (
            <>
              <div className="px-4 py-3 border-b border-stone-800 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <AppWindow className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h3 className="text-xs sm:text-sm font-bold text-stone-100 truncate">
                        {selectedFile.displayName}
                      </h3>
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-stone-400">
                      Tipo: {EXTENSION_APP_FILE_CLASSIFICATION} · v{selectedFile.version} ·{' '}
                      {formatOsBytes(selectedFile.bytes)}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-stone-400 truncate">
                      {selectedFile.fullPath}
                    </div>
                  </div>
                </div>

                {!isBureaucrat && (
                  <div className="pt-1 flex items-center gap-1.5 text-[11px] text-amber-300/90">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Modo somente leitura: somente burocratas editam aplicações do sistema.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 p-3 flex flex-col min-h-[240px]">
                <textarea
                  aria-label={`Manifesto editável de ${selectedFile.fileName}`}
                  value={editorJsonText}
                  onChange={(e) => setEditorJsonText(e.target.value)}
                  readOnly={!isBureaucrat}
                  spellCheck={false}
                  className="flex-1 w-full p-3 rounded-lg bg-stone-950 border border-stone-800 font-mono text-[11px] leading-relaxed text-stone-100 focus:outline-none focus:border-amber-500 resize-none"
                />
                {(editorError || jsonSyntaxError) && (
                  <div className="mt-2 text-[11px] text-red-300 font-mono">
                    {editorError || jsonSyntaxError}
                  </div>
                )}
              </div>

              <div className="px-3.5 py-2.5 border-t border-stone-800 bg-stone-900/60 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyAppJson(selectedFile)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === selectedFile.extensionId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === selectedFile.extensionId ? 'Copiado' : 'Copiar'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadAppJson(selectedFile)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar</span>
                  </button>
                </div>

                {isBureaucrat && (
                  <button
                    type="button"
                    disabled={Boolean(busyKey) || Boolean(jsonSyntaxError) || !isDirty}
                    onClick={() => void handleSaveEditedAppFile()}
                    className="min-h-[36px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar Aplicação</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 p-5 flex flex-col justify-center items-start gap-2 text-xs text-stone-400">
              <div className="font-semibold text-stone-200">
                {selectedFolderId && tree.folders[selectedFolderId]
                  ? `Pasta selecionada: ${tree.folders[selectedFolderId].name}`
                  : `Diretório atual: ${breadcrumbs.map((b) => b.name).join(' / ')}`}
              </div>
              <p className="leading-relaxed">
                {currentFolderId === EXTENSIONS_INNER_FOLDER_ID
                  ? 'Todas as extensões estão classificadas como Arquivo de Aplicação Editável dentro de Sistema / Extensões / Extensões. Selecione qualquer aplicação para inspecionar, editar ou alternar.'
                  : 'Dê um duplo clique na pasta exibida para navegar até a pasta das extensões dentro de Sistema / Extensões.'}
              </p>
              {selectedFolderId && tree.folders[selectedFolderId] && (
                <button
                  type="button"
                  onClick={() => navigateFolder(selectedFolderId)}
                  className="mt-2 min-h-[36px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
                >
                  Abrir Pasta {tree.folders[selectedFolderId].name}
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
