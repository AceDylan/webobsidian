# PRD — WebObsidian

> Product Requirements Document
> Phiên bản: 2.18 · Cập nhật: 2026-12-29 · Trạng thái: Draft
> Changelog 2.18 (theo yêu cầu người dùng — "我希望的是不要让人工点刷新了 如果重新部署了 那么页面自动刷新"): see **FR-29**. After a deploy an open page reloads itself at a quiet moment; the live connection comes back by itself.
> Changelog 2.17 (theo yêu cầu người dùng — "继续审查各个页面 逐个优化"): see **FR-28**. The panels and dialogs of Halo light follow the galaxy: one focus style, lighter callouts, dialogs sized to their content.
> Changelog 2.16 (theo yêu cầu người dùng — "继续优化…做的高端 好看些"): see **FR-27**. The daylight galaxy gets one visual anchor, a sapphire core; everything around it is quieter.
> Changelog 2.15 (theo yêu cầu người dùng — "前端浅色星核样式看看能否优化的高端大气一些"): see **FR-26**. Halo light moves from indigo to porcelain, sapphire and champagne gold (Starcore Light v2, shared with the Hub, chat, monitor and gateway).
> Changelog 2.14 (theo yêu cầu người dùng — an upload could silently replace an attachment of the same name): see **FR-1**. An upload never replaces a file; a taken name gets a number.
> Changelog 2.13 (theo yêu cầu người dùng — "能否把hub内嵌服务都加上"): see **FR-25**. The Hub's 改界面 button can also point at things inside this app.
> Changelog 2.12 (theo yêu cầu người dùng — Starcore Light v1 enterprise UI upgrade): see **FR-24**. Upgrades Halo light (`.halo-theme.theme-light`) to the cross-project Starcore Light v1 visual tokens (`--sc-*`), adds an active split-pane hairline boundary, restrained active-document selection, distraction-free white note surfaces, unified 2px keyboard focus rings, icon-paired semantic statuses, single-tabstop roving keyboard navigation for the file tree and tab bar, and Escape/close-button dismissal for Settings.
> Changelog 2.11 (theo yêu cầu người dùng — "圆心没对齐中间这个星核"): see **FR-23**. The Hub's light ring and the app's own entrance flash are centred on the galaxy's core.
> Changelog 2.10 (theo yêu cầu người dùng — "优化相关服务的浅色展示"): see **FR-22**. Halo light takes the porcelain palette shared by the Hub, chat, monitor and gateway.
> Changelog 2.9 (theo yêu cầu người dùng — "笔记的知识星图需要优化"): see **FR-21**. The daylight galaxy is no longer the night scene inverted: it has its own palette for the star, planets, conduits, folder colours and glass.
> Changelog 2.8 (theo yêu cầu người dùng — "当 hub 是浅色的时候，跳转对应相关服务应该是浅色"): see **FR-20**. Inside a light Hub the Neural default steps aside for Halo light, and the cinematic star core plus the galaxy get a daylight palette.
> Changelog 2.7 (theo yêu cầu người dùng — "webobsidian 的关系图太丑了，看下是否要去掉；整体 UI 看看能否增加星核特效"): see **FR-19**. (1) The Pixi 「关系图」 is removed: the graph tab is only the 星图 galaxy, which already draws real wikilinks (mutual in gold) and folder→note navigation, and the right sidebar keeps backlinks/outgoing links per note. `graphMode` / `graphSettings` are no longer persisted (old saved values are ignored); `pixi.js` and `d3-force` leave the web bundle. The tab is labelled 「知识星图 / Galaxy」. (2) Star core across the workspace under the FR-16 cinematic layer: a static star just past the note area's top-right corner with corona rays, two orbit arcs and a sparse starfield; a light filament along the view header; the status-bar dot becomes a small star core; the empty launcher shows the core with a tilted orbit. Relaxes FR-15's "no new backgrounds in editor/reading" for a still, non-animated layer only; text, selection and widgets are unchanged.
> Changelog 2.6 (theo yêu cầu người dùng — gộp nhánh `dot/vault-safety-and-navigation-20261210`): see **FR-18**. (1) Nothing replaces a note by accident: Agent `PUT` without `expectedVersion` is create-only (409 when the path exists), history restore / copy / move / daily note / new note never overwrite, a missing vault folder stops startup instead of being created. (2) Renaming a Markdown note previews the notes that link to it and can update unambiguous wikilinks; open tabs, drafts and the split pane follow the new path. (3) Git sync only touches a vault that is the repository root on the configured branch. (4) Navigation: outline items, `[[note#heading]]` and `[[note#^block]]` jump in all three modes; search fields combine with AND and tags match exactly; the Hub opens the exact path only. (5) Phone: version history and settings are really full screen again, modal text follows the light theme.
> Changelog 2.5 (theo yêu cầu người dùng — tối ưu theo chuẩn "Apple / Huawei": bảo vệ dữ liệu note trước, rồi tìm kiếm đáng tin, rồi màn hình gập): see **FR-17**. (1) Unsaved text is never lost or written into the wrong note: closing the active tab saves first and then shows the remaining tab with its own text and version; a failed/conflicting save keeps the tab, the text and a local draft and offers "save mine as a copy / discard / retry"; a local draft journal (localStorage, per note, bounded) survives the tab or the Hub frame going away and is offered back on open (restore / discard), never applied unasked. Hub protocol additions (backwards compatible): `draft` state message, `open-note` answers with `reason`/`holding`, `flush` request/answer. (2) Agent API append (`PATCH /api/v1/notes/*`) runs read → join → write under the note's write lock (no lost quick notes) and honours an `Idempotency-Key` header (same key + API key + note within ~1 h → written once, answer `deduped: true`). (3) Search finds Chinese words inside sentences: `Intl.Segmenter` (zh) + CJK bigrams for index and query alike; the persisted index carries a format/tokenizer version (older indexes rebuild) and per-note versions (a restored index catches up with notes changed while the server was down, and incremental updates are persisted); the search panel ignores out-of-date answers and tells "no results" from "search failed". `/api/v1/search` response unchanged. (4) Foldable / small-tablet layout: by usable CSS width, 769–899px (vivo X Fold6 inner screen ≈771×835) keeps the note full width with both sidebars as on-demand drawers (≤768px phone layout unchanged, ≥900px docked as before); `100dvh`; on touch screens tab close buttons do not need hover, chrome glass turns opaque and endless repaint loops stop.
> Changelog 2.4 (theo yêu cầu người dùng — "还是不好看；恒星可保留，水母可改成其他星球；整体 UI 交互和样式参考 Neural Vault；科幻感、电影感、未来感、动效好看"): jellyfish hubs become procedural planets lit by the star (gas giant, storm, ocean with clouds, lava with glowing cracks, ice, cratered rock; day/night terminator facing the star, atmosphere rim, rings for gas giants and folders ≥15 notes, up to 3 moons on tilted orbits, size by note count). Light streaks race out of the core across the field. Neural-Vault-style chrome (visual reference only, own code): legend panel (wide overview; clicking opens the folder; its width is reserved so it never covers a planet), NEURAL / VAULT · OS telemetry with live FPS, pause/play and reset controls, N/L counts and a Ctrl/⌘K hint in the search pill (⌘K focuses it unless an editor has focus), folder cards with a planet glyph and FOLDER/ROOT label. Branch mode: notes float beside the open planet (no panel on desktop) with fibres ending at each row's node; the note card renders the whole note (existing Preview renderer, night palette) under ANALYSIS tiles and reading time. No API/data/auth changes.
> Changelog 2.3 (theo yêu cầu người dùng — 星图 "简陋，没有星核感，水母像贴图，水母到详情间距太宽，动效只是简单的线"): galaxy visuals redrawn (still self-written Canvas 2D, Neural Vault is visual reference only). The wireframe core becomes a star core: white-hot plasma body with turning granulation, accretion disk split in front of/behind the body, lensed far side, corona streamers, prominences, bipolar jets, HUD rings, a heartbeat shockwave and (cinematic only, desktop) occasional plasma arcs. Jellyfish become bioluminescent: translucent pulsing bell (squeeze/relax rhythm that also moves the card), turning meridians, glowing organs, chasing rim lights, travelling-wave tentacles, oral arms, drifting motes, lock-on brackets when open. Conduits: fibre bundle, marching data stream, comet packets and random energy surges that flare the target jellyfish. Branch mode: fibres grow row by row from a splitter node, hovered/active rows light up, note rows arrive staggered. Desktop branch layout now hugs the panels (open folder at a fixed reach from the list) so the fibre span stays short on wide screens. No API/data/auth changes; reduced motion still gives one still frame.
> Changelog 2.2 (theo yêu cầu người dùng — "更加具有科幻感和电影感，动效可以更夸张些"): FR-16 cinematic layer on top of Neural (and Halo dark): title-card boot sequence, hologram materialize when the active note/view changes, projector-style overlays, a still nebula behind glass chrome, light sweeps, galaxy warp-in and selection shockwaves. New persisted `ui.effects = cinematic | calm` (default cinematic). Reading text itself never moves: only the pane wrapper animates once (≤600ms) and input is never blocked. Reduced motion, `calm`, light/Obsidian themes and hidden tabs → no effects. Relaxes FR-15's "no new animated backgrounds" for chrome only.
> Changelog 2.1 (theo yêu cầu người dùng — Neural theme + graph homepage): `neural` becomes the new-install default and is enabled on this deployment; neutral black, glass chrome, restrained gold, mono micro-labels and bilingual section headings. Sidebar, tabs, dialogs and empty launcher share the palette. Note editor/reading surfaces remain opaque and static. Root URL opens Graph view after restoring tabs; explicit note/graph links win. Existing explicit theme choices stay supported.
> Changelog 2.0 (theo yêu cầu người dùng — muốn graph giống phong cách "Neural Vault": hiện đại, khoa học viễn tưởng): tab graph có hai chế độ 「星图 / 关系图」, mặc định 星图. 星图 là cảnh Canvas 2D tự viết (không dùng lại mã của Neural Vault — giấy phép PolyForm Noncommercial không hợp với repo MIT công khai; chỉ tham khảo thị giác): lõi cầu lưới xoay, mỗi thư mục gốc là một "sứa" phát sáng có thẻ kính, cung Bézier có hạt chảy theo màu thư mục, chọn thư mục ⇒ danh sách note với sợi quạt nối tới từng dòng + bảng chi tiết (kích thước, số chữ, liên kết, ngày sửa, tóm tắt). 关系图 giữ nguyên graph Pixi hiện có. Chỉ đọc `/api/graph` và cây file đã có; không đổi API, dữ liệu hay auth.
> Changelog 1.9 (theo yêu cầu người dùng — "科幻感、电影感、炫酷"): graph thêm lớp sci-fi — nền sao chuyển động (canvas riêng), xung sáng chạy dọc các liên kết, vòng HUD quay quanh lõi vault, khung ngắm quanh note đang hover/chọn; theme Halo thêm viền neon cho tab/overlay. Tắt hoàn toàn khi reduced-motion hoặc tab ẩn; điện thoại giới hạn 50 xung. Không đổi dữ liệu, API hay auth.
> Changelog 1.8 (theo yêu cầu người dùng — Halo cinematic): thêm Halo System/Dark/Light, giữ Obsidian; trong Hub, system dùng Halo. Motion tokens dùng chung với HaloWebUI/Hub; thao tác thường ≤240ms, camera ≤560ms, reduced-motion và tab ẩn tắt chuyển động. Graph luôn là cảnh đêm: dữ liệu note/link thật, đường Bézier, thư mục gom/mở, camera spring, thông tin note và backlinks; mobile không glow/star/parallax. Không thay nội dung vault hay API auth.
> Changelog 1.7 (trải nghiệm khi nhúng trong Bookmark Hub, theo yêu cầu người dùng): `ui.theme` thêm giá trị
> `system` (mặc định mới) — theo sáng/tối của thiết bị; trong iframe của Hub thì theo sáng/tối **của Hub** (Hub gửi
> `#hub_theme=` khi mở khung và gửi message khi đổi — `color-scheme` của khung không truyền sang trang khác origin); trang
> trước khi app tải cũng theo (`<meta name="color-scheme" content="light dark">`). Workspace trống không còn là
> ngõ cụt: hiện note mở gần đây, nút mở note chủ (`00-主页.md`/`Home.md`… ở gốc vault) và trên điện thoại nút mở
> danh sách file. Giao diện có lớp dịch tối thiểu (`web/src/lib/i18n.ts`, khoá = chuỗi tiếng Anh, thiếu thì giữ
> tiếng Anh, ngôn ngữ theo trình duyệt) — chuyển dần từng màn hình. Link ngoài trong Reading view mở tab mới.
> Gợi ý phím tắt hiện theo bàn phím (⌘ trên máy Apple, Ctrl+ nơi khác); status bar chỉ hiện trạng thái git khi
> đồng bộ git của chính WebObsidian đang bật. Khi nằm trong frame của Hub, đổi note chỉ thay địa chỉ (không thêm
> entry lịch sử): nút Back của trình duyệt thuộc về Hub; đi lại giữa các note dùng ← → ở đầu note. Frame đã đăng
> nhập báo `ready` cho Hub; từ đó Hub mở note ngay trong frame (message `open-note`, trả lời `ok`) thay vì tạo frame
> mới và đăng nhập lại — không trả lời thì Hub vẫn làm cách cũ. Trên điện thoại, Hub báo phần frame bị bàn phím che
> (message `keyboard`) để thanh định dạng vẫn nằm trên bàn phím.
> Changelog 1.6 (FR-3 — nhúng vào Bookmark Hub + đăng nhập một lần, theo yêu cầu người dùng): cho phép
> **đúng một** origin Bookmark Hub (`WEBOBSIDIAN_HUB_URL`) nhúng app bằng iframe (`frame-ancestors <hub>`,
> mặc định vẫn `'none'`). Hub đã mở khoá thì vault không hỏi đăng nhập lần hai: trang riêng của Hub
> (`/vault/open`) POST một **ticket HMAC dùng một lần, 60 giây** (không bao giờ nằm trong URL) tới
> `POST /auth/hub/sso`; server kiểm Origin = Hub, chữ ký (`WEBOBSIDIAN_HUB_EMBED_SECRET`), mục đích, hạn,
> issuer/audience, nonce rồi cấp cookie phiên owner `amr: 'hub'` ngắn hơn (mặc định 12 giờ). Tắt cầu nối,
> đổi Hub hoặc xoay secret ⇒ mọi phiên kiểu này mất hiệu lực ngay. Khoá Hub ⇒ `POST /auth/hub/logout`.
> `GET /auth/hub/check` cho reverse proxy (`auth_request`) chỉ chấp nhận phiên Hub. Chi tiết: `docs/HUB_EMBED.md`.
> Changelog 1.5 (FR-13 — Desktop app Electron đa nền tảng, theo yêu cầu người dùng): bổ sung **FR-13** —
> đóng gói WebObsidian thành **app cài đặt** macOS/Windows/Linux (arm64/x64/ia32). Workspace mới `desktop/`
> là **Electron shell** spawn đúng server Express hiện có như tiến trình con (qua `ELECTRON_RUN_AS_NODE`,
> bind `127.0.0.1` + cổng ngẫu nhiên) và load SPA trong `BrowserWindow`. Server được esbuild bundle thành
> **1 file `.mjs`** (không native module runtime nên cross-arch chỉ là đổi Electron binary). Lần đầu **chọn
> vault**, dữ liệu vào `userData`, **auto-login** bằng mật khẩu ngẫu nhiên/máy (không bắt đổi pass). Đóng gói
> bằng **electron-builder** (dmg/zip · nsis/portable · AppImage/deb); CI mới `release.yml` build matrix
> macOS/Windows/Ubuntu khi push tag `v*` và publish **GitHub Release**. Không đổi server/web code.
> Changelog 1.4 (FR-2 — Audio/Video embed: phát được như Obsidian, theo yêu cầu người dùng): embed
> `![[clip.mp4]]` / `![[song.mp3]]` giờ render **trình phát HTML5 thật** (`<video controls>` / `<audio
> controls>`) ở **cả** Live Preview, Reading view và trang public share — trước đây chỉ hiện link xanh.
> Mở thẳng file media từ file tree cũng hiện player (như ảnh). Hỗ trợ video: `mp4/webm/ogv/mov/mkv`,
> audio: `mp3/wav/m4a/3gp/flac/ogg/oga/opus` (khớp bộ extension của Obsidian). Size param `![[clip.mp4|W]]`
> đặt chiều rộng video. **Quan trọng:** route serve binary (`GET /api/files/content`, raw share) nay
> **stream + hỗ trợ HTTP Range** (206 Partial Content) nên thanh tua/seek video hoạt động và Safari phát
> được — thay vì đọc cả file vào RAM. MIME map + bộ extension gom về `server/services/mime.ts` &
> `web/lib/media.ts`. Không thêm API mới.
> Changelog 1.3 (FR-1 — File explorer header toolbar parity Obsidian, theo yêu cầu người dùng): header sidebar
> **Files** bổ sung đủ nút như Obsidian: **New note**, **New canvas**, **New folder**, **Change sort order**
> (dropdown 6 kiểu: File name A→Z/Z→A, Modified time new↔old, Created time new↔old), **Auto reveal current
> file** (toggle: tự mở folder cha + cuộn tới file đang xem), **Collapse all / Expand all**. Sort theo thời gian
> nhanh nhờ **stat cache trong RAM** ở server (`listTree` fill 1 lần, watcher invalidate file đổi → 0 syscall
> ở steady-state); `TreeNode` thêm `ctime`. Không thêm API mới (tree cũ nay kèm `mtime`/`ctime`). Canvas (FR-12):
> fix Android Chrome double-tap edit không lưu được text (commit qua doc-level pointerdown + double-tap detect).
> Changelog 1.2 (FR-2 — Ảnh: resize + zoom, theo yêu cầu người dùng): ảnh nhúng trong note giờ **kéo để
> resize** (2 thanh handle trái/phải hiện khi hover trong Live Preview) — ghi lại kích thước vào source dưới
> dạng size param Obsidian: `![[img|W]]` cho wikilink embed, `![alt|W](url)` cho ảnh markdown chuẩn (giữ tỉ lệ,
> height auto). Size param `|300` / `|300x200` nay áp dụng **cả** ảnh markdown `![](…)` (trước chỉ `![[…]]`),
> ở cả Live lẫn Reading. **Click ảnh → lightbox toàn màn hình** (cả 2 mode): cuộn chuột/pinch để zoom (theo
> con trỏ/tâm 2 ngón), kéo/1-ngón để pan, double-click reset, Esc hoặc click nền để đóng. Không thêm API mới.
> Changelog 1.1 (FR-1 — Trash UI + chế độ xoá, theo yêu cầu người dùng): bổ sung **giao diện Trash** để xem,
> **khôi phục (Restore)** và **xoá vĩnh viễn** từng file đã xoá, cùng nút **Empty trash**. Mở Trash từ nút 🗑
> trên header sidebar Files hoặc command palette ("Open trash"). Thêm setting `vault.deleteMode`
> (`trash` = chuyển vào `.trash` khôi phục được [mặc định] · `permanent` = xoá vĩnh viễn ngay) trong
> Settings → Vault & Files. API mới: `GET /api/files/trash`, `POST /api/files/trash/restore`,
> `DELETE /api/files/trash/item`, `DELETE /api/files/trash`. Restore tự né trùng tên (suffix `.restored-<ts>`)
> và dọn thư mục rỗng trong `.trash`; mọi thao tác trash đều guard path traversal (chỉ tác động trong `.trash`).
> Changelog 1.0 (FR-12 — Canvas, theo yêu cầu người dùng): clone tính năng **Canvas** của Obsidian. Khung vẽ
> vô hạn (pan/zoom) chứa các node (text markdown, file embed/link tới note hoặc ảnh, link URL, group) và các
> edge nối cạnh node có mũi tên + nhãn. Đọc/ghi đúng định dạng mở **JSON Canvas** (`.canvas`, tương thích
> Obsidian). Tạo/di chuyển/resize/đổi màu/xóa node, nối edge bằng kéo từ chấm cạnh, multi-select + marquee,
> double-click nền tạo text node, double-click text node để sửa. Autosave debounce như editor (qua store
> `content`/`save`). Tạo canvas mới: context menu file tree + command palette. Không thêm API mới (dùng
> `/api/files/content`).
> Changelog 0.9 (FR-1 — Copy/Cut/Paste trong context menu file tree theo yêu cầu người dùng): menu chuột phải
> file/folder bổ sung **Copy**, **Cut**, **Paste** (clipboard session-local, không persist/broadcast). Cut dùng
> `rename` (move) cho cả file lẫn folder; Copy dùng endpoint mới **POST `/api/files/copy`** copy đệ quy file/folder
> (qua `fs.cp` recursive, reindex các `.md` mới). Paste vào folder đích (folder được click hoặc thư mục cha của file):
> tự đặt tên không trùng (`… copy`/`… copy N`), chặn dán folder vào chính nó/thư mục con, dán Cut vào đúng chỗ cũ là
> no-op; row bị Cut làm mờ chờ dán; mục **Paste** chỉ hiện khi clipboard có dữ liệu. Right-click vùng trống
> file tree cũng ra context menu của app (New note / New folder / Paste vào vault root) thay vì menu native trình duyệt.
> Changelog 0.8 (FR-2/FR-4 — menu ⋯ parity Obsidian theo yêu cầu người dùng): menu **More options (⋯)**
> dựng lại theo cấu trúc Obsidian Desktop và bổ sung: **Backlinks in document** + **Open linked view**
> (Backlinks/Outgoing links/Outline → mở right panel); **Open in new window** (mở deep-link `/note/<path>`
> ở tab mới); **Add file property** (chèn property rỗng vào frontmatter YAML); **Find…** trong note
> (`@codemirror/search`, ⌘F/⌘⇧F/⌘G); **Export to PDF…** (Reading view + `window.print()` qua CSS
> `@media print`); **Reveal file in navigation** (mở folder tổ tiên + scroll/flash row trong file tree);
> **Open version history** (FR-4): `git log`/`git show` cho từng file qua `/api/git/log|/show`, modal liệt
> kê commit + preview + Restore version. Bỏ "Reveal in Finder"/"Open in default app" (desktop-only).
> Changelog 0.7 (FR-10 UX theo phản hồi): menu "Copy public link" → "Share…" mở **Share dialog**
> per-note (tạo link, copy URL, toggle bật/tắt, đặt/đổi password, xoá link) ở cả context menu file
> tree lẫn menu ⋯ của pane; note đang share public có **icon globe** (màu accent) cạnh tên trong
> file tree; danh sách share cache trong store (đồng bộ giữa dialog, Settings → Sharing và badge).
> Changelog 0.6 (FR-9 deploy hardening cho open-source self-host): tham số deploy chuyển hết sang `.env`
> (`VAULT_HOST_PATH`/`HTTP_BIND`/`HTTP_PORT`/`WEBOBSIDIAN_WATCH`) nên `docker-compose.yml` không bị clobber
> khi redeploy; file watcher tự fallback polling khi đụng inotify limit; healthcheck `start_period=90s`.
> Changelog 0.5: Graph (FR-2) thêm tìm node theo keywords — ô search nổi trên Graph view, gõ keywords
> hiện danh sách note/tag khả dĩ (match label/path, tag luôn xếp trước, sau đó prefix > label > path + degree), click
> (hoặc Enter = kết quả đầu) bay camera (fly animation pan+zoom mượt) tới node và highlight node đó
> (node sáng màu accent, phần không liên kết mờ đi) tới khi di chuột; Esc đóng danh sách.
> Changelog 0.4: thêm FR-11 (Mobile / responsive UI cho smartphone màn hình cảm ứng) — sidebar trái/phải
> thành drawer overlay trượt (hamburger + edge-swipe + backdrop), workspace full-width, mobile editing
> toolbar trên bàn phím (bold/italic/heading/list/checkbox/link/…), touch target ≥44px, safe-area insets.
> Tham chiếu UX Obsidian Mobile app. Cập nhật NFR khả dụng.
> Changelog 0.3: mở rộng FR-2 theo phản hồi người dùng — (a) menu "More options" (⋯) trên header mỗi pane
> (Split right/Split down, Copy screenshot cho Graph, Bookmark, Copy public link, Make a copy, Rename/Move/
> Copy path/Delete, Close tab/Close others) giống Obsidian; (b) Right sidebar đại tu thành tab strip icon
> (Backlinks · Outgoing links · Tags · Outline) với Linked mentions + **Unlinked mentions** và **Outgoing
> links** (resolved/unresolved) — trước đó chỉ có 2 panel cố định.
> Changelog 0.2: thêm FR-10 (deep-link URL `/note/...` + public share link readonly + trang quản lý share tập trung), API `/api/shares` + `/public/shares`, data model `data/shares.json`.

