# Thiết kế: viewer thành nơi review tài liệu AI sinh ra

Ngày: 28/11/2026. Nhánh: `feat/markdown-file-viewer`. Bản thử đã duyệt bố cục: `topik/docs/research/2026-11-28-review-viewer-spike/`.

## Vì sao

Người dùng review tài liệu MD có sơ đồ Mermaid do AI viết. Hiện phải đọc sơ đồ trong viewer rồi chuyển sang file MD tìm đoạn JSON của bước tương ứng để đối chiếu. Mục tiêu: xem sơ đồ, dữ liệu từng bước và chữ của tài liệu ở cùng một chỗ.

## Mục tiêu

- Sơ đồ luôn chiếm khung lớn bên phải, giữ phóng to, kéo như hiện tại.
- Panel trái: cây sơ đồ theo mã S ở trên; bên dưới là công tắc **Bước | Tài liệu | Code**.
- Bấm số bước trên sơ đồ (vòng số `autonumber`, node flowchart có nhãn `3. …`) thì panel hiện dữ liệu của bước đó.
- Giữ copy ảnh, tải PNG, tải SVG.

## Không làm

- Sửa sơ đồ hay tài liệu trên trang. Bình luận. Gọi API thật lấy payload.
- Các tính năng gửi sơ đồ ra dịch vụ ngoài: Kroki, mermaid.ink (link PNG/SVG, Copy Markdown), Gist. Tài liệu review là riêng tư.

## Phương án đã cân nhắc

| Phương án                                                              | Đánh đổi                                                         | Chọn                                  |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------- |
| A. Hiển thị trọn tài liệu, sơ đồ nằm trong dòng chữ                    | Sơ đồ nhỏ, vẫn cuộn lên xuống để đối chiếu                       | Không (người dùng thử, thấy không ổn) |
| B. Giữ bố cục viewer, panel trái đổi giữa dữ liệu bước và chữ tài liệu | Bấm vào sơ đồ tuần tự phải tự gắn sự kiện vào SVG                | **Có**                                |
| C. Dữ liệu bước ở file JSON riêng                                      | AI phải giữ hai file khớp nhau, tài liệu trên GitHub mất dữ liệu | Không                                 |

## Quy ước trong file MD (skill `personal-design-review` ghi lại)

- Mọi tiêu đề có sơ đồ mang mã S: `## S1 — …`, `### S5.1 — …`. Mã quyết định vị trí trong cây.
- Dữ liệu một bước: khối ngay dưới sơ đồ chứa bước đó.

  ```html
  <details id="S1-2">
    <summary>S1 › 2 — GET /v1/admin/questions</summary>

    …markdown: request, response, ràng buộc, lỗi…
  </details>
  ```

  `S1.2` là sơ đồ phóng to bước 2; `S1-2` (hiển thị `S1 › 2`) là dữ liệu của bước 2. Trên GitHub khối này là một mục thu gọn.

## Cách làm (quyết định của người làm, ghi lại để người dùng soát)

- Tách tài liệu: mở rộng `markdownBlocks.ts` để mỗi khối có `sid` (mã S của tiêu đề; tiêu đề không mã thì lấy mã S của tiêu đề cấp trên gần nhất) và đọc các khối `<details id>` thành bản đồ `id → { title, body }`. Cây dựng từ `sid`: cha là mã bỏ đoạn cuối gần nhất có trong tài liệu; khối có tiêu đề không mã nằm dưới tiêu đề S của nó.
- Hiển thị MD: thêm `marked` và `dompurify` (đã có sẵn trong cây phụ thuộc của mermaid), lọc HTML bằng DOMPurify vì file có thể không do người dùng viết.
- Bấm bước: `View.svelte` thêm prop `onRender(svg)`; trang `/edit` gắn sự kiện vào `text.sequenceNumber` và `g.node` có nhãn bắt đầu bằng `số.`. Bước có dữ liệu được tô màu.
- Thẻ Actions bỏ, thay bằng ba nút nhỏ trên khung sơ đồ: Copy ảnh, PNG, SVG (cỡ tự động). Menu chuột phải bỏ mục Copy Markdown (mermaid.ink).
- Tab Tài liệu: khối mermaid thay bằng nút "Xem sơ đồ Sx"; tự cuộn tới mục của sơ đồ đang chọn.

## Còn để người làm tự quyết

Kiểu dáng chi tiết, tên test id, cách sắp xếp code trong component.
