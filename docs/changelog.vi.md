## v0.3.13 — 2027-01-01

- ⏪ Bổ sung tua lại cuộc trò chuyện (`/rewind`) cùng tính năng chỉnh sửa và gửi lại cho các cuộc trò chuyện Antigravity (`agy` từ 1.5.28 trở lên), giữ nguyên lịch sử đã tua lại khi mở lại thẻ.
- 🔕 Thêm tùy chọn tắt tiếng phiên trong menu chuột phải (chọn đơn và chọn nhiều) cũng như bảng thao tác trên di động để ẩn chỉ báo Đang chờ, thông báo máy tính và thông báo đẩy trên điện thoại ngay cả sau khi khởi động lại.
- 🤖 Bổ sung thẻ tương tác cho các câu hỏi bất đồng bộ của Codex và hỗ trợ đọc lịch sử phiên, dữ liệu tìm kiếm cùng cài đặt Codex được nén ở định dạng `.jsonl.zst`.
- 🗂️ Bổ sung bộ lọc Đã xem trên thanh bên kèm tùy chọn ẩn chỉ báo Đã xem trong Cài đặt, tùy chọn khi xóa phiên để đồng thời lưu trữ chuỗi Codex hoặc xóa cuộc trò chuyện gốc của Claude và Antigravity, cùng cải tiến chọn văn bản cảm ứng, cỡ chữ và thao tác liên kết trên thiết bị đầu cuối di động.
- 🔤 Thêm bảng chọn phông chữ và cỡ chữ trực tiếp trên thanh tiêu đề của khung thiết bị đầu cuối và cuộc trò chuyện, tinh gọn phần đầu thanh bên cùng bộ chọn agent, và khắc phục lỗi nút thao tác khi di chuột trên các dòng chưa chọn ở thanh bên trên macOS.
- 🌐 Nâng cao tốc độ phản hồi của không gian làm việc từ xa, tách biệt hộp thoại xác nhận đóng cửa sổ SSH theo từng cửa sổ với số phiên đang chạy chính xác và ẩn cửa sổ tức thì, đồng thời tự động đồng bộ mật khẩu `vela-server` mới sau khi kết nối lại đường hầm.
- ⚡ Tải lịch sử khởi động theo từng trang không chặn luồng giúp các cuộc trò chuyện dài mở nhanh mà không làm đơ giao diện.
- 🧩 Mở rộng SDK và API máy chủ plugin với nhập dự án cục bộ, tra cứu và tạo phiên, định dạng số nhiều ICU, ghim thẻ plugin ổn định khi tải lại trang, menu chuột phải không bị cắt xén, tiêu đề plugin bản địa hóa trên di động và kiểm tra tính khả dụng cho thao tác tệp cùng Git của Assist.
- 🧭 Thực thi nghiêm ngặt chế độ tắt đánh giá độc lập trong quy trình Plan/Execute v2 và khắc phục quyền tệp trong các gói RPM cho Fedora.

## v0.3.12 — 2026-12-26

- 🌐 Nâng cấp toàn diện không gian làm việc từ xa qua SSH, URL và Remote cùng tài khoản với cổng cố định, cửa sổ SSH và URL gốc trên Linux máy tính, tùy chọn giao diện và thu phóng cục bộ độc lập không lặp lại trình hướng dẫn ban đầu, hỗ trợ `ProxyJump` và `Include` đệ quy trong `~/.ssh/config`, tự động khôi phục chuyển tiếp cổng cùng chuyển tiếp liên kết `localhost`, và hộp thoại xác nhận trước khi đóng cửa sổ từ xa đang hoạt động.
- 📂 Bổ sung kéo thả tải lên thư mục đệ quy, tải xuống thư mục dạng ZIP theo luồng, tự động tải lên khi thả tệp không phải hình ảnh vào cuộc trò chuyện từ xa, kết nối lại thiết bị đầu cuối theo phần chênh lệch, nhận diện liên kết `#pair=` không cần mật khẩu và quản lý plugin từ xa qua Cài đặt cùng `vela-server plugin`.
- 📱 Nâng cấp ứng dụng di động lên v0.1.4 với cập nhật OTA tăng dần có chữ ký, duy trì kết nối nền và lưu trữ bền vững trên iOS, hỗ trợ Trung Quốc đại lục (`velaterm.cn`), tạo và nhập khóa SSH Ed25519 ngay trong ứng dụng, đính kèm ảnh chụp/thư viện kèm bảo toàn bản nháp, bảng tác vụ và tìm kiếm toàn cục trên di động, bố cục chia đôi cho màn hình gập và máy tính bảng, chế độ xem diff thống nhất cùng thao tác chụm thu phóng và tìm kiếm trong thiết bị đầu cuối cảm ứng.
- 🐧 Bổ sung kho phần mềm chính thức có chữ ký APT (Debian/Ubuntu) và YUM/DNF (RHEL/Fedora) cùng gói `.deb` và `.rpm` cho cả `velaterm` và `vela-server`, trong đó `vela-server update` và `doctor` tự động nhận diện bản cài đặt từ trình quản lý gói.
- 🗂️ Thêm chế độ xem danh sách phiên theo trình tự thời gian cho từng bảng trên thanh bên (ghim các phiên đang chờ lên đầu kèm xác nhận hai bước khi lưu trữ hoặc xóa), giải phóng chiều rộng tiêu đề trước đây bị các nút thao tác ẩn chiếm chỗ đồng thời giữ thẳng hàng huy hiệu trạng thái, và khắc phục lỗi cuộn ngược về phiên đang hoạt động ở lần nhấp đầu tiên trong Dự án.
- ✨ Bổ sung gợi ý câu lệnh Claude Code trên cả trình soạn thảo thường lẫn Markdown kèm công tắc trong Cài đặt, đồng thời hiển thị ngay các mô hình mới từ Claude Code CLI cục bộ trong bộ chọn mô hình với khả năng khử trùng lặp bản chụp theo ngày và làm mới trực tiếp.
- 🔗 Bổ sung tùy chọn «Mở trong VelaTerm» vào menu chuột phải của liên kết trong cuộc trò chuyện để mở tệp trực tiếp trong thẻ tài liệu và phương tiện tích hợp (tương tự `vopen`) và mở URL web trong thẻ trình duyệt tích hợp trên máy tính.
- 💬 Bổ sung thao tác một nhấp để dừng tiến trình agent còn sót lại và gửi lại tin nhắn thất bại, đồng bộ trạng thái đã đọc cuộc trò chuyện Codex với máy chủ ứng dụng Codex, và cải thiện hiệu năng hiển thị luồng cho các câu trả lời dài nhờ cập nhật văn bản tăng dần.
- 🧩 Mở rộng API máy chủ plugin với danh mục agent, danh sách mô hình và điều khiển dừng phiên, cùng chính sách quyền kiểm tra bảo mật chỉ đọc thống nhất cho Antigravity, Claude, Codex, OpenCode và ZCode.
- 🧭 Thay biểu tượng đồng hồ cát chờ điều phối bằng biểu tượng tạm dừng gọn gàng, bổ sung chú thích di chuột nhanh được bản địa hóa cho các chỉ báo trạng thái trên thanh bên và thanh thẻ, và gỡ mục Game Center khỏi thanh hoạt động.

## v0.3.11 — 2026-12-20

- 🌏 Khu vực Trung Quốc đại lục (`velaterm.cn`) nay hỗ trợ đầy đủ đăng nhập tài khoản, mã ủy quyền dùng một lần, chia sẻ Remote và thông báo đẩy trên di động với khả năng tự kết nối lại đường hầm khi đổi khu vực, kèm hướng dẫn ngoại tuyến và đăng xuất cục bộ để khôi phục.
- 🌐 Bổ sung cấu hình proxy HTTP/HTTPS và quy tắc bỏ qua trong Cài đặt ▸ Chung cho kiểm tra cập nhật, tải agent được quản lý, danh mục mô hình và dịch thuật, đồng thời luôn giữ kết nối loopback cục bộ đi trực tiếp.
- 🖥️ Nay bạn có thể khởi chạy `vela-server` chỉ với một lệnh `npx @velaterm/server` và ghép nối trực tiếp trình duyệt hoặc thiết bị di động qua liên kết và mã QR mã hóa đầu cuối không cần mật khẩu hay bước xác nhận thừa.
- 💬 Bổ sung `/resume` trong cuộc trò chuyện Claude để tìm kiếm và tiếp tục các cuộc trò chuyện trước đó trong cùng thư mục, cùng với `/rename` để đổi tên thẻ và `/color` để tô màu thẻ phiên.
- 🌿 Các dự án thư mục trên thanh bên nay hiển thị các Git worktree hiện có thành các dòng tương tác, cho phép tạo trực tiếp phiên agent hoặc thiết bị đầu cuối bên trong worktree và thực hiện chuyển nhánh, đồng bộ, hợp nhất và xóa từ menu ngữ cảnh.
- ⚙️ Bổ sung biến môi trường tùy chỉnh theo từng agent và từng phiên (để trống giá trị để hủy biến kế thừa và tự động che khi xem từ xa) cho mọi agent trò chuyện và thiết bị đầu cuối, cùng nút bật/tắt trong Cài đặt ▸ Agent để ẩn các agent ít dùng khỏi menu `+` trên thanh bên.
- 📎 Nay bạn có thể kéo tệp hoặc thư mục — kể cả khi chọn nhiều mục — từ bảng Tệp thả trực tiếp vào ô nhập cuộc trò chuyện để chèn tham chiếu `@file` (giữ `Shift` để chèn đường dẫn tuyệt đối).
- 🧭 Thiết kế lại chỉ báo chờ điều phối thành ba biểu tượng không viền riêng biệt (đang chờ tác vụ con, đã báo cáo và đang chờ phiên cha), bổ sung tùy chọn «Thu gọn các bước của agent theo mặc định» trong Cài đặt ▸ Cuộc trò chuyện và hiển thị các tác vụ nền đang chạy trên phiên thực thi đang khóa.
- ⚡ Cải thiện cuộc trò chuyện ZCode để giữ nguyên lịch sử hiển thị khi gửi tin nhắn ngay sau khi mở lại, tự động quay về cấu hình tích hợp nếu cấu hình chạy từ xa không tương thích và hiển thị cập nhật một nhấp cho các bản cài đặt VelaTerm trước đó.
- ⌨️ Neo khung xem trước tổ hợp IME trong thiết bị đầu cuối chính xác vào vị trí con trỏ, tự động hoàn thiện khung mã Markdown ổn định sau khi chốt tổ hợp IME trong trình soạn thảo cuộc trò chuyện và bổ sung ghi nhớ phê duyệt ứng dụng theo phiên cho Codex Computer Use.
- 🛠️ Cho phép thu hồi các thẻ nhàn rỗi đã xem khi đạt giới hạn thẻ nền, tôn trọng tùy chọn «Đưa phiên mới lên đầu» khi kéo phiên vào dự án hoặc nhóm, ngăn runtime Claude được quản lý tự cập nhật ngoài kiểm soát và bật Thin LTO để giảm kích thước tệp thực thi phát hành.

## v0.3.10 — 2026-12-13

- ⏰ Bổ sung tác vụ hẹn giờ tích hợp kèm khu vực làm việc riêng trên thanh hoạt động và lệnh `vcron` để chạy lệnh shell hoặc phiên AI agent gốc (bao gồm Antigravity, Claude, Codex và mọi agent hỗ trợ chế độ trò chuyện) theo lịch cron, chu kỳ cố định hoặc chạy một lần kèm bù lượt bị bỏ lỡ.
- 🖥️ Bổ sung bản phân phối độc lập của `vela-server` với tập lệnh cài đặt một dòng, quản lý dịch vụ chạy nền, ghép nối thiết bị và các lệnh tự cập nhật tích hợp.
- 🤖 Hỗ trợ thêm các AI agent Factory Droid (cả chế độ thiết bị đầu cuối lẫn trò chuyện kèm thống kê hạn mức và token) và Amp (chế độ trò chuyện kèm hạn mức còn lại cùng chi phí phiên trong bảng Info).
- 🧭 Nâng cấp quy trình điều phối với định tuyến tập trung qua phiên điều phối, chuyển tiếp yêu cầu cấp quyền lên phiên điều phối xử lý, hộp thoại Chi tiết điều phối và tối đa 12 luồng thực thi đồng thời.
- 💬 Nâng cao chế độ trò chuyện với trình soạn thảo Markdown tùy chọn, hiển thị công thức toán LaTeX nội tuyến và theo khối hỗ trợ sao chép mã nguồn, cùng thao tác mở đề xuất kế hoạch trong một thẻ riêng chỉ bằng một cú nhấp.
- 🎬 Bổ sung trình phát và xem trước video, âm thanh và PDF ngay trong thẻ tài liệu (bao gồm qua `vopen`) với thao tác tua mượt mà và tùy chọn dự phòng mở bằng ứng dụng mặc định trên máy tính.
- 🔀 Thêm menu phụ Git trong thanh bên cho dự án, nhóm và phiên (chuyển và tạo nhánh, Fetch/Pull/Push, gộp nhánh và quản lý worktree), đồng thời tinh gọn hộp thoại Tạo phiên agent mới với mục tùy chọn nâng cao có thể thu gọn.
- 🗂️ Giờ đây bạn có thể chuyển nhóm cấp cao trong bộ sưu tập thành bộ sưu tập con, gắn nhóm với thư mục dự án để tự động kế thừa không gian làm việc và Cơ sở tri thức, giữ bộ sưu tập đúng vai trò vùng chứa trong khi bảo toàn các phiên hiện có, đồng thời dùng chung tùy chọn sắp xếp giữa bộ lọc và menu cuối thanh bên.
- ⚡ Nâng cấp toàn diện ZCode với hiển thị tức thì tin nhắn đầu tiên, hỗ trợ MCP chính thức và đăng nhập nội tuyến, thẻ phê duyệt hook không gian làm việc, tìm kiếm toàn văn trong lịch sử, hiển thị ảnh lịch sử cùng agent con, cập nhật một nhấp và điều phối Plan/Execute.
- 🔑 Bổ sung mã ủy quyền dùng một lần gồm 12 ký tự trong bảng Tài khoản để liên kết ứng dụng máy tính, `vela-server link` và thiết bị di động mà không cần nhập lại thông tin đăng nhập, cùng bản cập nhật ứng dụng di động v0.1.3.
- ✨ Bật gợi ý `/skill` nội tuyến ở bất kỳ vị trí nào trong câu lệnh cho mọi agent trò chuyện, bổ sung `vapp session create` để tạo và nối chuỗi phiên trực tiếp, đồng thời hỗ trợ Antigravity trong trình sắp xếp tri thức cho các phiên đã lưu trữ.
- 🍎 Đóng gói đầy đủ quyền Hardened Runtime của macOS và mô tả quyền riêng tư hệ thống để tiến trình con trong thiết bị đầu cuối xin quyền suôn sẻ, mở tùy chọn bộ chọn thư mục gốc cho plugin, đồng thời tinh chỉnh kiểu chữ tiêu đề CJK và độ tương phản khung nhập liệu ở giao diện tối.
- 🪟 Windows: sửa lỗi mở tệp và đường dẫn `vopen` có dấu gạch chéo ở đầu trước ký tự ổ đĩa, đồng thời khắc phục để `vela --help` và `--version` luôn hiển thị đầu ra ổn định trong Command Prompt và cửa sổ dòng lệnh đồ họa.
- 🛠️ Giữ nguyên các thẻ thiết bị đầu cuối đang mở khi khởi chạy phiên khác, bỏ qua các bản ghi luồng dữ liệu không phải tin nhắn của Claude khi lập chỉ mục lịch sử và sửa đổi tên thông minh để trích xuất tiêu đề chính xác từ phản hồi lồng nhau.

## v0.3.9 — 2026-12-04

- 🚀 Bổ sung Trình hướng dẫn thiết lập 4 bước cho không gian làm việc mới để chọn chủ đề và màu nhấn, điều chỉnh phông và cỡ chữ, tự động phát hiện rồi nhập hàng loạt dự án cùng phiên từ các AI agent sẵn có và bắt đầu làm việc ngay (có thể mở lại bất cứ lúc nào trong Cài đặt ▸ Chung), đồng thời đặt chế độ tối làm chủ đề mặc định mới.
- 🔀 Thêm tính năng tạo PR/MR bằng AI chỉ với một cú nhấp trong bảng Git — tự động stage, soạn thông điệp commit và nội dung PR theo mẫu của kho lưu trữ, push và mở yêu cầu gộp với tùy chọn xác nhận trước — hỗ trợ Antigravity ngang hàng với Claude và Codex, trong khi các tác vụ hỗ trợ Git nay mở trong phiên ngang hàng riêng biệt.
- 📁 Giờ đây bạn có thể gắn và gỡ nhiều thư mục gốc bổ sung trong bảng Tệp cho cả dự án lẫn phiên độc lập, bật/tắt tệp ẩn trực tiếp ngay trên cây tệp dự án ở thanh bên và cho phép plugin cây tệp chọn mở tệp bằng một nhấp hoặc nhấp đúp.
- 📑 Bổ sung trình đơn thả xuống có tìm kiếm cho các thẻ đang mở ở phía phải thanh thẻ kèm điều hướng bàn phím và đóng ngay trên dòng, thống nhất thao tác đóng khung và thẻ bằng `Cmd+W` giữa các vỏ máy tính, đồng thời giữ nguyên vị trí cuộn của tài liệu Markdown khi chuyển thẻ.
- 🎨 Thống nhất thang cỡ chữ trên toàn giao diện và tinh chỉnh tỷ lệ mặc định cho trình đơn, hộp kiểm, thanh bên và các bảng; giữ mật độ Gọn/Tiêu chuẩn/Thoáng độc lập với cỡ chữ song song với thu phóng ở thanh trạng thái và căn giữa hộp thoại sinh phiên cũng như điều phối.
- 🗂️ Thêm tùy chọn thanh bên để đưa phiên mới lên đầu và giới hạn số phiên hiển thị mỗi dự án nhưng vẫn giữ nguyên vẹn nhóm worktree, chuyển nút Sắp xếp theo mức độ hoạt động xuống chân thanh bên để bật/tắt một chạm, và kéo thả phiên cha nay mang theo toàn bộ phiên con.
- 🖼️ Tăng tốc rõ rệt việc sao chép và dán ảnh chụp màn hình cùng hình ảnh vào terminal, hội thoại và tài liệu Markdown đã lưu trên máy tính, đồng thời hiển thị ô chờ đính kèm trong khung nhập hội thoại để tránh gửi trước khi ảnh xử lý xong.
- 🔎 Tìm kiếm trong phiên và tìm kiếm toàn cục nay phản ánh tức thì các lượt vừa hoàn tất (bao gồm Antigravity), ưu tiên lập chỉ mục các phiên hoạt động gần đây, đồng thời tô sáng và cuộn trực tiếp đến kết quả khớp trong ô bảng Markdown.
- ⚡ Bổ sung chỉ báo tiến độ kết nối, đồng bộ và lập chỉ mục lịch sử theo thời gian thực trong hội thoại với thông báo lỗi rõ ràng hơn, đồng thời giữ các trường trên màn hình Phiên mới ổn định không nhấp nháy hay giật bố cục khi chuyển giữa Dự án, Tác vụ và Trò chuyện.
- ⌨️ Thêm cài đặt độc lập cho phím Option trái và phải trên macOS trong Cài đặt ▸ Terminal, sửa khoảng cách chữ Kirin và xử lý tổ hợp bộ gõ IME với `Enter`/`Escape` trong thanh tìm kiếm cùng hộp thoại, và chặn chữ số chọn ứng viên fcitx4 bị lọt vào terminal trên Linux Electron.
- 🪟 Windows: các phiên Claude Code nay tự động dùng Git Bash tích hợp mà không cần cài riêng Git for Windows, khả năng phát hiện CLI mở rộng sang Scoop, WinGet, Cargo và Node, còn Cài đặt ▸ Terminal cung cấp nút tải bản Git Bash đầy đủ chỉ với một cú nhấp.
- 🛡️ Khắc phục tình trạng phiên Antigravity bị kẹt ở Đang chạy sau tác vụ nền và giúp Đổi tên thông minh tự thích ứng khi mô hình cũ ngừng hỗ trợ; cô lập khởi động lại engine theo từng phiên với trạng thái Dừng tiến trình chính xác, tắt App Nap cho bản macOS và cải thiện độ mượt khi mở nhiều phiên.
- ✨ Loại bỏ con trỏ trùng lặp trong trình soạn thảo Markdown trực quan, ẩn khối trích dẫn bộ nhớ Codex trong hội thoại và bản lưu trữ, đưa tiêu đề phiên lưu trữ trở lại thanh đường dẫn Tri thức, ngừng để Đồ thị mã chọn mặc định các thư mục đã rời dự án và tự đóng popover nổi khi chuyển thẻ.

## v0.3.8 — 2026-11-29

- 🎨 Làm mới giao diện máy tính với hệ thống thành phần gọn gàng hơn, thanh tiêu đề tích hợp kèm ô tìm kiếm căn giữa, tùy chọn màu nhấn riêng biệt cho chế độ sáng và tối trong Cài đặt ▸ Giao diện, cùng độ tương phản được cải thiện trên cả hai chủ đề.
- 🔎 Nâng cấp tìm kiếm toàn cục (`Cmd/Ctrl+Shift+F`) thành lớp phủ lệnh Spotlight hợp nhất hoạt động ngay cả khi thu gọn thanh bên, hỗ trợ chuyển phiên tức thì, lọc theo dự án/bộ sưu tập và agent, hiển thị nổi bật phiên chờ xử lý và gần đây, duyệt tri thức mới cập nhật cùng xem trước trực tiếp song song.
- 📦 Bổ sung cài đặt được quản lý tích hợp cho 10 AI agent với xác minh checksum, tự động thiết lập runtime Node riêng, kiểm tra dung lượng đĩa và phiên bản, thanh tiến trình cài đặt trực tiếp từ hội thoại trống cùng danh mục tổng quan trong Cài đặt ▸ Agent.
- 💬 Mở rộng chế độ xem hội thoại với tích hợp Cline, thẻ công cụ có cấu trúc, vòng hiển thị mức dùng ngữ cảnh và hộp thoại tương tác cho Pi và OMP, tự động phát hiện kỹ năng `SKILL.md` cục bộ xuyên suốt các agent, trích dẫn tin nhắn một chạm, theo dõi tác vụ nền và subagent của Grok, chế độ nhanh cùng mô hình tham số hóa của Cursor và đồng bộ quyền gốc của Kimi.
- 📱 Thêm không gian Ứng dụng di động trên thanh hoạt động với bản xem trước trực tiếp, mã QR tải xuống và hướng dẫn ghép nối, cùng bản cập nhật lớn cho ứng dụng di động mang đến điều hướng trực tiếp từ thông báo, cử chỉ và nút quay lại gốc, bảng thao tác phiên, trình chuyển nhanh, trình xem tệp toàn màn hình, quản lý phiên lưu trữ, kéo để làm mới và phản hồi xúc giác gốc.
- 🧩 Mở rộng hệ thống plugin ngoài (Trình quản lý tệp và Rebased Git Workbench nay chạy dưới dạng plugin mô-đun), hiển thị cố định Cài đặt ▸ Plugin, thêm chế độ thanh bên cây tệp dự án tải lười cho plugin, đồng thời hỗ trợ kéo thả sắp xếp lại và tùy chỉnh đường phân cách trên thanh hoạt động.
- 🗂️ Các bộ sưu tập nay có thể gắn thư mục làm việc tùy chọn để các bộ sưu tập lồng nhau, phiên mới, phiên sinh ra, luồng điều phối và worktree tự động kế thừa.
- 📑 Bổ sung tùy chọn Sắp xếp theo mức độ hoạt động ở thanh bên, cuộn ngang mượt mà trên thanh tab bằng con lăn chuột kèm thanh trượt nổi, và huy hiệu đếm chờ xử lý trên biểu tượng Terminal của thanh hoạt động.
- 🔌 Tính năng phát hiện cổng từ xa qua SSH nay hỗ trợ thêm máy chủ macOS và Windows bên cạnh Linux, còn bảng Cổng cho phép chọn cổng phát hiện được từ danh sách thả xuống có tìm kiếm để chuyển tiếp chỉ bằng một cú nhấp.
- 📂 Thêm tùy chọn Mở bằng ứng dụng mặc định cho liên kết tệp và bảng Tệp trên máy tính, hiển thị rõ giá trị mặc định và giá trị tự động đang áp dụng cho phông chữ, kích thước, ngôn ngữ và shell trong Cài đặt, đồng thời tinh chỉnh bước thu phóng giao diện theo mức 5%.
- 🧭 Thêm lệnh `vapp session orchestrate` giúp agent gắn các hội thoại hiện có vào luồng điều phối, đồng thời tinh chỉnh thông báo để tin nhắn trực tiếp từ người dùng trong phiên con vẫn báo chờ xử lý trong khi các bước bàn giao thông thường giữ yên tĩnh.
- ⚡ Cải thiện phân trang lịch sử hội thoại giúp các lượt thu gọn dài không bị cắt đoạn và khung nhìn ngắn tự động nạp thêm mượt mà, giữ nguyên điều hướng phím mũi tên trong bản nháp xuống dòng, đồng bộ cỡ chữ của Phiên mới và bảng phải theo kích thước giao diện, đồng thời giữ các nút điều khiển Artifact luôn hiển thị trên bảng hẹp.
- 🛡️ Khắc phục lỗi tranh chấp lời nhắc khi khởi động và treo do lỗi xác thực ở Antigravity, bổ sung bảo vệ tương thích cho macOS 12, và cho phép ô chia đôi không chỉ định shell tự động quay về shell mặc định đã cấu hình.

