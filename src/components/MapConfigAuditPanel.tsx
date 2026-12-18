/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  Map as MapIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  EcosystemMapAuditReport,
  auditAllGameMaps,
} from '../game/mapConfigAudit.ts';
import {
  HEX_LEVEL_LIST,
  getDefaultWorldMapJson,
} from '../game/smwWorldMap.ts';

type AuditScope = 'stages' | 'islands';
type AuditStatusFilter = 'all' | 'error' | 'warning' | 'ok';

export const MapConfigAuditPanel: React.FC = () => {
  const [refreshTick, setRefreshTick] = useState(0);
  const [scope, setScope] = useState<AuditScope>('stages');
  const [statusFilter, setStatusFilter] = useState<AuditStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const report: EcosystemMapAuditReport = useMemo(() => {
    void refreshTick;
    return auditAllGameMaps(HEX_LEVEL_LIST, getDefaultWorldMapJson());
  }, [refreshTick]);

  const filteredStages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.stageResults.filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.hexId ?? '').toLowerCase().includes(q) ||
        (item.sourceFile ?? '').toLowerCase().includes(q) ||
        item.theme.toLowerCase().includes(q)
      );
    });
  }, [report.stageResults, statusFilter, searchQuery]);

  const filteredIslands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.islandResults.filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.islandId.toLowerCase().includes(q) ||
        item.worldType.toLowerCase().includes(q)
      );
    });
  }, [report.islandResults, statusFilter, searchQuery]);

  const handleExportReport = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diagnostico-mapas-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header card */}
      <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">
              Diagnóstico de Configuração dos Mapas
            </h3>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-700/60 text-emerald-300">
              GEW.12.C.1634.7EA
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Auditoria automática de dimensões, spawn do Mário, alinhamento de hitboxes de canos Warp, objetivos finais e integridade dos mundos e submundos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRefreshTick(t => t + 1)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
            Reverificar
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Relatório JSON
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="text-[11px] text-slate-400">Fases HEX Verificadas</div>
          <div className="mt-1 text-2xl font-bold text-white">{report.stagesChecked}</div>
          <div className="text-[11px] text-emerald-400 mt-0.5">
            {report.stagesOk} sem defeitos
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="text-[11px] text-slate-400">Mundos &amp; Submundos</div>
          <div className="mt-1 text-2xl font-bold text-white">{report.islandsChecked}</div>
          <div className="text-[11px] text-emerald-400 mt-0.5">
            {report.islandsOk} íntegros
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="text-[11px] text-slate-400">Erros Críticos</div>
          <div className={`mt-1 text-2xl font-bold ${report.totalErrors > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
            {report.totalErrors}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {report.autoFixableCount} auto-corrigíveis
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="text-[11px] text-slate-400">Avisos</div>
          <div className={`mt-1 text-2xl font-bold ${report.totalWarnings > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
            {report.totalWarnings}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Última checagem {new Date(report.checkedAtIso).toLocaleTimeString('pt-BR')}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScope('stages')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 border ${
              scope === 'stages'
                ? 'bg-sky-600/20 border-sky-400/60 text-sky-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Fases HEX ({report.stagesChecked})
          </button>
          <button
            type="button"
            onClick={() => setScope('islands')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 border ${
              scope === 'islands'
                ? 'bg-sky-600/20 border-sky-400/60 text-sky-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Mundos/Submundos ({report.islandsChecked})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filtrar por nome, HEX ou arquivo..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 w-60 focus:outline-none focus:border-sky-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as AuditStatusFilter)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100"
          >
            <option value="all">Todos os status</option>
            <option value="error">Com erros</option>
            <option value="warning">Com avisos</option>
            <option value="ok">Íntegros (OK)</option>
          </select>
        </div>
      </div>

      {/* Results table */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="max-h-[420px] overflow-auto">
          {scope === 'stages' ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/90 text-slate-400 sticky top-0 border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2 font-semibold">HEX</th>
                  <th className="px-3 py-2 font-semibold">Mapa</th>
                  <th className="px-3 py-2 font-semibold">Arquivo</th>
                  <th className="px-3 py-2 font-semibold">Dim.</th>
                  <th className="px-3 py-2 font-semibold">Warps</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredStages.slice(0, 120).map(item => (
                  <tr key={`${item.hexId ?? item.id}`} className="hover:bg-slate-800/40">
                    <td className="px-3 py-2 font-mono text-sky-300">{item.hexId ?? '—'}</td>
                    <td className="px-3 py-2 text-slate-100 font-medium">{item.name}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{item.sourceFile ?? '—'}</td>
                    <td className="px-3 py-2 font-mono text-slate-300">
                      {item.width}×{item.height}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-300">{item.pipeWarpsCount}</td>
                    <td className="px-3 py-2">
                      {item.status === 'ok' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> OK
                        </span>
                      ) : item.status === 'error' ? (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                          <XCircle className="w-3.5 h-3.5" /> {item.errorsCount} erro(s)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" /> {item.warningsCount} aviso(s)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-400 max-w-xs truncate">
                      {item.defects.length === 0 ? (
                        'Configuração válida'
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Info className="w-3 h-3 shrink-0 text-sky-400" />
                          {item.defects[0].message}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/90 text-slate-400 sticky top-0 border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2 font-semibold">ID</th>
                  <th className="px-3 py-2 font-semibold">Mundo</th>
                  <th className="px-3 py-2 font-semibold">Tipo</th>
                  <th className="px-3 py-2 font-semibold">Nós</th>
                  <th className="px-3 py-2 font-semibold">Estradas</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredIslands.map(island => (
                  <tr key={island.islandId} className="hover:bg-slate-800/40">
                    <td className="px-3 py-2 font-mono text-sky-300">{island.islandId}</td>
                    <td className="px-3 py-2 text-slate-100 font-medium">{island.name}</td>
                    <td className="px-3 py-2 text-slate-300">
                      {island.worldType === 'subworld' ? 'Submundo' : 'Principal'}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-300">{island.nodesCount}</td>
                    <td className="px-3 py-2 font-mono text-slate-300">{island.pathsCount}</td>
                    <td className="px-3 py-2">
                      {island.status === 'ok' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> OK
                        </span>
                      ) : island.status === 'error' ? (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                          <XCircle className="w-3.5 h-3.5" /> {island.errorsCount} erro(s)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" /> {island.warningsCount} aviso(s)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-400">
                      {island.defects.length === 0 ? 'Topologia íntegra' : island.defects[0].message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {scope === 'stages' && filteredStages.length > 120 && (
          <div className="px-3 py-2 border-t border-slate-800 text-[11px] text-slate-400 bg-slate-950/60">
            Exibindo os primeiros 120 de {filteredStages.length} mapas filtrados. Use a busca para refinar ou exporte o relatório JSON completo.
          </div>
        )}
      </div>
    </div>
  );
};
