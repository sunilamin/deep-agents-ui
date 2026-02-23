# UI Modifications Plan: Triage-First Branching Workflow

## Summary

The Helios backend now implements a **triage-first branching workflow** with 3 new interrupt types and 2 new state fields. The UI needs to render specialized components for each interrupt type and display action plan progress during execution.

Previously the only interrupt was `ask_user_questions` (a simple Q&A card). Now there are 4 interrupt types total, each requiring a distinct UI treatment.

---

## 1. LangGraph Interrupt Wire Format

All interrupts arrive via the LangGraph API as part of the thread state. When the agent hits an `interrupt()`, the run enters a `requires_action` status. The thread state includes:

```
GET /threads/{thread_id}/state
```

The response contains an `tasks` array (or `interrupts` depending on LangGraph version) with:

```json
{
  "interrupts": [
    {
      "value": "<interrupt_name>",
      "resumable": true,
      "ns": ["deepagent:<run_id>"]
    }
  ]
}
```

The `value` field is the interrupt name string. To identify what data the agent sent, look at the **last tool call in the messages** — the tool call arguments contain the structured data the agent passed to the interrupt tool.

To resume, POST to:

```
POST /threads/{thread_id}/runs/{run_id}/resume
Content-Type: application/json

{ "values": <response_value> }
```

The `<response_value>` is what the tool receives back as `response` from `interrupt()`.

### Interrupt Names (discriminator)

| Interrupt Name | Tool That Fired | UI Component |
|---|---|---|
| `ask_user_questions` | `ask_user_questions(questions, context)` | Q&A card (existing) |
| `submit_action_plan` | `submit_action_plan(plan, context)` | Action plan approval card (new) |
| `request_user_action` | `request_user_action(action, context, artifacts)` | User action task card (new) |
| `submit_lessons_learned` | `submit_lessons_learned(articles, context)` | KB article review card (new) |

---

## 2. Extracting Tool Arguments from Messages

When an interrupt fires, the agent's last message contains a tool call with the structured arguments. Parse these to populate the UI:

```json
// Last AI message contains tool_calls:
{
  "tool_calls": [
    {
      "name": "submit_action_plan",
      "args": {
        "plan": { /* ActionPlan object */ },
        "context": "AsyncRAT infection confirmed..."
      },
      "id": "call_abc123"
    }
  ]
}
```

Match `interrupt.value` to `tool_call.name` to find the corresponding arguments.

---

## 3. New Data Models (TypeScript equivalents)

These mirror the backend Pydantic models. Use them for type-safe rendering and response construction.

```typescript
// === Enums ===

type PlanStepType = "agent_action" | "automation" | "user_action";

type PlanStepStatus = "pending" | "in_progress" | "completed" | "skipped";

type KBArticleCategory =
  | "detection_tuning"
  | "coverage_gap"
  | "process_improvement"
  | "new_detection_rule"
  | "threat_intelligence"
  | "playbook_update";

// === Models ===

interface PlanStep {
  step_number: number;
  step_type: PlanStepType;
  title: string;            // imperative form, e.g. "Isolate DESKTOP-ABC123"
  description: string;      // full description of what to do
  rationale: string;        // why this step is needed
  artifacts: string[];      // file paths to related artifacts
  automation_name?: string; // for "automation" type only
  status: PlanStepStatus;
  result?: string;          // populated after step completes
}

interface ActionPlan {
  objective: string;
  classification: string;   // "DECISIVE_TRUE_POSITIVE" | "LIKELY_TRUE_POSITIVE" | etc.
  confidence: string;       // "HIGH" | "MEDIUM" | "LOW"
  steps: PlanStep[];
  is_approved: boolean;
  revision_number: number;
}

interface KBArticle {
  title: string;
  category: KBArticleCategory;
  content: string;            // markdown
  related_detections: string[];
  priority?: string;          // "critical" | "important" | "optional"
}
```

---

## 4. Component Specifications

### 4A. Action Plan Approval Card (`submit_action_plan`)

**Trigger**: Interrupt value is `"submit_action_plan"`

**Input data** (from tool call args):
- `plan: ActionPlan` — the full plan with typed steps
- `context: string` — summary of why this plan was created

**Rendering**:

