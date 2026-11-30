---
name: personal-design-review
description: Use when the user wants to understand, discuss or review how an existing or proposed design works (architecture, data flow, feature behavior, integration between components) through Markdown and Mermaid diagrams, e.g. "giải thích luồng", "vẽ sơ đồ", "review thiết kế", "tính năng này đang chạy thế nào", "vẽ sơ đồ review các luồng trong PR này". Use it for diagrams that explain what a PR or branch changes; for finding defects line by line in a PR use evidence-based-pr-review. Not for designing a new feature from scratch (brainstorming), or team-facing published documentation (engineering-docs).
---

# Personal Design Review

Help the user understand a design, review its tradeoffs and guide AI development. Mermaid diagrams carry the explanation; prose supports them. Write in the user's language (Vietnamese by default; change this default to your own language); keep exact API, class, table and field names where they help locate code.

Requires the [mermaid-markdown-link](../mermaid-markdown-link/SKILL.md) skill and its `mermaid-md-viewer` command, which this skill uses to render and check diagrams. Its color rules assume diagrams are read on a dark background.

## Scope and destination

- Output is collaboration material between the user and the AI, not team documentation. Do not publish it or copy it into team docs without explicit authorization.
- Destination, in order:
  1. The repository's own convention for review documents (CLAUDE.md, AGENTS.md or project docs). Follow its path, naming, header and commit rules.
  2. An existing document on the same topic: update it instead of creating a duplicate, unless the convention says review files are snapshots.
  3. Otherwise ask the user, proposing a private Git-ignored location such as `.idea/<topic>/architecture.md`, and confirm with `git check-ignore` that Git really ignores it. Do not change tracked ignore rules as a side effect.
- At the top, state which branch/commit and date the document was checked against, how it was checked (code read, tests run, app opened) and what was not checked, then a short answer to the design question.

## Establish the question

- Identify the audience and the design question before drawing. For a broad request, infer them instead of asking: for a PR or branch, take the goal from its description, linked issue or ticket and commit messages, the scope from its diff against the base, and default to "Which flows does this change, and does the change meet its goal?". State in one line what you inferred. Ask only when there is no description or it contradicts the diff.
- Separate implemented behavior, proposals, assumptions and open decisions. Check the code before calling something "not implemented"; docs may lag behind code.
- Reuse known context; read code narrowly to resolve uncertainty, not as a repository audit.
- Explain every new term or self-invented name the first time it appears, and pick names close to their meaning.

## Request mode

- **Explain or discuss, no file change requested:** answer in chat, read-only. Use existing diagrams if there are any; otherwise draw a small diagram inline and offer to save it as a document. Mermaid in chat may show as code rather than a picture, so if the user needs to see it rendered, save it to a file and open it with [mermaid-markdown-link](../mermaid-markdown-link/SKILL.md).
- **Create or update a document:** follow the workflow below. If the request includes a review, put the review outcome in that document.
- **Walk through problems or bugs:** describe the current behavior first, then the problem, and only then options. Do not ask the user to pick a solution before they have seen the current state.

## Reading order and diagram hierarchy

Build one connected explanation in this order:

1. **Overall picture:** goal, boundaries, main responsibilities.
2. **Happy path:** one concrete example from input to result, before failures or recovery.
3. **Focused details:** one named question and one abstraction level per diagram.
4. **Exceptions and tradeoffs:** departures from the happy path, design decisions, remaining uncertainty.

These are reading roles, not required figures. One end-to-end sequence can serve as both overview and happy path. Add an expansion only when it answers a concrete question about a parent step.

Naming: the overview is `S0` and its steps are numbered 1, 2, 3… (sequence diagrams use `autonumber`; flowchart nodes start their label with the number, e.g. `3. Chuẩn bị yêu cầu`). A detail diagram of step 3 is `S0.3`; a deeper one of its step 2 is `S0.3.2`. Every heading that holds a diagram starts with its id (`## S1 — …`, `### S5.1 — …`), including data and lifecycle sections; the viewer builds its diagram tree from these ids. Keep diagram headings plain text (no backticks or bold) because the viewer's tree renders them literally. Each detail diagram opens with its parent mapping, e.g. "S0.3 phóng to bước 3 — chuẩn bị yêu cầu — của S0". That step must exist in its parent. Keep names and interfaces consistent across diagrams. New top-level capabilities or cross-boundary interactions belong in the overview; internal helpers can stay in their expansion.

When the subject spans several flows (typical for a PR or branch):

- Start with `S0`: the container overview (see "Choosing the diagram type") followed by an index table of each flow touched, what changes in it, and its weight (new, modified, lightly touched).
- Give each main flow its own overview, `S1`, `S2`…, colored as new/changed/reused against the stated base; details follow the same numbering (`S2.4`). Lightly touched flows can stay as a table row.
- Draw detail diagrams only for steps with significant change; list the other expandable steps and let the user pick which to draw next.
- Give the review outcome per flow.

