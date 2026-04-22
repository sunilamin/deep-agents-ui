"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStream } from "@langchain/langgraph-sdk/react";
import {
  type Message,
  type Assistant,
  type Checkpoint,
} from "@langchain/langgraph-sdk";
import { v4 as uuidv4 } from "uuid";
import type { UseStreamThread } from "@langchain/langgraph-sdk/react";
import type { TodoItem, Plan, KBArticle } from "@/app/types/types";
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
  action_plan?: Plan;
  lessons_learned?: KBArticle[];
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

  // Track reconnect trigger to force useStream to re-mount its SSE connection
  const [reconnectKey, setReconnectKey] = useState(0);

  const stream = useStream<StateType>({
    assistantId: activeAssistant?.assistant_id || "",
    client: client ?? undefined,
    reconnectOnMount: reconnectKey >= 0, // always true, but changes trigger re-eval
    threadId: threadId ?? null,
    onThreadId: setThreadId,
    defaultHeaders: { "x-auth-scheme": "langsmith" },
    // Enable fetching state history when switching to existing threads
    fetchStateHistory: true,
    // Revalidate thread list when stream finishes, errors, or creates new thread
    onFinish: onHistoryRevalidate,
    onError: (err) => {
      onHistoryRevalidate?.();
      // Auto-reconnect after error (e.g. server restart)
      setTimeout(() => setReconnectKey((k) => k + 1), 2000);
    },
    onCreated: onHistoryRevalidate,
    experimental_thread: thread,
  });

  // Poll for thread status when stream appears idle but thread may still be busy
  useEffect(() => {
    if (stream.isLoading || !threadId || !client) return;

    let cancelled = false;
    const checkThread = async () => {
      try {
        const threadState = await client.threads.get(threadId);
        if (!cancelled && threadState.status === "busy") {
          // Server has an active run but our SSE dropped — reconnect
          setReconnectKey((k) => k + 1);
        }
      } catch {
        // ignore
      }
    };

    // Check once after a short delay when stream goes idle
    const timer = setTimeout(checkThread, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [stream.isLoading, threadId, client]);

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

  // Refresh artifacts when any tool call completes.
  // We track seen tool result IDs to avoid duplicate triggers.
  const seenToolResultIds = useRef(new Set<string>());
  // Clear seen tool IDs when switching threads
  useEffect(() => {
    seenToolResultIds.current.clear();
  }, [threadId]);
  const onArtifactsChangedRef = useRef(onArtifactsChanged);
  onArtifactsChangedRef.current = onArtifactsChanged;
  useEffect(() => {
    let triggered = false;
    for (const msg of stream.messages) {
      if (msg.type !== "tool") continue;
      const toolCallId = (msg as any).tool_call_id;
      if (!toolCallId || seenToolResultIds.current.has(toolCallId)) continue;
      seenToolResultIds.current.add(toolCallId);
      triggered = true;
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

  // When threadId is null (new case) or the stream is still loading
  // the new thread's state, return empty values so stale data from the
  // previous thread doesn't leak into the UI.
  const threadReady = !!threadId && !stream.isThreadLoading;

  return {
    stream,
    todos: threadReady ? (stream.values.todos ?? []) : [],
    files: threadReady ? (stream.values.files ?? {}) : {},
    email: threadReady ? stream.values.email : undefined,
    ui: threadReady ? stream.values.ui : undefined,
    actionPlan: threadReady ? stream.values.action_plan : undefined,
    lessonsLearned: threadReady ? stream.values.lessons_learned : undefined,
    setFiles,
    messages: threadReady ? stream.messages : [],
    isLoading: stream.isLoading,
    isThreadLoading: stream.isThreadLoading,
    interrupt: threadReady ? stream.interrupt : undefined,
    getMessagesMetadata: stream.getMessagesMetadata,
    sendMessage,
    runSingleStep,
    continueStream,
    stopStream,
    markCurrentThreadAsResolved,
    resumeInterrupt,
  };
}
