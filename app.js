const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api = async (url, options={}) => {
  if(window.__STATIC__) return window.__STATIC__(url, options);
  const res = await fetch(url, {headers:{'Content-Type':'application/json'}, ...options});
  return res.json();
};

const pageMeta = {
  radar: ['今日雷达','从“新文章”中找出真正需要提前行动的时间点。'],
  stars: ['我的收藏','收藏的重点资讯，随时回看。'],
  topics: ['主题地图','按主题看校园：分类主题与你的关注词，点进任何一条看相关资讯。'],
  changelog: ['更新日志','这个项目的初心与每一次改动。'],
  timeline: ['时间与冲突','把物理竞赛、党校培训与其他重要安排放到同一条时间线上。'],
  history: ['历史归档','旧资料不参与今日推荐，但可以作为经典案例和制度沿革参考。'],
  sources: ['信息源管理','精确控制每一个栏目是否参与抓取。'],
  settings: ['运行设置','决定系统何时运行、如何判断日期冲突。'],
  'api-usage': ['API 用量','DeepSeek API 余额与消费趋势，数据来自本地用量监控。']
};

let itemMap = {};   // id -> item，供详情抽屉使用
let drawerItem = null;

const BRAND_OPTIONS = [
  {id:'auto', label:'跟随主题', note:'推荐'},
  ...[1,2,3,4,5].map(n=>({id:`light-${n}`, label:`浅色 ${n}`, src:`brand/light-${n}.png`})),
  ...[1,2,3,4,5].map(n=>({id:`dark-${n}`, label:`深色 ${n}`, src:`brand/dark-${n}.png`}))
];

function brandSource(id){
  if(id === 'auto') return document.documentElement.dataset.theme === 'modern' ? 'brand/dark-5.png' : 'brand/light-4.png';
  return BRAND_OPTIONS.find(option=>option.id===id)?.src || 'brand/light-4.png';
}

function applyBrand(id = localStorage.getItem('fusheng-brand') || 'auto'){
  if(!BRAND_OPTIONS.some(option=>option.id===id)) id='auto';
  const logo=$('#brand-logo');
  if(logo) logo.src=brandSource(id);
  localStorage.setItem('fusheng-brand',id);
  document.querySelectorAll('.brand-option').forEach(button=>{
    const active=button.dataset.logo===id;
    button.classList.toggle('active',active);
    button.setAttribute('aria-checked',String(active));
  });
}

function initBrandPicker(){
  const picker=$('#brand-picker');
  if(!picker) return;
  picker.innerHTML=BRAND_OPTIONS.map(option=>`<button class="brand-option" type="button" role="radio" data-logo="${option.id}" aria-checked="false">
    <span class="brand-option-image">${option.id==='auto'?`<img src="brand/light-4.png" alt=""><img src="brand/dark-5.png" alt="">`:`<img src="${option.src}" alt="">`}</span>
    <span><b>${option.label}</b>${option.note?`<small>${option.note}</small>`:''}</span>
  </button>`).join('');
  picker.querySelectorAll('.brand-option').forEach(button=>button.onclick=()=>applyBrand(button.dataset.logo));
  applyBrand();
}

function updateMotionLabel(element, value){
  value=String(value);
  if(element.textContent===value)return;
  if(!value){element.replaceChildren();return;}
  const label=document.createElement('span');
  label.className='motion-label';
  label.textContent=value;
  element.replaceChildren(label);
}

document.querySelectorAll('.nav').forEach(btn => btn.onclick = () => {
  document.querySelectorAll('.nav,.page').forEach(x => x.classList.remove('active'));
  btn.classList.add('active'); $(`#page-${btn.dataset.page}`).classList.add('active');
  closeDrawer();
  updateMotionLabel($('#page-title'),pageMeta[btn.dataset.page][0]);
  $('#page-subtitle').textContent = pageMeta[btn.dataset.page][1];
  $('#page-header').classList.toggle('hidden', btn.dataset.page === 'changelog');
  if (btn.dataset.page === 'timeline') loadTimeline();
  if (btn.dataset.page === 'topics') loadTopics();
  if (btn.dataset.page === 'changelog') loadChangelog();
  if (btn.dataset.page === 'history') { histPage = 1; loadHistory(); }
  if (btn.dataset.page === 'stars') loadStars();
  if (btn.dataset.page === 'sources') loadSources();
  if (btn.dataset.page === 'api-usage') loadApiUsage();
});

/* ===== 主题切换：公文风 / 现代风，选择保存在 localStorage ===== */
(function initTheme(){
  const saved = (localStorage.getItem('fusheng-theme') || 'gongwen');
  document.documentElement.dataset.theme = saved;
  document.querySelectorAll('#theme-seg .seg-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.theme === saved);
    btn.onclick = () => {
      document.querySelectorAll('#theme-seg .seg-item').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.documentElement.dataset.theme = btn.dataset.theme;
      localStorage.setItem('fusheng-theme', btn.dataset.theme);
      applyBrand();
    };
  });
})();