## v0.3.7 — 2026-11-26

- 🧩 Giờ đây bạn có thể liên kết các phiên hội thoại sẵn có thành quy trình điều phối với vai trò phiên chỉ huy và phiên thực thi — hoặc bổ sung phiên thực thi vào quy trình đang hoạt động — kèm tùy chọn gom nhánh trên cây thanh bên và thống nhất thuật ngữ Điều phối.
- 🪐 Antigravity nay được hỗ trợ đầy đủ như agent hạng nhất cho các vai trò chỉ huy, thực thi và đánh giá trong quy trình điều phối, xử lý mượt các khoảng tạm dừng chờ tác vụ nền mà không báo treo nhầm.
- 🏷️ Giờ đây bạn có thể đổi tên hàng loạt bằng AI cùng lúc cho nhiều phiên agent đã chọn hoặc toàn bộ phiên trong một nhóm, kèm chọn mục, tiến độ trực tiếp, hủy giữa chừng và thử lại các mục lỗi chỉ với một lần nhấp.
- 🛑 Khi chọn nhiều phiên trên thanh bên, menu ngữ cảnh nay có mục dừng hàng loạt tiến trình đang chạy cùng lúc, tự động bỏ qua phiên đã dừng hoặc phiên trình duyệt và cho phép thử lại các mục lỗi.
- 🔔 Bộ đếm bộ lọc trên thanh bên nay chỉ tính theo chế độ xem đang mở (Dự án, Terminal, Tác vụ hoặc Trò chuyện), đồng thời thanh hoạt động hiển thị huy hiệu số phiên đang chờ trên từng biểu tượng mục.
- 🧭 Quy trình điều phối nay phân biệt trạng thái «Đang chờ phiên cha» và «Đang chờ phiên con», không còn kích hoạt cảnh báo chờ hay thông báo đẩy gây nhiễu ở các bước bàn giao thông thường, trong khi yêu cầu cấp quyền vẫn thông báo như bình thường.
- 📋 Dán tệp không phải ảnh hoặc thư mục sao chép từ Finder hay File Explorer vào terminal, hội thoại hoặc trình soạn mã nguồn nay chèn đúng đường dẫn thay vì dán biểu tượng tệp dưới dạng ảnh, còn ảnh chụp màn hình và tệp ảnh vẫn được đính kèm bình thường.
- 🤖 `vapp session list` nay đánh dấu các phiên đang chạy, và `vapp session kill` cho phép agent dừng tiến trình của một phiên đang chạy mà vẫn giữ nguyên lịch sử hội thoại và tệp trên đĩa.
- ⚡ Các hội thoại Antigravity nay khởi chạy song song mà không chặn lẫn nhau, giữ nguyên lịch sử hội thoại hiện có khi gặp lỗi mở lại tạm thời và bảo toàn đầy đủ tin nhắn ngay cả khi số bước hội thoại bị đặt lại.
- 📚 `vkb` nay hoạt động từ các terminal tạm và trên mọi thư mục dự án đã nhập, kết nối cục bộ không bị biến môi trường proxy cản trở và hiển thị thông báo lỗi rõ ràng.
- 📁 Trên macOS, terminal mở trong thư mục có ký tự không phải ASCII nay mở khung chia và bảng Tệp đúng thư mục, đồng thời bảng Tệp tự động quay về thư mục gốc của dự án khi thư mục của phiên bị xóa.
- 🛡️ Cải thiện độ ổn định của ứng dụng máy tính trên Windows và macOS, ngăn lỗi văng ứng dụng khi hoạt động đồng thời nhiều phiên hoặc khi tương tác với Dock trên macOS và trình duyệt tích hợp.
- ⌨️ Nhấn các phím mũi tên trong ô nhập văn bản, khi đổi tên thẻ và trong chú thích văn bản ảnh chụp màn hình trên macOS không còn chèn ký tự điều khiển lạ.
- ⚠️ Trong ứng dụng Electron, một biểu ngữ thông báo có thể đóng sẽ xuất hiện sau khi dịch vụ nền khởi động lại ngoài ý muốn để báo cho bạn biết các phiên đang chạy trước đó đã dừng.

## v0.3.6 — 2026-11-24

- 📝 Chế độ xem khác biệt tệp nay hỗ trợ thêm nhận xét đánh giá trực tiếp trên các dòng đã chọn, kèm thanh tổng hợp để chỉnh sửa, sao chép hoặc gửi toàn bộ nhận xét tới phiên agent đang hoạt động.
- 🔀 Mục so sánh nhánh trong bảng Git nay cho phép tạo pull hoặc merge request (bao gồm bản nháp) trên GitHub, GitLab và Gitea với thông tin điền sẵn, xem trạng thái PR cùng kết quả kiểm tra CI, và dọn dẹp worktree cùng nhánh sau khi hợp nhất.
- 🔌 Cửa sổ SSH từ xa nay có thêm thẻ Cổng ở bảng bên phải và bộ đếm cổng đang chuyển tiếp trên thanh trạng thái, tự động phát hiện cổng đang lắng nghe trên máy chủ Linux và cho phép chuyển tiếp, mở trong trình duyệt hoặc dừng trực tiếp.
- 🎨 Cài đặt ▸ Giao diện nay cho phép chọn riêng các chủ đề có tên cho chế độ tối (Tokyo Night, Dracula, Nord, Gruvbox Dark, Adventure Time và Campbell PowerShell) và chế độ sáng (One Half Light và Solarized Light) bên cạnh Cổ điển, đồng thời giữ nguyên lựa chọn khi chuyển giữa sáng và tối.
- ⌨️ Cây phiên ở thanh bên nay hỗ trợ điều hướng hoàn chỉnh bằng bàn phím với các phím mũi tên, `Home`/`End`, `Enter` và `Escape` để trả tiêu điểm về terminal hoặc ô nhập hội thoại đang mở, kèm phím tắt tùy chỉnh «Chuyển tiêu điểm vào thanh bên» (`Cmd+Shift+E` trên macOS, `Ctrl+Alt+S` trên Windows và Linux).
- 🔎 Khi tìm kiếm trên thanh bên trong lúc bộ lọc trạng thái đang bật, các dự án khớp từ khóa nhưng bị bộ lọc ẩn nay hiển thị trong mục riêng «Dự án khác» ngay bên dưới kết quả đã lọc.
- ⚡ Hội thoại Antigravity nay mở lại nhanh hơn và gửi tin nhắn ngay lập tức mà không bị khựng khi khởi động nguội hoặc khi đang kiểm tra nền.
- 🪐 Hội thoại Antigravity nay khởi chạy ổn định ngay cả khi chưa chọn sẵn mô hình mặc định, tự động khôi phục sau tình trạng đứng im lặng, chập chờn mạng hoặc trạng thái phiên bị hỏng, vẫn giữ các câu hỏi chọn phương án hoạt động dưới quyền Bypass và tự động tiếp tục sau khi hạn mức được đặt lại.
- 🔑 Hội thoại ZCode nay tự động cập nhật danh sách mô hình mới phát hành trên đám mây và hỗ trợ thông tin đăng nhập mã hóa của ZCode 4.0, bao gồm đăng nhập qua chuỗi khóa hệ thống.
- 🤖 Các hội thoại Grok mới nay khởi chạy gọn gàng mà không báo nhầm rằng không thể mở lại hội thoại cũ, và các hội thoại Grok, Copilot, Cursor, Kimi, Antigravity không thể mở lại bản ghi trước đó sẽ tự chuyển sang hội thoại mới thay vì dừng hẳn.
- 🪟 Trên macOS, thanh tiêu đề cửa sổ nay khớp với chủ đề tối hoặc sáng bạn chọn ngay cả khi khác với giao diện hệ thống, và khôi phục chính xác khi chuyển lại chế độ Hệ thống.
- 💬 Việc đóng gợi ý chế độ xem hội thoại nay được ghi nhớ sau khi khởi động lại và đồng bộ giữa cửa sổ máy tính, Electron và trình duyệt mà không nhấp nháy lại lúc mở ứng dụng.
- 🧩 Rời khỏi hoặc đóng chế độ xem plugin trên ứng dụng máy tính nay hoạt động bình thường mà không bị bật quay lại, đồng thời lỗi hiển thị của plugin được cô lập kèm nút thử lại.
- 🔧 Chuyển đổi qua lại giữa các thẻ thông thường và các chế độ xem không có bảng bên phải, chẳng hạn kho tri thức, không còn làm sập giao diện.

## v0.3.5 — 2026-11-23

- 🔎 Tìm kiếm phiên toàn cục giờ cho phép lọc kết quả theo một dự án hoặc bộ sưu tập cụ thể, bao gồm cả các bộ sưu tập và dự án lồng nhau.
- 🪐 Mở nhiều hội thoại Antigravity cùng lúc không còn gây xung đột thông tin đăng nhập hay hiện trùng lời nhắc đăng nhập, và các phiên nhàn rỗi lâu sẽ tự động gia hạn thông tin đăng nhập hết hạn thay vì báo lỗi giữa lượt.
- 🔄 Hội thoại Antigravity giờ tự động khôi phục sau lỗi mô hình khi khởi động nguội và các lỗi tạm thời từ dịch vụ phía trên mà không làm gián đoạn lượt chạy hay mất kết quả công cụ đã hoàn thành.
- 🤖 `vapp` giờ hỗ trợ `--yes` (`-y` / `--no-confirm`) để thực thi trực tiếp thao tác mà không cần thẻ xác nhận, đồng thời các thay đổi kho tri thức qua `vapp` sẽ tự động làm mới chế độ xem kho tri thức.
- 💬 `vtell` giờ có thể gửi tin nhắn tới mọi phiên agent ở chế độ xem hội thoại — gồm Antigravity, ZCode, DeepSeek, Copilot, Cursor, Kimi và Grok — trong đó Antigravity hỗ trợ thêm chen ngang bằng `--steer`.
- ✉️ Gửi tin nhắn khi đang xem lịch sử hội thoại cũ hơn hoặc sau khi bị lỡ cập nhật trực tiếp không còn khiến tin nhắn kẹt ở trạng thái «Đã gửi».

## v0.3.4 — 2026-11-22

- 🪐 Hội thoại Antigravity giờ đi kèm danh sách mô hình tích hợp gồm Gemini 4 Neon và Orchestrator (Neon), tự động làm mới danh sách mô hình khả dụng ở nền khi mở phiên và chuyển mượt các phiên đang chạy lâu sang mô hình mới phát hành.
- 🔑 Hội thoại Antigravity giờ cho phép đăng nhập bằng Google và đăng xuất trực tiếp ngay trong chế độ xem hội thoại.
- 🛡️ Hội thoại Antigravity giờ giữ ổn định quyền Bypass khi khởi động, chờ danh sách mô hình sẵn sàng khi khởi động nguội thay vì báo lỗi ngay tin nhắn đầu tiên, và không còn làm treo ứng dụng khi mở phiên.
- 📁 Bảng Tệp giờ hỗ trợ chọn nhiều mục, xóa hàng loạt và cắt, sao chép, dán tệp đồng bộ với Finder và File Explorer, kèm xử lý xung đột trùng tên.
- 🔎 Bộ lọc trong bảng Tệp giờ tìm kiếm đệ quy xuyên qua các thư mục đang thu gọn và tự động mở rộng đường dẫn khớp.
- 🖼️ Ảnh quá lớn khi dán hoặc kéo thả vào hội thoại giờ được tự động thu nhỏ và nén thay vì bị từ chối, với tùy chọn giới hạn 1, 2 hoặc 4 MB trong Cài đặt.
- 🔔 Cửa sổ chính và các cửa sổ từ xa giờ hiển thị số mục đang chờ riêng trên thanh tiêu đề từng cửa sổ, còn huy hiệu trên Dock hoặc thanh tác vụ hiển thị tổng số của mọi cửa sổ đang mở.
- 🔍 Các cửa sổ từ xa qua SSH, WSL và URL ghép nối giờ có điều khiển thu phóng giao diện trên thanh trạng thái.
- 🧱 Việc thăm dò và tin cậy khóa máy chủ SSH giờ tuân theo bí danh, tên máy chủ và cổng tùy chỉnh trong `~/.ssh/config`.
- 🪟 Trên macOS, bấm biểu tượng Dock khi chỉ có cửa sổ từ xa đang mở sẽ đưa các cửa sổ đó lên trước thay vì mở cửa sổ chính mới, và menu chuột phải của Dock bổ sung New Window.
- 💬 Thông báo lỗi trong hội thoại giờ loại bỏ mã điều khiển thô của terminal, hiển thị lời nhắc rõ ràng khi một tiến trình Codex khác đang giữ cùng hội thoại và không còn lặp lại lỗi khởi động.
- 🔧 Hủy thao tác kéo dự án ở thanh bên sẽ xóa ngay đường chỉ báo chèn, và các phiên ở chế độ xem hội thoại không còn nhận cập nhật trạng thái xung đột từ hook của terminal.

## v0.3.3 — 2026-11-17

- 🌐 Truy cập từ xa giờ có thể lắng nghe trên mọi mạng, một địa chỉ IPv4 cụ thể như địa chỉ Tailscale, hoặc chỉ máy này khi đặt sau đường hầm hay proxy ngược; `vela-server --serve` nhận lựa chọn tương tự qua `--bind`.
- 🔒 Mật khẩu truy cập của `vela-server --serve` không còn được truyền cho terminal, agent và các tiến trình con khác, và `--password-file` đọc mật khẩu từ tệp chỉ chủ sở hữu mới truy cập được.
- 🪐 Các phiên Antigravity mới mở ở chế độ xem hội thoại, còn các phiên tạo trước khi cập nhật vẫn giữ chế độ xem cũ.
- 🧭 Bấm chuột phải vào một mục trên thanh hoạt động để đặt làm chế độ xem mặc định; nếu chưa đặt, thanh bên giờ mở ở Dự án thay vì mục xem gần nhất.
- 🤖 Hội thoại Grok giờ hiển thị mọi mô hình mà tài khoản có thể dùng cùng các mức suy luận riêng của từng mô hình, với `none` nằm dưới danh sách mức.
- 💬 Phê duyệt kế hoạch, câu hỏi và biểu mẫu MCP của Grok giờ hiện thành các thẻ quen thuộc và có thể trả lời; hội thoại mà Grok không thể mở lại sẽ bắt đầu hội thoại mới thay vì chặn mọi tin nhắn.
- 🏷️ Phiên Grok theo tiêu đề mà Grok đặt cho hội thoại, và các hội thoại rất dài hoặc thuộc dự án đã xóa lại khởi động bình thường.
- 🧱 Kết nối SSH trên Windows giờ tuân theo `~/.ssh/config` cho bí danh máy chủ, cổng, người dùng, tệp khóa và phương thức xác thực ưu tiên.
- 🗂️ Có thể sắp xếp lại dự án bằng cách kéo một dòng dự án lên nửa trên hoặc nửa dưới của dòng khác.
- ⚙️ Cài đặt mở lại tại mục bạn xem gần nhất.
- 💡 Các mục cài đặt Hành vi khó hiểu từ tên giờ có biểu tượng thông tin giải thích khi di chuột.
- 📁 Mục Tệp có thêm Thu gọn tất cả để đóng mọi thư mục đang mở dưới thư mục gốc cùng lúc.
- ⌨️ `Cmd/Ctrl+Tab` và `Cmd/Ctrl+Shift+Tab` chuyển sang thẻ tiếp theo và trước đó, quay vòng ở hai đầu.
- ⌨️ Nhập `/` trong terminal không còn bị gửi hai lần.
- ⌨️ Nhập trong terminal sau khi di chuyển con trỏ bằng phím mũi tên rồi dùng IME không còn bị lỗi ký tự.
- 🖥️ Cửa sổ phản chiếu bỏ lỡ thay đổi kích thước nay khớp lại với kích thước terminal thay vì vẽ dấu nhắc bị lệch.
- 🧩 Các chip đã tắt trong cài đặt thanh công cụ soạn tin không còn xuất hiện sau nút More.

## v0.3.2 — 2026-11-16

- 🤖 Các phiên OpenCode v2 có thể dùng lại đổi tên bằng AI và dịch, và khi đổi tên bằng AI thất bại, thông báo sẽ nêu rõ lỗi thay vì báo agent không khả dụng.
- 🪐 Trong hội thoại Antigravity, Tải tin nhắn trước đó vẫn hoạt động sau khi agent thức dậy, thay vì không phản hồi khi bấm.

## v0.3.1 — 2026-11-16

- 🪐 Chế độ xem hội thoại của Antigravity nay hỗ trợ chuyển đổi mô hình và mức suy luận, theo dõi tác nhân phụ và tác vụ nền, lời nhắc tương tác `ask_question`, năm mức quyền, đổi tên bằng AI cùng thống kê lượt, tốc độ xuất và hạn mức sử dụng trong bảng Info.
- 🐋 Các phiên DeepSeek nay hỗ trợ tác vụ nền, nhập hình ảnh theo từng mô hình, mức sử dụng ngữ cảnh, đổi tên bằng AI, cấu hình URL và khóa API ngay cạnh ô nhập liệu, và xem chỉ đọc lịch sử `dsh` trước đây.
- 🤖 Các agent nay có thể đề xuất thao tác ứng dụng VelaTerm bằng `vapp` (bao gồm sắp xếp cây thanh bên với tham chiếu `$name`), mỗi thao tác hoặc lô thao tác hiển thị thành thẻ xác nhận trong chế độ xem hội thoại.
- 📁 Mục Tác vụ và Trò chuyện ở thanh bên trái hỗ trợ tạo nhóm, thêm mục từ menu ngữ cảnh vùng trống và kéo thả mục ra cấp cao nhất.
- 📦 Bản phát hành Windows nay có thêm gói zip portable cho cả bản đầy đủ và bản tối giản, và bản portable cập nhật từ trang tải xuống.
- 🇨🇳 Phần Cài đặt cho phép chuyển máy chủ cập nhật và tải xuống sang máy chủ phản chiếu tại Trung Quốc đại lục `velaterm.cn`.
- 🔍 Thanh trạng thái bổ sung điều khiển thu phóng giao diện hỗ trợ nhập trực tiếp phần trăm, và phần Cài đặt cho phép tìm kiếm và chọn riêng phông chữ cho giao diện và hội thoại.
- 📎 Tệp kéo từ Finder hoặc File Explorer nay có thể thả trực tiếp vào terminal, hội thoại và cây tệp dự án.
- 🍴 Phiên ZCode hỗ trợ rẽ nhánh từ phản hồi mới nhất mà không sửa vùng làm việc, hoàn tác từ tin nhắn mới nhất và đổi tên bằng AI, còn phiên Pi và OMP hỗ trợ tự hoàn thành lệnh gạch chéo.
- 📋 Menu ngữ cảnh của tin nhắn hội thoại có thêm mục Sao chép toàn bộ tin nhắn, ô nhập liệu có menu Cắt/Sao chép/Dán/Chọn tất cả kèm nhãn phím tắt, và tìm kiếm trong hội thoại sẽ quét toàn bộ bản ghi trước.
- 📊 Mục Usage trong bảng Info hiển thị các thanh hạn mức được nhóm theo chu kỳ đặt lại với thước chia 20 vạch cùng thời gian đặt lại riêng, và mặc định thu gọn các hạn mức Antigravity không phải Gemini.
- 🏷️ Menu ngữ cảnh của phiên có thêm Đặt trạng thái (Đã xem / Đang chờ), các phiên mới tạo vẫn hiển thị khi đang bật bộ lọc trạng thái, và `vspawn --title` đặt tiêu đề tùy chỉnh cho phiên tách nhánh và phiên lập kế hoạch.
- 🪟 `vartifact` neo tệp ngay cả khi mở từ thẻ nền, danh sách giới hạn thẻ nền mở rộng lên đến 512, và người xem liên kết chia sẻ công khai có thể mở rộng hoặc thu gọn cây bên trái cục bộ.
- ⌨️ Xác nhận tổ hợp IME bằng Enter trên macOS không còn gửi nhầm câu trả lời hay tìm kiếm trước khi hoàn tất, nhập liệu trên terminal từ xa ẩn gợi ý lịch sử nội tuyến của Zsh, và các cập nhật đồng bộ trên terminal không còn làm nhấp nháy khung nhìn.
- 🔔 Nhấp vào thông báo của cửa sổ từ xa trên macOS sẽ đưa thẳng cửa sổ đó lên trước mà không làm lóe cửa sổ chính trước, và mở lại ứng dụng sẽ khôi phục cửa sổ chính ngay cả khi chỉ có các cửa sổ từ xa đang mở.
- 🔧 Chuyển dự án sẽ xóa bộ lọc cây tệp, bộ chọn quyền lưu ngay mặc định khi chọn Set as default, đổi tên bằng AI hoạt động với các phiên rất dài, và tin nhắn đầu tiên trong phiên mới không còn nhấp nháy trước khi phiên bắt đầu.

## v0.3.0 — 2026-11-08

- 🔏 Bản macOS nay được ký bằng chứng chỉ của Vlinx Software, Inc. thay cho chứng chỉ trước đây, nên sau khi cập nhật có thể bạn cần cấp lại một số quyền của macOS, và các mục lưu trong Chuỗi khóa, như mật khẩu kết nối từ xa, cần được cho phép lại: khi được hỏi, hãy nhập mật khẩu đăng nhập và chọn “Luôn cho phép”.
- 🗂️ Phiên giờ được chia thành ba loại “Nhiệm vụ”, “Dự án” và “Trò chuyện”, chọn ở đầu trang “Phiên mới”, còn thanh bên trái được sắp xếp thành các bộ sưu tập cố định “Dự án”, “Terminal”, “Nhiệm vụ” và “Trò chuyện”, trong đó “Terminal” liệt kê mọi terminal đang chạy cùng các tác nhân được phát hiện trong đó.
- 🧭 Thanh hoạt động mới dọc theo cạnh trái giúp chuyển qua lại giữa “Dự án”, “Terminal”, “Nhiệm vụ”, “Trò chuyện”, “Phiên đã lưu trữ” và “Kho kiến thức”, đồng thời đặt “Cài đặt”, “Tài khoản”, “Phản hồi”, “Chia sẻ” và “Trung tâm trò chơi” ở phía dưới.
- 📦 Có thể lưu trữ toàn bộ một bộ sưu tập bằng “Lưu trữ bộ sưu tập” trong menu chuột phải, và khôi phục bất kỳ phiên nào trong đó sẽ đưa bộ sưu tập trở lại.
- 🆕 Trang “Phiên mới” cho phép chọn dự án, tác nhân, mô hình, mức suy luận và quyền trong một khung cài đặt phía trên ô nhập, và danh sách dự án có thể tạo, nhập hoặc sao chép dự án từ Git mà không cần rời khỏi trang.
- 🩺 Khi mở một cuộc hội thoại, VelaTerm kiểm tra xem tác nhân của cuộc hội thoại đó đã được cài đặt và đăng nhập hay chưa: nếu chưa, lời nhắc cài đặt hoặc bảng đăng nhập sẽ xuất hiện, và nút “Gửi” bị vô hiệu hóa cho đến khi tác nhân sẵn sàng.
- 🔧 Tác nhân chỉ được coi là đã cài đặt khi thực sự chạy được, nên bản cài đặt dở dang hoặc bản nâng cấp bị lỗi sẽ hiển thị hướng dẫn cài đặt, cài đặt một chạm chỉ hoàn tất khi tác nhân đã khởi động, và bản cập nhật khiến tác nhân không thể khởi động sẽ được báo là chưa hoàn tất.
- 🪟 Lệnh mới `vartifact <file|URL>` mở tệp trong một bảng bên cạnh cuộc hội thoại, có bản xem trước trực tiếp cho HTML và chế độ xem có thể chỉnh sửa cho Markdown, hình ảnh và mã, lưu bằng ⌘S, còn `vopen` giờ luôn mở một thẻ.
- 💤 Gợi ý chữ xám trên dòng trong terminal nay mặc định tắt, hoàn thành lệnh trở về “Chỉ Tab”; bản cập nhật này chuyển thiết lập “Trên dòng + Tab” hiện có sang “Chỉ Tab” một lần, và bạn có thể bật lại gợi ý trong phần cài đặt.
- ⌨️ Ở chế độ “Trên dòng + Tab”, thiết lập mới “Phím Tab” cho phép nhấn Tab để chấp nhận gợi ý chữ xám, nhấn Tab lần nữa để hoàn tác và liệt kê các kết quả khớp, đồng thời thanh tiêu đề terminal cho biết những phím có thể dùng trong lúc gợi ý đang hiển thị.
- 🎨 Khi chỉnh sửa dòng lệnh Zsh, phần văn bản đã gõ không còn bị chuyển sang màu xám, và phần mô tả của “Gợi ý lệnh” trong “Cài đặt” khớp với chế độ đang chọn.
- 📡 Hoàn thành lệnh bằng Tab qua kết nối từ xa chỉ cần một lượt khứ hồi.
- 💬 Các phiên ZCode hỗ trợ bổ sung chỉ dẫn bằng Option/Alt+Enter, và tin nhắn sẽ được thêm vào lượt đang chạy sau lần gọi công cụ tiếp theo.
- 🔑 ZCode 3.15 trở lên có thể đăng nhập bằng OAuth, và GLM Coding Plan đã mua không còn bị báo là không có hoặc đã dùng hết.
- 📥 Có thể nhập phiên từ Pi, OMP, ZCode và DeepSeek Harness, và hộp thoại “Nhập phiên” có thể lọc theo tác nhân.
- 🔤 Toàn bộ giao diện dùng phông Inter, còn mã, đầu ra công cụ, đường dẫn và terminal vẫn dùng JetBrains Mono, và thiết lập phông chữ giao diện đã được gỡ bỏ.
- 📚 Kho kiến thức hiển thị các mục trong một cột ở giữa, liệt kê các phiên đã lưu trữ dưới dạng cây gồm dự án, nhóm và phiên cha kèm chế độ xem “Theo ngày”, và cho phép cơ sở tri thức cục bộ chuyển đổi giữa dạng thẻ và dạng danh sách.
- 🔔 Trên macOS và Windows, khi nhấp vào một thông báo, chính cửa sổ đã gửi thông báo đó sẽ được đưa lên trước, nên thông báo từ một cửa sổ từ xa không còn kéo cửa sổ chính lên che mất cửa sổ đó.
- 📋 Trên macOS, thao tác dán không còn làm ứng dụng bị treo khi ứng dụng nguồn của bộ nhớ tạm ngừng phản hồi: VelaTerm sẽ dừng chờ sau 5 giây và thông báo cho bạn.
- 📝 Trong trình soạn thảo mã nguồn, “Chọn tất cả” từ menu macOS hoặc menu chuột phải sẽ chọn toàn bộ tệp, nên khi sao chép không còn thiếu các dòng nằm ngoài màn hình.
- 📏 Ô nhập không còn giãn ra rồi lại co vào sau khi bạn gửi tin nhắn.
- 📂 “Terminal”, “Nhiệm vụ” và “Trò chuyện” hiển thị nội dung ở dạng mở rộng, bất kể những gì đang được thu gọn trong “Dự án”.
- 🔄 Các phiên mới không còn đồng bộ thất bại với lỗi `cursor_expired` sau khi bạn mở cuộc hội thoại của một nhiệm vụ con.
- 🧯 Kết nối lại sau một thời gian dài mất kết nối với lượng dữ liệu tồn đọng lớn không còn khiến cuộc hội thoại bị kẹt với nút “Gửi” bị vô hiệu hóa.
- 🪞 Kết nối từ xa tới máy Windows dùng Cygwin hoặc Git Bash sẽ dùng ứng dụng VelaTerm cho máy tính đang chạy sẵn ở đó, nên gửi tin nhắn không còn thất bại khi ứng dụng đó đang chạy phiên.
- ⚡ Việc lập chỉ mục các cuộc hội thoại Codex dài chỉ còn tốn khoảng một nửa thời gian CPU so với trước.
- 🔗 Liên kết đến artifact của Claude sẽ mở trong trình duyệt mặc định của bạn.
- 🗄️ Nút “Phiên đã lưu trữ” đã được chuyển từ thanh thẻ sang thanh hoạt động.

