# Review viewer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Biến `/edit` thành nơi review tài liệu MD: cây sơ đồ, panel Bước | Tài liệu | Code, bấm số bước để xem dữ liệu, giữ copy/xuất ảnh.

**Architecture:** Hàm thuần trong `src/lib/util/reviewDoc.ts` tách tài liệu thành khối, cây và dữ liệu bước; `markdownFile.svelte.ts` giữ kết quả. Panel trái dựng lại trong `MarkdownFilePanel.svelte`; `View.svelte` báo SVG vừa vẽ qua `onRender` để trang gắn sự kiện bấm bước.

**Tech Stack:** SvelteKit 2, Svelte 5 runes, Tailwind 4, mermaid 12.3, marked 16, dompurify 3, vitest, Playwright.

**Spec:** [2026-11-28-review-viewer-design.md](2026-11-28-review-viewer-design.md)

## Global Constraints

- Mã S: `/^(S\d+(?:\.\d+)*)\b/` trên chữ tiêu đề. Dữ liệu bước: `<details id="S1-2"><summary>…</summary> … </details>`.
- Không gửi sơ đồ ra dịch vụ ngoài: bỏ Kroki, mermaid.ink, Gist, Copy Markdown.
- HTML từ MD luôn qua DOMPurify.
- `docs/` là build output, không sửa tay.

## Review Focus

- Tài liệu không có mã S nào (tài liệu cũ, tài liệu thường): cây phẳng như danh sách cũ, không lỗi. → test Task 1.
- `<details>` nằm trong khối code (ví dụ minh hoạ quy ước): không được tính là dữ liệu bước. → test Task 1.
- Bấm Reload sau khi file đổi: giữ sơ đồ đang chọn, dữ liệu bước cập nhật. → dùng lại `keepSelection` sẵn có.
- Sơ đồ lỗi cú pháp: tab Code hiện lỗi như cũ. → e2e sẵn có `shows the syntax error`.
- Kéo sơ đồ bằng chuột (svg-pan-zoom) không bị hiểu là bấm bước khi thả chuột: chấp nhận, kiểm tay.

---

### Task 1: Tách tài liệu (`reviewDoc.ts`)

**Files:** Create `src/lib/util/reviewDoc.ts`, `src/lib/util/reviewDoc.test.ts`. Modify `src/lib/util/markdownBlocks.ts` (thêm `sid`, `headingLevel` cho khối; bỏ qua `<details>` trong fence).

**Interfaces — Produces:**

- `MermaidBlock` thêm `sid?: string` (mã của tiêu đề gần nhất; nếu tiêu đề đó không có mã thì mã của tiêu đề cấp cao hơn gần nhất có mã).
- `interface StepDetail { id: string; title: string; body: string }` và `extractStepDetails(markdown: string): Record<string, StepDetail>` (bỏ qua nội dung trong code fence).
- `interface TreeNode { index: number; children: TreeNode[] }` và `buildBlockTree(blocks: MermaidBlock[]): TreeNode[]`: cha của khối là khối gần nhất có `sid` bằng mã bỏ bớt đoạn cuối; khối có tiêu đề không mã mà `sid` kế thừa được thì là con của khối có đúng `sid` đó, nếu không có khối đó thì là gốc.
- `stepKey(sid: string, step: string): string` → `"S1-2"`.

- [ ] Test: `extracts sid from heading` (`## S1 — X` → `S1`, `### S1.7. Y` → `S1.7`, `## Kết luận` → undefined).
- [ ] Test: `inherits sid from parent heading` (`## S5. Dữ liệu` rồi `### Bảng` rồi khối → `sid: 'S5'`).
- [ ] Test: `builds tree by sid` (S0, S1, S0.5, S1.7.5 với S1.7 vắng → S0.5 con S0, S1.7.5 con S1).
- [ ] Test: `extracts step details` (title là chữ summary, body là markdown bên trong, không gồm `</details>`).
- [ ] Test: `ignores details inside code fences`.
- [ ] Chạy `pnpm vitest run src/lib/util/reviewDoc.test.ts src/lib/util/markdownBlocks.test.ts` → FAIL, viết code, → PASS.
- [ ] Commit `feat: parse step details and diagram tree from markdown`.

### Task 2: Panel trái (cây + Bước | Tài liệu | Code)

