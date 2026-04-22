"use client";

import { useEffect, useState, useCallback } from "react";
import { X, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useClient } from "@/providers/ClientProvider";
import { PlanProgress } from "@/app/components/ActionPlanProgress";
import type { Plan } from "@/app/types/types";

interface StorePanelProps {
  threadId: string | null;
  refreshKey?: number;
  onClose: () => void;
}


// --- Shared states ---

function LoadingState() {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-6 w-full" />
      ))}
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center">
      <p className="text-sm text-red-600">Failed to load artifacts</p>
      <p className="mt-1 text-xs text-muted-foreground">{message}</p>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center">
      <Database className="mb-2 h-12 w-12 text-gray-300" />
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

// --- Content parsing ---

/** Store values have content as an array of strings. For JSONL files each line is a
 *  separate JSON doc; for single-JSON files the doc is pretty-printed across many
 *  lines. This helper returns a single parsed doc by trying both shapes. */
function parseStoreDoc(val: any): any | null {
  if (!val?.content) return null;
  const content = val.content;
  if (!Array.isArray(content)) return null;
  const single = content.length === 1 ? content[0] : content.join("\n");
  try {
    return JSON.parse(single);
  } catch {
    return null;
  }
}

function parseJsonlValue(val: any): any[] {
  if (!val?.content) return [];
  const content = val.content;
  if (Array.isArray(content)) {
    const entries: any[] = [];
    for (const line of content) {
      if (typeof line === "string") {
        try {
          entries.push(JSON.parse(line));
        } catch {
          // skip unparseable lines
        }
      }
    }
    return entries;
  }
  return [];
}

// --- Evidence tables ---

interface EvidenceIndices {
  detections: any[];
  datasets: any[];
  observables: any[];
}

/** uid → classification string, built from classify_detection / classify_observable worklog entries */
type ClassificationMap = Record<string, string>;

const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  informational: 4,
};

function SeverityBadge({ severity }: { severity: string }) {
  const colors: Record<string, string> = {
    critical: "bg-red-900/30 text-red-400",
    high: "bg-red-800/20 text-red-300",
    medium: "bg-yellow-800/20 text-yellow-300",
    low: "bg-blue-800/20 text-blue-300",
    informational: "bg-gray-700/20 text-gray-400",
  };
  const colorClass = colors[severity.toLowerCase()] ?? "bg-gray-700/20 text-gray-400";
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium", colorClass)}>
      {severity}
    </span>
  );
}

/** Pick a human-friendly label for an observable based on its entity_type. */
function observableDisplayValue(o: any): string {
  if (!o) return "—";
  const asArray = (v: any) => (Array.isArray(v) ? v.filter(Boolean) : v ? [v] : []);
  switch (o.entity_type) {
    case "file":
      return o.value?.name || o.value?.path || "—";
    case "process":
      return o.process_args || o.file_name || o.file_path || "—";
    case "domain":
      return o.domain || "—";
    case "url":
      return o.url || "—";
    case "ipaddress":
      return asArray(o.ip)[0] || "—";
    case "device":
      return asArray(o.hostname)[0] || asArray(o.ip)[0] || o.crowdstrike_id || "—";
    case "user":
      return o.user || asArray(o.usernames)[0] || asArray(o.email)[0] || "—";
    case "email":
      return o.email_subject || asArray(o.email)[0] || o.email_messageid || "—";
    default:
      return "—";
  }
}

/** Summarize reputations — highest-severity score wins. */
function observableReputation(o: any): string | null {
  const reps = Array.isArray(o?.reputations) ? o.reputations : [];
  if (reps.length === 0) return null;
  // Highest base_score is worst reputation; fall back to first entry.
  const worst = reps.reduce((acc: any, r: any) => {
    if (!acc) return r;
    return (r?.base_score ?? 0) > (acc?.base_score ?? 0) ? r : acc;
  }, null);
  return worst?.score ?? null;
}

function ReputationBadge({ reputation }: { reputation: string | null }) {
  if (!reputation) return <span className="text-muted-foreground">—</span>;
  const colors: Record<string, string> = {
    Malicious: "bg-red-900/30 text-red-400",
    Suspicious: "bg-orange-900/30 text-orange-400",
    Questionable: "bg-yellow-900/30 text-yellow-300",
    Unknown: "bg-gray-700/20 text-gray-400",
    Neutral: "bg-gray-700/20 text-gray-400",
    Favorable: "bg-green-900/30 text-green-400",
    Trusted: "bg-green-900/30 text-green-400",
    Safe: "bg-green-900/30 text-green-400",
  };
  const colorClass = colors[reputation] ?? "bg-gray-700/20 text-gray-400";
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium", colorClass)}>
      {reputation}
    </span>
  );
}