Name actors by their role in the system (learner, admin, API, worker, payment provider), not by the people who happen to fill them.

Do not mix layers in one picture. Client interaction, server orchestration, background jobs, persistence and recovery are separate views connected by parent mappings. For a client-facing overview (web, mobile, another service), show one end-to-end sequence of the actors, calls, returned identifiers and completion states that client needs; put server internals and exceptions in expansions.

## Choosing the diagram type

Before each diagram, write the one question it answers, then pick the type from this table. The word "flow" or "luồng" does not mean flowchart: most processing flows are several parties calling each other in order, which is a sequence diagram.

| Question the reader needs answered                                                                | Type                        | Signals                                                                      |
| ------------------------------------------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------- |
| Who calls whom, in what order, what do they wait for and get back?                                | `sequenceDiagram`           | 2+ parties, order matters, request/response, queue, callback, webhook        |
| Which states does one object go through, and what event moves it?                                 | `stateDiagram-v2`           | a `status` column, transitions like draft → published, retry, cancel, expiry |
| What data exists, what owns what, which keys link it?                                             | `erDiagram`                 | tables, columns or relations added or changed                                |
| Inside one step, how does the logic branch?                                                       | `flowchart`                 | one party, several if/else conditions, validation                            |
| Which blocks make up the system, where do they run, how are they wired? (C4 container diagram)    | `flowchart` with `subgraph` | web, API, worker, DB, external services; order not the point                 |
| Inside one block, which modules or services exist and how do they connect? (C4 component diagram) | `flowchart` with `subgraph` | zooming into one API, worker or service                                      |
| What happens before what, in calendar time?                                                       | `timeline` or `gantt`       | milestones, phases, deadlines                                                |
| How do several cases or options compare?                                                          | a table, no diagram         | rows sharing the same attributes                                             |

For architecture or a PR/branch, zoom like the C4 model:

1. **Container overview (`S0`):** one `flowchart` whose `subgraph`s are real runtime boundaries (client device, backend, storage, external systems) and whose nodes are things that run or store separately (app, API, worker, queue, DB, external contract or service). Number the nodes, label edges with the data or calls that cross them (not their order), and color nodes new/changed/reused. This answers at a glance which parts change and whether a new job, queue or store appears. For a PR touching several flows, the index table of flows sits right under this map.
2. **Component zoom (`S0.n`):** for each new or changed container, a `flowchart` of its internal modules, services or handlers, colored the same way, showing what was added or changed inside. Draw at least the container with the largest change; list the other new or changed containers and let the user pick which to zoom next.
3. **Behavior inside the zoom:** a `sequenceDiagram` for the path through that container, plus a `stateDiagram-v2` if it owns a status lifecycle.

Do not use Mermaid's `C4Container`/`C4Component` syntax; it is experimental and lays out poorly. Plain `flowchart` with `subgraph` reads better.

Self-checks before keeping a diagram:

- A flowchart needs a reason. If its edges are labeled with calls between 3+ parties, redraw it as a sequence diagram; if its nodes are really states, redraw it as a state diagram.
- A complex flow usually needs several types. For example, a PR adding payments: a sequence diagram for who calls whom, a state diagram for `payment.status`, an ER diagram for new tables, and a flowchart only for the branching validation step.

## Information density and notation

- Few meaningful blocks, short labels (an API keeps its exact `METHOD /full/path`, one per edge — if that crowds `S0`, label the capability and list endpoints in `S0.n`), explanation in prose outside the picture. Split when labels must shrink, arrows tangle or the reader must switch abstraction levels.
- Label concrete calls, reads, writes, ownership and dependencies. Distinguish foreign keys from logical relationships. State flow inputs and outcomes, and different completion guarantees (sync vs queued, at-least-once, etc.).
- Sequence diagrams of about 6+ steps are split into named phases with notes:
  - **Phase opening:** a `Note over` all participants at the start, giving the phase name and its preconditions (auth, permission scope, required input).
  - **Phase outcome:** a `Note over` all participants at the end, saying what is now true and, for intermediate phases, what is not true yet (e.g. "Requests created, on-chain allowance has not changed yet").
  - **Local obligation:** a note on one participant for work no arrow shows (persist an idempotency key, validate locally, wait). Use `Note left of` / `Note right of` so it does not sit across the lifeline.
  - Two lines at most per note; never restate what an arrow already says. Mark phases with notes, not `rect`, which is reserved for new/changed marking.
