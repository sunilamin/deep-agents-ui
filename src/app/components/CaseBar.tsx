"use client";

import { useEffect, useState, useCallback } from "react";
import { useClient } from "@/providers/ClientProvider";
import { MarkdownContent } from "@/app/components/MarkdownContent";
import { cn } from "@/lib/utils";

interface CaseMetadata {
  xdr_tenant_uid?: string;
  xdr_chain_id?: string;
  xdr_env?: string;
  [key: string]: any;
}

interface CaseSummary {
  classification?: string;
  confidence?: {
    completeness?: string;
    threat_intel_quality?: string;
    narrative_strength?: string;
    behavioral_coherence?: string;
  };
  statement?: string;
}

interface CaseBarProps {
  threadId: string | null;
  refreshKey?: number;
}

function parseStoreContent(value: any): any | null {
  if (!value?.content) return null;
  const content = value.content;
  if (Array.isArray(content) && typeof content[0] === "string") {
    try {
      return JSON.parse(content[0]);
    } catch {
      return null;
    }
  }
  return null;
}

const CLASSIFICATION_COLORS: Record<string, string> = {
  DECISIVE_TRUE_POSITIVE: "bg-red-900/30 text-red-400",
  LIKELY_TRUE_POSITIVE: "bg-red-800/20 text-red-300",
  LIKELY_FALSE_POSITIVE: "bg-blue-800/20 text-blue-300",
  DECISIVE_FALSE_POSITIVE: "bg-green-800/20 text-green-300",
};

const CONFIDENCE_COLORS: Record<string, string> = {
  HIGH: "text-green-400",
  MEDIUM: "text-yellow-400",
  LOW: "text-red-400",
};

export function CaseBar({ threadId, refreshKey }: CaseBarProps) {
  const client = useClient();
  const [metadata, setMetadata] = useState<CaseMetadata | null>(null);
  const [caseSummary, setCaseSummary] = useState<CaseSummary | null>(null);

  const fetchCaseData = useCallback(async () => {
    if (!threadId) {
      setMetadata(null);
      setCaseSummary(null);
      return;
    }

    try {
      const threadState = await client.threads.getState(threadId);
      const values = threadState.values as any;
      const tenantUid = values?.metadata?.xdr_tenant_uid;
      const chainId = values?.metadata?.xdr_chain_id;

      if (!tenantUid || !chainId) {
        setMetadata(null);
        setCaseSummary(null);
        return;
      }

      const ns = [tenantUid, chainId, "filesystem"];

      const [metaItem, summaryItem] = await Promise.all([
        client.store.getItem(ns, "/case/metadata.json").catch(() => null),
        client.store.getItem(ns, "/case/summary.json").catch(() => null),
      ]);

      setMetadata(parseStoreContent(metaItem?.value) ?? null);
      setCaseSummary(parseStoreContent(summaryItem?.value) ?? null);
    } catch {
      setMetadata(null);
      setCaseSummary(null);
    }
  }, [client, threadId]);

  useEffect(() => {
    fetchCaseData();
  }, [fetchCaseData]);

  useEffect(() => {
    if (refreshKey) fetchCaseData();
  }, [refreshKey, fetchCaseData]);

  if (!threadId) return null;

  const classificationColor =
    CLASSIFICATION_COLORS[caseSummary?.classification ?? ""] ?? "bg-gray-700/20 text-gray-400";

  return (
    <div className="flex-shrink-0 border-b border-border">
      {/* Title bar */}
      <div className="flex items-center gap-3 px-4">
        <h2 className="section-header flex-shrink-0">Case</h2>
      </div>

      {/* Metadata row */}
      <div className="border-t border-border px-4 py-3">
        {metadata ? (
          <div className="flex flex-col gap-0.5 font-mono text-xs">
            {metadata.xdr_tenant_uid && (
              <div>
                <span className="text-muted-foreground/60">xdr_tenant_uid: </span>
                <span className="text-muted-foreground">{metadata.xdr_tenant_uid}</span>
              </div>
            )}
            {metadata.xdr_chain_id && (
              <div>
                <span className="text-muted-foreground/60">xdr_chain_id:   </span>
                <span className="text-muted-foreground">{metadata.xdr_chain_id}</span>
              </div>
            )}
            {metadata.xdr_env && (
              <div>
                <span className="text-muted-foreground/60">xdr_env:        </span>
                <span className="text-muted-foreground">{metadata.xdr_env}</span>
              </div>
            )}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Loading case…</span>
        )}
      </div>

      {/* Classification + Confidence + Statement */}
      {caseSummary && (
        <div className="flex flex-col gap-2 border-t border-border px-4 py-3">
          {/* Classification + Confidence */}
          <div className="flex flex-wrap items-center gap-2">
            {caseSummary.classification && (
              <span className={cn("rounded px-2 py-1 font-mono text-sm font-semibold", classificationColor)}>
                {caseSummary.classification.replace(/_/g, " ")}
              </span>
            )}
            {caseSummary.confidence && (
              <div className="flex items-center gap-1.5">
                {Object.entries(caseSummary.confidence).map(([key, level]) => {
                  const label = key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
                  const color = CONFIDENCE_COLORS[level ?? ""] ?? "text-muted-foreground";
                  return (
                    <span key={key} className="text-[10px] text-muted-foreground" title={label}>
                      <span className="text-muted-foreground/50">{label}: </span>
                      <span className={color}>{level}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Statement */}
          {caseSummary.statement && (
            <div className="text-xs text-muted-foreground">
              <MarkdownContent content={caseSummary.statement} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
