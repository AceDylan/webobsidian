# IMPLEMENTATION PLAN — WebObsidian

> Track tiến độ phát triển. Tham chiếu thiết kế: [PRD.md](PRD.md).
> Quy ước: `[ ]` chưa làm · `[~]` đang làm · `[x]` xong.
> Cập nhật file này **mỗi khi** một mục thay đổi trạng thái.

Cập nhật lần cuối: 2026-12-29 (Phase 52 — A deployed page refreshes itself)

---

## Phase 0 — Foundation & scaffolding
- [x] M0.1 Khởi tạo monorepo (root `package.json` + workspaces)
- [x] M0.2 Server scaffold: Express + TS, `tsconfig`, dev script (tsx), build (tsc)
- [x] M0.3 Web scaffold: Vite + React + TS
- [x] M0.4 Cấu trúc thư mục theo PRD §2.2
- [x] M0.5 `.gitignore`, `.env.example` (ESLint/Prettier: để sau, không chặn build)

## Phase 1 — Settings store (JSON db) — FR-5
- [x] M1.1 Module `settings` đọc/ghi `data/settings.json` (atomic write + backup)
- [x] M1.2 Schema validate bằng zod, default settings, migration `version`
- [x] M1.3 Route `GET/PUT /api/settings`

## Phase 2 — Auth gate — FR-3
- [x] M2.1 Hash password (scrypt), JWT secret tự sinh
- [x] M2.2 `POST /auth/setup`, `/auth/login`, `/auth/logout`, `GET /auth/me`
- [x] M2.3 Middleware auth guard (httpOnly cookie), bảo vệ route
- [x] M2.4 First-run setup flow (UI + env seed `WEBOBSIDIAN_PASSWORD`)
- [x] M2.5 Pass mặc định 123456 + đổi mật khẩu (Settings→Account) + override khôi phục (`auth.passwordHash`/`WEBOBSIDIAN_PASSWORD`); migration pass cũ → `userPasswordHash`

## Phase 3 — Vault filesystem — FR-1
- [x] M3.1 Service vault: list tree, read, write, create, rename/move, delete→trash
- [x] M3.2 Path traversal guard + allowedRoots
- [x] M3.3 Upload attachments (binary), serve binary với mime
- [x] M3.4 Folder browser an toàn để chọn vault path
- [x] M3.5 Filesystem watcher (chokidar) → events qua WebSocket
- [x] M3.6 Trash UI + chế độ xoá (FR-1): `vault.deleteMode` (trash/permanent) + Settings selector;
      service `listTrash/restoreFromTrash/deleteFromTrash/emptyTrash/remove`; routes `/api/files/trash*`;
      modal TrashView (Restore / xoá vĩnh viễn / Empty trash) mở từ header Files + command palette

## Phase 4 — QMD Search engine — FR-7
- [x] M4.1 Module QMD trên MiniSearch: index content/title/headings/tags/path/frontmatter
- [x] M4.2 Build index lúc khởi động + persist `data/qmd-index.json`
- [x] M4.3 Incremental update qua watcher + sau mỗi write
- [x] M4.4 Query: full-text, prefix, fuzzy, fielded (`tag:`,`path:`,`title:`)
- [x] M4.5 Route `GET /api/search`

## Phase 5 — Links graph — FR-2
- [x] M5.1 Parser wikilinks/embeds/tags → link index
- [x] M5.2 Backlinks `GET /api/backlinks`
- [x] M5.3 Graph data endpoint `GET /api/graph`

## Phase 6 — GitHub sync — FR-4
- [x] M6.1 Service git (simple-git): init/clone, status, pull, commit, push
- [x] M6.2 Git LFS: detect, `.gitattributes`, track patterns (verified lfsAvailable)
- [x] M6.3 Auth bằng PAT nhúng remote URL
- [x] M6.4 Auto-sync interval (service autosync)
- [x] M6.5 Conflict detection cơ bản + báo người dùng
- [x] M6.6 Routes `/api/git/{status,init,clone,pull,commit,push,sync}`

## Phase 7 — API Gate (Agent) — FR-6
- [x] M7.1 API key model: tạo/list/revoke, hash lưu trong settings, scopes
- [x] M7.2 Middleware apikey guard + scope check + rate limit + audit log
- [x] M7.3 `/api/v1`: notes list/read/write/append/delete, search, backlinks, tags
- [x] M7.4 Route quản lý key `GET/POST/DELETE /api/keys`
- [x] M7.5 Tài liệu agent API (`docs/AGENT_API.md`)

## Phase 8 — Community plugins — FR-8
- [x] M8.1 Đọc `.obsidian/plugins/*` (manifest + main.js)
- [x] M8.2 Obsidian API shim (App, Vault, Workspace, Plugin, Notice, Setting…)
- [x] M8.3 Plugin loader (eval main.js) + enable/disable
- [x] M8.4 Browse + install từ community (GitHub releases)

## Phase 9 — Web frontend — FR-2
- [x] M9.1 API client + auth flow + app shell (ribbon/sidebar/tabs/statusbar)
- [x] M9.2 File tree (context menu CRUD, new note/folder)
- [x] M9.3 CodeMirror 6 editor (markdown, keymap, autosave)
- [x] M9.4 Reading view (remark/rehype, wikilinks, embeds, callouts, tasks, properties)
- [x] M9.5 Search panel + command palette
- [x] M9.6 Backlinks/outline/tags panels
- [x] M9.7 Graph view (mở trong tab + panel Filters kiểu Obsidian)
- [x] M9.8 Settings UI (vault/git/api keys/plugins/theme)
- [x] M9.9 Theme Obsidian-like (dark/light)
- [x] M9.10 Navigation back/forward (toolbar ←/→ trên mọi view, history stack)
- [x] M9.11 Search: filter/sort (match case, collapse, more context, sort) + sticky query box

## Phase 10 — Docker & docs — FR-9
- [x] M10.1 Multi-stage `Dockerfile` (web build → server runtime, git+git-lfs)
- [x] M10.2 `docker-compose.yml` (vault + data volumes, env secrets, healthcheck)
- [x] M10.3 `README.md` quickstart + `docs/AGENT_API.md`
- [x] M10.4 Deploy hardening cho self-host: compose `.env`-driven (`VAULT_HOST_PATH`,
  `HTTP_BIND/HTTP_PORT`, `WEBOBSIDIAN_WATCH`) → không clobber khi redeploy; watcher tự
  fallback polling khi inotify `ENOSPC/EMFILE`; `start_period=90s`; README mục Deploy-to-VPS

## Phase 11 — QA & DoD
- [x] M11.1 Smoke test end-to-end (login → edit → search → backlinks → agent API CRUD)
- [x] M11.2 Seed vault mẫu để demo (`sample-vault/`)
- [x] M11.3 Kiểm tra Definition of Done (PRD §8) — verified qua curl + screenshot UI

## Phase 12 — Parity & UI fidelity (đợt 2)
- [x] M12.1 Live Preview WYSIWYG (CM6): ẩn dấu định dạng, scale heading, widget wikilink/checkbox/ảnh
- [x] M12.2 Frontmatter → Properties block trong cả Live preview (StateField) lẫn Reading
- [x] M12.3 Embeds/transclusion `![[note]]` + ảnh `![[img]]` trong Reading
- [x] M12.3b Embed audio/video `![[clip.mp4]]`/`![[song.mp3]]` → `<video>`/`<audio>` HTML5 (Live Preview `MediaWidget`, Reading `markdown.ts`, public share `renderhtml.ts`) + mở thẳng file media trong tree → player; binary serve qua HTTP Range (206) cho seek; MIME/extension gom về `services/mime.ts` & `lib/media.ts`
- [x] M12.4 Context menu chuột phải thật (new/rename/delete/open-to-side/bookmark)
- [x] M12.5 Kéo-thả di chuyển file trong tree + dán/drop ảnh → upload attachments + chèn embed
- [x] M12.6 Quick switcher (⌘O) + command palette commands + hotkeys (⌘P/⌘O/⌘N/⌘E/⌘⇧F/⌘\\/⌘S)
- [x] M12.7 Bookmarks + Recent panel; Daily note command; split pane (open to the right)
- [x] M12.8 Git auto-commit-on-save (debounced) + toggle trong Settings
- [x] M12.9 Code-split bundle (react/codemirror/markdown chunks)

## Phase 13 — Obsidian look & feel (theo phản hồi người dùng)
- [x] M13.1 Bộ icon Lucide flat (component `Icon`) thay toàn bộ emoji
- [x] M13.2 Theme mặc định = Light (đúng Obsidian), palette/spacing/borders bám Obsidian
- [x] M13.3 File tree chỉ chevron (markdown không icon), active highlight tinh tế
- [x] M13.4 Vault footer (tên vault + settings); status bar nhỏ góc phải
- [x] M13.5 Right sidebar "Linked mentions" + "Outline" giống ảnh tham chiếu
- [x] M13.6 Tab bar có toggle sidebar trái/phải + nút new tab

## Phase 14 — WYSIWYG editor & context menus (theo phản hồi người dùng)
- [x] M14.1 Live Preview render đúng kiểu Obsidian: heading sạch (ẩn `#`), bold→đậm,
      italic→nghiêng, `code`→nền mono, strikethrough, bullet→•, tag→pill
- [x] M14.2 Lộ raw syntax **theo từng token tại con trỏ** (không lộ cả đoạn) — soạn thảo mượt
- [x] M14.3 Sửa lỗi áp theme tối (oneDark) lên giao diện sáng → highlight theo theme
- [x] M14.4 Callout/blockquote render inline trong Live Preview
- [x] M14.5 Frontmatter → Properties widget (block) trong Live Preview
- [x] M14.6 Menu chuột phải editor: Format/Paragraph/Insert (submenu) + Cut/Copy/Paste/Select all + Search
- [x] M14.7 Menu chuột phải file tree mở rộng: Open/Open to right/Bookmark/Make a copy/Rename/Move/Copy path/Delete
- [x] M14.8 Menu chuột phải reading view: Copy/Search/Select all; ContextMenu hỗ trợ submenu + icon

### Còn lại / cải tiến tương lai (không chặn)
- [ ] Resolve conflict UI nâng cao cho git
- [ ] Lazy-load cây thư mục cực lớn; canvas/whiteboard
- [ ] ESLint/Prettier CI; live-preview render bảng/danh sách lồng sâu nhiều cấp
- [ ] Graph: port d3-force simulation sang web worker (như Obsidian app chạy worker + WASM)
      để UI không khựng lúc graph 5.9k node đang "nở" — physics/render đã parity, chỉ còn
      kiến trúc thread (xem sim.js trong obsidian.asar; web giữ nguyên tham số, chỉ chuyển chỗ chạy)

---

## Phase 15 — Persist & sync workspace state (theo yêu cầu người dùng)
- [x] M15.1 Lưu UI/workspace state **xuống file server** `data/uistate.json` (không dùng localStorage)
      — tab đang mở, note active, viewMode, folder mở, split, recent, bookmarks, layout panel
- [x] M15.2 Khôi phục state khi load (F5 không mất note; mở trình duyệt/thiết bị khác vẫn giữ)
- [x] M15.3 **Sync real-time** giữa các tab/thiết bị qua WebSocket: tab này đổi → broadcast →
      tab kia apply (bỏ echo theo `originId`, lưu nội dung đang sửa trước khi chuyển, re-hydrate)
- [x] M15.4 Click-to-edit heading 1 lần (posAtCoords precise=false); heading bỏ underline

## Phase 16 — Deep-link URL & Public share — FR-10 (theo yêu cầu người dùng)
- [x] M16.1 URL `/note/<path>` đồng bộ với note đang mở (pushState/popstate, mở deep-link sau login,
      Graph = `/graph`)
- [x] M16.2 Server: service `shares` (`data/shares.json`, atomic write) + routes `/api/shares`
      (list/create/toggle/delete, auth) + `/public/shares/:id{,/file}` (không auth, guard chỉ
      serve file note đó nhúng, không serve `.md`)
- [x] M16.3 Trang public `/share/<token>` readonly (render Reading view, không cần login)
- [x] M16.4 UI: context menu note "Copy public link"; Settings → tab "Sharing" quản lý tập trung
      (search, toggle enable/disable nhanh, copy link, xoá)
- [x] M16.5 Password tuỳ chọn cho từng share: đặt/xoá ở tab Sharing (scrypt hash, chỉ trả
      `hasPassword`); public 401 `{passwordRequired}` → form nhập password → unlock JWT cookie
      (httpOnly, scope `/public/shares/{id}`, 12h)
- [x] M16.6 SSR trang `/share/{id}`: server render HTML hoàn chỉnh (Google indexable) + SEO meta
      (title, description, canonical, Open Graph + og:image, Twitter card); locked → form password
      noindex; thay thế trang React /share (web bỏ PublicNote, dev proxy /share về server)
- [x] M16.7 Share dialog per-note + badge (theo phản hồi, PRD 0.7): menu "Share…" (file tree +
      menu ⋯ pane, thay "Copy public link") mở popup tạo link/copy URL/toggle bật-tắt/password/xoá;
      icon globe màu accent cạnh tên note đang share trong file tree; shares cache trong store
      dùng chung cho dialog + Settings → Sharing + badge

## Phase 17 — Pane menu (⋯) & Right sidebar tabs (theo phản hồi người dùng, PRD 0.3)
- [x] M17.1 Menu "More options" (⋯) trên view-header mọi pane: note (Split right/down, Bookmark,
      Copy public link, Make a copy, Rename/Move/Copy path/Delete, Close tab/Close others),
      Graph (Copy screenshot PNG → clipboard, Close tab)
- [x] M17.2 Split pane 2 hướng: right + down (persist `splitDirection` trong uistate)
- [x] M17.3 Right sidebar tab strip icon (Backlinks · Outgoing links · Tags · Outline),
      persist tab đang chọn (`rightPanel`)
- [x] M17.4 Unlinked mentions (search title + match **cả cụm** qua `/api/search/matches`
      `phrase:true`, loại note đã link) + Outgoing links (parse wikilinks, resolved/unresolved,
      lọc attachment khỏi unresolved, click mở/tạo)

---

## Phase 18 — Markdown editor parity Obsidian Desktop (docs/obsidian-desktop-internals.md)
- [x] M18.1 CSS design tokens theo app.css 1.12.7 (§19): accent HSL 258/88%/66% + accent-1/-2
      công thức light/dark, color-base ramp đúng giá trị, extended colors + `-rgb`, semantic
      tokens (`--background-*`, `--text-*`, `--interactive-*`), heading 1.618/1.462/1.318/
      1.188/1.076/1em + letter-spacing, `--bold-modifier: 200`, `--file-line-width: 700px`,
      callout slots RGB triplet (§21); giữ alias var cũ cho component hiện hữu
- [x] M18.2 DOM classes chuẩn (§20): root `markdown-source-view cm-s-obsidian mod-cm6
      is-live-preview is-readable-line-width`; line `HyperMD-header-1..6 / -list-line /
      -task-line[data-task] / -quote / -codeblock(-begin/-end/-bg) / -hr / -footnote`; span
      `cm-hashtag(-begin/-end), cm-strikethrough, cm-inline-code, cm-hmd-internal-link,
      cm-formatting(-header/-highlight), cm-comment, cm-math, cm-footref, cm-url, cm-blockid`