```
┌─────────────────────────────────────────────────────────┐
│  ⚡ Action Plan Requires Approval          rev. 1       │
│─────────────────────────────────────────────────────────│
│  Classification: DECISIVE_TRUE_POSITIVE   Confidence: HIGH │
│                                                         │
│  Objective: Contain and eradicate AsyncRAT infection... │
│                                                         │
│  Context: AsyncRAT infection confirmed on DESKTOP-...   │
│                                                         │
│  ┌─ Steps ─────────────────────────────────────────┐    │
│  │ 1. 👤 Isolate DESKTOP-ABC123 via EDR            │    │
│  │    "Apply network isolation on DESKTOP-ABC123..." │    │
│  │    Rationale: Active C2 channel to 203.0.113.45  │    │
│  │    Artifacts: /device/abc-123/resource.json      │    │
│  │                                                   │    │
│  │ 2. 👤 Disable jdoe@example.com                   │    │
│  │    ...                                            │    │
│  │                                                   │    │
│  │ 3. 🤖 Analyze lateral movement scope via NVM     │    │
│  │    ...                                            │    │
│  │                                                   │    │
│  │ 4. 👤 Block C2 IP at perimeter firewall           │    │
│  │    ...                                            │    │
│  └───────────────────────────────────────────────────┘   │
│                                                         │
│  [✅ Approve]   [✏️ Edit]   [❌ Reject with feedback]   │
└─────────────────────────────────────────────────────────┘
```

**Step type icons**:
- `agent_action` → robot/gear icon (agent does this automatically)
- `automation` → bolt/script icon (pre-built automation runs)
- `user_action` → person icon (analyst must perform manually)

**User interactions**:

1. **Approve** — Resume with:
   ```json
   { "action": "approved" }
   ```

2. **Edit** — Allow inline editing of:
   - Step order (drag-and-drop reorder)
   - Step descriptions
   - Adding/removing steps
   - Changing step types
   Resume with the modified plan:
   ```json
   {
     "action": "approved",
     "plan": { /* modified ActionPlan */ }
   }
   ```

3. **Reject** — Show a text input for feedback. Resume with:
   ```json
   {
     "action": "rejected",
     "feedback": "Please add a step to check for lateral movement to the finance server segment."
   }
   ```

**Expandable detail**: Each step should be expandable/collapsible. Show title + type icon in collapsed state; show description, rationale, and artifacts when expanded. Artifact paths should be clickable links that navigate to the file viewer.

---

### 4B. User Action Task Card (`request_user_action`)

**Trigger**: Interrupt value is `"request_user_action"`

**Input data** (from tool call args):
- `action: string` — what the analyst needs to do
- `context: string` — why this action is needed right now
- `artifacts: string[]` — related file paths

**Rendering**:

```
┌─────────────────────────────────────────────────────────┐
│  👤 Action Required                                     │
│─────────────────────────────────────────────────────────│
│  Isolate DESKTOP-ABC123 via EDR network containment     │
│                                                         │
│  Context: Active C2 channel to 203.0.113.45 detected.   │
│  Network isolation prevents lateral movement and data   │
│  exfiltration while preserving forensic evidence.       │
│                                                         │
│  Related artifacts:                                     │
│    📎 /device/abc-123/resource.json                     │
│    📎 /device/abc-123/analysis.json                     │
│                                                         │
│  Notes (optional):                                      │
│  ┌─────────────────────────────────────────────────┐    │
│  │                                                 │    │
│  └─────────────────────────────────────────────────┘    │
│                                                         │
│  [✅ Mark Complete]         [⏭️ Skip with reason]       │
└─────────────────────────────────────────────────────────┘
```

**User interactions**:

1. **Mark Complete** — Resume with:
   ```json
   {
     "status": "completed",
     "notes": "Isolation applied via Secure Endpoint at 14:32 UTC. Confirmed no outbound traffic."
   }
   ```

2. **Skip** — Resume with:
   ```json
   {
     "status": "skipped",
     "reason": "Host already reimaged by on-call engineer before plan started."
   }
   ```

**Design notes**: This card should feel like a task assignment, not a question. Prominent action title, clear "Mark Complete" primary button. The notes field is optional but encouraged — the agent uses the analyst's notes to adjust subsequent steps.

---

### 4C. KB Article Review Card (`submit_lessons_learned`)

**Trigger**: Interrupt value is `"submit_lessons_learned"`

**Input data** (from tool call args):
- `articles: KBArticle[]` — list of proposed KB articles
- `context: string` — summary of why these articles were proposed

**Rendering**:

```
┌─────────────────────────────────────────────────────────┐
│  📚 Lessons Learned — Review KB Articles                │
│─────────────────────────────────────────────────────────│
│  Context: Investigation complete. 3 KB articles         │
│  proposed based on findings.                            │
│                                                         │
│  ┌─ Article 1 ──────────────────────────────────────┐   │
│  │ 🏷️ detection_tuning  ⚡ important                │   │
│  │                                                   │   │
│  │ Tune 'Internal Port Scanner' detection for IT...  │   │
│  │                                                   │   │
│  │ [rendered markdown content]                       │   │
│  │                                                   │   │
│  │ Related: /detection/finding-001/resource.json     │   │
│  │          /detection/finding-002/resource.json     │   │
│  │                                                   │   │
│  │ [✏️ Edit]  [🗑️ Remove]                            │   │
│  └───────────────────────────────────────────────────┘   │
│                                                         │
│  ┌─ Article 2 ──────────────────────────────────────┐   │
│  │ 🏷️ coverage_gap  ⚡ important                    │   │
│  │ ...                                               │   │
│  └───────────────────────────────────────────────────┘   │
│                                                         │
│  [+ Add Article]                                        │
│                                                         │
│  [✅ Approve All]              [❌ Reject with feedback] │
└─────────────────────────────────────────────────────────┘
```

