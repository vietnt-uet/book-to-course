# book-to-course: Kiến trúc pipeline

> Mục tiêu: đưa một cuốn sách (PDF/EPUB/TXT) vào Claude Code, nhận về một website khóa học HTML trực quan, có tương tác, được may đo cho người học (mặc định: Viet), kèm bài tập áp dụng vào công việc và cuộc sống thật.

## 1. Cách dùng

```
/book-to-course books/ten-sach.pdf          # chạy toàn bộ pipeline
/book-to-course books/ten-sach.pdf --from curriculum   # chạy lại từ một trạm
/learner-profile                             # tạo/cập nhật hồ sơ người học
/course-feedback courses/ten-sach            # đọc tiến độ + nhật ký học, điều chỉnh khóa
```

Kết quả: `courses/<book-slug>/index.html`, mở thẳng trên trình duyệt, không cần server.

## 2. Đồ thị pipeline

```
                 learner/profile.md  (đọc bởi mọi trạm từ 3 trở đi)
                        │
[1 Ingest] → [2 Analyze ×N chương, song song] → [3 Synthesize] → [4 Curriculum]
                                                                     │
          ┌──────────────────────────────────────────────────────────┘
          ▼
[5 Lesson build ×M module, song song] → [6 Review] ──không đạt (tối đa 2 vòng)──┐
          ▲                                  │ đạt                              │
          └──────────────────────────────────┼──────────────────────────────────┘
                                             ▼
                                      [7 Build site] → [8 Learn loop]
```

| Trạm | Thực hiện bởi | Đầu vào | Đầu ra |
|---|---|---|---|
| 1 Ingest | `scripts/ingest.py` (PyMuPDF, ebooklib) | file sách | `work/<slug>/chapters/NN.md`, `meta.json` |
| 2 Analyze | subagent `book-analyst` (1 agent/chương) | 1 chương | `analysis/NN.json`: ý chính, khái niệm, mô hình, câu trích, ví dụ, luận điểm, hiểu lầm thường gặp |
| 3 Synthesize | subagent `book-analyst` | mọi `analysis/*.json` | `concept-graph.json` (khái niệm + quan hệ), `big-ideas.md` (luận điểm trung tâm của cả sách) |
| 4 Curriculum | subagent `curriculum-designer` | đồ thị khái niệm + hồ sơ | `curriculum.json`: module, mục tiêu học (Bloom), thứ tự, thời lượng, dự án áp dụng |
| 5 Lesson build | subagent `lesson-builder` (1 agent/module) | module + phân tích + hồ sơ | `lessons/MM.json` theo schema |
| 6 Review | subagent `quality-reviewer` + `scripts/validate.py` | lesson JSON + chương gốc | báo cáo; đúng nguyên tác? đủ đa dạng hoạt động? hợp hồ sơ? schema hợp lệ? |
| 7 Build site | `scripts/build_site.py` | mọi JSON | `courses/<slug>/` (HTML + runtime JS/CSS) |
| 8 Learn loop | lệnh `/course-feedback` | tiến độ xuất từ trình duyệt | cập nhật hồ sơ + sinh bài ôn/bài nâng cao |

Mỗi trạm ghi checkpoint vào `work/<slug>/state.json`, nên dừng giữa chừng vẫn chạy tiếp được và có thể chạy lại từ một trạm bất kỳ.

## 3. Quyết định thiết kế chính

**Bài học là dữ liệu (JSON), không phải HTML viết tay.** Agent chỉ sinh nội dung theo schema; một runtime JS dùng chung hiển thị nó. Nhờ vậy giao diện đồng nhất, ít lỗi, kiểm tra tự động được, và nâng cấp giao diện một lần là mọi khóa cũ đều đẹp lên.

**Không cần build tool.** Runtime viết bằng JS thuần + CSS, thư viện ngoài (D3 cho sơ đồ, Mermaid nếu cần) nhúng sẵn trong repo để học offline.

**Trung thành với sách.** Mỗi ý trong bài học mang `source` (chương, trang hoặc đoạn trích). Reviewer đối chiếu với chương gốc và gắn cờ những gì sách không nói.

**May đo theo người học.** Hồ sơ quyết định: ví dụ lấy từ ngành nghề của bạn, độ sâu, tỉ lệ hình ảnh/chữ, độ dài mỗi buổi, kiểu bài tập, ngôn ngữ (Việt/Anh).

**Học theo kim tự tháp (theo hồ sơ của Viet).** Đồ thị khái niệm ở trạm 3 ghi rõ quan hệ `prerequisite`. Trạm 4 sắp module theo thứ tự tô-pô của đồ thị đó: không module nào dùng khái niệm chưa được dạy. Mỗi module có **cổng thành thạo** (đạt ≥ 80% bài kiểm tra cuối module) trước khi mở module kế; trượt thì runtime gợi ý ôn đúng khái niệm nền bị hổng. Trang chủ khóa học hiển thị kim tự tháp: tầng nền ở dưới, sáng dần khi bạn hoàn thành.

