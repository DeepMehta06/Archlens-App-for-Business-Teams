import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { AnalysisRecord, AnalysisOutputs, DecisionRecord } from '../../../../src/app/records';
import type { CapabilityResult, ChangeReport } from '../../../../src/domain/types';
import type { ProjectRef } from '../../../../src/domain/document';
import { api, ApiException, type ApiError } from './api';

export interface AnalysisView {
  analysis: AnalysisRecord;
  report: ChangeReport | null;
  capability: CapabilityResult | null;
  outputs: AnalysisOutputs | null;
  decisions: DecisionRecord[];
}

export type Intent =
  | { type: 'assess'; skills: Array<{ name: string; requiredLevel: number }>; context: string }
  | { type: 'path'; skill: string; category?: string; current: number; target: number; context: string; accountId?: string };

export interface AppContextValue {
  project: ProjectRef | null;
  intent: Intent | null;
  setIntent: (intent: Intent | null) => void;
  analysisId: string | null;
  setAnalysisId: (id: string | null) => void;
  view: AnalysisView | null;
  viewError: ApiError | null;
  viewLoading: boolean;
  setView: (v: AnalysisView) => void;
  reloadView: () => Promise<void>;
  goTab: (tab: string) => void;
  refreshOverview: () => Promise<void>;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('AppContext missing');
  return ctx;
}

/** Loads the selected analysis and, while it is running, advances it every 2 seconds. */
export function useAnalysisView(analysisId: string | null) {
  const [view, setView] = useState<AnalysisView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const current = useRef<string | null>(null);
  current.current = analysisId;

  const load = useCallback(
    async (advance: boolean) => {
      const id = analysisId;
      if (!id) return;
      try {
        const next = await api<AnalysisView>(advance ? 'advanceAnalysis' : 'getAnalysis', { analysisId: id });
        if (current.current === id) {
          setView(next);
          setError(null);
        }
      } catch (err) {
        if (current.current === id) setError(err instanceof ApiException ? err.error : { code: 'unexpected', message: (err as Error).message });
      } finally {
        if (current.current === id) setTick((t) => t + 1);
      }
    },
    [analysisId],
  );

  useEffect(() => {
    setView(null);
    setError(null);
    if (!analysisId) return;
    setLoading(true);
    void load(false).finally(() => setLoading(false));
  }, [analysisId, load]);

  const running = view?.analysis.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => void load(true), 2000);
    return () => clearTimeout(timer);
  }, [running, tick, load]);

  const reload = useCallback(() => load(false), [load]);
  return { view, error, loading, setView, reload };
}
