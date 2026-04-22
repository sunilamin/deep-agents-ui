"use client";

import { CaseBar } from "@/app/components/CaseBar";
import { ChatInterface } from "@/app/components/ChatInterface";
import { ConfigDialog } from "@/app/components/ConfigDialog";
import {
  NewThreadDialog,
  type NewThreadMetadata,
} from "@/app/components/NewThreadDialog";
import { StorePanel } from "@/app/components/StorePanel";
import { WorklogPanel } from "@/app/components/WorklogPanel";
import { ThreadList } from "@/app/components/ThreadList";
import { Button } from "@/components/ui/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { getConfig, saveConfig, StandaloneConfig } from "@/lib/config";
import { ChatProvider } from "@/providers/ChatProvider";
import { ClientProvider, useClient } from "@/providers/ClientProvider";
import { Assistant } from "@langchain/langgraph-sdk";
import { ChevronLeft, ChevronRight, MessagesSquare, Settings, SquarePen } from "lucide-react";
import { useQueryState } from "nuqs";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";

function CollapsedTab({
  label,
  collapsed,
  onExpand,
  side,
}: {
  label: string;
  collapsed: boolean;
  onExpand: () => void;
  side: "left" | "right";
}) {
  if (!collapsed) return null;
  return (
    <button
      onClick={onExpand}
      className="flex h-full w-8 flex-shrink-0 cursor-pointer items-center justify-center border-border bg-sidebar transition-colors hover:bg-accent"
      style={{
        borderLeftWidth: side === "right" ? 0 : undefined,
        borderRightWidth: side === "left" ? 0 : undefined,
      }}
      aria-label={`Expand ${label}`}
    >
      <span className="text-[11px] font-medium tracking-wider text-muted-foreground [writing-mode:vertical-lr]">
        {side === "left" ? (
          <ChevronRight className="mx-auto mb-2 h-3 w-3" />
        ) : (
          <ChevronLeft className="mx-auto mb-2 h-3 w-3" />
        )}
        {label}
      </span>
    </button>
  );
}

interface HomePageInnerProps {
  config: StandaloneConfig;
  configDialogOpen: boolean;
  setConfigDialogOpen: (open: boolean) => void;
  handleSaveConfig: (config: StandaloneConfig) => void;
}

