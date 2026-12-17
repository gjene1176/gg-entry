// T600：スマホで編成（サポーター・ユニット1〜5・キャラ1〜5）を検索して選び、Google フォームに「編成コード」として送るページ。
//   サーバーは使わない。送るときはフォームの「事前入力した URL」を開き、応募者がフォームの送信を押す。
//   編成コードの形（tools/entry_form/entry_code.py が読む）：
//     【G-GEN応募コード v1】
//     S:<サポーターID> <名前>
//     <配置1〜5>:<ユニットID>/<キャラID> <ユニット名>／<キャラ名>
//   名前は人が読むためだけ。取り込みは ID だけを見る。
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const D = window.ENTRY_DATA, CF = window.ENTRY_CONFIG || {};
  const U = new Map(D.units.map(u => [u.id, u])), C = new Map(D.chars.map(c => [c.id, c])), S = new Map(D.sups.map(s => [s.id, s]));
  const SDU = new Set(D.sdUnits), SDC = new Set(D.sdChars);
  const HEAD = '【G-GEN応募コード v1】';
  const TYPE1 = t => (t || '').replace(/型$/, '');

  // 検索：ひらがな→カタカナ・全角半角・大文字小文字・空白と「・」を無視
  const norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)).replace(/[\s・･\-ー＝=]/g, '');
  D.units.forEach(u => u.q = norm(u.name + ' ' + u.key));
  D.chars.forEach(c => c.q = norm(c.name + ' ' + c.key));
  D.sups.forEach(s => s.q = norm(s.name + ' ' + s.key));

  // ---------- 入力（localStorage） ----------
  const LS = 'ggEntry.v1';
  const blank = () => ({ sup: null, rows: [1, 2, 3, 4, 5].map(() => ({ unit: null, char: null })) });
  let ST = (() => { try { const j = JSON.parse(localStorage.getItem(LS) || 'null'); if (j && j.rows && j.rows.length === 5) return j; } catch (e) { } return null; })() || blank();
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(ST)); } catch (e) { } };
  // キャラ：選んでいなければ紐づくキャラ
  const charOf = r => r.char ? C.get(r.char) : (r.unit && U.get(r.unit) && U.get(r.unit).char ? C.get(U.get(r.unit).char) : null);
  const canRide = (u, c) => !u || !c || c.id === u.char || (!SDU.has(u.id) && !SDC.has(c.id));
  const sdWhy = (u, c) => canRide(u, c) ? '' : SDU.has(u.id) ? 'SDガンダムのユニットには紐づくキャラしか乗れない' : 'SDガンダムのキャラはほかのユニットに乗れない';

  // ---------- 表示 ----------
  $('ttl').textContent = CF.title || 'マスリ編成 応募ページ'; document.title = $('ttl').textContent;
  // 受付の締切（config.js の closeAt）。過ぎたら送る・コードのコピーを止める。開いたままでも締切で切り替わる
  const closeT = CF.closeAt ? Date.parse(CF.closeAt) : NaN;
  const closed = () => Date.now() >= closeT;
  const CLOSED_MSG = '応募の受付は終了しました。たくさんのご応募ありがとうございました。';
  $('lead').textContent = CF.note || '';
  const lim = document.createElement('p'); lim.id = 'limit'; lim.style.cssText = 'font-weight:bold;margin:4px 0';
  if (CF.closeAt) $('lead').before(lim);
  const hasForm = !!(CF.formUrl && CF.entryCode);
  $('howto').textContent = hasForm ? '「フォームを開いて送る」を押すと、中身が入った Google フォームが開きます。フォームの「送信」を押すと応募が済みます。'
    : '（フォームの準備中：今は編成コードをコピーして、案内された所に貼ってください）';
  if (!hasForm) $('send').textContent = '編成コードをコピー';
  // T695：画像は使わない。名前と〔UR〕〔攻撃〕などの文字で見分ける
  const slotHtml = (t, s, kind, i, empty) => `<button type="button" class="slot${empty ? ' empty' : ''}${kind === 'sup' ? ' sup' : ''}" data-k="${kind}" data-i="${i}">`
    + (empty ? esc(empty) : `<span><span class="t">${esc(t)}</span>${s ? `<br><span class="s">${esc(s)}</span>` : ''}</span>`) + '</button>';
  function draw() {
    const sp = ST.sup ? S.get(ST.sup) : null;
    $('supSlot').innerHTML = slotHtml(sp && sp.name, '', 'sup', 0, sp ? '' : 'タップしてサポーターを選ぶ');
    $('rows').innerHTML = ST.rows.map((r, i) => {
      const u = r.unit ? U.get(r.unit) : null, c = charOf(r);
      return `<div class="row"><div class="no">${i + 1}</div>`
        + slotHtml(u && u.name, u ? '〔' + TYPE1(u.type) + '〕' + (u.rar === 'UR' ? '〔UR〕' : '〔SSR以下〕') : '', 'u', i, u ? '' : 'ユニットを選ぶ')
        + slotHtml(c && c.name, c ? (r.char ? '〔' + TYPE1(c.type) + '〕〔' + c.rar + '〕' : '紐づくキャラ') : '', 'c', i, c ? '' : 'キャラを選ぶ') + '</div>';
    }).join('');
    check();
  }
  // ---------- 確かめ・編成コード ----------
  function problems() {
    const p = [];
    if (!ST.sup) p.push('サポーターを選んでください');
    const seenU = new Map(), seenC = new Map();
    ST.rows.forEach((r, i) => {
      const n = i + 1, u = r.unit ? U.get(r.unit) : null, c = charOf(r);
      if (!u) { p.push(`${n}：ユニットを選んでください`); return; }
      if (!c) p.push(`${n}：キャラを選んでください（紐づくキャラがいないユニット）`);
      if (seenU.has(u.id)) p.push(`${n}：同じユニットが ${seenU.get(u.id)} にもいる`); else seenU.set(u.id, n);
      if (c) { if (seenC.has(c.id)) p.push(`${n}：同じキャラが ${seenC.get(c.id)} にも乗っている`); else seenC.set(c.id, n); }
      const w = sdWhy(u, c); if (w) p.push(`${n}：${w}`);
    });
    return p;
  }
  function code() {
    const sp = S.get(ST.sup);
    return [HEAD, `S:${sp.id} ${sp.name}`].concat(ST.rows.map((r, i) => { const u = U.get(r.unit), c = charOf(r); return `${i + 1}:${u.id}/${c.id} ${u.name}／${c.name}`; })).join('\n');
  }
  function check() {
    if (closed()) {
      lim.textContent = CLOSED_MSG; lim.className = 'err';
      $('chk').innerHTML = `<div class="err">${esc(CLOSED_MSG)}</div>`; $('howto').textContent = '';
      $('code').value = ''; $('copy').disabled = true; $('send').disabled = true; $('send').textContent = '受付は終了しました'; return;
    }
    lim.textContent = '受付は ' + (CF.closeLabel || '') + ' まで';
    const p = problems();
    $('chk').innerHTML = p.length ? `<div class="err">${esc(p.join('\n'))}</div>` : '<span class="ok">この編成で応募できます。</span>';
    $('code').value = p.length ? '' : code();
    $('send').disabled = p.length > 0;
  }
  function formUrl() {
    const q = new URLSearchParams({ usp: 'pp_url' });
    q.set(CF.entryCode, code());
    return CF.formUrl.replace(/\?.*$/, '') + '?' + q.toString();
  }
  async function copyCode() {
    const t = $('code').value; if (!t) return false;
    try { await navigator.clipboard.writeText(t); } catch (e) { $('code').select(); document.execCommand('copy'); }
    $('copied').textContent = 'コピーしました'; setTimeout(() => $('copied').textContent = '', 2500); return true;
  }
  $('copy').onclick = copyCode;
  $('send').onclick = async () => {
    if (closed()) { check(); return; }
    if (problems().length) return;
    if (!hasForm) { await copyCode(); $('code').closest('details').open = true; return; }
    location.href = formUrl();
  };
  $('clr').onclick = () => { if (confirm('入力を消しますか？')) { ST = blank(); save(); draw(); } };

  // ---------- 選ぶ画面 ----------
  let PK = null;
  function open(kind, i) {
    const r = ST.rows[i] || {}, unitHere = r.unit ? U.get(r.unit) : null;
    const usedU = ST.rows.filter((x, k) => k !== i).map(x => x.unit);
    const usedC = ST.rows.filter((x, k) => k !== i).map(x => { const c = charOf(x); return c && c.id; });
    let items;
    if (kind === 'sup') items = D.sups.map(s => ({ id: s.id, name: s.name, q: s.q, sub: s.key }));
    else if (kind === 'u') items = D.units.map(u => ({ id: u.id, name: u.name, q: u.q, type: u.type, rar: u.rar, used: usedU.includes(u.id) }));
    else {
      const linked = unitHere && unitHere.char ? C.get(unitHere.char) : null;
      items = (linked ? [{ id: 0, name: '紐づくキャラ（' + linked.name + '）', q: '', type: linked.type, rar: linked.rar, top: true }] : [])
        .concat(D.chars.map(c => ({ id: c.id, name: c.name, q: c.q, type: c.type, rar: c.rar, used: usedC.includes(c.id), ng: unitHere ? sdWhy(unitHere, c) : '' })));
    }
    const cur = kind === 'sup' ? ST.sup : kind === 'u' ? r.unit : (r.char || 0);
    PK = { kind, i, items, cur, q: '', ft: '', rf: kind === 'c' ? 'UR' : '' };
    $('pkTtl').textContent = kind === 'sup' ? 'サポーターを選ぶ' : kind === 'u' ? `${i + 1} のユニットを選ぶ` : `${i + 1} のキャラを選ぶ`;
    const tb = kind === 'sup' ? [] : ['', '攻撃型', '支援型', '耐久型'].map(t => `<button type="button" data-ft="${t}" class="${t ? '' : 'on'}">${t ? TYPE1(t) : 'すべて'}</button>`);
    const rb = kind === 'u' ? ['', 'UR', 'SSR以下'].map(x => `<button type="button" data-rf="${x}" class="${x ? '' : 'on'}">${x || 'UR＋SSR以下'}</button>`)
      : kind === 'c' ? ['UR', 'SSR', 'SR', 'R', ''].map(x => `<button type="button" data-rf="${x}" class="${x === 'UR' ? 'on' : ''}">${x || '全レア'}</button>`) : [];
    $('pkFlt').innerHTML = tb.join('') + (rb.length ? '<span style="width:8px"></span>' + rb.join('') : '');
    $('pkQ').value = ''; $('pk').classList.add('on'); grid(); $('pkGrid').scrollTop = 0;
    if (document.activeElement) document.activeElement.blur();
    $('pkQ').focus({ preventScroll: true });
  }
  const MAXSHOW = 240;
  function grid() {
    const q = norm(PK.q);
    const list = PK.items.filter(it => it.top || ((!PK.ft || it.type === PK.ft) && (!PK.rf || it.rar === PK.rf) && (!q || it.q.includes(q))));
    const tag = it => [it.type ? '〔' + TYPE1(it.type) + '〕' : '', it.rar ? '〔' + it.rar + '〕' : ''].join('');
    $('pkGrid').innerHTML = list.slice(0, MAXSHOW).map(it => `<div class="it${it.id === PK.cur ? ' cur' : ''}${it.used ? ' used' : ''}${it.ng ? ' ng' : ''}" data-v="${it.id}">`
      + `<div class="nm">${esc(it.name)}</div><div class="tg">${esc(tag(it))}${it.sub ? ' ' + esc(it.sub) : ''}</div>`
      + `${it.used ? '<div class="why">ほかの番号で使用中</div>' : ''}${it.ng ? '<div class="why">SDの決まりで不可</div>' : ''}</div>`).join('') || '<div class="note">見つかりません。ほかの言葉や「すべて」で探してください。</div>';
    $('pkCount').textContent = list.length > MAXSHOW ? `${list.length}件中 ${MAXSHOW}件を表示（言葉で絞ってください）` : `${list.length}件`;
  }
  $('pkQ').oninput = e => { PK.q = e.target.value; grid(); };
  $('pkFlt').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('ft' in b.dataset) { PK.ft = b.dataset.ft; $('pkFlt').querySelectorAll('[data-ft]').forEach(x => x.classList.toggle('on', x === b)); }
    if ('rf' in b.dataset) { PK.rf = b.dataset.rf; $('pkFlt').querySelectorAll('[data-rf]').forEach(x => x.classList.toggle('on', x === b)); }
    grid();
  };
  $('pkClose').onclick = () => $('pk').classList.remove('on');
  $('pkGrid').onclick = e => {
    const d = e.target.closest('.it'); if (!d) return;
    const v = +d.dataset.v, it = PK.items.find(x => x.id === v);
    if (it && it.ng) { alert('選べません：' + it.ng); return; }
    if (PK.kind === 'sup') ST.sup = v;
    else if (PK.kind === 'u') { const r = ST.rows[PK.i]; if (r.unit !== v) r.char = null; r.unit = v; }
    else ST.rows[PK.i].char = v || null;
    save(); $('pk').classList.remove('on'); draw();
  };
  document.addEventListener('click', e => { const s = e.target.closest('.slot'); if (s) open(s.dataset.k, +s.dataset.i); });
  draw();
  if (CF.closeAt) setInterval(() => { if (closed() && !$('copy').disabled) check(); }, 5000);
})();
