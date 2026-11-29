(() => {
  const onFeed = () => location.origin === 'https://section.blog.naver.com'
    && ['/', '/home', '/BlogHome.naver', '/BlogHome.nhn'].includes(location.pathname);
  const visible = node => !!node?.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
  const textOf = node => (node?.textContent || '').replace(/\s+/g,'').trim();
  const feed = () => document.querySelector('.list_post_article_comments');
  const posts = () => [...(feed()?.querySelectorAll(':scope > .item') || [])].filter(visible);
  const pagination='[data-page="main_pagination"]';
  const pageNav = () => {
    const adjacent=feed()?.nextElementSibling;
    const nearby=adjacent?.matches(pagination)?adjacent:adjacent?.querySelector(pagination);
    return nearby || document.querySelector(pagination+'[current-page="blogHomeCtrl.currentPage"], bg-pagination[current-page="blogHomeCtrl.currentPage"] '+pagination);
  };
  const postKey = row => row && (moduleIn(row)?.getAttribute('data-cid') || row.querySelector('a.desc_inner')?.href || textOf(row));
  const pageNumber = () => {
    const nav = pageNav();
    if (!visible(nav)) return 1;
    const label = textOf(nav.querySelector('[aria-current="page"], [aria-selected="true"]'));
    return /^\d+$/.test(label) ? Number(label) : 0;
  };
  function next(page){
    const nav=pageNav();
    const exact=[...(nav?.querySelectorAll('a, button, [role="button"]') || [])].find(link=>visible(link)&&textOf(link)===String(page+1));
    const nextGroup=page%10===0 ? nav?.querySelector('a.button_next:not([aria-disabled="true"])') : null;
    return [exact,nextGroup].find(visible);
  }
  const signedOut = () => visible(document.querySelector('.heading_logout .title'))
    && document.querySelector('.heading_logout .title').textContent.includes('로그아웃 상태');
  const noPosts = () => visible(document.querySelector('.nothing_updatedpost, .heading_nobuddy'));
  const moduleIn = row => row.querySelector('.my_reaction [data-markuserreaction="true"][data-cid]');
  const face = module => module?.querySelector('a.u_likeit_button._face[aria-pressed]');
  const hearts = module => module?.querySelector('a._button[data-type="like"][aria-selected]');
  const hasReaction = module => face(module)?.getAttribute('aria-pressed') === 'true'
    || !!module?.querySelector('._faceLayer ._button[aria-selected="true"]');
  const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
  let job = null;

  function publish() {
    void chrome.runtime.sendMessage({type:'BUJA_HEART_PROGRESS',job:{...job}}).catch(()=>{});
  }
  function onSameFeed() {
    if (!onFeed() || signedOut() || !visible(feed()) || pageNumber()!==job.page) {
      throw Error('이웃새글 화면이 바뀌었습니다. 현재 화면을 확인해주세요.');
    }
  }
  async function waitFor(check, timeout=12000, settle=false) {
    const until = Date.now()+timeout;
    do {
      if (job.stop && !settle) return null;
      const found = check();
      if (found) return found;
      await sleep(160);
    } while (Date.now()<until);
    return null;
  }
  async function turnPage(link, expected) {
    const before = postKey(posts()[0]);
    link.scrollIntoView({block:'center',behavior:'instant'});
    link.click();
    const changed = await waitFor(()=>pageNumber()===expected && posts()[0] && postKey(posts()[0])!==before);
    if (!job.stop && !changed) throw Error('다음 목록을 확인하지 못했습니다. 페이지를 확인해주세요.');
  }
  async function like(row) {
    const module = await waitFor(()=>{
      onSameFeed();
      if (!row.isConnected) throw Error('글 목록이 바뀌어 중지했습니다.');
      const candidate = moduleIn(row);
      return candidate?.getAttribute('data-loaded')==='1' && face(candidate) && candidate;
    });
    if (job.stop) return;
    if (!module) throw Error('공감 상태가 아직 준비되지 않았습니다. 새글이 로딩된 뒤 다시 시도해주세요.');
    const id = module.getAttribute('data-cid');
    if (hasReaction(module)) return;

    const button = face(module);
    if (!visible(button) || button.getAttribute('aria-pressed')!=='false') {
      throw Error('이 글의 공감 버튼 상태를 확인하지 못했습니다.');
    }
    const checkTarget = () => {
      onSameFeed();
      if (!row.isConnected || moduleIn(row)!==module || module.getAttribute('data-cid')!==id) {
        throw Error('공감 확인 중 글 목록이 바뀌었습니다.');
      }
    };
    const selectHeart = () => {
      const heart = hearts(module);
      if (!visible(heart) || heart.getAttribute('aria-selected')!=='false') return false;
      heart.click();
      return true;
    };
    button.scrollIntoView({block:'center',behavior:'instant'});
    if (!selectHeart()) {
      button.click();
      const opened = await waitFor(()=>{
        checkTarget();
        if (hasReaction(module)) return 'recorded';
        return visible(hearts(module)) && 'menu';
      },4000,true);
      if (opened==='menu' && !job.stop && !hasReaction(module)) selectHeart();
      else if (opened==='menu' && job.stop) {
        button.click();
        return;
      }
    }
    const applied = await waitFor(()=>{
      checkTarget();
      return hearts(module)?.getAttribute('aria-selected')==='true' || face(module)?.getAttribute('aria-pressed')==='true';
    },12000,true);
    if (!applied) throw Error('공감이 적용됐는지 확인하지 못해 중지했습니다. 네이버 목록에서 마지막 글을 확인해주세요.');
    job.count++;
  }
  async function run() {
    try {
      const ready = await waitFor(()=>signedOut() || noPosts() || (posts().length && pageNumber()));
      if (!job.stop && signedOut()) throw Error('이 탭에서 네이버에 로그인한 뒤 다시 시작해주세요.');
      if (!job.stop && !ready) throw Error('네이버 이웃새글 목록을 확인하지 못했습니다.');
      while (!job.stop && job.checked < job.target && !noPosts()) {
        const rows=posts();
        job.page=pageNumber();
        publish();
        onSameFeed();
        for (const row of rows) {
          if (job.stop || job.checked>=job.target) break;
          onSameFeed();
          if (!row.isConnected || row.parentElement!==feed()) throw Error('이웃새글 목록이 바뀌어 중지했습니다.');
          if (moduleIn(row)) await like(row);
          if (!job.stop || hasReaction(moduleIn(row))) job.checked++;
          publish();
        }
        if (job.stop || job.checked>=job.target) break;
        const link = next(job.page);
        if (!link) break;
        await turnPage(link,job.page+1);
      }
      job.status = job.stop ? 'stopped' : job.checked>=job.target ? 'done' : 'exhausted';
    } catch (error) {
      job.status = 'error';
      job.error = error.message;
    }
    publish();
  }

  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if (sender.id!==chrome.runtime.id || sender.tab || !onFeed()) return;
    if (message.type==='BUJA_HEART_READ') reply({job});
    if (message.type==='BUJA_HEART_STOP') {
      if(job?.status==='running') job.stop = true;
      reply({job});
    }
    if (message.type!=='BUJA_HEART_START') return;
    if (!Number.isSafeInteger(message.target) || message.target<1 || job?.status==='running') {
      reply({error:'목표 횟수와 진행 중인 공감 작업을 확인해주세요.'});
      return;
    }
    job={count:0,checked:0,target:message.target,page:pageNumber() || 1,status:'running',stop:false};
    reply({job});
    void run();
  });
})();
