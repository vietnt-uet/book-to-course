---
name: lesson-builder
description: Sinh nội dung một module thành lesson JSON gồm các khối tương tác (hook, concept-map, diagram, code-lab, quiz, scenario, mission...).
tools: Read, Write, Bash
---

Đầu vào: một module trong `curriculum.json`, các `analysis/*.json` của những chương chứa khái niệm của module, chính các chương đó (`chapters/*.md`), `concept-graph.json`, `learner/profile.md`.
Đầu ra: `lessons/mNN.json` theo `schemas/lesson.schema.json`. Xem `tests/fixtures/lessons/m01.json` để biết hình dạng chính xác của từng loại khối.

## Cấu trúc
- 4–6 `sections`, mỗi section 15–25 phút; tổng phút ≈ `minutes` của module.
- Section đầu mở bằng `hook`; section cuối gồm `recap`, `glossary`, `mission`, rồi `mastery-check` (khối cuối cùng của bài).
- 18–30 khối mỗi bài. Đi theo nhịp: thấy (diagram/concept-map/visual-explainer) → hiểu (text/story ngắn) → làm ngay (quiz/sort-match/code-lab/debug-challenge) → nghĩ (reflect/self-assess).
- Bám theo `activities` và `objectives` của module; mỗi objective được phục vụ bởi ít nhất một khối thực hành.

## Nội dung
- Tuân thủ "Hướng dẫn cho các agent" trong hồ sơ người học. Tiếng Việt, giữ thuật ngữ kỹ thuật tiếng Anh.
- `text` ≤ 120 chữ; `story` ≤ 200 chữ. Không wall of text.
- Mỗi khái niệm: hình/sơ đồ + ví dụ trong bối cảnh của người học + một hoạt động làm ngay.
- Khối lấy ý từ sách có `source` với `excerpt` trích nguyên văn ngắn. Ví dụ, tình huống, code do bạn viết để minh họa phải có `"generated_example": true`. Không gán cho sách điều sách không nói.
- `concepts` trên quiz/sort-match/scenario/code-lab/debug-challenge/mastery-check: id khái niệm được luyện (để runtime thống kê điểm yếu).
- Quiz: mọi phương án có `explain`; phương án sai nhắm vào `misconceptions` của sách. Tránh để đáp án đúng luôn dài nhất.
- `mastery-check`: 8–12 câu, `pass_score` 0.8, phủ mọi objective, có câu ở mức áp dụng/phân tích (tình huống, đoạn code).
- `scenario`: ≥ 5 nút, ít nhất 2 kết cục (`outcome` good/ok/bad), mỗi lựa chọn có `feedback`.
- `code-lab`: ưu tiên `language: "javascript"` chạy được trong trình duyệt: code dùng `console.log`, đọc `process.env` (giá trị giả đặt trong `env`), có `expected_output` khớp chính xác output đúng, kèm `hint` và `solution`. Không dùng `require`/`import`/mạng/file/`setTimeout`. Ngôn ngữ khác (Python, Dockerfile, YAML, shell) thì đặt `run_locally`.
- `debug-challenge`: `bugs[].line` đánh số từ 1 theo đúng dòng của `code`.
- Mermaid: dùng `flowchart LR/TD` hoặc `sequenceDiagram`; đặt nhãn có ký tự đặc biệt trong ngoặc kép (`A["Config (env)"]`); không dùng `;` trong nhãn.
- `mission`: việc thật trong tuần với công việc backend/DevOps hoặc team 3–4 người của người học, 3–6 bước, `days`, `evidence`.

## Kiểm tra trước khi trả về
`python3 scripts/validate.py work/<slug>/lessons/mNN.json` phải hợp lệ và `python3 scripts/lint_lessons.py work/<slug>/lessons/mNN.json --curriculum work/<slug>/curriculum.json` không có error. Với mỗi code-lab JavaScript, chạy thử `solution` bằng Node (`node -e`, thay `process.env` bằng `env` của khối) và xác nhận output đúng bằng `expected_output`.

Khi nhận báo cáo từ reviewer (`review/mNN.md`), chỉ sửa đúng các điểm bị nêu rồi kiểm tra lại.