## v0.2.15 — 2026-11-03

- 🆕 Thẻ phiên mới cho phép chọn dự án, tác nhân, mô hình, mức suy luận, quyền, chế độ xem và một worktree riêng ngay quanh ô nhập ở giữa, rồi bắt đầu phiên với nhiệm vụ đầu tiên của bạn; bạn có thể mở thẻ này từ “Phiên mới…” trong các menu tạo phiên mới, từ nút ngôi sao trên thanh thẻ hoặc từ khung giữa đang trống.
- 🐋 DeepSeek Harness (`dsh`) được bổ sung làm tác nhân chạy ở chế độ hội thoại, có thẻ công cụ, quá trình suy luận, yêu cầu cấp quyền, chuyển đổi mô hình và mức suy luận, mức sử dụng ngữ cảnh, cùng lịch sử được tiếp tục sau khi mở lại.
- 🧩 Copilot, Cursor, Kimi và Grok giờ đã có thể chạy ở chế độ hội thoại.
- 🤖 Zhipu ZCode được bổ sung làm tác nhân chạy ở chế độ hội thoại: khi ứng dụng máy tính ZCode đã được cài đặt, tác nhân này dùng tác nhân tích hợp sẵn của ứng dụng đó, và bạn có thể đăng nhập bằng Z.ai hoặc Zhipu BigModel, hoặc chuyển qua lại giữa hai nền tảng này, mà không phải rời khỏi cuộc hội thoại.
- 📊 Với các phiên ZCode, bảng Info hiển thị số token, tỷ lệ trúng bộ đệm và tốc độ tạo của lượt này, mức sử dụng ngữ cảnh, cùng mức sử dụng trong 5 giờ và hằng tuần của GLM Coding Plan.
- 📦 Có thể cài đặt ZCode (trên macOS và Windows) và DeepSeek Harness ngay trong cuộc hội thoại bằng “Cài đặt ngay”, và tin nhắn gửi không thành công sẽ được gửi lại khi quá trình cài đặt hoàn tất.
- ⬆️ Nhấn “Bản cập nhật” trên huy hiệu phiên bản của tác nhân sẽ mở một hộp thoại chạy lệnh cập nhật riêng của tác nhân đó và hiển thị đầu ra trực tiếp, kèm nút “Khởi động lại tác nhân” để cuộc hội thoại tiếp tục trên phiên bản mới.
- 🔌 Kết nối từ xa có nhiều terminal đang bận không còn bị ngắt liên tục sau khi kết nối lại.
- 🔄 Sau khi máy chủ từ xa khởi động lại, các phiên không còn bị kẹt ở trạng thái đang đồng bộ trong lúc terminal của chúng khởi động.
- 🔁 Khi một cuộc hội thoại đồng bộ không thành công, việc đồng bộ sẽ tự động được thử lại, và khu vực bên dưới ô nhập hiển thị trạng thái kèm nút “Thử lại”.
- 🐢 Kết nối SSH tới máy từ xa đang tải nặng không còn bị hết thời gian chờ trong lúc đợi máy chủ phản hồi.
- 🔗 “Kết nối lại ngay” trong cửa sổ từ xa sẽ dựng lại đường hầm SSH ngay lập tức thay vì chờ đến lần tự động thử lại tiếp theo.
- 🪟 Trên macOS và Windows, đóng cửa sổ chính sẽ yêu cầu xác nhận và vẫn giữ các cửa sổ từ xa đang mở; trên macOS, ứng dụng vẫn ở lại trên Dock, và khi mở lại cửa sổ chính, không gian làm việc đã lưu của bạn sẽ được khôi phục.
- 🧾 Các tệp đã thay đổi trong danh sách “This turn” và trong bảng Git mở diff trong một thẻ thay vì trong hộp thoại.
- ⌨️ “Gợi ý lệnh” trong terminal không còn bật lên khi bạn đang gõ: Zsh hiển thị lệnh khớp gần nhất trong lịch sử dưới dạng chữ xám ngay trên dòng, có thể chấp nhận bằng → hoặc End, và danh sách chỉ xuất hiện khi bạn nhấn Tab; bạn có thể chọn “Trên dòng + Tab”, “Chỉ Tab” hoặc “Tắt” trong Cài đặt.
- 💬 Trong bản xem trước Artifact, bạn có thể nhấp vào các phần tử trên trang để để lại bình luận cho phiên, và các tùy chọn được đánh dấu trên trang được liệt kê phía trên bản xem trước để bạn chuyển qua lại giữa chúng và chọn một tùy chọn.
- 🔍 Tìm kiếm trong hội thoại dùng tìm kiếm toàn văn, khớp với tất cả các từ bạn nhập theo bất kỳ thứ tự nào, và hiển thị “Không có kết quả” thay vì “Đang tải cuộc trò chuyện…” khi không có nội dung nào khớp.
- 🧰 Các kỹ năng đi kèm như vspawn và vrefer giờ được cài vào thư mục dùng chung `~/.agents/skills`, nhờ đó Pi, ZCode và DeepSeek Harness có thể sử dụng chúng, và Codex không còn liệt kê mỗi kỹ năng hai lần.
- 📋 Kết quả `/code-review` trong chế độ hội thoại hiển thị dưới dạng danh sách các phát hiện, kèm vị trí tệp có thể nhấp vào.
- 🌐 Khi một phiên tắt tính năng dịch câu trả lời, biểu mẫu câu hỏi có nút “Dịch” để chỉ dịch riêng biểu mẫu đó.
- ✂️ Có thể chọn và sao chép câu hỏi cùng các tùy chọn trên biểu mẫu câu hỏi.
- 🌳 Cây phiên đặt các nhóm và phiên cha thuộc một worktree, kể cả những phiên được khởi động trực tiếp trong thư mục worktree, vào dưới hàng của worktree đó.
- 🌲 Các nhóm lồng nhau dùng worktree của nhóm cha gần nhất có worktree khi tạo phiên mới, thực hiện thao tác Git và hợp nhất.
- 🔎 Đổi tên một mục trong lúc cây phiên đang được lọc không còn khiến mục đó biến mất khỏi kết quả.
- ⏳ Khi OpenCode chạm đến giới hạn sử dụng, một dòng lỗi duy nhất sẽ nêu rõ giới hạn đó, và nếu OpenCode cho biết thời điểm đặt lại, cuộc hội thoại sẽ tự động tiếp tục sau khi giới hạn được đặt lại.
- 📸 Lớp phủ chụp màn hình xuất hiện nhanh hơn sau khi bạn nhấn phím tắt.
- 🚀 Cửa sổ hiển thị khung bố cục ngay khi vừa mở, và lượng mã cần tải khi khởi động giảm xuống còn chưa đến một nửa.
- ⚡ `vspawn --yes` tạo phiên con trực tiếp mà không hiển thị thẻ khởi chạy.
- 🛡️ Kiểm toán mã nguồn dùng Codex Security 0.8.2 và có thể chạy với DeepSeek, đồng thời biểu mẫu kiểm toán và biểu mẫu “Thêm vào kho kiến thức” dùng cùng các trường tác nhân, mô hình và mức suy luận như khi tạo phiên mới, và chấp nhận cả những mô hình không có trong danh sách.
- 🌗 Trên macOS, khi giao diện được đặt theo hệ thống, thanh tiêu đề chuyển sang màu tối cùng với phần còn lại của cửa sổ.
- 📥 Cài đặt một chạm chỉ báo hoàn tất sau khi lệnh cài đặt đã chạy xong, và bản cài đặt Zoo Code chưa hoàn chỉnh được xem là chưa cài đặt thay vì làm ứng dụng gặp sự cố khi khởi động.
- 🖥️ Chuyển một phiên sang chế độ terminal không còn thất bại với lỗi “The initial task was already claimed”.
- 🧟 Các phiên không còn báo “The previous agent is still running” sau khi ID tiến trình của tác nhân cũ được một chương trình khác sử dụng lại.
- 🧯 Sau khi trình duyệt kết nối lại, các cuộc hội thoại không còn giữ lại dòng TransportError từ lần mất kết nối.
- 🪞 Khi bật phản chiếu, việc mở và đóng thẻ không còn biến các phiên ở chế độ hội thoại thành phần giữ chỗ “Đã khôi phục từ không gian làm việc đã lưu”.
- 📜 Các cuộc hội thoại Claude có chứa câu trả lời bị loại bỏ đã tải lịch sử bình thường trở lại.
- 🧠 Các mô hình Claude tích hợp sẵn nhưng không có trong danh mục mô hình của website vẫn xuất hiện trong biểu mẫu tạo phiên mới và biểu mẫu khởi chạy.

## v0.2.14 — 2026-10-23

- 🔌 Kết nối từ xa không còn ngắt và kết nối lại mỗi giây khi đang mở nhiều cuộc hội thoại dài, nên các cuộc hội thoại đó lại mở được bình thường.
- ⏹️ Khi đang kết nối SSH và WSL, nút “Dừng” sẽ hiện ra để bạn dừng ở bất kỳ giai đoạn nào, kể cả khi đang chuẩn bị máy chủ; trong lúc kết nối, nút “Hủy” trong hộp thoại mật khẩu cũng dừng kết nối.
- 🌿 Cây phiên và nhãn nhánh không còn làm dồn ứ các tiến trình Git trong kho lớn, và các lượt đọc Git chạy nền sẽ dừng sau 30 giây thay vì bị treo.
- 🧩 Bảng Git làm mới nhanh hơn nhiều trong các kho có submodule: chỉnh sửa bên trong một submodule không còn khiến submodule đó xuất hiện trong kho cha, còn submodule trỏ tới commit mới vẫn được liệt kê.
- 📁 Có thể kéo nhóm sang dự án khác cùng với các nhóm lồng nhau và phiên bên trong, và sau đó các phiên này sẽ khởi động trong thư mục của dự án mới.
- ⏳ Khi mở một cuộc hội thoại dài, chỉ báo nhỏ “Đang tải cuộc trò chuyện…” sẽ hiện ra thay cho “Lịch sử vẫn đang được lập chỉ mục”.
- 🖱️ Menu ngữ cảnh của phiên hiển thị “Dừng tiến trình” khi tiến trình của phiên đang chạy, kể cả tiến trình được khởi động từ một máy khách khác, và ẩn mục này khi tiến trình đã kết thúc.

## v0.2.13 — 2026-10-22

- 📱 Trên điện thoại, các tác tử chạy ở chế độ terminal mở thẳng vào terminal, kèm ô nhập nổi để soạn hoặc đọc chính tả cả tin nhắn; các nút nhỏ “Bản ghi” và “Terminal” ở đầu trang dùng để chuyển qua lại giữa hai màn hình, và bản ghi không còn gợi ý chuyển sang chế độ hội thoại.
- 🔑 Qua kết nối chia sẻ, chủ sở hữu máy chủ có thể mở terminal của các tác tử chạy ở chế độ terminal và nhập vào đó, danh sách phiên cũng hiển thị các tác tử không có chế độ hội thoại như Kiro; tài khoản được mời vẫn chỉ xem bản ghi ở dạng chỉ đọc.
- 🌐 Dịch thủ công một câu trả lời trong phiên đang nhàn rỗi sẽ hiển thị bản dịch thay vì thông báo “Không thể dịch”.
- 📜 Khi bạn cuộn lên trong một cuộc hội thoại dài, câu trả lời mới không còn bị giữ lại sau “Tải các tin nhắn mới hơn”, và khi cuộn xuống từ lịch sử cũ hơn, các tin nhắn mới hơn sẽ tự động được tải.
- 🧭 Giao diện điện thoại không còn tùy chọn “Chuyển sang giao diện máy tính”, và các điện thoại đã chuyển trước đó sẽ tự động quay lại giao diện điện thoại.
- 🧹 Bản ghi chạy của `vrun` được tự động xóa 24 giờ sau khi tác vụ kết thúc.

## v0.2.12 — 2026-10-20

- 🛑 Dừng một lượt của Claude trong chế độ hội thoại có hiệu lực ngay, và tin nhắn tiếp theo được gửi đi luôn, kể cả khi máy tính đang tải nặng.
- 🪟 Phím tắt menu như Cmd+D và thao tác nhấn vào thông báo chỉ tác động đến cửa sổ tương ứng, nên cửa sổ từ xa không còn bị chia cùng cửa sổ chính.
- 🔎 Tìm kiếm toàn cục trả về kết quả ngay cả khi việc lập chỉ mục chưa xong và cho biết còn bao nhiêu phiên đang được lập chỉ mục.
- ⚡ Tìm kiếm toàn cục lập chỉ mục các cuộc hội thoại Claude, Codex, Pi và OMP trực tiếp từ tệp, nhanh hơn nhiều và không còn chiếm bộ nhớ đệm lịch sử hội thoại; mở một kết quả sẽ đưa bạn đến đúng tin nhắn đó.
- 🧠 Lịch sử hội thoại được đọc trực tiếp từ bản ghi gốc của tác nhân thay vì một bản sao riêng trên đĩa, và các thư mục `chat-index`, `chat-spool` được xóa khi khởi động để giải phóng dung lượng đĩa.
- 📱 Trên điện thoại, các phiên chạy ở chế độ terminal gợi ý chuyển sang chế độ hội thoại; sau khi bạn xác nhận, ứng dụng máy tính cũng chuyển phiên đó.
- 👀 Kết nối chia sẻ liệt kê các phiên chạy ở chế độ terminal ở dạng chỉ đọc, và chỉ chủ sở hữu máy chủ mới có thể chuyển chúng sang chế độ hội thoại.
- 🌐 Cài đặt dịch có thêm tùy chọn “Bật dịch theo mặc định”, quyết định trạng thái dịch ban đầu của các phiên chưa lưu lựa chọn.
- 🌳 Cây phiên gom các phiên dùng cùng một worktree vào dưới một hàng worktree.
- 📄 Các câu trả lời ngắn trong chế độ hội thoại, kể cả tin nhắn có hình ảnh, không còn hiện liên kết “Đọc toàn bộ nội dung”.
- 🔕 Nút xóa tất cả huy hiệu thông báo được chuyển sang đầu bên trái thanh dưới cùng của cây phiên.
- 🤖 Hộp thoại tạo phiên mới và tiếp tục phiên hiển thị biểu tượng của từng tác nhân trong danh sách loại tác nhân, và danh sách quyền mở lên trên khi phía dưới không đủ chỗ.
- 🩹 Chế độ hội thoại không còn báo lịch sử có bản ghi bị lỗi khi bộ nhớ lưu trữ đang bận, và sẽ tiếp tục tải ngay sau đó.
- 📝 Trong trình soạn thảo Markdown, Backspace và Shift+Tab bỏ đánh số của một mục danh sách trống hoặc của đoạn văn không đánh số nằm trong danh sách.
- 🔵 Chip “Tác vụ” trong chế độ hội thoại chuyển sang màu lục lam, màu mà cây phiên dùng cho công việc chạy nền, khi vẫn còn tác vụ nền đang chạy; trong danh sách tác vụ, các tác vụ đang chạy cũng hiện màu lục lam kèm nhãn “Đang chạy”.
- 🗑️ Khi xóa một phiên, ứng dụng không còn đề nghị xóa các git worktree; để xóa worktree, hãy dùng “Xóa worktree…”.
- 🔁 Trạng thái dịch được cập nhật khi có thay đổi thay vì mỗi 10 giây, và cài đặt dịch kiểm tra lại các tác nhân đã cài đặt mỗi lần được mở.
- 💤 Bảng Info tạm dừng lấy mẫu tài nguyên tiến trình khi cửa sổ đang ẩn.
- ⏱️ Chỉ báo đang làm việc và bộ đếm thời gian của lượt trong chế độ hội thoại không còn biến mất hoặc còn sót lại khi một lượt bắt đầu hay kết thúc trong lúc bạn chuyển phiên.
- 🔗 `vrefer` đánh số tin nhắn giống `vsearch`, và với các phiên Codex được rẽ nhánh, `vrefer` cùng tìm kiếm toàn cục đều bao gồm lịch sử của cuộc hội thoại gốc.

## v0.2.11 — 2026-10-18

- 🧪 Bản xem trước HTML thử nghiệm mở cạnh cuộc hội thoại hoặc trong thẻ, cập nhật khi tệp thay đổi và có thao tác với mã nguồn, bảng điều khiển và phiên bản; việc nghiệm thu trên ứng dụng gốc và các nền tảng vẫn chưa hoàn tất.
- 📜 Hội thoại dài tải các tin nhắn cũ theo trang và mở rộng nội dung dài khi cần, còn hội thoại trực tiếp của Claude và Codex không còn hiển thị trùng tin nhắn hay công cụ.
- 🔎 Tìm kiếm toàn cục cập nhật hội thoại đã thay đổi nhanh hơn, tiếp tục lập chỉ mục sau gián đoạn và bỏ qua hội thoại không đọc được khi tệp gốc chưa thay đổi.
- 📊 Nhấn vào số tệp thay đổi trong bảng Info sẽ mở danh sách tệp đã sửa trong lượt này cùng số dòng thêm và xóa nếu có dữ liệu.
- 🗂️ Hội thoại lưu trữ hiển thị thành các hàng gọn theo dự án, nhóm và phiên cha ban đầu, có thể thu gọn từng dự án hoặc mở rộng và thu gọn tất cả.
- 🧩 Kỹ năng từ plugin của tài khoản Codex xuất hiện trong gợi ý hoàn thành và có thể dùng phím mũi tên để chọn trong menu.
- ⌨️ Trên Windows và Linux, Ctrl+Shift+C sao chép văn bản đã chọn trong terminal và có thể đổi tại Cài đặt ▸ Phím tắt.
- 🧹 Sau khi chạy `/clear` trong terminal Claude, mở lại phiên hoặc chuyển sang chế độ hội thoại sẽ không khôi phục cuộc hội thoại đã xóa.
- 📏 Bảng Info hiển thị giới hạn ngữ cảnh của mô hình cho hội thoại OpenCode.
- 🌐 Tính năng dịch bổ sung Bing Translator không cần khóa API, cài đặt ngôn ngữ gọn hơn và dịch trước khi gửi lại tin nhắn đã chỉnh sửa trong Claude và Codex.
- 🔤 Bản dịch hiện có vẫn hiển thị sau khi đổi công cụ hoặc mô hình dịch và có thể được dịch lại.
- ⏱️ `vrun` báo tiến độ mỗi 180 giây với mã thoát 75, cho phép chờ tiếp bằng `--wait` và ngăn dùng lại nhãn của tác vụ đang chạy.
- 🧵 Phản hồi Claude được kích hoạt khi tác vụ nền hoàn tất có bản tóm tắt tác vụ và ranh giới hội thoại riêng, kể cả trong lịch sử.
- ⚠️ Chuyển giữa chế độ terminal và hội thoại sẽ yêu cầu xác nhận khi có tác vụ nền đang chạy.
- 🏠 Phiên chưa có thư mục làm việc hoặc có thư mục không còn tồn tại sẽ khởi động trong thư mục chính ở cả hai chế độ.
- 🪟 Trên Windows, khởi động VelaTerm hoặc mở bảng kết nối không còn yêu cầu cài WSL khi chưa đăng ký bản phân phối nào.
- 🔐 Các lần đăng nhập từ xa thất bại vẫn tính vào giới hạn thử lại dù kết nối đóng trong khi xác minh mật khẩu.
- 🏷️ Huy hiệu phiên bản của tác nhân hiển thị rõ liên kết `Update: vX` khi có phiên bản CLI mới hơn.
- 🔵 Chỉ báo tác vụ nền luôn sáng màu lục lam, còn chấm trạng thái được giữ ở thẻ và thanh bên thay vì tiêu đề ngăn.
- ✍️ Viền ô nhập hội thoại rõ hơn và có đường bao ngoài khi được chọn, còn giá trị trong bảng Info của giao diện tối có độ sáng bằng nhãn.
- 🌿 Nút sao chép dự án dùng biểu tượng nhánh kèm dấu dự án.

## v0.2.10 — 2026-10-13

- 🧩 Hỗ trợ OpenCode v2 bên cạnh v1, và danh sách mô hình tải đúng với OpenCode v2.0.26.
- 🏷️ Tiêu đề phiên hiển thị phiên bản CLI của tác nhân; khi có bản mới hơn, số phiên bản sẽ dẫn tới hướng dẫn nâng cấp chính thức.
- 🗂️ Bảng Git hiển thị tối đa 1.000 tệp thay đổi và đề xuất thêm các thư mục lớn như `node_modules` vào `.gitignore`.
- 🔤 Bảng Git hiển thị đúng tên tệp có ký tự ngoài ASCII; thao tác stage, bỏ stage và hủy thay đổi chỉ áp dụng cho đúng các tệp bạn chọn, và các xung đột được xếp thành nhóm riêng.
- 📜 Lịch sử Git giữ nguyên phạm vi đã tải, các mục đã mở rộng và vị trí cuộn khi làm mới.
- 🌿 Nhánh hiển thị ở bảng bên phải, thanh trạng thái, tiêu đề terminal và thanh bên được cập nhật ngay khi bạn chuyển nhánh, không cần khởi động lại.
- 📁 Cây tệp tự động làm mới các thư mục đang mở và đánh dấu thư mục có thay đổi Git.
- 🧹 Windows: bản tự cập nhật không còn để lại trình cài đặt trong thư mục Temp, và phần còn sót từ các lần cập nhật trước sẽ được xóa.
- 🪝 Windows: Codex, Crush, Kiro, Cursor, Kimi, Antigravity, Copilot và Grok báo trạng thái phiên trực tiếp cho VelaTerm, không qua script PowerShell.
- 🖱️ Windows: các chương trình terminal toàn màn hình như vim nhận được thao tác nhấp và cuộn chuột; con lăn chuột không còn bị biến thành phím mũi tên.
- 🕘 Terminal zsh lại đọc và ghi đúng tệp `~/.zsh_history` của bạn, nên `history` và phím mũi tên lên hiển thị cả các lệnh từ terminal khác.
- 🖥️ Phiên Claude và Codex mới mở ở chế độ hội thoại; các tác nhân khác mặc định mở trong terminal.
- 🚀 `vspawn` hỗ trợ `--pi` và `--agent <tên>`, có thể khởi chạy bất kỳ tác nhân nào nhận tác vụ.
- ⏱️ Nếu danh sách mô hình chưa tải được sau 30 giây, ứng dụng sẽ hiển thị lỗi kèm Retry.
- 🗑️ Có thể xóa các cấu hình đặt sẵn đã lưu trong Cài đặt ▸ Tác nhân.
- ⌨️ Chú thích của nút chụp màn hình hiển thị phím tắt hiện tại, và biểu tượng dễ phân biệt hơn với nút chia sẻ.
- 🧭 Bảng bên phải lại chuyển được từ Kiến thức sang Thông tin và các thẻ khác.
- ✍️ macOS: gõ `/` trong terminal bằng bộ gõ không còn bị nhập hai lần.