**Category badge colors** (suggested):
| Category | Color | Label |
|---|---|---|
| `detection_tuning` | blue | Detection Tuning |
| `coverage_gap` | orange | Coverage Gap |
| `process_improvement` | purple | Process Improvement |
| `new_detection_rule` | green | New Detection Rule |
| `threat_intelligence` | red | Threat Intelligence |
| `playbook_update` | teal | Playbook Update |

**Priority badges**: `critical` = red, `important` = yellow, `optional` = gray

**User interactions**:

1. **Approve All** — Resume with:
   ```json
   {
     "action": "approved",
     "articles": [ /* original or edited articles */ ]
   }
   ```

2. **Edit individual article** — Open inline markdown editor for `content`, text fields for `title`, dropdown for `category` and `priority`. Include edits in the response:
   ```json
   {
     "action": "approved",
     "articles": [ /* articles with edits applied */ ]
   }
   ```

3. **Remove article** — Remove from the list before approval.

4. **Add article** — Show empty article form with category dropdown and markdown editor. Append to list.

5. **Reject** — Resume with:
   ```json
   {
     "action": "rejected",
     "feedback": "Missing a KB article about the phishing vector. Please add one."
   }
   ```

**Markdown rendering**: The `content` field is markdown. Render it with the same markdown renderer used for agent messages (bold, backticks, bullet points).

---

### 4D. Updated Q&A Card (`ask_user_questions`) — Existing, minor update

No structural changes needed. This card already exists. Ensure it still works with the same resume format:

```json
{
  "answers": "Free-text response from the analyst"
}
```

Or dict form:
```json
{
  "q1": "Answer to question 1",
  "q2": "Answer to question 2"
}
```

---

## 5. Action Plan Progress Tracker (Non-Interrupt)

While the agent is executing an approved action plan (Phase 4), the plan state updates are written to `/action_plan.json` after each step. The UI should display a live progress view.

**Data source**: Poll or stream the thread state. The `action_plan` field on `HeliosState` (or read `/action_plan.json` from the backend store) contains the current plan with step statuses.

**Rendering** (sidebar or panel):

```
┌─────────────────────────────────────────────────────┐
│  Action Plan Progress    [3/6 steps complete]       │
│─────────────────────────────────────────────────────│
│  ✅ 1. Isolate DESKTOP-ABC123          (user_action) │
│  ✅ 2. Disable jdoe@example.com        (user_action) │
│  ✅ 3. Analyze lateral movement scope  (agent_action) │
│  ⏳ 4. Block C2 IP at firewall         (user_action) │  ← current
│  ⬜ 5. Reimage DESKTOP-ABC123          (user_action) │
│  ⬜ 6. Reset password for jdoe         (user_action) │
└─────────────────────────────────────────────────────┘
```

**Status icons**:
| Status | Icon |
|---|---|
| `pending` | ⬜ empty checkbox / gray circle |
| `in_progress` | ⏳ spinner / blue circle |
| `completed` | ✅ green check |
| `skipped` | ⏭️ skip icon / gray strikethrough |

Clicking a completed step should expand to show its `result` text.

---

## 6. Investigation Phase Indicator

The agent now follows a 5-phase workflow. Display the current phase as a breadcrumb or progress bar:

```
[Phase 1: Triage] → [Phase 2: Branch] → [Phase 3: Plan] → [Phase 4: Execute] → [Phase 5: Lessons]
      ✅                  ✅                 ⏳                  ⬜                   ⬜
```

**How to determine current phase** (heuristic from state):
1. **Phase 1** — Active from start until `summary.json` is written (classification exists in state)
2. **Phase 2** — Momentary branching; manifests as either `ask_user_questions` interrupt (low confidence) or immediate transition
3. **Phase 3** — Active when `submit_action_plan` interrupt fires or after classification is TP and before plan is approved
4. **Phase 4** — Active when `action_plan.is_approved == true` and steps are being executed (`request_user_action` interrupts)
5. **Phase 5** — Active when `submit_lessons_learned` interrupt fires

For FP cases, phases 3 and 4 are skipped (show as "N/A" or hidden).

---

## 7. State Fields for UI Consumption

