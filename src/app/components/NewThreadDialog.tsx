"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface NewThreadMetadata {
  xdr_env?: string;
  xdr_tenant_uid?: string;
  xdr_chain_id?: string;
  input_dir?: string;
}

interface NewThreadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (metadata: NewThreadMetadata) => void;
}

export function NewThreadDialog({
  open,
  onOpenChange,
  onSubmit,
}: NewThreadDialogProps) {
  const [mode, setMode] = useState<"form" | "json">("form");
  const [xdrEnv, setXdrEnv] = useState("");
  const [xdrTenantUid, setXdrTenantUid] = useState("");
  const [xdrChainId, setXdrChainId] = useState("");
  const [inputDir, setInputDir] = useState("evals/examples/blind_eagle");
  const [rawJson, setRawJson] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode("form");
      setXdrEnv("");
      setXdrTenantUid("");
      setXdrChainId("");
      setInputDir("evals/examples/blind_eagle");
      setRawJson("");
      setJsonError(null);
    }
  }, [open]);

  const parseJson = useCallback(
    (text: string): NewThreadMetadata | null => {
      if (!text.trim()) return {};
      try {
        const parsed = JSON.parse(text);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          setJsonError("Must be a JSON object");
          return null;
        }
        setJsonError(null);
        return parsed as NewThreadMetadata;
      } catch {
        setJsonError("Invalid JSON");
        return null;
      }
    },
    []
  );

  const handleSubmit = () => {
    if (mode === "json") {
      const parsed = parseJson(rawJson);
      if (parsed === null) return;
      onSubmit(parsed);
    } else {
      onSubmit({
        ...(xdrEnv ? { xdr_env: xdrEnv } : {}),
        ...(xdrTenantUid ? { xdr_tenant_uid: xdrTenantUid } : {}),
        ...(xdrChainId ? { xdr_chain_id: xdrChainId } : {}),
        ...(inputDir ? { input_dir: inputDir } : {}),
      });
    }
    onOpenChange(false);
  };

  // When switching from JSON to form, try to populate fields from the JSON
  const switchToForm = () => {
    if (rawJson.trim()) {
      const parsed = parseJson(rawJson);
      if (parsed) {
        setXdrEnv(parsed.xdr_env ?? "");
        setXdrTenantUid(parsed.xdr_tenant_uid ?? "");
        setXdrChainId(parsed.xdr_chain_id ?? "");
        setInputDir(parsed.input_dir ?? "evals/examples/blind_eagle");
      }
    }
    setMode("form");
  };

  const switchToJson = () => {
    setJsonError(null);
    setMode("json");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[525px]">
        <DialogHeader>
          <DialogTitle>New Investigation</DialogTitle>
          <DialogDescription>
            Configure the initial input for the new investigation.
          </DialogDescription>
        </DialogHeader>

        {/* Mode toggle */}
        <div className="flex gap-1 rounded-md bg-muted p-1">
          <button
            type="button"
            onClick={mode === "json" ? switchToForm : undefined}
            className={cn(
              "flex-1 rounded-sm px-3 py-1.5 text-sm font-medium transition-colors",
              mode === "form"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Form
          </button>
          <button
            type="button"
            onClick={mode === "form" ? switchToJson : undefined}
            className={cn(
              "flex-1 rounded-sm px-3 py-1.5 text-sm font-medium transition-colors",
              mode === "json"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            JSON
          </button>
        </div>

        {mode === "form" ? (
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="xdrEnv">XDR Environment</Label>
              <Input
                id="xdrEnv"
                placeholder="e.g. production"
                value={xdrEnv}
                onChange={(e) => setXdrEnv(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="xdrTenantUid">XDR Tenant UID</Label>
              <Input
                id="xdrTenantUid"
                placeholder="e.g. tenant-123"
                value={xdrTenantUid}
                onChange={(e) => setXdrTenantUid(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="xdrChainId">XDR Chain ID</Label>
              <Input
                id="xdrChainId"
                placeholder="e.g. chain-456"
                value={xdrChainId}
                onChange={(e) => setXdrChainId(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="inputDir">
                Input Directory{" "}
                <span className="text-muted-foreground">(Optional)</span>
              </Label>
              <Input
                id="inputDir"
                placeholder="e.g. /path/to/input"
                value={inputDir}
                onChange={(e) => setInputDir(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-2 py-4">
            <Label htmlFor="rawJson">Paste JSON metadata</Label>
            <textarea
              id="rawJson"
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value);
                setJsonError(null);
              }}
              placeholder={'{\n  "xdr_env": "prod_nam",\n  "xdr_chain_id": "...",\n  "xdr_tenant_uid": "..."\n}'}
              className="min-h-[160px] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm leading-6 text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              spellCheck={false}
            />
            {jsonError && (
              <p className="text-xs text-destructive">{jsonError}</p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit}>Create Investigation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