## v0.2.9 — 2026-10-07

- ✨ Tính năng đổi tên bằng AI ghi nhớ mô hình và mức độ suy luận đã chọn cho từng tác nhân.
- ⛔ Có thể hủy tạo tiêu đề bằng AI bằng Cancel, Esc hoặc nhấp bên ngoài hộp thoại, rồi thử tạo lại sau đó.
- 🧭 Quy trình Plan/Execute mới mặc định tắt vai trò Review độc lập và cho phép bật trong hộp thoại khởi chạy hoặc bằng `--review` khi cần.
- 🤖 Bộ chọn mô hình Chat hiển thị trạng thái đang tải, lỗi và danh sách trống cùng Retry; các lựa chọn mô hình Codex phù hợp với tài khoản và cấu hình của phiên hiện tại.
- 📊 Bảng Info hiển thị tốc độ đầu ra trung bình ước tính, bao gồm token suy luận được báo cáo, hoặc dấu gạch ngang khi không thể ước tính.
- 🩺 Cài đặt nâng cao cung cấp tùy chọn chẩn đoán độ trễ nhập liệu với ngưỡng có thể điều chỉnh, không ghi lại văn bản đã nhập.
- ✂️ Công cụ chụp màn hình thử nghiệm có nút trên thanh tiêu đề ở các nền tảng máy tính Tauri được hỗ trợ, kể cả khi phím tắt bị tắt.
- 🌬️ Các chỉ báo màu lục lam cho tác vụ nền dùng cùng hiệu ứng sáng tối nhịp nhàng trong cây phiên, bộ lọc trạng thái và thanh trạng thái.
- 📁 Nhóm được tạo khi bộ lọc trạng thái đang bật vẫn hiển thị cho đến khi làm mới trạng thái hoặc đổi bộ lọc, miễn là cũng khớp với tìm kiếm theo tên.
- 🎨 Nhật ký lệnh chạy nền hiển thị màu sắc, kiểu chữ và dòng tiến độ cuối cùng; thanh thực thi không còn che chỉ báo tiêu điểm của khung.

## v0.2.8 — 2026-10-06

- 🪟 Windows: khi quay lại cửa sổ, tiêu điểm bàn phím được giữ nguyên nếu đã nằm trong trang.

- 🛡️ Windows: phần mềm diệt virus Huorong không còn nhận diện VelaTerm và vela-server là `Trojan/MSIL.ShellLoader.q`. Đây là một cảnh báo nhầm: để chạy lệnh shell từ chế độ hội thoại, VelaTerm tạo mỗi tiến trình ở trạng thái tạm dừng rồi mới cho chạy tiếp, đây cũng là chuỗi lệnh gọi mà phần mềm độc hại dùng để chèn mã. Giờ đây các tiến trình được khởi chạy theo cách thông thường và đoạn mã gây ra cảnh báo nhầm đã được gỡ bỏ.

- 🔕 Windows: khi tạo phiên mới và làm mới danh sách mô hình, VelaTerm không còn chạy PowerShell ở chế độ nền; trạng thái phiên Cursor nay được xác định dựa trên đầu ra của terminal nên có thể kém chính xác hơn một chút.

- ⛔ Windows: trong chế độ hội thoại, nội dung nhập bắt đầu bằng `!` không còn được chạy như lệnh shell; một thông báo sẽ hiển thị và nội dung nhập được giữ lại, còn các lệnh đã chạy trong lịch sử vẫn hiển thị bình thường.

- 🔐 Khi kết nối SSH tới máy chủ Windows dùng máy chủ OpenSSH tích hợp sẵn, VelaTerm không còn khởi chạy PowerShell bằng `-EncodedCommand`.

- 🚀 Phiên tác nhân TUI khởi động bình thường ngay cả khi PATH dài, không còn hiển thị lệnh khởi chạy bị cắt cụt trong terminal.

- ⬇️ Phiên tác nhân TUI tự cuộn xuống cuối khi một lượt kết thúc hoặc tác nhân yêu cầu phê duyệt, trừ khi bạn đang xem đầu ra trước đó.

- 💾 Tính năng khôi phục hội thoại thử nghiệm của v0.2.7 đã bị gỡ bỏ: Chat không còn hiển thị tin nhắn Saved submission trùng lặp hay thông báo gián đoạn, và các tin nhắn trong hàng đợi chưa gửi không còn được giữ lại sau khi khởi động lại.

- 🔁 Quy trình lập kế hoạch và thực thi có thêm vai trò Review độc lập tùy chọn, được bật theo mặc định cho quy trình mới, với tác nhân, mô hình và mức suy luận riêng; `vspawn --plan-execute` hỗ trợ `--review`, `--no-review`, `--review-agent`, `--review-model` và `--review-effort`.

- 🏷️ "Đổi tên bằng AI…" hiển thị hộp xác nhận trước và cho phép chọn tác nhân, mô hình và mức suy luận cho lần đổi tên đó; hộp thoại hiển thị ở giữa ngay trong lúc tải các tùy chọn.

- 🔍 Có thể kéo phiên, nhóm và dự án khi đang bật tìm kiếm theo tên, lọc theo trạng thái hoặc lọc theo dấu.

- ➕ Khi đang bật lọc theo trạng thái, phiên mới tạo vẫn nằm dưới nhóm hoặc phiên cha của nó cho đến khi bạn làm mới trạng thái hoặc thay đổi bộ lọc.

- 🪟 Cửa sổ ứng dụng mặc định mở lớn hơn, theo vùng khả dụng của màn hình, và cửa sổ kết nối mở ở giữa màn hình chứa cửa sổ chính.

- 🎨 Bộ sưu tập dùng biểu tượng mới dạng các lớp xếp chồng, biểu tượng trên thanh tiêu đề tối được làm dịu đi một chút, bốn nút của thanh bên trống có cùng độ rộng và các hộp thoại biểu mẫu dùng chung một kiểu nhãn.

---

## v0.2.7 — 2026-10-05

- 🪐 Antigravity được thêm vào chế độ hội thoại dưới dạng tác nhân thử nghiệm, hỗ trợ văn bản, công cụ, hàng đợi tin nhắn và lịch sử gốc; hình ảnh, chỉ dẫn trong lúc trả lời, phê duyệt tương tác, phân nhánh và quay lui vẫn chưa được hỗ trợ, còn việc kiểm chứng khôi phục đầy đủ trên mọi nền tảng vẫn đang chờ hoàn tất.

- 🗂️ Bộ sưu tập có thể chứa bộ sưu tập con, dự án và nhóm phiên, được tạo hoặc nhập từ không gian làm việc, đồng thời giữ lại các dự án và phiên đã lưu trữ khi bị xóa.

- ⚠️ Không được dùng phiên bản cũ với cơ sở dữ liệu đã chuyển thư mục thành bộ sưu tập; để hạ cấp, cần khôi phục bản sao lưu được tạo trước khi chuyển đổi.

- 🏷️ Đổi tên thông minh đặt tên phiên theo nội dung hội thoại bằng thiết lập của tác nhân hiện tại và cho phép chọn tác nhân khi không thể dùng thiết lập đó.

- 🌱 Phiên mới sử dụng môi trường shell mới nhất và các tác nhân vừa cài đặt mà không cần khởi động lại VelaTerm.

- 💾 Sau khi khởi động lại, tính năng khôi phục hội thoại thử nghiệm khôi phục tin nhắn, hình ảnh và nội dung trong hàng đợi đã lưu, đồng thời tạm dừng công việc bị gián đoạn cho đến khi người dùng chủ động tiếp tục; việc nghiệm thu đầy đủ trong môi trường gốc và trên mọi nền tảng vẫn đang chờ hoàn tất.

- 📸 Chụp màn hình thử nghiệm trong ứng dụng Tauri trên macOS và Windows cho phép chọn vùng, chú thích, sao chép hoặc lưu PNG gốc; việc nghiệm thu ứng dụng gốc vẫn đang chờ hoàn tất, còn Electron, trình duyệt và chế độ xem từ xa chưa được hỗ trợ.

- 🧵 Các thẻ tác vụ nền của Claude hiển thị toàn bộ lịch sử hội thoại gốc, bao gồm các lệnh gọi công cụ song song.

- 🖼️ Mỗi tin nhắn hội thoại có thể chứa tối đa 20 hình ảnh, với giới hạn 5 MiB cho mỗi hình.

- 📍 Các dấu mốc tin nhắn cho phép xem trước nội dung và chuyển thẳng đến tin nhắn trước đó của người dùng.

- 🧭 Bộ chọn thư mục cho dự án, sao chép kho mã và Lưu thành đều hỗ trợ chỉnh sửa đường dẫn và tự động hoàn thành vị trí.

- 🪪 `vself` đọc thiết lập đã lưu của phiên và quan hệ cha-con, còn `vflow list` liệt kê các quy trình lập kế hoạch và thực thi liên quan mà không thay đổi chúng.

- ⌨️ Chọn tất cả trong terminal có thể được cấu hình trong phím tắt, mặc định là Cmd+A trên macOS và Ctrl+Shift+A trên nền tảng khác, và chỉ áp dụng khi terminal có tiêu điểm.

- 🐚 Tự động hoàn thành của Bash hỗ trợ đường dẫn bắt đầu bằng `~`, và các phiên bản Bash cũ mở phiên mà không gặp lỗi PS0.

- 🛑 Hook của tác vụ con không còn thay đổi trạng thái hội thoại của phiên cha, và đóng thẻ hội thoại sẽ dừng tiến trình Chat đang chạy của thẻ đó.

- 🪟 Windows khôi phục tiêu điểm bàn phím của terminal khi quay lại cửa sổ và không còn hiển thị đường xanh trong lúc nhập ghép chữ tiếng Trung.

- 🎨 Giao diện tối cổ điển có độ tương phản rõ hơn, biểu tượng máy tính theo giao diện hệ thống, biểu tượng dự án có màu xanh và hàng bộ sưu tập không còn hiển thị số dự án.

- 📚 Menu phiên và bộ sưu tập dùng nhãn rõ ràng hơn cho thao tác thêm vào cơ sở tri thức.

- 🌐 Khi truy cập VelaTerm qua HTTP thông thường trong mạng cục bộ, trang mở bình thường.

- 🌍 Kiểm tra cập nhật gửi kèm ngôn ngữ giao diện để hiển thị ghi chú phát hành tương ứng, và dịch vụ cập nhật hỗ trợ trình cập nhật Electron trên Linux.

- 🧰 Tên tác nhân Kimi Code và Grok Build không còn kèm số phiên bản mô hình.

---

## v0.2.6 — 2026-09-30

- 🐧 Phiên bản Linux nay được xây dựng trên Electron. AppImage giữ nguyên tên tệp và dữ liệu của bạn, không còn yêu cầu WebKitGTK hay libfuse2, và các bản đã cài đặt có thể cập nhật lên qua trình cập nhật tích hợp.

- 🛰️ Các máy không thể kết nối qua SSH, chẳng hạn WSL trên một máy tính khác hoặc một container Docker, có thể liên kết với tài khoản của bạn sau khi cài `vela-server` bằng một lệnh duy nhất, rồi xuất hiện trong danh sách Remote để trò chuyện với AI. Khi chủ sở hữu cấp quyền truy cập đầy đủ trên máy chủ, ứng dụng máy tính còn có thể dùng terminal, tệp và bảng Git của máy đó.

- 📂 Thư mục được kéo vào thanh bên từ Finder, File Explorer hoặc trình quản lý tệp trên Linux sẽ được thêm thành dự án.

- 📝 Trình soạn thảo Markdown bổ sung các phím tắt giống Typora cho tiêu đề, danh sách, khối mã và bảng, tự động đóng ngoặc và dấu nháy, Cmd/Ctrl+nhấp để mở liên kết, chế độ tập trung và chế độ máy đánh chữ, cùng số từ và số ký tự trên thanh trạng thái. Front matter YAML hiển thị trong một ô riêng phía trên tài liệu và được giữ nguyên nếu bạn không chỉnh sửa.

- 🗃️ Khi một thư mục không phải là kho Git nhưng chứa nhiều kho, bảng Git cung cấp ô chọn kho và thao tác trên kho đã chọn.

- ⏳ Trong chế độ hội thoại, phiên đã trả lời xong nhưng vẫn còn tác vụ nền đang chạy sẽ hiển thị trạng thái mới "Đang chạy nền" với chấm màu lục lam, thay vì vẫn ở trạng thái "Đang làm việc". Các phiên chạy tác vụ dài bằng `vrun` cũng hiển thị trạng thái này.

- 🍴 Trong chế độ hội thoại, phiên được phân nhánh sẽ bắt đầu cuộc hội thoại riêng ở lần chạy đầu tiên, và phiên gốc không còn nhận tin nhắn của nó.

- 🛡️ Trong chế độ hội thoại, nhãn chế độ của phiên Claude đi theo chế độ quyền mà Claude thực sự đang dùng, ví dụ sau khi chuyển sang chế độ Plan, và thẻ cấp quyền hiển thị lý do Claude đưa ra khi hỏi.

- 📏 Ô nhập trong chế độ hội thoại có thể thay đổi chiều cao bằng cách kéo cạnh trên, và nhấp đúp vào cạnh để khôi phục chiều cao mặc định. Chiều cao áp dụng cho mọi khung và được giữ lại sau khi khởi động lại.

- 🗂️ Khi chọn nhiều thư mục trên thanh bên, menu chuột phải cho phép lưu trữ các thư mục đó cùng các phiên bên trong.

- 📚 Trên thanh bên, bộ sưu tập luôn nằm phía trên các dự án.

- 🧠 Khi một bản ghi xử lý của cơ sở tri thức chỉ tạo một mục, tiêu đề của bản ghi sẽ mở thẳng mục đó, và các nút mục hiển thị tiêu đề mục thay cho số thứ tự.

- 📊 Bảng Info hiển thị đúng giới hạn ngữ cảnh cho các mô hình Claude mới như Opus 5.5, thay vì 200k.

- 🎨 Thay đổi nhỏ: ba tùy chọn mở trong khung chia ở menu chuột phải của phiên được gom vào menu con "Mở trong khung chia", hộp xác nhận thoát cho biết các cửa sổ từ xa đang mở cũng sẽ đóng theo, và danh sách thả xuống trong biểu mẫu đóng ngay khi chọn một mục.

---

## v0.2.5 — 2026-09-28

- 🐧 Ứng dụng máy tính Windows hỗ trợ mở không gian làm việc riêng trong WSL1 và WSL2, sử dụng tác tử, tệp và lịch sử phiên của bản phân phối Linux đã chọn.

- 🔄 Không gian làm việc WSL cho phép kết nối lại sau khi máy chủ dừng; khi đóng cửa sổ, bạn có thể dừng máy chủ hoặc giữ các phiên tiếp tục chạy.

- 🌐 Phiên Claude có thêm tùy chọn “Chrome” ở khung nhập để bật hoặc tắt Claude in Chrome mà không cần khởi động lại cuộc trò chuyện. Mỗi phiên lưu lựa chọn riêng, phiên chưa chọn sẽ dùng giá trị mặc định.

- 📟 Thẻ của tác vụ shell chạy nền hiển thị lệnh đang chạy và đầu ra mới nhất, được cập nhật trong khi tác vụ đang chạy.

- 🧩 Khi chưa cài Kỹ năng Vela, thanh trạng thái hiển thị mục cài đặt. Hộp thoại mô tả từng kỹ năng, cho phép cài đặt ngay hoặc tắt lời nhắc.

- 🪪 Phiên con tạo bằng `vspawn` nhận ID của phiên cha qua `VLX_PARENT_SESSION_ID`, nhờ đó tác tử có thể liên lạc với phiên cha bằng `vrefer` và `vtell`. Lệnh mới `vself` hiển thị phiên hiện tại và các phiên cấp trên.

- 🖥️ AppImage cho Linux không còn mở cửa sổ trống trên các bản phân phối mới như Fedora 44.

- 🎨 Thay đổi nhỏ: “Tác vụ nền” mặc định hiển thị bên dưới khung nhập và vẫn nằm trong menu “Thêm” nếu bạn chuyển lại vào đó; khi không mở được liên kết, thông báo sẽ hướng dẫn nhấp chuột phải để sao chép địa chỉ.

---

## v0.2.4 — 2026-09-26

- 📋 Sao chép từ cuộc hội thoại sẽ cho đúng phần văn bản hiển thị trên màn hình: mã nội dòng không kèm dấu huyền ngược, phần nhấn mạnh không kèm dấu sao, liên kết chỉ lấy chữ, khối mã không kèm hàng rào, ô bảng ngăn cách bằng ký tự tab, danh sách giữ nguyên dấu đầu dòng đang thấy. Bản có định dạng vẫn được đưa vào bộ nhớ tạm cùng lúc, và menu chuột phải có thêm "Sao chép dạng Markdown" để lấy mã nguồn Markdown của vùng chọn.

- ⏳ Tùy chọn tự động chạy tiếp sau khi hạn mức sử dụng được đặt lại nay bật sẵn. Nếu bạn từng tự thay đổi tùy chọn này, lựa chọn của bạn được giữ nguyên.

- ↩️ Việc quay lui cuộc hội thoại không còn bị chặn bởi tác vụ đã kết thúc: tác vụ chạy ở tiền cảnh được coi là xong khi lượt của nó kết thúc, và tiến độ đến sau đó không đánh dấu nó đang chạy trở lại. Khi thực sự còn tác vụ nền đang chạy, thông báo sẽ nêu tên tác vụ đó.

- 🧹 Các luồng agent con của Codex không còn xuất hiện trong danh sách lịch sử phiên, giống như sidechain của Claude.

- ⌨️ Tự động hoàn thành trong terminal: sau khi dùng phím mũi tên di chuyển qua các gợi ý, phím Enter nhận gợi ý đang chọn giống như phím Tab. Enter vẫn được chuyển cho shell nếu bạn chưa di chuyển lựa chọn, nếu bạn tiếp tục gõ sau khi chọn, hoặc nếu đang giữ phím bổ trợ.

- 📱 Android được dựng theo hai kênh. Bản mặc định có các kênh đẩy thông báo của Getui, Huawei, Xiaomi, OPPO, vivo, Meizu và Honor; bản cho Play không kèm các kênh này và báo rằng thông báo tác vụ chưa có kênh đẩy được cấu hình.

- 🎨 Thay đổi nhỏ về giao diện: danh sách tác vụ không còn lặp lại ô đánh dấu; thanh thông báo và lời nhắc tự động chạy tiếp nằm giữa cuộc hội thoại và khung soạn tin, rộng bằng phần nội dung; trên điện thoại, nút gửi vẫn nằm cạnh ô nhập khi các tùy chọn được thu gọn.

---

## v0.2.3 — 2026-09-24

- 🪟 Các phiên hiện có đã có thể đưa vào khung chia. Menu chuột phải ở thanh bên mở một phiên trong khung chia bên phải, khung chia bên dưới hoặc khung đang chọn; kéo một phiên từ thanh bên tới mép một khung thì chia theo hướng đó, còn thả vào giữa thì thay thế phiên đang hiển thị ở đó. Chọn từ hai đến bốn phiên để xếp chúng cạnh nhau trong một thẻ được chia đều, và những phiên nằm ở các khung khác của thẻ hiện tại được đánh dấu trên thanh bên.

- 🗂️ Tác vụ nền do agent khởi chạy mở trong thẻ riêng bên cạnh cuộc hội thoại, kèm trạng thái, thời gian đã trôi qua, token, số lần gọi công cụ, công cụ được báo cáo gần nhất và các giai đoạn của từng agent. Mỗi tác vụ có địa chỉ riêng, và khi rời khỏi tác vụ, màn hình quay lại khung đã mở nó.

- 💬 Trong chế độ hội thoại, tin nhắn bắt đầu bằng `!` sẽ chạy trong shell của phiên. Kết quả hiện dần theo luồng, mã thoát được hiển thị, có thể hủy lệnh khi đang chạy, và lệnh vẫn nằm trong lịch sử đọc của các phiên Claude, Codex, OpenCode, Pi và OMP.

- ⏱️ Lệnh mới `vrun` khởi chạy một lệnh chạy lâu và chờ nó trong cùng một lần gọi, nhờ vậy agent biết được khi nào công việc thực sự kết thúc. Các lệnh chạy theo cách này được liệt kê phía trên terminal cùng thời gian chạy, cửa sổ nhật ký và nút dừng có xác nhận lại.

- ⌨️ Việc tạo phiên agent mới đã có trang riêng và phím tắt riêng: tìm kiếm agent cùng cấu hình sẵn, dùng lại lựa chọn gần nhất, và chọn tạo phiên ngang hàng với phiên hiện tại hay nằm dưới nó.

- 🧰 Thanh công cụ soạn tin có thể tùy chỉnh trong phần cài đặt: chọn những mục hiển thị cạnh tin nhắn và thứ tự của chúng. Những mục đã tắt, cũng như những mục không đủ chỗ theo chiều ngang, vẫn dùng được từ menu Thêm.

- 📥 Khi tải một tệp trong cửa sổ kết nối URL hoặc SSH, trước tiên bạn chọn nơi lưu trên máy này, sau đó tiến độ tải được hiển thị kèm nút hủy.

- 🗃️ Có thể nhập phiên Kiro vào một dự án để xem lại: quá trình nhập đối chiếu phiên theo thư mục làm việc, và mỗi phiên mở ở chế độ lịch sử chỉ đọc có tìm kiếm. Hiện tại hỗ trợ các bản ghi thuần văn bản.

- 🧠 Việc sắp xếp kho kiến thức hỗ trợ Grok, OpenCode, Pi và OMP bên cạnh Claude và Codex, và agent được chọn từ cùng loại danh sách thả xuống dùng ở những nơi khác trong ứng dụng.

- 📱 iOS và Android: trang khởi đầu lưu các kết nối SSH và URL, cho phép đăng nhập tài khoản VelaTerm và liệt kê những thiết bị đang chia sẻ trong tài khoản đó. Dấu vân tay của máy chủ chỉ cần xác nhận một lần và được ghi nhớ, mã QR điền sẵn địa chỉ dịch vụ, và toàn bộ màn hình gốc cùng thông báo hệ thống đều đã được dịch sang cả 11 ngôn ngữ giao diện.

- 🔐 Phiên Claude khởi chạy đúng chế độ quyền bạn đã chọn: các tham số khởi chạy bổ sung giữ đúng thứ tự ưu tiên, chế độ được đối chiếu với những gì CLI báo cáo lúc khởi động, và phiên khởi chạy với chế độ bỏ qua xác nhận vẫn giữ dấu hiệu tương ứng.

- 🧩 Menu mô hình có Opus 5.5 và bổ sung những mô hình mà CLI đang chọn báo cáo, vẫn giữ nguyên thứ tự sẵn có; mô hình xuất hiện cùng một bản cập nhật CLI sẽ hiển thị mà không cần khởi động lại ứng dụng.

- 🌱 Yêu cầu tạo phiên con trụ được qua gián đoạn: yêu cầu bị mất phản hồi có thể khôi phục sau khi kết nối lại, lần khởi chạy đã xác nhận sẽ dùng lại đúng phiên và cấu hình khi thử lại, còn cây làm việc không tạo được sẽ được hoàn tác mà không đụng đến những thứ đã có từ trước.

- ⚡ Ứng dụng khởi động nhanh hơn: phần mã tải lúc khởi động chỉ còn khoảng một nửa so với trước, và các trang kho kiến thức, kiểm định bảo mật, nhập phiên và dự án chia sẻ được tải khi bạn mở chúng.

- 🖼️ Ảnh dán hoặc kéo vào tin nhắn được thu nhỏ về tối đa 1568 pixel ở cạnh dài trước khi gửi.

- 🐚 Phiên Bash nạp phần tự động hoàn thành của shell từ tệp khởi động, nên phiên Bash mới không còn mở ra với một dòng lệnh đã được gõ sẵn. Các tệp hồ sơ đăng nhập vẫn được đọc theo đúng thứ tự của Bash.

- ✍️ Markdown: một dấu ngã đơn không còn gạch ngang phần còn lại của dòng, nhờ vậy dấu nhắc shell dán vào vẫn đọc được; chữ in đậm hoặc in nghiêng kết thúc ngay sau ký tự tiếng Trung, tiếng Nhật hay tiếng Hàn được đóng đúng cách thay vì để lại dấu sao trên màn hình.

- 📨 `vtell --steer` chuyển tin nhắn vào ngay lượt mà bên nhận đang chạy, không chờ lượt đó kết thúc. Nếu bên nhận đang dừng ở một câu hỏi, phản hồi trả về là blocked, vì tin nhắn chỉ được đọc sau khi câu hỏi đó được trả lời.

- 🔁 Trong chế độ hội thoại, trạng thái của phiên kết thúc ngay khi lượt kết thúc, dấu chưa đọc được xóa khi công việc thực sự bắt đầu, và phiên còn công việc nền đang chạy vẫn giữ dấu đang chạy.

- 🪟 Windows: hook của Cursor khởi động đúng, và lớp cửa sổ đã được cập nhật cho các vấn đề nhập liệu bàn phím được báo cáo sau khi kết nối lại RDP hoặc chuyển màn hình nền ảo.

- 🛡️ Kiểm định bảo mật: danh sách mô hình và tên agent lấy từ cùng danh mục khởi chạy như phần còn lại của ứng dụng, nên các lần chạy trước hiển thị tên hiện tại của từng agent.