- **Step data:** request inputs, response shape, limits and error codes belong to a step, not to the diagram's labels. Put them right under the diagram, one block per step the reviewer must check (API calls, writes, queue messages). Keep each block light and scannable for the viewer's narrow Step pane, using `####` sections in the order Query, Body, Response, Notes, Errors (omit any that do not apply):

  ````text
  <details id="S2-5"><summary>S2 › 5 — GET /v1/admin/questions/:id/usage</summary>

  #### Response (`200 OK`, minh họa)

  ```json
  [
    {
      "examId": "e4...",
      "examTitle": "Đề 04",
      "examStatus": "published",
      "sectionId": "s2...",
      "skill": "reading",
      "number": 19
    }
  ]
  ```

  #### Notes

  - `number`: số thứ tự của câu trong đề, không phải trong phần thi.

  #### Errors

  - `404 question_not_found` — không tìm thấy câu theo `id`
  </details>
  ````

  - **Path params** are not listed: they are already in the URL of the summary.
  - **Query:** one field per bullet (`- \`field\` (\`type\`) — short description`), never a comma-separated sentence.
  - **Body** and **Response:** only a concrete ```json example with real field names and realistic values from code (marked illustrative, e.g. `#### Body (minh họa)`), so the shape is visible at a glance. Never list or explain fields under the example.
  - **Notes** _(optional)_: short bullets for what the example cannot show: a field whose name or value is not self-explanatory (`- \`field\`: meaning`), and non-obvious behavior (sort order, computed field, side effects).
  - **Errors:** last section, one bullet per error (`- \`status code\` — condition`).
  - **One data block per API:** declare each endpoint's full payload once, at its primary step. Elsewhere write the exact `METHOD /full/path` (or `METHOD /base + /suffix`) so the viewer links to it automatically — never duplicate or write stub `<details>` blocks.
  - `S1-2` is the data of step 2 of `S1`; `S1.2` is the diagram zooming into that step. Clicking step 2 of `S1` in the viewer shows this block next to the diagram.

- Colors and theme: follow the dark-background rules in [mermaid-markdown-link](../mermaid-markdown-link/SKILL.md). Never add `%%{init: ...}%%`, `themeCSS` or theme frontmatter.
- For change deltas (PR, branch, proposal), state the comparison base and mark new, changed and reused parts; a new column does not make an existing table new. The marking depends on the diagram type:
  - `flowchart`, `stateDiagram-v2`, `erDiagram`: use exactly these classes (`A:::new` or `class A new`):

    ```text
    classDef new fill:#1b5e20,stroke:#81c784,color:#ffffff
    classDef changed fill:#7a4f01,stroke:#ffb74d,color:#ffffff
    classDef reused fill:#37474f,stroke:#b0bec5,color:#ffffff
    ```

  - `sequenceDiagram` does not support `classDef`. Wrap new steps in `rect rgb(27, 94, 32)` and changed steps in `rect rgb(122, 79, 1)`, each with a `Note` saying "mới" or "sửa"; leave reused steps unwrapped.

## Design review outcome

Assess the relevant behavior against the agreed goal, acceptance criteria and constraints. Return:

- **Conclusion:** answer the original question; say whether the design satisfies it.
- **Basis:** the diagram step and source evidence (file:line, commit) behind the conclusion; separate confirmed problems from assumptions or unverified behavior.
- **Next action:** a concrete change, a tradeoff the user must decide, or why the current design is fine. Do not manufacture findings. A choice with consequences that no agreed document settles (a limit, a hidden case, a default) is the user's to decide: list it as an open decision with its alternative.

Keep the analysis scoped to the question. A readable diagram that renders does not prove the design meets its requirements.

## Workflow for documents

1. **Scope:** audience, question, acceptance criteria, destination (see above). Ask only for material information that is missing.
2. **Read:** existing document structure and relevant flows; source code for gaps or contradictions.
3. **Draft:** overview and parent mappings first, then details. Add detail sections only when they help navigation; no automatic archives or extra documents. Every time you write or change diagrams, run `mermaid-md-viewer check <file.md>` right away and fix each block it reports, then run it again, until it prints `N/N diagrams OK` and exits 0. It parses every block with the viewer's Mermaid version; a document is never handed over with a block that fails.
4. **Verify:** confirm `mermaid-md-viewer check <file.md>` exits 0 (syntax is settled in Draft). Then open the file with [mermaid-markdown-link](../mermaid-markdown-link/SKILL.md) for what parsing cannot show: select each new or changed block and look at its layout. Switching blocks takes a second or two to redraw, and `PanZoom error` / `SVGMatrix` messages in the console are viewer noise. Re-run the diagram-type self-checks on each diagram. Check that no node sits orphaned inside a subgraph and no edge crosses behind a node or clips its label (in a `flowchart LR`, adding `direction TB` inside a subgraph stacks its nodes vertically so outgoing edges leave cleanly). Click the step numbers that have data (highlighted) and check each opens its block. Also check the overview, the happy path and any materially changed layout for readability. Fix concrete problems; re-check only what changed.
5. **Deliver:** read back the saved file; leave the viewer open for the user; report the path, the viewer URL, what changed and which checks actually ran.

Keep effort proportional: for a bounded rewrite with known sources, read only the files the diagrams depend on and verify each diagram once after its last change. If scope grows (new subsystems, conflicting sources), tell the user what and why before expanding.
