"use client";

import React, {
  useState,
  useRef,
  useCallback,
  useMemo,
  FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Square,
  CheckCircle,
  Circle,
  FileIcon,
  Loader2,
  X,
} from "lucide-react";
import { ChatMessage } from "@/app/components/ChatMessage";
import type { ToolCall } from "@/app/types/types";
import { Assistant, Message } from "@langchain/langgraph-sdk";
import { extractStringFromMessageContent } from "@/app/utils/utils";
import { useChatContext } from "@/providers/ChatProvider";
import { cn } from "@/lib/utils";
import { useStickToBottom } from "use-stick-to-bottom";
import { FilesPopover } from "@/app/components/TasksFilesSidebar";
import { PlanProgress } from "@/app/components/ActionPlanProgress";

interface ChatInterfaceProps {
  assistant: Assistant | null;
  onClose?: () => void;
}

export const ChatInterface = React.memo<ChatInterfaceProps>(({ assistant, onClose }) => {
  const [metaOpen, setMetaOpen] = useState<"tasks" | "evidence" | "worklog" | null>(null);
  const tasksContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [input, setInput] = useState("");
  const { scrollRef, contentRef } = useStickToBottom();

  const {
    stream,
    messages,
    files,
    ui,
    actionPlan,
    setFiles,
    isLoading,
    isThreadLoading,
    interrupt,
    sendMessage,
    stopStream,
  } = useChatContext();

  const submitDisabled = isLoading || !assistant;

  const handleSubmit = useCallback(
    (e?: FormEvent) => {
      if (e) {
        e.preventDefault();
      }
      const messageText = input.trim();
      if (!messageText || isLoading || submitDisabled) return;
      sendMessage(messageText);
      setInput("");
      // Reset textarea height after clearing
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    },
    [input, isLoading, sendMessage, setInput, submitDisabled]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (submitDisabled) return;
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit, submitDisabled]
  );

  // TODO: can we make this part of the hook?
  const processedMessages = useMemo(() => {
    /*
     1. Loop through all messages
     2. For each AI message, add the AI message, and any tool calls to the messageMap
     3. For each tool message, find the corresponding tool call in the messageMap and update the status and output
    */
    const messageMap = new Map<
      string,
      { message: Message; toolCalls: ToolCall[] }
    >();
    messages.forEach((message: Message) => {
      if (message.type === "ai") {
        const toolCallsInMessage: Array<{
          id?: string;
          function?: { name?: string; arguments?: unknown };
          name?: string;
          type?: string;
          args?: unknown;
          input?: unknown;
        }> = [];
        if (
          message.additional_kwargs?.tool_calls &&
          Array.isArray(message.additional_kwargs.tool_calls)
        ) {
          toolCallsInMessage.push(...message.additional_kwargs.tool_calls);
        } else if (message.tool_calls && Array.isArray(message.tool_calls)) {
          toolCallsInMessage.push(
            ...message.tool_calls.filter(
              (toolCall: { name?: string }) => toolCall.name !== ""
            )
          );
        } else if (Array.isArray(message.content)) {
          const toolUseBlocks = message.content.filter(
            (block: { type?: string }) => block.type === "tool_use"
          );
          toolCallsInMessage.push(...toolUseBlocks);
        }
        const toolCallsWithStatus = toolCallsInMessage.map(
          (toolCall: {
            id?: string;
            function?: { name?: string; arguments?: unknown };
            name?: string;
            type?: string;
            args?: unknown;
            input?: unknown;
          }) => {
            const name =
              toolCall.function?.name ||
              toolCall.name ||
              toolCall.type ||
              "unknown";
            const args =
              toolCall.function?.arguments ||
              toolCall.args ||
              toolCall.input ||
              {};
            return {
              id: toolCall.id || `tool-${Math.random()}`,
              name,
              args,
              status: interrupt ? "interrupted" : ("pending" as const),
            } as ToolCall;
          }
        );
        messageMap.set(message.id!, {
          message,
          toolCalls: toolCallsWithStatus,
        });
      } else if (message.type === "tool") {
        const toolCallId = message.tool_call_id;
        if (!toolCallId) {
          return;
        }
        for (const [, data] of messageMap.entries()) {
          const toolCallIndex = data.toolCalls.findIndex(
            (tc: ToolCall) => tc.id === toolCallId
          );
          if (toolCallIndex === -1) {
            continue;
          }
          data.toolCalls[toolCallIndex] = {
            ...data.toolCalls[toolCallIndex],
            status: "completed" as const,
            result: extractStringFromMessageContent(message),
          };
          break;
        }
      } else if (message.type === "human") {
        messageMap.set(message.id!, {
          message,
          toolCalls: [],
        });
      }
    });
    const processedArray = Array.from(messageMap.values());
    return processedArray.map((data, index) => {
      const prevMessage = index > 0 ? processedArray[index - 1].message : null;
      return {
        ...data,
        showAvatar: data.message.type !== prevMessage?.type,
      };
    });
  }, [messages, interrupt]);

  const hasTasks = !!actionPlan && actionPlan.steps.length > 0;

  const evidenceFiles = useMemo(() => {
    const result: Record<string, string> = {};
    for (const key of Object.keys(files)) {
      if (key.startsWith("/case/evidences/")) {
        result[key] = files[key];
      }
    }
    return result;
  }, [files]);

  const worklogFiles = useMemo(() => {
    const result: Record<string, string> = {};
    for (const key of Object.keys(files)) {
      if (key.startsWith("/case/worklog/")) {
        result[key] = files[key];
      }
    }
    return result;
  }, [files]);

  const hasEvidence = Object.keys(evidenceFiles).length > 0;
  const hasWorklog = Object.keys(worklogFiles).length > 0;
  const hasFiles = hasEvidence || hasWorklog;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-shrink-0 border-b border-border">
        <div className="mx-auto max-w-[1024px] px-6 flex items-center justify-between">
          <h2 className="section-header">Chat</h2>
          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-8 w-8 flex-shrink-0"
              aria-label="Close panel"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      <div
        className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain"
        ref={scrollRef}
      >
        <div
          className="mx-auto mt-auto w-full max-w-[1024px] px-6 pb-6 pt-4"
          ref={contentRef}
        >
          {isThreadLoading ? (
            <div className="flex items-center justify-center p-8">
              <p className="text-muted-foreground">Loading...</p>
            </div>
          ) : (
            <div className="relative ml-5 border-l border-border py-2 pr-2">
              {processedMessages.map((data) => (
                  <ChatMessage
                    key={data.message.id}
                    message={data.message}
                    toolCalls={data.toolCalls}
                    isLoading={isLoading}
                  />
              ))}
              {(isLoading || (processedMessages.length > 0 && processedMessages[processedMessages.length - 1].message.type === "human")) && (
                <div className="relative pl-5 pb-3">
                  <div className="absolute -left-[5px] top-[7px] h-[9px] w-[9px] rounded-full border-2 border-[#2F6868] bg-[#2F6868] animate-pulse" />
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2 size={12} className="animate-spin" />
                    <span>Thinking…</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex-shrink-0 bg-background">
        <div
          className={cn(
            "mx-4 mb-6 flex flex-shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-background",
            "mx-auto w-[calc(100%-32px)] max-w-[1024px] transition-colors duration-200 ease-in-out"
          )}
        >
          {(hasTasks || hasFiles) && (
            <div className="flex max-h-72 flex-col overflow-y-auto border-b border-border bg-sidebar empty:hidden">
              {!metaOpen && (
                <div className="grid grid-cols-[1fr_auto_auto] items-center">
                  {hasTasks && actionPlan && (
                    <button
                      type="button"
                      onClick={() =>
                        setMetaOpen((prev) =>
                          prev === "tasks" ? null : "tasks"
                        )
                      }
                      className="grid w-full cursor-pointer grid-cols-[auto_auto_1fr] items-center gap-3 px-[18px] py-3 text-left"
                      aria-expanded={metaOpen === "tasks"}
                    >
                      {(() => {
                        const steps = actionPlan.steps;
                        const doneCount = steps.filter(
                          (s) =>
                            s.status === "completed" || s.status === "skipped"
                        ).length;
                        const activeStep = steps.find(
                          (s) => s.status === "in_progress"
                        );
                        const allDone = doneCount === steps.length;

                        if (allDone) {
                          return [
                            <CheckCircle
                              key="icon"
                              size={16}
                              className="text-success/80"
                            />,
                            <span
                              key="label"
                              className="ml-[1px] min-w-0 truncate text-sm"
                            >
                              All steps completed
                            </span>,
                          ];
                        }

                        if (activeStep) {
                          return [
                            <Loader2
                              key="icon"
                              size={16}
                              className="animate-spin"
                            />,
                            <span
                              key="label"
                              className="ml-[1px] min-w-0 truncate text-sm"
                            >
                              Step {doneCount + 1} of {steps.length}
                            </span>,
                            <span
                              key="content"
                              className="min-w-0 gap-2 truncate text-sm text-muted-foreground"
                            >
                              {activeStep.title}
                            </span>,
                          ];
                        }

                        return [
                          <Circle
                            key="icon"
                            size={16}
                            className="text-tertiary/70"
                          />,
                          <span
                            key="label"
                            className="ml-[1px] min-w-0 truncate text-sm"
                          >
                            Step {doneCount} of {steps.length}
                          </span>,
                        ];
                      })()}
                    </button>
                  )}
                  {hasEvidence && (
                    <button
                      type="button"
                      onClick={() =>
                        setMetaOpen((prev) =>
                          prev === "evidence" ? null : "evidence"
                        )
                      }
                      className="flex flex-shrink-0 cursor-pointer items-center gap-2 px-[18px] py-3 text-left text-sm"
                      aria-expanded={metaOpen === "evidence"}
                    >
                      <FileIcon size={16} />
                      Evidence
                      <span className="h-4 min-w-4 rounded-full bg-[#2F6868] px-0.5 text-center text-[10px] leading-[16px] text-white">
                        {Object.keys(evidenceFiles).length}
                      </span>
                    </button>
                  )}
                  {hasWorklog && (
                    <button
                      type="button"
                      onClick={() =>
                        setMetaOpen((prev) =>
                          prev === "worklog" ? null : "worklog"
                        )
                      }
                      className="flex flex-shrink-0 cursor-pointer items-center gap-2 px-[18px] py-3 text-left text-sm"
                      aria-expanded={metaOpen === "worklog"}
                    >
                      <FileIcon size={16} />
                      Worklog
                      <span className="h-4 min-w-4 rounded-full bg-[#2F6868] px-0.5 text-center text-[10px] leading-[16px] text-white">
                        {Object.keys(worklogFiles).length}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {metaOpen && (
                <>
                  <div className="sticky top-0 flex items-stretch bg-sidebar text-sm">
                    {hasTasks && (
                      <button
                        type="button"
                        className="py-3 pr-4 first:pl-[18px] aria-expanded:font-semibold"
                        onClick={() =>
                          setMetaOpen((prev) =>
                            prev === "tasks" ? null : "tasks"
                          )
                        }
                        aria-expanded={metaOpen === "tasks"}
                      >
                        Tasks
                      </button>
                    )}
                    {hasEvidence && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 py-3 pr-4 first:pl-[18px] aria-expanded:font-semibold"
                        onClick={() =>
                          setMetaOpen((prev) =>
                            prev === "evidence" ? null : "evidence"
                          )
                        }
                        aria-expanded={metaOpen === "evidence"}
                      >
                        Evidence
                        <span className="h-4 min-w-4 rounded-full bg-[#2F6868] px-0.5 text-center text-[10px] leading-[16px] text-white">
                          {Object.keys(evidenceFiles).length}
                        </span>
                      </button>
                    )}
                    {hasWorklog && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 py-3 pr-4 first:pl-[18px] aria-expanded:font-semibold"
                        onClick={() =>
                          setMetaOpen((prev) =>
                            prev === "worklog" ? null : "worklog"
                          )
                        }
                        aria-expanded={metaOpen === "worklog"}
                      >
                        Worklog
                        <span className="h-4 min-w-4 rounded-full bg-[#2F6868] px-0.5 text-center text-[10px] leading-[16px] text-white">
                          {Object.keys(worklogFiles).length}
                        </span>
                      </button>
                    )}
                    <button
                      aria-label="Close"
                      className="flex-1"
                      onClick={() => setMetaOpen(null)}
                    />
                  </div>
                  <div
                    ref={tasksContainerRef}
                    className="px-[18px]"
                  >
                    {metaOpen === "tasks" && actionPlan && (
                      <div className="mb-4">
                        <PlanProgress plan={actionPlan} />
                      </div>
                    )}

                    {metaOpen === "evidence" && (
                      <div className="mb-6">
                        <FilesPopover
                          files={evidenceFiles}
                          setFiles={setFiles}
                          editDisabled={
                            isLoading === true || interrupt !== undefined
                          }
                        />
                      </div>
                    )}

                    {metaOpen === "worklog" && (
                      <div className="mb-6">
                        <FilesPopover
                          files={worklogFiles}
                          setFiles={setFiles}
                          editDisabled={
                            isLoading === true || interrupt !== undefined
                          }
                        />
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 px-3 py-2"
          >
            <span className="select-none pb-[3px] font-mono text-sm text-muted-foreground">
              &gt;
            </span>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                // Auto-resize: reset height then set to scrollHeight
                e.target.style.height = "auto";
                e.target.style.height = e.target.scrollHeight + "px";
              }}
              onKeyDown={handleKeyDown}
              placeholder=""
              className="font-inherit field-sizing-content flex-1 resize-none border-0 bg-transparent py-0 text-sm leading-7 text-primary outline-none placeholder:text-tertiary"
              style={{ overflow: "hidden" }}
              rows={1}
            />
            {isLoading && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={stopStream}
                className="shrink-0"
              >
                <Square size={12} />
                <span className="ml-1">Stop</span>
              </Button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
});

ChatInterface.displayName = "ChatInterface";