- [x] M18.3 Live Preview token mới (§7): `==highlight==` ẩn marker; `%%comment%%` faint;
      footref `[^id]` superscript + render dòng definition; block id `^abc-123` faint;
      HR widget; ẩn fence ``` khi caret ngoài block; ẩn escape `\.` (file Trilium export);
      task mọi ký tự non-space = done (x/X gạch + muted); callout regex
      `/^\[!([^\]]+)\]([+-]?)(?:\s|$)/` + đủ bảng màu/icon §21 + title mặc định + fold mark
- [x] M18.4 Wikilink đúng luật §7: alias sau `|` ĐẦU, loại `[[` lồng, NBSP→space + NFC;
      LP label giữ raw `Note#Head` (aria-label = `Note > Head` như Obsidian);
      size param ảnh `![[img|300]]` / `![[img|300x200]]`
- [x] M18.5 Tag regex chính xác §7 (charset unicode, loại thuần số, cần ≥1 chữ cái);
      pill 2 nửa cm-hashtag-begin/-end
- [x] M18.6 Hotkeys mặc định §4 (lib/editorCommands.ts): Mod+B/I/K/L/D, Mod+/ (%%), Mod+E
      (edit↔reading), Mod+S, Alt+Enter follow link; toggle pair thông minh (wrap/unwrap +
      word-at-caret); Enter/Backspace tiếp tục list markup
- [x] M18.7 Suggester `[[` (file) + `#` (tag) — port nguyên công thức điểm fuzzy §9
      (lib/fuzzy.ts: token pass → per-char pass, penalty mid-word/span/offset/length,
      basename trước path −1); dropdown `.suggestion-container` chuẩn §20, flip lên khi gần
      đáy; Enter/Tab/↑↓/Esc qua keymap Prec.highest (lib/suggest.ts)
- [x] M18.8 Math render KaTeX lazy-load (inline `$..$` + `$$..$$` 1 dòng); code block
      syntax highlight (@codemirror/language-data); GFM base (strikethrough/table/tasklist);
      checkbox style Obsidian (accent bg, radius 4px, size --font-text-size)
- [x] M18.9 Line spacing khớp app.css thật: `.HyperMD-header { padding-top: var(--p-spacing) }`,
      inline-title margin-bottom 0.5em, scroller line-height var(--line-height-normal)
- [x] M18.10 Đợt sửa theo 11 lỗi người dùng báo (đối chiếu side-by-side với app):
      (1) HighlightStyle riêng (lib/highlight.ts) màu token theo palette Obsidian — hết màu đỏ
      escape/bracket lạ từ defaultHighlightStyle; (2) Embed thật: `![[note]]` transclusion render
      qua api.resolve + renderMarkdown (NoteEmbedWidget, depth ≤3), ảnh/file thiếu → box
      "could not be found"; (3) indent guide dọc cho list lồng (cm-indent mỗi đơn vị tab/4-space);
      (4) blockquote lồng `> >` render nhiều thanh (data-quote-depth + layered gradient);
      (5) checkbox/bullet hoạt động TRONG callout/quote (xử lý body sau marker);
      (6) callout fold +/-: StateField (lưu toggle, trạng thái = default XOR toggle → bền với
      async load), chevron click, `-` gập mặc định; (7) code block màu đúng + nhãn ngôn ngữ
      góc phải (data-lang); (8) display math `$$` fix thứ tự escape-pass (chạy cuối, không
      chiếm range); (9) HR hết margin thừa; (10) dòng inline-HTML (`<u>…`) render như HTML,
      mermaid render thật (lazy mermaid.js, StateField block widget); (11) block comment `%%`
      nhiều dòng xám toàn khối
- [x] M18.12 Đợt sửa 3 (4 lỗi editor + Reading parity): (1) bảng trong HTML embed cùng metrics
      với reading table; (2) inline footnote `^[...]` superscript; (3) fenced code có padding
      trong nền (16px), indented code bỏ nền + có indent guide như app; (4) embed note thêm
      `markdown-embed-title` (tên file) + fix khoảng trắng thừa (reset `white-space: normal`
      trong widget — pre-wrap của cm-content biến \n giữa các block HTML thành dòng trống);
      (5) Reading mode đồng bộ Live: task custom state `[/] [-] [>]`… thành checkbox
      (remark plugin `remarkObsidianTasks`, data-task, chỉ gạch x/X), li bỏ bullet,
      Properties hiện list value dạng pill (tags/aliases)
- [x] M18.13 Reading mode đồng bộ hoàn toàn với Live (theo phản hồi "Reading khác Live"):
      tách lib/callouts.ts dùng chung; pipeline remark thêm: remark-breaks (newline = <br>, §7),
      ==highlight== → <mark>, %%comment%% inline + block bị drop, block id ẩn, tag pill cùng
      charset editor, math $/$$ → span[data-tex] render KaTeX post-sanitize, mermaid render
      sau sanitize, callout đúng DOM §20 (icon + title-inner + content, màu theo
      data-callout→slot CSS, fold +/- click toggle, `-` gập sẵn), wikilink hiển thị
      `Note > Head` (luật reading §7), ảnh size param. Sửa bug sanitize: defaultSchema ràng
      buộc a.className (chỉ cho footnote class) làm mất class internal-link/tag — filter bỏ
      entry mặc định; thêm mark/u vào tagNames
- [x] M18.14 Reading mode = CHÍNH Live Preview editor set readonly (theo yêu cầu người dùng,
      thay kiến trúc 2 pipeline): Workspace bỏ <Preview/> cho mode reading, Editor thêm
      compartment `EditorView.editable(false)` + `EditorState.readOnly` + StateField
      `livePreviewReadonly` tắt mọi reveal-syntax-theo-caret (touches/lineActive/htmlBlock/
      mermaid/calloutFold); CSS `.is-reading-mode` ẩn affordance edit (table handles, property
      add/del, contenteditable) — checkbox và link vẫn bấm được như Obsidian. Hai chế độ giờ
      đồng nhất theo cấu trúc, không thể lệch. (Pipeline remark của Preview vẫn dùng cho
      split-pane source + public share.)
- [ ] M18.11 Tương lai: MathJax thay KaTeX (glyph parity tuyệt đối), heading/block mode
      suggester (`#`/`#^`), `$$` block nhiều dòng, click tag → search, fold heading/indent,
      chevron fold đặt sau title (hiện đặt trước)

---

## Phase 19 — Mobile / responsive UI (FR-11, theo yêu cầu người dùng)
- [x] M19.1 Hook `useIsMobile` (matchMedia 768px) + state cục bộ `mobileDrawer` ('left'|'right'|null)
      trong store (KHÔNG persist, không broadcast) → drawer điện thoại không đụng `uistate` sync desktop
- [x] M19.2 CSS `@media (max-width: 768px)`: `.app` 1 cột (workspace full-width); ribbon + sidebar trái
      thành drawer overlay trượt (translateX) + right sidebar drawer phải; backdrop mờ; touch targets ≥44px
- [x] M19.3 App shell: render sidebars luôn trên mobile (drawer), thêm backdrop đóng drawer; auto-đóng
      drawer khi mở note; hamburger (☰) + nút panel-right trên tab-bar mở drawer thay vì toggle width;
      ẩn crumbs + nút split trên view-header mobile (chống tràn)
- [x] M19.4 Edge-swipe: vuốt từ mép trái mở drawer trái, mép phải mở drawer phải, vuốt ngược để đóng
- [x] M19.5 Format toolbar (component `FormatToolbar`, dùng chung): bold/italic/heading/list/checklist/
      quote/link/internal-link/code/tag/indent/outdent/undo/redo, thao tác lên editor active qua
      `lib/activeEditor`; chỉ hiện khi soạn (Live/Source) note .md. Mobile = fixed neo trên bàn phím qua
      visualViewport; **Desktop = thanh in-flow dưới view-header** (theo yêu cầu người dùng)
- [x] M19.6 Viewport `viewport-fit=cover` + `interactive-widget=resizes-content` + safe-area insets;
      verify trên Chrome device emulation 390×844
- [x] M19.7 Mobile parity vòng 2 (theo phản hồi người dùng): (a) menu "…" của note (ContextMenu) bị
      cắt → clamp vị trí trong viewport (top/left ≥8px, ước lượng cao chặn theo `innerHeight`) +
      `max-height: 100dvh` cuộn được, rows to hơn cho cảm ứng; (b) khoá pan ngang nội dung note
      (`overflow-x: hidden` trên `.cm-host`/`.markdown-preview`, chữ wrap `overflow-wrap: anywhere`,
      ảnh/code/bảng tự co/cuộn trong); (c) modal Settings + Version history full-screen trên mobile
      (`position: fixed; inset:0`), settings-nav thành strip cuộn ngang, `.setting-row` stack dọc,
      input full-width, version-history list xếp trên preview; share dialog full-width

## Phase 20 — Graph node search & jump (theo yêu cầu người dùng, PRD 0.5)
- [x] M20.1 Ô "Find node…" nổi trên Graph view: gõ keywords → danh sách node khả dĩ (match
      label/path mọi từ, rank tag trước hết > prefix > label > path + degree, top 50); click hoặc Enter (kết quả
      đầu) → camera bay (pan+zoom lerp 15%/frame, zoom tối thiểu 2×) tới node + highlight kiểu
      hover (accent + dim phần không liên kết) tới khi di chuột; Esc đóng; wheel/drag hủy fly

---

## Phase 21 — Pane ⋯ menu parity Obsidian (theo yêu cầu người dùng, PRD 0.6)
- [x] M21.1 Menu ⋯ dựng lại theo cấu trúc Obsidian Desktop: nhóm Backlinks in document →
      Split/Open in new window → Rename/Move/Make a copy/Bookmark/Add file property/Export to PDF →
      Find → Copy path/Version history/Open linked view → Reveal in navigation/Share → tabs → Delete
- [x] M21.2 Find/Replace trong note: tích hợp `@codemirror/search` (search panel top, ⌘F/⌘⇧F/⌘G);
      item "Find…" gọi `openSearchPanel` qua `editorFind()` (activeEditor handle)
- [x] M21.3 Reveal file in navigation: `store.revealInTree` mở rộng folder tổ tiên + mở panel Files,
      FileTree nghe event `wo-reveal-file` → scrollIntoView + flash highlight 1.2s (data-path lookup)
- [x] M21.4 Add file property: KHÔNG dùng prompt — `triggerAddProperty(view)` kích hoạt đúng nút
      "+ Add property" của Properties widget (focus ô key + mở dropdown gợi ý key như Obsidian); tạo
      block `---` rỗng nếu note chưa có frontmatter rồi poll tới khi widget mount; menu chuyển Live trước.
      Fix kèm trong widget: (a) dropdown giá trị list/tags bị treo sau khi chọn (dd mount trên theme
      wrapper, không bị widget rebuild gỡ → `choose()` luôn `cleanup()` trước `mutate()`); (b) menu
      Property type/Copy/Remove giật giật khi left-click icon (mở bằng `mousedown` rồi `click` kế tiếp
      đóng ngay) → đổi sang `click` (openPropMenu đã `stopPropagation`)
- [x] M21.5 Export to PDF: chuyển Reading view rồi `window.print()`; CSS `@media print` ẩn ribbon/
      sidebar/tab/header/toolbar/status, chỉ in nội dung note (màu đen nền trắng, `@page` margin 16mm)
- [x] M21.6 Open version history (FR-4): server `git.log(path)` + `git.showFile(hash, path)` →
      routes `GET /api/git/log|/show`; modal `VersionHistory.tsx` liệt kê commit chạm file, preview
      nội dung version, "Restore this version" ghi đè + reload; rỗng khi chưa bật Git Sync
- [x] M21.7 Open in new window: `window.open(pathToUrl(path))` mở deep-link `/note/<path>` ở tab mới;
      Open linked view submenu (Backlinks/Outgoing links/Outline → `setRightPanel`)

---

## Phase 22 — Folder picker "Move file to…" + context menu Bookmarks/Recent (theo yêu cầu người dùng)
- [x] M22.1 Modal folder-picker kiểu Obsidian suggester (`FolderPicker.tsx`): gõ lọc folder, ↑↓
      điều hướng, ↵ move vào folder chọn, ⇧↵ tạo folder mới theo tên gõ rồi move, esc đóng; footer
      gợi ý phím. Driven bởi `store.movePath`/`setMovePath`. Thay `prompt()` cũ ở menu ⋯ (Workspace)
      và menu chuột phải file tree (FileTree). Lọc bỏ folder hiện tại + chính nó/con khi move folder.
- [x] M22.2 Context menu chuột phải cho panel Bookmarks & Recent (`BookmarksPanel.tsx`):
      Open/Open to right/Reveal in navigation/Move file to…/Bookmark↔Remove bookmark/Copy path;
      mục Recent thêm "Remove from recent" (`store.removeRecent`). Trước đây right-click rơi vào
      menu native của trình duyệt vì panel chưa có `onContextMenu`.
- [x] M22.3 Kéo-thả hàng Bookmark/Recent vào folder ở file tree để move (dùng chung payload
      `text/wo-path` mà FileTree đã đọc) + nút hành động hiện khi hover trên mỗi hàng (📁 Move file
      to… và ✕ Remove bookmark / Remove from recent).

## Phase 23 — Render HTML trong ```html code block (theo yêu cầu người dùng)
- [x] M23.1 Nút "Render HTML" trên mỗi block ` ```html ` — `htmlPreviewField` (StateField block
      widget trong `livePreview.ts`, đăng ký ở `Editor.tsx`). Vì Reading/Live đều là CodeMirror
      (M18.14), nút phải nằm trong editor chứ không phải `Preview.tsx`. Widget đặt NGAY TRÊN dòng
      mở fence (`side: -1`) — block HTML có thể khổng lồ (cả trang lưu ~296KB), nếu đặt sau block
      thì nút lọt ngoài viewport (CodeMirror ảo hoá DOM) → không bấm được. Click toggle hiện/ẩn
      `<iframe sandbox="allow-scripts allow-popups allow-forms allow-modals">` (KHÔNG same-origin →
      script trang lưu chạy nhưng cô lập khỏi vault/cookie/localStorage app), source vẫn hiển thị
      bên dưới. CSS `.cm-html-preview` + iframe 70vh resize dọc. Cùng nút thêm vào `Preview.tsx`
      (`setupHtmlPreview`, bọc `.html-block`) cho trang public `/share`. Verify thực tế qua CDP:
      iframe render đúng trang ChatGPT đã lưu. Typecheck + build sạch.
- [x] M23.2 (theo phản hồi): khi render thì (a) ẩn luôn code block, (b) iframe full-width pane.
      Thêm state `htmlRenderedState` + effect `toggleHtmlRender` (giống callout fold) để biết block
      nào đang render → rendered thì `Decoration.replace` cả block (ẩn code + chèn iframe), collapsed
      thì chỉ chèn nút phía trên (code vẫn hiện). Full-width: content căn giữa cột `--file-line-width`
      700px nên `.is-rendered` dùng `left:50% + translateX(-50%)` + width = `view.scrollDOM.clientWidth`
      (JS, sync on resize) để trải hết bề rộng scroller. Verify CDP: iframe 992px khớp pane, code ẩn,
      toggle 2 chiều OK.

## Phase 24 — Copy/Cut/Paste trong context menu file tree (FR-1, theo yêu cầu người dùng)
- [x] M24.1 Clipboard state ở store: `clipboard: {path, mode:'copy'|'cut'} | null` + `setClipboard`
      (session-local, KHÔNG nằm trong `PERSIST_KEYS` nên không lưu server/broadcast). Menu chuột phải
      file thêm Copy/Cut, folder thêm Copy/Cut; mục Paste chỉ render khi clipboard có dữ liệu. Row bị
      Cut làm mờ (`opacity .5`).
- [x] M24.2 `doPaste` (FileTree): đích = folder click hoặc thư mục cha của file. Cut → `api.rename`
      (move file/folder; dán đúng chỗ cũ = no-op; chặn dán folder vào chính nó/thư mục con; xoá clipboard
      sau khi dán). Copy → `api.copy` đệ quy, `uniqueChildName` né trùng tên (`… copy`/`… copy N`), giữ
      clipboard để dán nhiều lần.
- [x] M24.3 Server: `vault.copy(from,to)` dùng `fs.cp` recursive (file + folder), trả danh sách file
      tạo ra để reindex; throw nếu đích tồn tại. Route `POST /api/files/copy` upsert search + link graph
      cho các `.md` mới rồi schedule auto-commit. Client `api.copy`. Typecheck server + web sạch.
- [x] M24.4 (theo phản hồi): right-click vùng trống file tree giờ ra context menu của app (trước rơi vào
      menu native trình duyệt). `onRootContext` trên div FileTree (`minHeight:100%` phủ hết `.sidebar-body`):
      New note / New folder (vault root) + Paste (chỉ khi có clipboard) → `pasteToRoot` dán vào vault root
      (Cut = `rename` về root, Copy = `api.copy` né trùng tên). Áp cả nhánh "Vault is empty.".

## Phase 25 — Canvas (FR-12, PRD 1.0, theo yêu cầu người dùng)
- [x] M25.1 `web/src/lib/canvas.ts`: types JSON Canvas (CanvasNode text/file/link/group, CanvasEdge),
      parse/serialize an toàn (`{nodes:[],edges:[]}` mặc định khi rỗng/hỏng), helpers id (genId),
      preset colors `1..6`→hex, hình học edge (anchor theo side + Bézier path), hit-test bbox.
- [x] M25.2 `web/src/components/CanvasView.tsx`: view tự quản (như GraphView) đọc store `content`,
      parse, render. Pan/zoom (wheel zoom tâm con trỏ, kéo nền pan, space+drag), lưới chấm nền. Nodes
      tuyệt đối trong container transform; SVG layer cho edges (dưới nodes). Toolbar zoom in/out/fit/100%.
- [x] M25.3 Node interactions: double-click nền → text node + edit; drag move; 8 resize handles;
      double-click text node → textarea edit (Esc/blur thoát); file node render embed (note=Preview,
      ảnh=`<img src=rawUrl>`); link node = `<a>` card; đổi màu palette; xóa Delete/Backspace.
- [x] M25.4 Edge interactions: hover hiện 4 chấm cạnh; kéo chấm→node khác tạo edge (mũi tên đầu `to`);
      double-click edge thêm/sửa label; chọn edge đổi màu/xóa. Select: click, marquee, Shift+click,
      di chuyển/xóa nhóm; context toolbar nổi (màu, xóa).
- [x] M25.5 Autosave debounce ~900ms qua `setContent`+`save` (mark dirty → ghi `.canvas`). Wire vào
      `Workspace.tsx` (render CanvasView khi path `.canvas`, không phải folder/graph). CSS `.canvas-*`.
- [x] M25.6 Tạo canvas mới: store `newCanvas(dir)` (Untitled.canvas né trùng, body `{"nodes":[],"edges":[]}`);
      "New canvas" vào context menu FileTree (file/folder/root) + command palette. Typecheck web sạch.
- [x] M25.7 **Marquee select (Shift+kéo) + alignment snap (parity Obsidian, reverse-engineer asar):** kéo trái
      trên nền = **pan** (giữ theo ý người dùng — bỏ thử nghiệm marquee-mặc-định), **Shift+kéo = marquee chọn**;
      pan cũng qua Space/giữa/phải-kéo, touch 1-ngón pan. Kéo node: snap cạnh/tâm vào các node khác (`snapMove`
      trong canvas.ts, port `getSnapping/O3/P3`,
      điểm snap = 4 góc + tâm, dist = `ceil(15/scale)`), vẽ **guide line** (`.canvas-snaps`); Alt (⌃ trên mac) tắt
      snap; Shift khi kéo = khoá trục. Verify CDP: marquee chọn 5 node, guide hiện khi căn rồi mất khi thả.
- [x] M25.8 **Phím tắt format trong text card** (mirror `obsidianKeymap`): ⌘B/I/K(add link)/L(task)/`⌘/`(comment)
      trên textarea; `toggleWrap` bật/tắt marker. **Text alignment**: `TextNode.textAlign` (left/center/right) —
      nút trong selection menu (khi chọn text node) + submenu "Align" trong menu chuột phải; áp CSS cho cả textarea
      lẫn body render. (Mở rộng ngoài JSON Canvas spec — Obsidian thật bỏ qua field này.)
- [x] M25.9 **Fix UX theo phản hồi:** (1) mũi tên edge to hơn (marker 14×14, refX 11). (2) menu chuột phải card
      mở **đúng tại con trỏ** + `position:fixed` + đo kích thước rồi dịch vào trong màn hình (không tràn).

## Phase 26 — Ảnh: resize + zoom lightbox (FR-2, PRD 1.2, theo yêu cầu người dùng)
- [x] M26.1 `web/src/lib/imageLightbox.ts`: lightbox toàn màn hình singleton (gắn `document.body`).
      Wheel zoom theo con trỏ + pinch 2-ngón theo tâm (transform-origin 0 0, công thức giữ điểm cố định),
      kéo chuột/1-ngón pan, double-click reset (fit ≤ natural), Esc/click nền/nút × để đóng; listener pan
      gắn theo từng lần kéo nên không rò.
- [x] M26.2 Live Preview `ImageWidget` (livePreview.ts): 2 handle cạnh trái/phải hiện khi hover, kéo đổi
      rộng (clamp 40..contentDOM width, giữ tỉ lệ). `writeImageWidth()` recover vị trí qua `posAtDOM`, tìm
      lại token embed phủ vị trí đó và ghi size param: `![[img|W]]` (wikilink) / `![alt|W](url)` (markdown) —
      thay segment số cuối nếu có, không thì append. Click ảnh (không kéo) → `openLightbox`.
- [x] M26.3 Size param cho ảnh markdown `![](…)`: alt mang `|W`/`|WxH` → width/height ở **cả** Live
      (livePreview.ts imgRe) lẫn Reading (markdown.ts) — trước chỉ wikilink `![[…]]` mới có size.
- [x] M26.4 Reading view (Preview.tsx) click `<img>` → `openLightbox(currentSrc, alt)`; CSS handle resize
      (`.cm-image-resize`) + `.image-lightbox*` + cursor `zoom-in`. Typecheck sạch.

## Phase 27 — Desktop app (Electron, multi-platform) — FR-13, PRD 1.5 (theo yêu cầu người dùng)
- [x] M27.1 Workspace `desktop/` (Electron shell). `src/main.ts`: single-instance lock; chọn vault lần đầu
      (dialog, default `~/Documents/WebObsidianVault`); `DATA_DIR`/config/logs trong `userData`; **spawn server
      hiện có như tiến trình con** qua `ELECTRON_RUN_AS_NODE` bind `127.0.0.1` + cổng trống ngẫu nhiên; chờ
      `/healthz`; `BrowserWindow` load `http://127.0.0.1:<port>`; menu File (Switch Vault / Open Vault·Data·Logs),
      Edit/View/Window/Help; mở external link ra browser hệ thống; kill server khi quit. `src/preload.ts` tối giản.
- [x] M27.2 Auto-login liền mạch: sinh mật khẩu ngẫu nhiên/máy (lưu `userData`), truyền `WEBOBSIDIAN_PASSWORD`
      (override); login qua Electron `net`, lấy JWT từ `Set-Cookie`, đổi pass mặc định→secret bằng Bearer để
      tắt `mustChangePassword`, rồi **seed cookie JWT vào `session.defaultSession`** → cửa sổ vào thẳng app, không
      hỏi password. Verify: data dir fresh → `login` trả `mustChangePassword:false`, `userPasswordHash` đã set.
- [x] M27.3 Build pipeline `scripts/build.mjs`: esbuild bundle `desktop/src` (main+preload, external `electron`)
      → `dist/`; esbuild bundle **server đã compile** (`server/dist/index.js`) thành 1 file ESM
      `.gen/server/dist/index.mjs` (external `fsevents`, banner `createRequire`); copy `server/public` →
      `.gen/server/public`. Bundle server smoke-test chạy được (healthz/login OK).
- [x] M27.4 electron-builder config (trong `desktop/package.json`): `extraResources` map `.gen/server`→
      `resources/server`; targets macOS `dmg`+`zip` (arm64/x64), Windows `nsis`+`portable` (x64/arm64/ia32),
      Linux `AppImage`+`deb` (x64/arm64); icon từ `assets/logo.png`→`buildResources/icon.png` (1024²);
      `electronVersion` pin 33.4.11 (workspace hoist). Verify: `electron-builder --dir` đóng gói `WebObsidian.app`,
      chạy bản packaged → server boot từ `resources/server/dist/index.mjs`, healthz/login OK.
- [x] M27.5 CI: `.github/workflows/release.yml` trigger tag `v*` (+ manual), matrix macOS/Windows/Ubuntu, mỗi
      runner `npm ci` → `npm run build` → `npm --workspace desktop run dist:publish` (electron-builder publish
      GitHub Release draft, `GH_TOKEN`, `CSC_IDENTITY_AUTO_DISCOVERY=false`). `ci.yml` thêm typecheck + build
      bundle desktop. Root scripts `desktop`/`desktop:dist`/`desktop:publish`; `.gitignore` thêm `desktop/.gen`,
      `desktop/release`.

## Phase 28 — Nhúng vào Bookmark Hub + SSO (FR-3, PRD 1.6, theo yêu cầu người dùng)
- [x] M28.1 `server/src/services/hubsso.ts`: parse/chuẩn hoá origin Hub, verify ticket (Origin kiểm ở route;
      chữ ký → mục đích → hạn/TTL ≤ 120 s → issuer → audience → nonce, nonce trong RAM tới khi hết hạn),
      `safeReturnPath`, fingerprint key; `signHubTicket` cho test.
- [x] M28.2 Routes `/auth/hub/sso|check|logout` (`server/src/routes/hub.ts`); phiên `amr:'hub'` TTL riêng,
      tự mất hiệu lực khi tắt/đổi Hub/xoay secret (`services/auth.ts`); `/auth/status` + `/auth/me` báo trạng thái Hub.
- [x] M28.3 Helmet tách ra `middleware/headers.ts`: `frame-ancestors <hub>` + bỏ X-Frame-Options khi có Hub,
      giữ nguyên `'none'` khi không.
- [x] M28.4 SPA: `web/src/lib/hub.ts` — trong iframe hết phiên ⇒ quay lại qua Hub (guard 60 s); Login có nút
      "Sign in with Bookmark Hub"; Settings giải thích đăng xuất qua khoá Hub.
- [x] M28.5 Tài liệu + mẫu nginx (`docs/HUB_EMBED.md`, `docs/nginx/webobsidian-hub-embed.conf`), `.env.example`,
      `docker-compose.yml`. Test: `server/test/hub-sso.test.ts` (17), `web/test/hub-reentry.test.ts` (3);
      e2e cục bộ Hub + nginx (satisfy any + auth_request) + Playwright 32/32.

## Phase 29 — Trải nghiệm nhúng trong Bookmark Hub (PRD 1.7, theo yêu cầu người dùng)
- [x] M29.1 `ui.theme = 'system'` (mặc định): `usePrefersDark` + Ribbon chỉ đổi tạm cho lần xem này; index.html
      khai báo `color-scheme: light dark` để không loé trắng ở chế độ tối trước khi app tải.
- [x] M29.2 `EmptyWorkspace.tsx`: note gần đây (lọc note đã xoá/đổi tên), nút mở note chủ ở gốc vault,
      điện thoại có nút mở danh sách file; gợi ý phím ⌘O/⌘P chỉ trên máy tính.
- [x] M29.3 `web/src/lib/i18n.ts` (`t()`/`translate()`, khoá = chuỗi tiếng Anh) + test `web/test/i18n.test.ts`.
- [x] M29.4 Reading view: link http(s)/mailto mở tab mới (trước đây điều hướng chính khung, trong Hub là mất app).
- [~] M29.5 Dịch dần giao diện: đã xong Ribbon, tiêu đề sidebar + menu sắp xếp, file tree + menu ngữ cảnh, thanh tab +
      menu ⋯, thanh trạng thái, sidebar phải (backlinks/outgoing/outline/tags), command palette, panel tìm kiếm,
      Settings (mọi mục), dialog share/version/trash, format toolbar (title + aria-label). Câu có thẻ `<b>`/`<code>`
      dùng `tSlots()`/`fillSlots()` (chỗ trống `{name}` nhận phần tử React). Mục Account trước viết tiếng Việt, nay
      khoá tiếng Anh như các màn khác. Còn: Graph/Canvas.
- [x] M29.6 Gợi ý phím tắt theo bàn phím: `keyLabels()` trong `t()` — máy Apple giữ ⌘/⇧, còn lại hiện Ctrl+/Shift+
      (App.tsx vốn nhận cả metaKey lẫn ctrlKey). Status bar chỉ hiện mục git khi đồng bộ git của WebObsidian bật
      (`git.enabled`); tắt thì không còn dòng 「未开启同步」 gây hiểu lầm (vault có thể được sao lưu bằng cách khác).
- [x] M29.7 Lịch sử trình duyệt khi nhúng: trong frame của Hub, `urlsync` chỉ `replaceState` (không `pushState`) — Hub
      quản lý nút Back của cả trang (Back ở tab khác của Hub → về thư viện rồi mới rời Hub). Entry do frame đẩy vào sẽ
      nằm sau entry của Hub: sau khi chuyển sang tab khác, Back chỉ lật note trong một frame đang bị ẩn. Hai nút ← → ở
      đầu note vẫn đi lại giữa các note; mở riêng (không nhúng) vẫn `pushState` như cũ.
- [x] M29.8 Sáng/tối theo Hub khi nhúng: Hub có theme riêng (mặc định tối) còn `system` ở đây theo thiết bị ⇒ thiết bị
      sáng thì Hub tối chứa note trắng. `color-scheme` của phần tử iframe **không** đi vào `prefers-color-scheme` của
      trang khác origin (đã thử trên Chrome), nên Hub tự báo: `/vault/open?theme=` gắn `#hub_theme=` vào địa chỉ form,
      trình duyệt giữ fragment qua redirect 303 của `/auth/hub/sso`; `web/src/lib/hubTheme.ts` đọc rồi xoá khỏi địa chỉ,
      giữ trong sessionStorage của tab; Hub đổi theme ⇒ message `{source:'hub',type:'theme'}` (chỉ nhận từ parent, đúng
      origin Hub). Chỉ thay cho `system`; chọn tối/sáng cố định vẫn thắng. Test `web/test/hub-theme.test.ts`.
- [x] M29.9 Hub mở note ngay trong frame đã đăng nhập: trước đây mỗi lần (link note trong trả lời AI chat, tìm kiếm của
      Hub, 「查看」 sau khi lưu inbox) Hub tạo frame mới qua `/vault/open` ⇒ đăng nhập lại 1–2 s. `web/src/lib/hubNote.ts`:
      sau khi khôi phục workspace, gửi `{source:'webobsidian',type:'ready'}` cho parent (đúng origin Hub); nhận
      `{source:'hub',type:'open-note',id,path}` (chỉ từ parent, đúng origin; path kiểm như Hub: không tuyệt đối, `\`,
      đoạn rỗng, `..`/đoạn bắt đầu bằng `.`, ký tự điều khiển) ⇒ `openFile`, trả `{type:'open-note',id,ok}`. Không trả
      lời / `ok:false` ⇒ Hub quay lại frame mới như cũ. Kiểm origin dùng chung `fromHub()` trong `hub.ts`.
      Test `web/test/hub-note.test.ts`.
- [x] M29.10 Thanh định dạng trên điện thoại khi nhúng: `FormatToolbar` dựa vào visual viewport để nằm trên bàn phím,
      nhưng trong frame bàn phím chỉ thu nhỏ visual viewport của trang trên cùng (Hub), không phải của frame ⇒ thanh
      bị bàn phím che. Hub đo phần frame bị che (`đáy frame − (vv.offsetTop + vv.height)`, bỏ qua khi pinch-zoom) và gửi
      `{source:'hub',type:'keyboard',covered}`; `web/src/lib/hubKeyboard.ts` (`useHubKeyboard`, chỉ nhận từ parent đúng
      origin Hub, kẹp 0–4000) ⇒ thanh lấy giá trị lớn hơn. Test `web/test/hub-keyboard.test.ts`.

### Nhật ký tiến độ
- 2026-12-25 (Phase 47): Docker Image CI gắn nhãn commit (`org.opencontainers.image.revision`) cho image để kiểm tra phiên bản đang chạy; không đổi mã ứng dụng.
- 2026-12-23 (Phase 44, 上线后复查): M44.5 已上线并核对；标签栏左右按钮与标签文字中线对齐（桌面 / 折叠屏 23px、手机 25px 完全重合）；设置保存成功但刷新失败时，切换分类不再显示旧值。类型检查、web 110/110 与 server 单测通过，样例库副本浏览器实测通过。
- 2026-12-23 (Phase 44, 审阅修复第 1 轮): 已勾选复选框恢复靛蓝底白勾；模式按钮/命令面板输入框/搜索折叠按钮焦点描边可见且不被裁剪；设置弹窗去掉容器黑框并循环 Tab 焦点；触屏与窄屏关闭片头/跃迁/淡入；保存后刷新失败保留表单、提示与 Git 日志；登录错误图标对齐；文件树焦点移动只重渲染相关行。类型检查与 129/129 单测、样例库副本浏览器复测通过。
- 2026-12-23 (Phase 44): Starcore Light v1 浅色企业界面升级（PRD 2.12 / FR-24），统一 `.halo-theme.theme-light` 令牌与工作区/文件树/标签栏/分屏活动窗格/预览/搜索/设置/日光星图样式，收敛浅色电影层并补齐单停靠点键盘漫游与状态图标配对。类型检查与 128/128 单测、6 视口 15 项浏览器验证通过；M44.5 留由协作台统一发布。
- 2026-12-20 (Phase 39): bỏ 「关系图」 Pixi (tab graph chỉ còn 星图; gỡ `pixi.js`, `d3-force`, `graphMode`/`graphSettings`), thêm lõi sao tĩnh cho vùng ghi chú, đường sáng header, chấm status bar và launcher trống (PRD 2.7 / FR-19). Chi tiết ở Phase 39.
- 2026-10-07 (Phase 35): 星图 — sứa đổi thành hành tinh thủ tục được sao chiếu sáng (vành, mặt trăng), tia sáng toả từ lõi, chú giải, đo từ xa FPS, tạm dừng/đặt lại, Ctrl/⌘K, danh sách note nổi, thẻ note hiển thị toàn văn. Typecheck sạch, test web 44/44 (mới: galaxy-planets), Playwright 56/56 + 51/51 + 12/12.
- 2026-10-07 (Phase 34): 星图 vẽ lại — lõi sao (plasma, đĩa bồi tụ trước/sau, thấu kính, tia, phản lực, sóng nhịp tim), sứa phát quang (chuông co bóp, xúc tu sóng, đèn viền), ống năng lượng có xung, sợi nhánh mọc dần; bố cục nhánh bám sát panel trên màn rộng. Typecheck sạch, test web pass, Playwright 56/56 + 51/51.
- 2026-10-06 (Phase 31): tab graph thêm chế độ 星图 (Canvas 2D tự viết: lõi lưới, sứa theo thư mục gốc, cung hạt sáng, danh sách + sợi quạt, thẻ chi tiết; điện thoại dùng chip hai bên + bottom sheet). 关系图 giữ nguyên. Typecheck sạch, test web 32/32, build web OK, Playwright 56/56 trên vault thật (desktop/mid/phone/reduced-motion, chặn mọi request ghi).
- 2026-10-05 (Phase 30, M30.5): lớp sci-fi cho graph (sao, xung sáng, vòng HUD, khung ngắm) + viền neon theme Halo. Typecheck sạch, test web 25/25, Playwright 56/56 (desktop/mobile × dark/light × reduced/normal).
- 2026-10-01 (Phase 29, M29.5 + M29.9): dịch Settings/dialog/format toolbar; Hub mở note ngay trong frame (không đăng
  nhập lại). Typecheck sạch, test web 17/17, test server 24/24, build web OK.
- 2026-10-01 (Phase 29, M29.10): thanh định dạng trên điện thoại nằm trên bàn phím cả khi nhúng trong Hub. Typecheck
  sạch, test web 19/19.
- 2026-09-27 (Phase 29, M29.8): trong frame của Hub, `system` theo sáng/tối của Hub (địa chỉ `#hub_theme=` + message).
  Typecheck sạch, test web 13/13.
- 2026-09-27 (Phase 29, M29.7): trong frame của Hub, đổi note chỉ thay địa chỉ (test `urlsync-framed`); Hub cũng thôi
  để lại entry của trang trung gian `/vault/open` (form đăng nhập được gửi vào frame còn trống). Typecheck sạch, test web 8/8.
- 2026-09-27 (Phase 29, M29.6): phím tắt hiện Ctrl+ trên Windows/Android (người dùng chính dùng Chrome Windows),
  status bar ẩn mục git khi git sync tắt (`.status-bar:empty` ẩn luôn khung rỗng). Typecheck sạch, test web 7/7.
- 2026-09-27 (Phase 29, M29.5 đợt 1): dịch ~120 chuỗi giao diện thường dùng (ribbon, sidebar, file tree, thanh tab,
  status bar, sidebar phải). Typecheck sạch, test web 6/6, build + chụp Playwright zh-CN tối: menu ngữ cảnh/nút chế độ/status
  bar hiện tiếng Trung.
- 2026-09-27 (Phase 29, M29.5 đợt 2): dịch command palette (15 lệnh, placeholder, thông báo reindex) và panel tìm
  kiếm (placeholder, tuỳ chọn, số kết quả, sắp xếp), khung Properties của note. Typecheck sạch, test web 6/6.
- 2026-09-27 (Phase 29): Theme theo hệ thống, workspace trống có note gần đây/note chủ, lớp dịch tối thiểu,
  link ngoài ở Reading view mở tab mới. Kiểm chứng: typecheck web+server sạch; test web 6/6, server 24/24;
  build web cục bộ + server tạm (vault mẫu) chụp Playwright tối/zh-CN trên máy tính và điện thoại: launcher hiện
  「最近打开」, bỏ note đã xoá, bấm là mở note.
- 2026-09-22 (Phase 28 — nhúng vào Bookmark Hub + SSO): Hub (AceDylan/AICheckIn) thêm tab 笔记 nhúng WebObsidian.
  Ticket không bao giờ vào URL: trang `/vault/open` của Hub POST ticket (form ẩn, tự submit) tới `/auth/hub/sso`.
  Phát hiện khi e2e: Hub gửi `Referrer-Policy: no-referrer` ⇒ trình duyệt đặt `Origin: null` cho form POST
  cross-origin ⇒ trang `/vault/open` và fetch logout của Hub dùng `strict-origin`. nginx: `satisfy any` +
  `auth_request /auth/hub/check` giữ nguyên Basic Auth cho truy cập trực tiếp; fetch không có credential nhận
  401 không kèm `WWW-Authenticate` (không bật hộp thoại login trong iframe). Verify: typecheck sạch, server
  test 27/27, web test 4/4, e2e 32/32. Không build image cục bộ; deploy theo CLAUDE.md (Actions → pull).
- 2026-06-27 (security fix — leo thang quyền qua token share): `verifyToken()` (server/src/services/auth.ts)
  chỉ kiểm tra chữ ký nên **mọi** token ký bằng `auth.jwtSecret` đều được chấp nhận như phiên owner. Endpoint
  public `POST /public/shares/:id/unlock` ký unlock-cookie bằng cùng secret → người được chia sẻ (có mật khẩu
  share) có thể replay JWT đó làm Bearer token và đọc/ghi toàn vault, `/api/settings`, `/api/keys`, WS stream.
  **Sửa:** (1) `verifyToken()` bắt buộc `sub === 'owner'` và ghim `algorithms: ['HS256']` (chặn cả alg=none).
  (2) `issueToken()` ghim HS256. (3) Defense-in-depth: unlock token nay mang `sub: 'share'`, và `isUnlocked()`
  (shares.ts) xác minh `sub === 'share'` + đúng `share.id`, ghim HS256. Đã xác minh: owner=accept, share=reject,
  alg=none=reject. Typecheck sạch. Báo cáo riêng tư từ enduser theo SECURITY.md (v0.1.0, commit 8c5c283).
  **Kèm 2 hardening mức thấp từ cùng báo cáo:** (a) `rendercanvas.ts` — geometry node (`x/y/width/height`) và
  `textAlign` lấy từ JSON `.canvas` bị nội suy thẳng vào `style="…"` không escape/ép kiểu → `.canvas` độc hại
  (import/tải về rồi share) có thể thoát attribute & chèn HTML. Sửa: ép geometry về số hữu hạn (`num()`) ngay khi
  parse nodes (an toàn cho cả `style`, `bbox`, phép cộng `shifted`), whitelist `textAlign` ∈ {left,center,right}.
  Đã test: payload `<script>`/`onerror` bị vô hiệu. (b) `settings.ts#sanitizeVault` — `allowedRoots` nay lọc chỉ
  string không rỗng và `path.resolve` về tuyệt đối, tránh persist phần tử rác làm crash `path.*`. **Hoãn (item 1):**
  default-password (`123456`) login qua API là thiết kế có chủ đích ("dùng được ngay", auth.ts §10-11) — không sửa
  lặng lẽ; nếu siết cần cập nhật PRD trước. Prod hiện đã đặt pass tùy chỉnh nên không bị phơi nhiễm.
- 2026-06-24 (security fix F-03 — bypass rate-limit login qua `X-Forwarded-For`): trước đây
  `app.set('trust proxy', 1)` luôn bật ⇒ `req.ip` lấy từ `X-Forwarded-For`; instance lộ trực tiếp
  (bind `0.0.0.0`) cho phép attacker tự đặt XFF mỗi request → mỗi "IP" một bucket → vượt giới hạn
  10 lần/15 phút (brute-force pass mặc định 6 ký tự). **Sửa 3 chỗ:** (1) `server/src/config.ts` —
  thêm `trustProxy` parse từ env `TRUST_PROXY`, **mặc định `false`** (không tin XFF khi không có proxy);
  nhận `true`/số hop/danh sách subnet. (2) `server/src/index.ts` — `app.set('trust proxy', config.trustProxy)`
  thay cho giá trị cứng `1`. (3) `server/src/middleware/ratelimit.ts` — limiter khóa theo
  `req.socket.remoteAddress` (địa chỉ TCP peer **không thể giả mạo**) thay cho `req.ip`, nên throttle
  giữ vững bất kể cấu hình `trust proxy`. Cập nhật PRD (FR-9 env `TRUST_PROXY` + NFR bảo mật). Typecheck sạch.
  **Điều chỉnh 2026-06-27 (khi merge PR #1):** vì phần fix rate-limit theo socket TCP ở trên đã tự vá F-03
  bất kể `trust proxy`, nên **giữ mặc định `trust proxy` = bật (`true`)** thay vì đổi sang `false` — tránh
  làm phiền số đông chạy sau reverse proxy (mất cờ `Secure` của cookie + cần cấu hình thêm). `TRUST_PROXY`
  vẫn cấu hình được để hạ xuống `false`/số hop/subnet khi cần.
- 2026-06-23 (fix — internal link tới file `.canvas`): click wikilink trỏ tới `Foo.canvas` bị điều hướng sang
  note markdown mới `Foo.canvas.md`. Nguyên nhân: link graph (`keyToPath`) chỉ index file markdown nên
  `/api/.../resolve` trả `null` cho target có đuôi `.canvas` → client rơi vào nhánh tạo note & nối thêm `.md`.
  Sửa 2 chỗ: (1) `server/src/routes/search.ts` — khi `resolveLink` miss và target có đuôi **không phải md**, fallback
  sang `resolveFile` (file index toàn vault) để mở đúng canvas; bare `[[Foo]]` vẫn giữ hành vi cũ. (2)
  `web/src/lib/store.ts#openWikilink` — chỉ nối `.md` khi target **không có đuôi**, tránh `Foo.canvas.md`. Typecheck sạch.
  **Khi deploy phát hiện thêm 2 lỗi:** (a) note đã chuyển vào `.trash` vẫn bị index trong link graph nên file rác
  `Foo.canvas.md` (do chính bug cũ tạo) **che** canvas thật → `/api/resolve` trả path trong `.trash`. Sửa: bỏ qua
  dotfile/dot-dir trong `listMarkdownFiles()` + `updateLinkGraphForFile()` (đồng bộ với tree view & fileindex). (b)
  `.dockerignore` không loại `obsvault` (~6 GB LFS bind-mount) nên `COPY . .` nuốt cả vault → build prod treo ~30 phút;
  thêm `obsvault`/`*.tsbuildinfo`/`desktop/dist|release` → COPY còn ~1.5s. **Đã deploy & verify trên prod**
  (`xnohat.i234.me:8787`): resolve `Agent SLM Business Model.canvas` → đúng canvas thật, bare wikilink & note thiếu không regression.
- 2026-06-22 (FR-13 — Desktop app Electron đa nền tảng, theo yêu cầu người dùng): bundle WebObsidian thành
  app cài đặt mac/win/linux (arm64/x64/ia32) tải từ GitHub Release. Thêm workspace `desktop/` là **Electron
  shell** spawn đúng server Express hiện có như tiến trình con (`ELECTRON_RUN_AS_NODE`, `127.0.0.1` + cổng
  ngẫu nhiên) rồi load SPA trong `BrowserWindow` — không đổi 1 dòng server/web code. Mấu chốt đóng gói: server
  **không có native module runtime** (chỉ `fsevents` optional/macOS) nên esbuild bundle được thành **1 file
  `.mjs`** và cross-arch chỉ là tải Electron binary tương ứng (không cần rebuild/qemu/wine). UX liền mạch: lần
  đầu chọn vault, dữ liệu vào `userData`, **auto-login** bằng mật khẩu ngẫu nhiên/máy (seed JWT cookie vào
  session, tự đặt custom password để không bắt đổi pass). Đóng gói electron-builder: dmg/zip · nsis/portable ·
  AppImage/deb; CI `release.yml` matrix 3 OS publish GitHub Release (draft) khi push tag `v*`. **Verify thật
  trên macOS arm64**: (1) bundle server chạy độc lập → healthz `{ok:true}`, login override OK; (2) chạy Electron
  (unpacked) với config seed → server boot cổng ngẫu nhiên, `userPasswordHash` set, `mustChangePassword:false`,
  không lỗi; (3) `electron-builder --dir` → `WebObsidian.app`, layout `resources/server/{dist,public}` đúng,
  chạy bản packaged → server boot từ resources, healthz/login OK. Typecheck desktop sạch. *Gotcha:* shell có
  `ELECTRON_RUN_AS_NODE=1` (từ crawbot) khiến `require('electron')`→string lúc test → launch test phải
  `env -u ELECTRON_RUN_AS_NODE` (app packaged không bị); electron hoist root node_modules nên phải pin
  `electronVersion` cho builder. **Chưa làm:** code-sign/notarize, auto-update.
- 2026-06-22 (Fix Graph view dưới CSP không cho `unsafe-eval`): trên host production (vd `360of.me`) Graph
  view trắng + lỗi `Current environment does not allow unsafe-eval, please use pixi.js/unsafe-eval module`.
  PixiJS v8 sinh code shader/UBO bằng `new Function()`, bị CSP chặn. Sửa: trong `GraphView.tsx` import
  `pixi.js/unsafe-eval` (module tự cài polyfill không-eval) trước `app.init()`; thêm `declare module` cho
  subpath trong `vite-env.d.ts` (Pixi không export `types` cho subpath này). Typecheck + build pass.
- 2026-06-19 (FR-2 — Audio/Video embed phát được như Obsidian, theo yêu cầu người dùng): note `.mp4`
  (Trilium export: frontmatter + `![[clip.mp4]]`) trước đây chỉ hiện link xanh, nay render **trình phát
  HTML5 thật**. Sửa 3 đường render — Live Preview (`MediaWidget` trong `livePreview.ts`, là view đang
  dùng cho cả Reading read-only), Reading/transclusion/canvas (`markdown.ts`), public share SSR
  (`renderhtml.ts`); cả 3 thêm `<video>/<audio>/<source>` vào allowlist `rehype-sanitize` (nếu không
  sanitizer xoá tag). Mở thẳng file media từ tree → player (`Workspace.tsx`, như ảnh). Bộ extension khớp
  Obsidian (video `mp4/webm/ogv/mov/mkv`, audio `mp3/wav/m4a/3gp/flac/ogg/oga/opus`) gom về
  `web/lib/media.ts` + `server/services/mime.ts`; size param `![[clip.mp4|W]]` đặt width video.
  **Mấu chốt:** route serve binary (`GET /api/files/content` + raw share) đổi từ `readFileBuffer`→`res.send`
  (đọc cả file vào RAM, không seek) sang **stream + HTTP Range** (`services/httpfile.ts` →
  `sendFileWithRange`): trả 206 Partial Content nên scrub/seek video & Safari phát được. Verify thật:
  login `access` → `GET …/8257903_hd (2).mp4` (resolve basename từ `Attachments/`, 17MB) trả 206
  (`Content-Range: bytes 0-1023/17758055`, `video/mp4`, `Accept-Ranges: bytes`), full GET 200, range
  vô lệ 416; sanitizer giữ nguyên `<video>/<audio>` (test `renderNoteHtml`). Visual screenshot trong app
  bị chặn (profile Chrome debug đang bị instance khác khoá — không tự ý kill) → xác minh qua bundle có
  `cm-embed-video`/`media-embed` + hợp đồng server/sanitizer.
- 2026-06-19 (Fix 2 bug Files panel — verify bằng Chrome DevTools end-to-end trên vault test):
  **(1) Nút Sort không hoạt động:** menu sort mở bằng **click trái** bị đóng ngay lập tức bởi chính cú click đó.
  `ContextMenu` gắn listener `window 'click'` để đóng khi click ra ngoài; với click trái, sau khi React commit effect,
  cú click vẫn đang bong-bóng tới `window` → listener bắt được → đóng menu. (Menu chuột phải không dính vì sự kiện
  `contextmenu` không phát ra `click`.) Fix: gắn listener đóng ở **tick kế tiếp** (`setTimeout(…, 0)`) trong
  `web/src/components/ContextMenu.tsx`. Verify: click nút Sort → menu hiện đủ 6 mục (đúng như Obsidian app: File name
  A→Z/Z→A, Modified new→old/old→new, Created new→old/old→new) → chọn "File name (Z to A)" → file đảo thứ tự (folder vẫn nhóm trước).
  **(2) Kéo-thả di chuyển file không ăn:** chỉ **hàng folder** mới nhận drop; thả file lên một **file khác** hoặc vào
  **vùng con của folder đang mở** thì sự kiện drop bong-bóng lên root handler → no-op (file gốc) hoặc chuyển nhầm về vault root.
  Fix: hàng file cũng là drop target (`onDragOver/onDragLeave/onDrop` + class `drop-target`), thả lên file = chuyển vào
  **thư mục cha của file đó** (đúng hành vi Obsidian) trong `web/src/components/FileTree.tsx`. Verify: kéo file root thả lên
  file nằm trong folder Alpha (đang mở) → file chuyển hẳn vào Alpha (trước đó đứng yên).
- 2026-06-18 (Phase 30 — Canvas nâng cấp tương tác + Canvas public share + chùm fix UX theo phản hồi liên tục):
  **Canvas (M25.7–25.9):** marquee kéo-chọn nhiều node + đường gióng (alignment snap-guides) port từ
  `getSnapping/O3/P3` của Obsidian asar (snap 4 góc + tâm, dist `ceil(15/scale)`, Alt tắt snap, Shift khoá trục);
  phím tắt format (⌘B/I/K/L/`⌘/`, `toggleWrap`) + căn lề text (`TextNode.textAlign`, nút selection-menu + submenu).
  **Canvas public share (FR-10 mở rộng):** `server/src/services/rendercanvas.ts` render `.canvas` ra HTML tĩnh
  (node tuyệt đối + edges SVG, text/embed qua `renderNoteHtml`, allowlist ảnh qua `canvasEmbedTargets`); `sharepage.ts`
  nhánh canvas (layout `bare`, og:meta), `shares.ts` cho phép `.canvas`; client mở "Share…" cho canvas (Workspace +
  FileTree). Verify CDP end-to-end: tạo share → `/share/:id` HTTP 200 render đủ node/edge/arrow + og:title.
  **Fix UX:** (a) mũi tên edge to hơn; (b) menu chuột phải card mở tại con trỏ + clamp trong màn hình (fixed + đo);
  (c) **thu panel trái không còn chừa khoảng trống phải** — `.app` grid đổi sang cột theo biến `--sidebar-width/--right-width`
  + pin `grid-column` từng cột (col editor luôn `1fr`); (d) **kéo resize sidebar trái** (`.sidebar-resizer`, clamp 180–560px,
  lưu `localStorage`); (e) bỏ nút **Refresh** thừa ở header Files (đã có Sync dưới); (f) **fix 2 thư mục Attachments/attachments**
  — upload resolve thư mục **case-insensitive** (`vault.resolveDirCaseInsensitive`) nên dùng lại folder sẵn có thay vì tạo trùng.
  Typecheck + build (server + web) sạch.
- 2026-06-15 (Phase 29 — Sort by modified/created time, nhanh nhờ stat cache): thêm 4 lựa chọn sort theo
  thời gian (Modified/Created · new→old / old→new) vào dropdown header Files. **Nhanh**: server giữ
  `statCache` (Map path→{mtime,ctime}) trong RAM — `listTree()` fill 1 lần (stat song song theo từng thư mục),
  steady-state đọc cache → 0 syscall; watcher gọi `invalidateStat(rel)` khi file add/change/unlink nên chỉ
  re-stat đúng file đổi. Tránh hẳn vấn đề 27k stat/lần-fetch mà comment cũ cảnh báo. `TreeNode` thêm `ctime`
  (server lấy `birthtimeMs || mtimeMs`). Sort client-side đệ quy per-folder (folder luôn nhóm trước, sort theo
  tên; file theo tiêu chí chọn) — đúng như Obsidian chỉ sort các item **đang hiện diện** trong panel (collapsed
  không render). `treeSort` mở rộng 6 giá trị, persist. Typecheck + build sạch.
- 2026-06-14 (Phase 28 — File tree header toolbar parity Obsidian theo yêu cầu người dùng): dựng lại header
  sidebar Files đủ nút như Obsidian: **New note** (icon `square-pen`), **New canvas** (`layout-dashboard`),
  **New folder** (`folder-plus`), **Change sort order** (dropdown: File name A→Z / Z→A, có ✓ ở mục đang
  chọn — `treeSort` persisted, sort đệ quy client-side, folder luôn trước), **Auto reveal current file**
  (toggle `autoReveal` persisted — tự expand ancestors + scroll tới file active khi đổi file), **Collapse all /
  Expand all** (1 nút đổi trạng thái theo `expanded.length`; expand-all gom mọi folder path qua
  `collectFolderPaths`), + giữ Refresh/Trash. Store: `setExpanded`, `treeSort/setTreeSort`,
  `autoReveal/toggleAutoReveal` (thêm vào PERSIST_KEYS + applyPersisted). CSS: `.nav-header` cho `flex-wrap`
  (8 nút không tràn trên mobile), `.nav-action.active` màu accent. LƯU Ý: sort theo modified/created time chưa
  làm vì server cố tình không stat mtime từng file (~27k file → 27k syscall mỗi lần fetch tree). Typecheck +
  build sạch; bundle chứa đủ chuỗi nút.
- 2026-06-14 (Phase 27 — Canvas mobile edit-save + nút New canvas theo phản hồi người dùng): (1) **fix
  Android Chrome không lưu được text khi double-tap edit node**: nguyên nhân là blur của `<textarea>`
  thường KHÔNG kích hoạt khi bàn phím mềm Android đóng → edit mất. Thêm `commitTextEdit()` (idempotent,
  guard qua `editingNodeRef`) gom mọi đường lưu, và **listener `pointerdown` capture-phase trên document**
  (chạy khi đang edit): chạm/click ra ngoài textarea (trừ `.canvas-textmenu/.canvas-linkpicker/.canvas-notepicker`)
  → commit. onBlur/linkPicker-dismiss nay cũng route qua `commitTextEdit`. (2) **double-tap touch tự nhận
  diện** trong `beginNodeDrag` (2 tap <350ms cùng node) → `activateNode` (text→edit, file→open, link→open)
  vì Android không sinh `dblclick` đáng tin. (3) **nút "New canvas"** (icon `layout-dashboard`) trên header
  sidebar Files cạnh New note/New folder — trước chỉ tạo được canvas qua right-click (không khả dụng trên
  mobile). Typecheck + build sạch; bundle chứa selector tap-outside + ngưỡng 350ms.
- 2026-06-14 (Phase 26 — Ảnh: resize + zoom lightbox theo yêu cầu người dùng): (1) **kéo để resize** ảnh
  nhúng — 2 thanh handle trái/phải hiện khi hover trong Live Preview, kéo đổi rộng (clamp 40..bề rộng content,
  giữ tỉ lệ height auto) và **ghi lại vào source** dạng size param Obsidian qua `writeImageWidth()`:
  `![[img|W]]` cho wikilink embed, `![alt|W](url)` cho ảnh markdown (recover vị trí widget qua `posAtDOM` rồi
  re-match token phủ vị trí). (2) **Size param cho ảnh markdown** `![](…)`: alt mang `|W`/`|WxH` nay áp dụng
  width/height ở cả Live (imgRe) lẫn Reading (markdown.ts) — trước chỉ `![[…]]`. (3) **Lightbox zoom**
  (`lib/imageLightbox.ts`): click ảnh ở cả 2 mode → overlay toàn màn hình; wheel zoom theo con trỏ, pinch
  2-ngón theo tâm, kéo/1-ngón pan, double-click reset, Esc/click nền/× đóng. Typecheck sạch. Build + deploy prod.
- 2026-06-13 (Phase 25s — Canvas drag handle + fix node lẹm trái trên mobile): (1) **drag handle** (grip
  chấm) nổi trên đỉnh mỗi node — tap/giữ-kéo để di chuyển node (tiện cho touch); hiện khi hover/selected và
  **luôn hiện trên mobile**; `onPointerDown→beginNodeDrag`, `touch-action:none`. (2) **fix node bị lẹm một
  miếng bên trái ở vài mức zoom trên mobile Safari**: `.canvas-world` đang `width:0;height:0` → Safari clip
  descendant scaled nằm trái/trên gốc → đổi thành `width:100%;height:100%;overflow:visible`. Smoke-test
  (viewport 390px): node render đủ viền trái; grip kéo node bằng touch +200/+150 và mouse −150/−100; pan nền
  vẫn +120; không lỗi console. Typecheck + build sạch. Deploy prod.
- 2026-06-12 (Phase 25r — Canvas mobile: pinch-zoom + toolbar không overlap): trên điện thoại canvas không
  pinch-zoom được (`touch-action:none` chặn gesture trình duyệt) và 2 toolbar dưới đè nhau. Fix: (1)
  **pinch-to-zoom + 2-ngón pan** qua listener pointer **capture-phase** trên viewport (ngón thứ 2 hủy drag
  1-ngón rồi pinch, chạy cả khi đặt trên node); 1-ngón pan vẫn dùng pointer drag cũ. (2) `@media
  (max-width:768px)`: tách **zoom toolbar (trái-dưới)** và **add toolbar (phải-dưới)**, target chạm to hơn.
  Smoke-test (viewport 390px, synthetic touch): pinch scale 1.5→4 và 4→0.8; 1-ngón pan Δx đúng; toolbar tách
  2 góc; không lỗi console. Typecheck + build sạch. Deploy prod.
- 2026-06-12 (M3.6 — Trash UI + deleteMode, theo yêu cầu người dùng): thêm setting `vault.deleteMode`
  (`trash` mặc định | `permanent`) — DELETE `/api/files/` rẽ nhánh trash vs `vault.remove()` xoá hẳn.
  Service vault: `listTrash/restoreFromTrash/deleteFromTrash/emptyTrash` (+ `pruneEmptyDirs`, guard
  `assertInTrash` chống thao tác ngoài `.trash`). Routes `/api/files/trash` (GET list · POST restore ·
  DELETE item · DELETE empty). Frontend: `api.listTrash/restoreTrash/deleteTrashItem/emptyTrash`, store
  `trashOpen/setTrash`, modal `TrashView` (Restore / xoá vĩnh viễn / Empty trash) mở từ nút 🗑 header Files,
  command palette "Open trash". Settings → Vault & Files thêm select chế độ xoá. Confirm/notify file tree +
  pane menu đổi sang generic "Delete" + báo "Moved to trash" / "Deleted permanently" theo response. Verified
  end-to-end qua curl trên vault tạm: trash list giữ cấu trúc thư mục, restore né trùng tên + prune dir rỗng,
  permanent mode xoá hẳn (không lưu bản sao), empty trash, guard "Not a trash item", PUT deleteMode giữ
  nguyên `vault.path`. Typecheck 2 workspace sạch.
- 2026-06-12 (Phase 25q — Canvas external link new-tab + open zoom-to-fit theo phản hồi): (1) **external
  link** (`http(s)://`) trong card → `onClickCapture` trên node `window.open(href,'_blank')` mở tab trình
  duyệt mới (wikilink href="#" vẫn rớt xuống openWikilink). (2) **Mở canvas tự Zoom-to-fit**: bỏ reset view
  cứng {60,60,1}; effect `fittedFor` gọi `zoomFit()` 1 lần/canvas (rAF sau khi data parse + viewport có kích
  thước). Smoke-test: canvas 2 node cách xa mở ở 53% fit cả 2; click external link → window.open _blank;
  không lỗi console. Typecheck + build sạch.
- 2026-06-12 (Phase 25p — fix click wikilink trong canvas card): click vào `[[link]]` trong text card không
  navigate được — do click thật bị jitter >1px → lazy `setPointerCapture` (node move) retarget click khỏi
  link. Fix: trong `beginNodeDrag`, nếu pointerdown rơi vào `[data-wikilink]`/`a` thì **return sớm** (không
  bắt đầu drag/capture, không stopPropagation) → để click đi tới Preview.onClick → `openWikilink`; viewport
  vẫn không pan (target nằm trong .canvas-node). Smoke-test: real CDP click link "NoteA" trong card →
  điều hướng `/note/NoteA.md`; không lỗi console. Build sạch.
- 2026-06-12 (Phase 25o — Canvas "Add link" dropdown search note như Obsidian): "Add link" giờ mở
  **dropdown search note** (tái dùng style notepicker) tại caret thay vì chỉ bọc `[[]]`. Lưu caret
  (`linkInsertPos`), guard `onBlur` khi dropdown mở (giữ card editing), chọn note → chèn `[[basename]]` tại
  caret rồi refocus; Esc/click nền → đóng + commit. Search lọc theo path; Enter chọn mục đầu; item
  `onMouseDown preventDefault`. Smoke-test: Add link → dropdown liệt kê note (K.canvas/NoteA/Task); gõ "task"
  → lọc còn Task; chọn → chèn `[[Task]]`; không lỗi console. Build sạch.
- 2026-06-12 (Phase 25n — Canvas text menu: Add link/external lên top-level): theo Obsidian, **Add link**
  (`[[…]]`) và **Add external link** (`[…](https://)`) là mục cấp 1 đầu menu (không nằm trong Insert) — đã
  chuyển ra top-level + bỏ khỏi submenu Insert. Smoke-test: menu top-level = Add link/Add external link/—/
  Format/Paragraph/Insert/—/Cut/Copy/Paste/Select all; Add link → `[[word]]`; không lỗi console. Build sạch.
- 2026-06-12 (Phase 25m — Canvas resize dễ hơn theo phản hồi): trước handle giữa-cạnh bị **port nối đè**
  (z) nên chỉ kéo được 4 góc nhỏ. Giống Obsidian: **4 handle góc rõ** (12px, nền trắng + viền accent, z8
  trên port) cho resize chéo + **dải kéo viền cạnh** (`.canvas-edge-resize` n/s/e/w, inset 12px khỏi góc,
  z6 dưới port nên chấm nối giữa cạnh vẫn để nối). Fix resize không lưu (commit dùng `dataRef` trễ 1 frame)
  → tách `resizeRect()` tính từ toạ độ event, commit ở pointerup từ event (robust). Smoke-test: chọn node →
  4 góc + 4 dải cạnh; kéo góc SE +120/+80 → 240×140 → 360×220, autosave đúng; không lỗi console. Typecheck +
  build sạch.
- 2026-06-12 (Phase 25l — Canvas text-card menu phân cấp clone Obsidian bundle): reverse-engineer
  `obsidian.asar` i18n lấy đúng cấu trúc editor menu → build menu **phân cấp** (`TextFormatMenu`,
  submenu mở sang phải khi hover) khớp y Obsidian: **Format›** (Bold/Italic/Strikethrough/Highlight/Code/
  Math/Comment/—/Clear formatting), **Paragraph›** (Bullet/Numbered/Task list/—/Heading 1-6/Body/—/Quote),
  **Insert›** (Add link/Add external link/—/Table/Callout/Code block/Math block/Horizontal rule/Footnote),
  —, Cut/Copy/Paste/Select all. Helpers: `setLinePrefix` (thay prefix heading/list/quote đầu dòng),
  `insertAtCaret`, `clearFormatting`, clipboard execCommand. Vẫn giữ focus textarea (mousedown
  preventDefault). Smoke-test: right-click card "hello world" → menu 3 submenu + clipboard; Paragraph›Heading
  2 → `## hello world`, blur render `<h2>`, không lỗi console. Typecheck + build sạch.
- 2026-06-12 (Phase 25k — Canvas text-card format menu theo phản hồi): right-click **bên trong text card
  đang edit** → menu định dạng markdown như Obsidian: Bold/Italic/Strikethrough/Highlight/Code (bọc selection
  `**`/`*`/`~~`/`==`/`` ` ``), Heading/Bullet list/Quote/Checkbox (prefix đầu dòng), Link/Wikilink. Menu
  `onMouseDown=preventDefault` để textarea **không blur** (giữ focus + selection); `applyFormat` chỉnh
  `textarea.value` trực tiếp (uncontrolled, blur commit). Đóng menu khi click nền / blur. Smoke-test: edit
  card "hello world", chọn all, right-click → menu đủ 11 mục; Bold → `**hello world**`, blur render
  `<strong>`, autosave đúng; không lỗi console. Typecheck + build sạch.
- 2026-06-12 (Phase 25j — Canvas colored-node styling + node right-click menu theo phản hồi): (1) node có
  màu giờ hiển thị **viền màu đều 3px quanh node + nền tint nhạt** (`color-mix --c 10%`) thay vì vạch trái —
  scope `:not(.canvas-group)` để không đè group. (2) **right-click node → context menu nhiều chức năng**
  (dùng store `openContextMenu`): Edit/Open/Open link (theo loại node), **Set color** (submenu Default+6 màu),
  **Duplicate** (copy node + edge nội bộ, lệch 40px, id mới), Zoom to selection, **Bring to front/Send to
  back** (đổi z-order = thứ tự mảng), **Align** (left/center-h/right/top/center-v/bottom — khi chọn nhiều),
  Remove. Thêm `selRef` (selection luôn mới) để callback menu/handler thao tác đúng selection (fix stale khi
  right-click node chưa chọn). Smoke-test: node màu có viền 3px + nền tint; menu hiện đủ mục; Duplicate 2→3
  node, autosave đúng; không lỗi console. Typecheck + build sạch.
- 2026-06-12 (Phase 25i — Canvas color picker chuẩn + custom theo Obsidian): palette màu giờ gồm **default
  (xám) + 6 màu preset + nút custom (vòng cầu vồng)** bọc `<input type=color>` để chọn màu tuỳ ý (lưu hex
  vào `color` — JSON Canvas hỗ trợ, Obsidian đọc được). Swatch đang chọn có **ring accent** (so khớp màu của
  node/edge đang chọn; hex → ring ở nút custom). Smoke-test: mở palette thấy 8 swatch + input color, ring ở
  "Color 2" (node màu 2); set custom `#1e90ff` → ghi đúng `color:"#1e90ff"`, card đổi màu xanh; không lỗi
  console. Typecheck + build sạch.
- 2026-06-12 (Phase 25h — Canvas fixes theo phản hồi): (1) nền canvas trắng (`--background-primary` thay
  `--background-secondary`). (2) label connector **bỏ border** (chỉ chữ trên line, vẫn nền mờ để dễ đọc).
  (3) **bug double-click card tạo card mới** thay vì edit: nguyên nhân `beginNodeDrag` gọi `setPointerCapture`
  ngay ở pointerdown → click/dblclick bị retarget về `.canvas-view` nên node `onDoubleClick` (edit) không
  chạy, handler nền tạo card mới. Fix: **capture lazy** — chỉ `setPointerCapture` ở lần move thật đầu tiên
  (mode 'move'), không capture ở pointerdown. Giữ nguyên double-click nền tạo node tại điểm click (như
  Obsidian app). Smoke-test: double-click card → edit, nodeCount giữ 1; double-click nền → tạo card mới +
  edit; label border=none; nền trắng; không lỗi console. Typecheck + build sạch.
- 2026-06-12 (Phase 25g — Canvas connect-to-anchor parity, reverse-engineer Obsidian): user phản ánh kéo
  từ anchor sang node khác "chỉ hiện đường gạch đứt". Test xác nhận edge VẪN tạo được, nhưng thiếu UX: node
  đích không hiện anchor + line không snap. Reverse-engineer `app.css`: Obsidian có trạng thái canvas
  **`is-connecting`** → mọi node hiện `canvas-node-connection-point`, anchor đích sáng lên. Clone: thêm state
  `connecting` (bật khi begin connect/reconnect) → **mọi node hiện 4 anchor** khi đang kéo; move tính
  `nearestSide` của node đích → preview line **snap vào anchor** đó + anchor đó nhận class `.active` (sáng +
  glow); drop nối đúng anchor gần con trỏ (connect & reconnect đều dùng `nearestSide(over, cursor)`). Bỏ
  `reconnectEdge` cũ (inline). Smoke-test: giữa lúc kéo có 8 anchor (2 node), B.left `.active`, preview snap;
  thả → edge `a:right→b:left` đúng anchor; không lỗi console. Typecheck + build sạch.
- 2026-06-12 (Phase 25f — Canvas bidirectional arrow + kéo endpoint reconnect theo phản hồi): (1) **mũi
  tên 2 đầu không hiện**: marker `orient="auto"` làm arrowhead đầu `from` quay sai chiều + nằm khuất dưới
  node → đổi `orient="auto-start-reverse"` (chuẩn SVG cho line 2 đầu) → bidirectional hiện mũi tên cả 2 đầu.
  (2) **kéo đầu mũi tên ra được** như Obsidian: edge đang chọn hiện 2 chấm endpoint (circle, vector-effect
  non-scaling-stroke); kéo endpoint → thả lên node khác = **reconnect** (đổi from/to-Node + nearest side);
  thả ra vùng trống = menu **Add card / Add note from vault** tạo node mới tại điểm thả và nối luôn (card vào
  edit ngay; note mở picker qua `pendingConnect`). Preview đường kéo realtime. Refactor pointerup connect/
  reconnect tính target từ toạ độ event (bỏ phụ thuộc state `connectTo` bị trễ 1 frame → robust). Menu drop
  clamp trong viewport. Smoke-test: zoom-fit thấy mũi tên 2 đầu; kéo endpoint→Other reconnect (toNode=c);
  kéo ra trống→menu→Add card tạo node nối (4 nodes, edge.toNode=node mới), autosave đúng; không lỗi console.
  Typecheck + build sạch.
- 2026-06-12 (Phase 25e — Canvas arrow-direction dropdown khớp Obsidian): nút hướng mũi tên trước bấm
  cycle → đổi thành **dropdown 3 lựa chọn** y như Obsidian: **Nondirectional** (— không mũi tên),
  **Unidirectional** (→ mũi tên đầu `to`), **Bidirectional** (⇄ 2 đầu), có dấu ✓ ở mục hiện tại; icon nút
  toolbar đổi theo trạng thái. Thêm icon `minus`. CSS `.canvas-dir-menu/.canvas-dir-item`. Smoke-test: chọn
  edge → mở dropdown thấy 3 mục + ✓ Unidirectional; chọn Bidirectional → 2 marker arrow, dropdown đóng,
  autosave `fromEnd/toEnd=arrow`; không lỗi console. Typecheck + build sạch.
- 2026-06-12 (Phase 25d — Canvas edge label/menu fix theo phản hồi): (1) **label nằm đúng giữa line**:
  trước dùng Bézier t=0.5 (lệch) → đổi sang **điểm giữa theo arc-length** (`bezierArcMidpoint`, sample 24
  đoạn, đi nửa độ dài cung); foreignObject 200×32 + wrapper flex center → chip nằm chính giữa trên đường
  cong (verify distToLine=0). (2) thêm nút **Remove label (X)** trong edge menu khi edge có label (khớp
  Obsidian: trash·palette·zoom·⇄·X·pencil). (3) nút hướng mũi tên đổi icon **⇄ (arrow-left-right)**; toggle
  cho ra cả 2 đầu mũi tên (verify marker-start+end). Click label = chọn edge, double-click = sửa. Smoke-test:
  label center=0px lệch, direction→bidirectional, remove label ẩn nút + xoá label, autosave đúng, không lỗi
  console. Typecheck + build sạch.
- 2026-06-12 (Phase 25c — Canvas parity sâu, reverse-engineer Obsidian app theo yêu cầu): extract
  `obsidian.asar` (`app.css`/`i18n.js`) lấy đúng vocabulary menu Canvas (`actionRemove`/`actionSetColor`/
  `actionZoomToSelection`/`actionEditLabel`/arrow ends `none|arrow`) + xác nhận 6 màu preset = red/orange/
  yellow/green/cyan/purple (đã khớp). **(1) Selection menu kiểu Obsidian** nổi trên selection, hoạt động cho
  cả node lẫn **edge** (trước edge không có nút xoá → "ko xoá dc connector"): Remove, Set color (palette mở
  hàng swatch), Zoom to selection; riêng edge thêm **Arrow direction** (cycle toEnd→both→fromEnd→none) và
  **Edit label**. Vị trí menu tính từ bbox selection gồm cả endpoint của edge. **(2) Undo/redo**: stack
  serialized (≤200), `commit` đẩy history + clear redo; `undo`/`redo` + phím **⌘Z/⌘⇧Z/⌘Y**, nút ↶↷ trong
  thanh zoom (disabled khi rỗng), clear khi đổi file. Thêm icon `palette`+`zoom-in` (Lucide) vào Icon.tsx.
  Smoke-test: chọn edge → menu hiện đủ nút; Remove xoá edge, Undo phục hồi, Redo xoá lại; không lỗi console.
  Typecheck + build web sạch.
- 2026-06-12 (Phase 25b — Canvas UX theo phản hồi người dùng): (1) thanh **add** giữa-dưới giống Obsidian
  với 3 nút **Add card / Add card from note / Add image** (tách khỏi cụm zoom góc trái-dưới). "Add card from
  note" mở popup search liệt kê file vault (note + ảnh) → chèn file node tại tâm view; "Add image" mở file
  dialog → `api.upload` → chèn image node. (2) **Kéo nền để pan viewport** (trước phải giữ Space): kéo nền
  trống = pan, **Shift+kéo** = marquee chọn nhiều, click nền (không kéo) = bỏ chọn; con trỏ `grab`/`grabbing`.
  `setPointerCapture` bọc try/catch (robust với synthetic/inactive pointer). Smoke-test trình duyệt: pan đổi
  transform đúng delta, Add note chèn embed, Add image render image node, autosave ghi đủ text+2 file node,
  không lỗi console. Typecheck + build web sạch.
- 2026-06-12 (Phase 25 — Canvas FR-12, clone Obsidian Canvas): thêm `web/src/lib/canvas.ts` (đọc/ghi
  định dạng mở **JSON Canvas** `.canvas`, tab-indent y như Obsidian, parse an toàn về `{nodes:[],edges:[]}`,
  preset 6 màu, hình học edge Bézier theo side + auto-side + nearest-side, bbox/fit) và
  `web/src/components/CanvasView.tsx` (~620 dòng): khung vô hạn pan/zoom (wheel zoom tâm con trỏ, kéo nền/
  space+drag pan), lưới chấm nền co theo zoom; nodes DOM tuyệt đối trong layer transform, edges vẽ SVG (lớp
  dưới) đường cong + mũi tên `marker`; node **text** (Preview markdown / textarea edit), **file** (note=Preview
  embed, ảnh=`<img>`), **link** (card), **group** (nền mờ sau cùng); tạo card double-click nền / nút +, drag
  move nhóm, 8 resize handle, 4 chấm cạnh kéo tạo edge, double-click edge sửa label, marquee + Shift multi-
  select, toolbar màu/xóa nổi, Delete/Backspace xóa. Autosave debounce 900ms qua store `content`/`save`
  (`.canvas` đã trong `TEXT_RE`), không thêm API. Wire `Workspace` render CanvasView cho `.canvas`; store
  `newCanvas`; "New canvas" vào context menu FileTree (file/folder/vault root) + command palette. CSS
  `.canvas-*` trong obsidian.css. Typecheck + build web sạch; smoke-test trình duyệt (vault tạm): render
  group/edge mũi tên/label/embed note đúng, zoom-to-fit, tạo card + đổi màu, autosave ghi đúng JSON Canvas
  round-trip (giữ nguyên node/edge cũ), không lỗi console. PRD lên 1.0 + FR-12.
- 2026-06-12 (Security hardening — audit toàn repo): không có secret lộ trong git (history + tracked
  files sạch; `data/`/`.env`/`.claude/skills/` gitignored). Sửa 9 điểm: **(1)** bắt đổi pass khi còn
  dùng mặc định `123456` — `/auth/login`+`/me`+`/status` trả `mustChangePassword`, web chặn bằng
  `ForceChangePassword` (vẫn bind 0.0.0.0). **(2)** redact git PAT (`https://<token>@…`) khỏi mọi
  error trả client + log (`lib/redact.ts`, dùng trong `errorHandler`, `git.ts` sync/autosync).
  **(3)** `helmet` + CSP (script-src 'self'+nonce; KHÔNG `upgrade-insecure-requests` để giữ HTTP
  self-host; nonce cho inline script trang `/share`). **(4)** rate-limit `/auth/login` 10 lần/15
  phút/IP (`middleware/ratelimit.ts`). **(5/6)** validate plugin `id` (`^[a-zA-Z0-9._-]+$`) ở install
  (manifest.id remote) + serve asset → chặn path traversal đọc/ghi. **(7)** `/ws` yêu cầu cookie
  auth ở bước upgrade. **(8)** `resolveInVault` chặn segment `.git` (RCE qua hooks) + realpath guard
  chống symlink thoát vault. **(9)** đổi `vault.path` qua API phải nằm trong allowedRoots + là thư mục
  tồn tại. Typecheck + build sạch; smoke-test xác minh tất cả. PRD §Bảo mật cập nhật.
- 2026-06-12 (Phase 24 — Copy/Cut/Paste file & folder trong context menu file tree): store thêm
  `clipboard {path, mode}` + `setClipboard` (session-local). FileTree: `doClipboard('copy'|'cut')`
  set clipboard + toast; `doPaste` dán vào folder đích — Cut = `api.rename` (move, hỗ trợ folder,
  chặn dán vào chính nó/thư mục con, dán chỗ cũ = no-op), Copy = `api.copy` đệ quy với `uniqueChildName`
  né trùng tên. Menu file: Copy/Cut/Paste; menu folder: Copy/Cut/Paste. Row bị Cut mờ đi, Paste chỉ
  hiện khi có clipboard. Server: `vault.copy` (`fs.cp` recursive trả list file tạo ra) + route
  `POST /api/files/copy` (reindex `.md` mới, auto-commit); client `api.copy`. PRD 0.9 (FR-1 + API row).
  Bổ sung (M24.4): right-click vùng trống file tree ra menu app (New note/New folder/Paste vào vault root)
  thay vì menu native trình duyệt. Typecheck server + web sạch.
- 2026-06-12 (New folder không prompt + inline rename trong cây thư mục): action store
  `newFolder(dir?)` tạo thẳng folder "Untitled" (tự tăng "Untitled 1/2…" nếu trùng), expand
  ancestor + mở panel Files rồi đặt `renamingPath` = path mới. FileTree thêm component
  `RenameInput` (ô input bo viền accent thay cho `.name`): autofocus + chọn sẵn phần tên (giữ
  đuôi file), Enter/blur → `api.rename`, Escape → huỷ; stopPropagation để click/pointerdown
  không toggle/mở row. Store thêm state `renamingPath` + `setRenamingPath`. Menu "New folder"
  (FileTree) và nút New folder (Sidebar) gọi `newFolder()`, bỏ `prompt('Folder name')`. Tiện thể
  chuyển "Rename…" của file/folder sang inline rename (bỏ prompt path); giữ "Move to…" cho việc
  đổi thư mục. CSS `.tree-rename`. Typecheck + build web sạch.
- 2026-06-12 (New note không prompt + tab-bar controls không bị scrollbar che): (1) thêm action
  store `newNote(dir?)` tạo thẳng note "Untitled.md" (tự tăng "Untitled 1/2…" nếu trùng trong
  folder đích), body rỗng → inline-title hiện tên file như Obsidian, không còn `prompt('Note name')`.
  Thay mọi điểm gọi: ⌘N (App.tsx), Command palette, tab-bar "+", Sidebar Files header, context menu
  FileTree (New note trong folder → `newNote(node.path)`), FolderView header. Giữ prompt cho New
  folder và auto-create theo tên khi click wikilink chưa tồn tại. (2) Tab-bar: bọc danh sách tab
  vào `.tab-scroll` (overflow-x:auto, ẩn scrollbar `scrollbar-width:none`), các nút điều khiển
  (toggle trái/phải, "+" new note) gắn class `tab-ctl` flex-shrink:0 nằm ngoài vùng cuộn → không
  bị scrollbar nuốt chiều cao hay cuộn mất khi nhiều tab. Typecheck web sạch.
- 2026-06-12 (Phase 23 — Render HTML block): note import từ Trilium chứa full trang HTML (SingleFile)
  trong ` ```html ` fence. Yêu cầu nút render block. Lần đầu sửa nhầm `Preview.tsx` (component này
  giờ CHỈ dùng cho trang share — Reading mode thật là CodeMirror editor readonly, M18.14). Fix đúng:
  thêm `htmlPreviewField` (StateField widget) vào `livePreview.ts` + đăng ký ở `Editor.tsx`. Đặt nút
  trên đầu block (side:-1) vì CodeMirror ảo hoá DOM — nút sau block khổng lồ sẽ ngoài viewport. iframe
  sandbox `allow-scripts` không same-origin (cô lập). Giữ luôn nút ở `Preview.tsx` cho `/share`. Verify
  end-to-end bằng chrome-devtools (login pw 123456): nút hiện, click → iframe render đúng trang. Build sạch.
- 2026-06-12 (Folder deep-link → Folder view): mở URL trỏ folder (`/note/<folder>`) trước đây bị
  render như note rỗng (Editor) tên folder. Thêm `lib/tree.ts` (`findNode`/`isFolderPath`) + component
  `FolderView.tsx` liệt kê nội dung folder (folder con + note, sort folder trước; thumbnail ảnh; kéo-thả
  được; nút + tạo note trong folder). `store.openFile` phát hiện folder qua tree → bỏ qua `api.read` và
  không thêm vào Recent. Workspace render FolderView khi `isFolderPath(tree, activePath)`, ẩn nút ⋯
  (menu file không áp dụng cho folder). Typecheck + build sạch.
- 2026-06-12 (Phase 22 — Move file to… + context menu Bookmarks/Recent): tính năng "Move file to…"
  trước đây là `prompt()` gõ tay đường dẫn — thay bằng modal folder-picker kiểu Obsidian
  (`FolderPicker.tsx`, mount ở App cạnh ContextMenu): gõ lọc folder, ↑↓ chọn, ↵ move, ⇧↵ tạo folder
  mới theo tên gõ rồi move (vault.rename tự tạo thư mục cha), esc đóng. State qua `store.movePath`/
  `setMovePath` (không persist). Menu ⋯ (Workspace) và menu chuột phải file tree (FileTree) giờ chỉ
  gọi `setMovePath(path)`. Panel Bookmarks/Recent (`BookmarksPanel.tsx`) thêm `onContextMenu` →
  `openContextMenu` (trước đây right-click rơi vào menu native trình duyệt): Open/Open to right/
  Reveal/Move file to…/Bookmark/Copy path; Recent có thêm "Remove from recent" (`store.removeRecent`).
  Bổ sung: hàng Bookmark/Recent `draggable` (kéo vào folder file tree để move, dùng chung payload
  `text/wo-path`) + nút hover trên mỗi hàng (📁 Move / ✕ Remove). Typecheck + build web sạch.
- 2026-06-12 (Copy path → Copy URL path): menu chuột phải file (FileTree), menu ⋯ (Workspace) và
  panel Bookmarks/Recent đổi "Copy path" → "Copy URL path", copy deep-link đầy đủ
  `${location.origin}${pathToUrl(path)}` (vd `http://localhost:8787/note/...`) thay vì path vault.
  Menu chuột phải folder vẫn giữ "Copy path" (folder không có URL note). Typecheck + build sạch.
- 2026-06-12 (Toast cho "Rebuild search index"): lệnh reindex (~12s với vault 6000+ note) trước
  đây chạy im, không phản hồi UI. `notify()` (store.ts) thêm tham số `ms` (mặc định 2500, `0` =
  giữ tới khi bị thay). CommandPalette: hiện "Rebuilding search index…" (persistent) lúc bắt đầu,
  đổi thành "Search index rebuilt" khi xong (hoặc "Failed to rebuild…" nếu lỗi). Typecheck + build
  web sạch; output vào server/public nên chỉ cần reload, không restart server.
- 2026-06-11 (Fix "Path outside allowed roots" khi Browse vault): folder browser
  (`/api/settings/browse`) chỉ cho đi trong `vault.allowedRoots`, nhưng mặc định roots suy ra từ
  `sample-vault` nên vault ngoài đó (vd `~/ObsidianVault-Trilium`) bị 403. Sửa gốc: thêm
  `ensureVaultBrowsable()` (services/settings.ts) tự thêm thư mục cha của vault vào `allowedRoots`
  khi chưa được phủ — gọi lúc lưu vault path (routes/settings.ts) và backfill khi `loadSettings`
  để chữa file cũ. Đã rebuild + restart server, settings tự heal (`allowedRoots` thêm `/Users/xnohat`).
- 2026-06-11 (Fix search trả 0 kết quả): server/data/qmd-index.json bị persist rỗng
  (`documentCount: 0`, có thể do build chạy lúc vault tạm không đọc được). `QmdEngine.restore()`
  load index rỗng đó rồi set `ready=true` → mọi truy vấn trả 0 và không bao giờ rebuild. Sửa: `restore()`
  coi index 0-doc là cache miss (`return false`) để `initSearch()` build lại từ vault. Đã reindex live
  (6048 docs). Typecheck server sạch.
- 2026-06-11 (M2.5 — Đổi mật khẩu + pass mặc định + override): mô hình auth mới. Pass đăng nhập
  mặc định `123456` (không cần bước setup); pass đã đổi lưu ở `auth.userPasswordHash` (rỗng = mặc
  định). `auth.passwordHash` (settings.json, sửa tay) và env `WEBOBSIDIAN_PASSWORD` giờ là pass
  override khôi phục, login luôn chấp nhận. Server: `checkPassword` kiểm tra pass hiệu dụng + 2 nguồn
  override (`auth.ts`); endpoint `POST /auth/change-password` (requireAuth, verify pass cũ); bootstrap
  không seed pass nữa; `redactSettings` trả `hasCustomPassword`/`hasOverridePassword`. Migration trong
  `loadSettings`: file cũ có `passwordHash` → chuyển sang `userPasswordHash` (tránh backdoor 123456),
  persist lại. Web: `api.changePassword`, tab Settings→Account form đổi pass + cảnh báo đang dùng pass
  mặc định. Typecheck 2 workspace sạch. PRD FR-3 + data model cập nhật.
- 2026-06-11 (M19.7 — Mobile parity vòng 2): vá 3 lỗi mobile người dùng báo. (1) Menu "…" của note bị
  cắt dưới màn hình: `ContextMenu.tsx` clamp `x/y ≥ 8px` + ước lượng chiều cao chặn theo viewport (không
  còn đẩy top âm), CSS mobile thêm `max-height: 100dvh; overflow-y:auto` cho `.context-menu` (submenu
  hover desktop không ảnh hưởng vì media query) + rows 9px dễ chạm. (2) Nội dung note kéo ngang được
  (pan/lệch layout): khoá `overflow-x:hidden` + `max-width:100vw` trên `.cm-host`/`.markdown-preview`,
  chữ wrap `overflow-wrap:anywhere`, ảnh `max-width:100%`, bảng `display:block; overflow-x:auto`, code
  giữ cuộn trong; `.prop-key` min-width 92px + prop-row wrap. (3) Modal Settings & Version history tràn
  mép phải: `position:fixed; inset:0` full-screen, settings-nav thành strip cuộn ngang, `.setting-row`
  stack dọc + input full-width (override inline width 260/120), version-history list xếp trên preview,
  share dialog full-width; safe-area top cho nav/head. Build web sạch (7.4s).
- 2026-06-11 (Commit message mô tả): commit vault tự sinh title nêu rõ note nào đổi thay vì
  "WebObsidian auto-sync" chung chung. `describeChanges(StatusResult)` gom file theo Added/Modified/
  Deleted/Renamed → subject 1 dòng (`Add <note>` / `Sync N notes (3 new, 2 edited): a, b, c +X more`)
  + body liệt kê từng path (cap 100). `commitAll()` dùng subject tự sinh khi không có message tay;
  bỏ message generic ở autosync/auto-commit-on-save/nút Commit. Phục vụ cả Version History UI.
- 2026-06-11 (Phase 21 — Pane ⋯ menu parity): bổ sung tính năng menu 3-chấm góc phải note cho khớp
  Obsidian app (theo yêu cầu người dùng). Mới: **Find/Replace** trong note (`@codemirror/search`,
  panel top, item "Find…" → `editorFind()`); **Reveal file in navigation** (`store.revealInTree`
  mở folder tổ tiên + scrollIntoView + flash, FileTree nghe `wo-reveal-file`, row có `data-path`);
  **Add file property** (chèn key rỗng vào frontmatter YAML, tạo block nếu chưa có); **Export to PDF**
  (Reading view → `window.print()` + CSS `@media print` chỉ in nội dung note); **Open version history**
  (server `git.log`/`git.showFile` + routes `/api/git/log|/show`, modal `VersionHistory.tsx` list
  commit + preview + Restore); **Open in new window** (`window.open(/note/<path>)`); **Backlinks in
  document** + **Open linked view** submenu (→ `setRightPanel`). Menu dựng lại theo thứ tự nhóm của
  Obsidian Desktop. Bỏ qua "Reveal in Finder"/"Open in default app" (desktop-only, không hợp web).
  Typecheck sạch cả 2 workspace. PRD bump 0.6 (FR-2/FR-4).
- 2026-06-11 (Deploy hardening cho open-source self-host): rà soát các điểm gãy khi deploy lên VPS
  sạch (gặp thực tế khi deploy lên Synology NAS). (1) `docker-compose.yml` hardcode `./sample-vault`
  + port → người tự host phải sửa file tracked, và mỗi lần redeploy clobber. Fix: chuyển sang
  `${VAULT_HOST_PATH:-./sample-vault}` / `${HTTP_BIND}:${HTTP_PORT}` / `${WEBOBSIDIAN_WATCH}`, tham số
  để ở `.env` (git-ignored) → redeploy không mất cấu hình. (2) Watcher `ENOSPC`: VPS sạch
  `fs.inotify.max_user_watches=8192` < số file vault lớn → native watch chết. Fix: tách `startWatcher()`,
  thêm `.on('error')`, đụng `ENOSPC/EMFILE` thì tự `close()` + restart ở chế độ `usePolling`, log hướng
  dẫn nâng sysctl; env `WEBOBSIDIAN_WATCH=polling` ép polling từ đầu. (3) `.env.example` viết lại theo
  luồng docker thật. (4) healthcheck `start_period=90s` cho index vault lớn lần đầu. README thêm mục
  "Deploy to a VPS" + lệnh sysctl. PRD ↑0.6, FR-9 mở rộng. typecheck server pass.
- 2026-06-15 (Git Sync fix — `index.lock` wedge / "phế hoàn toàn"): bug Git Sync chết hẳn → log lặp
  `fatal: Unable to create '/vault/.git/index.lock': File exists`. Root cause: **3 nguồn chạy git
  đồng thời trên CÙNG repo, không phối hợp**: autosync tick (30s), debounced commit-on-save (5s sau
  khi lưu), và route `/api/git/*` thủ công. Mỗi `git()` tạo **instance simple-git mới** nên task-queue
  per-instance không serialize chéo → 2 `git add .` đụng nhau trên `.git/index.lock`; 1 lệnh bị kill/
  crash giữa chừng để lại **stale lock** → mọi op sau đó chết vĩnh viễn. Fix (server/src/services/git.ts):
  (1) **`withGitLock`** — 1 async queue toàn cục, mọi op ghi (status/pull/push/commitAll/init/clone/sync)
  đi qua, không bao giờ overlap; op lỗi không "đầu độc" queue. Tách hàm public (wrap khoá) khỏi `*Impl`
  (chạy trong khoá, gọi nhau trực tiếp để khỏi deadlock). (2) **`clearStaleLocks`** ở đầu mỗi op — xoá
  `index.lock`/`HEAD.lock`/`config.lock` nếu mtime cũ ≥15s (đủ rộng để không giật lock của Obsidian-git
  ngoài đang chạy, đủ nhanh để tự lành sau crash). (3) **`timeout.block: 120s`** cho simple-git để op
  mạng chết không treo queue mãi. Prod (Synology): tìm thấy `index.lock` 0 byte, mtime cũ ~10h →
  xoá → `git status` chạy lại → `/api/git/sync` = `{ok:true, [Committed, Pulled, Pushed]}`. Deploy bản
  fix để không tái phát. Typecheck 2 workspace sạch.
- 2026-06-11 (Git Sync fix — `spawn EBADF`): bug "Git Sync ko chạy được" → lỗi `spawn EBADF`. Root
  cause KHÔNG ở git: **chokidar v4** trên macOS watch từng file qua kqueue → giữ **1 fd/file**, vault
  ~11k file làm process mở ~11k fd; khi `simple-git` spawn `git`, libuv hết fd dựng pipe stdio →
  `spawn EBADF` (repro: giữ 11k fd rồi spawn = đúng lỗi). Fix: hạ **chokidar ^3.6.0** (FSEvents trên
  mac = 1 fd cho cả cây; inotify per-dir trên Linux/Docker) → fd 11.003 → ~20. Thêm `--allow-unrelated-
  histories` vào `pull()` (vault init local vs remote có sẵn commit). Logging `[git]` ở routes + autosync
  (cho monitor). UI: log `<pre>` → **textarea cuộn, tích lũy, timestamp + Clear** (Settings ▸ GitHub Sync);
  nút **Sync now** trên Ribbon trái (chỉ hiện khi bật git sync, icon xoay khi sync, lỗi → notify).
  Reconcile 1 lần vault↔obsvault.git (lịch sử tách rời): union không mất dữ liệu (`merge -s ours
  --allow-unrelated-histories` nối lịch sử + restore 2.646 file chỉ-có-remote, local thắng khi trùng).
  Verify: `/api/git/sync` → `{ok:true, [Committed, Pulled, Pushed]}`, HEAD==origin/main, 0 file mất ở
  cả 2 phía. Backup refs `backup/pre-union-{local,remote}` trong vault (xóa được sau khi yên tâm).
- 2026-06-11 (Phase 19 — Mobile UI): làm mobile-friendly cho smartphone cảm ứng (tham chiếu Obsidian
  Mobile). `useIsMobile` (matchMedia 768px) + state cục bộ `mobileDrawer` (KHÔNG persist/broadcast →
  không đụng uistate sync desktop). CSS `@media ≤768px`: workspace full-width, ribbon+sidebar trái và
  right sidebar thành drawer overlay trượt (translateX) + backdrop mờ; hamburger (☰) trên tab-bar +
  edge-swipe mép trái/phải mở/đóng drawer; auto-đóng drawer khi mở note; touch targets ≥36–44px; ẩn
  crumbs+split để view-header không tràn; status bar ẩn nhường chỗ toolbar. Format toolbar `FormatToolbar`
  dùng chung qua `lib/activeEditor` (singleton EditorView): 14 nút bold/italic/heading/list/checklist/
  quote/link/[[ /code/tag/indent/outdent/undo/redo. Theo phản hồi người dùng: **bật cả trên desktop**
  (thanh in-flow dưới view-header); mobile neo trên bàn phím qua visualViewport. Viewport
  `viewport-fit=cover` + `interactive-widget=resizes-content` + safe-area insets. Verify Chrome
  390×844: drawer trái/phải trượt+backdrop, hamburger, toolbar Bold ghi `**` + Undo khôi phục, Reading
  ẩn toolbar; desktop 1440 không regression + toolbar Bold/Undo OK. typecheck + build web sạch.
- 2026-06-11 (đợt 5): đổi kiến trúc Reading mode theo yêu cầu — Reading = Live Preview editor
  readonly (một renderer duy nhất), kèm chevron fold callout + syntax highlight code (CM grammar)
  cho pipeline Preview còn lại. Verify: reading là .cm-editor contenteditable=false, callout/
  checkbox/fold/code/math/footnote/HTML render y hệt Live.
- 2026-06-11 (đợt 4): Reading mode parity với Live — dùng chung callout constants, KaTeX +
  mermaid + highlight + tag pill + comment strip + breaks:true + callout fold trong Reading.
  Debug sanitize bằng node repro: a.className bị defaultSchema giới hạn giá trị → filter entry.
  Verify Reading: 4 tag pill, 2 mark, 8 internal-link, 3 katex, 1 mermaid svg, 1 callout gập,
  17 icon callout.
- 2026-06-11 (đợt 3): sửa 4 lỗi editor (HTML table, inline footnote, code block padding +
  indented code guide, embed note title/khoảng trắng) + đồng bộ Reading mode với Live
  (task custom states, bullet, properties pill). Verify cả 2 chế độ bằng screenshot.
- 2026-06-11: Phase 18 đợt 2 — sửa 11 lỗi render người dùng báo khi đối chiếu note "Markdown Test"
  side-by-side với Obsidian app (M18.10): highlight style riêng hết màu đỏ escape; embed note
  transclusion thật + box "could not be found"; indent guides; quote lồng nhiều thanh; checkbox
  trong callout; callout fold +/- hoạt động (gập mặc định với -, toggle bằng chevron); code block
  màu palette Obsidian + nhãn ngôn ngữ; display math $$ render (KaTeX); HR hết margin thừa;
  inline-HTML line + mermaid render thật (lazy); block comment %% xám toàn khối. Thêm deps:
  katex, mermaid, @codemirror/language-data (đều lazy-load chunk riêng). Verify từng mục bằng
  screenshot Chrome trên vault thật; typecheck + build sạch.
- 2026-06-10: Phase 18 — sao chép markdown editor Obsidian Desktop theo docs/obsidian-desktop-internals.md.
  CSS token verbatim (accent HSL + ramp + heading sizes + bold-modifier 200 + callout RGB slots);
  DOM class chuẩn HyperMD-*/cm-*; LP thêm highlight/comment/math(KaTeX)/footref/blockid/HR/
  ẩn fence + escape; callout đủ 14 slot màu + icon lucide + title mặc định; wikilink luật §7
  (alias | đầu, NBSP+NFC, size param ảnh, label raw Note#Head); tag charset unicode chuẩn;
  hotkeys §4 (Mod+B/I/K/L/D, Mod+/, Mod+E, Alt+Enter, list continuation); suggester [[ + #
  với fuzzy scoring port nguyên công thức §9; line spacing đối chiếu app.css thật
  (heading padding-top --p-spacing, inline-title 0.5em). Verify Chrome vault thật side-by-side
  với Obsidian app: heading/highlight/tag pill/callout/task/code/footnote/math/suggester khớp;
  typecheck + build sạch; note test đã xoá.
- 2026-06-03: Khởi tạo PRD.md, IMPLEMENTATION_PLAN.md, CLAUDE.md.
- 2026-06-03: Hoàn tất Phase 0–10. Backend (auth, vault, QMD search, links/graph, git+LFS,
  API gate, plugins) + frontend Obsidian-like (ribbon/sidebar/tabs/editor/reading/search/
  backlinks/outline/graph/settings/command-palette). Build web+server sạch, typecheck pass.
- 2026-06-03: Smoke test pass — login, file tree, full-text + fielded search, backlinks,
  tags, agent API (list/read/write/append/search, 401 no-key, 403 sai scope), SPA served,
  git status (LFS available). Screenshot UI xác nhận editor + reading view + callout +
  properties + wikilinks render đúng.
- 2026-06-04: Phase 12 — Live Preview WYSIWYG, embeds/transclusion, context menu, drag&drop +
  paste image, quick switcher + hotkeys, bookmarks/recent/daily note, split pane,
  git auto-commit-on-save, code-split bundle.
- 2026-06-04: Phase 13 — đại tu UI theo phản hồi: bộ icon Lucide flat thay emoji, default Light
  theme, file tree chevron-only, vault footer, status bar góc phải, "Linked mentions". Screenshot
  đối chiếu ảnh Obsidian thật: editor light + properties block + linked mentions khớp.
- 2026-06-04: Resolve attachment/ảnh kiểu Obsidian: thêm file index toàn vault (basename→path,
  shortest-path); route /content fallback theo basename khi path không khớp. Image generic theo
  protocol — URL trình duyệt load được (http(s)/data/blob/file) load thẳng, còn lại (path tương đối
  hoặc bất kỳ scheme nào) resolve theo basename qua file index. Áp cho cả Live preview lẫn Reading.
  Verify: ảnh hiển thị inline (naturalWidth>0). Watcher cập nhật index khi add/unlink.
- 2026-06-04: Khắc phục OOM trên vault lớn (5.9k note): build index không giữ toàn bộ doc, cap body
  100k, debounce link-graph + loadTree, NODE_OPTIONS=--max-old-space-size=4096 (Dockerfile).
- 2026-06-04: Live Preview render Markdown chuẩn còn thiếu: link `[text](url)` (ẩn URL, click mở
  external/internal), ảnh `![alt](url)` (http/relative → <img>, scheme lạ như trilium-att:// →
  placeholder "🖼 tên"), URL có dấu cách. Thêm overlap-guard cho replace decoration (chống crash).
- 2026-06-04: Viết lại Graph view: canvas 2D + d3-force (Barnes-Hut), pan/zoom, hover/zoom mới hiện
  label, click mở note, mặc định ẩn orphan (689/5929 node có liên kết) + toggle. Hết lag. Sửa layout
  full-height (theme wrapper) + status bar neo vào đáy workspace (không đè right sidebar).
- 2026-06-04: Trỏ WebObsidian vào vault Obsidian thật `/Users/xnohat/ObsidianVault-Trilium`
  (5928 md, 27k files, 5.5GB). Ẩn dotfiles trong tree, folder mặc định thu gọn, con trỏ khởi tạo
  sau frontmatter, Properties render YAML list thành pill. Screenshot khớp ảnh Obsidian thật.
- 2026-06-04: Phase 14 — viết lại Live Preview thành WYSIWYG thật (heading/bold/italic/code/tag/
  callout render, ẩn syntax, chỉ lộ token tại con trỏ; sửa lỗi oneDark trên light). Thêm menu
  chuột phải editor (Format/Paragraph/Insert submenu + clipboard + search), mở rộng menu file tree,
  menu reading view. Screenshot xác nhận: bold render đậm khi con trỏ ở đoạn khác, submenu Format hiện đúng.
- 2026-06-04: Sửa render Markdown lệch Obsidian: (1) syntax Obsidian/wikilink/embed nằm trong inline
  code/code block (vd `` `![[file]]` ``) bị biến thành link — nay giữ literal ở cả Live (skip regex khi
  trùng node InlineCode/FencedCode/CodeBlock từ syntaxTree) lẫn Reading (stash code span trước khi
  preprocess, restore sau). (2) Bảng Markdown chưa render ở Live — thêm scanTables + TableWidget qua
  StateField `tableField` (block widget như frontmatter), inline render trong cell (code/bold/italic/
  link), lộ raw khi con trỏ trong bảng; plugin skip dòng thuộc bảng đã render để tránh chồng decoration.
  Verify: typecheck + build sạch, scanTables nhận đúng bảng README (header Type/Count, 10 dòng).
- 2026-06-05: Live Preview khớp Obsidian thêm: (1) external link http(s) có icon ↗ (SVG lucide) +
  gạch dưới; internal link/wikilink gạch dưới; link widget `inline-block` để text dính sau `]]` vẫn
  wrap được như Obsidian. (2) List: thu gọn khoảng trắng thừa sau marker (`-   Item`→`• Item`,
  `1.  x`→`1. x`). (3) Blockquote dùng màu chữ normal (trước bị muted). (4) Render HTML block thô
  (bảng CKEditor/Trilium `<table>`) qua StateField `htmlBlockField` + sanitize (bỏ script/on*/js: URL),
  click link trong HTML mở external/internal; plugin skip dòng trong HTML block đã render. Verify bằng
  Chrome DevTools trên vault thật: icon ↗ + gạch dưới link, list 1-space, blockquote chữ đậm, bảng HTML
  "Điểm Mạnh/Điểm Yếu" render kèm bullet + link tiktok/Google. Lưu ý: app Obsidian đang mở trên cùng
  vault tự convert vài bảng HTML→markdown và xoá file scratch giữa session — không phải do WebObsidian
  (server read/write nguyên văn, code chỉ thêm decoration).
- 2026-06-05: Tinh chỉnh theo phản hồi: (1) Bảng markdown render `<br>` trong cell thành xuống dòng
  (appendInline thêm token `<br>`), header căn trái + valign top + style theo Obsidian table CSS vars
  (cả Live lẫn Reading). (2) Blockquote: viền trái màu tím `--interactive-accent` + padding-left 24px;
  fix bug padding bị CodeMirror `.cm-line` override bằng selector chuyên biệt `.cm-line.cm-blockquote`
  (tương tự `.cm-callout`) → chữ không còn dính vào viền. Verify Chrome DevTools: br=3 trong cell, th
  căn trái, blockquote border rgb(120,82,238) + padding 24px. Phải restart server 2 lần (minisearch
  vacuuming crash + OOM khi reindex lúc reload) — bug có sẵn, không liên quan thay đổi này.
- 2026-06-05: Table editor tương tác kiểu Obsidian (TableWidget viết lại). Cell click-to-edit
  (contenteditable lồng trong widget, focus hiện raw, blur/Enter commit; Escape huỷ), mỗi thao tác
  re-serialize model → replace range nguồn → tableField rebuild (DOM luôn đồng bộ). Hover hiện nút
  +column (cạnh phải) / +row (đáy). Chuột phải cell mở menu format (inject openContextMenu của store qua
  setLivePreviewMenuHandler): insert column trái/phải, insert row trên/dưới, move column/row, align
  column trái/giữa/phải (submenu), delete column/row. Bảng giờ LUÔN render widget (bỏ reveal-raw khi
  chọn) giống Obsidian — sửa nội dung qua cell, sửa raw qua Source mode. Verify Chrome DevTools trên
  note "Test Table": edit cell ghi đúng GFM ra file, +column 4→5, context menu đủ mục, delete column 5→4.
- 2026-06-05: Inline title (tên note) kiểu Obsidian hiện đầu thân note ở Live (block widget `inlineTitleField`
  ở pos 0, title bơm qua `setNoteTitle` từ Editor) lẫn Reading (Preview prepend `.inline-title`). Dedup:
  bỏ qua nếu note mở đầu bằng `# <tên>` trùng title (note Trilium lặp tiêu đề thành heading) → không hiện 2
  lần. Verify: "Test Table" (không heading) hiện title; "Trilium System Notes" (có `# Trilium System Notes`)
  KHÔNG hiện inline title (chỉ còn heading).
- 2026-06-05: Property editor tương tác kiểu Obsidian (FrontmatterWidget viết lại). Header "Properties",
  mỗi prop: icon theo kiểu (text=T / list=≣ / date=🗓 / number=# / checkbox=☑), key + value
  contenteditable (Enter/blur commit), list (tags/aliases/[...]) hiện pill có nút × xoá + nút "+" thêm
  item, nút × xoá prop khi hover, "+ Add property". Mỗi thao tác parse→serialize YAML→replace block
  frontmatter [0,blockEnd]. Frontmatter giờ LUÔN render widget (bỏ reveal-raw) giống Obsidian. Có quoting
  YAML khi value chứa ký tự đặc biệt. Verify Chrome DevTools: README hiện title/created icon đúng, Add
  property ghi `property:` ra file rồi xoá sạch, Trilium System Notes hiện aliases dạng pill + add.
- 2026-06-05: Property name suggester (dropdown) kiểu Obsidian khi Add property. Server: QmdEngine
  gom frontmatter key→type toàn vault (`propMeta` map, persist/restore cùng index), endpoint
  `GET /api/properties` trả {key,type,count} sort theo count; `inferPropType` phân loại
  text/list/number/checkbox/date/datetime, core props (tags/aliases/cssclasses) luôn = list và luôn
  có trong gợi ý. Web: `api.properties()` + inject `setLivePreviewPropertyProvider`; nút "+ Add property"
  mở input + dropdown lọc theo tên (loại key đã có), chọn gợi ý tạo prop đúng kiểu (list→pills). Fix:
  readProps loại trừ `.prop-newrow` (trước bị commit nhầm cả tên đang gõ). Verify Chrome DevTools:
  /api/properties trả 76 key (created 5938, aliases 5937…), dropdown lọc "tag"→tags/tag/taskTagNote,
  chọn "source" thêm đúng 1 prop ra file rồi xoá sạch. Phải xoá data/qmd-index.json + reindex để có propMeta.
- 2026-06-05: Hoàn thiện 3 mục còn lại. (1) Ổn định server: tắt minisearch `autoVacuum` (nguồn crash
  TreeIterator.dive khi discard/replace) ở newIndex + loadJSON; thêm guard process uncaughtException/
  unhandledRejection (log, không chết). (2) Table handle: thanh chọn cột (mép trên th) + hàng (mép trái
  ô đầu) — hover highlight cả cột/hàng (.cm-cell-hl), click mở menu format đúng phạm vi. (3) Property
  type registry kiểu Obsidian: service đọc/ghi `.obsidian/types.json` (format {types:{key:type}},
  text/multitext/number/checkbox/date/datetime/tags/aliases) + route GET/POST `/api/property-types`;
  web inject registry, chuột phải key/icon → menu "Property type" (6 kiểu, ✓ kiểu hiện tại) + Copy value
  + Remove; đổi kiểu persist types.json, nếu đổi list-ness thì convert YAML scalar↔list rồi commit, còn
  lại đổi icon tại chỗ. Verify Chrome DevTools: menu hiện đủ + ✓ Date&time cho created; đổi title→List ghi
  types.json {"title":"multitext"} + YAML thành list, revert→Text sạch; handle highlight 3 ô + mở menu.
- 2026-06-05: Value input theo property type (như Obsidian). `makeScalarField(dt,value)` dựng control
  đúng kiểu: text=span contenteditable, number=`<input type=number>`, checkbox=`<input type=checkbox>`,
  date=`<input type=date>`, datetime=`<input type=datetime-local>`. Mỗi field giữ `dataset.raw` =
  giá trị YAML chuẩn (readProps đọc raw → field không đụng tới không bị ghi đè, vd timestamp
  `…:48.273Z` giữ nguyên khi chỉ hiện `19:23`). Đổi kiểu scalar↔scalar swap control tại chỗ (fix: trước
  chỉ đổi icon). Verify Chrome DevTools: created→datetime picker (raw giữ giây/Z), dateNote (Obsidian set
  datetime trong types.json) cũng ra datetime picker — interop 2 chiều; cycle dateNote qua
  number/checkbox/date/text/datetime input đổi đúng; README sạch, types.json khớp.
- 2026-06-05: List property (tags…) sửa/thêm value kiểu Obsidian. Pill giờ contenteditable (click sửa,
  blur commit) + nút × xoá; nút "+" mở ô gõ + dropdown gợi ý value (tag vault qua `setLivePreviewTagProvider`
  → /api/tags, 1302 tag), lọc realtime, chọn hoặc Enter để thêm. Bỏ cap 12 ở Add-property suggester (giờ
  hiện hết ~72 key, cuộn được) — sửa khiếu nại "props ít". Dropdown value dùng position:fixed append body,
  anchor dưới input bằng getBoundingClientRect (sửa lỗi UI: trước bị đẩy xuống tạo khoảng trống + dropdown
  văng sang phải). flushActive trong mutate để không mất edit dở khi có thao tác khác. Verify Chrome
  DevTools: gap 0px, dropdown thẳng dưới input, lọc "linu"→linux/linuxjournal, chọn→`tags: - linux` ra
  file, sửa pill linux→linuxedit persist, xoá sạch; Add-property dropdown 72 mục.
- 2026-06-05: Graph view chuyển từ modal độc lập → mở trong workspace tab như Obsidian (sentinel
  path `graph://view`, render trong Workspace khi activePath là graph; setGraph/openGraph thêm-hoặc-
  kích-hoạt tab, lưu cùng workspace state). Thêm panel Filters overlay kiểu Obsidian (collapse từng
  section): Filters (search files, Tags/Attachments/Existing files only/Orphans toggle), Groups
  (New group: màu + query → tô node khớp), Display (Arrows, Text fade, Node size, Link thickness,
  Animate), Forces (Center/Repel/Link/Link distance slider 0..1 map sang d3-force). Backend mở rộng
  `graphData()`: trả node kèm `kind` (note/attachment/unresolved) + `tags`, sinh node attachment cho
  embed file đính kèm và node unresolved cho wikilink chưa có file → toggle hoạt động thật;
  buildLinkGraph lưu thêm rawLinks + tags. graphSettings persist qua /api/uistate. typecheck + build
  web sạch (414 modules).
- 2026-06-05: Fix Tags toggle gây trắng trang. Nguyên nhân: server 8787 đang chạy bản dist CŨ
  (chưa có tags) → `n.tags` = undefined; client làm `for (const tag of n.tags)` ném "undefined is not
  iterable" đồng bộ trong useEffect → React unmount cả cây (trắng, refresh không cứu vì tags:true đã
  persist). Sửa client: guard `n.tags ?? []` + bỏ qua node không tags, phân giải link sang tham chiếu
  node-object (loại bỏ khả năng forceLink ném "missing node"), bọc toàn bộ build trong try/catch →
  hiện overlay "Reset filters" thay vì trắng trang. Rebuild server (tsc) + restart `node
  server/dist/index.js` (PORT=8787 DATA_DIR=./data ALLOWED_ROOTS=/Users/xnohat; vault thật từ
  settings.json, log "sample-vault" là defaultVaultPath gây hiểu nhầm). Verify qua CDP (port 9223) trên
  vault thật: /api/graph trả 22718 node kèm kind+tags (3085 node có tag), bật Tags → tagsOn=true, KHÔNG
  lỗi/không crash, orphan 2533→1213 (note nối vào tag node). typecheck + build web+server sạch.
- 2026-06-05: Fix hiệu năng — server ghim ~88% CPU liên tục + Files panel kẹt "Loading...". 3 nguyên
  nhân O(toàn vault) chạy lặp: (1) chokidar KHÔNG ignore `.obsidian` → app Obsidian mở cùng vault ghi
  workspace.json/state liên tục → mỗi event broadcast `fs` → client refetch cả tree. (2) `listTree`
  `fs.stat()` từng file → 27k syscall mỗi lần fetch tree (UI không dùng size/mtime). (3) onChange + API
  reindex gọi `buildLinkGraph()` đọc+parse lại toàn bộ 5938 note mỗi lần 1 file đổi. Sửa: ignore
  `.obsidian` trong watcher; bỏ `fs.stat` trong listTree (chỉ dùng dirent); thêm
  `updateLinkGraphForFile(rel, removed)` cập nhật graph TĂNG TIẾN 1 file (watcher onChange + reindex
  của PUT content/rename/delete đều dùng; agent + /api/reindex vẫn full vì hiếm). Verify CDP trên vault
  thật: CPU 88%→0% idle, /api/files/ ~190ms, Files panel hết "Loading" (38 row). RSS ~1.1GB ổn định
  (MiniSearch + index, không tăng). typecheck + build server sạch.
- 2026-06-05: Graph nâng chất lượng + tương tác theo phản hồi (so Obsidian). (1) Click TAG node →
  search notes: store thêm `searchFor(q)` (set leftPanel=search + searchQuery), SearchPanel adopt
  searchQuery; GraphView onUp: note→openFile, tag→`searchFor('tag:'+name)`. Verify API: tag:license→50
  hits (note đầu "12min Lifetime License" khớp Obsidian), tag:Android→40. (2) Zoom mượt: bỏ React
  onWheel (passive, preventDefault bị bỏ qua) → native listener {passive:false}, scale liên tục
  `exp(-deltaY*speed)` thay vì bước cố định 1.1×; ctrlKey=pinch amplify. (3) Đồ hoạ sắc nét hơn: node
  radius đổi sang sqrt `(1.5+√deg*0.9)*(0.4+size)` (hết blob khổng lồ), thêm viền nền quanh node tách
  bạch, edges nhạt hairline (alpha 0.18+), label có halo nền (strokeText) dễ đọc. (4) Hiệu năng zoom:
  cull edge ngoài viewport (skip nếu 2 đầu cùng phía ngoài màn hình). typecheck + build web sạch.
- 2026-06-05: Graph layout & label fade theo phản hồi: (1) tăng lực đẩy (charge −66→−120), hub đẩy
  mạnh theo √deg, link dài hơn (67→100), distanceMax 480→1400, center nhẹ hơn, collide theo bán kính
  thật → graph nở thoáng, hết "hairball". (2) Line mảnh lại + đậm màu (đổi sang --text-faint, alpha
  ~0.7). (3) Label fade theo zoom (hub hiện trước, note nhỏ chỉ hiện khi zoom gần) thay vì hiện hết.
- 2026-06-05: Đổi renderer graph từ canvas-2D (CPU) sang **PixiJS WebGL (GPU)** như Obsidian (user
  chọn). Pixi v8 dynamic-import (chunk 246KB gzip, chỉ tải khi mở graph; bundle chính vẫn ~40KB).
  Kiến trúc: node = Sprite (texture tròn dùng chung, tint theo màu/nhóm, scale theo bán kính), edges =
  Graphics, label = lớp Text screen-space riêng (pool ≤400, halo nền, fade theo zoom). Pan/zoom = biến
  đổi camera trên world Container (world.position/scale) → KHÔNG vẽ lại hình học, mượt bất kể số node;
  chỉ vẽ lại geometry khi sim tick. Render on-demand (ticker.stop + app.render qua rAF batch). Giữ
  nguyên d3-force + panel Filters/Forces + click tag→search. Verify CDP vault thật: WebGL context sống
  (không lost), 0 lỗi console, scene rebuild đúng khi đổi filter (tags off→1258 node), screenshot xác
  nhận vẽ node/edge/label sắc nét. typecheck + build web sạch.
- 2026-06-06: Tinh chỉnh graph WebGL khớp Obsidian (qua nhiều vòng screenshot CDP): (1) Node size:
  sqrt CÓ CAP `(3+min(√deg,11))*(0.45+size)` → hub tag chỉ ~3.5× note (trước ~9×, blob khổng lồ),
  note có base nhìn rõ. (2) Label: ngưỡng theo bán kính màn hình hạ thấp + **greedy tránh chồng**
  (sort hover→deg, bỏ label nào đè label đã đặt, tối đa 220) → label sạch như Obsidian, hiện đúng tầm
  zoom thay vì hiện muộn/đè nhau. (3) Auto-fit theo VÙNG LÕI (median center + percentile 82% bán kính,
  bỏ outlier cụm orphan bay xa) → mức zoom mặc định hợp lý, không co graph thành chấm giữa màn hình;
  fit định kỳ khi đang dàn, dừng khi user pan/zoom. (4) Edge giữ ĐỘ DÀY CỐ ĐỊNH trên màn hình
  (width=base/k, vẽ lại khi zoom; pan vẫn thuần transform) → hết bị thành thanh xám to khi zoom sâu.
  Verify CDP nhiều mức zoom: line mảnh đều, label rõ không chồng (note+tag), node cân đối, tag cyan
  click→search. typecheck + build web sạch.
- 2026-06-06: Label theo phản hồi "hiện muộn + mờ": hạ ngưỡng rMin (1.1−fade) → label hiện ngay ở mức
  zoom fit mặc định; font 11→13 + fontWeight 600 + màu --text-normal (đậm/đen) + halo width 4 + ramp
  alpha nhanh → hết mờ. Verify CDP: ở cả mức fit lẫn zoom +2, label đậm-đen-to, không chồng (greedy
  vẫn tránh đè), hiện đầy đủ tag + tên note như Obsidian.
- 2026-06-06: Label fade mượt theo zoom như Obsidian: nới vùng ramp alpha (over ~4.5px bán kính màn
  hình) → label hiện mờ ở zoom xa rồi từ từ rõ dần khi zoom vào, hub rõ trước, note nhỏ rõ sau. Verify
  CDP: mức fit label mờ/đa cấp opacity, zoom +4 label rõ-đậm hoàn toàn.
- 2026-06-10: Navigation back/forward kiểu Obsidian (M9.10). Store thêm history stack (`history`/
  `histIndex`, cap 100) + `goBack`/`goForward`; openFile/openGraph push entry qua `pushHistory` (cắt
  nhánh forward, bỏ qua khi đang replay nhờ cờ `navByHistory`). View-header giờ render cho MỌI view
  (trước chỉ markdown) với 2 nút ←/→ góc trái, disabled+mờ khi hết chỗ lùi/tới; Graph view cũng có
  toolbar. Icon thêm arrow-left/arrow-right. typecheck cả 2 workspace + build web sạch.
- 2026-06-10: Search panel thêm filter/sort + sticky (M9.11). Khung query (input + nút match-case
  "Aa" + clear + options) gộp 1 box bo viền, `.search-head` `position: sticky; top:0` trong
  `.sidebar-body` → KHÔNG trôi khi cuộn kết quả (fix khiếu nại). Options panel (toggle qua nút
  sliders): Collapse results (ẩn snippet), Show more context (bỏ line-clamp). Dropdown Sort:
  Relevance (mặc định = thứ tự server) / File name A→Z / Z→A / Path — sort client-side. Match case
  lọc client theo free-text (bỏ operator tag:/path:). Nâng limit 50→100. Lưu ý: sort theo Modified/
  Created time CHƯA làm — search index không lưu mtime/ctime, cần thêm field server + reindex.
  typecheck + build web sạch. Chưa verify live (browser profile CDP đang bị chiếm).
- 2026-06-10: Bỏ cap cứng 100 kết quả search (phản hồi "tại sao luôn 100?"). Server: route bỏ
  Math.min(...,100), `limit<=0`/omitted → trả MỌI match; QmdEngine.search slice chỉ khi limit>0
  (agent API vẫn truyền limit nên không đổi). Client: api.search bỏ default 100 (gọi không limit),
  SearchPanel render TĂNG DẦN 50/lần qua IntersectionObserver (sentinel + rootMargin 300px), reset
  về 50 khi đổi query/sort/match-case, hiện "Showing X of Y…". Đếm giờ đúng tổng thật. Verify API
  trên vault thật: q=nginx → 166 hit (trước cắt 100), limit=100 vẫn cap 100. Restart server dist mới.
  typecheck + build web+server sạch.
- 2026-06-10: Fix khe hở phía trên khung search (kết quả lú ra trên ô tìm). Bỏ `position: sticky`
  trên `.search-head` (sticky trong `.sidebar-body` có padding-top → khe). Thay bằng layout cố định:
  `.search-panel` height 100% flex-column, `.search-head` flex-shrink:0 (đứng yên), `.search-results`
  flex:1 + overflow-y:auto tự cuộn riêng → đầu danh sách không thể đè lên khung. IntersectionObserver
  đổi root sang `.search-results` (ref) thay vì viewport. typecheck + build web sạch.
- 2026-06-10: Phase 16 (FR-10) — deep-link URL + public share. URL `/note/<path>` sync 2 chiều
  với tab đang mở (module `web/src/lib/urlsync.ts`: pushState khi đổi note, popstate → openFile,
  lần sync đầu replaceState; deep-link thắng workspace restore). Share public: `data/shares.json`
  (1 record/note, token 16-byte base64url), `/api/shares` CRUD + toggle enabled, `/public/shares/:id`
  trả {title, content} không lộ path, `/public/shares/:id/file` chỉ serve đúng file note nhúng
  (`![[...]]`/`![](...)`, resolve theo basename như files API, chặn `.md`). Trang `/share/<id>`
  render Reading view standalone (main.tsx branch trước App, không auth), wikilink trơ. UI: context
  menu "Copy public link" (FileTree), Settings → tab Sharing (search, Copy link, Disable/Enable,
  Delete; click path mở note). Rename note tự cập nhật share path. Verify end-to-end qua curl
  (401 file API vs 200 public, allowlist 404, disable→404, re-enable→200) + Chrome (trang share
  render ảnh nhúng trong context cô lập không cookie; deep-link mở đúng note; browser Back đổi note;
  tab Sharing hiển thị đủ controls). Typecheck + build sạch.
- 2026-06-10: M16.5 — password riêng cho từng share link. Server: `ShareRecord.passwordHash`
  (scrypt, tái dùng hash/verify của auth service; không bao giờ trả hash — API trả `hasPassword`),
  PATCH /api/shares/:id nhận {password: string|null} (set/xoá), POST /public/shares/:id/unlock
  đổi password lấy JWT cookie httpOnly scope `/public/shares/:id` TTL 12h (ảnh nhúng tự gửi cookie);
  GET content/file trả 401 {passwordRequired} khi chưa unlock. Web: PublicNote thêm form unlock
  (sai password báo lỗi, đúng → render); tab Sharing thêm nút "Password…/Password ✓" (prompt đặt/
  đổi/xoá) + badge "password-protected". Verify curl (set→401→unlock sai 401→unlock đúng→cookie
  →200 content+file, xoá password→200 lại, shares.json mode 600 chứa scrypt hash) + Chrome context
  cô lập (form hiện, sai báo lỗi, đúng mở note + ảnh load, tab Sharing đúng trạng thái).
- 2026-06-10: M16.6 — SSR + SEO cho trang share public. Server render `GET /share/:id` thành HTML
  hoàn chỉnh (route `sharepage.ts` mount trước static): nội dung note nằm ngay trong HTML (Google
  indexable, không cần JS), head đủ title / meta description (strip markdown ~160 ký tự) / canonical /
  og:type=article + og:site_name + og:title/description/url/image (ảnh đầu tiên note nhúng — URL
  tuyệt đối qua endpoint public, hoặc ảnh web đầu tiên) / twitter:card summary_large_image. Render
  bằng service `renderhtml.ts` — port pipeline unified/remark/rehype+sanitize từ web (giữ sync),
  deps thêm vào server workspace; CSS bundle của SPA được inline nên giao diện khớp Reading view.
  Share có password → SSR form unlock (noindex, không lộ nội dung/metadata; inline JS POST unlock
  rồi reload); cookie unlock đổi path '/' để cả /share/:id lẫn /public/shares/:id đều nhận. Bỏ trang
  React PublicNote (SSR thay thế), vite proxy thêm /share. Verify curl: locked → noindex + không leak,
  mở khoá → đủ meta + content + img + CSS inline, id sai → 404 noindex; Chrome context cô lập: form
  unlock sai báo lỗi, đúng → reload ra note y hệt Reading view. Typecheck + build sạch.
- 2026-06-10: Graph view — sửa layout lệch xa Obsidian (đồ thị bị tãi thành sợi, cụm rời bay
  tứ tán, hub tag thành "bồ công anh" gai): (1) thay `forceCenter` (chỉ tịnh tiến trọng tâm,
  không hút) bằng gravity thật `forceX`+`forceY` map theo slider Center force; (2) link strength
  chuyển sang adaptive kiểu d3 mặc định `slider/min(deg)` để cụm quanh hub nén thành đĩa đặc;
  (3) cap hệ số repel theo bậc (hub ~2× leaf thay vì ~8×) + distanceMax 900; (4) khởi tạo vị trí
  bằng xoắn ốc phyllotaxis thay vì cả 5.4k node trên một vòng tròn r=250; (5) link distance mặc
  định 100→50, alphaDecay 0.02; (6) node tag đổi màu xanh lá kiểu Obsidian. Verify Chrome trên
  vault thật 5.9k note: đồ thị tụ thành khối cầu liên kết với tag xanh phân bố đều, label/zoom
  ổn, console sạch. Typecheck + build sạch.
- 2026-06-10: Phase 17 (PRD 0.3) — pane menu (⋯) + đại tu Right sidebar theo phản hồi "thiếu menu
  3 chấm + thiếu chức năng sidebar phải". (1) Nút ⋯ "More options" trên view-header MỌI view:
  note = Split right/Split down + Bookmark + Copy public link + Make a copy + Rename/Move/Copy
  path/Delete + Close tab/Close other tabs; Graph = Copy screenshot (extract Pixi stage → PNG
  composite nền theme → clipboard; cần render lại vì WebGL không preserveDrawingBuffer) + Close
  tab. (2) Split pane 2 hướng: `splitDirection` right/down persist trong uistate, `.editor-area.
  split-down` flex-column. (3) Right sidebar thành tab strip icon kiểu Obsidian: Backlinks
  (Linked mentions + **Unlinked mentions**) · Outgoing links (resolved/unresolved, lọc attachment
  khỏi unresolved để không tạo nhầm note .md) · Tags (tái dùng TagsPanel, click → search tag:x
  đúng query) · Outline; `rightPanel` persist + sync. (4) Server: `/api/search/matches` thêm
  `phrase:true` → match cả cụm (unlinked mentions chính xác như Obsidian thay vì OR từng từ —
  verify curl: phrase=0 hit vs word-based=1679 trên cùng note). Icon mới: more-horizontal/rows/
  list/arrow-up-right/camera. Verify CDP trên vault thật: menu ⋯ note đủ 11 mục, Split down ra
  pane dưới có header+close, Copy screenshot → clipboard chứa image/png, tab strip đổi panel,
  unlinked mentions 30→0 sau phrase fix (title dài không xuất hiện verbatim), rightPanel khôi
  phục sau reload. Typecheck + build web+server sạch; restart server dist mới. Lưu ý môi trường:
  client cũ (bundle trước) của user đang mở /graph liên tục đẩy uistate ghi đè khi test — không
  phải bug code mới.
- 2026-06-10: Graph view — đồng bộ slider với đơn vị/mặc định gốc của Obsidian app: Text fade
  -3..3=0, Node size 0.1..5=1, Link thickness 0.1..5=1, Center force 0..1=0.52, Repel force
  0..20=10, Link force 0..1=1, Link distance 30..500=250 (map nội bộ về tham số d3 đã calibrate
  để mặc định cho ra layout như bản tune). Panel Filters mặc định collapsed — chỉ hiện cog icon
  như Obsidian. Migration: graphSettings cũ (thang 0..1) persist server-side được detect qua
  linkDistance ≤ 1 → reset display/forces về mặc định mới, giữ filters/groups. Verify Chrome:
  panel đóng + cog, mở panel slider đúng min/max/value, layout giữ khối cầu. Typecheck + build sạch.
- 2026-06-10: Graph view — port CHÍNH XÁC physics của Obsidian app bằng cách reverse-engineer
  obsidian.asar cài trên máy (sim.js = d3-force chạy trong worker + WASM, app.js = panel/renderer):
  charge = -repelSlider³ (mặc định 10 → -1000, distanceMin 30, theta .9, KHÔNG distanceMax);
  link distance = slider nguyên gốc (250); link strength = slider × 1/min(deg) (adaptive d3);
  gravity forceX/Y với strength = MJ easing (0.01^(1-e)-0.01)/0.99 → 0.52 ⇒ 0.1; collide bán kính
  cố định 60 strength 0.5; alphaDecay 1-0.001^(1/300); velocityDecay 0.4. Node radius theo
  getSize() của Obsidian: nodeSize × clamp(3√(deg+1), 8, 30). Cạnh vẽ độ dày cố định theo màn hình
  (lineSizeMult/scale) màu nhạt; node note màu xám (không phải accent). Kết quả: đồ thị co thành
  hình cầu một khối như app. Verify Chrome vault 5.9k note + typecheck/build sạch.
- 2026-06-10: Graph view — hoàn tất parity render với Obsidian app (đào tiếp renderer trong
  app.js): (1) node vẽ theo luật nodeScale = √(1/zoom) của Obsidian — bán kính màn hình =
  getSize()·√k nên zoom out node vẫn to gần chạm nhau thành đĩa tổ ong đặc, cạnh chìm phía sau
  (trước đó node co tuyến tính theo zoom → teo mất, chỉ còn thấy cạnh thành chùm "pháo hoa");
  (2) label dùng fade toàn cục textAlpha = clamp(log₂(zoom) − textFade, 0, 1) như app (mặc định:
  bắt đầu hiện sau zoom 1×, rõ hẳn ở 2×) thay vì ngưỡng theo bán kính từng node; (3) hit-test
  hover/click + mũi tên + nhân scale hover đồng bộ theo bán kính màn hình mới. Không copy code
  Obsidian — chỉ trích hằng số/công thức và viết lại trên d3-force (BSD). Verify Chrome side-by-side
  với app trên cùng vault: khối cầu cụm đặc tương đồng. Typecheck + build sạch.
- 2026-06-10: Reverse engineering toàn diện Obsidian Desktop 1.12.7 (extract obsidian.asar:
  app.js 3.6MB, app.css 588KB, main.js, worker.js, sim.js) bằng 4 agent song song. Ghi tri thức
  vào docs/obsidian-desktop-internals.md (22 mục): regex chính xác Markdown dialect (wikilink/
  callout/tag/block-id/footnote), luật link resolution 6 bước, schema đầy đủ .obsidian/* +
  workspace.json + graph.json + .canvas + .base, grammar search operators, thuật toán fuzzy có
  công thức điểm, hằng số d3-force graph (velocityDecay 0.6, repel −slider³, slider curve),
  cơ chế Live Preview/reading view (DOMPurify config, embed depth ≤5), 196 command id + hotkey
  mặc định, registry 31 core plugins, toàn bộ CSS design tokens 2 theme + DOM class + bảng
  14 nhóm callout. Dùng làm tài liệu gốc khi clone tính năng về sau.
- 2026-06-10: Graph view — sao chép hành vi viewport của Obsidian app: khởi tạo scale = 1 theo
  DEVICE pixel (CSS k = 1/devicePixelRatio), tâm spawn đặt giữa khung, KHÔNG auto zoom-to-fit
  (bỏ fitView chạy theo tick — chính nó làm mức zoom hai bên lệch nhau nên cùng một node thấy
  mật độ/khoảng cách khác nhau); node spawn "big bang" từ đĩa phyllotaxis nhỏ ở tâm và nở ra
  như app. Bật lại Orphans trong uistate đã lưu (mặc định Obsidian = on; 2.289 orphan lấp đầy
  khoảng trống giữa các cụm — thiếu chúng nên trước đó nhìn "rỗng" hơn app). Sau sửa: cùng mức
  zoom, khoảng cách node/cỡ node trùng app vì physics + luật render + viewport đều giống nhau.
  Verify Chrome zoom vào hub #FRT so với app. Typecheck + build sạch.
- 2026-06-10 (tiếp): Graph view — hoàn tất parity zoom/spacing/typography với Obsidian app
  (đào tiếp app.js + đọc toàn bộ sim.js): (1) mọi luật scale chuyển sang DEVICE pixel như app
  (bán kính node màn hình = getSize·√scale_device → trên Retina node nhỏ lại √dpr, khoảng cách
  cụm khớp app); (2) wheel zoom đúng công thức app: target ×= 1.5^(−ΔY/120), clamp [1/128, 8],
  zoom-in neo cursor / zoom-out neo tâm, scale lerp 15%/frame (mượt như app); (3) label theo
  đúng renderer app: fontSize 14 + getSize()/4, font stack ui-sans-serif…, scale = nodeScale
  (co theo √zoom như node), offset (getSize+5)·nodeScale, hover không nhỏ hơn 1/scale;
  textAlpha = clamp(log₂(scale_device) + 1 − fade, 0, 1) (trước thiếu +1 và dpr → label hiện
  muộn 4×); bỏ greedy declutter tự chế (app không có); (4) cạnh dày đúng lineSizeMult DEVICE px
  (trước dày gấp dpr lần), mũi tên fade theo clamp(2·(scale−0.3),0,1), size 2√mult/scale;
  (5) hover fade kiểu app: node/cạnh không nối với node hover mờ dần về alpha 0.2 (lerp 0.9/frame),
  cạnh nối đổi màu highlight; bỏ phóng to 1.25 khi hover (app không phóng); (6) sim.alpha(0.3)
  khi đổi forces (app post alpha .3); thêm hook window.__graphCam cho automated UI test.
  Verify trên Chrome vault thật 5.9k notes: khối cầu + vòng orphan tổ ong, label hiện đúng
  ngưỡng scale ~0.5–1, hover dim chuẩn, console sạch, typecheck + build sạch.
- 2026-06-11: Phase 20 (PRD 0.5) — Graph "Find node": ô search nổi góc trên-trái canvas, keyword
  match trên node đang hiển thị (label/path, AND mọi từ, rank tag-first>prefix>label>path+degree, top 50,
  kind tô màu tag xanh/attachment vàng/unresolved mờ + path phụ); click/Enter → flyTo: camera
  lerp pan+zoom 15%/frame (chung nhịp updateZoom Obsidian) về node ở scale ≥2, setHover highlight
  accent + dim không-liên-kết tới khi di chuột; wheel/drag hủy fly; Esc/clear đóng list. Verify
  CDP vault thật: gõ "docker" 50 kết quả đúng rank, click bay tới node centered scale 2.0, query
  tự xoá, console sạch. Typecheck + build sạch. PRD bump 0.5 (FR-2).
- 2026-06-11: M16.7 — Share dialog per-note + globe badge (phản hồi: "Copy public link" không cho
  biết note đã share). Component `ShareDialog.tsx` (modal): chưa share → nút Create public link;
  đã share → toggle pill bật/tắt, ô URL + Copy, Set/Change password, Delete link. Store thêm
  `shares` cache + `loadShares()` + `shareDialogPath` (load sau login, refresh sau mỗi thao tác);
  Settings → Sharing chuyển sang dùng store nên badge đồng bộ mọi nơi. Context menu file tree và
  menu ⋯ pane đổi item thành "Share…" (icon globe) mở dialog. File tree: note có share enabled hiện
  icon globe màu accent cạnh tên. Icon `globe` thêm vào bộ Lucide. Verify headless Chrome qua CDP
  (MCP bị phiên khác giữ): badge hiện đúng note share + màu accent, menu có "Share…", dialog mở đủ
  controls (URL đúng token, toggle on, Set password…, Delete). Typecheck + build sạch.

## Phase 30 — Halo cinematic (PRD 1.8)
- [x] M30.1 Shared spring tokens, Halo System/Dark/Light, self-hosted Mona Sans, embedded default.
- [x] M30.2 Night graph, folder aggregation, Bézier relations, selection detail, spring search camera, visibility/mobile/reduced-motion guards.
- [x] M30.3 Daily overlays/tab indicator and trusted Hub enter message.
- [x] M30.4 Typecheck, browser desktop/mobile/light/dark/reduced-motion checks, CI deployment and rollback receipt.
- [x] M30.5 Sci-fi layer (PRD 1.9): graph starfield, link pulses, HUD rings round the vault core, lock-on reticle; neon tab indicator/overlays in Halo theme.

### 2026-10-05
- Begin Phase 30 following explicit user authorization to resume the three-service redesign.

- Validation 2026-10-05: `npm run typecheck` passed; graph scene/theme tests 8 passed; Playwright 8 desktop/mobile × dark/light × reduced/normal contexts, 56 checks passed. StrictMode canceled-frame cleanup verified; hidden Pixi tickers stop; user vault content unchanged. CI/deployment pending.

## Phase 31 — Graph 星图 galaxy mode (PRD 2.0, theo yêu cầu người dùng)
- [x] M31.1 `graphMode` persisted switch 「星图 / 关系图」 in the graph tab; Pixi graph unchanged.
- [x] M31.2 Galaxy model (`web/src/lib/galaxyModel.ts`): top-level folders incl. empty, colours, merged 「其他」, note specks, mutual links, layout; unit tests.
- [x] M31.3 Galaxy engine (`web/src/lib/galaxyEngine.ts`): core, jellyfish hubs, arcs, particles, branch fibres; reduced-motion/hidden-tab guards.
- [x] M31.4 `GalaxyView`: glass cards, branch list, note detail, search, phone sheets; zh-CN strings.
- [x] M31.5 Typecheck, tests, browser checks desktop/phone, CI deploy.

## Phase 32 — Neural theme + graph homepage (PRD 2.1)
- [x] M32.1 Neural setting/schema, neutral black tokens and glass/gold chrome, bilingual mono labels.
- [x] M32.2 Graph landing with deep-link precedence and restored tabs, calm empty launcher and note surfaces.
- [x] M32.3 Targeted tests/typecheck/build and browser desktop/phone/reduced-motion checks.
- [x] M32.4 Commit/push, CI image deployment, production theme, rollback and scoped cleanup.

### 2026-10-06 — Phase 32
- Begin Neural theme + Graph homepage under explicit user authorization; preserve note content and existing graph mode.
- Local validation: workspace/URL/conflict targeted tests passed; `npm run typecheck` passed; `NODE_OPTIONS=--max-old-space-size=1536 npm run build` passed (default Node heap limit exhausted; resource-capped retry). Built-app Playwright: 66 checks / 0 failures, desktop 1440, mid 1100, phone 390 and reduced motion. All browser writes blocked; editor/reading use fixture text against real vault graph/tree.
- Production validation/deployment: implementation `be7d783`, Docker Image CI run `37390256021` succeeded; compose pulled/recreated only WebObsidian, container healthy and internal `/healthz` HTTP 200. Authenticated settings patch changed only `ui.theme` (`system` → `neural`); other settings compared equal. Production Neural browser matrix: 70 checks / 0 failures. Galaxy desktop/phone interactions passed 28 checks; reduced-motion/mid follow-up passed 28 checks (split execution after the original combined process was terminated by SIGTERM). No runtime exceptions or overlaps. Public HTTPS health endpoint remains behind the existing auth gate (401 without session).
- Rollback: first restore `ui.theme=system` using the settings API while the new image is running, then `docker tag webobsidian:rollback-pre-neural-20261006 dylanha009/webobsidian:latest` and `cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`. Keep the rollback tag and data volumes. Temporary preview stopped; verification scripts/evidence retained under the runner receipt directory.

## Phase 33 — Cinematic layer (PRD 2.2, theo yêu cầu người dùng)
- [x] M33.1 `ui.effects` setting (schema + Appearance row), `fx-cinematic` gate (theme, reduced motion, calm).
- [x] M33.2 Boot title card (6h throttle, skip, Hub warp), pane materialize on active-path change.
- [x] M33.3 Projector overlays, ambient nebula chrome, light sweeps, phone limits.
- [x] M33.4 Galaxy warp-in + selection shockwaves.
- [x] M33.5 Tests, typecheck/build, browser desktop/phone/reduced-motion checks, CI deploy, rollback.

### 2026-10-07 — Phase 33
- Begin cinematic layer under explicit user request (scheduled cchclaude task); keep editor text static, keep calm/reduced-motion paths.
- Local validation: `npm run typecheck` (server + web) passed; web tests 41/41 (new `cinematic.test.ts`), server tests 24/24; `NODE_OPTIONS=--max-old-space-size=1536 npm run build` passed. Built-app Playwright against the production API with every write intercepted: 51 checks / 0 failures — boot card plays once (6h throttle, decorative, click-through, key skip), galaxy warp + shockwave, pane materialize and clean-up, typing/saving during the scan, opaque static editor text, projector palette/settings, phone, reduced motion / calm / light themes off, Halo dark on, no runtime errors or horizontal overflow.
- Found and fixed during validation: the overscanned nebula widened the page by 12% (phone settings nav became unclickable) → `.app` clips overflow; a drifting nebula under blurred glass halved frame rate on software rendering → nebula lights up once and holds still (note view back to 16.7 ms/frame, same as calm).
- Production: implementation `d1cc180`, Docker Image CI run `37532793498` succeeded; compose pulled/recreated only WebObsidian (running digest `sha256:fdba3a2e…` = CI digest), container healthy, internal `/healthz` HTTP 200, public HTTPS still behind the auth gate (401 without session). `settings.json` untouched: the API serves the schema default `ui.effects = cinematic`. Same browser matrix against production: 51 checks / 0 failures.
- Rollback: turn the layer off without a deploy via Settings → 外观 → 电影特效 → 安静 (`ui.effects = calm`); full rollback `docker tag webobsidian:rollback-pre-fx-20261007 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` (pull_policy is always). Old images keep working with a stored `effects` key (zod strips unknown keys).

## Phase 34 — Galaxy star core & jellyfish (PRD 2.3, theo yêu cầu người dùng)
- [x] M34.1 Star core (plasma body, accretion disk front/back, lensing, corona, prominences, jets, HUD, heartbeat, plasma arcs).
- [x] M34.2 Bioluminescent jellyfish (pulsing bell, meridians, organs, rim lights, tentacles, oral arms, motes, lock-on).
- [x] M34.3 Conduits with data stream, comet packets, surges; branch fibres grow row by row from a splitter node; row hover highlight.
- [x] M34.4 Branch layout hugs the panels on wide screens (`BRANCH_REACH`), unit test.
- [x] M34.5 Typecheck/tests/build, browser checks desktop/FHD/mid/phone/reduced motion, CI deploy, rollback.

### 2026-10-07 — Phase 34
- Local validation: `npm run typecheck` passed; web tests pass (galaxy-model 7/7 incl. new wide/narrow branch layout case); `NODE_OPTIONS=--max-old-space-size=1536 npm run build` passed. Built-app Playwright against the production API with every write intercepted: galaxy suite 56/56 (desktop 1440, mid 1100, phone 390, reduced motion), cinematic suite 51/51. Headless software-rendered frame time unchanged vs. production (desktop median 33 ms, phone 16.7 ms). 1920×1080: card → list gap ~370 px → ~200 px.
- Production: implementation `ffa1bf7`, Docker Image CI run `37625451963` succeeded; compose pulled/recreated only WebObsidian (running image `sha256:a8cb94e4…`, bundle contains the new disk band), container healthy, internal `/healthz` HTTP 200, public HTTPS still behind the auth gate (401 without session). Same browser suites against production with writes intercepted: galaxy 56/56, cinematic 51/51, no runtime errors.
- Rollback: `docker tag webobsidian:rollback-pre-starcore-20261007 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` (pull_policy is always). No settings or data changed.

## Phase 35 — Galaxy planets & Neural-style chrome (PRD 2.4, theo yêu cầu người dùng)
- [x] M35.1 `web/src/lib/galaxyPlanets.ts`: procedural planet textures (6 kinds), star-lit shading, atmosphere, rings, moons; engine swaps jellyfish for planets, adds light streaks, pause and FPS hooks.
- [x] M35.2 `GalaxyView`: legend (reserved width), telemetry, pause/reset, search stats + ⌘K, card planet glyph, floating note rows with fibre nodes, full-note card via `Preview`.
- [x] M35.3 Typecheck/tests/build; browser checks desktop/mid/phone/reduced motion + new-chrome checks; CI deploy; rollback.

### 2026-10-07 — Phase 35
- Local validation: `npm run typecheck` passed; web tests 44/44 (new `galaxy-planets.test.ts`); `NODE_OPTIONS=--max-old-space-size=1536 npm run build` passed. Built-app Playwright against the production API with writes intercepted: galaxy suite 56/56, cinematic suite 51/51, new-chrome suite 12/12 (legend lists all folders and covers none, live FPS, ⌘K focus, pause, legend opens folder, reset, full-note render in light text, no runtime errors). Headless software-rendered frame time unchanged (desktop median 33 ms, phone 16.7 ms).
- Production: implementation `cf3a012`, Docker Image CI run `37630985376` succeeded; compose pulled/recreated only WebObsidian (running image `sha256:04170043…`, bundle contains the new telemetry), container healthy, internal `/healthz` HTTP 200, public HTTPS behind the auth gate (401). Against production with writes intercepted: galaxy 56/56, cinematic 51/51, new-chrome 12/12, no runtime errors.
- Rollback: `docker tag webobsidian:rollback-pre-planets-20261007 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` (that image is `ffa1bf7`, star core + jellyfish). No settings or data changed.

## Phase 36 — Note safety, trustworthy search, foldable layout (PRD 2.5 / FR-17, theo yêu cầu người dùng)
- [x] M36.1 Unsaved text: close/switch save first and load the next note's own text + version; blocked saves keep tab/text/draft with copy/discard/retry; serialized saves; local draft journal (restore/discard); Hub `draft` / `open-note` reasons / `flush` protocol. Tests `web/test/note-safety.test.ts`, `web/test/hub-note.test.ts`.
- [x] M36.2 Agent API append under the per-path write lock + `Idempotency-Key`. Test `server/test/agent-append.test.ts`.
- [x] M36.3 CJK search: Intl.Segmenter + bigrams, versioned/reconciled persisted index, stale-response-safe search panel. Test `server/test/search-cjk.test.ts`.
- [x] M36.4 Foldable / small-tablet layout (600–899px): editor first, sidebars as drawers.
- [x] M36.5 Typecheck + full tests, CI image, deploy, production checks, rollback.

### 2026-12-01 — Phase 36
- M36.1: `closeTab` used to drop unsaved text and point `activePath` at the last tab without loading it (an empty editor that could then be saved over the real note without a version). Now: `contentPath` + `noteLoading` keep text and path together, `closeTab`/`openFile`/`openGraph`/`prepareMove` flush first, `hydrate` loads the next tab when a restored note is gone, `reloadActive` for version restore / discard. Targeted tests: note-safety 14/14, hub-note 5/5, editor-conflict 1/1, workspace-home 3/3.
- M36.2: `PATCH /api/v1/notes/*` was read → join → write without a lock (two quick notes at once lost one — reproduced by the new test against the old route). Now `vault.updateFileText` (per-path lock, `writeTextLocked` shared with `writeFileText`) + `IdempotencyCache` (2000 keys, 1 h). Tests: agent-append 6/6 (24 concurrent appends all land; 6 simultaneous same-key + retry → one line, 5+1 `deduped`; different keys same text → two; key scoped per note and API key; malformed keys ignored).
- M36.3: MiniSearch's default tokenizer kept a whole Chinese sentence as one term (mid-sentence words only matched by luck), and the persisted index was only written by full builds — production's `qmd-index.json` dated from 2026-08-07, so after each restart notes added since then were missing until edited. Now CJK bigrams, `format: 2` + tokenizer id (old file → rebuild), per-note versions + `reconcile()` after restore, debounced persist. On a read-only copy of the real vault (156 notes, 1.8 MB): build 4.0 s, index 2.5 MB, heap 152 MB; 分流 20/20 files (old tokenizer 9), 星核 8/8 (old 7), 屏 28 (old 5), 折叠屏 10/10; restore + reconcile 1.4 s. Tests: search-cjk 5/5 (mid-sentence word, upgrade rebuild, restart catch-up of add/change/delete, Agent API shape).
- M36.4: at 771px the docked ribbon + sidebars left the note ~175px. New `.compact` band (769–899px) reuses the phone drawer system through a shared `.drawers` class (drawer CSS moved out of the 768px media block; phone unchanged), `100dvh`, touch rules (tab close without hover, opaque chrome glass, no endless repaint loops on `(hover: none) and (pointer: coarse)` / ≤767px / reduced motion).
- Local validation (all phases together): `npm run typecheck` server + web clean; web tests 60/60; server tests 35/36 — the one failure is `trusted-proxy-auth.test.mjs`, which imports `server/dist` (needs a build, not done locally); the same test against `src/` passes 3/3. Browser (Playwright, dev servers on a copy of sample-vault, never the real vault): 77/77 — layout 390×844, 373×843, 771×835 and 835×771 (touch), 1024×768, 1440×900 (note column 771/835 px in compact, drawers open over the note and keep typed text, Escape/backdrop close, no document overflow, docked desktop widths unchanged 428/844 px, phone format toolbar present); search (older answers arriving last never replace the newest query, 折叠 vs 折叠屏, failure vs no results); draft journal (text typed right before the frame is removed is kept, offered on reopen, restore saves, entry cleared); close-tab (saves first, remaining tab shows its own text, later edits append); Hub protocol end to end (ready/draft, open-note ok, dirty flip, flush ok, conflict → blocked, open-note `save-blocked` + `holding`, flush `ok:false`, invalid/not-found reasons, save-as-copy resolves).
- Production: implementation `782e7c4` (M36.1), `99107cc` (M36.2), `a2ba00f` (M36.3), `332927d` (M36.4); Docker Image CI run `46698330748` succeeded (manifest `sha256:bd69b912…`). Compose pulled/recreated only WebObsidian; running image `sha256:bd69b912…` = CI digest (before: `sha256:70602747…`), healthy, 0 restarts, no errors in the log. Boot log: `persisted index is from another version; rebuilding` → `/data/qmd-index.json` now format 2 / `intl-segmenter-zh+cjk-bigram/1`, 156 notes, 156 versions. Read-only search through the running server (trusted-proxy header inside the container): 分流 20 hits, 折叠屏 10, 星核 8 — equal to the number of vault files containing each word; response keys unchanged. Without credentials `/api/search`, `/api/v1/search` and the public HTTPS site answer 401. Served bundle contains the draft journal / Hub `save-blocked` / `.app.drawers` code. Nothing was written to the vault.
- Rollback: `docker exec webobsidian rm -f /data/qmd-index.json && docker tag webobsidian:rollback-pre-20261202 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` (pull_policy is always). Deleting the index first matters: the old image would otherwise restore the bigram index (it only checks that it is non-empty) and query it with its old tokenizer, so Chinese search would break; without the file it rebuilds its own. The old image ignores the new Hub messages; local drafts simply stay in the browser's storage.

## Phase 37 — Vault safety and navigation (PRD 2.6 / FR-18, theo yêu cầu người dùng)
- [x] M37.1 Conditional Agent writes, exclusive create/copy/move, server-side history restore, vault availability guard. Tests `agent-note-version`, `files-content-compat`, `history-restore`, `vault-availability`, `vault-compat`.
- [x] M37.2 Rename with incoming-link preview; tabs/drafts/split follow the path. Tests `rename-links` (server + web), `rename-workspace`.
- [x] M37.3 Git sync target checks. Test `git-sync-target`.
- [x] M37.4 Heading/block navigation, AND search fields, note-bound attachments, exact Hub open. Tests `note-actions`, `note-safety`, `search-fields`, `hub-note`.
- [x] M37.5 Review fixes: rename dialog dressed like the other modals, full-screen history/settings on phones, modal text colour in light themes.
- [x] M37.6 CI image, deploy, production checks, rollback.

### 2026-12-10 — Phase 37
- Merged all nine commits of `dot/vault-safety-and-navigation-20261210`. Review found the rename dialog attached to `<body>`, outside the `.theme-*` element that defines every colour variable, with native buttons: it now is a `.modal-bg` dialog with the normal card, so every theme and the cinematic effect apply. Pre-existing phone bug fixed on the way: the desktop size of `.version-history` came after the phone rules, so "Restore this version" was off screen.
- Local validation: typecheck server + web clean; server 74 passed / 1 skipped; web 97/97. Browser on a copy of sample-vault: the Phase 36 suite 77/77, plus rename dialog, outline, attachment bar and history in neural / halo-light / obsidian-light at 1440×900, 771×835 and 390×844.
- Alpine (the runtime image) has no `renameat2` wrapper in musl 3.24; the raw-syscall branch of the move helper was run in that image on an ext4 bind mount: occupied file and occupied empty folder → refused, free target → moved, missing source → reported.
- Production: `32c9aba`, Docker Image CI run `48495803074` succeeded (`sha256:645152f1…`). `/opt/webobsidian/docker-compose.yml` now mounts the vault with `create_host_path: false`; only WebObsidian was recreated: healthy, 0 restarts, 202 notes restored from the existing index (format unchanged), `/api/v1/health` announces `conditionalNoteWrites`, unauthenticated file/git/notes APIs 401, the move helper refuses an occupied target inside the container, the vault's own Git tree stayed clean. Git sync is disabled here, so the new target checks do not affect this deployment.
- Rollback (index format unchanged, nothing to delete): `docker tag webobsidian:rollback-pre-20261210 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`. Roll Bookmark Hub back as well if its todo mirror is in use: the new Hub refuses to mirror to a server without `conditionalNoteWrites`.

## Phase 38 — Dependency security upgrades (maintenance, theo yêu cầu người dùng)
- [x] M38.1 Production dependencies without known advisories where an upgrade exists: in-range fixes (body-parser, proxy-addr, qs via express 4.22.3, multer 2.5, ws 8.23, js-yaml 3.15, dompurify 3.5, @xmldom/xmldom, semver, mermaid 11.17); majors simple-git 4.3 (ambient `GIT_*` variables are no longer passed to Git; the app sets none), zod 4.6 (object sections use `.prefault({})` so missing sections still get nested defaults), katex 0.19 (no app styles target KaTeX classes; `@types/katex` dropped, katex ships types). Tests `settings-schema`, upload case in `files-content-compat`, unusual note names in `git-sync-target`.
- [x] M38.2 CI actions on Node 24 (checkout v7, setup-buildx v4, login v4, build-push v7).
- [x] M38.3 CI image, deploy, production checks, rollback.
- [x] M38.4 Upload keeps non-ASCII file names: multer gets `defParamCharset: 'utf8'` (`server/src/routes/files.ts`; the option exists in multer 2.x but not in `@types/multer`, so the options object is widened locally). Test in `files-content-compat`: a Chinese name with spaces, full-width parentheses and an emoji returns the right path, lands on disk under that name with identical bytes; an ASCII name is unchanged. Fails before the fix (latin1 mojibake).

### 2026-12-17 — Phase 38
- `npm audit --omit=dev`: 14 (3 critical, 7 high) → 2 low. Remaining: KaTeX 0.16 bundled inside mermaid 11 (only exploitable after another prototype pollution; fixed only in mermaid 13, a restructured major). Desktop/dev tooling (electron 33, electron-builder 25, esbuild 0.24) needs majors that cannot be verified here and is not part of the server image; left as is.
- Local validation: typecheck server + web clean; server 78 passed / 1 skipped (LFS, no git-lfs on the host); web 97/97. zod 3 vs 4 parse results compared on synthetic files and the production `settings.json` (in memory, nothing printed): identical.
- Fixed in M38.4 (`84eb10a`): multer decoded multipart file names as latin1 (its default since 1.x), so an attachment dropped with a non-ASCII name was saved under a garbled name. No garbled files existed in the production vault, so no cleanup was needed.
- Production: `d2d92c4`, Docker Image CI run `49936933354` succeeded on the Node 24 actions (`sha256:6e0a50be…`; image contains simple-git 4.3.0, zod 4.6.7, multer 2.5.0, express 4.22.3, KaTeX 0.19.1 bundle). Before deploy, a disposable container from that digest (768 MB, 127.0.0.1 only, copy of sample-vault, temp data, local bare remote): login/wrong password, WebSocket with and without session, create/409/edit/stale 409, upload, search (Latin + Chinese), frontmatter tags, rename, Git sync init/commit/push, pulling a peer commit, history/show/restore, delete to trash; browser at 390×844, 771×835 (touch) and 1440×900: table, code, KaTeX, mermaid, image, `<script>`/`onerror` neutralised, no console errors. Compose pulled/recreated only WebObsidian; memory limit, mounts, environment and compose config unchanged; healthy, 0 restarts; unauthenticated APIs and the public site 401; Hub sign-in bridge (signed ticket → 303 + session, reused ticket 401, `frame-ancestors` = Hub); read-only search 分流 27 / 折叠屏 24 / 星核 19 = files containing each word; same browser matrix against production with every write aborted: 39/39. The vault's Git tree stayed clean.
- Production (M38.4): `84eb10a`, Docker Image CI run `49940528808` succeeded (`sha256:b221b462…`). Local validation: server typecheck clean; server 79 passed / 1 skipped (LFS). Before deploy, a disposable container from that digest (768 MB, 127.0.0.1 only on a port other than production's, copy of sample-vault, temp data): real multipart uploads of `会议 纪要（终稿）📎.pdf` and an ASCII name returned the right paths, showed up under those names on disk and in the file tree, downloaded byte-identical; unauthenticated upload 401; container and temp files removed. Compose pulled/recreated only WebObsidian; healthy, 0 restarts, running image = CI digest, no errors in the log, public site and unauthenticated API 401, compiled `routes/files.js` contains `defParamCharset`. Nothing was written to the production vault; its Git state (HEAD and the two pre-existing unrelated working-tree edits) was identical before and after the deploy.
- Rollback: `docker tag webobsidian:rollback-pre-20261217b dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` returns to `d2d92c4` (`sha256:6e0a50be…`, before M38.4). `webobsidian:rollback-pre-20261217` is still kept for going back to `32c9aba` (before Phase 38) with the same command. Index and settings formats unchanged.

## Phase 39 — Galaxy-only graph and workspace star core (PRD 2.7 / FR-19, theo yêu cầu người dùng)
- [x] M39.1 Remove the Pixi 关系图: `GraphView.tsx`, `graphScene.ts`, `graphFx.ts` and their tests, the mode switch, `graphMode`/`graphSettings` state and persistence, graph-only CSS and i18n strings, `pixi.js` / `d3-force` (+ types). Tab labelled 知识星图 / Galaxy. Test `workspace-home` (old saved graph keys ignored).
- [x] M39.2 Star core in the cinematic layer (`cinematic.css`): still editor-area layer (core, corona, orbits, starfield; phone variant), transparent note surfaces over it, header filament, status-bar core, empty-launcher core with orbit (animation off for touch / ≤767px / reduced motion).
- [x] M39.3 Typecheck + tests, browser checks, CI image, deploy, production checks, rollback.

### 2026-12-20 — Phase 39
- Why remove rather than restyle: the galaxy already draws every real wikilink (mutual in gold) and folder → note navigation, the right sidebar lists backlinks/outgoing per note, and the 关系图 was a second graph with its own settings panel in a flat style that matched nothing else. Removing it also drops Pixi from the bundle.
- Local validation: typecheck server + web clean; web 91/91 (97 before minus the 6 deleted graph-fx / graph-scene tests; `workspace-home` now asserts old `graphMode` is ignored). Browser on a copy of sample-vault (dev servers, never the real vault) at 1440×900, 1024×768, 771×835 / 835×771 / 373×843 / 390×844 (touch): star-core layer present and note surfaces transparent, no horizontal overflow, graph tab has no mode switch / Pixi view and is titled 知识星图; empty launcher core visible, orbit animates on desktop and is off on touch; reduced motion → no layer, editor opaque (`rgb(8, 8, 8)`).
- Production: `4dc21ca`, Docker Image CI run `50605571905` succeeded (manifest `sha256:c31a872b…`). Compose pulled/recreated only WebObsidian (before: `sha256:b221b462…`); running image = CI digest, healthy, 0 restarts, no errors in the log; unauthenticated `/api/files` and the public site 401; served CSS contains `fx-orbit`, no `graph-mode-switch`, no Pixi in any JS chunk. Read-only browser pass against production with every write aborted (none attempted) at 1440×900, 771×835 and 390×844 (touch): one galaxy, no switch/Pixi view, cinematic on, no page errors, no overflow; a real note renders over the star core.
- Rollback: `docker tag webobsidian:rollback-pre-20261220 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` returns to `84eb10a` (`sha256:b221b462…`). Index and settings formats unchanged; old images read the workspace state without `graphMode` as the galaxy default.

## Phase 40 — Daylight star core and a light Hub (PRD 2.8 / FR-20, theo yêu cầu người dùng)
- [x] M40.1 `themePrefInHub`: Neural → Halo light while the Hub is light (test `hub-theme`); settings hint updated.
- [x] M40.2 `cinematicOn` allows Halo light (test `cinematic`); daylight palette at the end of `cinematic.css`, colours only.
- [x] M40.3 Galaxy by day: inverted scene (`galaxy.css`), pearl star body drawn for it (`drawStarBody`).
- [x] M40.4 The sign-in / new-password title took the boot shell's near-white colour on a light card; `.login-screen` now sets the text colour.
- [x] M40.5 CI image, deploy, production checks, rollback.

### 2026-12-22 — Phase 40
- Local validation: typecheck server + web clean; web 92/92. Browser on a copy of sample-vault inside a stand-in Hub page at 1440×900, 771×835 and 390×844: Neural shows as Halo light under a light Hub, `postMessage` to neural brings the black-and-gold theme back without a reload, no page errors.
- Production: `c248d99`, Docker Image CI run `50953109665` succeeded (`sha256:32a66010…`). Only WebObsidian was recreated: healthy, 0 restarts, `/api/files` 401 unauthenticated, served CSS has the daylight rules. In the real Hub (light → dark → light) the frame went Halo light → Neural → Halo light.
- Rollback: `docker tag webobsidian:rollback-pre-20261222 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` returns to `4dc21ca` (`sha256:c31a872b…`). Index and settings formats unchanged.

## Phase 41 — A galaxy drawn for daylight (PRD 2.9 / FR-21, theo yêu cầu người dùng)
- [x] M41.1 `galaxyPalette.ts` (NIGHT / DAY); `galaxyEngine.ts` and `galaxyPlanets.ts` take colours and blend mode from it; pearl star body; the inversion filter is gone.
- [x] M41.2 `dayColor` for folder colours (test `galaxy-model`); `GalaxyView` follows the theme class and hands both to the engine.
- [x] M41.3 `galaxy.css` greys, lines and glass become `--gx-*` variables with a daylight set; search box width with a folder open.
- [x] M41.4 Typecheck + tests, browser checks, CI image, deploy, production checks, rollback.
- Tests: typecheck clean, web 93/93. Night scene compared pixel by pixel with `dda3547` (reduced motion): identical frames on desktop and phone; the only differences also appear between two runs of the old build.
- Production: `b68c492`, Docker Image CI run `50960419698` succeeded (`sha256:86d766ae…`). Only WebObsidian was recreated: healthy, 0 restarts, `/healthz` 200, `/api/files` 401 unauthenticated, no `invert(1)` in the served CSS. In the real Hub at 1720×900, 771×835 and 390×844 the galaxy followed light → dark → light with no page errors.
- Rollback: `docker tag webobsidian:rollback-pre-20261222b dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` returns to `c248d99` (`sha256:32a66010…`). Index and settings formats unchanged.

## Phase 42 — One light palette (PRD 2.10 / FR-22, theo yêu cầu người dùng)
- [x] M42.1 Halo light tokens, daylight chrome and note pane (`halo.css`, `cinematic.css`).
- [x] M42.2 Daylight galaxy: `DAY` palette and `--gx-*` surfaces (`galaxyPalette.ts`, `galaxy.css`).
- [x] M42.3 CI image, deploy, production checks, rollback.
- Tests: galaxy tests 11/11 locally; no local typecheck or full web suite this time.
- Production: `c858119`, Docker Image CI run `50972349385` succeeded (`sha256:38f8fe4e…`). Only WebObsidian was recreated: healthy, 0 restarts, `/healthz` 200, `/api/files` 401 unauthenticated. In the real Hub the light galaxy was checked at 1440×900, 771×835 and 390×844 with no page errors; the dark galaxy at 1440×900 looks the same as before.
- Rollback: `docker tag webobsidian:rollback-pre-20261222c dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` returns to `b68c492` (`sha256:86d766ae…`). Index and settings formats unchanged.

## Phase 43 — The Hub's light ring lands on the core (PRD 2.11 / FR-23, theo yêu cầu người dùng)
- [x] M43.1 `hubBeacon.ts` answers the Hub's `beacon` question from the galaxy's layout (test `hub-beacon`).
- [x] M43.2 The entrance flash grows from the core; a hidden frame keeps its layout.
- [x] M43.3 CI image, deploy, production checks, rollback.
- Tests: web typecheck clean, web 97/97. In a local Hub with this app on a copy of sample-vault the ring's centre and the core differ by at most 1px at 1440×900, 771×835 and 390×844.
- Production: `ba94616`, Docker Image CI run `50979296264` succeeded (`sha256:23b81ffb…`). Only WebObsidian was recreated: healthy, 0 restarts, `/healthz` 200, `/api/files` 401 unauthenticated. In the real Hub (`a63f951`) the ring landed within 1px of the core on a cold entry and on a switch from chat, at 1720×900 with the legend (light and dark), 771×835 and 390×844; no page errors.
- Rollback: `docker tag webobsidian:rollback-pre-20261222d dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian` returns to `c858119` (`sha256:38f8fe4e…`). The Hub then lands in the middle of its stage again.

## Phase 44 — Starcore Light v1 (PRD 2.12 / FR-24, theo yêu cầu người dùng)
- [x] M44.1 Starcore Light v1 design tokens & light workspace stylesheet (`starcore-light.css`, `halo.css`, `obsidian.css`, `main.tsx`).
- [x] M44.2 Restrained daylight cinematic layer & indigo daylight galaxy (`cinematic.css`, `galaxy.css`, `galaxyPalette.ts`).
- [x] M44.3 Component interaction, roving keyboard accessibility, Settings close/Esc/retry & icon-paired semantic statuses (`Icon`, `Workspace`, `FileTree`, `SearchPanel`, `Settings`, `Login`, `ForceChangePassword`, `NoteNotice`, `rovingFocus.ts`, `i18n.ts`).
- [x] M44.4 Typecheck, targeted unit tests (`starcore-light.test.ts`, `roving-focus.test.ts`) & sample-vault multi-viewport browser checks.
- [x] M44.5 CI image build & production deployment (`1effedb`, deployed by the team coordinator).
- [x] M44.6 Follow-up: tab-bar controls centred on the tab title line; saved settings survive a failed post-save refresh (the PUT response is applied first).
- Tests: `npm run typecheck` (server + web) clean; unit tests 128/128 (web 109 + server 19); headless Chromium CDP on a temp copy of `sample-vault`: all 15 scenarios (9 `--sc-*` tokens, pure white note pane without `editor-area::before` bg, `.tree-row.active.selected`, single-tabstop tree/tab roving focus + 2px focus ring, split `.pane.is-active` + `PageDown` scroll, shortcuts, search normal/empty/500+Retry, Settings 500+Retry/validation icon/Esc layering/IME, canvas+rename keyboard non-interference, 409 save conflict notice, empty launcher & reduced motion, daylight galaxy, 6 viewports `390×844` / `373×843` / `771×835` / `835×771` / `1024×768` / `1440×900` zero overflow, Hub `#hub_theme=light` iframe keeping `ui.theme=neural`, and 100% baseline match on `halo-dark`/`obsidian-light`/`obsidian-dark`/`neural`). Screenshots in `.halo/screenshots/`.
- Review round 1 re-verification: typecheck clean; unit tests 129/129 (web 110 + server 19); headless Chromium on a temp copy of `sample-vault` (1440×900, touch 771×835 and 390×844): checked/unchecked task boxes in live, reading and split preview, focus rings, Settings focus trap and post-save refresh failure, boot/warp/fade off on touch, single tree tab stop after collapse-all, ArrowDown in a 3000-file folder 29–102 ms (dev build).

## Phase 45 — The Hub can ask what is at a spot (PRD 2.13 / FR-25, theo yêu cầu người dùng)
- [x] M45.1 `hubDesign.ts` answers the Hub's `design` question (test `hub-design`); `docs/DESIGN_REQUEST.md`.
- [x] M45.2 CI image, deploy, production checks, rollback.
- Tests: in a local Hub with this app on a copy of sample-vault, 25 spots at each of 1440×900, 771×835 and 390×844 were outlined exactly on the element there.
- Checks: web typecheck clean, web 112/112. Production: `f29a5df`, Docker Image CI run `51552376297` succeeded (`sha256:4f85c75f…`); healthy, 0 restarts; asked from the live Hub's origin, the running container answered.
- Rollback: `docker tag webobsidian:rollback-pre-20261224 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`.

## Phase 46 — Uploads never replace a file (PRD 2.14 / FR-1, theo yêu cầu người dùng)
- [x] M46.1 `vault.createFileBuffer` replaces `writeFileBuffer`: exclusive create, a taken name gets the next free number (tests `vault-compat`, `files-content-compat`).
- [x] M46.2 CI image, deploy, production checks.
- Checks: server typecheck clean, server 80 passed / 1 skipped. Production: `4176585`, Docker Image CI run `51569414314` succeeded (`sha256:2993903b…`); before deploy a disposable container from that image with a temporary vault stored two `image.png` uploads as `image.png` and `image 1.png`; live container healthy, 0 restarts.
- Rollback: `docker tag webobsidian:rollback-pre-20261224 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`.

## Phase 47 — The image says which commit it is (theo yêu cầu người dùng)
- [x] M47.1 Docker Image CI labels the image `org.opencontainers.image.revision=<commit>`; the server's `/runs` and release checks compare it with `origin/main`.
- [x] M47.2 CI image, deploy, production checks.
- No application code changed. Production: `395d8f3`, Docker Image CI run `51721994394` succeeded (`sha256:761896d3…`); the running container's label is that commit, healthy, 0 restarts, `/healthz` 200, `/api/files` 401 unauthenticated.
- Rollback: `docker tag webobsidian:rollback-pre-20261225 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`.

## Phase 48 — Design requests start from a reference (theo yêu cầu người dùng)
- [x] M48.1 `docs/DESIGN_REQUEST.md`: before drawing the three variants, look at one or two matching pages of the reference sites and say what was borrowed; layout only, never code or colours.
- Documentation only: no application code changed, nothing to deploy.

## Phase 49 — Starcore Light v2 (PRD 2.15 / FR-26, theo yêu cầu người dùng)
- [x] M49.1 Tokens and derived tints in `starcore-light.css`, `halo.css`, `cinematic.css`, `galaxy.css`; `--sc-gold`; porcelain plates behind the empty state and the galaxy.
- [x] M49.2 `DAY` palette and the pearl core's rim; `NIGHT` untouched (byte-for-byte test).
- [x] M49.3 CI image, deploy, production checks.
- Checks: web typecheck clean, web 112/112. Production: `34338a3`, Docker Image CI run `52276921459` succeeded; healthy, 0 restarts, `/healthz` 200.
- Rollback: `docker tag webobsidian:rollback-pre-20261228 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`.

## Phase 50 — Starcore Light v3 (PRD 2.16 / FR-27, theo yêu cầu người dùng)
- [x] M50.1 Sapphire core (`drawSapphire`), lens and haze in the `DAY` palette; `NIGHT` untouched (byte-for-byte test).
- [x] M50.2 Galaxy mark and folder cards in `galaxy.css`.
- [x] M50.3 CI image, deploy, production checks.
- Checks: web typecheck clean, web 112/112. Production: `f393fa3`, Docker Image CI run `52287744415` succeeded; healthy, 0 restarts, `/healthz` 200.
- Rollback: `docker tag webobsidian:rollback-pre-starcore-v3 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`.

## Phase 51 — Starcore Light v4 (PRD 2.17 / FR-28, theo yêu cầu người dùng)
- [x] M51.1 One focus style for text fields and the command palette in `starcore-light.css`.
- [x] M51.2 Callouts (Live Preview and Reading view), trash dialog height, disabled danger button.
- [x] M51.3 CI image, deploy, production checks.
- Checks: web typecheck clean, web 112/112. Production: `d3552af`, Docker Image CI run `52298220204` succeeded; healthy, 0 restarts, `/healthz` 200.
- Rollback: `docker tag webobsidian:rollback-pre-starcore-v4 dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`.

## Phase 52 — A deployed page refreshes itself (PRD 2.18 / FR-29, theo yêu cầu người dùng)
- [x] M52.1 Rules in `autoReload.ts`, wiring in `appUpdate.ts`, notice in `App.tsx`; Hub messages `idle` / `reloading`.
- [x] M52.2 `/ws` reconnects by itself (`liveSocket.ts`).
- [x] M52.3 CI image, deploy, production checks.
- Checks: web typecheck clean, web 120/120. Production: `1507e0e`, Docker Image CI run `52482079470` succeeded; healthy, 0 restarts. In a browser against the live build with a faked newer build: an idle page reloaded once and came back to its note and scroll position; an unsaved note was left alone and showed the notice.
- Rollback: `docker tag webobsidian:rollback-pre-autoreload dylanha009/webobsidian:latest && cd /opt/webobsidian && docker compose up -d --no-deps --pull never webobsidian`.
