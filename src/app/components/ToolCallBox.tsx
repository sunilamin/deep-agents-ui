"use client";

import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  Terminal,
  AlertCircle,
  Loader2,
  CircleCheckBigIcon,
  StopCircle,
} from "lucide-react";
import { ToolCall, ActionRequest, ReviewConfig } from "@/app/types/types";
import { cn } from "@/lib/utils";
import { LoadExternalComponent } from "@langchain/langgraph-sdk/react-ui";
import { ToolApprovalInterrupt } from "@/app/components/ToolApprovalInterrupt";
import { UserQuestionsInterrupt } from "@/app/components/UserQuestionsInterrupt";
import { ActionPlanApprovalCard } from "@/app/components/ActionPlanApprovalCard";
import { UserActionCard } from "@/app/components/UserActionCard";
import { LessonsLearnedCard } from "@/app/components/LessonsLearnedCard";

const PREVIEW_LINES = 3;

/** Build a compact one-line summary of tool args for display next to the name. */
function compactArgs(args: Record<string, unknown>): string {
  const keys = Object.keys(args);
  if (keys.length === 0) return "";

  // For single-arg tools, show the value directly (truncated)
  if (keys.length === 1) {
    const val = args[keys[0]];
    const str = typeof val === "string" ? val : JSON.stringify(val);
    // Collapse whitespace and truncate
    const oneLine = str.replace(/\s+/g, " ").trim();
    if (oneLine.length <= 80) return oneLine;
    return oneLine.slice(0, 77) + "…";
  }

  // For multi-arg tools, pick the first "important" arg value
  const priorityKeys = [
    "command",
    "query",
    "input",
    "url",
    "path",
    "file_path",
    "content",
    "description",
    "prompt",
  ];
  const pick =
    priorityKeys.find((k) => k in args && args[k]) || keys[0];
  const val = args[pick];
  const str = typeof val === "string" ? val : JSON.stringify(val);
  const oneLine = str.replace(/\s+/g, " ").trim();
  if (oneLine.length <= 70) return oneLine;
  return oneLine.slice(0, 67) + "…";
}

/** Split result text into lines, returning preview lines and remaining count. */
function splitResultPreview(result: unknown): {
  preview: string[];
  remaining: number;
  full: string;
} {
  const full =
    typeof result === "string" ? result : JSON.stringify(result, null, 2);
  const lines = full.split("\n");
  const preview = lines.slice(0, PREVIEW_LINES);
  const remaining = Math.max(0, lines.length - PREVIEW_LINES);
  return { preview, remaining, full };
}

interface ToolCallBoxProps {
  toolCall: ToolCall;
  uiComponent?: any;
  stream?: any;
  graphId?: string;
  actionRequest?: ActionRequest;
  reviewConfig?: ReviewConfig;
  interruptType?: string | null;
  onResume?: (value: any) => void;
  isLoading?: boolean;
}

