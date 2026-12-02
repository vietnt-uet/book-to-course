---
name: book-to-course
description: Biến một cuốn sách (PDF/EPUB/TXT/MD) thành khóa học HTML trực quan, có tương tác, may đo theo learner/profile.md. Dùng khi người dùng đưa file sách và muốn tạo khóa học, hoặc chạy lại một trạm của pipeline.
---

# book-to-course: điều phối pipeline

Đọc `docs/ARCHITECTURE.md` để hiểu toàn cảnh. Skill này điều phối 8 trạm; mỗi trạm ghi checkpoint.

## Đầu vào
- `$ARGUMENTS`: đường dẫn sách, tùy chọn `--from <stage>` (ingest|analyze|synthesize|curriculum|lessons|review|build).
- `learner/profile.md`: bắt buộc. Nếu chưa có, chạy skill `learner-profile` trước.

## Quy ước
- `slug` = tên file sách dạng kebab-case, không dấu.
- Thư mục làm việc: `work/<slug>/`. Đầu ra: `courses/<slug>/`.
- Trạng thái: `work/<slug>/state.json` dạng `{"stages": {"ingest": "done", ...}}`. Bỏ qua trạm đã `done` trừ khi có `--from`.
- Mọi JSON phải hợp lệ theo `schemas/*.schema.json`; chạy `python scripts/validate.py <file>` sau mỗi trạm.

## Các trạm
1. **ingest**: `python scripts/ingest.py <book> work/<slug>` → `chapters/NN.md`, `meta.json`.
2. **analyze**: với mỗi chương, gọi subagent `book-analyst` (song song, tối đa 5 cùng lúc) → `analysis/NN.json`.
3. **synthesize**: gọi `book-analyst` ở chế độ tổng hợp → `concept-graph.json`, `big-ideas.md`.
4. **curriculum**: gọi `curriculum-designer` → `curriculum.json` (thứ tự tô-pô theo `prerequisite`).
5. **lessons**: với mỗi module, gọi `lesson-builder` (song song) → `lessons/MM.json`.
6. **review**: gọi `quality-reviewer` cho mỗi bài; bài bị trả về được sửa bởi `lesson-builder`, tối đa 2 vòng. Ghi `review/MM.md`.
7. **build**: `python scripts/build_site.py work/<slug> courses/<slug>`.
8. Báo người dùng đường dẫn `courses/<slug>/index.html`, số module, tổng thời lượng, và những cảnh báo reviewer còn lại.

## Trạng thái hiện tại
Bản khung (bước 1). Script và schema được xây ở bước 2–3 của kế hoạch.