---

## 1. Tổng quan

**WebObsidian** là một web app self-hosted clone toàn diện chức năng của [Obsidian](https://obsidian.md), chạy trên server (Docker), thao tác trực tiếp trên một thư mục Vault chứa các file Markdown. Mục tiêu là cho phép truy cập và chỉnh sửa "second brain" của người dùng từ bất kỳ trình duyệt nào, đồng thời mở API cho AI Agent tương tác.

### 1.1 Mục tiêu (Goals)
- Trải nghiệm soạn thảo/đọc Markdown tương đương Obsidian desktop (editor, live preview, wikilinks, graph, backlinks).
- Vault là một thư mục thực trên server — tương thích 100% với vault Obsidian hiện có (kể cả `.obsidian/`).
- Sync 2 chiều bằng **GitHub repo native** (git), hỗ trợ **Git LFS** cho file lớn (ảnh, pdf, audio…).
- **Login gate** đơn giản: một mật khẩu duy nhất bảo vệ toàn bộ app.
- Cấu hình lưu trong **file `.json` thuần** (không cần DB engine).
- **API Gate** với API key để AI Agent đọc/ghi/tìm kiếm vault qua REST.
- **QMD search engine** tích hợp sẵn: full-text + fielded search nhanh trên toàn vault.
- Hỗ trợ cài **Obsidian community plugins** giống app chuẩn (qua plugin loader + Obsidian API shim).
- Đóng gói **Docker stack** chạy 1 lệnh.

### 1.2 Ngoài phạm vi (Non-goals — v1)
- Realtime multi-user collaborative editing (CRDT). v1 là single-user (1 password).
- Obsidian Sync/Publish độc quyền (thay bằng Git sync).
- Mobile native app (chỉ responsive web).
- 100% tương thích mọi plugin dùng Electron/Node API nội bộ (chỉ hỗ trợ subset Obsidian API phổ biến).

### 1.3 Người dùng mục tiêu
- Cá nhân tự host knowledge base, muốn truy cập từ mọi thiết bị qua web.
- Người dùng muốn AI Agent đọc/ghi vault qua API an toàn.

---

## 2. Kiến trúc hệ thống

```
┌─────────────────────────────────────────────────────────────┐
│                        Browser (SPA)                          │
│   React + CodeMirror 6 · Live Preview · File Tree · Graph     │
└───────────────▲───────────────────────────┬──────────────────┘
                │ REST + WebSocket           │ static assets
┌───────────────┴───────────────────────────▼──────────────────┐
│                   Server (Node + Express + TS)                │
│  Auth gate │ Vault FS │ QMD Search │ Git Sync │ API Gate │     │
│            │          │            │          │ Plugins  │     │
└───┬─────────────┬──────────┬────────────┬──────────────┬──────┘
    │             │          │            │              │
 settings.json   Vault dir  Search index  GitHub repo   plugins dir
 (JSON db)       (.md+attach) (in-mem/disk) (git+LFS)    (.obsidian/plugins)
```

### 2.1 Tech stack
| Layer | Lựa chọn | Lý do |
|-------|----------|-------|
| Backend | Node 20+, Express, TypeScript | Đồng nhất ngôn ngữ, hệ sinh thái git/markdown phong phú |
| Frontend | React + Vite + TypeScript | Build nhanh, SPA |
| Editor | CodeMirror 6 | Engine soạn thảo của chính Obsidian |
| Markdown | unified/remark + rehype | Render an toàn, hỗ trợ plugin |
| Search | QMD (module nội bộ trên nền MiniSearch) | Full-text + fielded, in-process, không cần service ngoài |
| Sync | simple-git + git-lfs | Native git, hỗ trợ file lớn |
| Auth | Mật khẩu hash (scrypt) + JWT cookie | Đơn giản, không cần DB |
| Storage cfg | `data/settings.json` | Yêu cầu "JSON thuần" |
| Container | Docker + docker-compose | Deploy 1 lệnh |

### 2.2 Layout thư mục dự án
```
webobsidian/
├── server/           # API backend
│   └── src/
│       ├── routes/       # auth, files, search, sync, api(agent), plugins
│       ├── services/     # vault, search(QMD), git, settings, auth, plugins
│       ├── middleware/   # auth guard, apikey guard, error handler
│       └── plugins/      # Obsidian API shim + loader
├── web/              # React SPA
│   └── src/
│       ├── components/   # FileTree, Editor, Preview, SearchPanel, Settings…
│       ├── lib/          # api client, store, markdown
│       └── styles/
├── data/             # runtime: settings.json, apikeys, sessions (gitignored)
├── docs/
├── docker-compose.yml
└── Dockerfile
```

---

## 3. Yêu cầu chức năng (Functional Requirements)

### FR-1 · Vault management
- Chọn/đổi thư mục Vault qua Settings (đường dẫn server-side, có folder browser an toàn trong allowed roots).
- CRUD file & folder: tạo, đọc, ghi, đổi tên, di chuyển, xoá. Chế độ xoá cấu hình qua
  `vault.deleteMode`: `trash` (→ `.trash`, khôi phục được — mặc định) hoặc `permanent` (xoá hẳn).
- **Trash**: giao diện xem các file đã xoá, **Restore** về vị trí gốc, **xoá vĩnh viễn** từng file, **Empty
  trash**. Trash ẩn khỏi file tree (dotfile) và khỏi watcher; mở qua nút 🗑 header Files hoặc command palette.
- **Copy/Cut/Paste** trên context menu file tree (file & folder): clipboard session-local; Cut = move (`rename`),
  Copy = copy đệ quy (`POST /api/files/copy`, `fs.cp` recursive); Paste vào folder đích, tự né trùng tên, chặn dán
  folder vào chính nó/thư mục con.
- Hỗ trợ attachments (ảnh/pdf/…); upload từ web. Thư mục đích upload resolve **case-insensitive** với folder
  sẵn có (`vault.resolveDirCaseInsensitive`) — tránh tạo thư mục trùng khác hoa-thường (vd `attachments` cạnh
  `Attachments` có sẵn) trên filesystem phân biệt hoa-thường (Linux). An upload never replaces a file: a taken name
  becomes `image 1.png`, `image 2.png`… (`vault.createFileBuffer`), and the answer's `path` is the one to embed.
- Watch filesystem (chokidar) để phản ánh thay đổi ngoài (git pull, sửa trực tiếp).
- Tương thích cấu trúc `.obsidian/` (config, plugins, themes).

### FR-2 · Editor & rendering
- CodeMirror 6: syntax highlight Markdown, keybindings cơ bản.
- Live preview / Reading view chuyển đổi.
- Wikilinks `[[note]]`, embeds `![[file]]`, tags `#tag`, callouts, tasks `- [ ]`.
- **Ảnh nhúng — resize & zoom**: kéo handle 2 cạnh (trái/phải) trên ảnh trong Live Preview để đổi rộng,
  ghi lại vào source dạng size param Obsidian `![[img|W]]` / `![alt|W](url)` (giữ tỉ lệ, height auto).
  Size param `|W` / `|WxH` áp dụng cho **cả** `![[…]]` và ảnh markdown `![](…)`, ở Live lẫn Reading.
  Click ảnh → **lightbox toàn màn hình**: wheel/pinch zoom (theo con trỏ/tâm), kéo/1-ngón pan,
  double-click reset, Esc/click nền đóng (xem §22 mobile: pinch-zoom ảnh trong reading).
- **Audio/Video nhúng**: `![[clip.mp4]]` → `<video controls>`, `![[song.mp3]]` → `<audio controls>`
  (Live Preview, Reading, public share). Video: `mp4/webm/ogv/mov/mkv`; audio: `mp3/wav/m4a/3gp/flac/ogg/
  oga/opus`. `![[clip.mp4|W]]` đặt chiều rộng video. Mở thẳng file media từ file tree → hiện player.
  Binary serve qua HTTP Range (206) để seek/Safari hoạt động; MIME + extension: `services/mime.ts` /
  `lib/media.ts`.
- Backlinks panel, outline, tag pane.
- Right sidebar dạng **tab strip icon** (giống Obsidian): Backlinks · Outgoing links · Tags · Outline.
  - Backlinks: "Linked mentions" (đếm + danh sách) **và** "Unlinked mentions" (note nhắc tên note hiện tại
    bằng plain text mà chưa link — tìm qua QMD search, loại trừ note đã link).
  - Outgoing links: mọi wikilink trong note hiện tại, phân biệt resolved/unresolved, click để mở/tạo.
- Menu **More options (⋯)** trên header mỗi pane (note lẫn Graph view), dựng theo cấu trúc Obsidian Desktop:
  - Note: Backlinks in document, Split right / Split down, Open in new window, Rename / Move file to / Make a
    copy, Bookmark, Add file property, Export to PDF…, Find…, Copy path, Open version history, Open linked view
    (Backlinks / Outgoing links / Outline), Reveal file in navigation, Share…, Close tab / Close other tabs, Delete.
  - Graph view: Copy screenshot (PNG vào clipboard), Close tab.
  - Split pane hỗ trợ 2 hướng: right (cạnh phải) và down (bên dưới); hướng split persist trong uistate.
  - **Find/Replace trong note**: tích hợp `@codemirror/search` (panel top, ⌘F mở Find, ⌘⇧F Replace, ⌘G next).
  - **Reveal file in navigation**: mở rộng folder tổ tiên + cuộn/nháy sáng row trong file tree.
  - **Add file property**: chèn property rỗng vào frontmatter YAML (tạo block nếu chưa có) → render trong Properties widget.
  - **Export to PDF**: chuyển Reading view rồi dùng print dialog của trình duyệt (CSS `@media print` chỉ in nội dung note).
  - **Open in new window**: mở deep-link `/note/<path>` ở tab/cửa sổ trình duyệt mới.
  - Lưu ý: "Reveal in Finder" / "Open in default app" của Obsidian Desktop không áp dụng cho web app nên không có.
- Graph view (lực đẩy, từ wikilinks).
  - Tìm node trên graph: ô search nổi (góc trên-trái), gõ keywords → danh sách node khả dĩ
    (note/tag/attachment đang hiển thị trên graph); click hoặc Enter → camera bay (pan+zoom mượt)
    tới node, node được highlight kiểu hover (accent + dim phần không liên kết) tới khi di chuột.

### FR-3 · Login gate
- **Mật khẩu mặc định khi cài đặt: `123456`** — không cần bước setup, đăng nhập ngay được
  bằng pass mặc định. settings.json mặc định **không** chứa mật khẩu nào.
- Người dùng đổi mật khẩu trong Settings → Account (nhập pass hiện tại + pass mới). Hash mới
  lưu ở `auth.userPasswordHash`. Khi field này rỗng nghĩa là đang dùng pass mặc định `123456`.
- **Mật khẩu override (khôi phục khi quên pass):** `auth.passwordHash` trong `data/settings.json`
  (sửa tay, dạng scrypt hash) **hoặc** biến môi trường `WEBOBSIDIAN_PASSWORD` (plaintext). Login
  chấp nhận pass override **bất kể** người dùng đã đổi pass hay chưa. Mặc định không có override.
- Đăng nhập 1 password → JWT trong httpOnly cookie.
- Mọi route web & file API yêu cầu auth (trừ `/login`, healthcheck).
- **Nhúng vào Bookmark Hub + SSO (tuỳ chọn, 1.6):** `WEBOBSIDIAN_HUB_URL` = origin duy nhất được nhúng
  app; `WEBOBSIDIAN_HUB_EMBED_SECRET` (≥ 32 ký tự, cùng giá trị với `HUB_VAULT_EMBED_SECRET` bên Hub) bật
  đăng nhập qua Hub: ticket `v2.vault.<exp>.<nonce>.<issuer>.<audience>.<HMAC-SHA256>` (key
  `sha256("hub-vault-admin|"+secret)`), chỉ đi trong body của form POST từ trang của Hub, dùng 1 lần.
  Phiên cấp ra là cookie owner thường nhưng mang `amr:'hub'`, origin Hub và fingerprint của key; sống
  `WEBOBSIDIAN_HUB_SESSION_TTL` giây (mặc định 43200). Trong iframe, hết phiên ⇒ SPA tự quay lại qua Hub
  (tối đa 1 lần/phút). Không bao giờ dùng header trusted-proxy cho các route `/auth/hub/*`.

### FR-4 · GitHub sync
- Cấu hình: repo URL, branch, token (PAT) hoặc deploy key, tên/email commit.
- Thao tác: init/clone, pull, commit-all, push; hiển thị status (ahead/behind/dirty).
- Auto-sync tuỳ chọn theo interval + on-save debounce.
- Git LFS: cấu hình `.gitattributes` cho pattern lớn; track/push LFS.
- **Version history per-file**: `git log` (commit chạm file, newest first) + `git show <hash>:<path>` qua
  `GET /api/git/log` & `/api/git/show`; UI modal liệt kê version, preview nội dung, "Restore this version"
  (ghi đè + reload). Rỗng khi vault chưa là git repo / chưa bật Git Sync.
- Conflict: phát hiện, báo người dùng, chiến lược merge cơ bản (ưu tiên hỏi).

### FR-5 · Settings (JSON db)
- Toàn bộ cấu hình trong `data/settings.json` (atomic write, có backup).
- Nhóm: vault, auth, git, search, api, ui, plugins.
- UI Settings để xem/sửa; validate bằng schema (zod).

### FR-6 · API Gate (AI Agent)
- Quản lý nhiều **API key** (tạo/thu hồi, scope: read / write / search).
- REST endpoints `/api/v1/*` xác thực bằng header `Authorization: Bearer <key>` hoặc `X-API-Key`.
- Năng lực: list notes, read note, create/update/delete note, search, get backlinks, append.
- Rate limit + audit log mỗi key.

### FR-7 · QMD Search engine
- Index toàn bộ `.md`: nội dung, tiêu đề, headings, tags, path, frontmatter.
- Truy vấn: full-text, prefix, fuzzy, fielded (`tag:`, `path:`, `title:`), boolean.
- Cập nhật incremental khi file thay đổi (qua watcher).
- Index lưu/khôi phục trên disk (`data/qmd-index.json`) để khởi động nhanh.

### FR-8 · Community plugins
- Đọc danh sách plugin từ `.obsidian/plugins/*` (manifest.json, main.js).
- Plugin loader nạp `main.js` trong sandbox với **Obsidian API shim** (App, Vault, Workspace, Plugin, Notice, Setting…).
- Browse & cài plugin từ community list (qua GitHub releases) — tải về thư mục plugins.
- Bật/tắt plugin; lưu trạng thái trong settings.

### FR-9 · Docker
- `Dockerfile` multi-stage (build web + server → image gọn).
- `docker-compose.yml`: mount vault volume, data volume, env cho password/secret.
- Healthcheck (`start_period` đủ dài cho index vault lớn lần đầu), restart policy.
- **Self-deploy không sửa file tracked**: mọi tham số deploy đặt qua `.env` (git-ignored) —
  `VAULT_HOST_PATH` (host vault → `/vault`), `HTTP_BIND`/`HTTP_PORT` (publish), `WEBOBSIDIAN_PASSWORD`,
  `WEBOBSIDIAN_WATCH`, `TRUST_PROXY` (mặc định `true` — tin hop kề để `X-Forwarded-Proto` hoạt động khi
  đứng sau reverse proxy; đặt `false` khi phơi trực tiếp không proxy, hoặc danh sách subnet/số hop để siết).
  `docker-compose.yml` chỉ tham chiếu `${VAR:-default}` nên `git pull`/redeploy
  không clobber cấu hình của người tự host. `cp .env.example .env && docker compose up -d --build`.
- **File watcher chịu lỗi inotify**: VPS sạch thường có `fs.inotify.max_user_watches` thấp →
  native watch lỗi `ENOSPC/EMFILE`. Watcher tự degrade sang **polling** (`WEBOBSIDIAN_WATCH=auto`),
  log hướng dẫn nâng `sysctl` để giữ native (CPU thấp hơn).

### FR-10 · Deep-link URL & Public share
- **Deep-link**: URL trình duyệt phản ánh note đang mở — `/note/<vault-relative-path>`
  (URL-encode từng segment); Graph view = `/graph`. Mở URL trực tiếp (sau login) sẽ mở đúng
  note; back/forward của trình duyệt hoạt động (popstate ↔ history stack của app).
- **Public share (readonly, không cần login)**:
  - Tạo share link cho một note `.md` **hoặc canvas `.canvas`** → token ngẫu nhiên (16 bytes, base64url),
    URL dạng `/share/<token>`.
  - **Canvas share**: `.canvas` được server render thành **HTML tĩnh** (snapshot): node đặt tuyệt đối theo
    toạ độ, edges vẽ SSR bằng SVG Bézier (cùng hình học với editor), text/embedded-note render qua pipeline
    markdown; trang full-width (bỏ cột markdown hẹp). Allowlist file public lấy từ ảnh trong file-node canvas
    (`rendercanvas.canvasEmbedTargets`). Non-interactive (không pan/zoom) ở v1.
  - Trang public render Reading view (markdown → HTML sanitize), **không** sidebar/editor,
    không yêu cầu auth. Wikilink trong note hiển thị như text tĩnh (không điều hướng).
  - **SEO / SSR**: `GET /share/{id}` được **server render thành HTML hoàn chỉnh** (không cần JS
    để đọc nội dung → Google indexable). Head gồm: `<title>` (tên note), meta description
    (~160 ký tự đầu của body, đã strip markdown), canonical, Open Graph
    (`og:title/description/type=article/url/site_name/image` — ảnh đầu tiên note nhúng hoặc URL
    ảnh web đầu tiên), Twitter card (`summary_large_image`/`summary`), `robots: index,follow`.
    Share có password → SSR trang nhập password (**noindex**, không kèm nội dung note, form unlock
    bằng inline JS); share disabled/không tồn tại → 404 (noindex). Render markdown phía server
    dùng cùng pipeline unified/remark/rehype + sanitize (port từ web, kèm CSS inline từ bundle).
  - File nhúng (ảnh/pdf/video) trong note được serve qua endpoint public **giới hạn đúng các
    file mà note đó nhúng** (`![[...]]` / `![](...)`) — không cho đọc tuỳ ý vault. Không serve
    file `.md` qua endpoint này (không transclusion ở trang public).
  - Share record: `{ id, path, enabled, createdAt, passwordHash? }` lưu ở `data/shares.json`
    (JSON, atomic write). Mỗi note tối đa 1 share record (tạo lại → trả record cũ + enable).
  - Disable (giữ token, có thể bật lại) hoặc xoá hẳn. Token bị disable/xoá → trang public trả 404.
  - **Password tuỳ chọn cho từng share**: đặt/xoá ở trang quản lý (hash scrypt, không bao giờ trả
    hash về client — chỉ `hasPassword`). Khi share có password: endpoint public trả 401
    `{passwordRequired: true}`; khách nhập password → `POST /public/shares/{id}/unlock` → JWT
    (ký bằng `jwtSecret`, TTL 12h, payload gắn share id) đặt trong httpOnly cookie scope đúng
    `/public/shares/{id}` — ảnh nhúng tự gửi cookie. Đổi/xoá password không vô hiệu cookie đã cấp
    (TTL ngắn chấp nhận được cho v1).
- **Share dialog per-note**: menu "Share…" (context menu file tree + menu ⋯ của pane, cho note `.md`
  **và canvas `.canvas`**) mở popup cài đặt share của note đó: tạo public link, ô URL + nút Copy, toggle
  bật/tắt link, đặt/đổi/xoá password, xoá link vĩnh viễn.
- **Badge nhận biết**: note đang share public (enabled) hiện **icon globe** màu accent cạnh tên
  trong file tree. Danh sách share cache trong store, load sau login và refresh sau mỗi thao tác
  (dialog lẫn Settings dùng chung) nên badge luôn đúng.
- **Quản lý tập trung**: Settings → tab "Sharing" liệt kê toàn bộ note đã share, có ô search
  lọc theo path, toggle enable/disable nhanh, copy link, xoá.

---

### FR-11 · Mobile / responsive UI (smartphone cảm ứng)
Mục tiêu: trải nghiệm **đọc note** và **soạn thảo note** thuận tiện trên điện thoại màn hình cảm ứng,
tham chiếu UX Obsidian Mobile. Kích hoạt theo breakpoint (`max-width: 768px`) — không phải app riêng,
cùng một codebase React.
- **Layout drawer**: ribbon + sidebar trái và right sidebar trở thành **drawer overlay** trượt đè lên
  nội dung (không đẩy layout). Mặc định đóng → editor chiếm trọn màn hình. Mở bằng: nút hamburger (☰)
  trên thanh tab, **vuốt từ mép trái/phải** (edge-swipe), hoặc các nút toggle panel. Có **backdrop** mờ;
  chạm backdrop hoặc chọn note → drawer tự đóng. Drawer trái gồm strip ribbon (chuyển panel Files/Search/
  Graph/Bookmarks/Tags/Settings) + panel nội dung.
- **Trạng thái drawer là cục bộ thiết bị** (không persist, không broadcast qua WebSocket) → mở/đóng drawer
  trên điện thoại không ảnh hưởng trạng thái sidebar của desktop đang đồng bộ chung `uistate`.
- **Touch targets**: hàng cây thư mục, nút công cụ, tab ≥ 44px; tăng padding chạm; bỏ hover-only affordance
  (nút close tab luôn hiện trên mobile).
- **Format toolbar**: thanh công cụ định dạng khi soạn thảo (Live/Source): bold, italic, heading, list,
  checklist, quote, link, internal link `[[`, code, tag, indent/outdent, undo/redo. Mỗi nút thao tác trực
  tiếp lên editor đang active. **Mobile**: nổi phía trên bàn phím (neo qua visualViewport) như Obsidian
  Mobile. **Desktop**: thanh in-flow ngay dưới view-header (theo yêu cầu người dùng).
- **Viewport & safe-area**: `viewport-fit=cover`; chừa `env(safe-area-inset-*)` cho notch/home-indicator;
  không cho double-tap zoom (app-like) nhưng giữ pinch-zoom ảnh trong reading.

### FR-12 · Canvas (khung vẽ vô hạn — JSON Canvas)
Mục tiêu: clone tính năng **Canvas** của Obsidian — một mặt phẳng vô hạn để sắp xếp card/note/ảnh/link và nối
chúng bằng đường có mũi tên, dùng cho brainstorm, moodboard, sơ đồ. Tham chiếu UX Obsidian Canvas.

- **Định dạng file `.canvas`**: tuân thủ chuẩn mở **JSON Canvas** (jsoncanvas.org) để tương thích hai chiều với
  Obsidian. File là JSON `{ "nodes": [...], "edges": [...] }`.
  - **Node** (chung): `id`, `type`, `x`, `y`, `width`, `height`, `color?`. `color` là preset `"1".."6"`
    (đỏ/cam/vàng/lục/lam/tím) hoặc hex `"#RRGGBB"`.
    - `type:"text"` → `text` (markdown).
    - `type:"file"` → `file` (đường dẫn vault-relative), `subpath?` (heading/block).
    - `type:"link"` → `url`.
    - `type:"group"` → `label?`, `background?`, `backgroundStyle?`.
  - **Edge**: `id`, `fromNode`, `fromSide?`(top/right/bottom/left), `fromEnd?`(none/arrow), `toNode`,
    `toSide?`, `toEnd?`(none/arrow, mặc định arrow), `color?`, `label?`.
- **Tương tác canvas**: **kéo chuột trái trên nền = pan**; **Shift+kéo = marquee chọn nhiều node**; pan cũng
  qua Space+kéo và kéo nút giữa/phải; cảm ứng 1 ngón pan. Zoom bằng cuộn chuột (con trỏ làm tâm), nút
  zoom in/out/fit/100%. Lưới chấm nền.
- **Node**: double-click nền → tạo **text node** và vào chế độ sửa ngay; double-click vào text node để sửa
  (textarea), Esc/blur để thoát. Kéo node để di chuyển; 8 handle để resize. Drop file note/ảnh từ cây (hoặc
  nút) → tạo **file node** render embed (note = preview markdown, ảnh = `<img>`). Đổi màu qua palette 6 màu +
  mặc định. Xóa (Delete/Backspace).
- **Edge**: hover node hiện 4 chấm cạnh; kéo từ một chấm sang node/cạnh khác → tạo edge. Edge vẽ bằng đường
  cong Bézier theo hướng cạnh, có mũi tên ở đầu `to`. Double-click giữa edge để thêm/sửa **label**. Chọn edge
  để đổi màu/xóa.
- **Select**: click chọn 1 node/edge; kéo marquee trên nền để chọn nhiều; Shift+click thêm/bớt; di chuyển/xóa
  theo nhóm. Thanh công cụ ngữ cảnh nổi khi có lựa chọn (đổi màu, xóa).
- **Alignment snap (đường gióng)**: khi kéo node, các cạnh/tâm node tự gióng vào cạnh/tâm các node khác và
  hiện **đường gióng** (port thuật toán `getSnapping/O3/P3` từ Obsidian: điểm snap = 4 góc + tâm, ngưỡng
  `ceil(15/scale)` đơn vị canvas). Giữ **Alt** (⌃ trên macOS) để kéo tự do (tắt snap); giữ **Shift** để khoá trục.
- **Format trong text card**: phím tắt như editor chính (`obsidianKeymap`) — ⌘B đậm, ⌘I nghiêng, ⌘K thêm link,
  ⌘L task, `⌘/` comment (toggle marker); menu chuột phải mở **đúng tại con trỏ** và tự dịch vào trong màn hình.
- **Căn lề text** (mở rộng ngoài JSON Canvas spec): `TextNode.textAlign` = `left|center|right`, chọn qua nút trong
  selection menu (khi chọn text node) hoặc submenu "Align" menu chuột phải; áp cho cả textarea lẫn nội dung render.
  *Lưu ý: Obsidian thật bỏ qua field này khi mở lại.*
- **Lưu**: autosave debounce (~900ms) như editor, ghi qua `PUT /api/files/content` (store `content`/`save`,
  `.canvas` đã nằm trong `TEXT_RE`). Không thêm endpoint mới.
- **Tạo canvas mới**: context menu cây thư mục ("New canvas") + command palette; tên `Untitled.canvas` không
  trùng, nội dung khởi tạo `{"nodes":[],"edges":[]}`.
- **Phạm vi v1 (non-goals)**: không có realtime collaborative cursor; không group auto-resize theo thành viên;
  không portal/embed canvas-trong-canvas; không liên kết backlink graph từ node file (giữ đơn giản).

### FR-13 · Desktop app (Electron, multi-platform)
Mục tiêu: đóng gói WebObsidian thành **app cài đặt trên máy** (macOS/Windows/Linux) để người dùng tải về dùng
như app native, không cần tự dựng server hay Docker. Bản chất là một **Electron shell** bọc quanh đúng server
Express + SPA hiện có (không fork code, không đổi kiến trúc) — nên mọi tính năng web đều chạy y hệt.

- **Kiến trúc**: Electron `main` **spawn server hiện có như tiến trình con** qua `ELECTRON_RUN_AS_NODE`
  (dùng luôn Node nhúng trong Electron, không cần Node cài sẵn trên máy), bind **`127.0.0.1` + cổng trống
  ngẫu nhiên** (localhost-only, không mở ra mạng), rồi `BrowserWindow` load `http://127.0.0.1:<port>`.
  Server được **bundle thành 1 file `.mjs` duy nhất** bằng esbuild (toàn bộ deps inline; `fsevents` để
  external vì optional). SPA build (`server/public`) đi kèm trong `resources/server/public`.
- **Dữ liệu & vault**: lần chạy đầu hiện hộp thoại **chọn thư mục vault** (mặc định `~/Documents/WebObsidianVault`
  nếu bỏ qua). `DATA_DIR` (settings.json, index) nằm trong thư mục `userData` per-user của Electron. Menu
  **File → Switch Vault…** đổi vault (relaunch để re-index), **Open Vault/Data Folder**, **Open Logs**.
- **Đăng nhập liền mạch**: app tự sinh **mật khẩu ngẫu nhiên/máy** lưu trong `userData`, truyền qua
  `WEBOBSIDIAN_PASSWORD` (override) → **auto-login** (seed cookie JWT vào session của cửa sổ) và tự đặt
  password tuỳ chỉnh để **không bắt đổi mật khẩu** lần đầu. Người dùng không phải gõ password; vẫn có thể
  đổi trong Settings.
- **Đa nền tảng / đa kiến trúc**: vì server **không có native module runtime**, cross-arch chỉ là đóng gói
  Electron binary tương ứng. Đóng gói bằng **electron-builder**: macOS `dmg`+`zip` (arm64/x64), Windows
  `nsis`(installer)+`portable` (x64/arm64/ia32), Linux `AppImage`+`deb` (x64/arm64).
- **Phát hành**: GitHub Actions workflow `release.yml` chạy khi push tag `v*` — matrix macOS/Windows/Ubuntu,
  mỗi runner build native cho HĐH của nó rồi **publish lên GitHub Release** (draft) để người dùng tải.
- **Phụ thuộc ngoài**: tính năng Git sync cần `git` có trên máy (PATH được bổ sung các vị trí phổ biến); thiếu
  git thì app vẫn chạy bình thường cho sửa note cục bộ, chỉ tắt sync. App **chưa code-sign/notarize** (sẽ có
  cảnh báo Gatekeeper/SmartScreen — chấp nhận cho self-hosted free).
- **Phạm vi (non-goals)**: chưa auto-update (người dùng tải bản mới thủ công); chưa ký số; không nhúng git
  portable; không chạy nhiều cửa sổ/vault song song trong 1 instance (single-instance lock).

---

## 4. Yêu cầu phi chức năng (NFR)
- **Bảo mật**: password hash scrypt, JWT secret tự sinh, API key hash khi lưu, path traversal guard
  (chặn `..`, segment `.git`, symlink thoát vault), CORS hạn chế, rate limiting (cả `/auth/login`:
  10 lần/15 phút — **khóa theo địa chỉ socket TCP thật, không theo `req.ip`/`X-Forwarded-For`** nên
  không thể bypass bằng cách xoay vòng XFF, **bất kể cấu hình `trust proxy`**; vì vậy `trust proxy` để
  mặc định bật (`true`, qua `TRUST_PROXY`) cho `X-Forwarded-Proto`/Secure-cookie hoạt động sau proxy). Bắt buộc đổi mật khẩu mặc định (`123456`) ngay sau lần đăng nhập đầu
  (`mustChangePassword`). Security headers qua `helmet` + CSP (script-src 'self'+nonce; không ép HTTPS
  để giữ self-host HTTP; `frame-ancestors 'none'`, hoặc đúng origin Bookmark Hub khi cấu hình FR-3 1.6). Token git/PAT được redact khỏi mọi thông báo lỗi trả client + log. WebSocket
  `/ws` yêu cầu phiên đăng nhập hợp lệ. Plugin `id` được validate trước khi thành path segment; đổi
  `vault.path` qua API bị giới hạn trong `allowedRoots`.
- **Hiệu năng**: search < 100ms cho vault ~10k notes; lazy load file tree lớn.
- **Tin cậy**: atomic writes cho settings & notes; backup trước ghi đè; git ops không mất dữ liệu.
- **Khả chuyển**: chạy được trên Linux/macOS, ARM & x86.
- **Khả dụng**: responsive (desktop/tablet/mobile), dark/light theme.

---

## 5. API surface (tóm tắt)

### Web/session API (cookie auth)
```
POST   /auth/setup            # (legacy) set password lần đầu — vô hiệu khi đã có pass mặc định
POST   /auth/login            # login → cookie
POST   /auth/logout
POST   /auth/change-password  # đổi pass: { currentPassword, newPassword } (yêu cầu auth)
GET    /auth/me               # + hub: true khi phiên được mở qua Bookmark Hub
GET    /auth/status           # + hub: { url, sso } | null
POST   /auth/hub/sso          # form POST từ trang của Hub: ticket → cookie phiên → 303 tới `to` (path nội bộ)
GET    /auth/hub/check        # 204 nếu cookie là phiên Hub hợp lệ, ngược lại 401 (cho nginx auth_request)
POST   /auth/hub/logout       # Hub bị khoá: kết thúc phiên Hub trong trình duyệt này (Origin phải là Hub)
GET    /api/files            # cây thư mục
GET    /api/files/*path      # đọc file (md/binary)
PUT    /api/files/*path      # ghi
POST   /api/files/*path      # tạo / upload
PATCH  /api/files            # rename/move
POST   /api/files/copy       # copy đệ quy file/folder {from,to} (Paste sau Copy)
DELETE /api/files/*path      # xoá → .trash hoặc xoá hẳn (theo vault.deleteMode)
GET    /api/files/trash      # liệt kê file trong .trash
POST   /api/files/trash/restore   # khôi phục {path} về vị trí gốc
DELETE /api/files/trash/item # xoá vĩnh viễn 1 item trong trash
DELETE /api/files/trash      # empty trash (xoá hẳn toàn bộ)
GET    /api/search?q=...
GET    /api/backlinks?path=...
GET    /api/git/status | POST /api/git/{pull,commit,push,sync}
POST   /api/git/restore       # {hash, path, expectedVersion} → khôi phục đúng bản đó, 409 nếu note đã đổi
POST   /api/files/rename-links/preview   # {from, to} → note nào đang link tới (trước PATCH rename)
GET/PUT /api/settings
GET/POST/DELETE /api/keys     # quản lý API key
GET    /api/plugins | POST /api/plugins/install | PATCH enable
GET    /api/shares            # list share (quản lý)
POST   /api/shares            # tạo share cho 1 note {path} → {id,...}
PATCH  /api/shares/{id}       # enable/disable {enabled}
DELETE /api/shares/{id}       # xoá share
```

### Public share (không auth) — `/public` & `/share`
```
GET    /public/shares/{id}        # nội dung note đã share {title, content} (404 nếu disabled,
                                  # 401 {passwordRequired} nếu có password & chưa unlock)
POST   /public/shares/{id}/unlock # {password} → set httpOnly cookie unlock (JWT 12h)
GET    /public/shares/{id}/file?path=  # file nhúng trong note (chỉ file note đó tham chiếu)
GET    /share/{id}                # trang HTML public — SERVER-RENDERED (SEO meta + OG + nội dung
                                  # note trong HTML; locked → form password noindex)
```

### Agent API (API-key auth) — `/api/v1`
```
GET    /api/v1/notes                 # list (paginate)
GET    /api/v1/notes/{path}          # read (+ version)
PUT    /api/v1/notes/{path}          # create; thay note đã có cần expectedVersion (không có → 409)
PATCH  /api/v1/notes/{path}/append   # append content
DELETE /api/v1/notes/{path}
GET    /api/v1/search?q=...&limit=
GET    /api/v1/backlinks?path=
GET    /api/v1/tags
```

---

## 6. Data model — `settings.json`
```jsonc
{
  "version": 1,
  "auth":   { "userPasswordHash": "scrypt$... (pass đã đổi; rỗng = dùng mặc định 123456)",
              "passwordHash": "scrypt$... (override khôi phục; rỗng = không có)",
              "jwtSecret": "..." },
  "vault":  { "path": "/vault", "allowedRoots": ["/vault"], "trash": ".trash", "deleteMode": "trash" },
  "git":    { "enabled": false, "remote": "", "branch": "main",
              "token": "", "authorName": "", "authorEmail": "",
              "autoSync": false, "intervalSec": 300,
              "lfsPatterns": ["*.png","*.jpg","*.pdf","*.mp4"] },
  "search": { "fuzzy": 0.2, "indexFrontmatter": true },
  "api":    { "keys": [ { "id": "...", "name": "agent1",
                          "hash": "...", "scopes": ["read","search"],
                          "createdAt": "...", "lastUsed": "..." } ],
              "rateLimitPerMin": 120 },
  "ui":     { "theme": "neural", "defaultView": "live" },   // theme: system | obsidian-dark | obsidian-light
  "plugins":{ "enabled": ["dataview"], "installed": [] }
}
```

### `data/shares.json` (public share links — FR-10)
```jsonc
[
  { "id": "base64url-16-bytes", "path": "Folder/Note.md",
    "enabled": true, "createdAt": "2026-06-10T00:00:00.000Z",
    "passwordHash": "scrypt$...salt...$...hash..." } // optional — share không password thì bỏ field
]
```

---

## 7. Rủi ro & quyết định
- **Tương thích plugin**: nhiều plugin dùng API/DOM Electron riêng → chỉ đảm bảo subset. Quyết định: shim API phổ biến, fail mềm với API thiếu, log cảnh báo.
- **Bảo mật token git/API key**: lưu trong settings.json server-side (chmod 600), khuyến nghị mount qua secret/volume riêng.
- **File lớn**: bắt buộc Git LFS; cảnh báo khi commit file > ngưỡng mà chưa track LFS.
- **Đồng bộ xung đột**: v1 ưu tiên thông báo + manual resolve, không auto-merge phá dữ liệu.

---

## 8. Tiêu chí hoàn thành (Definition of Done) cho v1
1. Đăng nhập 1 password, mở vault, xem cây thư mục.
2. Mở/sửa/tạo/xoá note với editor + live preview + wikilinks/backlinks.
3. Search trả kết quả từ QMD < 100ms trên vault mẫu.
4. Cấu hình git, sync (pull/commit/push) thành công kể cả file LFS.
5. Tạo API key, AI Agent gọi `/api/v1` đọc/ghi/search thành công.
6. Cài & bật ít nhất 1 community plugin đơn giản.
7. `docker compose up` chạy toàn bộ stack.

## FR-14 — Halo cinematic interface (2026-10-05)

- Theme: `halo-system`, `halo-dark`, `halo-light`; `system` preserves Obsidian standalone and uses Halo in Hub. Existing explicit Obsidian choices remain. Mona Sans is self-hosted. No runtime settings migration.
- Daily motion: menus/dialogs and tab indicator only; never animate live editor text or streaming responses. Shared spring tokens, reduced-motion fade, no rendering in hidden tabs.
- Graph: always ink night; actual backlinks rendered as thin Bézier curves. Vault core and folder satellites show real counts; selecting a folder expands its notes. Selection opens an opaque accessible detail card with summary, tags and backlinks; opening requires the Open button. Search flies to the result within 560ms and manual input interrupts. Mobile uses nodes/curves only; decorations are bounded and desktop only.

- Sci-fi layer (1.9): graph draws a drifting starfield behind the scene, light pulses along links (≤140 desktop, ≤50 phone, golden-ratio staggered), three counter-rotating HUD rings round the vault core and a lock-on reticle round the hovered/selected note; Halo theme adds a neon tab indicator and cold-lit overlays. Reduced motion → one still frame, no pulses/rings; hidden tab → nothing drawn.

- Galaxy mode (2.0): the graph tab has a 「星图 / 关系图」 switch (persisted as `graphMode`, default `galaxy`). Galaxy is a self-written Canvas 2D scene (visual reference: Neural Vault; no code reused): rotating wireframe core, one glowing jellyfish hub per top-level folder (empty folders included, more than 18 folders merge the smallest into 「其他」), Bézier arcs with folder-coloured particles, note specks along each arc and real wikilinks as faint curves (mutual in gold). Selecting a folder moves the scene left and fans fibres out to a DOM note list; selecting a note shows size, character count, links in/out, modified date, tags and summary, with an explicit Open button. Folder cards and note rows are real buttons; the canvas is decorative (`aria-hidden`). Phone (≤768px): compact chips, bottom sheets, no fibres, fewer particles. Reduced motion → one still frame; hidden tab → nothing drawn.

## FR-15 — Neural theme and graph homepage (2026-10-06)

- Add persisted `ui.theme = neural`; dark regardless of device/Hub theme. Keep existing Obsidian/Halo/system choices. Ribbon light toggle is temporary; toggling back restores Neural.
- Neutral black opaque writing surfaces; translucent neutral chrome, fine borders and gold focus/active accents. Mono labels and bilingual headings in both sidebars, graph header and empty launcher. No new animated backgrounds, particles or typography in editor/reading. Existing graph animation remains scoped to the graph.
- After authentication, root URL lands on Graph view (the galaxy; since 2.7 there is no links mode), preserving restored note tabs. Explicit `/note/...` and `/graph` deep links take precedence. Closing all tabs reveals a static glass launcher with Graph, recent notes and the existing home-note/file-list actions.
- Update production theme through authenticated settings API; preserve other settings and vault content. Deploy via GitHub Actions image, keep the preceding image as rollback.

## FR-16 — Cinematic layer (2026-10-07)

- Setting `ui.effects`: `cinematic` (default) | `calm`; Appearance → 「电影特效 / Cinematic effects」. Active only for Neural and Halo dark, never with `prefers-reduced-motion`, and paused in hidden tabs.
- Boot title card (≤2s, at most once per 6 hours per browser, not inside the Hub frame — the Hub plays its own intro): shutter light line, decoding `NEURAL · VAULT` title, real vault telemetry (notes / folders), iris reveal. Purely visual (`pointer-events: none`, `aria-hidden`); any key or pointer skips it. Hub `enter` → short warp flash instead.
- Active note/view change: the pane wrapper "materializes" once (scan beam, clip reveal, chromatic text fringe, ≤600ms). Editor/preview descendants are never animated; typing and saving are never delayed.
- Overlays (palette, settings, dialogs, context menu): projector entrance (light line → panel), scanline sheen and HUD corner brackets; palette rows stagger in (first 10 rows).
- Chrome: a nebula + grid that lights up once and then holds still behind translucent sidebars/tab bar (a moving layer under blurred glass would re-blur every frame; editor stays opaque), ribbon energy rail, tab and active-tree-row light sweeps, glowing active indicators, status-bar link pulse.
- Galaxy: warp-in on first entry (hubs fly out of the core with star streaks and a core flash), shockwave rings when a folder is selected.
- Galaxy (2.4): planets replace the jellyfish; light streaks; legend/telemetry/pause chrome; floating note rows and full-note card (changelog 2.4).
- Galaxy (2.3): star core + bioluminescent jellyfish + energy conduits with surges, growing branch fibres (details in changelog 2.3). Plasma arcs, warp and shockwaves need the cinematic layer; the rest of the motion follows only `prefers-reduced-motion`.
- Phone (≤768px): one-shot effects only (boot, materialize, overlays, warp); no looping chrome animation; drawers stay near-opaque over the note.

## FR-17 — Note safety, trustworthy search, foldable layout (2026-12-01)

### FR-17.1 Unsaved text (PRD 2.5)
- Invariant: the editor's text always belongs to the active path. Store field `contentPath` names the note `content` belongs to; editing and saving only happen while it equals `activePath`. While a switch loads (`noteLoading`) the current note is read-only, so nothing typed can land in the next note; the last navigation wins.
- Closing the active tab saves first (`flush`), then shows the last remaining tab **with its own text and version** (as `openFile` would). When the save fails or conflicts the tab stays open, the text stays in the editor and nothing switches (also for tab clicks, graph, Hub `open-note`). Rename/move of the active note saves first and is refused while that save is blocked. Closing because a file was deleted/moved (`closeTab(path, {gone:true})`) never saves the old path again; tabs inside a removed folder close too.
- Saves are serialized (autosave + close never conflict with each other). A blocked save shows a bar above the note: conflict → "save mine as a copy" (sibling `Name (conflict copy YYYY-MM-DD HHMMSS).md`, then load the saved text) or "discard my edits" (confirm); failure → "retry".
- Local draft journal (`web/src/lib/drafts.ts`): while a note is dirty its text is written to `localStorage` (`webobsidian.draft.v1:<path>`, with base version and time) 250 ms after typing stops and at once on `pagehide` / `visibilitychange→hidden` / `freeze` / Hub `flush`; a successful save removes it. Bounds: ≤400 000 characters per note (larger drafts are not kept), ≤30 notes, oldest dropped first, quota errors drop the oldest others. Opening a note whose draft differs from the server shows a non-blocking bar (restore / discard; warns when the note changed since); identical drafts are dropped silently. Never applied automatically.
- Hub protocol (docs/HUB_EMBED.md; origin checks unchanged):
  - WO→Hub `{source:'webobsidian', type:'draft', dirty, blocked, path}` after `ready`, then whenever `dirty` or `blocked` flips (`blocked` = a save failed/conflicted and is unresolved; `path` = current note or null).
  - `open-note` answer `{source:'webobsidian', type:'open-note', id, ok, reason?, holding?}`; `reason ∈ save-blocked | not-found | invalid | error`; on `save-blocked` we stay on `holding` (the current note). `ok:true` only when the target note is really shown.
  - Hub→WO `{source:'hub', type:'flush', id}` → `{source:'webobsidian', type:'flush', id, ok, dirty}` (`ok:true` when nothing is unsaved).

### FR-17.2 Agent API append: lock + idempotency (PRD 2.5)
- `PATCH /api/v1/notes/*` does read → join → write inside the same per-path text write lock as every other write (`vault.updateFileText`), so concurrent appends never overwrite each other. Behaviour otherwise unchanged (missing note is created; a newline is inserted when the note does not end with one).
- Optional header `Idempotency-Key` (`^[A-Za-z0-9_-]{8,64}$`, anything else = no key). Scope: API key id + note path + key. Inside the lock: look the key up → read → join → write → remember the key (only after a successful write). A repeat within ~1 hour — retry or simultaneous duplicate — writes nothing and answers `200 {ok, path, size, deduped: true}`. Memory only, ≤2000 keys, oldest/expired dropped first; no database. docs/AGENT_API.md.

### FR-17.3 Trustworthy (Chinese) search (PRD 2.5)
- Analysis (`server/src/services/tokenize.ts`, same for index and query): `Intl.Segmenter('zh', {granularity:'word'})` word-like segments; every run of CJK characters (Han, kana, Hangul) is indexed as overlapping bigrams plus its last character. Query: words keep the configured prefix/fuzzy and are OR-ed as before; a CJK run must match all its bigrams (AND, exact); a single CJK character is a prefix query (finds every occurrence). Fielded queries (`tag:`, `path:`, `title:`, `heading:`) unchanged. Highlight terms accept single CJK characters.
- Persisted index (`data/qmd-index.json`): `format: 2` + `tokenizer` id; a different/missing format → rebuild (upgrade). Restore loads with the same MiniSearch options (tokenizer). Each note's file version is stored; after a restore, `reconcile()` (background) re-indexes notes changed/added and drops deleted ones. Incremental updates persist ~30 s after a burst; the file is written to a temp name and renamed.
- Web search panel: only the newest query's answer is shown (older answers arriving later are ignored); states: searching / results / "No matching notes." / "Search failed: … [Retry]".
- `/api/search` and `/api/v1/search` keep their response shape (`{query, hits:[{path,title,score,tags,snippet}]}`).

### FR-17.4 Foldable / small-tablet layout (PRD 2.5)
- Tiers by usable CSS width (not orientation): `≤768px` phone (unchanged: drawers, phone chrome, bottom format bar + Hub keyboard logic); `769–899px` compact — the note keeps the whole width (771px: ~770px instead of ~175px), the left drawer (ribbon + sidebar) and the right drawer slide over it on demand from the tab-bar buttons, edge swipe, ⌘\ / ⌘⇧F; Esc or the backdrop closes; desktop chrome otherwise (top format toolbar, breadcrumbs); `≥900px` docked sidebars as before. The 600–768 part of the 600–899 band stays on the existing phone drawer layout (also editor-first) so the Hub keyboard/format-bar behaviour is untouched.
- Drawers stay mounted (file-tree scroll and the editor — text, selection, scroll — are untouched by opening/closing); closed drawers leave the tab order (`visibility: hidden` after the slide). Drawer state is device-local (`mobileDrawer`), never the synced `leftOpen/rightOpen`; widening past 899px closes any drawer.
- `html/body/#root` use `100dvh` (status bar never under the phone's address bar).
- Touch screens of any width (`hover: none`): tab close buttons always visible. `(hover: none) and (pointer: coarse)` or ≤768px: cinematic chrome glass is opaque without `backdrop-filter`. Endless repaint loops (ribbon light rail, active-tab glint, tree-row breathe, status pulse, galaxy mark/ping, galaxy card breathe, telemetry blink) stop under `(prefers-reduced-motion: reduce), (max-width: 767px), (hover: none) and (pointer: coarse)`. Star-core / Neural look unchanged otherwise.

## FR-18 — Vault safety and navigation (2026-12-10, PRD 2.6)

### FR-18.1 No silent overwrite
- Agent API: `GET /api/v1/notes/*` returns an opaque `version`; `PUT` without `expectedVersion` only creates, with it replaces exactly that version; both answer `409` without writing otherwise. `GET /api/v1/health` announces `capabilities.conditionalNoteWrites: true`. `PATCH` append is unchanged.
- Version history restores on the server (`POST /api/git/restore`: hash + path + the version the editor opened). The button is only active while the same clean note is open; drafts and newer text are never replaced.
- Create, copy and move are exclusive operations (hard link publish; `renameat2(RENAME_NOREPLACE)` through Python 3 on Linux/macOS, PowerShell on Windows). No check-then-rename, no cross-filesystem copy + delete.
- The vault folder must exist at startup and on every write; a lost mount is never replaced by an empty folder. The bundled compose file mounts with `create_host_path: false`.

### FR-18.2 Rename with incoming links
- Renaming/moving one Markdown note first lists the notes that link to it (count per note, skipped ones with the reason). Choices: cancel / rename only / rename and update links. Only wikilinks in note bodies with one possible target are rewritten; notes changed meanwhile are skipped and reported.
- The dialog uses the shared modal look (`.modal-bg` > `.modal`, `vh-head` / `vh-foot`, `.btn`) and is mounted inside the theme element, where the colour variables live.
- Tabs, history, bookmarks, split pane and the live draft follow the new path; saving is held while the move runs.

### FR-18.3 Git sync target
- Pull/commit/push/sync require the vault to be the repository root, HEAD on the configured branch and unchanged settings since the request; otherwise `409` and nothing is written. Settings shows the branch that is checked out.

### FR-18.4 Navigation and search
- Outline rows, `[[#heading]]`, `[[note#heading]]` and `[[note#^block]]` jump to the source line in reading, live and source mode; a missing target leaves the current note and draft alone.
- `tag:` / `path:` / `title:` / `heading:` combine with each other and with free text by AND; tags match exactly.
- An image pasted into a note is only inserted there; when the note changed during the upload a bar offers to go back, copy the embed or dismiss it.
- Hub `open-note` opens exactly the requested path (`not-found` instead of a same-named note elsewhere; new reason `reauth`).

## FR-19 — Galaxy-only graph and workspace star core (2026-12-20, PRD 2.7)

- Graph tab = 星图 galaxy only. The Pixi 「关系图」 (GraphView, graphScene, graphFx, its settings panel and Find-node box) is removed; the 「星图 / 关系图」 switch is gone. `/graph`, the ribbon button, the command 「打开知识星图」 and the tab's Copy screenshot (galaxy canvas) keep working. Saved workspace state with `graphMode` / `graphSettings` loads as before; those keys are ignored and no longer written.
- Star core (only when FR-16's cinematic layer is on: Neural / Halo dark, `ui.effects = cinematic`, no reduced motion): the editor area paints one still layer behind the note — a star just past its top-right corner, corona rays, orbit arcs at 240/420px and a starfield tile — and the note surfaces (`.cm-editor`, gutters, `.markdown-preview`, empty state) become transparent over it. Phones (<768px) get a smaller core and fainter rays. Nothing in this layer animates, so touch screens and the Hub frame pay no repaint cost.
- Chrome: a 1px filament on the view header's lower edge (brightest at the core's side), the status-bar indicator drawn as a star core (pulse stays desktop-only), and the empty launcher's icon replaced by the core with a slowly turning tilted orbit (off for reduced motion, ≤767px and coarse pointers).
- Halo dark uses its cyan core colour through the same variables; light themes, Obsidian themes and `calm` show none of it.

## FR-20 — Daylight star core and a light Hub (2026-12-22, PRD 2.8)

- Inside Bookmark Hub, saved `ui.theme = neural` shows as Halo light while the Hub is light, and as Neural again when the Hub turns dark, without a reload. The saved setting is not written. Explicit Obsidian / Halo light or dark choices still win, and outside the Hub nothing changes. This narrows FR-15's "dark regardless of Hub theme".
- The cinematic layer (FR-16, FR-19) also runs in Halo light with its own palette: pearl background, teal / violet ink instead of glow. Same layers, same motion limits for touch, phones and reduced motion. Obsidian light and `calm` still show none of it.
- (Superseded by FR-21.) The galaxy follows Halo light by inverting the finished scene and turning its hues back (one palette to maintain); pictures in a note preview keep their own colours.

## FR-21 — A galaxy drawn for daylight (2026-12-22, PRD 2.9)

- Inverting the night scene turned light streaks into black scratches, the warm corona into a brown smudge and every surface grey, and the filter blurred text. Halo light now draws the scene with `DAY` from `galaxyPalette.ts`; Neural / Halo dark use `NIGHT`, whose values are the previous ones.
- By day layers are painted as ink (no additive blending): a pearl star with an iridescent limb, a teal → indigo → violet → pink disk, few and pale streaks without heads, planets as coloured marbles whose far side is a tint and never black, a soft coloured shadow under each.
- Folder colours keep their hue but are darkened for a light ground (`dayColor`), in the canvas and in the DOM alike. Cards, legend, note list and note card are white glass with navy text through `--gx-*` variables in `galaxy.css`.
- The scene follows a theme change at once (ribbon toggle, Hub) and Copy screenshot uses the matching backdrop.
- With a folder open the search box takes the room of the hidden readout (all themes); it used to shrink until its text was cut.

## FR-22 — One light palette across the Hub's services (2026-12-22, PRD 2.10)
(Colours superseded by FR-24.)
- Halo light uses the values the Hub, chat, monitor and gateway share: ground `#f5f7fc`, white sheets, hairline `rgb(22 34 66 / .09)`, ink text `#15171e` / `#434a5c` / `#586074`, and one accent, ion blue `#2f5be0`. Colour is kept for folder colours and status.
- Reading and writing surfaces are plain white: no grid, no ray fan, no star specks behind the text; one faint glow stays in the top-right corner.
- The galaxy keeps its geometry and motion; the core, disk, rays and HUD use one blue–indigo family (`DAY` in `galaxyPalette.ts`), so the folder colours are the only other hues.
- Dark themes, Neural and both Obsidian themes are unchanged.

## FR-23 — The Hub's light ring lands on the core (2026-12-22, PRD 2.11)
- The core is left of the frame's middle whenever the legend or a folder's panels are open, so a ring centred on the frame missed it. The Hub asks `{source:'hub', type:'beacon', id, wait}`; the answer is `{source:'webobsidian', type:'beacon', id, x, y, r}` (core centre and dashed HUD ring radius, CSS px inside the frame) or `{…, none:true}` when no galaxy is on screen (a note or folder is open). Only the framing Hub's origin is answered.
- `wait` (≤ 1500 ms) covers a frame that was just shown or a galaxy still mounting; a place counts once it held for two looks. With a note open the answer is immediate.
- The entrance flash (`.fx-warp`) grows from the same point; without a galaxy it stays in the middle of the frame.
- A hidden frame keeps its last layout, so on return the core is already in place instead of gliding there.

## FR-24 — Starcore Light v1 enterprise UI upgrade (2026-12-23, PRD 2.12)
(Colours superseded by FR-26.)
- Scope: `.halo-theme.theme-light` (covering `halo-light`, `halo-system` in light mode, and light Bookmark Hub embed for `neural` / `system`). Supersedes FR-22's ion-blue palette (`#2f5be0` / `#15171e` / `#434a5c` / `#e6e9f1`) and its top-right glow behind the note pane.
- Shared visual tokens (Starcore Light v1, no shared runtime code or remote CSS): `--sc-bg: #F5F7FC`, `--sc-surface: #FFFFFF`, `--sc-text: #18233A`, `--sc-muted: #52627A`, `--sc-border: #DCE4F0`, `--sc-accent: #4338CA`, `--sc-focus: #4338CA`, `--sc-radius-card: 16px`, `--sc-radius-control: 10px`, spacing scale `4/8/12/16/24/32px`. Primary buttons use `#4338CA` with white text (`#3730A3` hover); semantic and syntax/callout colours keep their hues darkened to WCAG AA (≥4.5:1) on light surfaces.
- Workspace hierarchy & distraction-free reading/writing: chrome (ribbon, sidebars, tab bar) sits on opaque `#F5F7FC` separated by `1px solid #DCE4F0` hairlines from pure `#FFFFFF` editor and preview panes. Split view marks the active pane (`.pane.is-active`, split-only) with a 2px top indigo hairline that persists when focus moves to chrome. The active document row (`.tree-row.active`, including `.active.selected`) uses a restrained tinted fill and 2px left bar without breathing animation.
- Narrowed cinematic layer under Halo light (refines FR-16 / FR-19 / FR-20): no scan beam (`.fx-scan`), no chromatic dispersion on note switch (replaced by a 180ms opacity fade), no looping chrome animations (ribbon light rail, active-tab glint, tree-row breathe, status pulse), no modal HUD corner brackets or bright projection flash, no `backdrop-filter` glass over chrome, and no Hub warp flash when no galaxy is on screen (`.fx-warp:not(.is-core)`). Star orbit and subtle glow appear only on the view header hairline, empty-state launcher (`.editor-area:has(> .empty-state)`), login card top hairline, daylight galaxy (indigo `DAY` palette with `paper: #f5f7fc`), and active feedback; decorative animation turns off under `prefers-reduced-motion: reduce`, `(max-width: 767px)`, and `(hover: none) and (pointer: coarse)`.
- Keyboard accessibility, semantic states & narrow viewports: unified `2px solid var(--sc-focus)` `:focus-visible` outlines across Halo light controls; status/error/success messages pair semantic colour with icons (`alert-circle` / `check`); single-tabstop roving keyboard navigation for the file tree (`↑/↓/←/→/Home/End/Enter/Space`) and tab bar (`←/→/Home/End/Enter/Space`) with native `<button>` tab-bar controls; Settings adds a dedicated top close bar, capture-phase `Escape` dismissal (yielding to IME composition and stacked command palette, blocking drawer leak), focus restoration, and load-failure retry; header breadcrumbs keep the note name intact while shrinking parent segments first.
- Dark themes (`neural`, `halo-dark`, `obsidian-dark`), native `obsidian-light`, existing theme IDs, preference persistence, API surface, server storage, `desktop/` shell, and `sample-vault/` content remain unchanged.

## FR-25 — The Hub can ask what is at a spot (2026-12-24, PRD 2.13)
- The Hub's 改界面 button lets the user point at something and say what should change. Inside this frame the Hub cannot see the page, so it asks `{source:'hub', type:'design', id, x, y}` and gets `{source:'webobsidian', type:'design', id, page, chain}`: the element there and each one around it (`{tag, id, cls, name, x, y, w, h}`, frame px). The button, the outline and the form are all the Hub's; nothing here changes on screen.
- Only structure and the names of controls and headings leave the page: no input value, no note text, no name shaped like a key. Only the framing Hub's origin is answered.
- [docs/DESIGN_REQUEST.md](docs/DESIGN_REQUEST.md) says how such a request is carried out.

## FR-26 — Starcore Light v2: porcelain, sapphire, champagne gold (2026-12-28, PRD 2.15)
- Scope as FR-24 (`.halo-theme.theme-light`); layout, behaviour, keyboard rules and the motion limits of FR-24 are unchanged. Only colour and the light scenery move.
- Tokens: `--sc-bg: #F5F6F9`, `--sc-surface: #FFFFFF`, `--sc-text: #131D33`, `--sc-muted: #525E76`, `--sc-border: #DFE4ED`, `--sc-accent` and `--sc-focus: #1F3F8F` (`#16306F` hover), new `--sc-gold: #B8924F`. Gold draws hairlines and marks only: never text, never a state.
- Scenery: the empty state and the daylight galaxy stand on very large layered porcelain plates (hairline rims, no blue haze). The `DAY` palette drops violet: sapphire and ice tracks, gold sparks, a pearl core with a sapphire and gold rim; `NIGHT` is unchanged.
- Dark themes, native `obsidian-light`, theme IDs, stored preferences, API and storage stay as they are.

## FR-27 — Starcore Light v3: one sapphire anchor (2026-12-28, PRD 2.16)
- Scope, tokens, layout, behaviour and motion limits as FR-26. Only the light galaxy's drawing moves.
- The daylight core is a polished sapphire with a champagne limb instead of the white pearl (supersedes the pearl of FR-26); the lensed ring crosses it in pale gold. The haze behind it is about a third lighter, so the page has one dark centre and stays quiet elsewhere. The galaxy mark is the same stone.
- Folder cards: softer border, 14px corners, counts in the interface font at medium weight instead of bold monospace.
- `NIGHT`, dark themes and the native themes are unchanged.

## FR-28 — Starcore Light v4: panels and dialogs (2026-12-28, PRD 2.17)
- Scope, tokens, layout, behaviour and motion limits as FR-26 (`.halo-theme.theme-light` only).
- Text fields in search, settings, dialogs and the login card focus with a 1px accent line and a soft halo; the command palette marks focus along the bottom edge of its input row.
- Callouts keep their hue in the icon, title and a short bar; the fill drops to under 5% in both Live Preview and Reading view.
- The trash dialog is as tall as its list (320px to `min(640px, 80vh)`); a danger button that is disabled is drawn as disabled.
- Dark themes and the native themes are unchanged.

## FR-29 — A deployed page refreshes itself (2026-12-29, PRD 2.18)
- The build of a page is the set of hashed assets in its HTML. The page compares it with `GET /` (`no-store`) every 5 minutes, when it becomes visible (or the Hub enters it), when the network returns and when the live connection comes back. No new endpoint.
- It reloads only at a quiet moment: hidden and untouched for 5 s, untouched for 30 s, or within 15 s of coming back before the first touch. The same rules run in the chat, the Hub, the monitor and the gateway.
- It waits while the note is unsaved or its save is blocked, a dialog, menu or notice is open, a changing request is running, media plays, or text sits in a field outside the editor. After a minute of waiting a notice with a 「刷新」 button appears.
- The server is asked again right before the reload; no answer means no reload. Each build is tried once per tab (`sessionStorage`); if the old page comes back, only the notice remains.
- The note, its tab and its scroll position are there again after the reload.
- The live connection (`/ws`) reconnects after 1, 2, 5, 10, then every 30 seconds, at once when the page is looked at or the network returns, and reloads the file tree. It asks `/auth/me` first: signed out, it only waits (a proxy could answer the handshake with its own login box).
- Inside the Hub: `{source:'hub', type:'idle', id}` is answered with `{source:'webobsidian', type:'idle', id, idle}`; on `{type:'reloading'}` the open note and its scroll position are kept for the page that follows (within a minute, same tab).
