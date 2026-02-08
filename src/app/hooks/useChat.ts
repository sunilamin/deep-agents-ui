"use client";

import { useCallback, useEffect, useRef } from "react";
import { useStream } from "@langchain/langgraph-sdk/react";
import {
  type Message,
  type Assistant,
  type Checkpoint,
} from "@langchain/langgraph-sdk";
import { v4 as uuidv4 } from "uuid";
import type { UseStreamThread } from "@langchain/langgraph-sdk/react";
import type { TodoItem } from "@/app/types/types";
import { useClient } from "@/providers/ClientProvider";
import { useQueryState } from "nuqs";

export type StateType = {
  messages: Message[];
  todos: TodoItem[];
  files: Record<string, string>;
  email?: {
    id?: string;
    subject?: string;
    page_content?: string;
  };
  ui?: any;
  metadata?: {
    xdr_env?: string;
    xdr_tenant_uid?: string;
    xdr_chain_id?: string;
    input_dir?: string;
  };
};

export function useChat({
  activeAssistant,
  onHistoryRevalidate,
  thread,
  pendingInput,
  onPendingInputConsumed,
  pendingMessage,
  onPendingMessageConsumed,
  onArtifactsChanged,
}: {
  activeAssistant: Assistant | null;
  onHistoryRevalidate?: () => void;
  thread?: UseStreamThread<StateType>;
  pendingInput?: StateType["metadata"] | null;
  onPendingInputConsumed?: () => void;
  pendingMessage?: string | null;
  onPendingMessageConsumed?: () => void;
  onArtifactsChanged?: () => void;
}) {
  const [threadId, setThreadId] = useQueryState("threadId");
  const client = useClient();

  const stream = useStream<StateType>({
    assistantId: activeAssistant?.assistant_id || "",
    client: client ?? undefined,
    reconnectOnMount: true,
    threadId: threadId ?? null,
    onThreadId: setThreadId,
    defaultHeaders: { "x-auth-scheme": "langsmith" },
    // Enable fetching state history when switching to existing threads
    fetchStateHistory: true,
    // Revalidate thread list when stream finishes, errors, or creates new thread
    onFinish: onHistoryRevalidate,
    onError: onHistoryRevalidate,
    onCreated: onHistoryRevalidate,
    experimental_thread: thread,
  });

  const sendMessage = useCallback(
    (content: string) => {
      const newMessage: Message = { id: uuidv4(), type: "human", content };
      const values: Partial<StateType> = { messages: [newMessage] };
      if (pendingInput) {
        values.metadata = pendingInput;
        onPendingInputConsumed?.();
      }
      stream.submit(values, {
        optimisticValues: (prev) => ({
          messages: [...(prev.messages ?? []), newMessage],
        }),
        config: { ...(activeAssistant?.config ?? {}), recursion_limit: 100 },
      });
      // Update thread list immediately when sending a message
      onHistoryRevalidate?.();
    },
    [stream, activeAssistant?.config, onHistoryRevalidate, pendingInput, onPendingInputConsumed]
  );

  // Auto-send pending message (e.g. after new thread dialog)
  const pendingMessageSent = useRef(false);
  useEffect(() => {
    if (pendingMessage && !pendingMessageSent.current) {
      pendingMessageSent.current = true;
      sendMessage(pendingMessage);
      onPendingMessageConsumed?.();
    }
    if (!pendingMessage) {
      pendingMessageSent.current = false;
    }
  }, [pendingMessage, sendMessage, onPendingMessageConsumed]);

  // Refresh artifacts when a "write*" tool call completes.
  // Tool names live on AI message tool_calls; results are separate "tool" messages
  // matched by tool_call_id. We build a name map from AI messages, then detect
  // new tool result messages whose corresponding call name starts with "write".
  const seenToolResultIds = useRef(new Set<string>());
  // Clear seen tool IDs when switching threads
  useEffect(() => {
    seenToolResultIds.current.clear();
  }, [threadId]);
  const onArtifactsChangedRef = useRef(onArtifactsChanged);
  onArtifactsChangedRef.current = onArtifactsChanged;
  useEffect(() => {
    // Build map: tool_call_id → tool name from AI messages
    const toolCallNames = new Map<string, string>();
    for (const msg of stream.messages) {
      if (msg.type !== "ai") continue;
      const calls =
        (msg as any).additional_kwargs?.tool_calls ??
        (msg as any).tool_calls ??
        (Array.isArray(msg.content)
          ? msg.content.filter((b: any) => b.type === "tool_use")
          : []);
      for (const tc of calls) {
        const id = tc.id;
        const name = tc.function?.name || tc.name || tc.type || "";
        if (id && name) toolCallNames.set(id, name);
      }
    }

    let triggered = false;
    for (const msg of stream.messages) {
      if (msg.type !== "tool") continue;
      const toolCallId = (msg as any).tool_call_id;
      if (!toolCallId || seenToolResultIds.current.has(toolCallId)) continue;
      seenToolResultIds.current.add(toolCallId);
      const name = toolCallNames.get(toolCallId) ?? "";
      if (name.toLowerCase().startsWith("write")) {
        triggered = true;
      }
    }
    if (triggered) {
      onArtifactsChangedRef.current?.();
    }
  }, [stream.messages]);

  const runSingleStep = useCallback(
    (
      messages: Message[],
      checkpoint?: Checkpoint,
      isRerunningSubagent?: boolean,
      optimisticMessages?: Message[]
    ) => {
      if (checkpoint) {
        stream.submit(undefined, {
          ...(optimisticMessages
            ? { optimisticValues: { messages: optimisticMessages } }
            : {}),
          config: activeAssistant?.config,
          checkpoint: checkpoint,
          ...(isRerunningSubagent
            ? { interruptAfter: ["tools"] }
            : { interruptBefore: ["tools"] }),
        });
      } else {
        stream.submit(
          { messages },
          { config: activeAssistant?.config, interruptBefore: ["tools"] }
        );
      }
    },
    [stream, activeAssistant?.config]
  );

  const setFiles = useCallback(
    async (files: Record<string, string>) => {
      if (!threadId) return;
      // TODO: missing a way how to revalidate the internal state
      // I think we do want to have the ability to externally manage the state
      await client.threads.updateState(threadId, { values: { files } });
    },
    [client, threadId]
  );

  const continueStream = useCallback(
    (hasTaskToolCall?: boolean) => {
      stream.submit(undefined, {
        config: {
          ...(activeAssistant?.config || {}),
          recursion_limit: 100,
        },
        ...(hasTaskToolCall
          ? { interruptAfter: ["tools"] }
          : { interruptBefore: ["tools"] }),
      });
      // Update thread list when continuing stream
      onHistoryRevalidate?.();
    },
    [stream, activeAssistant?.config, onHistoryRevalidate]
  );

  const markCurrentThreadAsResolved = useCallback(() => {
    stream.submit(null, { command: { goto: "__end__", update: null } });
    // Update thread list when marking thread as resolved
    onHistoryRevalidate?.();
  }, [stream, onHistoryRevalidate]);

  const resumeInterrupt = useCallback(
    (value: any) => {
      stream.submit(null, { command: { resume: value } });
      // Update thread list when resuming from interrupt
      onHistoryRevalidate?.();
    },
    [stream, onHistoryRevalidate]
  );

  const stopStream = useCallback(() => {
    stream.stop();
  }, [stream]);

  // When threadId is null (new investigation, no thread yet), return empty
  // state so stale values from the previous thread don't leak into the UI.
  const hasThread = !!threadId;

  return {
    stream,
    todos: hasThread ? (stream.values.todos ?? []) : [],
    files: hasThread ? (stream.values.files ?? {}) : {},
    email: hasThread ? stream.values.email : undefined,
    ui: hasThread ? stream.values.ui : undefined,
    setFiles,
    messages: hasThread ? stream.messages : [],
    isLoading: stream.isLoading,
    isThreadLoading: stream.isThreadLoading,
    interrupt: hasThread ? stream.interrupt : undefined,
    getMessagesMetadata: stream.getMessagesMetadata,
    sendMessage,
    runSingleStep,
    continueStream,
    stopStream,
    markCurrentThreadAsResolved,
    resumeInterrupt,
  };
}
