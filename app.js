const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api = async (url, options={}) => {
  if(window.__STATIC__) return window.__STATIC__(url, options);
  const res = await fetch(url, {headers:{'Content-Type':'application/json'}, ...options});
  return res.json();
};

const pageMeta = {
  radar: ['今日雷达','从“新文章”中找出真正需要提前行动的时间点。'],
  topics: ['主题地图','按主题看校园：分类主题与你的关注词，点进任何一条看相关资讯。'],
  changelog: ['更新日志','这个项目的初心与每一次改动。'],
  timeline: ['时间与冲突','把物理竞赛、党校培训与其他重要安排放到同一条时间线上。'],
  history: ['历史归档','旧资料不参与今日推荐，但可以作为经典案例和制度沿革参考。'],
  sources: ['信息源管理','精确控制每一个栏目是否参与抓取。'],
  settings: ['运行设置','决定系统何时运行、如何判断日期冲突。']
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

document.querySelectorAll('.nav').forEach(btn => btn.onclick = () => {
  document.querySelectorAll('.nav,.page').forEach(x => x.classList.remove('active'));
  btn.classList.add('active'); $(`#page-${btn.dataset.page}`).classList.add('active');
  $('#page-title').textContent = pageMeta[btn.dataset.page][0];
  $('#page-subtitle').textContent = pageMeta[btn.dataset.page][1];
  $('#page-header').classList.toggle('hidden', btn.dataset.page === 'changelog');
  if (btn.dataset.page === 'timeline') loadTimeline();
  if (btn.dataset.page === 'topics') loadTopics();
  if (btn.dataset.page === 'changelog') loadChangelog();
  if (btn.dataset.page === 'history') loadHistory();
  if (btn.dataset.page === 'sources') loadSources();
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

async function loadStatus(){
  const data = await api('/api/status');
  $('#stat-unread').textContent = data.items.unread || 0;
  $('#stat-urgent').textContent = data.items.urgent || 0;
  $('#stat-sources').textContent = `${data.sources.enabled || 0}/${data.sources.total || 0}`;
  $('#stat-failed').textContent = data.sources.failed ? `${data.sources.failed} 个来源异常` : '运行状态正常';
  $('#stat-auto').textContent = data.auto_enabled ? '开启' : '关闭';
  $('#stat-times').textContent = data.times.replaceAll(',', '、');
  $('#run-state').textContent = data.fetch.message;
  const runBtn = $('#run-btn'); if(runBtn) runBtn.disabled = data.fetch.running;
  if(data.fetch.running) setTimeout(loadStatus, 1500);
  else if(window.wasRunning){ window.wasRunning=false; loadItems(); loadSources(); loadTimeline(); }
  if(data.fetch.running) window.wasRunning=true;
}

const accessLabels = {
  public: '', campus_ip: '仅校内 IP', login: '需要登录', restricted: '访问受限',
  unknown: '权限待核验', pending: '权限待核验'
};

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
      </div>
      <a href="${esc(item.url)}" target="_blank" rel="noreferrer" data-action="read">${esc(item.title)}</a>
      ${item.access_type!=='public' ? `<div class="access-note">${esc(item.access_note || '该内容需要额外访问权限，只保留标题。')}</div>` : ''}
      ${item.event_dates.length ? `<div class="dates">时间锚点：${item.event_dates.map(esc).join('、')}</div>` : ''}
      ${item.reason ? `<div class="reason"><b>推荐理由</b> ${esc(item.reason)}</div>` : ''}
      ${item.excerpt && item.access_type==='public' ? `<p>${esc(item.excerpt.slice(0,180))}</p>` : ''}
    </div>
  </article>`;
}

function renderItems(target, rows, limit=80){
  itemMap = {};
  rows.forEach(row => itemMap[row.id] = row);
  const visible = rows.slice(0,limit);
  target.innerHTML = rows.length ? `${rows.length>limit?`<div class="result-note">共 ${rows.length} 条结果，当前显示前 ${limit} 条。使用搜索和筛选可继续缩小范围。</div>`:''}${visible.map(itemCard).join('')}` : '<div class="empty">当前筛选条件下没有资讯。</div>';
  target.querySelectorAll('[data-action]').forEach(node => node.onclick = async () => {
    const item = node.closest('.item');
    await api('/api/item/action',{method:'POST',body:JSON.stringify({id:item.dataset.id,action:node.dataset.action})});
    if(node.dataset.action==='star') loadItems(); else item.classList.remove('unread');
    loadStatus();
  });
  target.querySelectorAll('.item').forEach(card => card.onclick = e => {
    if (e.target.closest('a,button')) return;
    openDrawer(itemMap[card.dataset.id]);
  });
}

async function loadItems(){
  const p = new URLSearchParams({
    q:$('#search').value, source:$('#group-filter').value,
    category:$('#category-filter').value, access:$('#access-filter').value
  });
  const level = $('#level-seg .seg-item.active').dataset.level;
  if(level) p.set('min_score', level);
  if($('#unread-only').checked) p.set('unread','1');
  renderItems($('#items'), await api('/api/items?'+p));
}

async function loadHistory(){
  const rows = await api('/api/items?archive=archived');
  $('#history-count').textContent = `${rows.length} 条历史资料`;
  renderItems($('#history-items'), rows, 100);
}

async function loadSources(){
  if(!$('#sources')) return;
  const rows = await api('/api/sources');
  $('#source-count').textContent = `${rows.filter(x=>x.enabled).length} 个已启用`;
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
  const events = items.flatMap(i => (i.event_points || []).map(point=>({
    ...i,
    eventDate: point.date,
    eventType: point.type || '日期待核实',
    eventContext: point.context || ''
  }))).sort((a,b)=>b.eventDate.localeCompare(a.eventDate));
  $('#conflicts').innerHTML = conflicts.length ? `<div class="alert"><b>发现 ${conflicts.length} 组潜在冲突</b>${conflicts.map(c=>`<p>${esc(c.competition_date)} 竞赛 ↔ ${esc(c.party_date)} 党校，相距 ${c.gap} 天</p>`).join('')}</div>` : '<div class="ok-box">当前没有发现竞赛与党校的明确日期冲突。</div>';
  $('#timeline').innerHTML = events.length ? events.map(e=>`<article>
    <time>${esc(e.eventDate)}</time><span class="dot"></span><div>
      <div class="timeline-labels">${tagHtml(e.category)}<span class="event-type">${esc(e.eventType)}</span>${e.eventDate>today?'<span class="future-label">未来安排</span>':''}</div>
      <a href="${esc(e.url)}" target="_blank">${esc(e.title)}</a>
      <small>${esc(e.source_name)} · 发布于 ${esc(e.published || '待核实')}</small>
      ${e.eventContext?`<p class="event-context">正文依据：${esc(e.eventContext)}</p>`:''}
    </div></article>`).join('') : '<div class="empty">尚未从正文中提取到明确的活动、开始、截止或结束日期。</div>';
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

/* ===== 详情抽屉 ===== */
function openDrawer(item){
  if(!item) return;
  drawerItem = item;
  const points = (item.event_points && item.event_points.length) ? `<div class="drawer-points"><h3>时间锚点</h3>${item.event_points.map(p=>`<p><b>${esc(p.date)} · ${esc(p.type || '日期')}</b>${p.context?`<br>${esc(p.context)}`:''}</p>`).join('')}</div>` : '';
  $('#drawer-meta').innerHTML = `${tagHtml(item.category)}<span>${esc(item.source_name)}</span><span class="publish-date ${item.published?'':'unverified'}">${esc(item.published || '发布时间待核实')}</span>${accessLabels[item.access_type]?`<span class="access access-${esc(item.access_type)}">${esc(accessLabels[item.access_type])}</span>`:''}<span class="item-score ${item.score>=8?'hot':''}">${item.score}</span>`;
  $('#drawer-title').textContent = item.title;
  const reasonBox = $('#drawer-reason');
  if(item.reason){ reasonBox.innerHTML = `<b>推荐理由</b> ${esc(item.reason)}`; reasonBox.hidden = false; } else reasonBox.hidden = true;
  const pointsBox = $('#drawer-points');
  pointsBox.innerHTML = points; pointsBox.hidden = !points;
  $('#drawer-excerpt').innerHTML = item.access_type!=='public' ? `<span class="drawer-label">正文摘要</span>${esc(item.access_note || '该内容需要额外访问权限，只保留标题。')}` : (item.excerpt ? `<span class="drawer-label">正文摘要</span>${esc(item.excerpt)}` : '<span class="drawer-label">正文摘要</span>（暂无可读正文）');
  $('#drawer-original').href = item.url;
  $('#drawer-star').textContent = item.starred ? '★ 已收藏' : '☆ 收藏';
  $('#drawer-star').classList.toggle('on', !!item.starred);
  $('#drawer').classList.add('open');
  $('#drawer').setAttribute('aria-hidden','false');
  $('#drawer-overlay').hidden = false;
}
function closeDrawer(){
  $('#drawer').classList.remove('open');
  $('#drawer').setAttribute('aria-hidden','true');
  $('#drawer-overlay').hidden = true;
}
$('#drawer-close').onclick = closeDrawer;
$('#drawer-overlay').onclick = closeDrawer;
$('#drawer-star').onclick = async () => {
  if(!drawerItem) return;
  await api('/api/item/action',{method:'POST',body:JSON.stringify({id:String(drawerItem.id),action:'star'})});
  drawerItem.starred = !drawerItem.starred;
  $('#drawer-star').textContent = drawerItem.starred ? '★ 已收藏' : '☆ 收藏';
  $('#drawer-star').classList.toggle('on', !!drawerItem.starred);
  loadItems(); loadStatus();
};
document.addEventListener('keydown', e => { if(e.key==='Escape') closeDrawer(); });

const runBtnEl=$('#run-btn'); if(runBtnEl) runBtnEl.onclick=async()=>{ await api('/api/run',{method:'POST',body:'{}'}); window.wasRunning=true; loadStatus(); };
$('#read-all').onclick=async()=>{await api('/api/read-all',{method:'POST',body:'{}'});loadItems();loadStatus();};
['search','group-filter','category-filter','access-filter','unread-only'].forEach(id=>$('#'+id).addEventListener(id==='search'?'input':'change',loadItems));
document.querySelectorAll('#level-seg .seg-item').forEach(btn=>btn.onclick=()=>{
  document.querySelectorAll('#level-seg .seg-item').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active'); loadItems();
});
$('#repair-btn').onclick=async()=>{
  await api('/api/run',{method:'POST',body:'{}'});
  $('#repair-btn').disabled=true; $('#repair-btn').textContent='正在校正……';
  window.wasRunning=true; loadStatus();
  const timer=setInterval(async()=>{const s=await api('/api/status');if(!s.fetch.running){clearInterval(timer);$('#repair-btn').disabled=false;$('#repair-btn').textContent='重新校正现有数据';loadItems();loadHistory();}},1500);
};
$('#save-settings').onclick=async()=>{
  await api('/api/settings',{method:'POST',body:JSON.stringify({auto_enabled:$('#auto-enabled').checked?'1':'0',schedule_times:$('#schedule-times').value,conflict_days:$('#conflict-days').value,keywords:$('#keywords').value})});
  $('#save-result').textContent='已保存'; setTimeout(()=>$('#save-result').textContent='',1800); loadStatus();
};

initBrandPicker(); loadStatus(); loadItems(); loadSources(); loadSettings(); loadChangelog(); setInterval(loadStatus,5000);