- 🩹 Các sửa lỗi khác: thông báo lỗi trong hội thoại thẳng hàng với cột giữa; cả hai hộp thoại khởi chạy luôn có thể đóng và lần khởi chạy đã xác nhận nhưng thất bại có thể hủy; tin nhắn và tin nhắn trong hàng đợi hiển thị người gửi; hàng đợi dài cuộn trong một chiều cao cố định; neo HTML rỗng không còn hiện dấu khi soạn tài liệu; và bộ lọc trạng thái trên điện thoại nhận thêm những phiên về sau mới khớp điều kiện.

---

## v0.2.2 — 2026-09-15

- ⏳ Tự động tiếp tục sau giới hạn sử dụng, mặc định tắt trong cài đặt: khi Claude hoặc Codex dừng vì giới hạn 5 giờ hoặc hằng tuần, phiên sẽ tự tiếp tục sau khi giới hạn được đặt lại. Phía trên ô nhập hiện một dải thông báo kèm thời gian đặt lại và nút "Hủy"; trạng thái chờ được giữ qua lần khởi động lại ứng dụng và kết thúc khi bạn gửi tin nhắn, hoàn tác, xóa nội dung phiên hoặc tắt cài đặt.

- 🪟 Windows: cài đặt một chạm cho OpenCode, Grok và Crush truyền `--allow-scripts` để npm tạo tệp thực thi; Cursor, OMP và Antigravity được tìm trong thư mục cài đặt thực tế dưới `%LOCALAPPDATA%`, và OMP cũng tôn trọng `PI_INSTALL_DIR`.

- 🪟 Windows: tệp vẫn đang tải xuống hoặc sao chép không còn được coi là đã cài đặt, thẻ cài đặt đợi đến khi quá trình cài đặt thực sự kết thúc mới báo thành công, và đường dẫn đã lưu không còn hợp lệ được thay bằng đường dẫn vừa tìm thấy.

- 🧩 Chế độ hội thoại: phần suy nghĩ, gọi công cụ và trả lời trung gian của một lượt có thể ẩn bằng "Ẩn các bước", chỉ giữ lại câu trả lời cuối; thanh công cụ ẩn hoặc hiện toàn bộ các lượt cùng lúc, và tìm kiếm tự mở rộng lượt bị ẩn để định vị kết quả.

- 🔐 Nút quyền giờ hiển thị chế độ mà phiên được khởi chạy thay vì "Chưa xác nhận quyền hiện tại"; dòng "thiết lập khởi chạy" trùng lặp đã bị bỏ, và phiên khởi chạy với bước xác nhận bị bỏ qua được tô sáng lại trên thanh trạng thái.

- 🔐 Phiên chưa đặt quyền riêng sẽ theo mặc định toàn cục của loại tác nhân trong cả hai chế độ xem, và việc sửa phiên không còn cố định giá trị kế thừa thành giá trị riêng của phiên.

- ↩️ Các trang cơ sở tri thức có thêm nút "Lên một cấp": một mục quay về phiên chứa nó, rồi về dự án và trang chủ; phiên đã lưu trữ, ghi chú và thư mục cũng đi lên theo cách tương tự.

- 🌱 Phiên con mở cùng chế độ xem với phiên cha: từ phiên ở chế độ hội thoại, tác vụ đến dưới dạng tin nhắn đầu tiên và hình ảnh thành tệp đính kèm; từ phiên ở terminal, phiên con khởi chạy trong terminal với tác vụ được truyền làm tham số khởi chạy.

- 🎨 macOS: cửa sổ và dải thanh tiêu đề nhận màu theo chủ đề trước khi cửa sổ hiện ra, và đổi chủ đề khi đang chạy sẽ vẽ lại ngay.

- 🗜️ Phiên Claude giữ lại trong lịch sử đọc những lượt trước lần nén; hoàn tác vẫn loại bỏ nhánh bị bỏ.

- 🔎 Tìm kiếm trong hội thoại giữ nguyên kết quả đang chọn khi tải thêm lịch sử cũ hơn; Enter chuyển đến kết quả trước và Shift+Enter đến kết quả sau.

- 🩹 Quay lại một hội thoại đang dừng giữa lịch sử sẽ khôi phục vị trí đọc thay vì để trống toàn bộ khung.

- 🧭 Thông tin chẩn đoán danh mục mô hình chỉ hiện khi mở menu mô hình với phím Option được giữ; dòng lỗi thẳng hàng với văn bản tin nhắn, và cơ sở tri thức tiếng Anh hiển thị "Archived Sessions".

---

## v0.2.1 — 2026-09-14

- 🔎 Trang chủ của cơ sở tri thức có thêm ô tìm kiếm: một truy vấn tìm đồng thời tri thức phiên và ghi chú cục bộ, kết quả được nhóm theo nguồn. Kết quả khớp chính xác được ưu tiên; tìm gần đúng (viết tắt, dãy con và lỗi gõ) chỉ chạy khi không có kết quả khớp chính xác nào, còn truy vấn tiếng Trung vẫn tìm theo chuỗi con.

- 🗂️ Phiên đã lưu trữ được đưa vào cơ sở tri thức. Nút ở thanh bên chuyển đến đây thay vì mở bảng riêng, cây bên phải có thêm nhánh gốc "Phiên đã lưu trữ" nhóm theo dự án gốc, và vùng chính liệt kê toàn bộ phiên đã lưu trữ cùng các thao tác khôi phục, sắp xếp, xuất và xóa ngay tại chỗ.

- 🔍 Phiên đã lưu trữ có tìm kiếm toàn văn riêng: kết quả nhóm theo phiên kèm số lần khớp, khung xem trước lần lượt định vị từng kết quả với cách tô sáng giống tìm kiếm toàn cục. Khi mở một phiên, bạn chuyển giữa "Hội thoại" và "Mục tri thức".

- 🤖 Chế độ hội thoại: khi thiếu tệp thực thi của tác nhân, một hướng dẫn cài đặt hiện dưới tin nhắn thay cho lỗi khởi chạy thô, và "Cài ngay" chuyển sang chế độ terminal để chạy lệnh đề xuất. Nếu tác nhân được cài ngoài PATH, thẻ hướng dẫn cho nhập trực tiếp đường dẫn tệp thực thi, kèm trình chọn tệp của hệ thống trên máy tính.

- 🩹 Phát hiện những bản cài trông như đã có nhưng đã hỏng: trình bao npm toàn cục có đích bị xóa hoặc thay thế được coi là chưa cài đặt, và đường dẫn bạn cấu hình trỏ tới trình bao như vậy vẫn mở hướng dẫn cài đặt mà không ghi đè cài đặt của bạn.

- 🔐 Mục chế độ quyền hiển thị trực tiếp chế độ bạn chọn, và menu ghi bên mỗi dòng lựa chọn đã có hiệu lực hay đang chờ lượt tiếp theo.

- 🔽 Mọi danh sách thả xuống giờ dùng thành phần Select có sẵn thay cho điều khiển gốc, nên hiển thị giống nhau trên macOS 15 và 26, không còn lớp điều khiển hệ thống chồng lên.

- ℹ️ Dự án và bộ sưu tập có hộp thoại thông tin trong menu chuột phải.

- 🪟 Windows: các tiến trình con do chế độ hội thoại khởi chạy (tác nhân, danh mục mô hình và kiểm tra git) không còn nháy cửa sổ console.

- 💡 Nút phản hồi trên thanh tiêu đề chuyển ra sau nút chia sẻ.

---

## v0.2.0 — 2026-09-13

- 📱 Ứng dụng VelaTerm cho iOS và Android (bản đầu): kết nối tới máy qua SSH hoặc URL sau khi xác nhận dấu vân tay của máy chủ, tải toàn bộ giao diện từ xa ngay trong ứng dụng, điền thông tin kết nối bằng cách quét mã QR và đăng nhập vào tài khoản từ xa.

- 🛡️ Kiểm toán mã nguồn thử nghiệm: chạy từ menu chuột phải của dự án để kiểm toán toàn bộ kho mã, một thư mục hoặc tệp, hoặc các thay đổi chưa commit trong cây làm việc bằng Codex hoặc Claude Code; đối chiếu phát hiện với mã nguồn và xuất báo cáo Markdown hoặc JSON.

- 📓 Cơ sở tri thức cục bộ: mở thư mục ghi chú Markdown ở bảng bên phải, chỉnh sửa ghi chú bằng trình soạn thảo WYSIWYG, tìm theo đường dẫn và toàn văn, quản lý nhãn và mục yêu thích, và khôi phục ghi chú đã xóa từ thùng rác. Tác nhân có thể tra cứu ghi chú bằng `vkb`; quá trình nhập thư mục chạy nền và lưu lại bản ghi có thể mở rộng, xem lại hoặc hủy.

- 🤖 Phiên lập kế hoạch và thực thi: `vspawn --plan-execute` mở phiên lập kế hoạch để chia công việc thành các phiên thực thi; `vflow` đề xuất phương án chia, `vtell --report` gửi kết quả của từng phiên thực thi để nghiệm thu, và khi làm lại thì dùng lại phiên thực thi ban đầu. Worktree có thể dùng chung cho mọi vai trò hoặc tạo riêng cho từng phiên.

- 🔗 Dự án và phiên được chia sẻ giờ tải giao diện thật của máy chủ phía sau liên kết chia sẻ, truyền qua đường hầm ra ngoài và chỉ giới hạn trong dự án hoặc phiên được cấp quyền. Thiết bị và quyền cấp có thể quản lý ở trang tài khoản.

- 🧠 Cơ sở tri thức phiên hỗ trợ nhóm theo dự án, phiên và mục, có thể kéo thả, đổi tên và xóa; việc tổ chức lại cùng một phiên sẽ thay thế tác vụ đang chờ.

- 💬 Chế độ hội thoại: lịch sử dài được tải theo trang về tận tin nhắn đầu tiên, mọi tác nhân hỗ trợ bộ máy hội thoại (kể cả OMP) đều mở chế độ hội thoại theo mặc định khi tạo phiên mới, và các lượt liên tiếp của cùng một tác nhân gộp thành một dòng tác giả.

- ⌨️ Terminal: gợi ý gốc của shell cung cấp tự động hoàn thành bằng Tab cho zsh, bash, fish và PowerShell trên macOS và Linux, các phím mũi tên vẫn gọi lại lệnh trước đó khi danh sách gợi ý đang mở, và lõi terminal được nâng lên xterm 6.

- 📊 Bảng Info hiển thị thống kê lượt hiện tại cho Claude, Codex, Grok, OpenCode, Pi và OMP: token vào và ra, tỷ lệ trúng bộ đệm, tốc độ tạo, số lần gọi công cụ và các thay đổi tệp được ghi lại. Những điều khiển ít dùng trong ô nhập được gom vào "Thêm".

- 🔐 Ô nhập hiển thị chế độ quyền đã cấu hình, đang áp dụng và đang chờ; khi cần khởi động lại để áp dụng thay đổi, ứng dụng sẽ hỏi xác nhận trước.

- 🔔 Thông báo hiển thị tên phiên và bản xem trước ngắn; bấm vào thông báo sẽ mở phiên tương ứng, và ứng dụng di động có thể nhận thông báo qua dịch vụ đẩy của hệ thống.

- 🌐 Danh sách mô hình của Claude giờ lấy từ danh mục mô hình đã công bố trên website, lưu đệm cục bộ và làm mới sáu giờ một lần, kết hợp với các mô hình do CLI báo cáo.

- 🧵 Phím mũi tên lên và xuống trong ô nhập gọi lại các tin nhắn đã gửi trước đó, kể cả tin đang chờ hàng đợi và chờ xác nhận, và khôi phục bản nháp chưa gửi khi đi tới cuối.

- ↩️ Khi hoàn tác một tin nhắn, hình ảnh của tin đó được đưa trở lại ô nhập để có thể gửi lại.

- 🔑 Tác nhân khởi động trên macOS kế thừa toàn bộ môi trường của shell đăng nhập, nên cả những công cụ cài đặt ngoài PATH mặc định cũng được tìm thấy.

- 💡 Nút phản hồi trên thanh tiêu đề mở trang phản hồi.

- 🕹️ Nút trung tâm trò chơi trên thanh thẻ mở trung tâm trò chơi của website (PIXEL WING); trên máy tính, trò chơi mở trong trình duyệt tích hợp.

---

## v0.1.108 — 2026-09-08

- 💬 Chế độ hội thoại thử nghiệm cho Claude, Codex và OpenCode, với phản hồi truyền trực tiếp, quá trình suy luận, chi tiết công cụ, phê duyệt quyền và biểu mẫu câu hỏi. Cấu hình mới vẫn mặc định dùng chế độ terminal.

- 🎛️ Các điều khiển hội thoại hỗ trợ thiết lập mô hình, hàng đợi tin nhắn, chen lời, tự động hoàn thành tệp và ảnh đính kèm tùy theo khả năng của từng bộ máy.

- 🔎 Tìm kiếm hội thoại, liên kết tệp, thao tác với ảnh và phông chữ riêng giúp đọc phiên dài dễ hơn. Lịch sử từ xa được tải dần; chi tiết công cụ được lấy khi cần.

- 📨 Biên nhận gửi tin giúp đối chiếu kết quả sau khi mất kết nối. Những lần gửi chưa rõ kết quả vẫn chờ xác nhận và không tự động gửi lại.

- 🤝 Các lệnh mới `vrefer` và `vsearch` đọc và tìm kiếm các phiên khác; `vrefer --ask` giao việc đọc cho tác nhân. `vorch` và `vstat` bổ sung điều phối nhiều tác nhân và tra cứu trạng thái.

- 🧠 Mục bộ nhớ hỗ trợ nhãn, chỉnh sửa trực tiếp nội dung, bảo vệ thay đổi chưa lưu và thiết lập sắp xếp. Cải thiện bộ lọc, lựa chọn khi nhập lịch sử và điều hướng đồ thị.

- 🌐 Ứng dụng khách chia sẻ công khai hỗ trợ liên kết tài khoản và thiết bị, truy cập phiên AI theo phạm vi và kết nối chuyển tiếp mã hóa. Chưa hỗ trợ khách tải ảnh lên hoặc biểu mẫu MCP phức tạp.

- 🔄 ID tiếp tục Codex được đối chiếu với lịch sử đã lưu. Khi xác nhận lịch sử bị thiếu, ứng dụng báo lỗi rõ ràng thay vì âm thầm mở phiên trống; vẫn có thể kết nối lại terminal đang chạy.

- ↩️ Phạm vi hoàn tác tuân theo khả năng của bộ máy: Codex chỉ hoàn tác hội thoại, không khôi phục tệp. Xử lý phạm vi hoàn tác và kiểm tra trước thư mục của OpenCode vẫn còn hạn chế đã biết.

- 📦 Việc tăng phiên bản phát hành giữ nguyên các phiên bản phụ thuộc đã khóa. Kiểm thử cài đặt, nâng cấp đa nền tảng và nghiệm thu tích hợp AI thực tế vẫn chưa thực hiện; kiểm tra tự động không thay thế các bước này.

---

## v0.1.107 — 2026-09-05

- 🧠 Bộ nhớ toàn cục (thử nghiệm): Claude hoặc Codex biến các cuộc hội thoại thành một wiki dùng chung, sắp xếp theo chủ đề
- 🕸️ Đồ thị mã nguồn (thử nghiệm): lập chỉ mục một thư mục làm việc, duyệt quan hệ giữa các ký hiệu và liên kết chúng với bộ nhớ
- 🔎 Tác nhân có thể tra cứu mã nguồn và bộ nhớ ngay trong phiên bằng `vknowledge`
- 🖥️ SSH có thể phản chiếu ứng dụng máy tính ở máy từ xa: cùng thẻ, cùng khung chia và cùng phiên đang hoạt động trên cả hai máy
- 🪟 Máy từ xa của kết nối SSH giờ có thể là Windows
- 📥 Nhập các phiên Codex, Claude và OpenCode đã có trong thư mục dự án
- 🤖 Tác nhân mới: OMP
- 🎚️ `vspawn` cho phép chọn mô hình và mức độ suy luận cho phiên con
- 🌿 `vspawn-tree` dùng được trong collection, và các phiên worktree đang chạy hiển thị biểu tượng nhánh
- 🔤 Tìm kiếm ưu tiên khớp trọn từ và làm nổi bật đúng phần đã khớp
- 🖱️ Nhấn chuột giữa vào thẻ để đóng thẻ đó
- ⌨️ Trình duyệt trên macOS: ⌘D và ⌘⇧D chia khung
- 💬 Gõ bằng bộ gõ không còn làm màn hình xê dịch, và con trỏ hiện rõ trong chuỗi đang soạn
- 🪓 Lệnh chia khung từ menu chỉ tác động lên cửa sổ đang được chọn, và mọi lần chia đều được ghi vào `logs/split.log`
- 📁 Hộp thoại chọn thư mục từ xa giữ nguyên đường dẫn bạn nhập
- ℹ️ Bảng thông tin: thời điểm khởi động và thời gian chạy nằm trên cùng một dòng, macOS có thêm tải trung bình
- 🔑 Ô mật khẩu không còn hiện nút hiển thị của chính trình duyệt

---

## v0.1.106 — 2026-09-02

### Không gian làm việc

- **Thanh bên đã có collections: các vùng chứa cấp cao nhất không gắn liền với thư mục nào trên ổ đĩa.** Một số phiên làm việc vốn không thuộc về bất kỳ kho lưu trữ (repository) nào — chẳng hạn như các phiên từ xa, trang trình duyệt, hay một terminal mở ra chỉ để thử nghiệm thứ gì đó. Trước đây, nơi duy nhất để chứa chúng là bên trong một dự án, khiến chúng trở nên lạc lõng. Collection là một hàng độc lập có tên riêng và không liên kết với thư mục nào trên ổ đĩa. Vì không có thư mục gốc của dự án, các tác vụ không liên quan sẽ được ẩn ngay từ đầu thay vì báo lỗi sau khi nhấn vào: "New Worktree Session", "Move to Worktree…" và bộ chọn worktree trong hộp thoại tạo phiên mới đều được ẩn đối với collection thay vì báo lỗi khi nhấp vào. Thay vào đó, hộp thoại tạo phiên mới bổ sung trường Working directory với giá trị mặc định là thư mục chính của bạn (home directory), đi kèm bộ chọn thư mục gốc của hệ thống trên máy tính. Các phiên được khởi động mà không chỉ định thư mục giờ đây sẽ bắt đầu tại thư mục chính thay vì kế thừa đường dẫn khởi chạy của ứng dụng (vốn là `/` trên macOS).

- **Bảng Resources hiển thị thông số của toàn bộ máy, không chỉ riêng phiên hiện tại.** Trước đây, bảng này chỉ báo cáo mức sử dụng CPU và bộ nhớ cho cây tiến trình của chính phiên đó, khiến bạn không thể biết phiên làm việc đang ngốn hết tài nguyên hay do máy vốn đã bị quá tải. Bảng này hiện được chia thành hai phần: THIS SESSION và SYSTEM. Mục SYSTEM hiển thị các thanh tiến trình cho CPU, bộ nhớ và swap (chuyển sang màu vàng hổ phách khi vượt quá 70% và màu đỏ khi trên 90%), cùng với một dòng thông số riêng cho từng nền tảng: áp lực bộ nhớ (memory pressure) trên macOS, mức tải trung bình được chuẩn hóa theo số lõi (load averages) trên Linux, và không hiển thị gì trên Windows (do không có chỉ số tương đương). Nếu chỉ quan tâm đến phiên làm việc của mình, bạn có thể bỏ chọn "system" ở đầu bảng — các hàng hệ thống sẽ biến mất và quá trình thu thập dữ liệu ngầm sẽ dừng hoàn toàn. Tùy chọn này được ghi nhớ và áp dụng cho bảng tài nguyên của mọi phiên làm việc.

- **Windows và Linux đã có thanh menu, truy cập bằng phím Alt.** macOS có sẵn hệ thống menu gốc, nhưng trên Windows và Linux, các mục cài đặt, kiểm tra cập nhật và chia khung hình trước đây chỉ có thể truy cập qua biểu tượng trên thanh tiêu đề. Giờ đây, chỉ cần nhấn rồi thả phím Alt là có thể bật/tắt thanh menu. Các tổ hợp phím có Alt vẫn không bị ảnh hưởng — vì Alt đóng vai trò là tiền tố Meta trong terminal, các phím tắt như Alt+B và Alt+F tiếp tục được chuyển trực tiếp đến shell; chỉ khi nhấn phím Alt đơn lẻ (vốn không gửi gì tới terminal) thì menu mới được kích hoạt. Thanh menu bao gồm File (cài đặt, kiểm tra cập nhật), Terminal (terminal mới, chia sang phải, chia xuống dưới) và Help (trang web, phản hồi, chia sẻ), đồng thời hiển thị gợi ý phím tắt dựa trên các tổ hợp phím tùy chỉnh của bạn. Thanh menu hỗ trợ điều hướng bằng cả chuột lẫn bàn phím: nhấn Esc sẽ đóng menu đang mở, sau đó ẩn thanh menu và đưa tiêu điểm trở lại terminal.

- **Mục "Clear notification badges" trong menu xóa huy hiệu thông báo mà trước đây không có cách nào tắt được.** Huy hiệu trên thanh dock đếm tổng số phiên chưa đọc cộng với các thẻ xác nhận tạo phiên (spawn) chưa được trả lời. Tuy nhiên, nút xóa trên thanh bên trước đây chỉ xuất hiện khi có phiên chưa đọc và cũng chỉ xóa được những phiên đó. Nếu còn sót lại một thẻ nhắc chưa phản hồi — chẳng hạn như từ một cửa sổ đã đóng hoặc một phiên đã bị xóa khiến thẻ không thể hiển thị được nữa — huy hiệu thanh dock sẽ hiển thị số 1 mà không có cách nào tắt đi. Mục menu mới này sẽ đánh dấu tất cả các phiên là đã đọc, giải quyết mọi yêu cầu tạo phiên đang chờ bằng cách từ chối, và trực tiếp đặt số đếm huy hiệu của hệ điều hành về 0. Điều này đặc biệt quan trọng trên macOS, nơi số lượng huy hiệu trên thanh dock vẫn được giữ nguyên ngay cả khi khởi động lại ứng dụng.

- **Cửa sổ không còn bị đơ khi các lệnh đọc tệp hoặc chờ hệ thống phản hồi.** Các lệnh Tauri đồng bộ chạy trên luồng chính (main thread), khiến giao diện người dùng bị treo trong toàn bộ thời gian xử lý. Qua rà soát toàn bộ 43 lệnh, phát hiện có 13 lệnh thực hiện I/O ngay trên luồng chính: yêu cầu cấp quyền thông báo trên macOS có thể chặn giao diện tới một phút để chờ người dùng xác nhận; việc đọc bản ghi của các phiên chạy lâu phải quét hàng chục megabyte theo từng khối 64 KB; dán ảnh chụp màn hình ghi trực tiếp vào ổ đĩa; và lấy thư mục làm việc của một phiên phải gọi lệnh `lsof`. Toàn bộ 13 lệnh này hiện đã được chuyển ra khỏi luồng chính. Việc xử lý phím bấm vẫn được giữ trên luồng ưu tiên tốc độ cao (fast path), không có gì thay đổi.

### Truy cập từ xa

- **Máy chủ (Host) hiện đã hiển thị các máy khách (Client) từ xa đang kết nối.** Do tính năng phản chiếu phiên làm việc (session mirroring) là hai chiều, máy khách từ xa có thể sắp xếp lại bố cục của máy chủ — thế nhưng trước đây máy chủ không có cách nào biết được liệu có ai đang kết nối hay không, chứ chưa nói đến việc biết đó là ai. Thanh tiêu đề giờ đây hiển thị huy hiệu "Mirrored by N"; nhấp vào huy hiệu sẽ hiện danh sách các máy khách đang kết nối cùng với tên, địa chỉ IP và dấu thời gian kết nối của họ. Tên máy khách được gửi trong quá trình bắt tay mã hóa (nếu không có tên sẽ mặc định là "Unnamed").

### Tác nhân AI

- **Mức sử dụng tài khoản được lấy một lần cho mỗi máy thay vì cho từng phiên.** Giới hạn sử dụng gắn liền với tài khoản, nhưng trước đây bảng Info của mỗi phiên lại gửi yêu cầu lấy dữ liệu một cách độc lập. Mở mười phiên đồng nghĩa với việc gửi mười yêu cầu trùng lặp cho cùng một con số — thường xuyên kích hoạt giới hạn tần suất nghiêm ngặt (rate limit) của Claude và làm bảng thông tin bị trống. Hiện tại, một trình thăm dò (poller) tập trung ở phía backend sẽ duy trì một bản chụp dữ liệu (snapshot) duy nhất để tất cả các phiên cùng đọc, đồng thời phát thông báo cập nhật bất cứ khi nào dữ liệu thay đổi. Trình này chỉ thăm dò các nhà cung cấp bạn thực sự sử dụng — được nhận diện qua sự tồn tại của `~/.claude`, `~/.codex` hoặc `~/.grok/auth.json` — mà không chạm vào keychain của hệ thống để tránh các hộp thoại xin quyền không cần thiết. Bản chụp được lưu vào ổ đĩa để bảng điều khiển có thể hiển thị số liệu đã lưu trong bộ nhớ đệm ngay khi khởi động lại mà không cần đợi lần thăm dò đầu tiên. Đánh thức máy tính xách tay từ chế độ ngủ cũng sẽ làm mới dữ liệu ngay lập tức thay vì phải chờ đến chu kỳ tiếp theo. Khi gặp lỗi thăm dò liên tiếp, thời gian chờ sẽ tự động giãn cách (back off) lên đến 8 lần. Trong phần Settings, chu kỳ làm mới giờ đây có thêm công tắc bật/tắt rõ ràng bên cạnh ô nhập thời gian, thay thế cho cài đặt 0 giây gây khó hiểu trước đó.