function HomePageInner({
  config,
  configDialogOpen,
  setConfigDialogOpen,
  handleSaveConfig,
}: HomePageInnerProps) {
  const client = useClient();
  const [threadId, setThreadId] = useQueryState("threadId");
  const [sidebar, setSidebar] = useQueryState("sidebar");
  const [mutateThreads, setMutateThreads] = useState<(() => void) | null>(null);
  const [interruptCount, setInterruptCount] = useState(0);
  const [assistant, setAssistant] = useState<Assistant | null>(null);
  const [newThreadDialogOpen, setNewThreadDialogOpen] = useState(false);
  const [pendingInput, setPendingInput] = useState<NewThreadMetadata | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [artifactsRefreshKey, setArtifactsRefreshKey] = useState(0);

  const chatPanelRef = useRef<ImperativePanelHandle>(null);
  const worklogPanelRef = useRef<ImperativePanelHandle>(null);
  const storePanelRef = useRef<ImperativePanelHandle>(null);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [worklogCollapsed, setWorklogCollapsed] = useState(true);
  const [storeCollapsed, setStoreCollapsed] = useState(true);

  // Refresh artifacts panel whenever the active thread changes
  useEffect(() => {
    setArtifactsRefreshKey((k) => k + 1);
  }, [threadId]);

  const fetchAssistant = useCallback(async () => {
    const isUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        config.assistantId
      );

    if (isUUID) {
      // We should try to fetch the assistant directly with this UUID
      try {
        const data = await client.assistants.get(config.assistantId);
        setAssistant(data);
      } catch (error) {
        console.error("Failed to fetch assistant:", error);
        setAssistant({
          assistant_id: config.assistantId,
          graph_id: config.assistantId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          config: {},
          metadata: {},
          version: 1,
          name: "Assistant",
          context: {},
        });
      }
    } else {
      try {
        // We should try to list out the assistants for this graph, and then use the default one.
        // TODO: Paginate this search, but 100 should be enough for graph name
        const assistants = await client.assistants.search({
          graphId: config.assistantId,
          limit: 100,
        });
        const defaultAssistant = assistants.find(
          (assistant) => assistant.metadata?.["created_by"] === "system"
        );
        if (defaultAssistant === undefined) {
          throw new Error("No default assistant found");
        }
        setAssistant(defaultAssistant);
      } catch (error) {
        console.error(
          "Failed to find default assistant from graph_id: try setting the assistant_id directly:",
          error
        );
        setAssistant({
          assistant_id: config.assistantId,
          graph_id: config.assistantId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          config: {},
          metadata: {},
          version: 1,
          name: config.assistantId,
          context: {},
        });
      }
    }
  }, [client, config.assistantId]);

  useEffect(() => {
    fetchAssistant();
  }, [fetchAssistant]);

  return (
    <>
      <ConfigDialog
        open={configDialogOpen}
        onOpenChange={setConfigDialogOpen}
        onSave={handleSaveConfig}
        initialConfig={config}
      />
      <NewThreadDialog
        open={newThreadDialogOpen}
        onOpenChange={setNewThreadDialogOpen}
        onSubmit={(metadata) => {
          setPendingInput(metadata);
          setPendingMessage("run case");
          setThreadId(null);
        }}
      />
      <div className="flex h-screen flex-col">
        <header className="flex h-16 items-center justify-between border-b border-border px-6">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-semibold">Helios</h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-sm text-muted-foreground">
              <span className="font-medium">Assistant:</span>{" "}
              {config.assistantId}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfigDialogOpen(true)}
            >
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </Button>
            <Button
              variant={sidebar ? "default" : "outline"}
              size="sm"
              onClick={() => setSidebar(sidebar ? null : "1")}
            >
              <MessagesSquare className="mr-2 h-4 w-4" />
              Cases
              {interruptCount > 0 && (
                <span className="ml-2 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] text-destructive-foreground">
                  {interruptCount}
                </span>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setNewThreadDialogOpen(true)}
              className="border-[#2F6868] bg-[#2F6868] text-white hover:bg-[#2F6868]/80"
            >
              <SquarePen className="mr-2 h-4 w-4" />
              New Case
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-hidden">
          <ResizablePanelGroup
            direction="horizontal"
            autoSaveId="standalone-chat"
          >
            {sidebar && (
              <>
                <ResizablePanel
                  id="thread-history"
                  order={1}
                  defaultSize={25}
                  minSize={20}
                  className="relative min-w-[380px]"
                >
                  <ThreadList
                    onThreadSelect={async (id) => {
                      await setThreadId(id);
                    }}
                    onMutateReady={(fn) => setMutateThreads(() => fn)}
                    onClose={() => setSidebar(null)}
                    onInterruptCountChange={setInterruptCount}
                  />
                </ResizablePanel>
                <ResizableHandle />
              </>
            )}

            <ResizablePanel
              id="main-content"
              order={2}
              className="relative flex flex-col"
            >
              <ChatProvider
                activeAssistant={assistant}
                onHistoryRevalidate={() => mutateThreads?.()}
                pendingInput={pendingInput}
                onPendingInputConsumed={() => setPendingInput(null)}
                pendingMessage={pendingMessage}
                onPendingMessageConsumed={() => setPendingMessage(null)}
                onArtifactsChanged={() => setArtifactsRefreshKey((k) => k + 1)}
              >
                {/* Case bar spanning chat + store */}
                <CaseBar threadId={threadId} refreshKey={artifactsRefreshKey} />

                {/* Chat + Worklog + Evidence horizontal split */}
                <div className="flex-1 overflow-hidden">
                  <ResizablePanelGroup
                    direction="horizontal"
                    autoSaveId="chat-worklog-store"
                  >
                    <ResizablePanel
                      ref={chatPanelRef}
                      id="chat"
                      order={1}
                      defaultSize={40}
                      minSize={15}
                      collapsible
                      collapsedSize={0}
                      onCollapse={() => setChatCollapsed(true)}
                      onExpand={() => setChatCollapsed(false)}
                      className="relative flex flex-col"
                    >
                      <ChatInterface assistant={assistant} onClose={() => chatPanelRef.current?.collapse()} />
                    </ResizablePanel>

                    <CollapsedTab
                      label="Chat"
                      collapsed={chatCollapsed}
                      onExpand={() => chatPanelRef.current?.expand()}
                      side="left"
                    />
                    <ResizableHandle />
                    <CollapsedTab
                      label="Worklog"
                      collapsed={worklogCollapsed}
                      onExpand={() => worklogPanelRef.current?.expand()}
                      side="right"
                    />

                    <ResizablePanel
                      ref={worklogPanelRef}
                      id="worklog"
                      order={2}
                      defaultSize={30}
                      minSize={15}
                      collapsible
                      collapsedSize={0}
                      onCollapse={() => setWorklogCollapsed(true)}
                      onExpand={() => setWorklogCollapsed(false)}
                      className="relative"
                    >
                      <WorklogPanel
                        threadId={threadId}
                        refreshKey={artifactsRefreshKey}
                        onClose={() => worklogPanelRef.current?.collapse()}
                      />
                    </ResizablePanel>

                    <ResizableHandle />
                    <CollapsedTab
                      label="Evidence"
                      collapsed={storeCollapsed}
                      onExpand={() => storePanelRef.current?.expand()}
                      side="right"
                    />
                    <ResizablePanel
                      ref={storePanelRef}
                      id="store"
                      order={3}
                      defaultSize={30}
                      minSize={15}
                      collapsible
                      collapsedSize={0}
                      onCollapse={() => setStoreCollapsed(true)}
                      onExpand={() => setStoreCollapsed(false)}
                      className="relative"
                    >
                      <StorePanel
                        threadId={threadId}
                        refreshKey={artifactsRefreshKey}
                        onClose={() => storePanelRef.current?.collapse()}
                      />
                    </ResizablePanel>
                  </ResizablePanelGroup>
                </div>
              </ChatProvider>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </div>
    </>
  );
}

