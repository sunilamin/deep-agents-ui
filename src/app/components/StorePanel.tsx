"use client";

import { useEffect, useState, useCallback } from "react";
import {
  X,
  Database,
  ChevronRight,
  ChevronDown,
  File,
  Folder,
  CheckCircle,
  Clock,
  Circle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useClient } from "@/providers/ClientProvider";
import { useChatContext } from "@/providers/ChatProvider";
import type { TodoItem } from "@/app/types/types";

interface StorePanelProps {
  threadId: string | null;
  refreshKey?: number;
  onClose: () => void;
}

// --- Tree building ---

interface TreeNode {
  name: string;
  fullKey?: string; // only for leaf (file) nodes
  children: Map<string, TreeNode>;
}

function buildTree(keys: string[]): TreeNode {
  const root: TreeNode = { name: "", children: new Map() };
  for (const key of keys) {
    const parts = key.replace(/^\//, "").split("/");
    let node = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!node.children.has(part)) {
        node.children.set(part, {
          name: part,
          children: new Map(),
          fullKey: i === parts.length - 1 ? key : undefined,
        });
      } else if (i === parts.length - 1) {
        node.children.get(part)!.fullKey = key;
      }
      node = node.children.get(part)!;
    }
  }
  return root;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function shortenSegment(name: string): string {
  // Shorten standalone UUIDs
  if (UUID_RE.test(name)) {
    return name.slice(0, 8) + "...";
  }
  // Shorten UUIDs embedded in colon-separated segments
  return name.replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
    (m) => m.slice(0, 8) + "..."
  );
}

// --- Tree row ---

