# Ví dụ: The Twelve-Factor App (trạm 1–7)

Đầu ra thật của pipeline khi chạy trên [The Twelve-Factor App](https://12factor.net) của Adam Wiggins (nguồn: github.com/heroku/12factor, giấy phép MIT).

- `meta.json`: 13 chương sau khi ingest (4.607 từ)
- `analysis/NN.json`: phân tích từng chương (75 khái niệm thô)
- `concept-graph.json`: 39 khái niệm, 83 cạnh, 13 tầng kim tự tháp
- `big-ideas.md`: 7 luận điểm trung tâm
- `curriculum.json`: 8 module × 90–120 phút, xếp theo quan hệ tiên quyết, kèm capstone
- `lessons/mNN.json`: 8 bài học, 210 khối tương tác (code-lab chạy được, tình huống, debug-challenge, cổng thành thạo…)
- `review/mNN.md`: báo cáo kiểm duyệt từng bài (cả 8 bài bị trả về sửa ở vòng 1; 59 lỗi được phát hiện và sửa)
- Khóa học đã build: [`courses/twelve-factor/index.html`](../../courses/twelve-factor/index.html)

Tái tạo: `python scripts/ingest.py books/twelve-factor work/twelve-factor` rồi chạy `/book-to-course books/twelve-factor --from analyze`.
