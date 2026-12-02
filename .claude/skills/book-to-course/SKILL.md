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
- Mỗi subagent chạy song song dùng thư mục nháp riêng (`work/<slug>/tmp/<agent>-<batch>/`) để không ghi đè script của nhau.
- Mọi JSON phải hợp lệ theo `schemas/*.schema.json`; chạy `python scripts/validate.py <file>` sau mỗi trạm.

## Các trạm
1. **ingest**: `python scripts/ingest.py <book> work/<slug>` → `chapters/NN.md`, `meta.json`.
2. **analyze**: với mỗi chương, gọi subagent `book-analyst` (song song, tối đa 5 cùng lúc) → `analysis/NN.json`.
   Trước khi gọi, đọc nhanh mục lục (`meta.json`) và lập danh sách ~10–30 **concept id chuẩn** (kebab-case tiếng Anh) cho cả sách; truyền danh sách này cho mọi agent để các chương dùng chung id.
3. **synthesize**: gọi `book-analyst` ở chế độ tổng hợp → `concept-graph.json`, `big-ideas.md`. Sau đó chạy `python scripts/graph.py levels work/<slug>`: điền tầng kim tự tháp cho mỗi khái niệm; nếu báo chu trình, gọi lại agent để gỡ cạnh sai.
4. **curriculum**: gọi `curriculum-designer` → `curriculum.json`. Sau đó chạy `python scripts/graph.py check work/<slug>`; lỗi nào cũng phải sửa (gửi lại danh sách lỗi cho agent) trước khi sang trạm 5.
5. **lessons**: với mỗi module, gọi `lesson-builder` (song song) → `lessons/MM.json`.
6. **review**: chạy `python scripts/lint_lessons.py work/<slug>/lessons/*.json --curriculum work/<slug>/curriculum.json`, rồi gọi `quality-reviewer` cho mỗi bài (song song); bài `REVISE` được gửi lại `lesson-builder` kèm `review/mNN.md`, tối đa 2 vòng. Ghi `review/mNN.md`.
7. **build**: `python scripts/build_site.py work/<slug> courses/<slug>`, rồi nếu có Node + Playwright: `node tests/smoke.js courses/<slug>` (lỗi JS, sơ đồ Mermaid hỏng, tràn ngang trên điện thoại). Sửa bài có lỗi rồi build lại.
8. Báo người dùng đường dẫn `courses/<slug>/index.html`, số module, tổng thời lượng, và những cảnh báo reviewer còn lại.

## Cài đặt
`pip install -r requirements.txt` (một lần).

## Trạng thái hiện tại
Trạm 1–7 chạy được. Trạm 8 (`/course-feedback`) xây ở bước 4.
