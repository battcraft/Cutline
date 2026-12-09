import { Trash2, ArrowUpRight } from 'lucide-react';
import { ENGINE_LABELS } from '../data/skillsCatalog';
import type { SavedRun } from '../types/studio';

interface SavedRunsViewProps {
  runs: SavedRun[];
  onLoadRun: (run: SavedRun) => void;
  onDeleteRun: (id: string) => void;
}

export function SavedRunsView({ runs, onLoadRun, onDeleteRun }: SavedRunsViewProps) {
  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-6">
      <div className="border-b border-slate-800 pb-6 space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Saved Production Runs</h1>
        <p className="text-sm text-slate-400">
          Reopen previous storyboards, agent routing decisions, and rendered compositions stored locally.
        </p>
      </div>

      {runs.length === 0 ? (
        <div className="border border-dashed border-slate-800 rounded-xl p-12 text-center text-sm text-slate-400">
          No saved runs yet. Generate a production plan in the Workbench and save it here.
        </div>
      ) : (
        <div className="border border-slate-800 rounded-xl bg-[#13161C] divide-y divide-slate-800/80 overflow-hidden">
          {runs.map((run) => {
            const totalSec = run.plan.beats.reduce((s, b) => s + b.durationSec, 0);
            return (
              <div
                key={run.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#161A22] transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <h3 className="text-sm font-semibold text-slate-100 truncate">
                    {run.plan.projectTitle}
                  </h3>
                  <p className="text-xs text-slate-400 line-clamp-1">{run.brief}</p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{ENGINE_LABELS[run.plan.visualEngine]?.label ?? run.plan.visualEngine}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{run.plan.beats.length} beats</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{totalSec.toFixed(1)}s</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(run.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadRun(run)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 transition-colors"
                  >
                    Open in Workbench
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRun(run.id)}
                    aria-label="Delete saved run"
                    className="p-2 text-slate-400 bg-[#0F1218] border border-slate-800 rounded-md hover:text-red-400 hover:border-red-500/40 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
