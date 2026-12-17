/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Database,
  Download,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  LayoutGrid,
  List,
  Lock,
  RefreshCw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { formatFirebaseUploadError } from '../firebase.ts';
import {
  deleteFirebaseDocumentByBureaucrat,
  FIREBASE_COLLECTIONS_CATALOG,
  FIREBASE_FOLDER_CLASSIFICATION,
  FIREBASE_JSON_FILE_CLASSIFICATION,
  FirebaseJsonFileEntry,
  formatOsBytes,
  getCollectionCatalogEntry,
  listFirebaseFolderDocuments,
  OsViewMode,
  ROOM_SUBCOLLECTION_NAMES,
  saveFirebaseJsonDocumentByBureaucrat,
} from '../game/adminFileExplorer.ts';

interface FirebaseDatabaseExplorerProps {
  isBureaucrat: boolean;
  onDataMutated?: () => void;
}

export const FirebaseDatabaseExplorer: React.FC<FirebaseDatabaseExplorerProps> = ({
  isBureaucrat,
  onDataMutated,
}) => {
  // '' = root ("Banco Firebase"), otherwise '<collection>' or 'rooms/<roomId>/players'
  const [currentPath, setCurrentPath] = useState<string>('');
  const [history, setHistory] = useState<string[]>(['']);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [viewMode, setViewMode] = useState<OsViewMode>('details');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [files, setFiles] = useState<FirebaseJsonFileEntry[]>([]);
  const [selectedFile, setSelectedFile] = useState<FirebaseJsonFileEntry | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [editorText, setEditorText] = useState<string>('');
  const [savingDoc, setSavingDoc] = useState<boolean>(false);
  const [deletingDoc, setDeletingDoc] = useState<boolean>(false);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeCatalog = useMemo(
    () => (currentPath ? getCollectionCatalogEntry(currentPath) : null),
    [currentPath]
  );

  const navigateTo = useCallback(
    (nextPath: string) => {
      const normalized = nextPath.split('/').filter(Boolean).join('/');
      setCurrentPath(normalized);
      setSelectedFile(null);
      setSelectedFolderId(null);
      setEditorText('');
      setConfirmDeleteDocId(null);
      setErrorMsg(null);
      setStatusMsg(null);
      setSearchTerm('');
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        if (sliced[sliced.length - 1] === normalized) return sliced;
        return [...sliced, normalized];
      });
      setHistoryIndex((prev) => {
        const sliced = history.slice(0, prev + 1);
        if (sliced[sliced.length - 1] === normalized) return prev;
        return sliced.length;
      });
    },
    [history, historyIndex]
  );

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const canGoUp = currentPath.length > 0;

  const handleBack = () => {
    if (!canGoBack) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setCurrentPath(history[nextIdx]);
    setSelectedFile(null);
    setSelectedFolderId(null);
    setEditorText('');
    setConfirmDeleteDocId(null);
  };

  const handleForward = () => {
    if (!canGoForward) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setCurrentPath(history[nextIdx]);
    setSelectedFile(null);
    setSelectedFolderId(null);
    setEditorText('');
    setConfirmDeleteDocId(null);
  };

  const handleUp = () => {
    if (!canGoUp) return;
    const parts = currentPath.split('/').filter(Boolean);
    if (parts.length <= 1) {
      navigateTo('');
    } else if (parts.length === 3 && parts[0] === 'rooms') {
      navigateTo('rooms');
    } else {
      navigateTo(parts.slice(0, -1).join('/'));
    }
  };

  const loadFolder = useCallback(
    async (targetPath: string) => {
      if (!isBureaucrat) return;
      if (!targetPath) {
        setFiles([]);
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const docs = await listFirebaseFolderDocuments(targetPath, 60);
        setFiles(docs);
        setSelectedFile((prev) => {
          if (!prev || prev.collectionPath !== targetPath) return null;
          const refreshed = docs.find((d) => d.docId === prev.docId) || null;
          if (refreshed) {
            setEditorText(refreshed.jsonText);
          }
          return refreshed;
        });
      } catch (err) {
        setFiles([]);
        setErrorMsg(formatFirebaseUploadError(err, 'world_online'));
      } finally {
        setLoading(false);
      }
    },
    [isBureaucrat]
  );

  useEffect(() => {
    if (isBureaucrat) {
      void loadFolder(currentPath);
    }
  }, [isBureaucrat, currentPath, loadFolder]);

  const pathSegments = useMemo(
    () => currentPath.split('/').filter(Boolean),
    [currentPath]
  );

  const filteredRootFolders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return FIREBASE_COLLECTIONS_CATALOG;
    return FIREBASE_COLLECTIONS_CATALOG.filter(
      (col) =>
        col.label.toLowerCase().includes(q) || col.description.toLowerCase().includes(q)
    );
  }, [searchTerm]);

  const filteredFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.fileName.toLowerCase().includes(q) ||
        f.docId.toLowerCase().includes(q) ||
        f.jsonText.toLowerCase().includes(q)
    );
  }, [files, searchTerm]);

  const openJsonFile = (entry: FirebaseJsonFileEntry) => {
    setSelectedFolderId(null);
    setSelectedFile(entry);
    setEditorText(entry.jsonText);
    setConfirmDeleteDocId(null);
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const jsonValidationError = useMemo(() => {
    if (!selectedFile) return null;
    try {
      const parsed = JSON.parse(editorText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return 'O arquivo texto JSON deve conter um objeto raiz { ... }.';
      }
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : 'Sintaxe JSON inválida.';
    }
  }, [selectedFile, editorText]);

  const isDirty = selectedFile ? editorText !== selectedFile.jsonText : false;

  const handleSaveTextFile = async () => {
    if (!selectedFile || !activeCatalog?.bureaucratWritable || savingDoc) return;
    if (jsonValidationError) {
      setErrorMsg(`JSON inválido: ${jsonValidationError}`);
      return;
    }
    setSavingDoc(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await saveFirebaseJsonDocumentByBureaucrat({
        collectionPath: selectedFile.collectionPath,
        docId: selectedFile.docId,
        rawJsonText: editorText,
        existingRawData: selectedFile.rawData,
      });
      await loadFolder(currentPath);
      onDataMutated?.();
      setStatusMsg(`Arquivo texto "${selectedFile.fileName}" salvo no Banco Firebase.`);
    } catch (err) {
      setErrorMsg(formatFirebaseUploadError(err, 'world_online'));
    } finally {
      setSavingDoc(false);
    }
  };

  const handleDeleteSelectedFile = async () => {
    if (!selectedFile || !activeCatalog?.bureaucratDeletable || deletingDoc) return;
    setDeletingDoc(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteFirebaseDocumentByBureaucrat({
        collectionPath: selectedFile.collectionPath,
        docId: selectedFile.docId,
      });
      const removedName = selectedFile.fileName;
      setSelectedFile(null);
      setEditorText('');
      setConfirmDeleteDocId(null);
      await loadFolder(currentPath);
      onDataMutated?.();
      setStatusMsg(`Arquivo "${removedName}" removido da coleção "${selectedFile.collectionPath}".`);
    } catch (err) {
      setErrorMsg(formatFirebaseUploadError(err, 'world_online'));
    } finally {
      setDeletingDoc(false);
    }
  };

  const handleDownloadJson = (entry: FirebaseJsonFileEntry) => {
    const content = selectedFile?.docId === entry.docId ? editorText : entry.jsonText;
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = entry.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async (entry: FirebaseJsonFileEntry) => {
    try {
      const text = selectedFile?.docId === entry.docId ? editorText : entry.jsonText;
      await navigator.clipboard.writeText(text);
      setCopiedId(entry.docId);
      setTimeout(() => setCopiedId((cur) => (cur === entry.docId ? null : cur)), 1600);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div className="rounded-xl bg-stone-900 border border-stone-800 overflow-hidden flex flex-col">
      {/* OS Window Title & Address Toolbar */}
      <div className="px-4 py-3 bg-stone-950/90 border-b border-stone-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="text-sm font-bold text-stone-100 truncate">
            Explorador de Arquivos · Banco de Dados Firebase
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs text-stone-400 tabular-nums">
          <span>Coleções = Pastas</span>
          <span aria-hidden="true">·</span>
          <span>Documentos JSON = Arquivo de Texto</span>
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
            title="Voltar"
            className="min-h-[36px] min-w-[36px] px-2 rounded-md bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-200 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={handleForward}
            aria-label="Avançar pasta"
            title="Avançar"
            className="min-h-[36px] min-w-[36px] px-2 rounded-md bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-200 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canGoUp}
            onClick={handleUp}
            aria-label="Subir nível"
            title="Pasta acima"
            className="min-h-[36px] min-w-[36px] px-2 rounded-md bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-200 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={loading || !currentPath}
            onClick={() => void loadFolder(currentPath)}
            aria-label="Atualizar pasta"
            title="Atualizar"
            className="min-h-[36px] min-w-[36px] px-2 rounded-md bg-stone-950 hover:bg-stone-800 border border-stone-700 text-stone-200 disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Breadcrumb Address Box */}
        <nav
          aria-label="Caminho no Banco Firebase"
          className="flex-1 min-w-[200px] min-h-[36px] px-3 py-1 rounded-md bg-stone-950 border border-stone-700 flex items-center flex-wrap gap-1 text-xs font-mono"
        >
          <button
            type="button"
            onClick={() => navigateTo('')}
            className={`px-1.5 py-0.5 rounded hover:bg-stone-800 flex items-center gap-1.5 cursor-pointer ${
              !currentPath ? 'text-amber-300 font-bold' : 'text-stone-300'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>Banco Firebase</span>
          </button>

          {pathSegments.map((seg, idx) => {
            const subPath = pathSegments.slice(0, idx + 1).join('/');
            const isLast = idx === pathSegments.length - 1;
            const isRoomDocMiddle = pathSegments.length === 3 && idx === 1 && pathSegments[0] === 'rooms';
            return (
              <React.Fragment key={subPath}>
                <ChevronRight className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                <button
                  type="button"
                  disabled={isRoomDocMiddle}
                  onClick={() => {
                    if (!isRoomDocMiddle) navigateTo(subPath);
                  }}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    isLast
                      ? 'text-amber-300 font-bold'
                      : isRoomDocMiddle
                      ? 'text-stone-400 cursor-default'
                      : 'text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  {seg}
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
              placeholder="Filtrar pasta..."
              className="min-h-[36px] w-44 sm:w-52 pl-8 pr-2.5 py-1 rounded-md bg-stone-950 border border-stone-700 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center rounded-md bg-stone-950 border border-stone-700 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('details')}
              aria-label="Visualização em Lista"
              title="Lista com detalhes"
              className={`min-h-[32px] px-2 rounded flex items-center gap-1 text-xs cursor-pointer ${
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
              aria-label="Visualização em Ícones"
              title="Ícones"
              className={`min-h-[32px] px-2 rounded flex items-center gap-1 text-xs cursor-pointer ${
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

      {/* Inline Status / Error Feedback */}
      {(errorMsg || statusMsg) && (
        <div
          role={errorMsg ? 'alert' : 'status'}
          className={`px-4 py-2.5 border-b text-xs flex items-center justify-between gap-2 ${
            errorMsg
              ? 'bg-red-950/60 border-red-800/70 text-red-100'
              : 'bg-emerald-950/50 border-emerald-800/70 text-emerald-100'
          }`}
        >
          <span className="flex items-center gap-2">
            {errorMsg ? (
              <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />
            ) : (
              <Check className="w-4 h-4 text-emerald-300 shrink-0" />
            )}
            <span>{errorMsg || statusMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setStatusMsg(null);
            }}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* OS Explorer Split Body: Left Tree + Center Pane + Right Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
        {/* Left Directory Tree */}
        <aside
          aria-label="Árvore de pastas do Banco Firebase"
          className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-stone-800 bg-stone-950/40 p-2.5 space-y-1 max-h-[320px] lg:max-h-[580px] overflow-y-auto"
        >
          <button
            type="button"
            onClick={() => navigateTo('')}
            className={`w-full px-2.5 py-2 rounded-md text-left text-xs font-semibold flex items-center gap-2 cursor-pointer ${
              !currentPath
                ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                : 'text-stone-200 hover:bg-stone-800/70'
            }`}
          >
            <HardDrive className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">Banco Firebase (Raiz)</span>
          </button>

          <div className="pl-3 space-y-0.5 pt-1">
            {FIREBASE_COLLECTIONS_CATALOG.map((col) => {
              const active =
                currentPath === col.id || currentPath.startsWith(`${col.id}/`);
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => navigateTo(col.id)}
                  className={`w-full px-2.5 py-1.5 rounded-md text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                    active
                      ? 'bg-stone-800 text-amber-300 font-semibold'
                      : 'text-stone-300 hover:bg-stone-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {active ? (
                      <FolderOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                    )}
                    <span className="font-mono truncate">{col.label}</span>
                  </span>
                  <span className="text-[10px] text-stone-500 shrink-0">
                    {col.classification}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center File / Folder Viewport */}
        <section
          aria-label="Conteúdo da pasta selecionada"
          className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-stone-800 flex flex-col max-h-[420px] lg:max-h-[580px] overflow-hidden"
        >
          <div className="px-3.5 py-2 bg-stone-950/60 border-b border-stone-800 flex items-center justify-between text-[11px] text-stone-400 font-mono tabular-nums">
            <span>
              {!currentPath
                ? `${filteredRootFolders.length} pastas de coleção`
                : loading
                ? 'Carregando pasta...'
                : `${filteredFiles.length} arquivo(s) de texto (.json)`}
            </span>
            <span>{activeCatalog ? activeCatalog.classification : FIREBASE_FOLDER_CLASSIFICATION}</span>
          </div>

          <div className="flex-1 overflow-y-auto">
            {!currentPath ? (
              viewMode === 'details' ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-stone-950 border-b border-stone-800 text-stone-400">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Nome</th>
                      <th className="py-2 px-3 font-semibold">Tipo</th>
                      <th className="py-2 px-3 font-semibold text-right">Acesso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/70">
                    {filteredRootFolders.map((col) => (
                      <tr
                        key={col.id}
                        onClick={() => setSelectedFolderId(col.id)}
                        onDoubleClick={() => navigateTo(col.id)}
                        className={`cursor-pointer transition ${
                          selectedFolderId === col.id
                            ? 'bg-amber-500/15 text-amber-100'
                            : 'hover:bg-stone-800/50 text-stone-200'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2 font-mono font-semibold">
                            <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                            <span className="truncate">{col.label}</span>
                          </div>
                          <div className="text-[11px] text-stone-400 pl-6 truncate">
                            {col.description}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-stone-300 whitespace-nowrap">
                          {col.classification}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigateTo(col.id);
                            }}
                            className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-[11px] font-semibold text-stone-100 cursor-pointer"
                          >
                            Abrir
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredRootFolders.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setSelectedFolderId(col.id)}
                      onDoubleClick={() => navigateTo(col.id)}
                      className={`p-3 rounded-lg border text-left flex flex-col items-start gap-2 cursor-pointer transition ${
                        selectedFolderId === col.id
                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-100'
                          : 'bg-stone-950/60 border-stone-800 hover:bg-stone-800/60 text-stone-200'
                      }`}
                    >
                      <Folder className="w-7 h-7 text-amber-400" />
                      <div className="w-full min-w-0">
                        <div className="text-xs font-mono font-bold truncate">{col.label}</div>
                        <div className="text-[10px] text-stone-400">{col.classification}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : loading ? (
              <div className="p-6 text-xs text-stone-400">
                Lendo documentos JSON na coleção /{currentPath}...
              </div>
            ) : filteredFiles.length === 0 ? (
              <div className="p-6 text-xs text-stone-400">
                Esta pasta está vazia ou nenhum arquivo JSON corresponde ao filtro.
              </div>
            ) : viewMode === 'details' ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-stone-950 border-b border-stone-800 text-stone-400">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Nome</th>
                    <th className="py-2 px-3 font-semibold">Tipo</th>
                    <th className="py-2 px-3 font-semibold text-right">Tamanho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800/70">
                  {filteredFiles.map((file) => {
                    const isSelected = selectedFile?.docId === file.docId;
                    return (
                      <tr
                        key={file.docId}
                        onClick={() => openJsonFile(file)}
                        onDoubleClick={() => openJsonFile(file)}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? 'bg-amber-500/15 text-amber-100'
                            : 'hover:bg-stone-800/50 text-stone-200'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2 font-mono">
                            <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                            <span className="truncate font-medium">{file.fileName}</span>
                          </div>
                          {currentPath === 'rooms' && (
                            <div className="pl-6 pt-1 flex flex-wrap gap-1.5">
                              {ROOM_SUBCOLLECTION_NAMES.map((sub) => (
                                <button
                                  key={sub}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigateTo(`rooms/${file.docId}/${sub}`);
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-[10px] font-mono text-amber-300 flex items-center gap-1 cursor-pointer"
                                >
                                  <Folder className="w-3 h-3" />
                                  <span>{sub}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-stone-300 whitespace-nowrap">
                          {file.classification}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-400 whitespace-nowrap">
                          {formatOsBytes(file.bytes)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {filteredFiles.map((file) => {
                  const isSelected = selectedFile?.docId === file.docId;
                  return (
                    <button
                      key={file.docId}
                      type="button"
                      onClick={() => openJsonFile(file)}
                      onDoubleClick={() => openJsonFile(file)}
                      className={`p-3 rounded-lg border text-left flex flex-col items-start gap-2 cursor-pointer transition ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-100'
                          : 'bg-stone-950/60 border-stone-800 hover:bg-stone-800/60 text-stone-200'
                      }`}
                    >
                      <FileText className="w-7 h-7 text-sky-400" />
                      <div className="w-full min-w-0">
                        <div className="text-xs font-mono font-semibold truncate">
                          {file.fileName}
                        </div>
                        <div className="text-[10px] text-stone-400">
                          {file.classification} · {formatOsBytes(file.bytes)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right File Inspector & JSON Text Editor */}
        <section
          aria-label="Inspetor e editor de arquivo texto JSON"
          className="lg:col-span-4 bg-stone-950/30 flex flex-col max-h-[580px] overflow-hidden"
        >
          {selectedFile ? (
            <>
              <div className="px-4 py-3 border-b border-stone-800 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                      <h3 className="text-xs sm:text-sm font-mono font-bold text-stone-100 truncate">
                        {selectedFile.fileName}
                      </h3>
                    </div>
                    <div className="mt-1 text-[11px] text-stone-400 font-mono tabular-nums">
                      Tipo: {FIREBASE_JSON_FILE_CLASSIFICATION} (.json) ·{' '}
                      {selectedFile.fieldsCount} campos · {formatOsBytes(selectedFile.bytes)}
                    </div>
                  </div>
                </div>

                {!activeCatalog?.bureaucratWritable && (
                  <div className="pt-1 flex items-center gap-1.5 text-[11px] text-amber-300/90">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {activeCatalog?.readOnlyReason ||
                        'Arquivo texto somente leitura pelas regras do Firestore.'}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 p-3 flex flex-col min-h-[240px]">
                <textarea
                  aria-label={`Conteúdo de texto JSON de ${selectedFile.fileName}`}
                  value={editorText}
                  onChange={(e) => setEditorText(e.target.value)}
                  readOnly={!activeCatalog?.bureaucratWritable}
                  spellCheck={false}
                  className="flex-1 w-full p-3 rounded-lg bg-stone-950 border border-stone-800 font-mono text-[11px] leading-relaxed text-stone-100 focus:outline-none focus:border-amber-500 resize-none"
                />
                {jsonValidationError && (
                  <div className="mt-2 text-[11px] text-red-300 font-mono">
                    Sintaxe JSON inválida: {jsonValidationError}
                  </div>
                )}
              </div>

              <div className="px-3.5 py-2.5 border-t border-stone-800 bg-stone-900/60 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyJson(selectedFile)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === selectedFile.docId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === selectedFile.docId ? 'Copiado' : 'Copiar'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadJson(selectedFile)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {activeCatalog?.bureaucratDeletable && (
                    confirmDeleteDocId === selectedFile.docId ? (
                      <button
                        type="button"
                        disabled={deletingDoc}
                        onClick={() => void handleDeleteSelectedFile()}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-md bg-red-700 hover:bg-red-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {deletingDoc ? 'Excluindo...' : 'Confirmar Exclusão'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDocId(selectedFile.docId)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-md bg-stone-900 hover:bg-red-950/70 border border-stone-700 hover:border-red-700 text-stone-300 hover:text-red-200 text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </button>
                    )
                  )}

                  {activeCatalog?.bureaucratWritable && (
                    <button
                      type="button"
                      disabled={savingDoc || Boolean(jsonValidationError) || !isDirty}
                      onClick={() => void handleSaveTextFile()}
                      className="min-h-[36px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingDoc ? 'Salvando...' : 'Salvar Texto'}</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 p-5 flex flex-col justify-center items-start gap-2 text-xs text-stone-400">
              <div className="font-semibold text-stone-200">
                {selectedFolderId
                  ? `Pasta selecionada: /${selectedFolderId}`
                  : currentPath
                  ? `Pasta aberta: /${currentPath}`
                  : 'Nenhuma pasta ou arquivo selecionado'}
              </div>
              <p className="leading-relaxed">
                {currentPath
                  ? 'Clique em qualquer documento listado ao lado (classificado como Arquivo de Texto) para visualizar ou editar seu conteúdo JSON.'
                  : 'Todas as coleções do Firebase estão organizadas como pastas. Dê um duplo clique ou clique em "Abrir" para navegar pelos arquivos texto JSON.'}
              </p>
              {selectedFolderId && !currentPath && (
                <button
                  type="button"
                  onClick={() => navigateTo(selectedFolderId)}
                  className="mt-2 min-h-[36px] px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
                >
                  Abrir Pasta /{selectedFolderId}
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