- **Các lần làm mới mức sử dụng bị lỗi được đánh dấu rõ là dữ liệu cũ thay vì hiển thị như bình thường.** Trước đây, khi một yêu cầu làm mới thất bại, client vẫn âm thầm trả về bản sao lưu trong bộ đệm nhưng lại ghi nhận là làm mới thành công — tự động tăng mốc thời gian, xóa lỗi và đặt lại bộ đếm thời gian giãn cách. Khi chạm giới hạn tần suất, điều này khiến bảng thông tin trông có vẻ vẫn ổn định dù thực tế vẫn tiếp tục thăm dò mỗi năm phút một lần. Giờ đây, các yêu cầu thất bại vẫn giữ lại giá trị trong bộ nhớ đệm nhưng sẽ hiển thị huy hiệu màu vàng `stale` bên cạnh nhà cung cấp. Di chuột qua huy hiệu sẽ hiện chú giải công cụ (tooltip) cho biết thời điểm lỗi, lý do lỗi và thời gian đã trôi qua kể từ số liệu hiển thị đó. Dấu thời gian "Updated" phản ánh lần đồng bộ thành công gần nhất, và các yêu cầu retry-after từ máy chủ bị giới hạn tần suất cũng được tuân thủ, mặc dù việc làm mới thủ công vẫn sẽ kích hoạt ngay lập tức.

- **Hạn ngạch hàng tuần cho từng mô hình đã xuất hiện trong bảng mức sử dụng.** Bên cạnh các giới hạn 5 giờ và 7 ngày trên toàn tài khoản, endpoint đo lường mức sử dụng còn báo cáo hạn ngạch hàng tuần riêng cho từng mô hình. Trước đây những số liệu này bị bỏ qua, đồng nghĩa với việc người dùng làm việc với các mô hình như Fable chỉ thấy tổng mức sử dụng của tài khoản chứ không xem được hạn mức còn lại cho từng mô hình cụ thể. Các hàng chi tiết này hiện đã được hiển thị bên dưới phần tổng quan, được phân loại theo từng họ mô hình.

- **Mở lại một phiên OpenCode sẽ khôi phục lịch sử trò chuyện của phiên đó.** Ứng dụng trước đây kiểm tra xem phiên có còn tồn tại hay không bằng lệnh `opencode session list`, vốn chỉ truy vấn các phiên trong thư mục làm việc hiện tại. Do ứng dụng máy tính chạy từ thư mục khởi chạy của nó (`/` trên macOS), các ID phiên hiện có không bao giờ được tìm thấy, khiến các lần thử khôi phục đều âm thầm mở ra một phiên trắng. Việc kiểm tra phiên giờ đây truy vấn trực tiếp ID của phiên cụ thể đó và chỉ coi là đã bị xóa nếu lệnh xác nhận rõ ràng điều này. Các lỗi khác được xem là chưa xác định và ứng dụng vẫn sẽ tiếp tục khôi phục phiên, tránh việc vô tình làm mất lịch sử phiên làm việc.

### Giao diện

- **Nhập liệu bằng bộ gõ (IME) giờ đây đã hiển thị văn bản đang soạn thảo.** Văn bản soạn thảo bằng IME (như Pinyin hoặc Kana) trước đây hoàn toàn không nhìn thấy được cho đến khi nhấn Enter trên cả ba nền tảng. Nguyên nhân là do một quy tắc CSS tùy chỉnh: xterm kết xuất văn bản đang soạn thảo bên trong một khung chứa lớp phủ (overlay) không bị giới hạn, tại đó ràng buộc `right` mà chúng tôi thêm vào (nhằm ngắt dòng terminal dài) đã bị tính toán thành độ rộng bằng 0, trong khi `overflow: hidden` cắt bỏ hoàn toàn phần văn bản. Quy tắc đó hiện đã được gỡ bỏ, và điều duy nhất còn được ghi đè là bảng màu đen trên nền trắng mặc định của lớp phủ (vốn không khớp với bất kỳ theme nào). Một lỗi liên quan cũng được khắc phục cùng lúc: xterm đã mở rộng thẻ textarea ẩn của nó để khớp với kích thước lớp phủ phục vụ việc định vị danh sách ứng viên IME nhưng không bao giờ thu nhỏ lại, để lại một lớp phủ vô hình chặn các cú nhấp chuột và thao tác chọn văn bản trên dòng đó.

- **Trên macOS, các phím tắt Ctrl không còn kích hoạt phím tắt của Command.** Việc kiểm tra phím bổ trợ trước đây coi Cmd và Ctrl có thể hoán đổi cho nhau trên macOS. Hậu quả là các phím tắt terminal tiêu chuẩn bị xung đột với phím tắt của ứng dụng: Ctrl+D (EOF) làm chia khung, Ctrl+W (xóa từ) làm đóng khung, và các phím tắt như Ctrl+F, Ctrl+T, Ctrl+O bị ứng dụng chặn lại. Do các khung mới được tạo trong im lặng, nên thường có cảm giác như các khung chia tự dưng xuất hiện. Ứng dụng máy tính trên macOS giờ đây chỉ sử dụng riêng phím Cmd cho các phím tắt, trong khi các nền tảng khác (cũng như trình duyệt web kết nối tới máy Mac) sử dụng riêng phím Ctrl.

- **Menu thả xuống không còn tự động mở lại ngay sau khi chọn một mục.** Một phần tử `<label>` bao bọc bên ngoài đã truyền sự kiện nhấp chuột trên toàn hàng quay ngược lại nút kích hoạt, khiến menu thả xuống mở lại ngay khi một tùy chọn vừa được chọn.

### Sửa lỗi

- **Linux: AppImage đã khởi động được trở lại.** Bản AppImage 0.1.105 từng bị crash trên Ubuntu 22.04 trước cả khi cửa sổ xuất hiện do không thể khởi tạo các tiến trình trợ giúp của WebKit. Công cụ đóng gói AppImage ghi đè lại các đường dẫn `/usr` nguyên văn trong file thực thi thành `././` (để giữ nguyên độ dài chuỗi cho việc vá trực tiếp), đòi hỏi tập lệnh khởi chạy phải chuyển thư mục làm việc vào `$APPDIR/usr` để phân giải các đường dẫn đó. Trong bản 0.1.105, tập lệnh khởi chạy tùy chỉnh của chúng tôi — được đưa vào để ngăn rò rỉ biến môi trường vào các shell con — đã chuyển tiếp các biến môi trường nhưng lại bỏ sót việc chuyển đổi thư mục này. Trình khởi chạy giờ đây đã chuyển thư mục một cách chính xác, đi kèm với assertion lúc build để ngăn lỗi tái diễn. Phiên bản 0.1.104 trở về trước không bị ảnh hưởng.

- **Windows: thông báo đã phát lại âm thanh và nhấp vào thông báo sẽ chuyển ngay đến phiên tương ứng.** Thông báo trên Windows trước đây đã gửi định danh âm thanh của macOS tới plugin thông báo. Vì không thể phân tích được tên này, nó bị chuyển thành chế độ im lặng — đồng nghĩa với việc thông báo trên Windows không bao giờ phát ra âm thanh bất kể cài đặt thế nào. Thông báo Windows đã được chuyển hướng qua plugin từ hai bản phát hành trước như một giải pháp tạm thời cho một vấn đề vốn đã được giải quyết trong chính bản phát hành đó. Đường vòng này hiện đã được gỡ bỏ: thông báo quay trở lại qua kênh gốc của hệ thống, khôi phục cả âm thanh lẫn khả năng nhấp để chuyển trực tiếp đến phiên làm việc.

- **Windows: các ký tự vẽ khung và ký tự khối đã thẳng hàng.** Các khung viền trong terminal trước đây được kết xuất bằng phông chữ dự phòng có tỷ lệ thay đổi (proportional font), gây ra hiện tượng méo lệch hiển thị. Ngay cả sau khi đã khắc phục điều đó, các ký tự khối (dùng trong thanh tiến trình và linh vật Claude Code) vẫn để lại một khe hở dọc rất mảnh ở cạnh phải của mỗi ô do phông chữ dự phòng hẹp hơn một chút so với phông chữ terminal chính. Hiện tại, cả hai dải ký tự này đều được cung cấp bởi một tập hợp con đi kèm của phông JetBrains Mono, đảm bảo độ rộng ký tự (glyph) hoàn toàn trùng khớp.

- **Windows: `git` hoạt động bình thường trong bản Git Bash đầy đủ.** Mặc dù việc cài đặt bản Git Bash đầy đủ đã thành công, nhưng khi chạy `git` trong terminal vẫn bị báo lỗi "command not found", liên tục nhắc người dùng cài đặt bản Git Bash đầy đủ. Git Bash chỉ thêm `mingw64/bin` vào `PATH` khi biết nó đang chạy trong cây thư mục nào. Do trình khởi chạy shell của chúng tôi đã bỏ qua tham số này, các file thực thi chỉ nằm trong thư mục đó — chẳng hạn như `git` và `curl` — không thể được tìm thấy. Ngoài ra, hộp thoại nhắc tải xuống giờ đây sẽ tự động chọn trình cài đặt khớp với kiến trúc của máy đang dùng thay vì mặc định là 64-bit.

- **Windows: xóa worktree hoạt động bình thường và việc cài đặt lại hook Kiro không còn bị trùng lặp.** Các lệnh xóa worktree trước đây được thực thi từ bên trong chính thư mục worktree đích. Vì Windows ngăn chặn việc xóa thư mục làm việc hiện tại của một tiến trình đang hoạt động, thao tác này liên tục thất bại với lỗi quyền truy cập; các lệnh Git giờ đây được thực thi từ thư mục gốc của kho lưu trữ chính. Ngoài ra, logic phát hiện hook trước đây so sánh đường dẫn dùng dấu gạch chéo xuôi với đường dẫn dấu gạch chéo ngược của Windows, dẫn đến việc kiểm tra thất bại và tự động thêm các mục hook bị trùng lặp mỗi khi cài đặt lại.

---

## v0.1.105 — 2026-08-26

### Không gian làm việc

- **Trạng thái phiên, dấu chưa đọc và việc một phiên còn đang chạy hay không giờ do backend quyết định, và mọi máy khách đều thấy cùng một câu trả lời.** Trước đây mỗi máy khách tự suy ra những điều đó từ những gì nó tình cờ quan sát được, nên “chưa đọc” thực chất chỉ có nghĩa là “chưa đọc trong cửa sổ này”: đọc một phiên trên trình duyệt thì bản sao trên máy tính vẫn nằm đó ở trạng thái chưa đọc, và bộ lọc trạng thái tự mở rộng cứ đẩy dòng đó trở lại danh sách dùng chung, nơi ngay cả “Refresh status” cũng không gỡ nó đi được. Các sự kiện trạng thái cũng chỉ được đăng ký sau khi chính máy khách đó tạo ra một phiên, nên một trình duyệt vừa kết nối chỉ hiện chấm trạng thái cho những phiên nó đã mở, còn lại thì trống. Giờ backend giữ một bản ghi chuẩn duy nhất cho mỗi phiên — tác nhân, trạng thái của nó, tiến trình còn sống hay không, và cờ chưa đọc — trả lời một truy vấn hàng loạt khi máy khách kết nối hoặc kết nối lại, rồi phát mọi thay đổi tới tất cả. Máy khách báo cáo những gì chúng quan sát được; backend rút ra kết luận. Đọc một phiên trên điện thoại sẽ xóa dấu chưa đọc trên máy tính, một trình duyệt vừa kết nối hiện đúng chấm trạng thái cho cả những phiên nó chưa từng mở, và các quy tắc phân xử vốn nằm ở phía giao diện đã chuyển sang cùng với lý lẽ và các bài kiểm thử của chúng: một hook đã báo cáo dù chỉ một lần sẽ khóa mọi suy đoán rút ra từ đầu ra thô, đầu ra chảy liên tục chỉ được coi là bận với phiên có tác nhân, không phải Codex và chưa có báo cáo chuẩn nào, còn một khoảng giữ 1200ms giữ cho một tác vụ vừa khởi động không bị hủy bởi một sự kiện kết thúc đến ngay sau đó. Việc đọc màn hình là ngoại lệ, vì nó cần lưới ký tự đã vẽ ra mà thứ đó chỉ tồn tại trong máy khách: máy khách đang nắm kích thước terminal sẽ báo cáo những gì nó đọc được, còn backend quyết định có nhận hay không — báo cáo từ bất kỳ máy khách nào khác đều bị từ chối. Nếu có chỗ nào trục trặc, đặt `vlx-arbitration` thành `frontend` trong `localStorage` sẽ trả việc phân xử về chuỗi xử lý cũ ở phía giao diện.

- **Khởi động lại một phiên không còn đóng tab của nó trên máy khách kia.** `pty://killed` không mang theo dữ liệu nào, nên bên kia không phân biệt được khởi động lại với đóng hẳn: nó coi mọi trường hợp đều là đóng, gỡ khung đó đi, rồi phản chiếu bố cục ấy ngược lại. Sự kiện này giờ cho biết máy khách nào đã kết thúc tiến trình và vì lý do gì, nên một lần khởi động lại sẽ giữ nguyên khung và chờ tiến trình mới đến. Lý do bị thiếu hoặc không nhận ra vẫn được tính là đóng — để hở một khung cho một phiên không bao giờ quay lại thì màn hình có một terminal đã chết, còn tệ hơn là đóng nhầm một khung sắp khởi động lại.

- **Một trình duyệt kết nối tới máy tính vừa khôi phục không gian làm việc không còn khởi động thật mọi phiên.** Khôi phục một không gian làm việc chỉ vẽ ra các thẻ giữ chỗ chứ không khởi chạy tiến trình, nhưng quyết định đó chỉ tồn tại ở phía máy tính; trình duyệt đi theo bố cục được phản chiếu, không phân biệt được “không chạy” với “đang chạy, chỉ là chưa từng mở ở đây”, nên nó gắn các terminal vào — mà gắn một terminal vào chính là khởi chạy nó. Giờ một nút lá đến kèm bố cục của người khác sẽ hiện thẻ giữ chỗ khi backend nói rằng đằng sau nó không có tiến trình nào. Tự mình mở một phiên thì vẫn được hiểu là bạn muốn khởi động nó, và một terminal bạn đang nhìn thì không bao giờ bị thay bằng thẻ khi tiến trình của nó kết thúc, vì có thể bạn vẫn muốn đọc những gì nó đã in ra.

- **Một thay đổi cài đặt đến được các máy khách khác ngay lập tức.** Backend xưa nay vẫn giữ bản cài đặt chuẩn, nhưng nó đổi cài đặt mà không báo cho ai, nên máy khách kia chỉ biết ở lần khởi chạy sau. Qua một kết nối từ xa thì đây không chỉ là chuyện hiển thị lệch nhau: tắt “tự mở rộng bộ lọc trạng thái” ở máy khách này chẳng có tác dụng gì khi máy khác vẫn tiếp tục thêm dòng vào danh sách dùng chung, còn máy khách có giới hạn tab sống nhỏ hơn thì dọn tab nền ngay dưới chân mọi người khác. Giờ việc ghi một cài đặt sẽ phát đi khóa nào vừa đổi, và mỗi máy khách đọc lại nó qua đúng con đường nó vẫn dùng lúc khởi động, nên các quy tắc che giá trị được bảo vệ khỏi bên gọi từ xa vẫn có hiệu lực — bản tin phát đi chỉ mang tên khóa, không bao giờ mang giá trị. Điện thoại, vốn trước đây không gửi cũng không nhận cài đặt, giờ cũng tham gia.

- **Trình duyệt chờ bố cục được phản chiếu rồi mới khôi phục bố cục của chính nó.** Một cửa sổ từ xa có hai nguồn bố cục — một nằm trong `localStorage` của chính nó, một do máy chủ đẩy xuống khi bật chế độ phản chiếu — và cái nào đến trước thì bị cái kia ghi đè. Dựng cái cục bộ lên trước không chỉ tốn một cái nháy màn hình: gắn một nút lá terminal vào là khởi chạy một tiến trình thật, và với một phiên mà tiến trình đã chấm dứt từ trước thì điều đó nghĩa là mở ra một shell chẳng ai buồn nhìn, rồi nó cứ nằm đó, vì trình duyệt chỉ tách terminal ra chứ không kết thúc chúng. Giờ trình duyệt chờ lần đồng chỉnh đầu tiên xong xuôi mới khôi phục bất cứ thứ gì, tối đa hai giây; nếu backend chậm hoặc không với tới được thì nó quay về bố cục cục bộ chứ không ngồi trơ với một cửa sổ trống. Điện thoại, cùng mọi máy khách đã tắt phản chiếu, được cho đi thẳng.

### Truy cập từ xa

- **Một kết nối SSH có thể bật chế độ phản chiếu cho dịch vụ mà nó khởi động.** Công tắc này nằm trong bảng truy cập từ xa, nhưng SSH lại khởi động một dịch vụ không giao diện trên máy ở xa, mà ở đó thì chẳng có bảng nào để bấm. Giữ Option rồi nhấp “Connect remote”, biểu mẫu SSH giờ có thêm ô “Mirror UI across clients”, mặc định tắt. Giá trị này đi theo kết nối và chỉ nằm trong bộ nhớ của dịch vụ chứ không ghi vào cơ sở dữ liệu của máy ở xa: khi bạn đồng thời dùng lại chính cơ sở dữ liệu của máy tính ở xa đó, một kết nối SSH không nên âm thầm gạt một công tắc trên bảng của người khác. Lựa chọn được ghi nhớ theo từng máy, nên chọn lại cùng một máy trong lịch sử thì nó quay về. Việc dùng lại một dịch vụ đang chạy giờ đòi hỏi phiên bản, chế độ dữ liệu và chế độ phản chiếu phải khớp cả ba — chỉ cần một trong ba khác đi là dịch vụ cũ bị thay thế, kéo theo các phiên đang chạy trên đó kết thúc, nên tùy chọn này nằm sau phím Option, cùng chỗ với công tắc cơ sở dữ liệu.

- **Máy khách đang bị phản chiếu sẽ nói rõ điều đó.** Trước đây tab và khung chia trên một máy khách đang đi theo cứ tự sắp xếp lại mà trên màn hình chẳng có gì giải thích thay đổi ấy từ đâu tới. Thanh tiêu đề giờ mang một huy hiệu Mirrored, di chuột lên sẽ có lời giải thích. Máy chủ thì không hiện huy hiệu — công tắc nằm ngay ở đó rồi.

- **Có thể chuyển tệp giữa máy của bạn và máy đang chạy terminal.** Truy cập từ xa vẫn cho xem tệp của máy bên kia nhưng không có cách nào lấy về hay gửi sang, chỉ còn cách gõ lệnh trong terminal. Bảng tệp nay có Tải xuống trong menu ngữ cảnh của tệp và Tải lên ở phần đầu, và kéo tệp từ màn hình nền vào dòng của một thư mục cũng gửi chúng tới đó. Cả hai chiều đều đi qua cùng một kết nối đã xác thực như mọi thứ khác, nên dùng được như nhau từ trình duyệt trong mạng nội bộ, từ điện thoại và từ cửa sổ kết nối từ xa. Việc truyền chia thành từng khối, có hàng đợi tiến độ bên dưới cây thư mục, và vẫn chạy tiếp khi bạn xem bảng khác. Tải xuống là một liên kết tải thông thường, do chính trình quản lý tải của trình duyệt lo: nó ghi thẳng xuống đĩa khi nhận, hiển thị tốc độ và thời gian còn lại, tạm dừng rồi tiếp tục được, với tệp cỡ nào cũng vậy và ở mọi trình duyệt, kể cả trên điện thoại. Liên kết mang một vé cấp riêng cho tệp đó và chỉ có hiệu lực vài phút, vì máy chủ này giữ thông tin xác thực trong tiêu đề, mà trình duyệt khi mở liên kết thì không gửi tiêu đề nào. Tệp tải lên được ghi dưới một tên tạm và chỉ đổi sang tên chính thức khi xong, nên lần truyền bị ngắt giữa chừng không bao giờ để lại tệp ghi dở ở chỗ đáng lẽ phải là tệp nguyên vẹn; tên đã có sẵn thì bị từ chối trước khi truyền bất cứ thứ gì. Tệp tải lên hiển thị tốc độ và thời gian còn lại, và không kết thúc khi mất kết nối: một khối lỗi sẽ chờ rồi thử lại trong khoảng một phút, mỗi lần hỏi máy chủ xem tệp tạm thực sự đã đi tới đâu thay vì gửi lại một khối có thể đã ghi xong. Ngay cả khi bỏ cuộc, số byte đó vẫn được giữ: kéo lại đúng tệp đó vào đúng thư mục là truyền tiếp từ chỗ đã dừng, kể cả sau khi tải lại trang; chỉ khi bấm hủy thì tệp dở dang mới bị bỏ đi.

### Tác nhân AI

- **Phiên Antigravity và Copilot được đặt tên theo tin nhắn đầu tiên.** Cả hai đều bị thiếu trong cơ chế đổi tên tự động, để lại những dòng “Antigravity 1, 2, 3” trong thanh bên. Sự kiện hook của Antigravity không mang chút văn bản nào của người dùng, chỉ có mã cuộc hội thoại và đường dẫn tới bản ghi hội thoại, nên tin nhắn đầu tiên được đọc ra từ chính bản ghi đó; khối siêu dữ liệu đi ngay sau nó không được đưa vào tiêu đề. Sự kiện của Copilot cũng không mang tên sự kiện, phải phân biệt bằng hình dạng, nên một phần thân có prompt mà không có tên công cụ giờ được hiểu là một lần gửi tin — nhờ vậy prompt dùng để khởi động phiên, cùng các lần gọi công cụ, được để đúng ra ngoài tiêu đề.

- **Phiên Antigravity mở lại kèm theo lịch sử của nó.** Việc tiếp tục cần mã cuộc hội thoại, mà bộ phân tích rút mã phiên ra từ tham số khởi chạy lại không nhận ra cách viết của Antigravity, nên `--conversation=<id>` chẳng bao giờ có mã nào để trỏ tới và mọi phiên mở lại đều trống trơn.

- **`vspawn --yes` tạo phiên con mà không hiện thẻ xác nhận.** Ai bật “xác nhận trước khi tạo tác vụ con” thì phải bấm qua một tấm thẻ cho từng phiên con trong cả một lượt chạy. Cờ này — còn viết được là `-y` hoặc `--no-confirm` — bỏ qua thẻ cho riêng lần gọi đó và khởi động phiên với cài đặt mặc định. Nó không đổi bản thân cài đặt, nên lần tạo phiên con tiếp theo không kèm cờ vẫn hỏi lại.

- **Ô mô hình trên thẻ tác vụ con nhận mọi thứ bạn gõ vào.** Trước đây nó là một danh sách thả xuống thuần túy, nên chỉ chọn được những mô hình có sẵn trong danh sách — mà một tác nhân thì hiểu nhiều định danh hơn thế rất nhiều: những tên có ngày tháng như `claude-opus-4-6`, những tên có tiền tố nhà cung cấp, những bí danh cấu hình ở máy. Giờ nó là một ô nhập văn bản, các mô hình đã biết treo ở danh sách thả xuống ngay bên cạnh làm lối tắt. Danh sách là gợi ý chứ không phải danh sách trắng: bạn gõ gì thì truyền đi đúng cái đó, ô để trống nghĩa là không có `--model` nào cả, còn danh sách lọc dần theo từng ký tự bạn gõ và tự gấp lại khi một định danh tự nhập không khớp với gì hết.

### Giao diện

- **Một danh sách thả xuống duy nhất, dùng ở khắp nơi.** Các danh sách thả xuống rải rác trong ứng dụng đã được chép ra từ cùng một đoạn mã hơn chục lần rồi mỗi cái trôi đi một hướng: ba màu nền bảng, bốn kiểu đổ bóng, ba màu di chuột, nút mở cao 26, 28 và 32 pixel, và dấu tick trên dòng đã chọn — thứ chỉ danh sách chọn nhiều mới cần. Giờ một thành phần duy nhất đứng sau ô chọn nhánh khi hợp nhất, ô chọn ngôn ngữ, shell mặc định và phông chữ trong cài đặt, ô chọn tác nhân, các hộp thoại worktree, ô chọn loại tác nhân khi tạo phiên mới và khi khôi phục phiên, cùng ô select gốc cuối cùng còn sót trong hộp thoại biểu mẫu. Nó cũng mang theo khả năng điều khiển bằng bàn phím mà trước đây chẳng cái nào có: phím mũi tên để di chuyển, Enter để chọn, Escape để đóng mà không đóng luôn hộp thoại phía sau, Home và End để nhảy về đầu và cuối. Hai menu ở thanh trạng thái vẫn hoạt động như cũ, còn bộ lọc trạng thái ở thanh bên thì giữ nguyên các dấu tick, vì nó đúng là loại chọn nhiều.

- **Ô mật khẩu trong bảng truy cập từ xa có thể hiện ra để xem.** Trước đây nó là một ô mật khẩu trần, gõ vào rồi thì không xem lại được; nút hình con mắt thì có sẵn, nhưng chỉ nằm trong tệp của riêng bảng kết nối. Giờ cả hai dùng chung một thành phần, và trạng thái đang hiện được đặt lại khi đóng bảng.