// 热搜榜（仿 aihot 热点榜）：近 7 天高分资讯 top6，点击条目打开抽屉
async function loadHot(){
  const list = $('#hot-list');
  if(!list) return;
  const items = await api('/api/hot');
  const today = new Date();
  const dateEl = $('#hot-date');
  if(dateEl) dateEl.textContent = `${today.getMonth()+1}月${today.getDate()}日 · ${['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][today.getDay()]}`;
  const hotMap = {};
  list.innerHTML = items.length ? items.map((it,i)=>{
    hotMap[it.id] = it;
    return `<li class="hot-item" data-id="${it.id}">
      <span class="hot-rank${i<3?' top':''}">${i+1}</span>
      <span class="hot-body">
        <span class="hot-title">${esc(it.title)}</span>
        <span class="hot-meta">${esc(it.source_name)}${it.category && it.category!=='校园动态' ? ` · ${esc(it.category)}` : ''}</span>
      </span>
      <span class="hot-score">${(it.score||0)*10} 热度</span>
    </li>`;
  }).join('')
    : '<li class="hot-empty">最近 7 天暂无高分资讯，点击「立即抓取」更新。</li>';
  for(const li of list.querySelectorAll('.hot-item')) li.onclick=()=>openDrawer(hotMap[li.dataset.id]);
}

async function loadStatus(){
  const data = await api('/api/status');
  const unread = data.items.unread || 0;
  const badge = $('#radar-unread');
  if(badge){ badge.textContent = unread > 99 ? '99+' : unread; badge.hidden = !unread; }
  $('#run-state').textContent = data.fetch.message;
  const runBtn = $('#run-btn'); if(runBtn) runBtn.disabled = data.fetch.running;
  if(data.fetch.running) setTimeout(loadStatus, 1500);
  else if(window.wasRunning){ window.wasRunning=false; loadItems(); loadSources(); loadTimeline(); loadHot(); }
  if(data.fetch.running) window.wasRunning=true;
}

const accessLabels = {
  public: '', campus_ip: '仅校内 IP', login: '需要登录', restricted: '访问受限',
  unknown: '权限待核验', pending: '权限待核验'
};
const linkLabels = { ok: '可打开', broken: '已失效' };
const linkTag = item => item.link_status && linkLabels[item.link_status]
  ? `<span class="link link-${esc(item.link_status)}">${linkLabels[item.link_status]}</span>` : '';

// 分类标签：每个分类对应一个马卡龙色
const tagHtml = category => `<span class="tag cat-${esc(category)}">${esc(category)}</span>`;

function itemCard(item){
  const hot = item.score >= 8;
  return `<article class="item ${item.unread ? 'unread' : ''}" data-id="${item.id}">
    <button class="star ${item.starred ? 'on':''}" data-action="star" aria-label="收藏">★</button>
    <span class="item-score ${hot?'hot':''}">${item.score}</span>
    <div class="item-main">
      <div class="item-meta">
        ${tagHtml(item.category)}<span>${esc(item.source_name)}</span>
        <span class="publish-date ${item.published?'':'unverified'}">${esc(item.published || '发布时间待核实')}</span>
        ${accessLabels[item.access_type]?`<span class="access access-${esc(item.access_type)}">${esc(accessLabels[item.access_type])}</span>`:''}
        ${linkTag(item)}
      </div>
      <a href="${esc(item.url)}" target="_blank" rel="noreferrer" data-action="read">${esc(item.title)}</a>
      ${item.access_type!=='public' ? `<div class="access-note">${esc(item.access_note || '该内容需要额外访问权限，只保留标题。')}</div>` : ''}
      ${item.event_dates.length ? `<div class="dates">时间锚点：${item.event_dates.map(esc).join('、')}</div>` : ''}
      ${item.reason ? `<div class="reason"><b>推荐理由</b> ${esc(item.reason)}</div>` : ''}
      ${item.excerpt && item.access_type==='public' ? `<p>${esc(item.excerpt.slice(0,180))}</p>` : ''}
    </div>
  </article>`;
}

// 给渲染出的卡片绑定交互（首次渲染整块绑定，「加载更多」时只绑新卡片）
function bindFeed(scope){
  scope.querySelectorAll('[data-action]').forEach(node => node.onclick = async () => {
    const item = node.closest('.item');
    const row = itemMap[item.dataset.id];
    if(node.dataset.action === 'star'){
      // 乐观更新：星星立即点亮/熄灭，不整页刷新、不跳页
      const willStar = !node.classList.contains('on');
      node.classList.toggle('on', willStar);
      if(row) row.starred = willStar ? 1 : 0;
      try{
        await api('/api/item/action',{method:'POST',body:JSON.stringify({id:item.dataset.id,action:'star'})});
      }catch(e){
        node.classList.toggle('on', !willStar); // 失败回滚
        if(row) row.starred = willStar ? 0 : 1;
      }
      // 在「我的收藏」页取消收藏：淡出移出列表，计数同步
      if(document.querySelector('.nav.active')?.dataset.page === 'stars' && !willStar){
        item.style.transition = 'opacity .25s'; item.style.opacity = '0';
        setTimeout(() => {
          item.remove();
          updateMotionLabel($('#stars-count'),`${document.querySelectorAll('#stars-items .item').length} 条已收藏`);
        }, 260);
      }
      loadStatus();
      return;
    }
    await api('/api/item/action',{method:'POST',body:JSON.stringify({id:item.dataset.id,action:node.dataset.action})});
    item.classList.remove('unread');
    loadStatus();
  });
  scope.querySelectorAll('.item').forEach(card => card.onclick = e => {
    if (e.target.closest('a,button')) return;
    openDrawer(itemMap[card.dataset.id]);
  });
  // 空状态里的「清除全部筛选」出口
  const clear = scope.querySelector('#clear-filters');
  if(clear) clear.onclick = () => {
    $('#search').value='';
    document.querySelectorAll('#level-seg .seg-item').forEach(b=>b.classList.remove('active'));
    document.querySelector('#level-seg .seg-item').classList.add('active');
    $('#unread-only').checked=false;
    $('#group-filter').value='全部'; $('#category-filter').value='全部'; $('#access-filter').value='all';
    updateFilterBadge(); itemsPage=1; loadItems();
  };
}