**Files:** Modify `src/lib/util/markdownFile.svelte.ts` (giữ `text`, `steps`, `tree`, `selectedStep`, hàm `selectStep(key | undefined)`, `panelTab`), `src/lib/components/MarkdownFilePanel.svelte`; Create `src/lib/components/BlockTree.svelte`, `src/lib/components/MarkdownDoc.svelte`; Modify `src/lib/constants.ts` (TID mới: `markdownTabStep`, `markdownTabDoc`, `markdownTabCode`, `markdownStepDetail`, `markdownDocGoto`); `package.json` thêm `marked`, `dompurify`.

**Interfaces — Consumes:** Task 1. **Produces:** `markdownFile.steps`, `markdownFile.selectedStep`, `selectStep(key?: string)`, `setPanelTab(tab: 'step' | 'doc' | 'code')`.

- [ ] `pnpm add marked@16.4.2 dompurify@3.4.17`.
- [ ] Cây: dòng có ▾/▸ khi có con, thụt lề theo độ sâu, bấm tên → `selectBlock`. Giữ `data-testid={TID.markdownBlockItem}` và chữ `n. heading` để e2e cũ còn đúng.
- [ ] Tab Code: `<pre data-testid={TID.markdownBlockCode}>` + khối lỗi như cũ; tự chuyển sang Code khi khối đang chọn lỗi.
- [ ] Tab Bước: tiêu đề + body bước đang chọn (marked + DOMPurify), nút "Phóng to → S1.2" khi có khối `sid` đó; chưa chọn bước thì gợi ý bấm số.
- [ ] Tab Tài liệu: render toàn file, khối mermaid thành nút `Xem sơ đồ Sx`, cuộn tới tiêu đề của khối đang chọn.
- [ ] Sửa e2e `tests/markdownViewer.spec.ts`: test cũ bấm tab Code trước khi đọc `blockCode`.
- [ ] Commit `feat: diagram tree and step/doc/code panel in the markdown viewer`.

### Task 3: Bấm số bước trên sơ đồ

**Files:** Modify `src/lib/components/View.svelte` (prop `onRender?: (svg: SVGSVGElement) => void` gọi sau `renderAndPlaceDiagram`), `src/routes/(app)/edit/+page.svelte`; Create `src/lib/util/stepLinks.ts` (`bindStepLinks(svg, sid, hasData: (step) => boolean, onStep: (step) => void): void`); CSS tô bước có dữ liệu trong `src/app.css`.

- [ ] `bindStepLinks`: `text.sequenceNumber` → bước = chữ số; `g.node` có chữ bắt đầu `/^(\d+)\./` → bước đó. Thêm class `step-link`, `step-has-data`; bấm → `onStep`, gắn class `step-selected`.
- [ ] Trang: `onRender` → `bindStepLinks(svg, selectedBlock.sid, key => key in steps || có khối sid.key, step => selectStep(stepKey(sid, step)); setPanelTab('step'))`.
- [ ] E2E: `opens step data when a step number is clicked` (file có `## S1`, sequence `autonumber` 2 bước, `<details id="S1-2">` chứa `payload-marker` → bấm `text.sequenceNumber` "2" → `markdownStepDetail` chứa `payload-marker`).
- [ ] Commit `feat: click a step number in a diagram to see its data`.

### Task 4: Gọn Actions

**Files:** Modify `src/routes/(app)/edit/+page.svelte` (bỏ `<Actions />`, thêm 3 nút Copy ảnh / PNG / SVG cạnh `PanZoomToolbar`), `src/lib/components/DiagramContextMenu.svelte` (bỏ Copy Markdown); xoá `Actions.svelte` nếu không còn nơi dùng.

- [ ] `rg "Actions.svelte|copyMarkdown"` để tìm nơi dùng còn lại; sửa test liên quan.
- [ ] Commit `refactor: replace the actions card with copy/PNG/SVG buttons`.

### Task 5: Skill và README

**Files:** `skills/personal-design-review/SKILL.md` (quy ước mã S trên mọi tiêu đề có sơ đồ, khối `<details id="Sx-n">`), `skills/mermaid-markdown-link/SKILL.md` nếu nói về bố cục viewer, `README.md`, `CLAUDE.md` (mục Markdown viewer).

- [ ] Commit `docs: step data convention for review documents`.

### Task 6: Kiểm tra

- [ ] `pnpm lint`, `pnpm check`, `pnpm vitest run --dir src`, `pnpm test:e2e --workers=1` → sạch.
- [ ] `pnpm build`, mở `mermaid-md-viewer` với tài liệu thử `topik/docs/research/2026-11-28-review-viewer-spike/doc.md` và tài liệu 22/11; bấm bước, đổi tab, copy ảnh, PNG.