- **Bộ chọn IP không còn trông như một điều khiển của hệ thống.** Nó vốn là một ô select gốc, mà WKWebView khoác cho loại này bộ trang trí của hệ thống, đặt lên một bảng nền tối thì rất chỏi — đúng vấn đề của những danh sách thả xuống vừa được thay ở trên. Giờ nó dùng thành phần dùng chung, và nhãn của nó rút gọn còn “IP”, vì phần chữ ngay bên cạnh đã nói rõ nó dùng để làm gì.

### Sửa lỗi

- **Việc kiểm tra cập nhật lần nào cũng thật sự hỏi máy chủ.** Một máy khách để chạy liên tục bị ghim vào phiên bản đầu tiên nó từng thấy: đã tìm ra 0.1.101 thì nó cứ tiếp tục mời cài 0.1.101 ngay cả sau khi 0.1.104 phát hành, và “Check for updates” chỉ mở lại đúng hộp thoại cũ, vì mã cũ thoát ra sớm mỗi khi đã có một thông báo đang chờ. Giờ mỗi lần kiểm tra là một yêu cầu thật. Phiên bản mới hơn sẽ thay thông báo đang hiện trên màn hình, phiên bản y hệt hoặc một lượt tải đang chạy thì để nguyên, còn máy chủ báo không có bản cập nhật nào sẽ gỡ đi một thông báo đã cũ — có thể phiên bản đó bị rút về, hoặc bạn đã tự cài trong lúc đó. Nút “Download manually” giờ mở trang tải về trên website; trước đây nó đưa cho bạn chính gói của bộ cập nhật, thứ vốn để giải nén tại chỗ và không thể cài bằng tay.

- **Lớp phủ báo lỗi toàn màn hình không còn hiện ra khi các terminal bị hủy nhanh.** Vùng hiển thị của xterm hẹn một lần đồng bộ vùng cuộn lúc nó được tạo ra và một lần nữa lúc nó được đặt lại, mà lúc hủy thì không hủy lần nào — nên một terminal được mở rồi đóng ngay trong cùng một tác vụ, đúng thứ xảy ra khi cây phiên được dựng lại trong lúc kết nối từ xa, vẫn chạy những callback đó, gặp một bộ dựng hình đã bị xóa sạch, rồi ném lỗi. Lỗi này ném ra từ một bộ hẹn giờ, nơi cả try/catch lẫn error boundary đều với không tới, nên nó được bắt ở phạm vi toàn cục và đối chiếu thật hẹp: chỉ khi ngăn xếp hoặc thông điệp nêu đúng lần đồng bộ ấy, kèm theo nhắc tới bộ dựng hình hoặc kích thước của nó, thì lỗi mới được nuốt đi như vô hại và ghi vào nhật ký yêu cầu. Sự cố thật vẫn làm lớp phủ hiện lên.

---

## v0.1.104 — 2026-08-25

### Tác nhân AI

- **Thẻ tác vụ con giờ đưa ra đúng những mô hình mà mỗi tác nhân thực sự có, và đúng cờ mức độ suy luận mà tác nhân đó hiểu được.** Thẻ này dựng tham số khởi chạy bằng `--model` và `--effort` cho tất cả, nhưng chỉ Claude, Kiro và Antigravity viết mức độ suy luận theo cách đó — Grok và Zoo gọi nó là `--reasoning-effort`, còn Cline gọi là `--thinking`. Chọn một mức độ suy luận cho bất kỳ tác nhân nào còn lại là đưa cho CLI một cờ mà nó chưa từng nghe tới, và phiên không khởi động được. Giờ mỗi tác nhân tự khai báo tên cờ và tập giá trị của riêng mình. Ô chọn mô hình đi theo những gì từng CLI có thể cho biết: những CLI liệt kê được danh mục của mình (OpenCode, Grok, Crush, Antigravity, Cursor, pi, Kiro) sẽ được hỏi và đưa ra danh sách thật, những CLI có tập cố định (Claude, Codex, Kimi Code) đưa ra đúng tập đó, số còn lại cho bạn một ô nhập văn bản kèm ví dụ về dạng thức chúng mong đợi. Tác nhân chưa cài hoặc chưa đăng nhập sẽ nói thẳng như vậy, thay vì quay vòng mãi không dứt. Chọn “Mặc định” giờ xóa hẳn giá trị ghi đè được thừa hưởng chứ không để nguyên giá trị cũ, và chọn một mức độ suy luận không còn làm mất mô hình thừa hưởng từ phiên cha.

- **Tác vụ con sinh ra từ một phiên Kimi Code vẫn là Kimi Code.** Kimi Code bị thiếu trong danh sách mà luồng tạo tác vụ con dùng để thừa hưởng tác nhân của phiên cha, nên các phiên con của nó âm thầm quay về tác nhân mặc định.

### Không gian làm việc

- **Một nhóm có thể chuyển sang worktree sau khi đã tạo xong.** Worktree được chọn ngay lúc tạo nhóm và cố định từ đó về sau; đổi ý nghĩa là phải xóa nhóm rồi dựng lại. Nhấp chuột phải vào một nhóm rồi chọn “Move to Worktree…” để tạo worktree mới, gắn vào một worktree sẵn có, hoặc trỏ lại một nhóm vốn đã gắn. Chỉ bản thân nhóm thay đổi: các phiên đang ở bên trong vẫn giữ đúng thư mục lúc chúng được tạo — một phiên đang chạy không thể bị chuyển sang thư mục khác ngay dưới chân nó — còn các phiên tạo sau đó sẽ khởi động trong worktree.

- **Chế độ phản chiếu giờ bao trùm toàn bộ cây thanh bên.** Trước đây nó chỉ chia sẻ lựa chọn và các bảng đã thu gọn; ô tìm kiếm cùng các bộ lọc trạng thái và dấu đánh dấu vẫn nằm cục bộ, với lập luận rằng đồng bộ chúng sẽ làm phiền người đang tra cứu. Lập luận đó ngược: phản chiếu nghĩa là hai cửa sổ giữ cùng một trạng thái, chứ không phải cửa sổ này diễn lại từng phím gõ của cửa sổ kia — bộ lọc bật ở đây thì cũng bật ở kia. Thứ thực sự làm phiền người dùng là hai bên hiển thị hai cây khác nhau. Giờ mọi phép chiếu của thanh bên đều được truyền đi: bố cục chia khung, tên của từng phép chiếu, nội dung ô tìm kiếm, các bộ lọc trạng thái và dấu đánh dấu, cùng trạng thái thu gọn của riêng nó. Định dạng ảnh chụp trạng thái đã chuyển sang phiên bản 2, và máy khách chạy phiên bản cũ sẽ dừng phản chiếu thay vì áp dụng nửa khung hình, nên hãy tải lại những cửa sổ bạn để mở suốt quá trình nâng cấp.

### Giao diện

- **Đóng cửa sổ trên macOS giờ hỏi đúng câu hỏi mà việc thoát ứng dụng vẫn hỏi.** ⌘Q và mục menu đều đi qua hộp xác nhận của chính ứng dụng, nhưng nút đóng màu đỏ thì hủy cửa sổ ngay lập tức — mà chính cửa sổ đó lại chứa webview nơi hộp thoại xác nhận sống. Kết quả là bạn hoặc không thấy xác nhận nào, hoặc chỉ thấy bản dự phòng gốc rút gọn của hệ điều hành, không có ô “lưu không gian làm việc” và văn bản thì chưa dịch. Cả ba nền tảng giờ đều giữ cửa sổ mở cho tới khi bạn trả lời.

- **Ô “lưu không gian làm việc” được bật sẵn, và nó nằm yên ở nơi bạn đặt.** Mất một bố cục thì thiệt hơn là có thừa một ảnh chụp, nên ô này mặc định đã tick. Trước đây nó còn hay quên: cài đặt được ghi xuống cơ sở dữ liệu qua một khoảng chờ gộp 400ms, mà việc thoát lại giết tiến trình ngay trong khoảng đó, nên lần khởi chạy sau đối chiếu với giá trị cũ và trả thay đổi của bạn về như trước. Giờ phần ghi được đẩy xuống đĩa trước khi thoát, kèm trần 600ms để một backend treo không làm nút xác nhận quay mãi. (Do FarhadGSRX đóng góp.)

- **Mật khẩu trong bảng kết nối từ xa có thể hiện ra để xem.** Cả mật khẩu URL lẫn mật khẩu SSH đều có nút hình con mắt để chuyển qua lại giữa che dấu và văn bản thường. Trạng thái đang hiện chỉ áp cho riêng ô đó và được đặt lại khi đóng bảng, nên không bao giờ có mật khẩu nào bị bỏ quên trên màn hình.

- **Huy hiệu bộ lọc ở thanh bên đếm mọi bộ lọc đang bật.** Bộ lọc theo dấu đánh dấu chỉ làm sáng nút lên mà không nói gì thêm, nên huy hiệu có thể hiện số 1 trong khi hai bộ lọc đang hoạt động. Giờ nó đếm cả trạng thái lẫn dấu đánh dấu và khớp với các dấu tick trong danh sách thả xuống; một bộ lọc trạng thái đơn lẻ vẫn giữ chấm màu của nó.

### Sửa lỗi

- **Cập nhật tự động trên macOS đã hoạt động trở lại.** Các gói v0.1.103 mang theo những mục đồng hành kiểu AppleDouble (`._VelaTerm.app`); bộ cập nhật cắt bỏ thành phần đầu tiên của đường dẫn — để lại một đường dẫn rỗng — rồi từ chối giải nén cả kho lưu trữ. Cả hai kiến trúc đều dính, nên mọi người dùng macOS đang ở v0.1.103 đều mắc kẹt tại đó. Khâu đóng gói giờ không còn ghi ra những mục đó nữa.

- **Các điều khiển gốc của hệ thống đi theo giao diện của ứng dụng khi nó khác với hệ thống.** Việc áp dụng một giao diện chỉ đặt màu của riêng ứng dụng mà không bao giờ cập nhật `color-scheme` — giá trị này chỉ được lấy một lần lúc khởi động theo tùy chọn của hệ thống rồi không đổi nữa — nên hộp kiểm, danh sách thả xuống và thanh cuộn vẫn tối trong khi ứng dụng đang sáng trên một hệ thống tối. (Do FarhadGSRX đóng góp.)

- **Bản vừa nhân bản về đã dựng được trở lại.** Crate Rust nhúng `../dist` vào lúc biên dịch, mà lệnh dev thì không tạo ra thư mục đó, nên một kho vừa nhân bản về đã hỏng ngay khi biên dịch, trước cả lúc kịp chạy. Script dựng giờ tự tạo thư mục khi nó chưa có. (Do FarhadGSRX đóng góp.)

---

## v0.1.103 — 2026-08-24

### Sửa lỗi

- **Phiên Codex trên Windows không còn từ chối khởi động.** Mỗi phiên Codex đều thất bại ngay lập tức với `unexpected argument '--codex-hook'` vì bảng TOML của lifecycle hook được truyền qua dòng lệnh chứa dấu cách và dấu ngoặc kép, và `codex.cmd` cài qua npm xử lý lại qua cmd.exe — cmd.exe loại bỏ dấu ngoặc kép và tách giá trị thành nhiều đối số theo dấu cách. Giờ đây Windows bỏ qua việc tiêm hook; phát hiện trạng thái quay về cơ chế heuristic notify / screen / busy hiện có, vẫn báo cáo trạng thái rảnh và bận nhưng kém chính xác hơn hook. macOS và Linux không bị ảnh hưởng, tiếp tục sử dụng hook.

- **Đã hoàn tác bản sửa lỗi IME tiền soạn thảo trên Windows từ v0.1.102.** Bản sửa lỗi khôi phục lớp phủ soạn thảo cho đầu vào tiếng Trung, Nhật, Hàn đồng thời thêm màu nền, viền 1px và bo tròn góc, khiến khi gõ phím trong terminal xuất hiện một ô nhỏ bao quanh văn bản tiền soạn thảo — điều không nên xảy ra trong terminal. Vì kích thước lớp phủ, hình học của container phụ trợ và việc dọn dẹp textarea phụ thuộc lẫn nhau, toàn bộ thay đổi phải được hoàn tác cùng lúc. Vấn đề gốc — gõ CJK mù trên Windows — vẫn chưa được giải quyết và được theo dõi tại issue #6.

---

## v0.1.102 — 2026-08-23

### Tác nhân AI

- **Cấu hình sẵn cho tác nhân: chạy song song nhiều CLI tương thích.** Mỗi loại tác nhân trước đây bị gắn cứng vào một tệp thực thi duy nhất, nên một bản fork, một bản dựng nightly hay một CLI khác nói cùng giao thức đều không có đường vào — bạn phải sửa tham số khởi chạy của một loại sẵn có và mất đi bản gốc. Giờ đây mỗi cấu hình sẵn tự khai báo tệp thực thi, biểu tượng và tham số khởi chạy của riêng nó, đồng thời xuất hiện trong menu tạo phiên mới bên cạnh các loại tích hợp. Phiên ghi lại cấu hình sẵn đã tạo ra nó, nên fork một phiên vẫn dùng đúng tệp thực thi đó; và cấu hình sẵn tạo trên máy tính cũng hiện ra ở các trình duyệt đã ghép nối lẫn máy khách từ xa, kèm cả biểu tượng, vì biểu tượng được truyền dưới dạng dữ liệu chứ không phải một đường dẫn trên một máy cụ thể. Các phiên hiện có không bị đụng tới: cơ sở dữ liệu từ phiên bản cũ vẫn khởi động y như trước.

- **Thẻ tác vụ con chọn được mô hình và mức độ suy luận, và một lần trả lời là xong ở mọi nơi.** Khi tác nhân xin tạo một tác vụ con, thẻ xác nhận giờ cho chọn mô hình và — nếu tác nhân hỗ trợ — mức độ suy luận, điền sẵn theo chính tham số khởi chạy của phiên cha, nên trường hợp thường gặp chỉ cần một cú nhấp. Chuyển thẻ sang một tác nhân khác sẽ tính lại cả hai giá trị, nhờ vậy tên mô hình của CLI này không còn lọt vào dòng lệnh của CLI khác. Thẻ hiện ra trên mọi máy khách đang kết nối, và trả lời ở một nơi giờ sẽ đóng nó ở những nơi còn lại; lần trả lời đầu tiên cũng giành lấy tác vụ trên máy chủ, nên xác nhận trên điện thoại và trên máy tính trong cùng một giây chỉ tạo ra một worktree và một phiên con, thay vì hai.

### Không gian làm việc

- **Chế độ phản chiếu: một bố cục dùng chung cho mọi máy khách.** Luồng terminal xưa nay vẫn dùng chung — một PTY, một luồng byte — nhưng cách sắp xếp xung quanh nó chỉ nằm trong bộ nhớ trình duyệt của từng máy khách, nên một trình duyệt mở qua mạng LAN hiển thị tab và khung chia của riêng nó, còn sắp xếp lại ở màn hình này thì màn hình kia không hay biết. Khi bật chế độ phản chiếu, các tab, các khung chia, phiên đang hoạt động, lựa chọn ở thanh bên và các bảng đã thu gọn đều được phát tới mọi máy khách và mọi máy khách đều đi theo. Công tắc nằm ở phía máy chủ, trong bảng truy cập từ xa. Sắp xếp lại ở bên nào cũng có hiệu lực ở bên kia; một phiên rời khỏi bố cục của cửa sổ này thì được tách ra chứ không bị kết thúc, nên việc đi theo máy khác không bao giờ giết tiến trình của ai; và việc áp dụng bố cục của máy khác không cướp bàn phím khỏi người đang gõ tại chỗ. Điện thoại đứng ngoài chuyện này — điều hướng hai cấp trên điện thoại là một kiểu giao diện khác, chép cây khung chia của máy tính sang đó chẳng giúp được gì.

- **Tab Git ở thanh bên phải đã thành một trình khách Git dùng được.** Trước đây nó chỉ liệt kê các tệp đã thay đổi. Giờ nó đưa vào và gỡ khỏi vùng chờ commit từng tệp hoặc cả nhóm, hủy bỏ thay đổi, viết commit (kể cả amend), và hiển thị lịch sử commit kèm danh sách tệp và diff của từng commit — tất cả chia thành các mục có thể gấp lại: đã vào vùng chờ, đã thay đổi, chưa theo dõi và đã commit. Đường dẫn được tính từ gốc kho lưu trữ, nên một phiên mở trong thư mục con sẽ thao tác đúng những tệp mà nó hiển thị, còn HEAD tách rời thì được ghi rõ như vậy thay vì hiện ra một nhánh tên là HEAD.

### Giao diện

- **⌘Q giờ hỏi đúng câu hỏi mà việc đóng cửa sổ vẫn hỏi.** Mục Quit trong menu ứng dụng vốn là mục của hệ thống, nó kết thúc tiến trình ngay lập tức: nhấn ⌘Q sẽ bỏ qua hộp xác nhận “lưu không gian làm việc” mà nút đóng vẫn hiển thị, nên cùng một ý định lại cho ra hai hành vi khác nhau tùy cách bạn diễn đạt. Cả hai lối giờ đều đi qua một hộp xác nhận duy nhất. Nếu cửa sổ hiển thị hộp xác nhận đó đã tải lại hoặc đã sập trong lúc chờ, nhấn ⌘Q lần nữa sẽ hỏi lại và chuyển sang hộp thoại gốc của hệ điều hành, thay vì để ứng dụng rơi vào tình trạng không thoát được.

- **Gợi ý phím tắt hiển thị đúng những phím thực sự hoạt động.** Mặc định khác nhau theo từng nền tảng, còn trình duyệt thì giữ các tổ hợp ⌘/Ctrl kèm chữ cái cho riêng nó — ⌘D lưu dấu trang, ⌘T mở tab mới — nên trên macOS, các phím tắt ⌘ của ứng dụng chẳng bao giờ tới được trang khi mở VelaTerm bằng URL. Tab trình duyệt thông thường giờ dùng tổ hợp Ctrl+Alt trên mọi hệ điều hành, còn ứng dụng máy tính và cửa sổ kết nối từ xa vẫn giữ ⌘. Chú giải và gợi ý trên tab trống hiển thị đúng tổ hợp đang có hiệu lực, kể cả tổ hợp do bạn tự gán lại, thay vì một tổ hợp ⌘ gắn cứng; và terminal chặn đúng những tổ hợp mà ứng dụng đã nhận, nên gán lại một thao tác thì phím cũng đi theo thao tác đó.

- **Danh sách phông chữ có sẵn thêm Nerd Fonts và CJK, còn phông tự nhập mà máy chưa cài thì được báo rõ.** Danh sách có sẵn được bổ sung các họ Nerd Font và CJK thông dụng, còn phông gõ tay giờ được hiển thị lại và kiểm tra: nếu hệ thống không có phông đó, trang cài đặt sẽ nói thẳng, thay vì âm thầm quay về một phông mặc định chẳng giống chút nào với thứ bạn yêu cầu.

- **Các ô nhập trên macOS không còn tự viết hoa hay tự sửa nội dung bạn gõ.** Tính năng tự viết hoa, tự sửa và kiểm tra chính tả của hệ thống áp lên mọi ô nhập trong ứng dụng, kể cả tên phiên và ô nhập lệnh, khiến “npm” biến thành “Npm”. Giờ tất cả đều đã tắt ở mọi nơi.

### Windows

- **Gõ tiếng Trung, tiếng Nhật hay tiếng Hàn lại thấy được chữ đang soạn và cửa sổ gợi ý.** Trước đây cả hai đều vô hình — bạn gõ mù và chỉ thấy kết quả sau khi nhấn Enter. Thủ phạm là hai quy tắc CSS của chính chúng tôi: khung chứa lớp phủ chữ đang soạn co lại còn không có chiều rộng, và độ lệch `right` của lớp phủ nằm trong khung đó cũng tính ra thành không có gì. Cửa sổ gợi ý biến mất theo, vì hệ điều hành định vị nó dựa trên hình chữ nhật của lớp phủ. Lớp phủ giờ được vẽ trở lại và khoác màu của ứng dụng, còn phần tử nhập vô hình đỡ bên dưới nó thì nhả kích thước ngay khi soạn xong, nhờ vậy nhấp và kéo trên vùng đó sẽ tới được terminal chứ không rơi vào một phần tử rỗng vẫn cứ che mất nó như trước.

- **Thanh tiêu đề gốc đi theo cài đặt sáng/tối.** Ứng dụng vẫn dùng thanh tiêu đề của hệ thống, mà Windows thì vẽ nó màu sáng cho tới khi được bảo khác đi, nên phía trên giao diện tối luôn có một dải trắng. Giờ thanh tiêu đề khớp với ứng dụng, kể cả những cửa sổ mở sau như cửa sổ SSH và cửa sổ kết nối từ xa. Chọn “theo hệ thống” sẽ trả quyền quyết định lại cho hệ điều hành thay vì ghim cứng một giá trị.

- **Ô vuông lạ khi khởi động nguội đã hết.** Plugin chống chạy nhiều phiên bản tạo một cửa sổ thông điệp ẩn nhưng chưa bao giờ cho nó độ trong suốt mà chính kiểu dáng của nó hứa hẹn, nên đôi khi Windows kéo cửa sổ kích thước bằng không lên mức tối thiểu và vẽ ra một ô vuông nhỏ trong lúc khởi động. Giờ cửa sổ đó đã thực sự trong suốt; hành vi chống chạy nhiều phiên bản không đổi.

### Hiệu năng

- **Truy cập từ xa tải ít hơn hẳn ở lần vẽ đầu tiên.** Các tài nguyên tĩnh giờ được nén theo yêu cầu và gửi kèm thông tin kiểm chứng bộ nhớ đệm, nên lần truy cập thứ hai chỉ kiểm chứng lại chứ không tải lại từ đầu; còn các gói ngôn ngữ và những bộ dựng hình tùy chọn của terminal chỉ được tải khi có thứ gì đó cần đến, thay vì nằm sẵn trong lần tải đầu. Cộng lại, lượng dữ liệu truyền lần đầu giảm còn khoảng một phần năm so với trước.

### Sửa lỗi

- **Phiên con giờ khởi động giống hệt phiên đã yêu cầu tạo ra nó.** Phiên con không thừa hưởng chế độ quyền lẫn tham số khởi chạy của phiên cha, nên con của một phiên đang chạy ở chế độ bỏ qua xác nhận lại hiện lên và hỏi xác nhận, còn mô hình đã ghim ở phiên cha thì bị bỏ mất. Giờ cả hai đều được thừa hưởng, và khi không có thì lấy mặc định toàn cục của loại tác nhân — đúng những mặc định mà menu “phiên tác nhân mới” vẫn áp dụng.

- **Kết nối lại cửa sổ từ xa không còn báo nhầm “xác thực thất bại”.** Khi cửa sổ kết nối lại, WebSocket mới và WebSocket bị nó thay thế chạy đua với nhau; việc dọn dẹp bên thua lại bị báo thành lỗi xác thực, và biểu ngữ đổ oan cho một cặp ghép nối hoàn toàn hợp lệ là đã bị từ chối.

- **Không còn kéo được một nhóm vào chính cây con của nó.** Thả một nhóm lên một trong các hậu duệ của chính nó sẽ làm cả nhánh đó rời khỏi cây, và các phiên bên trong biến mất khỏi thanh bên cho đến khi cơ sở dữ liệu được sửa bằng tay. Giờ thao tác di chuyển này bị từ chối.

- **Đầu ra của tác nhân giữ nguyên màu khi VelaTerm được khởi chạy từ một công cụ khác.** Terminal thừa hưởng môi trường của thứ đã khởi chạy nó, nên khi mở từ một IDE hay một bộ khung tác nhân có export `NO_COLOR`, `CI` hoặc `FORCE_COLOR=0`, mọi giao diện TUI của tác nhân bên trong VelaTerm đều hiện ra đơn sắc, dù terminal vẫn công bố hỗ trợ màu đầy đủ. Các giá trị thừa hưởng đó giờ bị loại bỏ khi phiên khởi động; còn chính các biến đó nếu bạn export trong hồ sơ shell của mình thì vẫn có hiệu lực, vì hồ sơ ấy chạy bên trong phiên.

## v0.1.101 — 2026-08-15

### Truy cập từ xa

- **Chọn địa chỉ mà liên kết chia sẻ sử dụng — địa chỉ Tailscale giờ đã hiển thị.** Danh sách địa chỉ trước đây chỉ chấp nhận các dải IPv4 riêng tư truyền thống, nên các mạng lưới VPN như Tailscale — vốn cấp địa chỉ từ dải NAT cấp nhà mạng (100.64.0.0/10) — bị âm thầm loại khỏi bảng truy cập từ xa và liên kết ghép nối, dù máy chủ vốn đã truy cập được qua các địa chỉ đó. Các địa chỉ này giờ được liệt kê; đường hầm VPN xếp cuối để không bao giờ trở thành mặc định. Bộ chọn IP mới trong bảng — hiển thị trước khi khởi động lẫn khi đang chạy — liệt kê từng ứng viên kèm tên giao diện mạng và đánh dấu đường hầm VPN; chọn một địa chỉ sẽ đưa URL của nó lên đầu và tạo lại liên kết ghép nối với đúng máy chủ đó, nhờ vậy liên kết sao chép được hoạt động trên thiết bị chỉ tới được máy này qua VPN mà không phải sửa URL thủ công. Mã QR bên dưới liên kết ghép nối có thể quét trực tiếp bằng điện thoại. Lựa chọn được ghi nhớ; nếu giao diện mạng đã chọn biến mất, bảng sẽ quay về “Tự động” mà không quên lựa chọn. Bản thân máy chủ không thay đổi và vẫn lắng nghe trên mọi giao diện mạng. Chọn một địa chỉ chỉ xuất hiện sau khi máy chủ khởi động — chẳng hạn một VPN kết nối muộn — giờ cũng cập nhật ngay URL được sao chép và mã QR, thay vì chỉ liên kết ghép nối cho đến lần khởi động lại tiếp theo; các đường hầm VPN luôn xếp sau địa chỉ LAN trên mọi nền tảng, địa chỉ chọn khi máy chủ đang dừng sẽ quyết định liên kết ghép nối đầu tiên sau khi khởi động, và các lần tạo lại liên kết chồng chéo không còn ghi đè liên kết mới hơn bằng liên kết cũ hơn.