function renderItems(target, rows, limit=80){
  itemMap = {};
  rows.forEach(row => itemMap[row.id] = row);
  const visible = rows.slice(0,limit);
  target.innerHTML = rows.length ? `${rows.length>limit?`<div class="result-note">共 ${rows.length} 条结果，当前显示前 ${limit} 条。使用搜索和筛选可继续缩小范围。</div>`:''}${visible.map(itemCard).join('')}` : buildEmptyState(target);
  bindFeed(target);
  return target;
}

// 空状态即教育时刻：按所在页面给不同的引导，有筛选条件时给「清除筛选」出口
function buildEmptyState(target){
  if(target.id === 'stars-items') return '<div class="empty"><b>还没有收藏</b><span>在任意资讯卡片左上角点 ★，或打开详情后点「★ 收藏」，重点资讯会留在这里。</span></div>';
  if(target.id === 'history-items') return '<div class="empty"><b>暂无历史资料</b><span>超过一年的资讯会归档到这里，供回顾和检索。</span></div>';
  const hasFilter = $('#search').value.trim()
    || document.querySelector('#level-seg .seg-item.active')?.dataset.level
    || $('#unread-only').checked
    || ['group-filter','category-filter','access-filter'].some(id => { const v = $('#'+id).value; return v && v !== '全部' && v !== 'all'; });
  if(hasFilter) return '<div class="empty"><b>没有匹配的资讯</b><span>当前搜索或筛选条件下没有条目，可以清除筛选后再看。</span><button id="clear-filters" class="quiet">清除全部筛选</button></div>';
  return '<div class="empty"><b>这里还没有资讯</b><span>点击「立即抓取」开始建立资讯基线，或等待自动抓取。</span></div>';
}

// 分页：主列表与历史归档每页 80 条，「加载更多」追加下一页
const ITEMS_PER_PAGE = 80;
let itemsPage = 1, histPage = 1;

function updateFeedMore(moreEl, hintEl, rowsLen, page){
  const hasMore = rowsLen === ITEMS_PER_PAGE;
  moreEl.hidden = !hasMore;
  if(hasMore) hintEl.textContent = `已显示 ${page * ITEMS_PER_PAGE} 条`;
}

function appendItems(target, rows){
  const wrap = document.createElement('div');
  wrap.innerHTML = rows.map(itemCard).join('');
  bindFeed(wrap);
  while(wrap.firstChild) target.appendChild(wrap.firstChild);
}

async function loadStars(){
  const rows = await api('/api/items?starred=1');
  updateMotionLabel($('#stars-count'),`${rows.length} 条已收藏`);
  renderItems($('#stars-items'), rows, 200);
}

async function loadItems(){
  const p = new URLSearchParams({
    q:$('#search').value, source:$('#group-filter').value,
    category:$('#category-filter').value, access:$('#access-filter').value
  });
  const level = $('#level-seg .seg-item.active').dataset.level;
  if(level) p.set('min_score', level);
  const unreadOnly = $('#unread-only').checked;
  if(unreadOnly) p.set('unread','1');
  p.set('per_page', ITEMS_PER_PAGE); p.set('page', itemsPage);
  const rows = await api('/api/items?'+p);
  // 勾选「只看未读」时即时反馈：计数（宽度已预留，不产生位移）
  updateMotionLabel($('#unread-only-count'),unreadOnly ? `（${rows.length} 条）` : '');
  if(itemsPage === 1) renderItems($('#items'), rows, ITEMS_PER_PAGE);
  else appendItems($('#items'), rows);
  updateFeedMore($('#feed-more'), $('#feed-more-hint'), rows.length, itemsPage);
}

async function loadHistory(){
  const rows = await api(`/api/items?archive=archived&per_page=${ITEMS_PER_PAGE}&page=${histPage}`);
  updateMotionLabel($('#history-count'),`${rows.length} 条历史资料`);
  if(histPage === 1) renderItems($('#history-items'), rows, ITEMS_PER_PAGE);
  else appendItems($('#history-items'), rows);
  updateFeedMore($('#history-more'), $('#history-more-hint'), rows.length, histPage);
}

async function loadSources(){
  if(!$('#sources')) return;
  const rows = await api('/api/sources');
  updateMotionLabel($('#source-count'),`${rows.filter(x=>x.enabled).length} 个已启用`);
  const groups = Object.groupBy ? Object.groupBy(rows, x=>x.source_group) : rows.reduce((a,x)=>((a[x.source_group]??=[]).push(x),a),{});
  $('#sources').innerHTML = Object.entries(groups).map(([group,list]) => `<section><h3>${esc(group)}<span>${list.length} 个栏目</span></h3><div class="source-list">${list.map(s=>`
    <article class="source-card">
      <div><b>${esc(s.name)}</b><a href="${esc(s.url)}" target="_blank">${esc(s.url.replace('https://',''))}</a><small class="${s.last_status==='抓取失败'?'error':''}">${esc(s.last_status || '等待首次抓取')}${s.last_error ? ' · '+esc(s.last_error):''}</small></div>
      <label class="toggle"><input type="checkbox" data-source="${s.id}" ${s.enabled?'checked':''}><span></span></label>
    </article>`).join('')}</div></section>`).join('');
  document.querySelectorAll('[data-source]').forEach(input=>input.onchange=()=>api('/api/source/toggle',{method:'POST',body:JSON.stringify({id:input.dataset.source,enabled:input.checked})}).then(loadStatus));
}

