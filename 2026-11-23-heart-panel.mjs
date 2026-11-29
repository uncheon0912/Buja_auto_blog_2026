const feedUrl = 'https://section.blog.naver.com/BlogHome.naver';
const isFeed = raw => /^https:\/\/section\.blog\.naver\.com\/(?:BlogHome\.naver|BlogHome\.nhn|home)?(?:[?#]|$)/.test(raw||'');

export function mountHeartPanel({windowId,getEditor,act,notice}) {
  const $ = id=>document.getElementById(id);
  const button = $('heartOpen');
  const dialog = $('heartDialog');
  const key = 'heart-tab:'+windowId;
  let linkedId, job, eligible=false, busy=false, revision=0;

  function render() {
    const running = job?.status==='running';
    button.disabled = !running && !eligible;
    button.textContent = running ? '하트공감 '+(job.checked||0)+'/'+job.target : '하트공감';
    $('heartStart').disabled = busy || running || !eligible;
    $('heartStop').disabled = busy || !running || job.stop;
    $('heartTarget').disabled = running;
    const status = {running:job?.stop?'정지 중':'진행 중',stopped:'정지',done:'목표 달성',
      exhausted:'목록 끝',error:'중단'};
    $('heartStatus').textContent = job
      ? '확인 '+(job.checked||0)+'/'+job.target+'개 · 새 공감 '+job.count+'회 · '+job.page+'페이지 · '+status[job.status]+(job.error?' · '+job.error:'')
      : '페이지당 최대 10개 글을 확인하며 새 공감만 따로 셉니다.';
  }
  async function refresh() {
    const request = ++revision;
    const [stored,[tab]] = await Promise.all([chrome.storage.session.get(key),chrome.tabs.query({active:true,windowId})]);
    if (request!==revision) return;
    linkedId = stored[key];
    const editor = getEditor();
    eligible = !!(tab && ((tab.id===linkedId && isFeed(tab.url))
      || (editor?.platform==='naver' && !editor.invalid && tab.id===editor.tabId && tab.url===editor.url)));
    render();
  }
  async function connectFeed(tab) {
    if (tab?.windowId!==windowId || !tab.active || !isFeed(tab.url)) return false;
    if (job?.status==='running' && linkedId!==tab.id) throw Error('진행 중인 하트공감 작업을 먼저 정지해주세요.');
    await chrome.storage.session.set({[key]:tab.id});
    if (linkedId!==tab.id) job=null;
    await refresh();
    notice('네이버 이웃새글 탭을 하트공감에 연결했습니다.');
    return true;
  }
  async function send(tabId,type,extra) {
    const reply = await chrome.tabs.sendMessage(tabId,{type,...extra},{frameId:0});
    if (!reply || reply.error) throw Error(reply?.error || '이웃새글 탭의 하트공감 연결을 확인해주세요.');
    return reply.job;
  }
  async function sendWhenReady(tabId,type,extra) {
    const until = Date.now()+10000;
    do {
      const tab = await chrome.tabs.get(tabId).catch(()=>null);
      if (!tab || tab.windowId!==windowId) throw Error('이웃새글 탭이 닫혔습니다.');
      if (isFeed(tab.url) && tab.status==='complete') {
        try { return await send(tabId,type,extra); }
        catch (error) {
          if (!/Receiving end does not exist|Could not establish connection/i.test(error.message)) throw error;
        }
      } else if (tab.url?.startsWith('https://nid.naver.com/')) {
        throw Error('이웃새글 탭에서 네이버에 로그인한 뒤 다시 실행해주세요.');
      }
      await new Promise(resolve=>setTimeout(resolve,200));
    } while (Date.now()<until);
    throw Error('이웃새글 연결을 준비하지 못했습니다. 탭을 새로고침하고 다시 시작해주세요.');
  }
  function refreshSoon() { void act(refresh); }

  button.addEventListener('click',()=>act(async()=>{
    await refresh();
    if (!eligible && job?.status!=='running') return;
    if (!dialog.open) dialog.showModal();
    if (linkedId && job?.status!=='running') {
      const previous = await send(linkedId,'BUJA_HEART_READ').catch(()=>null);
      if (previous) job=previous;
    }
    render();
  }));
  $('heartForm').addEventListener('submit',event=>{
    event.preventDefault();
    if (busy || job?.status==='running') return;
    void act(async()=>{
      const target = $('heartTarget').valueAsNumber;
      if (!Number.isSafeInteger(target) || target<1) throw Error('목표 횟수를 1 이상의 정수로 입력해주세요.');
      busy=true;
      render();
      try {
        await refresh();
        if (!eligible) throw Error('현재 네이버 탭을 선택하고 연결해주세요.');
        let tab = linkedId && await chrome.tabs.get(linkedId).catch(()=>null);
        if (tab?.windowId!==windowId || !isFeed(tab.url)) {
          tab = await chrome.tabs.create({windowId,url:feedUrl,active:true});
          await chrome.storage.session.set({[key]:tab.id});
          linkedId=tab.id;
        } else if (!tab.active) await chrome.tabs.update(tab.id,{active:true});
        const targetTab = tab.id;
        job={count:0,checked:0,target,page:1,status:'running'};
        render();
        job=await sendWhenReady(targetTab,'BUJA_HEART_START',{target});
      } catch (error) {
        job={count:0,checked:0,target,page:1,status:'error',error:error.message};
      } finally {
        busy=false;
        await refresh();
      }
    });
  });
  $('heartStop').addEventListener('click',()=>act(async()=>{
    if (job?.status!=='running' || busy) return;
    busy=true;
    render();
    try { job=await send(linkedId,'BUJA_HEART_STOP'); }
    finally { busy=false; render(); }
  }));
  $('heartClose').addEventListener('click',()=>dialog.close());

  chrome.runtime.onMessage.addListener((msg,sender)=>{
    if (msg.type!=='BUJA_HEART_PROGRESS' || sender.id!==chrome.runtime.id
      || sender.tab?.id!==linkedId || sender.tab?.windowId!==windowId || !isFeed(sender.url)) return;
    job=msg.job;
    render();
  });
  chrome.tabs.onActivated.addListener(details=>{
    if (details.windowId===windowId) refreshSoon();
  });
  chrome.tabs.onUpdated.addListener((id,changes,tab)=>{
    if (tab.windowId!==windowId || !tab.active && id!==linkedId) return;
    if (changes.status==='loading' && id===linkedId && !busy && job?.status==='running') {
      job={...job,status:'error',error:'이웃새글 탭이 새로고침되었습니다. 마지막 공감 상태를 확인해주세요.'};
    }
    if (changes.url || changes.status) refreshSoon();
  });
  chrome.tabs.onRemoved.addListener((id,details)=>{
    if (details.windowId!==windowId) return;
    if (id===linkedId && job?.status==='running') {
      job={...job,status:'error',error:'이웃새글 탭이 닫혔습니다.'};
    }
    refreshSoon();
  });
  void act(async()=>{
    await refresh();
    if (!linkedId) return;
    const previous=await send(linkedId,'BUJA_HEART_READ').catch(()=>null);
    if (previous) job=previous;
    render();
  });
  return {refresh:refreshSoon,connectFeed};
}
