"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { X, ScrollText, Bot, User, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useClient } from "@/providers/ClientProvider";
import { useChatContext } from "@/providers/ChatProvider";
import { MarkdownContent } from "@/app/components/MarkdownContent";
import { useStickToBottom } from "use-stick-to-bottom";
import { cn } from "@/lib/utils";
import { PlanApprovalCard } from "@/app/components/ActionPlanApprovalCard";
import { ClassificationApprovalCard } from "@/app/components/ClassificationApprovalCard";
import { CloseCaseCard } from "@/app/components/CloseCaseCard";
import { UserQuestionsInterrupt } from "@/app/components/UserQuestionsInterrupt";
import { UserActionCard } from "@/app/components/UserActionCard";

interface WorklogPanelProps {
  threadId: string | null;
  refreshKey?: number;
  onClose: () => void;
}

interface WorklogEntry {
  key: string;
  time?: string;
  tool?: string;
  username?: string;
  payload?: Record<string, any>;
}

function parseWorklogItem(item: any): WorklogEntry | null {
  const value = item.value;
  if (!value?.content) return null;
  const content = value.content;

  let parsed: any = null;
  if (Array.isArray(content) && typeof content[0] === "string") {
    try {
      parsed = JSON.parse(content[0]);
    } catch {
      return { key: item.key, payload: { message: content.join("\n") } };
    }
  } else if (typeof content === "string") {
    try {
      parsed = JSON.parse(content);
    } catch {
      return { key: item.key, payload: { message: content } };
    }
  }

  if (!parsed) return null;

  // New format: { time, tool, username, payload: {...} }
  // Old format: { time, tool, username, message, refs }
  if (parsed.payload) {
    return {
      key: item.key,
      time: parsed.time,
      tool: parsed.tool,
      username: parsed.username,
      payload: parsed.payload,
    };
  }

  // Legacy fallback
  return {
    key: item.key,
    time: parsed.time,
    tool: parsed.tool,
    username: parsed.username,
    payload: { message: parsed.message, refs: parsed.refs },
  };
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatToolName(tool: string): string {
  return tool.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const TOOL_COLORS: Record<string, string> = {
  add_worklog_entry: "border-[#2F6868]/30 bg-[#2F6868]/5",
  classify_detection: "border-cyan-500/20 bg-cyan-500/5",
  classify_observable: "border-cyan-500/20 bg-cyan-500/5",
  classify_case: "border-amber-500/20 bg-amber-500/5",
  update_plan: "border-amber-500/20 bg-amber-500/5",
  close_case: "border-indigo-500/20 bg-indigo-500/5",
  ask_analyst_questions: "border-yellow-500/20 bg-yellow-500/5",
  request_analyst_action: "border-orange-500/20 bg-orange-500/5",
  classification_approval_response: "border-green-500/20 bg-green-500/5",
  plan_approval_response: "border-green-500/20 bg-green-500/5",
  case_closure_response: "border-green-500/20 bg-green-500/5",
  question_response: "border-green-500/20 bg-green-500/5",
  action_response: "border-green-500/20 bg-green-500/5",
};

const ANALYST_TOOLS = new Set([
  "classification_approval_response",
  "plan_approval_response",
  "case_closure_response",
  "question_response",
  "action_response",
]);

function renderPayloadContent(tool: string, payload: Record<string, any>): string | null {
  switch (tool) {
    case "add_worklog_entry": {
      const parts: string[] = [];
      if (payload.message) parts.push(payload.message);
      if (Array.isArray(payload.refs) && payload.refs.length > 0) {
        parts.push(payload.refs.map((r: string) => `\`${r}\``).join(", "));
      }
      return parts.length > 0 ? parts.join("\n\n") : null;
    }

    case "classify_detection": {
      const a = payload.analysis;
      if (!a) return `Detection \`${payload.uid}\` classified`;
      return `**${payload.uid}** → **${a.classification?.replace(/_/g, " ")}**${a.narrative ? `\n\n${a.narrative}` : ""}`;
    }

    case "classify_observable": {
      const a = payload.analysis;
      if (!a) return `Observable \`${payload.uid}\` classified`;
      return `**${payload.uid}** → **${a.classification}**${a.narrative ? `\n\n${a.narrative}` : ""}`;
    }

    case "classify_case": {
      // Rendered as a full card in WorklogTimelineEntry
      return null;
    }

    case "update_plan":
      // Rendered as a full card in WorklogTimelineEntry
      return null;

    case "close_case": {
      const recs = payload.recommendations;
      if (!Array.isArray(recs)) return "Case closure requested";
      return `**${recs.length} recommendation${recs.length !== 1 ? "s" : ""}** proposed`;
    }

    case "ask_analyst_questions": {
      const qs = payload.questions;
      if (!Array.isArray(qs)) return null;
      const lines = qs.map((q: any, i: number) => `${i + 1}. ${q.question}`).join("\n");
      return lines;
    }

    case "request_analyst_action":
      return `**Action requested**: ${payload.action ?? ""}`;

    // Analyst response types
    case "classification_approval_response":
      if (payload.action === "approved") {
        const parts = ["Classification **approved**"];
        if (payload.classification) parts.push(`(overridden to ${payload.classification.replace(/_/g, " ")})`);
        if (payload.comment) parts.push(`— ${payload.comment}`);
        return parts.join(" ");
      }
      return `Classification **rejected**${payload.comment ? `: ${payload.comment}` : ""}`;

    case "plan_approval_response":
      if (payload.action === "approved") return "Plan **approved**";
      return `Plan **rejected**: ${payload.feedback ?? ""}`;

    case "case_closure_response":
      if (payload.action === "approved") return "Case closure **approved**";
      return `Case closure **rejected**: ${payload.feedback ?? ""}`;

    case "question_response": {
      const answers = payload.answers;
      if (!Array.isArray(answers)) return null;
      const lines = answers.map((a: string, i: number) => `${i + 1}. ${a}`).join("\n");
      return `${lines}${payload.comment ? `\n\n${payload.comment}` : ""}`;
    }

    case "action_response":
      if (payload.status === "completed") return `Action **completed**${payload.notes ? `: ${payload.notes}` : ""}`;
      return `Action **skipped**${payload.reason ? `: ${payload.reason}` : ""}`;

    default:
      // Fallback: show message if present, otherwise stringify
      return payload.message ?? null;
  }
}

function WorklogTimelineEntry({
  entry,
  isActiveInterrupt,
  onResumeInterrupt,
  isLoading,
}: {
  entry: WorklogEntry;
  isActiveInterrupt?: boolean;
  onResumeInterrupt?: (value: any) => void;
  isLoading?: boolean;
}) {
  const tool = entry.tool ?? "";
  const toolColor = TOOL_COLORS[tool] ?? "border-border/50 bg-muted/20";
  const isAnalyst = ANALYST_TOOLS.has(tool) || (entry.username && entry.username !== "helios");
  const isQuestion = tool === "ask_analyst_questions";

  const content = entry.payload ? renderPayloadContent(tool, entry.payload) : null;

  return (
    <div className="relative pl-5 pb-4">
      {/* Timeline dot */}
      <div className={cn(
        "absolute -left-[5px] top-[7px] h-[9px] w-[9px] rounded-full border-2",
        isAnalyst
          ? "border-blue-500 bg-blue-500"
          : isQuestion
            ? "border-yellow-500 bg-yellow-500"
            : "border-[#2F6868] bg-[#2F6868]"
      )} />

      {/* Header: username + tool + time */}
      <div className="flex items-center gap-1.5">
        {isAnalyst ? (
          <User className="h-3 w-3 flex-shrink-0 text-blue-500" />
        ) : (
          <Bot className="h-3 w-3 flex-shrink-0 text-[#2F6868]" />
        )}
        {entry.username && (
          <span className={cn("text-xs font-semibold", isAnalyst ? "text-blue-500" : "text-[#2F6868]")}>
            {entry.username}
          </span>
        )}
        {tool && (
          <>
            <span className="text-muted-foreground/40">&middot;</span>
            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <Wrench className="h-2.5 w-2.5" />
              {formatToolName(tool)}
            </span>
          </>
        )}
        {entry.time && (
          <>
            <span className="text-muted-foreground/40">&middot;</span>
            <span className="text-[10px] text-muted-foreground/60">
              {formatTime(entry.time)}
            </span>
          </>
        )}
      </div>

      {/* Message content */}
      {tool === "classify_case" && entry.payload?.analysis && entry.payload?.plan ? (
        <div className="mt-1.5">
          <ClassificationApprovalCard
            analysis={entry.payload.analysis}
            plan={entry.payload.plan}
            onResume={isActiveInterrupt ? onResumeInterrupt : undefined}
            isLoading={isLoading}
            readOnly={!isActiveInterrupt}
          />
        </div>
      ) : tool === "update_plan" && entry.payload?.plan ? (
        <div className="mt-1.5">
          <PlanApprovalCard
            plan={entry.payload.plan}
            onResume={isActiveInterrupt ? onResumeInterrupt : undefined}
            isLoading={isLoading}
            readOnly={!isActiveInterrupt}
          />
        </div>
      ) : tool === "close_case" && entry.payload?.recommendations ? (
        <div className="mt-1.5">
          <CloseCaseCard
            recommendations={entry.payload.recommendations}
            onResume={isActiveInterrupt ? onResumeInterrupt! : () => {}}
            isLoading={isLoading}
            readOnly={!isActiveInterrupt}
          />
        </div>
      ) : tool === "ask_analyst_questions" && entry.payload?.questions ? (
        <div className="mt-1.5">
          <UserQuestionsInterrupt
            questions={entry.payload.questions}
            onResume={isActiveInterrupt ? onResumeInterrupt! : () => {}}
            isLoading={isLoading}
            readOnly={!isActiveInterrupt}
          />
        </div>
      ) : tool === "request_analyst_action" && entry.payload?.action ? (
        <div className="mt-1.5">
          <UserActionCard
            action={entry.payload.action}
            refs={entry.payload.refs ?? []}
            onResume={isActiveInterrupt ? onResumeInterrupt! : () => {}}
            isLoading={isLoading}
            readOnly={!isActiveInterrupt}
          />
        </div>
      ) : content ? (
        <div className={cn("mt-1.5 rounded-md border px-3 py-2", toolColor)}>
          <div className="text-xs">
            <MarkdownContent content={content} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

const INTERRUPT_TOOLS = new Set([
  "classify_case",
  "update_plan",
  "close_case",
  "ask_analyst_questions",
  "request_analyst_action",
]);

export function WorklogPanel({ threadId, refreshKey, onClose }: WorklogPanelProps) {
  const client = useClient();
  const { interrupt, resumeInterrupt, isLoading: chatLoading } = useChatContext();
  const [entries, setEntries] = useState<WorklogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { scrollRef, contentRef } = useStickToBottom();

  const interruptTool = useMemo(() => {
    const val = interrupt?.value;
    if (typeof val !== "string") return null;
    return INTERRUPT_TOOLS.has(val) ? val : null;
  }, [interrupt]);

  const fetchWorklog = useCallback(async () => {
    if (!threadId) {
      setEntries([]);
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
        setEntries([]);
        return;
      }

      const ns = [tenantUid, chainId, "filesystem"];

      const PAGE_SIZE = 1000;
      const allItems: any[] = [];
      let offset = 0;
      while (true) {
        const response = await client.store.searchItems(ns, { limit: PAGE_SIZE, offset });
        if (!response.items || response.items.length === 0) break;
        allItems.push(...response.items);
        if (response.items.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }

      // Deduplicate by key (later items win)
      const deduped = new Map<string, any>();
      for (const item of allItems) {
        if (item.key.startsWith("/case/worklog/")) {
          deduped.set(item.key, item);
        }
      }

      const worklogItems = Array.from(deduped.values())
        .map(parseWorklogItem)
        .filter((e): e is WorklogEntry => e !== null)
        .sort((a, b) => {
          if (a.time && b.time) return a.time.localeCompare(b.time);
          return a.key.localeCompare(b.key);
        });

      setEntries(worklogItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [client, threadId]);

  useEffect(() => {
    fetchWorklog();
  }, [fetchWorklog]);

  useEffect(() => {
    if (refreshKey) fetchWorklog();
  }, [refreshKey, fetchWorklog]);

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-border">
        <div className="mx-auto max-w-[1024px] px-6 flex items-center justify-between">
          <h2 className="section-header">Worklog</h2>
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
      </div>

      {/* Scrollable timeline */}
      <div
        className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain"
        ref={scrollRef}
      >
        <div
          className="mx-auto mt-auto w-full max-w-[1024px] px-6 pb-6 pt-4"
          ref={contentRef}
        >
          {!threadId && (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <ScrollText className="mb-2 h-12 w-12 text-gray-300" />
              <p className="text-sm text-muted-foreground">Select a case to view worklog</p>
            </div>
          )}

          {threadId && loading && (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          )}

          {threadId && error && (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm text-red-600">Failed to load worklog</p>
              <p className="mt-1 text-xs text-muted-foreground">{error}</p>
            </div>
          )}

          {threadId && !loading && !error && entries.length === 0 && (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <ScrollText className="mb-2 h-12 w-12 text-gray-300" />
              <p className="text-sm text-muted-foreground">No worklog entries yet</p>
            </div>
          )}

          {threadId && !loading && !error && entries.length > 0 && (
            <div className="relative ml-5 border-l border-border py-2 pr-2">
              {entries.map((entry, index) => {
                const isLast = index === entries.length - 1;
                const isActive = isLast && !!interruptTool && entry.tool === interruptTool;
                return (
                  <WorklogTimelineEntry
                    key={entry.key}
                    entry={entry}
                    isActiveInterrupt={isActive}
                    onResumeInterrupt={resumeInterrupt}
                    isLoading={chatLoading}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