/* ===== 更新日志（aihot /changelog 风格） ===== */
const CL_KINDS = {new:'新增', improve:'优化', announce:'公告', removed:'移除'};
const WEEKDAYS = ['周日','周一','周二','周三','周四','周五','周六'];
const fmtClDate = date => { const [y,m,d] = date.split('-'); return `${y} 年 ${+m} 月 ${+d} 日`; };
const weekdayOf = date => WEEKDAYS[new Date(date+'T00:00:00').getDay()];

function entryHtml(e){
  const kind = CL_KINDS[e.kind] ? e.kind : 'improve';
  const points = (e.points||[]).map(p=>`<li class="cl-li"><span></span><strong>${esc(p.t)}</strong><span>${esc(p.d)}</span></li>`).join('');
  return `<li class="cl-entry">
    <aside class="cl-meta"><time class="cl-meta-time" datetime="${esc(e.date)}T${esc(e.time)}">${esc(e.time)}</time>
      <div class="cl-kind cl-kind--${kind}"><span class="cl-kind-dot" aria-hidden="true"></span>${CL_KINDS[kind]}</div></aside>
    <div class="cl-content"><h3 class="cl-entry-title">${esc(e.title)}</h3><div class="cl-entry-body">
      ${e.detail?`<p class="cl-p">${esc(e.detail)}</p>`:''}
      ${points?`<ul class="cl-ul">${points}</ul>`:''}
    </div></div>
  </li>`;
}

function renderChangelog(entries){
  const days = [];
  for(const e of entries){
    const day = days.find(d=>d.date===e.date);
    day ? day.entries.push(e) : days.push({date:e.date, entries:[e]});
  }
  $('#cl-days').innerHTML = days.length ? days.map(day=>`<section class="cl-day">
    <header class="cl-day-head"><time class="cl-day-date" datetime="${day.date}">${fmtClDate(day.date)}</time><span class="cl-day-weekday">${weekdayOf(day.date)}</span></header>
    <ol class="cl-entries">${day.entries.map(entryHtml).join('')}</ol>
  </section>`).join('') : '<div class="empty">还没有更新记录，用上面的表单记下第一条吧。</div>';
}

function updateClDot(entries){
  const dot = document.querySelector('.changelog-unread-dot');
  const newest = entries && entries[0];
  if(!dot || !newest) return;
  const key = `${newest.date} ${newest.time}`;
  if(document.getElementById('page-changelog').classList.contains('active')){
    localStorage.setItem('fusheng-cl-seen', key);
  }
  dot.dataset.unread = localStorage.getItem('fusheng-cl-seen') !== key;
}

async function loadChangelog(){
  const entries = await api('/api/changelog');
  renderChangelog(entries); updateClDot(entries);
}
$('#cl-toggle').onclick = () => {
  const card = $('#cl-card'), open = !card.classList.contains('open');
  card.classList.toggle('open', open);
  $('#cl-toggle').textContent = open ? '收起表单' : '＋ 补记一条';
  if(open) $('#cl-title').focus();
};
$('#cl-add').onclick = async () => {
  const title = $('#cl-title').value.trim(), detail = $('#cl-detail').value.trim();
  if(!title){ $('#cl-title').focus(); return; }
  $('#cl-add').disabled = true; $('#cl-add').textContent = '记录中……';
  const entries = await api('/api/changelog', {method:'POST', body:JSON.stringify({title, detail, kind: $('#cl-kind').value})});
  $('#cl-title').value=''; $('#cl-detail').value='';
  $('#cl-add').disabled = false; $('#cl-add').textContent = '记录到更新日志';
  $('#cl-card').classList.remove('open'); $('#cl-toggle').textContent = '＋ 补记一条';
  renderChangelog(entries); updateClDot(entries);
};

async function loadTimeline(){
  const [items, conflicts] = await Promise.all([api('/api/items'),api('/api/conflicts')]);
  const today = new Date().toLocaleDateString('sv-SE');
  const tomorrow = new Date(Date.now()+86400000).toLocaleDateString('sv-SE');
  const events = items.flatMap(i => (i.event_points || []).map(point=>({
    ...i,
    eventDate: point.date,
    eventType: point.type || '日期待核实',
    eventContext: point.context || ''
  }))).sort((a,b)=>b.eventDate.localeCompare(a.eventDate));
  $('#conflicts').innerHTML = conflicts.length ? `<div class="alert"><b>发现 ${conflicts.length} 组潜在冲突</b>${conflicts.map(c=>`<p>${esc(c.competition_date)} 竞赛 ↔ ${esc(c.party_date)} 党校，相距 ${c.gap} 天</p>`).join('')}</div>` : '<div class="ok-box">当前没有发现竞赛与党校的明确日期冲突。</div>';
  // 按日期聚类（仿 aihot 时间线）：每组「8月8日 星期六 · N 条」标题 + 当天竖线时间轴
  const byDate = new Map();
  for(const e of events){ if(!byDate.has(e.eventDate)) byDate.set(e.eventDate, []); byDate.get(e.eventDate).push(e); }
  const week = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  const shortDate = date => { const [y,m,d] = date.split('-').map(Number); return `${m}月${d}日`; };
  $('#timeline').innerHTML = events.length ? [...byDate].map(([date,list])=>`
    <section class="tl-day">
      <header class="tl-day-head">
        <span class="tl-day-date">${shortDate(date)}</span>
        <span class="tl-day-week">${week[new Date(date+'T00:00:00').getDay()]}</span>
        <span class="tl-day-count">· ${list.length} 条</span>
        ${date===today?'<span class="tl-day-tag today">今天</span>':''}
        ${date===tomorrow?'<span class="tl-day-tag soon">明天</span>':''}
      </header>
      <div class="timeline">${list.map(e=>`
        <article><span class="dot"></span><div>
          <div class="timeline-labels">${tagHtml(e.category)}<span class="event-type">${esc(e.eventType)}</span>${e.eventDate>today?'<span class="future-label">未来安排</span>':''}</div>
          <a href="${esc(e.url)}" target="_blank">${esc(e.title)}</a>
          <small>${esc(e.source_name)} · 发布于 ${esc(e.published || '待核实')}</small>
          ${e.eventContext?`<p class="event-context">正文依据：${esc(e.eventContext)}</p>`:''}
        </div></article>`).join('')}</div>
    </section>`).join('') : '<div class="empty">尚未从正文中提取到明确的活动、开始、截止或结束日期。</div>';
}

