'use strict';
(()=>{
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function updateMotionLabel(element, value){
  value=String(value);
  if(element.textContent===value)return;
  if(!value){element.replaceChildren();return;}
  const label=document.createElement('span');
  label.className='motion-label';
  label.textContent=value;
  element.replaceChildren(label);
}


const fmtPub = s => {
  s = String(s || '');
  if(!s) return '';
  const [,m,d] = s.slice(0,10).split('-');
  const date = `${+m}月${+d}日`;
  return s.length > 10 ? `${date} ${s.slice(11,16)}` : date;
};

const localDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const WEEK = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
const shortDate = date => { const [,m,d] = date.split('-').map(Number); return `${m}月${d}日`; };
const shiftDay = (day, n) => { const d = new Date(day + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
// 发文日期与导入日期分开；未知发布时间单列，不归到导入当天。
const itemDayOf = it => String(it.published || '').trim().slice(0, 10);
// 时间点只显示「发布时间」；仅日期（如 "2026-06-26"）或无发布时间 → 不写（不拿发现时间冒充）
const itemTimeOf = it => {
  const s = String(it.published || '');
  return s.length > 10 ? s.slice(11, 16) : '';   // "2026-08-03T20:42:17" → "20:42"
};
let timelineDay = null;   // 单日模式：'YYYY-MM-DD'；null = 全部日期

function groupByDay(rows){
  const groups = [];
  for(const it of rows){
    const day = itemDayOf(it);
    const last = groups[groups.length - 1];
    if(last && last.day === day) last.items.push(it);
    else groups.push({day, items: [it]});
  }
  return groups;
}

// 时间线条目：时间点 + 圆点 + 原卡片（itemCard 原样内嵌，交互全部复用）
function timelineCard(item){
  return `<article class="tl-row" data-id="${item.id}">
    <time class="tl-time">${itemTimeOf(item)}</time>
    <span class="dot"></span>
    <div class="tl-card">${itemCard(item)}</div>
  </article>`;
}

// 日期分组标题：「8月8日 星期六 · 8 条」+ 今天/明天标签 + 查看这一天入口
function dayGroupHtml(group, clickable){
  if(!group.day) return `<section class="tl-day"><header class="tl-day-head" data-day=""><span class="tl-day-date">发布时间待核实</span><span class="tl-day-count">· ${group.items[0].day_total || group.items.length} 条</span><span class="tl-day-week">未按归档日推定</span></header><div class="timeline">${group.items.map(timelineCard).join('')}</div></section>`;
  const today=localDay(new Date()),tomorrow=localDay(new Date(Date.now()+86400000));
  return `<section class="tl-day">
    <header class="tl-day-head day-head" data-day="${group.day}">
      <span class="tl-day-date">${shortDate(group.day)}</span>
      <span class="tl-day-week">${WEEK[new Date(group.day + 'T00:00:00').getDay()]}</span>
      <span class="tl-day-count">· ${group.items[0].day_total || group.items.length} 条</span>
      ${group.day===today?'<span class="tl-day-tag today">今天</span>':''}
      ${group.day===tomorrow?'<span class="tl-day-tag soon">明天</span>':''}
      ${clickable?'<span class="day-head-link">查看这一天 ›</span>':''}
    </header>
    <div class="timeline">${group.items.map(timelineCard).join('')}</div>
  </section>`;
}


const HEAT_LEVEL = v => v <= 0 ? 0 : (v <= 2 ? 1 : (v <= 5 ? 2 : (v <= 9 ? 3 : 4)));
function loadCalendar(){
  const box = $('#calendar-heatmap');
  if(!box) return;
  const entries = calendarEntries;
  const countOf = {}; entries.forEach(e => { countOf[e.date] = e.count; });
  const today = new Date();
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const todayStr = fmt(today);
  const weeks = 26;
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay()+6)%7));
  const start = new Date(monday); start.setDate(monday.getDate() - (weeks-1)*7);
  let prevMonth = -1, cols = '';
  for(let w=0; w<weeks; w++){
    const colStart = new Date(start); colStart.setDate(start.getDate() + w*7);
    const m = colStart.getMonth();
    const label = m !== prevMonth ? `<span class="heat-month">${m+1}月</span>` : '<span class="heat-month"></span>';
    prevMonth = m;
    let cells = '';
    for(let r=0; r<7; r++){
      const d = new Date(colStart); d.setDate(colStart.getDate() + r);
      const ds = fmt(d);
      const c = countOf[ds] || 0;
      const sel = ds === selectedCalDay ? ' selected' : '';
      const isToday = ds === todayStr ? ' today' : '';
      cells += `<button class="heat-cell heat-${HEAT_LEVEL(c)}${sel}${isToday}" data-date="${ds}"
        title="${d.getMonth()+1}月${d.getDate()}日 · ${c ? c+' 条资讯' : '无资讯'}" aria-label="${d.getMonth()+1}月${d.getDate()}日，${c} 条"></button>`;
    }
    cols += `<div class="heat-col">${label}${cells}</div>`;
  }
  box.innerHTML = `<div class="heat-wrap"><div class="heat-grid">${cols}</div>
    <div class="heat-side">
      <span class="heat-less">少</span>
      <span class="heat-cell heat-1"></span><span class="heat-cell heat-2"></span>
      <span class="heat-cell heat-3"></span><span class="heat-cell heat-4"></span>
      <span class="heat-more">多</span>
      <span class="heat-note">近 ${weeks} 周 · 点击某一天查看当日资讯</span>
    </div></div>`;
  box.querySelectorAll('.heat-cell[data-date]').forEach(cell => cell.onclick = () => selectCalDay(cell.dataset.date));
}

const CL_KINDS = {new:'新增', improve:'优化', announce:'公告', removed:'移除'};
const WEEKDAYS = ['周日','周一','周二','周三','周四','周五','周六'];
// 更新日志条目只有 time（"2026-08-08 14:40"），日期一律从 time 前 10 位派生，不依赖不存在的 date 字段
const clDayOf = e => String(e.date || e.time || '').slice(0, 10);
const fmtClDate = date => { const [y,m,d] = date.split('-'); return `${y} 年 ${+m} 月 ${+d} 日`; };
const weekdayOf = date => WEEKDAYS[new Date(date+'T00:00:00').getDay()];

function entryHtml(e){
  const kind = CL_KINDS[e.kind] ? e.kind : 'improve';
  const points = (e.points||[]).map(p=>`<li class="cl-li"><span></span><strong>${esc(p.t)}</strong><span>${esc(p.d)}</span></li>`).join('');
  return `<li class="cl-entry">
    <aside class="cl-meta"><time class="cl-meta-time" datetime="${esc(clDayOf(e))}">${esc(e.time)}</time>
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
    const d = clDayOf(e);
    const day = days.find(g=>g.date===d);
    day ? day.entries.push(e) : days.push({date:d, entries:[e]});
  }
  $('#cl-days').innerHTML = days.length ? days.map(day=>`<section class="cl-day">
    <header class="cl-day-head"><time class="cl-day-date" datetime="${day.date}">${fmtClDate(day.date)}</time><span class="cl-day-weekday">${weekdayOf(day.date)}</span></header>
    <ol class="cl-entries">${day.entries.map(entryHtml).join('')}</ol>
  </section>`).join('') : '<div class="empty">还没有更新记录，用上面的表单记下第一条吧。</div>';
}


const {items:raw,at}=window.PUBLIC_FEED;
const items=[];
const titles=new Map();
for(const row of raw){
 const key=row.title.replace(/\s/g,'');
 const other=titles.get(key);
 if(other&&Math.abs(Date.parse(other.published)-Date.parse(row.published))<=7*86400000){
  other.also.push(row);
  continue;
 }
 row.also=[];items.push(row);titles.set(key,row);
}
const byId=new Map(items.map(i=>[i.id,i]));
const unique=values=>Array.from(new Set(values));
const categoryList=unique(items.map(i=>i.category));
const dates=unique(items.map(itemDayOf));
const calendarEntries=dates.map(date=>({date,count:items.filter(i=>itemDayOf(i)===date).length}));
const meta={
 radar:['综合雷达','查看已核对的校园资讯和教育政策。'],
 topics:['主题地图','按分类查找资讯，或浏览同一主题下的其他通知。'],
 topic:['主题详情','按发布时间从新到旧排列。'],
 history:['历史归档','点击热力图中的日期，查看当天发布的官网资讯。'],
 timeline:['活动日历','按原文提及的日期排列，实际安排请以官网为准。'],
 changelog:['更新日志','公开分享版']
};
const views=new Map();
const sliceSize=24;
let selectedCalDay=null;
let current='',category='全部',day='',results=[],expanded=false,sequence=[],position=-1,returnTo;
const dayLabel=day=>day.replaceAll('-','.');
function tags(item){
 return '<span class="tag cat-'+esc(item.category)+'">'+esc(item.category)+'</span>'+(item.education_policy?'<span class="topic-tag">教育政策</span>':'');
}
function itemCard(i){
 return `<article class="item no-excerpt" data-id="${i.id}"><div class="item-main">
 <a href="${esc(i.url)}" class="item-title" data-detail>${esc(i.title)}</a>
 <div class="item-meta">${tags(i)}<span>${esc(i.source_name)}</span><span class="publish-date">${esc(fmtPub(i.published))}</span></div>
 ${i.events.length?'<div class="dates">原文提及 · '+unique(i.events.map(e=>e.date)).join('、')+'</div>':''}</div>
 <div class="feed-card-status"><span class="item-score ${i.display_score>=6?'hot':''}">${i.display_score.toFixed(1)} <small>/10</small></span><span class="score-basis-caption">标题评分</span></div>
 <div class="feed-actions"><a class="card-original quiet" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">查看原文 ↗</a></div></article>`;
}
function list(target,rows,more=false){
 const old=views.get(target);
 const n=more?(old?.count||0)+sliceSize:sliceSize;
 const shown=rows.slice(0,n);
 const key=rows.map(i=>i.id).join(',')+'@'+n;
 const main=target.id==='items';
 if(key!==old?.key){
   const groups=groupByDay(shown);
   groups.forEach(g=>g.items[0].day_total=rows.filter(i=>itemDayOf(i)===g.day).length);
   target.innerHTML=groups.map(g=>dayGroupHtml(g,main)).join('')||'<div class="empty">没有匹配的资讯。可更换日期或筛选条件。</div>';
 }
 views.set(target,{rows,count:n,key});
 const button=$('#'+(main?'feed-more':target.id==='history-items'?'history-more':'topic-more'));
 button.hidden=rows.length<=n;
 if(!button.hidden)button.querySelector('button').textContent='加载更多 · 还有 '+(rows.length-n)+' 条';
}
function more(id){const host=$(id);list(host,views.get(host).rows,true)}
$('#topic-items').insertAdjacentHTML('afterend','<div id="topic-more" class="feed-more" hidden><button class="quiet">加载更多</button></div>');
$('#topic-more button').onclick=()=>more('#topic-items');
$('#history-more-btn').onclick=()=>more('#history-items');
$('#load-more-btn').onclick=()=>more('#items');
for(const group of unique(items.map(i=>i.source_group)))$('#group-filter').add(new Option(group,group));
$('#group-filter').add(new Option('全部来源',''),0);
$('#group-filter').selectedIndex=0;
function filter(){
 const q=$('#search').value.trim().toLowerCase(), group=$('#group-filter').value;
 const lo=Number($('#score-min').value||0),hi=Number($('#score-max').value||10);
 results=items.filter(i=>(!group||group===i.source_group)&&(!q||i.title.toLowerCase().includes(q))&&
 (category==='全部'||(category==='重要教育政策'?i.education_policy:i.category===category))&&
 i.display_score>=lo&&(hi===6&&lo===0?i.display_score<6:i.display_score<=hi));
 const days=unique(results.map(itemDayOf)),idx=days.indexOf(day);
 if(idx<0)day='';
 const chosen=day?results.filter(i=>itemDayOf(i)===day):results;
 $('#day-nav').hidden=!day;
 $('#day-title').textContent=day;
 $('#day-prev').disabled=idx<0||idx===days.length-1;
 $('#day-next').disabled=idx<=0;
 $('#day-prev').onclick=()=>{day=days[idx+1];filter()};
 $('#day-next').onclick=()=>{day=days[idx-1];filter()};
 const summary=$('#feed-filter-summary');
 summary.hidden=!(day||group||q||lo||hi!==10||category!=='全部');
 summary.innerHTML='<span>'+esc([category,group,q,day,lo||hi!==10?lo+'–'+hi+' 分':''].filter(Boolean).join(' · '))+' · '+chosen.length+' 条</span><button class="quiet">清除全部筛选</button>';
 summary.querySelector('button').onclick=()=>{day='';category='全部';for(const id of ['search','score-min','score-max','group-filter'])$('#'+id).value='';filter()};
 all('[data-cat]').forEach(n=>n.classList.toggle('active',n.dataset.cat===category));
 all('[data-level]').forEach(n=>n.classList.toggle('active',Number(n.dataset.level)===lo&&hi===10));
 all('[data-lo]').forEach(n=>n.classList.toggle('active',+n.dataset.lo===lo&&+n.dataset.hi===hi));
 list($('#items'),chosen);
}
$('#filter-toggle').onclick=()=>{
 const p=$('#filter-panel');p.hidden=!p.hidden;
 $('#filter-toggle').setAttribute('aria-expanded',String(!p.hidden));
 $('#filter-toggle').classList.toggle('active',!p.hidden);
};
$('#day-all').onclick=()=>{day='';filter()};
all('[data-cat]').forEach(n=>n.onclick=()=>{category=n.dataset.cat;day='';filter()});
all('[data-level],[data-lo]').forEach(n=>n.onclick=()=>{
 $('#score-min').value=n.dataset.lo??n.dataset.level;
 $('#score-max').value=n.dataset.hi??'';
 filter()
});
let searchTimer;
$('#search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(filter,100)};
for(const id of ['group-filter','score-min','score-max'])$('#'+id).onchange=filter;
const top=items.filter(i=>i.display_score>=6&&Date.parse(at.slice(0,10))-Date.parse(itemDayOf(i))<=14*86400000).sort((a,b)=>b.display_score-a.display_score).slice(0,20);
function hot(){
 $('#hot-date').textContent=at.slice(5,10).replace('-','.');
 $('#hot-expand').hidden=top.length<=10;
 $('#hot-expand').textContent=expanded?'收起':'查看全部 ›';
 $('#hot-list').innerHTML=top.slice(0,expanded?20:10).map((i,k)=>`<li class="hot-item" data-id="${i.id}">
 <span class="hot-rank${k<3?' top':''}">${k+1}</span><span class="hot-category topic-tag">${esc(i.category)}</span>
 <button class="hot-title">${esc(i.title)}</button><span class="hot-source">${esc(i.source_name)}</span>
 <time class="hot-time">${fmtPub(i.published)}</time><span class="hot-score">${i.display_score.toFixed(1)} <small>/10</small></span>
 <button class="hot-detail quiet">查看详情</button></li>`).join('')||'<li>暂无推荐</li>';
}
$('#hot-expand').onclick=()=>{expanded=!expanded;hot()};
function selectCalDay(date){
 const cal=$('#calendar-heatmap');
 const selected=cal.dataset.day===date?'':date;
 cal.dataset.day=selected;
 cal.querySelectorAll('[data-date]').forEach(n=>n.classList.toggle('selected',n.dataset.date===selected));
 const rows=selected?items.filter(i=>itemDayOf(i)===selected):items;
 updateMotionLabel($('#history-count'),(selected?selected+' · ':'')+rows.length+' 条');
 list($('#history-items'),rows);
}
function topics(){
 $('#topic-count').textContent=categoryList.length+' 个分类';
 $('#topics').innerHTML='<div class="topic-block"><h3>校园主题</h3><div class="topic-grid">'+categoryList.map(c=>{
  const rows=items.filter(i=>i.category===c);
  return `<a class="topic-card category" href="#topic/${encodeURIComponent(c)}"><div class="topic-head"><b>${esc(c)}</b><span class="topic-more">查看全部 ›</span></div><p class="topic-desc">${esc(rows[0].title)}</p><span class="topic-count">${rows.length} 条</span></a>`
 }).join('')+'</div></div>';
}
function timeline(){
 const days=new Map();
 for(const i of items)for(const d of unique(i.events.map(e=>e.date))){
  if(!days.has(d))days.set(d,[]);days.get(d).push(i);
 }
 const rows=Array.from(days).sort(([a],[b])=>b.localeCompare(a));
 $('#timeline').innerHTML=rows.map(([d,articles])=>`<section class="tl-day"><header class="tl-day-head"><b>${dayLabel(d)}</b> · ${articles.length} 条</header>${articles.map(i=>`<article data-id="${i.id}"><span class="dot"></span><div><button class="hot-title">${esc(i.title)}</button><small>${esc(i.source_name)} · 发布于 ${itemDayOf(i)}</small></div></article>`).join('')}</section>`).join('')||'<p>暂无明确日期</p>';
 views.set($('#timeline'),{rows:unique(rows.flatMap(r=>r[1]))});
}
const visited=new Set();
function prepareHistory(){
 if(visited.has('history'))return;
 loadCalendar();
 selectCalDay('');
 visited.add('history');
}
function route(){
 let [name,arg]=location.hash.slice(1).split('/');
 if(!Object.hasOwn(meta,name))name='radar';
 try{arg=decodeURIComponent(arg||'')}catch{arg=''}
 if(name==='topic'&&!categoryList.includes(arg))name='topics';
 close();
 window.scrollTo(0,0);
 current=name;
 const nav=name==='topic'?'topics':name;
 all('.nav').forEach(n=>{const on=n.dataset.page===nav;n.classList.toggle('active',on);if(on)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current')});
 all('.page').forEach(n=>n.classList.toggle('active',n.id==='page-'+name));
 document.body.dataset.activePage=name;
 $('#sidebar-admin').open=false;
 $('#home-controls').hidden=name!=='radar';
 $('#page-header').hidden=name==='changelog';
 updateMotionLabel($('#page-title'),name==='topic'?arg:meta[name][0]);
 $('#page-subtitle').textContent=meta[name][1];
 if(!visited.has(name)){
  if(name==='radar'){hot();filter()}
  if(name==='history')prepareHistory()
  if(name==='topics')topics();
  if(name==='timeline')timeline();
  if(name==='changelog')renderChangelog([{date:at.slice(0,10),time:at.slice(11),kind:'improve',title:'公开版同步综合雷达和阅读窗',detail:'新增按日期分组、标题评分区间、重要教育政策筛选、主题地图、日期热力图和连续翻篇。官网链接逐条核对，详情可查看同一来源和同类资讯。'}]);
  visited.add(name)
 }
 if(name==='topic'){
  const rows=items.filter(i=>i.category===arg);
  $('#topic-detail-title').textContent=arg;
  $('#topic-detail-sub').textContent=rows.length+' 条';
  list($('#topic-items'),rows)
 }

}
all('.nav').forEach(n=>n.onclick=()=>{if(location.hash==='#'+n.dataset.page)route();else location.hash=n.dataset.page});
$('#topic-back').onclick=()=>location.hash='topics';
window.addEventListener('hashchange',route);
function display(i,rows){
 const d=$('#drawer');
 const first=d.inert;
 if(first)returnTo=document.activeElement;
 sequence=rows;position=rows.indexOf(i);
 $('#drawer-meta').innerHTML=tags(i)+'<span>'+esc(i.source_name)+'</span><time>'+itemDayOf(i)+'</time>';
 updateMotionLabel($('#drawer-title'),i.title);
 $('#reader-context').hidden=true;
 $('#reader-details-toggle').setAttribute('aria-expanded','false');
 $('#drawer-reason').textContent='标题评分 '+i.display_score.toFixed(1)+' / 10。评分结合标题、发布日期和来源，仅供浏览参考。';
 $('#drawer-content').hidden=false;
 const renderLinks=()=>{
  if(d.inert||sequence[position]!==i)return;
 $('#drawer-content').innerHTML='<h3>官网信息</h3><p>'+esc(i.source_name)+' · '+esc(new URL(i.url).hostname)+'</p><p>发布于 '+itemDayOf(i)+'。点「查看原文」阅读完整内容和附件。</p>'+
 (i.events.length?'<h3>原文提及的日期</h3><p>'+unique(i.events.map(e=>e.date)).join(' · ')+'</p>':'')+
 (i.also.length?'<h3>同题其他来源</h3>'+i.also.map(r=>`<a class="public-link" target="_blank" rel="noopener noreferrer" href="${esc(r.url)}">${esc(r.source_name)} · ${itemDayOf(r)}</a>`).join(''):'')+
 '<h3>同类资讯</h3>'+items.filter(r=>r.category===i.category&&r!==i).slice(0,5).map(link).join('');
 };
 const renderRelated=()=>{
  if(d.inert||sequence[position]!==i)return;
 $('#reader-related').innerHTML='<h3>同一来源</h3>'+ (items.filter(r=>r.source_name===i.source_name&&r!==i).slice(0,6).map(link).join('')||'<p>暂无其他资讯</p>');
 };
 renderLinks();
 $('#reader-related').replaceChildren();
 $('#drawer-original').href=i.url;
 $('#reader-prev').disabled=position<=0;
 $('#reader-next').disabled=position>=rows.length-1;
 $('#reader-more').open=false;
 $('#copy-status').textContent='';
 $('#drawer-overlay').hidden=false;
 d.inert=false;d.classList.add('open');d.setAttribute('aria-hidden','false');
 document.body.classList.add('article-open');
 if(first&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  requestAnimationFrame(()=>requestAnimationFrame(renderRelated));
 else renderRelated();
 d.querySelector('.drawer-body').scrollTop=0;
 if(!d.contains(document.activeElement)||document.activeElement.disabled)$('#drawer-close').focus({preventScroll:true});
}
function link(i){return `<button class="public-link" data-id="${i.id}">${esc(i.title)}<small>${itemDayOf(i)}</small></button>`}
function close(){
 const d=$('#drawer');if(d.inert)return;
 d.inert=true;d.classList.remove('open');d.setAttribute('aria-hidden','true');
 document.body.classList.remove('article-open');$('#drawer-overlay').hidden=true;
 returnTo?.focus({preventScroll:true});
}
document.addEventListener('click',e=>{
 const date=e.target.closest('#items .day-head');
 if(date){day=date.dataset.day;filter();$('#day-nav').scrollIntoView({block:'center'});return}
 if(e.target.closest('.card-original')||e.target.closest('a:not([data-detail])'))return;
 const target=e.target.closest('.item[data-id],.hot-item[data-id],#timeline article[data-id],.public-link');
 if(!target)return;
 e.preventDefault();
 const item=byId.get(+target.dataset.id);
 const group=target.closest('.feed,#timeline');
 display(item,views.get(group)?.rows||(target.matches('.public-link')?items:top));
});
$('#drawer-close').onclick=$('#drawer-overlay').onclick=close;
$('#reader-details-toggle').onclick=()=>{const el=$('#reader-context');el.hidden=!el.hidden;$('#reader-details-toggle').setAttribute('aria-expanded',String(!el.hidden))};
$('#reader-prev').onclick=()=>display(sequence[position-1],sequence);
$('#reader-next').onclick=()=>display(sequence[position+1],sequence);
$('#reader-copy').onclick=async()=>{
 const u=$('#drawer-original').href;
 $('#reader-more').open=false;
 try{await navigator.clipboard.writeText(u);if(u===$('#drawer-original').href)$('#copy-status').textContent='已复制'}
 catch{$('#copy-status').textContent='请复制原文链接'}
};
document.addEventListener('keydown',e=>{
 if($('#drawer').inert)return;
 if(e.key==='Escape'){if($('#reader-more').open)$('#reader-more').open=false;else close()}
 if(e.key==='Tab'){
  const nodes=all('#drawer :is(button:not(:disabled),a,summary)').filter(n=>n.getClientRects().length);
  const edge=e.shiftKey?nodes[0]:nodes.at(-1);
  if(document.activeElement===edge){e.preventDefault();(e.shiftKey?nodes.at(-1):nodes[0]).focus()}
 }
});
function theme(name){
 document.documentElement.dataset.theme=name;
 $('#brand-logo').src='brand/'+(name==='modern'?'dark-5':'light-4')+'.png';
 all('#theme-seg button').forEach(n=>n.classList.toggle('active',n.dataset.theme===name));
}
all('#theme-seg button').forEach(n=>n.onclick=()=>{theme(n.dataset.theme);try{localStorage.setItem('fusheng-theme',n.dataset.theme)}catch{}});
theme(document.documentElement.dataset.theme==='modern'?'modern':'gongwen');
route();
if('requestIdleCallback' in window)requestIdleCallback(deadline=>{
 if(deadline.timeRemaining()>12)prepareHistory();
});
})();