Two new optional fields on `HeliosState` (returned by `GET /threads/{thread_id}/state`):

```typescript
interface HeliosState {
  // ... existing fields ...

  /** Present after action plan is submitted/approved. Updated after each step. */
  action_plan?: ActionPlan;

  /** Present after lessons learned are approved and persisted. */
  lessons_learned?: KBArticle[];
}
```

These fields are `null` until the corresponding write tool persists them. Use their presence/absence to drive conditional rendering:

- `action_plan` exists → show progress tracker
- `action_plan.is_approved === true` → plan was approved, in execution
- `lessons_learned` exists → investigation is complete

---

## 8. Interrupt Routing Logic

When the UI detects an interrupt, route to the correct component:

```typescript
function getInterruptComponent(interruptValue: string, toolCallArgs: any) {
  switch (interruptValue) {
    case "ask_user_questions":
      return <QACard
        questions={toolCallArgs.questions}
        context={toolCallArgs.context}
      />;

    case "submit_action_plan":
      return <ActionPlanApprovalCard
        plan={toolCallArgs.plan}
        context={toolCallArgs.context}
      />;

    case "request_user_action":
      return <UserActionCard
        action={toolCallArgs.action}
        context={toolCallArgs.context}
        artifacts={toolCallArgs.artifacts}
      />;

    case "submit_lessons_learned":
      return <LessonsLearnedCard
        articles={toolCallArgs.articles}
        context={toolCallArgs.context}
      />;

    default:
      return <GenericInterruptCard value={interruptValue} />;
  }
}
```

---

## 9. Implementation Checklist

### New Components
- [ ] `ActionPlanApprovalCard` — Renders plan with expandable steps, approve/edit/reject
- [ ] `PlanStepEditor` — Inline editor for individual steps (reorder, edit, add, remove)
- [ ] `UserActionCard` — Task assignment card with mark-complete/skip
- [ ] `LessonsLearnedCard` — KB article list with inline markdown editor, add/remove
- [ ] `KBArticleEditor` — Single article edit form (title, category dropdown, priority, markdown content)
- [ ] `ActionPlanProgress` — Sidebar/panel showing live step completion status
- [ ] `InvestigationPhaseIndicator` — Breadcrumb/progress bar for 5-phase workflow

### Modified Components
- [ ] Interrupt handler — Add routing logic for 3 new interrupt types (see Section 8)
- [ ] Thread state display — Surface `action_plan` and `lessons_learned` fields
- [ ] Artifact links — Make file paths in all new cards clickable (navigate to file viewer)

### Type Definitions
- [ ] Add TypeScript interfaces for `ActionPlan`, `PlanStep`, `PlanStepType`, `PlanStepStatus`, `KBArticle`, `KBArticleCategory` (see Section 3)

### Resume Payloads
- [ ] `submit_action_plan` resume: `{ action, plan?, feedback? }`
- [ ] `request_user_action` resume: `{ status, notes?, reason? }`
- [ ] `submit_lessons_learned` resume: `{ action, articles?, feedback? }`
- [ ] Existing `ask_user_questions` resume: unchanged

---

## 10. Testing Scenarios

### Scenario A: High-Confidence TP (full path)
1. Agent triages → `write_summary()` fires → classification appears in state
2. Agent builds plan → `submit_action_plan` interrupt → **Action Plan Approval Card** renders
3. User approves → agent starts execution → **Action Plan Progress** tracker appears
4. Agent hits user_action step → `request_user_action` interrupt → **User Action Card** renders
5. User marks complete → agent continues → progress tracker updates
6. Repeat steps 4-5 for each user_action step
7. Agent drafts KB articles → `submit_lessons_learned` interrupt → **KB Article Review Card** renders
8. User approves → investigation complete

### Scenario B: High-Confidence FP (short path)
1. Agent triages → `write_summary()` fires → classification is FP
2. Agent skips plan → goes directly to lessons learned
3. `submit_lessons_learned` interrupt → **KB Article Review Card** renders
4. User approves → investigation complete

### Scenario C: Low Confidence (Q&A loop)
1. Agent triages → `write_summary()` fires → classification is borderline
2. `ask_user_questions` interrupt → **Q&A Card** renders (existing)
3. User answers → agent re-classifies → may loop back to Q&A or proceed to A/B

### Scenario D: Plan Rejection
1. `submit_action_plan` interrupt → user clicks **Reject**
2. Rejection feedback sent → agent re-plans → new `submit_action_plan` interrupt
3. Updated plan renders with incremented `revision_number`

### Scenario E: Plan Edit
1. `submit_action_plan` interrupt → user clicks **Edit**
2. User reorders steps, removes one, adds a new one
3. Modified plan sent as approval → agent executes modified version