function HomePageContent() {
  const [config, setConfig] = useState<StandaloneConfig | null>(null);
  const [configDialogOpen, setConfigDialogOpen] = useState(false);
  const [assistantId, setAssistantId] = useQueryState("assistantId");

  // On mount, check for saved config, otherwise show config dialog
  useEffect(() => {
    const savedConfig = getConfig();
    if (savedConfig) {
      setConfig(savedConfig);
      if (!assistantId) {
        setAssistantId(savedConfig.assistantId);
      }
    } else {
      setConfigDialogOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If config changes, update the assistantId
  useEffect(() => {
    if (config && !assistantId) {
      setAssistantId(config.assistantId);
    }
  }, [config, assistantId, setAssistantId]);

  const handleSaveConfig = useCallback((newConfig: StandaloneConfig) => {
    saveConfig(newConfig);
    setConfig(newConfig);
  }, []);

  const langsmithApiKey =
    config?.langsmithApiKey || process.env.NEXT_PUBLIC_LANGSMITH_API_KEY || "";

  if (!config) {
    return (
      <>
        <ConfigDialog
          open={configDialogOpen}
          onOpenChange={setConfigDialogOpen}
          onSave={handleSaveConfig}
        />
        <div className="flex h-screen items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold">Welcome to Helios</h1>
            <p className="mt-2 text-muted-foreground">
              Configure your deployment to get started
            </p>
            <Button
              onClick={() => setConfigDialogOpen(true)}
              className="mt-4"
            >
              Open Configuration
            </Button>
          </div>
        </div>
      </>
    );
  }

  return (
    <ClientProvider
      deploymentUrl={config.deploymentUrl}
      apiKey={langsmithApiKey}
    >
      <HomePageInner
        config={config}
        configDialogOpen={configDialogOpen}
        setConfigDialogOpen={setConfigDialogOpen}
        handleSaveConfig={handleSaveConfig}
      />
    </ClientProvider>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center">
          <p className="text-muted-foreground">Loading...</p>
        </div>
      }
    >
      <HomePageContent />
    </Suspense>
  );
}