export const ToolCallBox = React.memo<ToolCallBoxProps>(
  ({
    toolCall,
    uiComponent,
    stream,
    graphId,
    actionRequest,
    reviewConfig,
    interruptType,
    onResume,
    isLoading,
  }) => {
    const [isExpanded, setIsExpanded] = useState(
      () => !!uiComponent || !!actionRequest || !!interruptType
    );
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const { name, args, result, status } = useMemo(() => {
      return {
        name: toolCall.name || "Unknown Tool",
        args: toolCall.args || {},
        result: toolCall.result,
        status: toolCall.status || "completed",
      };
    }, [toolCall]);

    const isPending = status === "pending";

    // Auto-expand when pending, auto-collapse when completed
    useEffect(() => {
      if (isPending) {
        setIsExpanded(true);
      } else if (status === "completed") {
        setIsExpanded(false);
      }
    }, [isPending, status]);

    // Auto-scroll to bottom when content changes in pending state
    useEffect(() => {
      if (isPending && scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop =
          scrollContainerRef.current.scrollHeight;
      }
    }, [isPending, args, result]);

    const argsPreview = useMemo(() => compactArgs(args), [args]);

    const resultData = useMemo(
      () => (result ? splitResultPreview(result) : null),
      [result]
    );

    const statusIcon = useMemo(() => {
      switch (status) {
        case "completed":
          return (
            <CircleCheckBigIcon
              size={14}
              className="text-muted-foreground"
            />
          );
        case "error":
          return (
            <AlertCircle
              size={14}
              className="text-destructive"
            />
          );
        case "pending":
          return (
            <Loader2
              size={14}
              className="animate-spin"
            />
          );
        case "interrupted":
          return (
            <StopCircle
              size={14}
              className="text-orange-500"
            />
          );
        default:
          return (
            <Terminal
              size={14}
              className="text-muted-foreground"
            />
          );
      }
    }, [status]);

    const toggleExpanded = useCallback(() => {
      setIsExpanded((prev) => !prev);
    }, []);

    // GenUI or approval interrupt — these render their own full UI
    const hasSpecialUI =
      (uiComponent && stream && graphId) ||
      (actionRequest && onResume) ||
      (interruptType && onResume);

    return (
      <div
        className={cn(
          "w-full overflow-hidden rounded-lg transition-colors duration-200",
          isPending && "border-l-2 border-primary animate-pulse"
        )}
      >
        {/* Header: status icon + tool name + compact args */}
        <button
          onClick={toggleExpanded}
          className="flex w-full items-start gap-2 px-2 py-1.5 text-left hover:bg-accent rounded-lg transition-colors"
        >
          <span className="mt-0.5 shrink-0">{statusIcon}</span>
          <span className="min-w-0 font-mono text-[13px] leading-5 text-foreground">
            <span className="font-semibold">{name}</span>
            {argsPreview && (
              <span className="text-muted-foreground">
                ({argsPreview})
              </span>
            )}
          </span>
        </button>

        {/* Result preview lines (always visible when result exists and not expanded) */}
        {!isExpanded && resultData && (
          <div className="pl-7 pr-2 pb-1.5">
            {resultData.preview.map((line, i) => (
              <div
                key={i}
                className="flex items-start gap-1.5 font-mono text-xs leading-5 text-muted-foreground"
              >
                {i === 0 && (
                  <span className="shrink-0 select-none">└</span>
                )}
                {i > 0 && (
                  <span className="shrink-0 select-none opacity-0">└</span>
                )}
                <span className="min-w-0 break-all">{line || "\u00A0"}</span>
              </div>
            ))}
            {resultData.remaining > 0 && (
              <button
                onClick={toggleExpanded}
                className="ml-5 mt-0.5 text-xs text-muted-foreground/60 hover:text-muted-foreground transition-colors"
              >
                … +{resultData.remaining} lines (click to expand)
              </button>
            )}
          </div>
        )}

        {/* Pending state: scrollable live output area */}
        {isPending && isExpanded && (
          <div
            ref={scrollContainerRef}
            className="mx-2 mb-2 max-h-40 overflow-y-auto rounded-md bg-muted/30 p-2"
          >
            {Object.keys(args).length > 0 && (
              <pre className="m-0 whitespace-pre-wrap break-all font-mono text-xs leading-5 text-muted-foreground">
                {Object.entries(args)
                  .map(
                    ([k, v]) =>
                      `${k}: ${typeof v === "string" ? v : JSON.stringify(v, null, 2)}`
                  )
                  .join("\n")}
              </pre>
            )}
            {result && (
              <pre className="m-0 mt-2 whitespace-pre-wrap break-all font-mono text-xs leading-5 text-foreground">
                {typeof result === "string"
                  ? result
                  : JSON.stringify(result, null, 2)}
              </pre>
            )}
          </div>
        )}

        {/* Expanded state: full args + result (for completed/error/interrupted) */}
        {isExpanded && !isPending && (
          <div className="px-2 pb-2">
            {hasSpecialUI ? (
              uiComponent && stream && graphId ? (
                <div className="mt-2">
                  <LoadExternalComponent
                    key={uiComponent.id}
                    stream={stream}
                    message={uiComponent}
                    namespace={graphId}
                    meta={{
                      status,
                      args,
                      result: result ?? "No Result Yet",
                    }}
                  />
                </div>
              ) : interruptType && onResume ? (
                <div className="mt-2">
                  {interruptType === "ask_user_questions" && (
                    <UserQuestionsInterrupt
                      context={(args as any).context ?? ""}
                      questions={(args as any).questions ?? []}
                      onResume={onResume}
                      isLoading={isLoading}
                    />
                  )}
                  {interruptType === "submit_action_plan" && (
                    <ActionPlanApprovalCard
                      plan={(args as any).plan ?? { objective: "", classification: "", confidence: "", steps: [], is_approved: false, revision_number: 1 }}
                      context={(args as any).context ?? ""}
                      onResume={onResume}
                      isLoading={isLoading}
                    />
                  )}
                  {interruptType === "request_user_action" && (
                    <UserActionCard
                      action={(args as any).action ?? ""}
                      context={(args as any).context ?? ""}
                      artifacts={(args as any).artifacts ?? []}
                      onResume={onResume}
                      isLoading={isLoading}
                    />
                  )}
                  {interruptType === "submit_lessons_learned" && (
                    <LessonsLearnedCard
                      articles={(args as any).articles ?? []}
                      context={(args as any).context ?? ""}
                      onResume={onResume}
                      isLoading={isLoading}
                    />
                  )}
                </div>
              ) : actionRequest && onResume ? (
                <div className="mt-2">
                  <ToolApprovalInterrupt
                    actionRequest={actionRequest}
                    reviewConfig={reviewConfig}
                    onResume={onResume}
                    isLoading={isLoading}
                  />
                </div>
              ) : null
            ) : (
              <>
                {Object.keys(args).length > 0 && (
                  <div className="mt-1 rounded-md bg-muted/20 p-2">
                    <pre className="m-0 max-h-40 overflow-y-auto whitespace-pre-wrap break-all font-mono text-xs leading-5 text-muted-foreground">
                      {Object.entries(args)
                        .map(
                          ([k, v]) =>
                            `${k}: ${typeof v === "string" ? v : JSON.stringify(v, null, 2)}`
                        )
                        .join("\n")}
                    </pre>
                  </div>
                )}
                {resultData && (
                  <div className="mt-1 rounded-md bg-muted/20 p-2">
                    <pre className="m-0 max-h-60 overflow-y-auto whitespace-pre-wrap break-all font-mono text-xs leading-5 text-foreground">
                      {resultData.full}
                    </pre>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    );
  }
);

ToolCallBox.displayName = "ToolCallBox";