- **Chia sẻ giờ đây tồn tại qua lần khởi động lại.** Trước đây token ghép nối được tạo lại mỗi khi máy chủ khởi động: chỉ cần đóng rồi mở lại VelaTerm là mọi liên kết đã chia sẻ âm thầm mất hiệu lực, và mọi điện thoại đều phải ghép nối lại. Giờ đây token, các thiết bị đã ghép nối và danh sách thiết bị bị chặn được lưu vào một tệp trong thư mục dữ liệu mà chỉ chủ sở hữu đọc được: thiết bị đã ghép nối sẽ kết nối lại bằng URL đã lưu sau khi khởi động lại — mật khẩu truy cập vẫn là yếu tố thứ hai bắt buộc — và thiết bị đã bị thu hồi vẫn bị thu hồi. VelaTerm cũng ghi nhớ rằng chia sẻ đang bật: thoát ứng dụng khi máy chủ đang chạy thì lần khởi chạy tiếp theo sẽ tự động bật lại trên cùng cổng, cả trong ứng dụng máy tính lẫn trên máy chủ không giao diện chạy `--serve`; nếu bạn tự dừng máy chủ thì sẽ không có gì tự khởi động. Nếu khởi động tự động thất bại, chẳng hạn vì cổng đang bị chiếm, ứng dụng vẫn khởi động bình thường và bảng truy cập từ xa hiển thị lý do. Ô nhập cổng giờ ghi nhớ cổng bạn đã thực sự dùng thay vì quay về giá trị mặc định, và "Tạo lại liên kết" vẫn là công tắc vô hiệu hóa tường minh: nó lập tức phát hành token mới, làm mất hiệu lực mọi liên kết cũ và ghi đè trạng thái đã lưu. Bản thân mật khẩu truy cập không bao giờ được ghi ra đĩa — chỉ lưu một hàm băm tiêu tốn bộ nhớ (Argon2id).

### Bảo mật

- **Thiết bị đã ghép nối không còn tự quản lý được việc chia sẻ.** Trước đây, bất kỳ trình duyệt đã ghép nối nào cũng có thể gọi những lệnh quản trị giống hệt ứng dụng máy tính — tạo liên kết ghép nối mới (việc này cũng xóa danh sách chặn thiết bị), liệt kê và thu hồi các thiết bị khác, hay dừng và cấu hình lại máy chủ — và kho cài đặt trao cho mọi máy khách toàn bộ bảng cài đặt, gồm cả mã băm tốn bộ nhớ của mật khẩu truy cập và các cài đặt tự khởi động mà lần chạy sau sẽ đọc. Các lệnh quản trị giờ chỉ dành cho ứng dụng máy tính và vỏ Electron; API cài đặt lọc các khóa truy cập từ xa và token Gitea khỏi mọi lần đọc từ thiết bị đã ghép nối và từ chối việc ghi vào chúng. Thiết bị đã ghép nối vẫn giữ đúng vai trò của việc ghép nối — các phiên terminal với quyền truy cập shell đầy đủ — nhưng không còn đọc được giá trị kiểm chứng mật khẩu, mời hay trục xuất thiết bị khác, hoặc đổi cổng mà lần khởi động sau sẽ dùng. Các lệnh đọc, ghi hoặc xóa bí mật đã lưu — token Gitea và mật khẩu máy chủ được ghi nhớ — giờ cũng bị từ chối với thiết bị đã ghép nối, và các lệnh nhận đường dẫn — đọc, xem trước, ghi, tạo, đổi tên và xóa, cũng như hiển thị git diff của một tệp hay chọn thư mục để nhân bản kho lưu trữ — phân giải liên kết tượng trưng trước rồi từ chối các đường dẫn nằm trong thư mục dữ liệu của chính VelaTerm, nơi lưu trạng thái ghép nối và các khóa; mọi đường dẫn khác vẫn hoạt động, nên việc duyệt và chỉnh sửa tệp từ xa vẫn nguyên vẹn. Một bài kiểm thử liệt kê mọi lệnh từ xa nhận đường dẫn, nên lệnh mới không thể lặng lẽ vượt qua bước kiểm tra này. Khi một trong các lớp bảo vệ này từ chối yêu cầu, trình duyệt giờ hiển thị thông báo đã được dịch hẳn hoi thay vì lỗi tiếng Anh thô.

- **Việc thu hồi hoặc tạo lại liên kết giờ cũng bền vững trong cấu hình hai phiên bản.** Trên máy chủ không giao diện (`--serve`) có bật tự khởi động, hai phiên bản máy chủ mỗi bên giữ một bản sao riêng của trạng thái ghép nối đã lưu và ghi lại toàn bộ: một lần thu hồi hay một liên kết mới thực hiện qua bên này có thể bị bên kia âm thầm hoàn tác. Mọi phiên bản trong cùng một tiến trình giờ dùng chung một trạng thái ghép nối cho mỗi thư mục dữ liệu: thu hồi và xoay vòng có hiệu lực ở khắp nơi ngay lập tức, và đúng một nơi ghi tệp; tệp vẫn là nguồn dữ liệu gốc qua những lần khởi động lại thực sự.

- **Đăng nhập sai lặp lại bị hãm lại.** Việc kiểm tra mật khẩu truy cập dùng Argon2id, cố ý tốn kém — và bất kỳ ai với tới cổng đều có thể thử. Sau năm lần sai từ một địa chỉ, các lần thử tiếp theo bị từ chối trong một phút trước khi bất kỳ phép băm nào diễn ra, và bản thân phép băm giờ chạy ngoài vòng lặp sự kiện của máy chủ với mức trần cứng cho số lần kiểm tra đồng thời: một trận lụt mật khẩu sai không còn làm máy chủ bão hòa vì băm tốn bộ nhớ hay chậm đi với các thiết bị đã kết nối. Bộ hãm nằm trong bộ nhớ và được đặt lại cùng máy chủ; rào chắn thật sự vẫn là token ghép nối và mật khẩu. Giới hạn giờ được chia sẻ giữa mọi phiên bản máy chủ dùng chung một thư mục dữ liệu — cấu hình hai phiên bản với `--serve` không còn nhân đôi số lần thử — và mỗi lần thử được giữ chỗ trước khi bắt đầu kiểm tra mật khẩu, nên các yêu cầu song song từ cùng một địa chỉ không thể lách dưới giới hạn. Trình duyệt bị giới hạn giờ thấy một thông báo giới hạn tần suất riêng trên màn hình đăng nhập thay vì bị báo sai mật khẩu; ngoài ra, việc bị giới hạn không còn bị ghi nhớ như mật khẩu sai: hết thời gian chờ, lần thử tiếp theo lại được xử lý mà không cần tải lại trang. Một lần thử bị bỏ dở giữa chừng — tab bị đóng khi mật khẩu còn đang được kiểm tra — giờ giải phóng chỗ đã giữ ngay lập tức thay vì bị tính cho địa chỉ đó suốt phần còn lại của phút, và một lần đăng nhập thành công chỉ giải phóng phần giữ chỗ của chính nó thay vì xóa toàn bộ bản ghi của địa chỉ: sau một địa chỉ mạng dùng chung, việc ai đó đăng nhập đúng không còn đặt lại ngân sách thử của kẻ tấn công, và các lần sai đã ghi nhận chỉ hết hạn cùng với phút của chúng.

- **Bí mật trên đĩa và trong nhật ký được xử lý cẩn thận hơn.** Tệp trạng thái ghép nối và khóa mã hóa đầu cuối giờ được tạo chỉ chủ sở hữu đọc được ngay từ đầu, thay vì bị giới hạn sau lần ghi đầu tiên, và cơ sở dữ liệu phiên — nơi chứa mã băm mật khẩu — cũng bị giới hạn cho chủ sở hữu. Máy chủ không giao diện (`--serve`) không còn in bí mật sống lâu của liên kết ghép nối vào nhật ký: nếu đầu ra không phải terminal, liên kết bị giữ lại và một chỉ dẫn hiện thay thế; `--print-pairing` bật lại điều đó một cách tường minh. Sổ đăng ký thiết bị bị giới hạn ở 32 mục với tên bị giới hạn độ dài, để máy khách đã ghép nối không thể làm tệp lưu phình to vô hạn, và nếu việc lưu một lần thu hồi hay liên kết mới thất bại, lỗi giờ đến tay nơi gọi thay vì chỉ nằm trong một dòng nhật ký. Tự khởi động không còn thay thế máy chủ đã được khởi động thủ công, và lỗi tự khởi động cũ biến mất ngay khi bạn tự dừng máy chủ.

### Sửa lỗi

- **Giờ đây có thể quản lý ghép đôi từ shell Electron.** Việc tạo liên kết ghép đôi, liệt kê các thiết bị đã ghép đôi và thu hồi một thiết bị trước đây chỉ tồn tại dưới dạng lệnh trên máy tính (Tauri); bộ điều phối WebSocket mà shell Electron và các trình khách trình duyệt sử dụng trả về "Unknown command", khiến bảng truy cập từ xa không hoạt động ở đó. Cả ba lệnh nay đều đi qua cùng các hàm lõi trên cả hai kênh truyền, nên chúng không thể lệch nhau, và các bài kiểm tra hồi quy bao phủ các tuyến điều phối mới — bao gồm việc tạo một liên kết ghép đôi thật với một máy chủ cục bộ đang chạy.

## v0.1.100 — 2026-08-10

### Tác nhân AI

- **Kiro CLI trở thành một loại phiên hạng nhất.** Phiên Kiro có nút riêng trong cây, có chấm trạng thái Đang làm việc / Đang chờ chuẩn xác do chính lifecycle hooks của Kiro điều khiển, có thông báo khi một lượt kết thúc, tự động tiếp tục đúng cuộc hội thoại cũ khi bạn mở lại nút, có tham số khởi chạy cùng công tắc bỏ qua xác nhận, và khởi chạy qua vspawn — mọi thứ mà các tác nhân khác đã có. VelaTerm sao chép tác nhân Kiro mặc định của bạn thành một tác nhân `vlx-term` riêng, thêm lifecycle hooks chỉ quan sát vào bản sao rồi khởi chạy bản sao đó — tệp tác nhân của bạn không bao giờ bị sửa, còn prompt, công cụ và máy chủ MCP thì đi theo nguyên vẹn. Kiro không có hook yêu cầu quyền, nên chấm trạng thái vẫn là Đang làm việc trong lúc chờ bạn phê duyệt.

### Sửa lỗi

- **Chương trình khởi chạy từ terminal không còn thừa hưởng môi trường của chính AppImage (Linux).** Trình khởi chạy AppImage trỏ `PYTHONHOME`, `PYTHONPATH`, `PERLLIB`, `QT_PLUGIN_PATH` và các đường dẫn plugin GStreamer vào thư mục mount tạm thời của gói, đồng thời đặt các thư mục trong gói lên trước mọi thứ khác trong `PATH` và `LD_LIBRARY_PATH`. Terminal giao toàn bộ môi trường của nó cho shell mà nó khởi chạy, nên `python3` của hệ thống đi tìm thư viện chuẩn bên trong gói rồi từ chối chạy, còn những chương trình liên kết động khác thì nạp bản sao thư viện trong gói thay vì bản của hệ thống. VelaTerm nay loại bỏ các đường dẫn của gói trước khi khởi chạy shell hoặc công cụ bên ngoài, và giữ nguyên những giá trị do chính bạn đặt. `APPDIR` và `APPIMAGE` vẫn hiển thị, nên các chương trình cần kiểm tra xem mình có đang chạy từ AppImage hay không vẫn có câu trả lời. Chỉ các bản dựng AppImage bị ảnh hưởng; gói deb, macOS và Windows vẫn như trước.

## v0.1.99 — 2026-08-09

### Terminal

- **Shift+Enter xuống dòng thay vì gửi đi.** Terminal không có mã hóa cho Enter kèm phím bổ trợ, nên các CLI tác nhân như Claude Code và Codex chỉ nhận được một ký tự xuống dòng thông thường và gửi nội dung đi khi bạn còn đang viết. VelaTerm nay phát ESC+CR, đúng chuỗi mà những công cụ đó mong đợi từ ánh xạ phím của iTerm2, nhờ vậy nhập nhiều dòng đã dùng được — kể cả trên macOS, nơi trước đây bộ xử lý phím tùy chỉnh hoàn toàn không được cài. Trong lúc gõ bằng bộ gõ, mọi thứ giữ nguyên: Enter vẫn dùng để chọn từ gợi ý.

### Dự án và tổ chức

- **Làm mới trạng thái của một phiên duy nhất.** Trong khung đang bật bộ lọc trạng thái, mỗi phiên có thêm thao tác «Làm mới trạng thái», đánh giá lại đúng phiên đó theo điều kiện của chính khung ấy rồi thêm vào hoặc loại bỏ, trong khi mọi phiên khác giữ nguyên vị trí. Thao tác thuộc về khung đã mở menu, nên các lần chia lồng nhau không bao giờ mượn bộ lọc của khung khác. Kết quả được lưu riêng theo từng khung và khôi phục sau khi khởi động lại.
- **Bỏ đánh dấu chỉ cần một cú nhấp.** Chọn lại biểu tượng cảm xúc đang áp dụng sẽ gỡ bỏ nó, nên mục riêng để bỏ đánh dấu cùng đường phân cách đã được loại đi. Huy hiệu biểu tượng cảm xúc trên nút lọc cũng bị bỏ: phần làm nổi bật đã cho biết bộ lọc đánh dấu đang bật, còn cụ thể là biểu tượng nào thì menu có ghi.

### Sửa lỗi

- **Tích hợp desktop của AppImage trên Linux cài được trên mọi máy.** Biểu tượng đi kèm là một liên kết tượng trưng trỏ tới đường dẫn tuyệt đối trên máy build, nên những công cụ như Gear Lever và AppImageLauncher không trích xuất được, dù bản thân ứng dụng vẫn chạy bình thường. Nay liên kết đã là tương đối. Yêu cầu glibc công bố cũng được đính chính thành 2.35 sau khi đo cả các thư viện đi kèm chứ không riêng tệp thực thi, nghĩa là Ubuntu 22.04 là bản phân phối cũ nhất mà ứng dụng desktop hỗ trợ.

## v0.1.98 — 2026-08-02

### Tác nhân AI

- **Grok Build trở thành tác nhân hạng nhất trong VelaTerm.** Cài đặt, khởi chạy và tiếp tục Grok 4.5 với ID phiên ổn định, lifecycle hooks chính thức, trạng thái làm việc và quyền chính xác, bản ghi hội thoại đã hợp nhất, chi tiết sử dụng cùng biểu tượng chính thức thích ứng theo giao diện trên máy tính, trình duyệt và thiết bị di động.

### Dự án và tổ chức

- **Chia thanh bên dự án thành các chế độ làm việc độc lập.** Mọi khung cây đều có thể tiếp tục chia xuống dưới và khôi phục sau khi khởi động lại phần tìm kiếm, bộ lọc trạng thái và biểu tượng cảm xúc, trạng thái thu gọn cùng tỷ lệ kích thước riêng. Tất cả các khung vẫn là hình chiếu của cùng một cây dự án do backend quản lý, vì vậy thay đổi luôn đồng bộ mà không nhân đôi dữ liệu nghiệp vụ.
- **Đánh dấu và lọc nút mà không mất ngữ cảnh.** Dự án, nhóm và phiên đều có thể mang dấu biểu tượng cảm xúc. Một vùng chứa được đánh dấu sẽ giữ nguyên toàn bộ cây con; thành viên theo trạng thái vẫn ổn định trong lúc làm việc; cả bổ sung động và làm mới thủ công đều được hỗ trợ; điều kiện trạng thái và biểu tượng cảm xúc được kết hợp theo phép hợp.
- **Tạo dự án trống ngay tại chỗ.** Chọn thư mục cha, xác thực tên rồi tạo và nhập thư mục trong cùng một quy trình. Nếu chỉ bước nhập gặp lỗi, hệ thống sẽ thử lại bước đó mà không tạo thư mục trùng lặp.

### Giao diện

- **Chia sẻ VelaTerm ở nơi cộng đồng của bạn hiện diện.** Hộp thoại chia sẻ nay hỗ trợ WeChat Moments, Weibo, Xiaohongshu, X, Reddit, Hacker News, LinkedIn, Facebook, Telegram và WhatsApp, kèm quy trình mã QR cho WeChat và lời mời chia sẻ trong hộp thoại cập nhật.
- **Những tương tác nhỏ trở nên chỉn chu hơn.** Có thể đổi tên tab terminal tạm thời trước khi chuyển thành phiên đã lưu. Các ô nhập thông thường tắt tự động viết hoa trên bàn phím di động mà không làm thay đổi thao tác nhập trong terminal.

## v0.1.97 — 2026-07-25

### Tác nhân AI

- **Phiên không còn kẹt ở trạng thái “đang làm việc”.** Codex báo hoạt động công cụ và kết thúc lượt qua các tiến trình ngắn hạn riêng biệt, nên callback có thể đến sai thứ tự và khiến một lượt đã kết thúc vẫn hiển thị là đang chạy. Giờ đây các báo cáo giữa lượt đến sau khi chính lượt đó kết thúc sẽ bị loại bỏ, và một hook kết thúc phiên mới bao quát những phiên thoát mà không phát sự kiện hoàn tất.
- **Lượt bị ngắt trở lại bình thường trong vài giây.** Khi nhấn Esc hoặc gặp lỗi luồng, lượt của Claude và Codex kết thúc mà không gửi bất kỳ callback hoàn tất nào. Sau sáu giây terminal hoàn toàn im lặng, phiên đó được lặng lẽ chỉnh về trạng thái chờ và không hiện thông báo “đã trả lời”.

### Giao diện

- **Phím tắt chia khung đáng tin cậy trên macOS.** Chia sang phải (Cmd+D) và chia xuống dưới (Cmd+Shift+D) nay được đăng ký thành lệnh menu Terminal gốc, nên macOS không còn chặn tổ hợp phím trước khi VelaTerm nhận được.
- **Mỗi lần nhấn phím chỉ lưu một lần.** Cmd+S trước đây được xử lý bởi cả phím tắt toàn cục lẫn trình soạn thảo đang có tiêu điểm, nên có thể ghi cùng một tệp hai lần chỉ trong một lần nhấn.

## v0.1.96 — 2026-07-23

### Tác nhân AI

- **Trạng thái Codex tin cậy lifecycle hooks thay vì phỏng đoán từ terminal.** Phiên Codex mới chỉ dùng lifecycle hooks chính thức làm nguồn trạng thái hoạt động. Bắt tay `SessionStart` xác minh đường kết nối, callback bị thiếu được hiển thị là “Không có trạng thái”, còn văn bản hoặc hoạt động đầu ra của terminal không thể ghi đè trạng thái đang làm việc, cần xác nhận hay đã hoàn tất.
- **Mức sử dụng Codex được cập nhật kịp thời hơn sau mỗi lượt.** Bảng Info hiển thị ngay snapshot rollout cục bộ, đối chiếu với giới hạn trực tiếp, làm mới thêm một lần sau khi Codex ghi snapshot token cuối cùng và bỏ qua phản hồi đến muộn từ phiên trước.

### Giao diện

- **Chọn chính xác trong cây dự án trên macOS.** Các hàng ảo không còn phụ thuộc vào transform của compositor, nhờ đó tọa độ hit-test cũ của WKWebView không gửi thao tác di chuột, nhấp hoặc kéo tới một hàng khác sau khi cuộn hay cập nhật cây.

## v0.1.95 — 2026-07-21

### Tác nhân AI

- **Kimi Code và Zoo Code đã có trong cây phiên.** VelaTerm giờ có thể khởi chạy, tiếp tục, cài đặt và cấu hình cả hai tác nhân. Kimi dùng lifecycle hooks chính thức để báo cáo chính xác trạng thái làm việc, quyền và chờ; Zoo Code giữ định danh tác vụ ổn định và dùng nhận diện terminal khi không có hooks bên ngoài.
- **Làm mới trực tiếp mức sử dụng Codex.** Bảng Info truy vấn Codex app server để lấy giới hạn hiện tại và vẫn dùng ảnh chụp rollout cục bộ làm phương án tương thích dự phòng.

### Dự án và terminal

- **Mở dự án bằng `vela <path>`.** Bản đóng gói có thể cài lệnh shell kiểu VS Code. Lần gọi thứ hai chuyển dự án tới cửa sổ VelaTerm hiện có thay vì mở một phiên bản trùng lặp.
- **Git clone có tiến độ và có thể hủy.** Clone Project hiển thị giai đoạn, phần trăm và thời gian, cảnh báo khi bị đình trệ, đồng thời có thể hủy toàn bộ cây tiến trình Git mà không để lại thư mục dở dang. Thông tin xác thực và query tokens được che trong lỗi và nhật ký kiểm toán.
- **Terminal WSL trên Windows.** Mọi bản phân phối WSL đã cài được phát hiện và hiển thị cùng PowerShell, cmd và Git Bash cho terminal thông thường. Phiên tác nhân vẫn dùng Windows host shell để hooks và đường dẫn thực thi hoạt động tin cậy.

### Giao diện và độ tin cậy

- **Kiểm soát phiên nền rõ ràng hơn.** Trình đơn hiển thị trạng thái trực tiếp của từng phiên và hộp thoại vượt giới hạn có thể kết thúc nhiều tab đã chọn cùng lúc.
- **Vòng đời an toàn hơn và ghi chú đa ngôn ngữ.** Ứng dụng hỏi xác nhận trước khi dừng phiên đang chạy; định danh lifecycle chính xác của Codex được ưu tiên hơn quét rollout mơ hồ; ghi chú cập nhật hỗ trợ mọi ngôn ngữ tích hợp.

## v0.1.94 — 2026-07-12

### Bản địa hóa

- **Giao diện tiếng Việt.** Tiếng Việt hiện có trong trình chọn ngôn ngữ và được tự động chọn khi hệ thống sử dụng ngôn ngữ vùng tiếng Việt.

### Trình duyệt

- **Khởi động trình duyệt tích hợp nhanh hơn.** Mỗi tab trình duyệt hiện có lối tắt một lần nhấp cho ChatGPT, Claude, Gemini và Google. Menu ngữ cảnh của dự án và nhóm cũng có thể tạo trực tiếp một trang trình duyệt cố định tại phần tương ứng trong cây phiên.

### Hình ảnh và tài liệu

- **Dán đường dẫn hình ảnh đáng tin cậy trên macOS.** Khi WebKit không cung cấp hình ảnh đã sao chép dưới dạng tệp, VelaTerm sẽ đọc hình ảnh từ bảng nhớ tạm gốc và vẫn tải lên dưới dạng đường dẫn tệp, thay vì âm thầm chuyển sang phần giữ chỗ hình ảnh gốc của agent. Cửa sổ từ xa luôn hiển thị cài đặt dán hình ảnh, giải thích vì sao cần chế độ đường dẫn tệp và vô hiệu hóa tùy chọn gốc không khả dụng.
- **Dán hình ảnh vào tài liệu mã nguồn.** Trình soạn thảo mã nguồn hiện chấp nhận hình ảnh từ bảng nhớ tạm. Tài liệu Markdown đã lưu sẽ đặt hình ảnh bên cạnh tài liệu trong `assets/` và chèn cú pháp hình ảnh Markdown có tính di động; bản nháp chưa lưu sẽ nhúng dữ liệu hình ảnh để không bị mất khi các tệp tạm thời được dọn dẹp.

### Giao diện

- **Menu ngữ cảnh luôn hiển thị và nhắm đúng mục.** Menu mở gần mép phải được đo và dịch chuyển chính xác. Khi nhấp chuột phải vào một nút trong cây, giờ đây chỉ mục tiêu của menu được tô sáng mà không làm thay đổi lựa chọn hiện có; menu nhóm cũng có một terminal giới hạn trong nhóm đó.
- **Hiển thị chỉnh sửa và nhãn trạng thái gọn gàng hơn.** Văn bản mã nguồn không còn hiển thị các chữ ghép phông giống mũi tên cho những chuỗi như chú thích HTML, phần trăm mức sử dụng được ghi rõ là đã dùng và menu ngữ cảnh gốc không liên quan của WebView chủ không còn xuất hiện phía sau menu của VelaTerm.

### Sửa lỗi

- **Codex vẫn nằm trong lịch sử terminal thông thường.** Các phiên Codex do VelaTerm khởi chạy giờ sử dụng chế độ terminal nội tuyến. Vì vậy, nhấn Esc để ngắt hoặc quay lại sẽ không còn chuyển đổi bộ đệm màn hình terminal và đưa khung nhìn lịch sử cuộn lên đầu. Cấu hình Codex của người dùng không bị thay đổi.