const topicDesc = {
  '竞赛':'竞赛与学科比赛：报名、赛程与获奖信息。',
  '党建党校':'入党、党校培训与党建活动安排。',
  '评优资助':'奖学金、评优评先与资助申请。',
  '教学安排':'考试、选课、实习与教学调整。',
  '团学实践':'青马、社会实践与团学活动。',
  '学术活动':'讲座、论坛与学术报告。',
  '校园动态':'其他校园资讯与通知。'
};

async function loadTopics(){
  const topics = await api('/api/topics');
  $('#topic-count').textContent = `${topics.filter(t=>t.kind==='category').length} 个分类主题 · ${topics.filter(t=>t.kind==='keyword').length} 个关注主题`;
  const cats = topics.filter(t=>t.kind==='category');
  const kws = topics.filter(t=>t.kind==='keyword');
  const card = t => `<article class="topic-card ${t.kind==='keyword'?'kw':''}" data-kind="${esc(t.kind)}" data-name="${esc(t.name)}">
    <div class="topic-head"><b>${esc(t.name)}</b><span class="topic-head-side">${t.hot?`<span class="tag">${t.hot} 条高优先级</span>`:''}<span class="topic-more">查看全部 ›</span></span></div>
    <p class="topic-desc">${esc(t.kind==='category' ? (topicDesc[t.name] || `${t.name}相关资讯。`) : `命中你的关注词「${t.name}」的资讯。`)}</p>
    <span class="topic-count">${t.count} 条${t.unread ? ` · ${t.unread} 条未读` : ''}，点击进入主题页</span>
    <div class="topic-recent">${t.recent.map(r=>`<a href="${esc(r.url)}" target="_blank"><em>${esc(r.title)}</em><span>${esc((r.published||'').slice(0,10))}</span></a>`).join('')}</div>
  </article>`;
  $('#topics').innerHTML = `<div class="topic-block"><h3>校园主题</h3><div class="topic-grid">${cats.map(card).join('')}</div></div>${kws.length?`<div class="topic-block"><h3>我的关注</h3><div class="topic-grid">${kws.map(card).join('')}</div></div>`:''}`;
  document.querySelectorAll('.topic-card').forEach(c => c.onclick = e => {
    if (e.target.closest('a')) return;   // 最近几条链接仍直接打开原文
    showTopicDetail(c.dataset.kind, c.dataset.name);
  });
}

/* ===== 主题详情页：该主题的全部资讯 ===== */
async function showTopicDetail(kind, name){
  closeDrawer();
  document.querySelectorAll('.page').forEach(x => x.classList.remove('active'));
  $('#page-topic').classList.add('active');
  $('#page-title').textContent = name;
  $('#page-subtitle').textContent = kind==='category' ? (topicDesc[name] || `${name}相关资讯。`) : `命中你的关注词「${name}」的全部资讯。`;
  $('#topic-detail-title').textContent = name;
  $('#topic-detail-sub').textContent = kind==='category' ? '按分类聚合的全部资讯' : `标题命中「${name}」的全部资讯`;
  const p = new URLSearchParams();
  if (kind === 'category') p.set('category', name); else p.set('q', name);
  renderItems($('#topic-items'), await api('/api/items?'+p), 200);
}
$('#topic-back').onclick = () => {
  document.querySelectorAll('.page').forEach(x => x.classList.remove('active'));
  $('#page-topics').classList.add('active');
  $('#page-title').textContent = pageMeta.topics[0];
  $('#page-subtitle').textContent = pageMeta.topics[1];
  loadTopics();
};

async function loadSettings(){
  if(!$('#settings')) return;
  const s=await api('/api/settings');
  $('#auto-enabled').checked=s.auto_enabled==='1'; $('#schedule-times').value=s.schedule_times;
  $('#conflict-days').value=s.conflict_days; $('#keywords').value=s.keywords;
}