const stripNulls = (obj: any): any => {
  if (Array.isArray(obj)) return obj.map(stripNulls);
  if (obj && typeof obj === "object") {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== null)
        .map(([k, v]) => [k, stripNulls(v)])
    );
  }
  return obj;
};

function EvidenceDetailModal({
  filePath,
  value,
  loading,
  onClose,
}: {
  filePath: string;
  value: Record<string, any> | null;
  loading: boolean;
  onClose: () => void;
}) {
  const formatted = (() => {
    if (!value) return null;
    const content = value.content;
    if (Array.isArray(content) && content.length > 0) {
      // Try whole-joined JSON first (pretty-printed single doc)
      try {
        return JSON.stringify(stripNulls(JSON.parse(content.join("\n"))), null, 2);
      } catch {
        // Fall through to JSONL handling
      }
      try {
        return content
          .map((line: string) => JSON.stringify(stripNulls(JSON.parse(line)), null, 2))
          .join("\n");
      } catch {
        return content.join("\n");
      }
    }
    return JSON.stringify(stripNulls(content), null, 2);
  })();

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[80vh] max-w-2xl overflow-hidden">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">
            {filePath.split("/").pop()}
          </DialogTitle>
          <p className="font-mono text-xs text-muted-foreground">{filePath}</p>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh]">
          {loading && <LoadingState />}
          {!loading && formatted && (
            <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">
              {formatted}
            </pre>
          )}
          {!loading && !value && (
            <p className="p-4 text-sm text-muted-foreground">Item not found</p>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function ClassificationBadge({ classification }: { classification?: string }) {
  if (!classification) return <span className="text-muted-foreground">—</span>;
  const label = classification.replace(/_/g, " ");
  const colors: Record<string, string> = {
    DECISIVE_TRUE_POSITIVE: "bg-red-900/30 text-red-400",
    LIKELY_TRUE_POSITIVE: "bg-orange-900/30 text-orange-400",
    LIKELY_FALSE_POSITIVE: "bg-yellow-900/30 text-yellow-300",
    DECISIVE_FALSE_POSITIVE: "bg-green-900/30 text-green-400",
    MALICIOUS: "bg-red-900/30 text-red-400",
    SUSPICIOUS: "bg-orange-900/30 text-orange-400",
    BENIGN: "bg-green-900/30 text-green-400",
    INCONCLUSIVE: "bg-gray-700/20 text-gray-400",
  };
  const colorClass = colors[classification] ?? "bg-gray-700/20 text-gray-400";
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium", colorClass)}>
      {label}
    </span>
  );
}

function EvidenceTables({
  indices,
  namespace,
  client,
  classifications,
}: {
  indices: EvidenceIndices;
  namespace: string[] | null;
  client: any;
  classifications: ClassificationMap;
}) {
  const { detections, datasets, observables } = indices;
  const [modalPath, setModalPath] = useState<string | null>(null);
  const [modalValue, setModalValue] = useState<Record<string, any> | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  const handleDoubleClick = useCallback(
    async (filePath: string) => {
      if (!namespace || !filePath) return;
      setModalPath(filePath);
      setModalLoading(true);
      try {
        const item = await client.store.getItem(namespace, filePath);
        setModalValue(item?.value ?? null);
      } catch {
        setModalValue(null);
      } finally {
        setModalLoading(false);
      }
    },
    [client, namespace]
  );

  const detectionsTable = (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-border text-left text-[10px] text-muted-foreground">
          <th className="pb-1 pr-2 font-medium">Title</th>
          <th className="pb-1 pr-2 font-medium">Severity</th>
          <th className="pb-1 pr-2 font-medium">Classification</th>
          <th className="pb-1 pr-2 font-medium">Source</th>
          <th className="pb-1 font-medium">Time</th>
        </tr>
      </thead>
      <tbody>
        {[...detections]
          .sort((a, b) => (SEVERITY_ORDER[a.severity?.toLowerCase()] ?? 5) - (SEVERITY_ORDER[b.severity?.toLowerCase()] ?? 5))
          .map((d, i) => (
          <tr
            key={d.uid ?? i}
            onDoubleClick={() => d.file_path && handleDoubleClick(d.file_path)}
            className="cursor-pointer border-b border-border/50 transition-colors hover:bg-accent"
          >
            <td className="max-w-[140px] truncate py-1.5 pr-2">{d.title}</td>
            <td className="py-1.5 pr-2">
              <SeverityBadge severity={d.severity} />
            </td>
            <td className="py-1.5 pr-2">
              <ClassificationBadge classification={classifications[d.uid]} />
            </td>
            <td className="max-w-[100px] truncate py-1.5 pr-2 text-muted-foreground">
              {d.product_name}
            </td>
            <td className="whitespace-nowrap py-1.5 text-muted-foreground">
              {d.time
                ? new Date(d.time).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })
                : "—"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const observablesTable = (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-border text-left text-[10px] text-muted-foreground">
          <th className="pb-1 pr-2 font-medium">Type</th>
          <th className="pb-1 pr-2 font-medium">Value</th>
          <th className="pb-1 pr-2 font-medium">Reputation</th>
          <th className="pb-1 font-medium">Classification</th>
        </tr>
      </thead>
      <tbody>
        {[...observables]
          .sort((a, b) => (a.entity_type ?? "").localeCompare(b.entity_type ?? ""))
          .map((o, i) => (
          <tr
            key={o.uid ?? i}
            onDoubleClick={() => o.file_path && handleDoubleClick(o.file_path)}
            className="cursor-pointer border-b border-border/50 transition-colors hover:bg-accent"
          >
            <td className="py-1.5 pr-2 capitalize">{o.entity_type}</td>
            <td
              className="max-w-[240px] truncate py-1.5 pr-2 font-mono text-foreground"
              title={observableDisplayValue(o)}
            >
              {observableDisplayValue(o)}
            </td>
            <td className="py-1.5 pr-2">
              <ReputationBadge reputation={observableReputation(o)} />
            </td>
            <td className="py-1.5">
              <ClassificationBadge classification={classifications[o.uid]} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const datasetsTable = (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-border text-left text-[10px] text-muted-foreground">
          <th className="pb-1 pr-2 font-medium">Source Type</th>
          <th className="pb-1 font-medium">ID</th>
        </tr>
      </thead>
      <tbody>
        {datasets.map((d, i) => (
          <tr
            key={d.uid ?? i}
            onDoubleClick={() => d.file_path && handleDoubleClick(d.file_path)}
            className="cursor-pointer border-b border-border/50 transition-colors hover:bg-accent"
          >
            <td className="py-1.5 pr-2">{d.source_type}</td>
            <td className="py-1.5 font-mono text-muted-foreground">
              {d.uid?.slice(0, 8)}...
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  if (detections.length === 0 && observables.length === 0 && datasets.length === 0) {
    return <EmptyState message="No evidence in this case" />;
  }

  const defaultTab =
    detections.length > 0 ? "detections" :
    observables.length > 0 ? "observables" :
    "datasets";

  return (
    <>
      {modalPath && (
        <EvidenceDetailModal
          filePath={modalPath}
          value={modalValue}
          loading={modalLoading}
          onClose={() => { setModalPath(null); setModalValue(null); }}
        />
      )}
      <Tabs defaultValue={defaultTab} className="flex h-full min-h-0 flex-col gap-0">
        <TabsList className="mx-2 mt-2 flex-shrink-0">
          <TabsTrigger value="detections">
            Detections ({detections.length})
          </TabsTrigger>
          <TabsTrigger value="observables">
            Observables ({observables.length})
          </TabsTrigger>
          {datasets.length > 0 && (
            <TabsTrigger value="datasets">
              Datasets ({datasets.length})
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="detections" className="min-h-0 flex-1">
          <ScrollArea className="h-full px-2 py-1">{detectionsTable}</ScrollArea>
        </TabsContent>
        <TabsContent value="observables" className="min-h-0 flex-1">
          <ScrollArea className="h-full px-2 py-1">{observablesTable}</ScrollArea>
        </TabsContent>
        {datasets.length > 0 && (
          <TabsContent value="datasets" className="min-h-0 flex-1">
            <ScrollArea className="h-full px-2 py-1">{datasetsTable}</ScrollArea>
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}

// --- Main component ---

export function StorePanel({ threadId, refreshKey, onClose }: StorePanelProps) {
  const client = useClient();
  const [actionPlan, setPlan] = useState<Plan | null>(null);
  const [evidenceIndices, setEvidenceIndices] = useState<EvidenceIndices>({
    detections: [],
    datasets: [],
    observables: [],
  });
  const [classifications, setClassifications] = useState<ClassificationMap>({});
  const [namespace, setNamespace] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    if (!threadId) {
      setNamespace(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const threadState = await client.threads.getState(threadId);
      const values = threadState.values as any;
      const tenantUid = values?.metadata?.xdr_tenant_uid;
      const chainId = values?.metadata?.xdr_chain_id;

      if (!tenantUid || !chainId) {
        setNamespace(null);
        return;
      }

      const ns = [tenantUid, chainId, "filesystem"];
      setNamespace(ns);

      // Paginate through all store items, keeping full items for value extraction
      const PAGE_SIZE = 1000;
      const allFullItems: Array<any> = [];
      let offset = 0;
      while (true) {
        const response = await client.store.searchItems(ns, { limit: PAGE_SIZE, offset });
        if (!response.items || response.items.length === 0) break;
        allFullItems.push(...response.items);
        if (response.items.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }
      // Extract action plan from search results
      const planEntry = allFullItems.find(
        (item) => item.key.endsWith("plan.json")
      );
      if (planEntry?.value) {
        const plan = parseStoreDoc(planEntry.value);
        if (plan && Array.isArray(plan.steps)) {
          setPlan(plan as Plan);
        } else {
          setPlan(null);
        }
      } else {
        setPlan(null);
      }

      // Extract evidence indices from index.jsonl files, falling back to
      // scanning individual entity files when an index doesn't exist.
      const findIndex = (path: string) =>
        allFullItems.find((item) => item.key === path);

      const buildFromIndividualFiles = (prefix: string, fileName: string) => {
        const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^/]+/${fileName}$`);
        return allFullItems
          .filter((item) => re.test(item.key))
          .map((item) => {
            const parsed = parseStoreDoc(item.value);
            if (!parsed) return null;
            return { ...parsed, file_path: item.key };
          })
          .filter(Boolean);
      };

      const detectionsIndex = findIndex("/case/evidences/detections/index.jsonl");
      const datasetsIndex = findIndex("/case/evidences/datasets/index.jsonl");
      const observablesIndex = findIndex("/case/evidences/observables/index.jsonl");

      // Index rows only carry {uid, entity_type, file_path}. Merge each row with
      // the full parsed observable.json (if available) so the table can show
      // per-type values and reputation.
      const mergeWithFullDocs = (indexRows: any[], prefix: string, fileName: string) => {
        const fullByKey = new Map<string, any>();
        const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^/]+/${fileName}$`);
        for (const item of allFullItems) {
          if (!re.test(item.key)) continue;
          const parsed = parseStoreDoc(item.value);
          if (parsed) fullByKey.set(item.key, parsed);
        }
        return indexRows.map((row) => {
          const full = row.file_path ? fullByKey.get(row.file_path) : null;
          return full ? { ...full, ...row } : row;
        });
      };

      const detectionsRaw = detectionsIndex
        ? parseJsonlValue(detectionsIndex.value)
        : buildFromIndividualFiles("/case/evidences/detections/", "detection.json");
      const datasetsRaw = datasetsIndex
        ? parseJsonlValue(datasetsIndex.value)
        : buildFromIndividualFiles("/case/evidences/datasets/", "dataset.json");
      const observablesRaw = observablesIndex
        ? parseJsonlValue(observablesIndex.value)
        : buildFromIndividualFiles("/case/evidences/observables/", "observable.json");

      setEvidenceIndices({
        detections: detectionsRaw,
        datasets: datasetsRaw,
        observables: observablesIndex
          ? mergeWithFullDocs(observablesRaw, "/case/evidences/observables/", "observable.json")
          : observablesRaw,
      });

      // Build uid → classification map from analysis.json files
      // Pattern: /case/evidences/detections/{uid}/analysis.json
      //          /case/evidences/observables/{uid}/analysis.json
      const classMap: ClassificationMap = {};
      const analysisRe = /^\/case\/evidences\/(?:detections|observables)\/([^/]+)\/analysis\.json$/;
      for (const item of allFullItems) {
        const match = item.key.match(analysisRe);
        if (!match) continue;
        const parsed = parseStoreDoc(item.value);
        if (parsed?.classification) {
          classMap[match[1]] = parsed.classification;
        }
      }
      setClassifications(classMap);

    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [client, threadId]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // Re-fetch when refreshKey changes (e.g. after a "write" tool call completes)
  useEffect(() => {
    if (refreshKey) {
      fetchItems();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  return (
    <div className="absolute inset-0 flex flex-col">
      {/* Close button */}
      <div className="absolute right-2 top-2 z-10">
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="h-8 w-8 flex-shrink-0"
          aria-label="Close panel"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {!threadId && (
        <EmptyState message="Select a case to view evidence" />
      )}

      {threadId && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border px-4">
            <h2 className="section-header">Plan</h2>
          </div>
          <div className="flex-shrink-0 border-b border-border px-4 pb-3 pt-2">
            {actionPlan && actionPlan.steps?.length > 0 ? (
              <PlanProgress plan={actionPlan} />
            ) : (
              <p className="text-xs text-muted-foreground">No plan yet</p>
            )}
          </div>

          <div className="border-b border-border px-4">
            <h2 className="section-header">Evidence</h2>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            {loading && <LoadingState />}
            {error && <ErrorState message={error} />}

            {!loading && !error && (
              <EvidenceTables
                indices={evidenceIndices}
                namespace={namespace}
                client={client}
                classifications={classifications}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
