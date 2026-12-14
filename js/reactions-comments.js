// ════════════════════════════════════
// PHÒNG ĐỌC SỐ 0 — Reaction + Bình luận theo CHƯƠNG
// Reaction: GET/POST /api/views (gộp chung với API lượt xem truyện, xem
// ghi chú trong api/views.js — do giới hạn 12 Serverless Functions/Vercel Hobby).
// Comment: GET/POST /api/comments, khóa theo chapter_id thay vì postUrl của Blogger.
// Hỗ trợ: thông báo sau khi react, trả lời bình luận (reply lồng nhau).
// ════════════════════════════════════

window.initReactionsComments = function initReactionsComments() {
  const ctx = window.PDS_REACT_CTX;
  if (!ctx || !ctx.chapter_id) return;

  const CHAPTER_KEY = `${ctx.novel_slug}/${ctx.chapter_id}`; // khóa ổn định, duy nhất theo chương
  const CHAPTER_TITLE = document.getElementById('ch-title')?.textContent || '';

  const reactRow   = document.getElementById('reactionsRow');
  const reactMsgEl = document.getElementById('reactionMsg');
  const commentForm= document.getElementById('commentForm');
  const nameEl     = document.getElementById('commentName');
  const bodyEl     = document.getElementById('commentContent');
  const submitBtn  = document.getElementById('commentSubmitBtn');
  const listEl     = document.getElementById('commentList');

  // ─────────────────────────────
  // REACTIONS
  // ─────────────────────────────
  const RE = { love: '❤️', fire: '🔥', cry: '😭', shock: '😱', star: '⭐' };
  const RE_MSG = {
    love:  '❤️ Lữ khách đã thả tim cho truyện này!',
    fire:  '🔥 Cháy khét lẹt rồi!',
    cry:   '😭 Lữ khách đã khóc cùng nhân vật!',
    shock: '😱 Cốt truyện gây sốc thật sự!',
    star:  '⭐ Lữ khách đánh giá 5 sao!',
  };
  const RK = 'pds_react_voted_' + CHAPTER_KEY.replace(/\W+/g, '_');

  function getVoted() { try { return localStorage.getItem(RK) || null; } catch { return null; } }
  function saveVoted(t) { try { localStorage.setItem(RK, t); } catch {} }

  function showReactionMsg(type) {
    if (!reactMsgEl) return;
    const msg = RE_MSG[type];
    if (!msg) { reactMsgEl.classList.remove('show'); return; }
    reactMsgEl.textContent = msg;
    reactMsgEl.classList.add('show');
  }

  function renderReactions(counts, voted) {
    if (!reactRow) return;
    reactRow.innerHTML = Object.keys(RE).map(type => `
      <button class="reaction-btn${voted === type ? ' active' : ''}" data-type="${type}" ${voted ? 'disabled' : ''}>
        <span class="reaction-emoji">${RE[type]}</span>
        <span class="reaction-count" id="rc-${type}">${(counts && counts[type]) || 0}</span>
      </button>`).join('');

    reactRow.querySelectorAll('.reaction-btn').forEach(btn => {
      btn.addEventListener('click', () => doReact(btn.dataset.type));
    });

    if (voted) showReactionMsg(voted);
  }

  function doReact(type) {
    if (getVoted()) return;
    saveVoted(type);
    renderReactions(currentCounts, type);
    showReactionMsg(type);
    fetch('/api/views', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ post: CHAPTER_KEY, type }),
    })
      .then(r => r.json())
      .then(d => { currentCounts = d.counts || {}; renderReactions(currentCounts, type); })
      .catch(() => {});
  }

  let currentCounts = null;
  function fetchReactions() {
    fetch(`/api/views?post=${encodeURIComponent(CHAPTER_KEY)}`)
      .then(r => r.json())
      .then(d => { currentCounts = d.counts || {}; renderReactions(currentCounts, getVoted()); })
      .catch(() => renderReactions(null, getVoted()));
  }

  // ─────────────────────────────
  // COMMENTS (hỗ trợ trả lời — reply lồng 1 cấp)
  // ─────────────────────────────
  function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function timeAgo(ts) {
    const m = Math.floor((Date.now() - Number(ts)) / 60000);
    if (m < 1) return 'vừa xong';
    if (m < 60) return m + ' phút trước';
    const h = Math.floor(m / 60);
    return h < 24 ? h + ' giờ trước' : Math.floor(h / 24) + ' ngày trước';
  }
  function initials(n) {
    return String(n || '?').trim().split(/\s+/).map(w => w[0] || '').join('').toUpperCase().slice(0, 2) || '?';
  }

  // id an toàn để gắn vào DOM (data-attrs)
  function safeId(id) { return String(id ?? '').replace(/[^a-zA-Z0-9_-]/g, ''); }

  let allComments = [];
  let openReplyId = null; // id bình luận đang mở form trả lời

  function buildTree(items) {
    const byId = new Map();
    items.forEach(c => byId.set(String(c.id), { ...c, replies: [] }));
    const roots = [];
    byId.forEach(c => {
      const pid = c.parentId ? String(c.parentId) : null;
      if (pid && byId.has(pid)) byId.get(pid).replies.push(c);
      else roots.push(c);
    });
    roots.sort((a, b) => b.ts - a.ts);
    roots.forEach(r => r.replies.sort((a, b) => a.ts - b.ts));
    return roots;
  }

  function renderComment(c, isReply) {
    const sid = safeId(c.id);
    const adminBadge = c.isAdmin ? '<span class="comment-admin-badge">Quản thư</span>' : '';
    const replyBtn = isReply ? '' : `<div class="comment-actions"><button class="comment-reply-btn" data-reply="${sid}">Trả lời</button></div>`;
    const replyForm = (!isReply && openReplyId === String(c.id)) ? `
      <form class="reply-form" data-reply-form="${sid}">
        <input type="text" class="reply-name" placeholder="Tên hiển thị..." maxlength="40" required/>
        <textarea class="reply-body" placeholder="Viết trả lời..." maxlength="1000" required></textarea>
        <div class="reply-form-actions">
          <button type="button" class="btn-cancel" data-cancel-reply="${sid}">Huỷ</button>
          <button type="submit" class="btn-send">Gửi</button>
        </div>
      </form>` : '';

    const repliesHtml = (c.replies && c.replies.length)
      ? `<div class="comment-replies">${c.replies.map(r => renderComment(r, true)).join('')}</div>`
      : '';

    return `
      <div class="comment-item" data-comment-id="${sid}">
        <div class="comment-item-head">
          <span class="comment-author">${esc(initials(c.name))} · ${esc(c.name)}</span>
          ${adminBadge}
          <span class="comment-time">${timeAgo(c.ts)}</span>
        </div>
        <div class="comment-body">${esc(String(c.body || '').replace(MARK, ''))}</div>
        ${replyBtn}
        ${replyForm}
        ${repliesHtml}
      </div>`;
  }

  function countAll(items) {
    return items.reduce((n, c) => n + 1 + countAll(c.replies || []), 0);
  }

  // ─────────────────────────────
  // BÌNH LUẬN ĐOẠN
  // Lưu chung với bình luận chương, thêm thẻ ở đầu nội dung: [[doan:số|mã|trích]]
  // ─────────────────────────────
  const MARK = /^\[\[doan:(\d+):([a-z0-9]+)\|([^\]|]*)\]\]\s*/;
  let paras = [];
  let openPara = null; // đoạn đang mở khung bình luận
  const byPara = new Map();

  function hashText(t) {
    let h = 5381;
    const s = t.replace(/\s+/g, ' ').trim();
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  const snippet = t => t.replace(/[\[\]|\n]/g, ' ').trim().slice(0, 80);
  const marker = p => `[[doan:${p.i}:${p.hash}|${snippet(p.text)}]]\n`;

  // Tìm lại đoạn: đúng vị trí trước, nếu chương đã sửa thì tìm theo nội dung.
  function findPara(i, hash) {
    return (paras[i] && paras[i].hash === hash) ? paras[i] : paras.find(p => p.hash === hash);
  }

  function initParagraphs() {
    paras = [...document.querySelectorAll('#story-content p:not(.error-msg):not(.loading)')]
      .map((el, i) => ({ el, i, text: el.textContent, hash: hashText(el.textContent) }));
    paras.forEach(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pc-bubble';
      b.setAttribute('aria-label', 'Bình luận đoạn này');
      b.textContent = '💬';
      b.addEventListener('click', e => { e.stopPropagation(); openPanel(p); });
      p.el.appendChild(b);
      p.bubble = b;
    });
  }

  // Tách bình luận chương và bình luận đoạn (trả lời đi theo bình luận gốc).
  function splitComments(tree) {
    byPara.clear();
    const chapter = [];
    tree.forEach(root => {
      const m = MARK.exec(root.body || '');
      const p = m && findPara(Number(m[1]), m[2]);
      if (p) {
        if (!byPara.has(p)) byPara.set(p, []);
        byPara.get(p).push(root);
      } else chapter.push(root); // không còn tìm thấy đoạn thì hiện ở cuối chương
    });
    return chapter;
  }

  const panel = document.createElement('div');
  panel.className = 'pc-panel';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="pc-head"><strong></strong><button type="button" class="pc-close" aria-label="Đóng">✕</button></div>
    <blockquote class="pc-quote"></blockquote>
    <div class="pc-list comment-list"></div>
    <form class="comment-form pc-form">
      <input type="text" placeholder="Tên hiển thị..." maxlength="40" required/>
      <textarea placeholder="Bình luận đoạn này..." maxlength="1000" required></textarea>
      <button type="submit">Gửi bình luận</button>
    </form>`;
  // Đặt ngoài #reader vì #reader có "contain: layout", làm position:fixed bị sai chỗ.
  document.body.appendChild(panel);
  const pcList = panel.querySelector('.pc-list');
  const pcForm = panel.querySelector('.pc-form');

  function openPanel(p) {
    openPara?.el.classList.remove('pc-active');
    openPara = p;
    openReplyId = null;
    p.el.classList.add('pc-active');
    panel.querySelector('.pc-quote').textContent = p.text;
    pcForm.reset();
    pcForm.querySelector('button').disabled = false;
    pcForm.querySelector('button').textContent = 'Gửi bình luận';
    const reader = document.getElementById('reader');
    if (reader) { // lấy màu theo nền đang đọc (sáng / vàng / tối)
      const cs = getComputedStyle(reader);
      ['--bg-bar', '--text', '--text-muted', '--text-light', '--accent', '--accent-soft', '--border', '--border-med']
        .forEach(v => panel.style.setProperty(v, cs.getPropertyValue(v)));
    }
    panel.hidden = false;
    document.body.classList.add('pc-open');
    renderComments(allComments);
  }
  function closePanel() {
    openPara?.el.classList.remove('pc-active');
    openPara = null;
    panel.hidden = true;
    document.body.classList.remove('pc-open');
  }
  panel.querySelector('.pc-close').addEventListener('click', closePanel);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
  pcForm.addEventListener('submit', e => {
    e.preventDefault();
    const name = pcForm.querySelector('input').value.trim();
    const body = pcForm.querySelector('textarea').value.trim();
    if (name && body) submitComment(name, marker(openPara) + body, null, pcForm);
  });

  // Mở thẳng đoạn khi vào từ trang quản trị (…#doan=mã).
  let hashDone = false;
  function openFromHash() {
    if (hashDone) return;
    hashDone = true;
    const m = /^#doan=([a-z0-9]+)$/.exec(location.hash);
    const p = m && paras.find(x => x.hash === m[1]);
    if (p) { p.el.scrollIntoView({ block: 'start' }); openPanel(p); }
  }

  function renderComments(items) {
    if (!listEl) return;
    allComments = items;
    const chapter = splitComments(buildTree(items));
    const total = countAll(chapter);
    const countEl = document.querySelector('.novel-comments h2');
    if (countEl) countEl.textContent = `✦ Bình luận chương này (${total})`;
    listEl.innerHTML = chapter.length
      ? chapter.map(c => renderComment(c, false)).join('')
      : '<div class="empty-msg">Chưa có bình luận nào cho chương này. Hãy là người đầu tiên!</div>';
    bindReplies(listEl);

    paras.forEach(p => {
      const n = countAll(byPara.get(p) || []);
      p.bubble.textContent = n ? `💬 ${n}` : '💬';
      p.bubble.classList.toggle('has', n > 0);
    });
    if (openPara) {
      const roots = byPara.get(openPara) || [];
      panel.querySelector('.pc-head strong').textContent = `Bình luận đoạn (${countAll(roots)})`;
      pcList.innerHTML = roots.length
        ? roots.map(c => renderComment(c, false)).join('')
        : '<div class="empty-msg">Chưa có bình luận cho đoạn này.</div>';
      bindReplies(pcList);
    }
  }

  function bindReplies(box) {
    box.querySelectorAll('[data-reply]').forEach(btn => {
      btn.addEventListener('click', () => {
        openReplyId = openReplyId === btn.dataset.reply ? null : btn.dataset.reply;
        renderComments(allComments);
      });
    });
    box.querySelectorAll('[data-cancel-reply]').forEach(btn => {
      btn.addEventListener('click', () => { openReplyId = null; renderComments(allComments); });
    });
    box.querySelectorAll('[data-reply-form]').forEach(form => {
      form.addEventListener('submit', e => {
        e.preventDefault();
        const parentId = form.dataset.replyForm;
        const name = form.querySelector('.reply-name').value.trim();
        const body = form.querySelector('.reply-body').value.trim();
        if (!name || !body) return;
        submitComment(name, body, parentId, form);
      });
    });
  }

  function fetchComments() {
    if (listEl && !allComments.length) listEl.innerHTML = '<div class="empty-msg">Đang tải bình luận...</div>';
    fetch(`/api/comments?postUrl=${encodeURIComponent(CHAPTER_KEY)}`)
      .then(r => r.json())
      .then(d => { renderComments(d.ok ? (d.data || []) : []); openFromHash(); })
      .catch(() => renderComments([]));
  }

  function submitComment(name, body, parentId, formEl) {
    const btn = formEl ? formEl.querySelector('.btn-send, button[type="submit"]') : submitBtn;
    if (btn) { btn.disabled = true; btn.textContent = formEl ? 'Đang gửi...' : 'Đang gửi...'; }

    const payload = { postUrl: CHAPTER_KEY, postTitle: CHAPTER_TITLE, name, body };
    if (parentId) payload.parentId = parentId;

    fetch('/api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(r => r.json())
      .then(d => {
        if (d.ok) {
          if (formEl) {
            openReplyId = null;
            if (formEl === pcForm) { pcForm.querySelector('textarea').value = ''; btn.disabled = false; btn.textContent = 'Gửi bình luận'; }
          } else {
            if (nameEl) nameEl.value = '';
            if (bodyEl) bodyEl.value = '';
          }
          fetchComments();
        } else {
          if (btn) { btn.disabled = false; btn.textContent = formEl ? 'Gửi' : 'Gửi bình luận'; }
          alert('Lỗi gửi bình luận: ' + (d.reason || 'unknown'));
        }
      })
      .catch(() => {
        if (btn) { btn.disabled = false; btn.textContent = formEl ? 'Gửi' : 'Gửi bình luận'; }
        alert('Không kết nối được. Vui lòng thử lại.');
      });
  }

  commentForm?.addEventListener('submit', e => {
    e.preventDefault();
    const name = (nameEl?.value || '').trim();
    const body = (bodyEl?.value || '').trim();
    if (!name || !body) {
      if (!name) nameEl?.focus(); else bodyEl?.focus();
      return;
    }
    submitComment(name, body, null, null);
  });

  initParagraphs();
  fetchReactions();
  fetchComments();
};