/* ===== API 用量 ===== */
const fmtMoney = v => v == null ? '--' : Number(v).toFixed(2);
function spanText(hours){
  if(hours == null) return '--';
  if(hours < 1) return '不足 1 小时';
  if(hours <= 20) return `${hours.toFixed(1)} 小时`;
  if(hours <= 32) return '约 1 天';
  return `约 ${Math.round(hours/24)} 天`;
}
function showUsageGuide(textHtml){
  $('#usage-body').hidden = true;
  $('#usage-guide').hidden = false;
  $('#usage-guide').innerHTML = textHtml;
}
async function loadApiUsage(){
  const data = await api('/api/deepseek/status');
  if(!data || !data.ok){
    showUsageGuide(data && data.reason === 'static'
      ? '在线分享版不包含本地余额数据。'
      : esc(data && data.hint ? data.hint : '尚未配置 DeepSeek 用量监控：请先运行 deepseek-usage-monitor\\setup.ps1 填写 API Key。'));
    return;
  }
  $('#usage-body').hidden = false;
  $('#usage-guide').hidden = true;
  const s = data.summary, cur = data.config.currency || 'CNY';
  $('#usage-balance').textContent = fmtMoney(s.latest_total);
  $('#usage-balance-sub').textContent = s.latest_at ? `截至 ${s.latest_at}（CSV 快照）` : '尚无快照，点右上角「立即快照」';
  $('#usage-spend').textContent = s.delta == null ? '--' : (s.delta > 0 ? fmtMoney(s.delta) : (s.delta < 0 ? `-${fmtMoney(-s.delta)}` : '0.00'));
  $('#usage-spend-sub').textContent = s.delta == null ? '--' : (s.delta < 0 ? `疑似充值 ${fmtMoney(-s.delta)}` : `跨 ${spanText(s.span_hours)}`);
  $('#usage-daily').textContent = fmtMoney(s.avg_daily);
  $('#usage-daily-sub').textContent = s.avg_days == null ? '--' : `近 ${s.avg_days} 天均值`;
  $('#usage-state').textContent = s.record_count ? '正常' : '待建基线';
  $('#usage-state-sub').textContent = `${s.record_count} 条记录 · 本地监控`;
  renderUsageChart(data.history || []);
  renderUsageTable(data.history || []);
  loadUsageBalance(false);
}
async function loadUsageBalance(force){
  const btn = $('#usage-refresh');
  if(btn){ btn.disabled = true; btn.textContent = '查询中…'; }
  const d = await api('/api/deepseek/balance' + (force ? '?force=1' : ''));
  if(btn){ btn.disabled = false; btn.textContent = '刷新余额'; }
  if(d && d.ok){
    $('#usage-balance').textContent = d.total_balance.toFixed(2);
    $('#usage-balance-sub').textContent = `实时 · ${d.fetched_at}${d.is_available === false ? '（余额不足）' : ''}`;
  } else if(d && (d.reason === 'unauthorized' || d.reason === 'forbidden')){
    $('#usage-balance-sub').textContent = 'API Key 无效，请更新监控配置';
  } else if(d && (d.reason === 'network' || d.reason === 'http_error')){
    $('#usage-balance-sub').textContent = '实时查询失败，显示 CSV 快照';
  }
}
function renderUsageTable(history){
  $('#usage-table').innerHTML = history.length ? `<table class="usage-table">
    <thead><tr><th>时间</th><th>币种</th><th class="num">总余额</th><th class="num">赠送</th><th class="num">充值</th></tr></thead>
    <tbody>${history.slice(0,15).map(r=>`<tr><td>${esc(r.timestamp)}</td><td>${esc(r.currency)}</td>
      <td class="num">${fmtMoney(r.total_balance)}</td><td class="num">${fmtMoney(r.granted_balance)}</td><td class="num">${fmtMoney(r.topped_up_balance)}</td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">还没有任何快照记录，点「立即快照」写下第一条。</div>';
}
function renderUsageChart(history){
  const box = $('#usage-chart');
  const pts = history.slice().sort((a,b)=>a.timestamp.localeCompare(b.timestamp))
    .map(r=>({t:r.timestamp, v:Number(r.total_balance)}));
  if(pts.length < 2){
    box.innerHTML = '<div class="empty">数据不足 2 条：本地监控每日记录一次快照，凑齐两天后这里会出现余额趋势线。</div>';
    return;
  }
  const W=720, H=200, PL=46, PR=14, PT=14, PB=28, PW=W-PL-PR, PH=H-PT-PB;
  let lo=Math.min(...pts.map(p=>p.v)), hi=Math.max(...pts.map(p=>p.v));
  if(hi===lo){ lo-=1; hi+=1; }
  const pad=(hi-lo)*0.12 || 1; lo-=pad; hi+=pad;
  const x=i=>PL+PW*i/(pts.length-1);
  const y=v=>PT+PH*(1-(v-lo)/(hi-lo));
  const line=pts.map((p,i)=>`${i?'L':''}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area=`${line} L${x(pts.length-1).toFixed(1)},${(PT+PH).toFixed(1)} L${x(0).toFixed(1)},${(PT+PH).toFixed(1)} Z`;
  const fmtTs=t=>{const d=new Date(t.replace(' ','T'));return `${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;};
  const last=pts[pts.length-1];
  const ticks=[0,1,2,3].map(k=>lo+(hi-lo)*k/3);
  const grid=ticks.map(v=>`<line x1="${PL}" y1="${y(v).toFixed(1)}" x2="${W-PR}" y2="${y(v).toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 4"/>`).join('');
  const axisText=ticks.map(v=>`<text x="${PL-6}" y="${(y(v)+3.5).toFixed(1)}" text-anchor="end" class="usage-axis-text">${v.toFixed(v>=100?0:1)}</text>`).join('');
  const dots=pts.map((p,i)=>`<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${i===pts.length-1?4:2.6}" fill="${i===pts.length-1?'var(--rose)':'var(--surface)'}" stroke="var(--accent)" stroke-width="1.6"/>`).join('');
  const lastLabelY=Math.max(y(last.v)-10, 12);
  box.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="余额趋势折线图：总余额随时间变化，纵轴为余额，横轴为快照时间">
    <g>${grid}${axisText}</g>
    <path d="${area}" fill="var(--accent)" opacity=".12" pointer-events="none"/>
    <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${dots}
    <text x="${x(pts.length-1).toFixed(1)}" y="${lastLabelY}" text-anchor="middle" class="usage-axis-text">${last.v.toFixed(2)}</text>
    <text x="${x(0)}" y="${H-8}" text-anchor="middle" class="usage-axis-text">${fmtTs(pts[0].t)}</text>
    <text x="${x(pts.length-1)}" y="${H-8}" text-anchor="middle" class="usage-axis-text">${fmtTs(last.t)}</text>
    <line x1="${PL}" y1="${PT+PH}" x2="${W-PR}" y2="${PT+PH}" stroke="var(--border-strong)"/>
    <g id="usage-hover" opacity="0"></g>
  </svg>`;
  const svg=box.querySelector('svg');
  svg.addEventListener('mousemove', e=>{
    const rect=svg.getBoundingClientRect();
    const cx=(e.clientX-rect.left)*W/rect.width;
    const i=Math.max(0, Math.min(pts.length-1, Math.round((cx-PL)/PW*(pts.length-1))));
    const g=svg.querySelector('#usage-hover');
    const anchor=i===0?'start':i===pts.length-1?'end':'middle';
    const tx=i===0?PL:i===pts.length-1?W-PR:x(i);
    const ty=Math.max(y(pts[i].v)-8, 12);
    g.innerHTML=`<line x1="${x(i).toFixed(1)}" y1="${PT}" x2="${x(i).toFixed(1)}" y2="${PT+PH}" stroke="var(--border-strong)" stroke-dasharray="2 3"/>
      <circle cx="${x(i).toFixed(1)}" cy="${y(pts[i].v).toFixed(1)}" r="4" fill="var(--surface)" stroke="var(--rose)" stroke-width="1.8"/>
      <text x="${tx.toFixed(1)}" y="${ty}" text-anchor="${anchor}" class="usage-axis-text">${fmtTs(pts[i].t)} · ${pts[i].v.toFixed(2)}</text>`;
    g.setAttribute('opacity','1');
  });
  svg.addEventListener('mouseleave', ()=>svg.querySelector('#usage-hover').setAttribute('opacity','0'));
}
const usageRefreshEl = $('#usage-refresh');
if(usageRefreshEl) usageRefreshEl.onclick = () => loadUsageBalance(true);
const usageSnapshotEl = $('#usage-snapshot');
if(usageSnapshotEl) usageSnapshotEl.onclick = async () => {
  const btn = usageSnapshotEl;
  btn.disabled = true; btn.textContent = '快照中…';
  const d = await api('/api/deepseek/snapshot', {method:'POST', body:'{}'});
  btn.disabled = false; btn.textContent = '立即快照';
  const note = $('#usage-note');
  if(d && d.ok){
    note.textContent = `已记录 ${d.record.timestamp} 余额 ${d.record.total_balance.toFixed(2)}`;
    renderUsageChart(d.history); renderUsageTable(d.history);
    loadApiUsage();
  } else if(d){
    note.textContent = d.reason === 'static' ? '在线分享版不支持快照' : `快照失败：${d.reason}`;
  }
  setTimeout(() => { note.textContent = ''; }, 4000);
};

/* ===== 详情抽屉 ===== */
let drawerTrigger;
function openDrawer(item){
  if(!item) return;
  drawerItem = item;
  const points = (item.event_points && item.event_points.length) ? `<div class="drawer-points"><h3>时间锚点</h3>${item.event_points.map(p=>`<p><b>${esc(p.date)} · ${esc(p.type || '日期')}</b>${p.context?`<br>${esc(p.context)}`:''}</p>`).join('')}</div>` : '';
  $('#drawer-meta').innerHTML = `${tagHtml(item.category)}<span>${esc(item.source_name)}</span><span class="publish-date ${item.published?'':'unverified'}">${esc(item.published || '发布时间待核实')}</span>${accessLabels[item.access_type]?`<span class="access access-${esc(item.access_type)}">${esc(accessLabels[item.access_type])}</span>`:''}${linkTag(item)}<span class="item-score ${item.score>=8?'hot':''}">${item.score}</span>`;
  updateMotionLabel($('#drawer-title'),item.title);
  const reasonBox = $('#drawer-reason');
  if(item.reason){ reasonBox.innerHTML = `<b>推荐理由</b> ${esc(item.reason)}`; reasonBox.hidden = false; } else reasonBox.hidden = true;
  const pointsBox = $('#drawer-points');
  pointsBox.innerHTML = points; pointsBox.hidden = !points;
  $('#drawer-excerpt').innerHTML = item.access_type!=='public' ? `<span class="drawer-label">正文摘要</span>${esc(item.access_note || '该内容需要额外访问权限，只保留标题。')}` : (item.excerpt ? `<span class="drawer-label">正文摘要</span>${esc(item.excerpt)}` : '<span class="drawer-label">正文摘要</span>（暂无可读正文）');
  $('#drawer-original').href = item.url;
  $('#drawer-star').textContent = item.starred ? '★ 已收藏' : '☆ 收藏';
  $('#drawer-star').classList.toggle('on', !!item.starred);
  if($('#drawer').inert)drawerTrigger=document.activeElement;
  $('#drawer').inert=false;
  $('#drawer').classList.add('open');
  $('#drawer').setAttribute('aria-hidden','false');
  $('#drawer-overlay').hidden = false;
  loadDrawerContent(item);
  $('#drawer .drawer-body').scrollTop=0;
  $('#drawer-close').focus({preventScroll:true});
}
/* ===== 抽屉正文：公众号文章按需抓取并展示（其余来源提示打开原文） ===== */
function loadDrawerContent(item){
  const box = $('#drawer-content');
  const showNote = text => { box.innerHTML = `<span class="drawer-label">正文</span><p class="drawer-note">${text}</p>`; };
  if(!item.url || !/^https?:\/\/mp\.weixin\.qq\.com\/s\//.test(item.url)){
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.innerHTML = '<p class="drawer-loading">正文加载中…</p>';
  api('/api/article?id=' + encodeURIComponent(item.id)).then(d => {
    if(d && d.ok && d.content_html){
      box.innerHTML = `<span class="drawer-label">正文</span>${d.content_html}`;
      box.querySelectorAll('img').forEach(img => { img.loading = 'lazy'; });
    } else if(d && d.reason === 'unsupported'){
      box.hidden = true;
    } else if(d && d.reason === 'error'){
      showNote(esc(d.error || '文章不可访问，请打开原文。'));
    } else {
      showNote('静态分享版不加载正文，请打开原文查看。');
    }
  }).catch(() => showNote('正文加载失败，请打开原文查看。'));
}
function closeDrawer(){
  if($('#drawer').inert)return;
  $('#drawer').inert=true;
  drawerTrigger?.focus({preventScroll:true});
  $('#drawer').classList.remove('open');
  $('#drawer').setAttribute('aria-hidden','true');
  $('#drawer-overlay').hidden = true;
}
$('#drawer-close').onclick = closeDrawer;
$('#drawer-overlay').onclick = closeDrawer;
$('#drawer-star').onclick = async () => {
  if(!drawerItem) return;
  const willStar = !drawerItem.starred;
  drawerItem.starred = willStar ? 1 : 0;
  $('#drawer-star').textContent = willStar ? '★ 已收藏' : '☆ 收藏';
  $('#drawer-star').classList.toggle('on', willStar);
  // 同步背后列表里同一张卡片（如果有），保持两处状态一致
  const card = document.querySelector(`.item[data-id="${drawerItem.id}"] .star`);
  if(card) card.classList.toggle('on', willStar);
  await api('/api/item/action',{method:'POST',body:JSON.stringify({id:String(drawerItem.id),action:'star'})});
  loadStatus();
};
document.addEventListener('keydown', e => { if(e.key==='Escape') closeDrawer(); });

const runBtnEl=$('#run-btn'); if(runBtnEl) runBtnEl.onclick=async()=>{ await api('/api/run',{method:'POST',body:'{}'}); window.wasRunning=true; loadStatus(); };
$('#read-all').onclick=async()=>{await api('/api/read-all',{method:'POST',body:'{}'});itemsPage=1;loadItems();loadStatus();};
// 搜索/筛选变化 = 新的查询，回到第一页；「加载更多」保持当前页并追加
['search','group-filter','category-filter','access-filter','unread-only'].forEach(id=>$('#'+id).addEventListener(id==='search'?'input':'change',()=>{itemsPage=1;loadItems();updateFilterBadge();}));
document.querySelectorAll('#level-seg .seg-item').forEach(btn=>btn.onclick=()=>{
  document.querySelectorAll('#level-seg .seg-item').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active'); itemsPage=1; loadItems();
});
// 更多筛选：弹出/收起三个下拉，生效的筛选数量显示在按钮上
$('#filter-toggle').onclick=()=>{
  const panel=$('#filter-panel');
  panel.hidden=!panel.hidden;
  $('#filter-toggle').classList.toggle('active',!panel.hidden);
  $('#filter-toggle').setAttribute('aria-expanded',String(!panel.hidden));
};
function updateFilterBadge(){
  const n=['group-filter','category-filter','access-filter'].filter(id=>{
    const v=$('#'+id).value;
    return v && v!=='全部' && v!=='all';
  }).length;
  $('#filter-toggle').textContent = n ? `更多筛选（${n}）` : '更多筛选';
}
$('#load-more-btn').onclick=()=>{ itemsPage++; loadItems(); };
$('#history-more-btn').onclick=()=>{ histPage++; loadHistory(); };
$('#repair-btn').onclick=async()=>{
  await api('/api/run',{method:'POST',body:'{}'});
  $('#repair-btn').disabled=true; $('#repair-btn').textContent='正在校正……';
  window.wasRunning=true; loadStatus();
  const timer=setInterval(async()=>{const s=await api('/api/status');if(!s.fetch.running){clearInterval(timer);$('#repair-btn').disabled=false;$('#repair-btn').textContent='重新校正现有数据';loadItems();loadHistory();}},1500);
};
const verifyBtn=$('#verify-links-btn');
if(verifyBtn) verifyBtn.onclick=async()=>{
  await api('/api/verify-links',{method:'POST',body:'{}'});
  verifyBtn.textContent='验证中(每批最多 40 条,稍后刷新查看)…';
  verifyBtn.disabled=true;
  setTimeout(()=>{ verifyBtn.textContent='重新验证公众号链接'; verifyBtn.disabled=false; loadSources(); }, 3000);
};
$('#save-settings').onclick=async()=>{
  await api('/api/settings',{method:'POST',body:JSON.stringify({auto_enabled:$('#auto-enabled').checked?'1':'0',schedule_times:$('#schedule-times').value,conflict_days:$('#conflict-days').value,keywords:$('#keywords').value})});
  $('#save-result').textContent='已保存'; setTimeout(()=>$('#save-result').textContent='',1800); loadStatus();
};

initBrandPicker(); updateFilterBadge(); loadStatus(); loadItems(); loadSources(); loadSettings(); loadChangelog(); loadHot(); setInterval(loadStatus,5000);
