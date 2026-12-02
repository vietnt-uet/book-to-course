# Ví dụ: The Twelve-Factor App (trạm 1–4)

Đầu ra thật của pipeline khi chạy trên [The Twelve-Factor App](https://12factor.net) của Adam Wiggins (nguồn: github.com/heroku/12factor, giấy phép MIT).

- `meta.json`: 13 chương sau khi ingest (4.607 từ)
- `analysis/NN.json`: phân tích từng chương (75 khái niệm thô)
- `concept-graph.json`: 39 khái niệm, 83 cạnh, 13 tầng kim tự tháp
- `big-ideas.md`: 7 luận điểm trung tâm
- `curriculum.json`: 8 module × 90–120 phút, xếp theo quan hệ tiên quyết, kèm capstone

Tái tạo: `python scripts/ingest.py books/twelve-factor work/twelve-factor` rồi chạy `/book-to-course books/twelve-factor --from analyze`.