**Buổi học 2 giờ, chia nhỏ.** Mỗi buổi gồm các khối 15–25 phút xen kẽ giữa xem, làm, nghĩ; không có đoạn văn nào dài quá ~120 chữ mà không kèm hình, ví dụ hay câu hỏi.

**Sách kỹ thuật là trọng tâm.** Ưu tiên các khối `code-lab`, `diagram`, `debug-challenge` và bài thực hành gắn vào mục tiêu backend/DevOps/fullstack của Viet, bên cạnh bài áp dụng cho việc dẫn dắt team nhỏ và cuộc sống.

## 4. Thư viện thành phần tương tác (runtime)

Mỗi khối là một `type` trong lesson JSON:

| Khối | Giác quan / cơ chế học |
|---|---|
| `hook` mở bài: câu hỏi gây tò mò, tình huống | cảm xúc, động lực |
| `concept-map` sơ đồ khái niệm click để mở rộng | thị giác, cấu trúc |
| `visual-explainer` minh họa động từng bước | thị giác, mã hóa kép |
| `story` câu chuyện/ví dụ từ sách, có tranh minh họa | tự sự, trí nhớ |
| `flashcards` lật thẻ | gợi nhớ chủ động |
| `quiz` trắc nghiệm có giải thích từng phương án | gợi nhớ, sửa hiểu lầm |
| `sort-match` kéo thả phân loại/ghép cặp | vận động, phân biệt |
| `scenario` tình huống phân nhánh trong công việc thật | ra quyết định, chuyển giao |
| `self-assess` thang tự đánh giá bản thân theo mô hình trong sách | tự nhận thức |
| `reflect` nhật ký suy ngẫm có gợi ý | siêu nhận thức |
| `mission` nhiệm vụ áp dụng trong tuần, có checklist | trải nghiệm (chu trình Kolb) |
| `audio` đọc to bằng Web Speech API | thính giác |
| `diagram` sơ đồ kiến trúc/luồng/sequence (Mermaid), hiện từng bước | thị giác, hệ thống |
| `code-lab` đoạn code chạy/sửa được ngay (JS trong trình duyệt; ngôn ngữ khác kèm lệnh chạy local) | thực hành |
| `debug-challenge` tìm lỗi trong code/cấu hình theo nguyên lý vừa học | tư duy phản biện |
| `glossary` thuật ngữ song ngữ Việt–Anh, hover để xem | ngôn ngữ |
| `mastery-check` bài kiểm tra cổng cuối module | củng cố, khóa nền |
| `recap` tóm tắt 1 trang + "mang theo 3 điều" | củng cố |

Toàn khóa có: thanh tiến độ, điểm/huy hiệu nhẹ, lịch ôn tập ngắt quãng (1-3-7-14 ngày), xuất/nhập tiến độ ra file JSON (để `/course-feedback` đọc). Tất cả lưu trong trình duyệt (localStorage).

## 5. Nguyên lý học tập áp dụng

Gợi nhớ chủ động, ôn tập ngắt quãng, xen kẽ, mã hóa kép (hình + lời), ví dụ cụ thể, tự giải thích, học qua trải nghiệm (làm → suy ngẫm → khái quát → thử lại), thang Bloom (nhớ → hiểu → áp dụng → phân tích → đánh giá → sáng tạo). Mỗi module phải có ít nhất một hoạt động ở mức "áp dụng" trở lên.

## 6. Cấu trúc repo

```
book-to-course/
├── .claude/
│   ├── skills/
│   │   ├── book-to-course/SKILL.md     # điều phối pipeline
│   │   ├── learner-profile/SKILL.md    # phỏng vấn, tạo hồ sơ
│   │   └── course-feedback/SKILL.md    # vòng học/điều chỉnh
│   └── agents/
│       ├── book-analyst.md
│       ├── curriculum-designer.md
│       ├── lesson-builder.md
│       └── quality-reviewer.md
├── schemas/            # JSON Schema: analysis, concept-graph, curriculum, lesson
├── scripts/            # ingest.py, validate.py, build_site.py
├── runtime/            # JS/CSS hiển thị khóa học + thư viện nhúng
├── learner/profile.md
├── books/              # sách đầu vào (gitignore)
├── work/               # file trung gian (gitignore)
└── courses/            # khóa học đầu ra
```

## 7. Kế hoạch xây dựng

1. Kiến trúc (tài liệu này) + hồ sơ người học.
2. Trạm 1–4 (ingest, analyze, synthesize, curriculum) + schema; chạy thử trên một sách miễn phí bản quyền.
3. Runtime + trạm 5–7 (lesson, review, build); vòng kiểm duyệt.
4. Chạy toàn bộ với sách đầu tiên của Viet; trạm 8 và tinh chỉnh.
