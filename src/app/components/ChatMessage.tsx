"use client";

import React, { useState } from "react";
import { MarkdownContent } from "@/app/components/MarkdownContent";
import type { ToolCall } from "@/app/types/types";
import { Message } from "@langchain/langgraph-sdk";
import { extractStringFromMessageContent } from "@/app/utils/utils";
import { cn } from "@/lib/utils";
import { Sparkles, User, ChevronRight, ChevronDown, HandHelping } from "lucide-react";

const INTERRUPT_TOOL_NAMES = new Set([
  "classify_case",
  "update_plan",
  "ask_analyst_questions",
  "request_analyst_action",
  "close_case",
]);

interface ChatMessageProps {
  message: Message;
  toolCalls: ToolCall[];
  isLoading?: boolean;
}

function SimpleToolCall({
  toolCall,
}: {
  toolCall: ToolCall;
}) {
  const isInterruptTool = INTERRUPT_TOOL_NAMES.has(toolCall.name);
  const [expanded, setExpanded] = useState(false);
  const pending = !toolCall.result && toolCall.status === "pending";

  return (
    <div className="relative pl-5 pb-3">
      <div className={cn(
        "absolute -left-[5px] top-[7px] h-[9px] w-[9px] rounded-full border-2",
        isInterruptTool
          ? "border-[#2F6868] bg-[#2F6868]"
          : "border-muted-foreground/40 bg-background"
      )} />
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-1.5 text-left text-xs"
      >
        {expanded ? (
          <ChevronDown className="h-2.5 w-2.5 flex-shrink-0 text-muted-foreground/50" />
        ) : (
          <ChevronRight className="h-2.5 w-2.5 flex-shrink-0 text-muted-foreground/50" />
        )}
        {isInterruptTool ? (
          <>
            <HandHelping className="h-3 w-3 flex-shrink-0 text-[#2F6868]" />
            <span className="font-medium text-[#2F6868]">{toolCall.name}</span>
          </>
        ) : (
          <span className="font-medium text-muted-foreground">
            {toolCall.name}
            {pending && <span className="ml-1 inline-block animate-pulse">…</span>}
          </span>
        )}
      </button>
      {expanded && (
        <div className="mt-1.5 space-y-2">
          {/* Args */}
          {toolCall.args && Object.keys(toolCall.args).length > 0 && (
            <pre className="whitespace-pre-wrap break-words rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-[10px] leading-4 text-muted-foreground">
              {JSON.stringify(toolCall.args, null, 2)}
            </pre>
          )}
          {/* Result */}
          {toolCall.result && (
            <pre className="whitespace-pre-wrap break-words rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-[10px] leading-4 text-muted-foreground">
              {typeof toolCall.result === "string" ? toolCall.result : JSON.stringify(toolCall.result, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

export const ChatMessage = React.memo<ChatMessageProps>(
  ({
    message,
    toolCalls,
    isLoading,
  }) => {
    const isUser = message.type === "human";
    const messageContent = extractStringFromMessageContent(message);
    const hasContent = messageContent && messageContent.trim() !== "";
    const hasToolCalls = toolCalls.length > 0;

    return (
      <>
        {/* User message */}
        {isUser && hasContent && (
          <div className="relative pl-5 pb-3">
            <div className="absolute -left-[5px] top-[7px] h-[9px] w-[9px] rounded-full border-2 border-blue-500 bg-blue-500" />
            <div className="flex items-center gap-1.5">
              <User className="h-3 w-3 flex-shrink-0 text-blue-500" />
              <span className="text-xs font-semibold text-blue-500">You</span>
            </div>
            <div className="mt-1.5 rounded-md border border-blue-500/20 bg-blue-500/5 px-3 py-2">
              <p className="whitespace-pre-wrap break-words text-xs text-foreground">
                {messageContent}
              </p>
            </div>
          </div>
        )}

        {/* AI text message */}
        {!isUser && hasContent && (
          <div className="relative pl-5 pb-3">
            <div className="absolute -left-[5px] top-[7px] h-[9px] w-[9px] rounded-full border-2 border-[#2F6868] bg-[#2F6868]" />
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 flex-shrink-0 text-[#2F6868]" />
              <span className="text-xs font-semibold text-[#2F6868]">Helios</span>
            </div>
            <div className="mt-1.5 rounded-md border border-[#2F6868]/20 bg-[#2F6868]/5 px-3 py-2">
              <div className="text-xs">
                <MarkdownContent content={messageContent} />
              </div>
            </div>
          </div>
        )}

        {/* Tool calls — simple collapsed entries */}
        {hasToolCalls && toolCalls.map((toolCall: ToolCall) => (
          <SimpleToolCall
            key={toolCall.id}
            toolCall={toolCall}
          />
        ))}
      </>
    );
  }
);

ChatMessage.displayName = "ChatMessage";