function TreeRow({
  node,
  depth,
  selectedKey,
  onSelect,
}: {
  node: TreeNode;
  depth: number;
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  const isLeaf = node.children.size === 0 && node.fullKey;
  const [expanded, setExpanded] = useState(false);
  const sortedChildren = Array.from(node.children.values()).sort((a, b) => {
    const aIsDir = a.children.size > 0 || !a.fullKey;
    const bIsDir = b.children.size > 0 || !b.fullKey;
    if (aIsDir !== bIsDir) return aIsDir ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  if (isLeaf) {
    return (
      <button
        type="button"
        onClick={() => onSelect(node.fullKey!)}
        className={cn(
          "flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-accent",
          selectedKey === node.fullKey && "bg-accent font-medium"
        )}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        title={node.name}
      >
        <File className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
        <span className="truncate">{shortenSegment(node.name)}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs font-medium transition-colors hover:bg-accent"
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        title={node.name}
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
        )}
        <Folder className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
        <span className="truncate">
          {shortenSegment(node.name)}
          <span className="ml-1 font-normal text-muted-foreground">
            ({node.children.size})
          </span>
        </span>
      </button>
      {expanded &&
        sortedChildren.map((child) => (
          <TreeRow
            key={child.fullKey ?? child.name}
            node={child}
            depth={depth + 1}
            selectedKey={selectedKey}
            onSelect={onSelect}
          />
        ))}
    </>
  );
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

// --- Todo status icon ---

function TodoStatusIcon({ status }: { status: TodoItem["status"] }) {
  switch (status) {
    case "completed":
      return <CheckCircle size={14} className="text-success/80 shrink-0" />;
    case "in_progress":
      return <Clock size={14} className="text-warning/80 shrink-0" />;
    default:
      return <Circle size={14} className="text-tertiary/70 shrink-0" />;
  }
}

// --- Main component ---

export function StorePanel({ threadId, refreshKey, onClose }: StorePanelProps) {
  const client = useClient();
  const { todos } = useChatContext();
  const [items, setItems] = useState<Array<{ key: string }> | null>(null);
  const [namespace, setNamespace] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [itemValue, setItemValue] = useState<Record<string, any> | null>(null);
  const [itemLoading, setItemLoading] = useState(false);
  const [itemError, setItemError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    if (!threadId) {
      setItems(null);
      setNamespace(null);
      return;
    }
    setLoading(true);
    setError(null);
    setSelectedKey(null);
    setItemValue(null);
    try {
      const threadState = await client.threads.getState(threadId);
      const values = threadState.values as any;
      const tenantUid = values?.metadata?.xdr_tenant_uid;
      const chainId = values?.metadata?.xdr_chain_id;

      if (!tenantUid || !chainId) {
        setItems([]);
        setNamespace(null);
        return;
      }

      const ns = [tenantUid, chainId, "filesystem"];
      setNamespace(ns);

      // Paginate through all store items
      const PAGE_SIZE = 100;
      const allItems: Array<{ key: string }> = [];
      let offset = 0;
      while (true) {
        const response = await client.store.searchItems(ns, { limit: PAGE_SIZE, offset });
        allItems.push(...response.items.map((item) => ({ key: item.key })));
        if (response.items.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }
      setItems(allItems);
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

  const handleItemClick = useCallback(
    async (key: string) => {
      if (!namespace) return;
      setSelectedKey(key);
      setItemLoading(true);
      setItemError(null);
      try {
        const item = await client.store.getItem(namespace, key);
        setItemValue(item?.value ?? null);
      } catch (err) {
        setItemError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setItemLoading(false);
      }
    },
    [client, namespace]
  );

  const tree = items ? buildTree(items.map((i) => i.key)) : null;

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
        <EmptyState message="Select an investigation to view artifacts" />
      )}

      {threadId && (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Tasks panel */}
          <div className="flex flex-shrink-0 flex-col border-b border-border">
            <div className="flex items-center justify-between p-4 pb-2">
              <h2 className="text-lg font-semibold tracking-tight">
                Plan
                {todos.length > 0 && (
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {todos.filter((t) => t.status === "completed").length}/{todos.length}
                  </span>
                )}
              </h2>
            </div>
            {todos.length === 0 ? (
              <p className="px-4 pb-3 text-xs text-muted-foreground">
                No tasks yet
              </p>
            ) : (
              <ScrollArea style={{ maxHeight: "30vh" }}>
                <div className="px-4 pb-3 space-y-1">
                  {todos.map((todo, i) => (
                    <div
                      key={todo.id ?? i}
                      className="flex items-start gap-2 py-0.5"
                    >
                      <TodoStatusIcon status={todo.status} />
                      <span
                        className={cn(
                          "text-xs leading-5 break-words",
                          todo.status === "completed"
                            ? "text-muted-foreground line-through"
                            : "text-foreground"
                        )}
                      >
                        {todo.content}
                      </span>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </div>

          {/* Artifacts panel */}
          <div className="flex items-center p-4 pb-2">
            <h2 className="text-lg font-semibold tracking-tight">Artifacts</h2>
          </div>

          {/* File tree */}
          <ScrollArea
            className="flex-shrink-0 border-b border-border"
            style={{ maxHeight: "40%" }}
          >
            {loading && <LoadingState />}
            {error && <ErrorState message={error} />}
            {!loading && !error && items?.length === 0 && (
              <EmptyState message="No artifacts in this investigation" />
            )}
            {!loading && !error && tree && tree.children.size > 0 && (
              <div className="py-1">
                {Array.from(tree.children.values())
                  .sort((a, b) => {
                    const aIsDir = a.children.size > 0 || !a.fullKey;
                    const bIsDir = b.children.size > 0 || !b.fullKey;
                    if (aIsDir !== bIsDir) return aIsDir ? 1 : -1;
                    return a.name.localeCompare(b.name);
                  })
                  .map((child) => (
                    <TreeRow
                      key={child.fullKey ?? child.name}
                      node={child}
                      depth={0}
                      selectedKey={selectedKey}
                      onSelect={handleItemClick}
                    />
                  ))}
              </div>
            )}
          </ScrollArea>

          {/* JSON viewer — bottom section */}
          <div className="flex min-h-0 flex-1 flex-col">
            {selectedKey && (
              <div className="flex-shrink-0 border-b border-border px-4 py-2">
                <span className="font-mono text-xs text-muted-foreground">
                  {selectedKey}
                </span>
              </div>
            )}
            <ScrollArea className="h-0 flex-1">
              {!selectedKey && (
                <div className="flex items-center justify-center p-8">
                  <p className="text-sm text-muted-foreground">
                    Select an artifact to view its contents
                  </p>
                </div>
              )}
              {selectedKey && itemLoading && <LoadingState />}
              {selectedKey && itemError && <ErrorState message={itemError} />}
              {selectedKey && !itemLoading && !itemError && itemValue && (
                <div className="p-4">
                  {(itemValue.created_at || itemValue.modified_at) && (
                    <div className="mb-3 flex flex-wrap gap-x-3 text-[10px] text-muted-foreground">
                      {itemValue.created_at && (
                        <span>Created: {itemValue.created_at}</span>
                      )}
                      {itemValue.modified_at && (
                        <span>Modified: {itemValue.modified_at}</span>
                      )}
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">
                    {(() => {
                      const content = itemValue.content;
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
                      if (Array.isArray(content) && content.length > 0) {
                        try {
                          // Try to parse each element as JSON (JSONL format)
                          const lines = content.map((line: string) => {
                            const parsed = JSON.parse(line);
                            return JSON.stringify(stripNulls(parsed), null, 2);
                          });
                          return lines.join("\n");
                        } catch {
                          return content.join("\n");
                        }
                      }
                      return JSON.stringify(stripNulls(content), null, 2);
                    })()}
                  </pre>
                </div>
              )}
              {selectedKey && !itemLoading && !itemError && !itemValue && (
                <EmptyState message="Item not found" />
              )}
            </ScrollArea>
          </div>
        </div>
      )}
    </div>
  );
}
