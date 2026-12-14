(async () => {
  const {blogLink,blogThreadMode,threadImageStyles,validateThreadPost}=await import(chrome.runtime.getURL('2026-11-23-threads-blog.mjs'));
  const visible = node => node && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
  function createButton() {
    return [...document.querySelectorAll('button,[role="button"],a[href="/create"]')].find(node => {
      const label = node.getAttribute('aria-label') || node.querySelector('svg title')?.textContent || node.innerText;
      return visible(node) && (node.getAttribute('href') === '/create' || /^(만들기|작성|새 스레드|스레드 작성|새로운 스레드|Create|New thread|Create thread)$/i.test(label?.trim()));
    });
  }
  const editor = () => {
    const fields = [...document.querySelectorAll('[role="dialog"] [contenteditable="true"]')].filter(visible);
    return fields.length === 1 ? fields[0] : null;
  };
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483646';
  const ui = host.attachShadow({mode:'closed'});
  ui.innerHTML = `<style>
    *{box-sizing:border-box}section{font:15px/1.5 system-ui;color:#eaf5f2;background:#172425;border:1px solid #50726b;border-radius:16px;padding:16px;width:min(360px,94vw);max-height:78vh;overflow:auto;box-shadow:0 8px 30px #0004}
    button,textarea,select,input{font:inherit;border:1px solid #64918a;border-radius:8px;padding:8px}button{cursor:pointer;background:#b3ecdc;color:#152921;margin:4px 2px}button:disabled{opacity:.5}label,textarea,select,input{display:block;width:100%;margin:6px 0}textarea,select{background:#fff;color:#152921}img{width:70px;height:70px;object-fit:cover;margin:3px}[hidden]{display:none!important}
    section{color-scheme:dark;background:#171719;color:#f4f4f5;border-color:#414145;padding:16px;box-shadow:0 12px 36px #0006}
    #grip{position:sticky;top:-16px;z-index:1;display:flex;align-items:center;gap:8px;margin:-16px -16px 14px;padding:10px 16px;background:#202022;border-bottom:1px solid #38383c;cursor:move;touch-action:none;user-select:none}
    #mark{display:grid;place-items:center;width:36px;height:36px;color:#ccc}#mark canvas{width:100%;height:100%}
    #dismiss{margin-left:auto;font-size:22px;line-height:1;padding:6px 10px}
    label{color:#d8d8db;font-weight:600;margin-top:12px}textarea,select,input{background:#242427;color:#fafafa;border-color:#55555a;font-weight:400;padding:10px}
    button{background:#303034;color:#eee;border-color:#505055;transition:background .15s,transform .15s}#draft,#insert,#yes,#images{background:#f4f4f5;color:#181818}
    button:hover:enabled{filter:brightness(1.15);transform:translateY(-1px)}button:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #c4c6ff;outline-offset:2px}
    section[data-folded]{min-height:0;padding:0;overflow:hidden}
    section[data-folded] #grip{position:static;margin:0;padding:4px 8px;border-bottom:0}
    section[data-folded] #mark{width:26px;height:26px}
    section[data-folded] button{padding:4px 7px;margin:0}
    @media(prefers-reduced-motion:reduce){button{transition:none}button:hover:enabled{transform:none}}
  </style><section><header id="grip"><span id="mark" aria-hidden="true">◎</span><strong>슈퍼노바 · Threads</strong><button id="resume" type="button" hidden>펼치기</button><button id="dismiss" type="button" aria-label="패널 닫기" title="닫기">×</button></header><div id="offer">이 계정에 올릴 Threads 글을 준비할까요?<br><button id="yes">준비하기</button><button id="later">나중에</button></div>
  <div id="work" hidden>
  <label>작성 방식<select id="draftMode"><option value="general">일반 글</option><option value="blog">블로그 유입형</option></select></label>
  <label id="topicField">주제와 요청<textarea id="topic" rows="2"></textarea></label>
  <div id="blogFields" hidden><label>블로그 원문<textarea id="blogSource" rows="5" maxlength="60000"></textarea></label>
  <button id="loadBlogDraft" type="button">현재 블로그 초안 가져오기</button>
  <label>첫 댓글용 블로그 주소<input id="blogUrl" type="url" maxlength="4000" placeholder="https://"></label></div><label>이미지 개수<select id="count"></select></label><label id="ratioField" hidden>이미지 비율<select id="ratio"><option value="1:1">1:1</option><option value="4:5">4:5</option><option value="3:4">3:4 (인스타 카드뉴스)</option><option value="16:9">16:9</option><option value="9:16">9:16</option></select></label><label id="styleField" hidden>이미지 스타일<select id="style"></select></label><button id="draft">게시글과 프롬프트 생성</button><label>게시할 글<textarea rows="5" id="post"></textarea></label><div id="postSize" hidden></div><div id="prompts"></div><button id="images" hidden>이미지 생성</button><div id="gallery"></div><button id="insert">Threads 작성창에 넣기</button><div id="commentTools" hidden><button id="copyFirstComment" type="button">첫 댓글 링크 복사</button><button id="insertFirstComment" type="button">첫 댓글 작성창에 넣기</button></div><button id="fold">접기</button></div><div id="status" role="status"></div></section>`;
  const el = id => ui.getElementById(id);
  const box=ui.querySelector('section');
  const grip=el('grip');
  let scene,closed=false;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  el('dismiss').onpointerdown=e=>e.stopPropagation();
  el('dismiss').onclick=()=>{closed=true;observer.disconnect();scene?.dispose();host.remove();};
  async function decorate(){
    if(motion.matches)return;
    try{
     const {createStudioScene}=await import(chrome.runtime.getURL('2026-11-18-studio-scene.mjs'));
     if(closed)return;
     const mark=el('mark');scene=createStudioScene(mark,motion,matchMedia('(pointer:fine)'));
     if(scene){mark.firstChild.remove();scene.render(true);}
    }catch{}
  }
  let anchored=false, expandedSize=null;
  const handles=[];
  function place(x,y,w,h){
    const folded=box.hasAttribute('data-folded');
    w=Math.min(innerWidth,Math.max(240,w));h=Math.min(innerHeight,folded ? h : Math.max(120,h));
    Object.assign(host.style,{left:Math.max(0,Math.min(innerWidth-w,x))+'px',top:Math.max(0,Math.min(innerHeight-h,y))+'px',right:'auto',bottom:'auto'});
    Object.assign(box.style,{width:w+'px',height:folded ? '' : h+'px',maxHeight:'none'});
    anchored=true;
  }
  function drag(handle,corner){
    handle.onpointerdown=e=>{
      if(e.button!==0 || e.target.closest('button'))return;
      e.preventDefault();handle.setPointerCapture(e.pointerId);
      const r=host.getBoundingClientRect(),sx=e.clientX,sy=e.clientY;
      handle.onpointermove=m=>{
        const dx=m.clientX-sx,dy=m.clientY-sy;
        if(!corner){place(r.x+dx,r.y+dy,r.width,r.height);return;}
        const west=corner.endsWith('w'),north=corner.startsWith('n');
        const w=Math.min(west?r.right:innerWidth-r.left,Math.max(240,r.width+(west?-dx:dx)));
        const h=Math.min(north?r.bottom:innerHeight-r.top,Math.max(120,r.height+(north?-dy:dy)));
        place(west?r.right-w:r.left,north?r.bottom-h:r.top,w,h);
      };
      handle.onlostpointercapture=()=>{handle.onpointermove=null;};
    };
  }
  drag(grip,'');
  for(const corner of ['nw','ne','sw','se']){
    const h=document.createElement('span');h.style.cssText='position:absolute;width:16px;height:16px;z-index:2;touch-action:none;cursor:'+corner+'-resize;'+(corner[0]==='n'?'top':'bottom')+':0;'+(corner[1]==='w'?'left':'right')+':0';
    ui.append(h);handles.push(h);drag(h,corner);
  }
  addEventListener('resize',()=>{if(anchored){const r=host.getBoundingClientRect();place(r.x,r.y,r.width,r.height);}});
  for (const [value,label] of Object.entries(threadImageStyles)) el('style').add(new Option(label,value));
  // The closed shadow root hides these fields from the page's shortcut handlers.
  // Keep native text editing and IME behavior by stopping propagation only.
  for (const type of ['keydown','keypress','keyup','beforeinput','paste']) {
    ui.addEventListener(type,event=>{
      if(event.target.matches?.('textarea,input'))event.stopPropagation();
    });
  }
  let batch='',seriesSeed=crypto.randomUUID();
  el('style').onchange=()=>{clearPhotos();};
  for(let i=0;i<=10;i++) el('count').add(new Option(i ? i+'장' : '글만 작성',String(i)));
  const files=[];
  const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const status = value => {el('status').textContent=value;};
  let running=false, lastAttachment=null;
  const mediaPreview = image => /^(blob:|data:image\/)/i.test(image.currentSrc || image.src);
  const prompts = () => [...el('prompts').querySelectorAll('textarea')];
  function action(id,fn){
    el(id).onclick=async()=>{
      if(running)return;
      running=true;
      const controls=[...ui.querySelectorAll('button,textarea,select,input')];
      controls.filter(node=>node.id!=='dismiss').forEach(node=>node.disabled=true);
      try{await fn();}catch(error){status(error.message);}
      finally{running=false;controls.forEach(node=>node.disabled=false);}
    };
  }
  async function request(message){
    const response=await chrome.runtime.sendMessage(message);
    if(!response?.ok)throw Error(response?.error||'확장 프로그램 연결을 확인해주세요.');
    return response.data;
  }
  async function generate(kind,prompt){
    const {id}=await request({type:'THREAD_START',kind,mode:el('draftMode').value,style:el('style').value,post:el('post').value,batch,index:files.length,seriesSeed,count:Number(el('count').value),prompt});
    for(let i=0;i<380;i++){
      await sleep(1000);
      const result=await request({type:'THREAD_STATUS',id});
      if(result.status==='done')return result.output;
      if(!['running','preparing'].includes(result.status))throw Error(result.error||'생성이 중단되었습니다.');
    }
    throw Error('Gemini 응답 대기 시간이 지났습니다.');
  }
  function clearPhotos(){files.length=0;el('gallery').replaceChildren();}
  function resetPrompts(){clearPhotos();el('prompts').replaceChildren();el('images').hidden=true;}
  el('ratio').onchange=clearPhotos;
  el('count').onchange=()=>{el('styleField').hidden=el('ratioField').hidden=!Number(el('count').value);resetPrompts();status('선택한 개수로 초안을 생성하세요.');};
  let commentDraft=null;
  function renderBlog(){
    const active=el('draftMode').value===blogThreadMode;
    el('topicField').hidden=active;
    el('blogFields').hidden=!active;
    el('commentTools').hidden=!active;
    if(active){
      const post=el('post').value.trim();
      const lineCount=post ? post.split(/\r?\n/).filter(line=>line.trim()).length : 0;
      el('postSize').textContent=[...post].length+'/100자 · '+lineCount+'줄';
    }
    el('postSize').hidden=!active;
  }
  el('draftMode').onchange=renderBlog;
  el('post').oninput=renderBlog;
  renderBlog();
  action('loadBlogDraft',async()=>{
    const data=await request({type:'THREAD_BLOG_SOURCE'});
    el('blogSource').value=data.source;
    status('현재 블로그 초안의 제목과 본문을 가져왔습니다.');
  });
  action('copyFirstComment',async()=>{
    await navigator.clipboard.writeText(blogLink(el('blogUrl').value));
    status('첫 댓글용 링크를 복사했습니다. 올린 Threads 글의 첫 댓글에 붙여넣으세요.');
  });
  action('insertFirstComment',async()=>{
    if(!commentDraft)throw Error('블로그 유입형 본문을 Threads 작성창에 먼저 넣어주세요.');
    const field=editor(), dialog=field?.closest('[role="dialog"]');
    const flatten=value=>value.replace(/\s+/g,' ').trim();
    const expected=flatten(commentDraft.post);
    const replyDialog=dialog && /답글|댓글|reply/i.test(
      [dialog.getAttribute('aria-label'),...(Array.from(dialog.querySelectorAll('[aria-label],[role="heading"]'),node=>node.getAttribute('aria-label')||node.innerText || ''))].join(' ')
    );
    const inDialog=dialog && flatten(dialog.innerText).includes(expected);
    const detailPost=/^\/@[^/]+\/post\/[^/]+/.test(location.pathname)
      && [...document.querySelectorAll('main [dir="auto"],[role="main"] [dir="auto"]')].some(node=>visible(node)&&flatten(node.innerText || '')===expected);
    if(!field || !replyDialog || (!inDialog && !detailPost)){
      throw Error('방금 올린 글의 답글 창을 연 뒤 다시 눌러주세요. 첫 댓글용 링크 복사도 사용할 수 있습니다.');
    }
    if(field.innerText.trim())throw Error('작성 중인 답글이 있습니다. 빈 답글 창에서 다시 눌러주세요.');
    const link=blogLink(el('blogUrl').value);
    field.focus();
    document.execCommand('insertText',false,link);
    if(field.innerText.trim()!==link)throw Error('첫 댓글 링크 입력 결과를 확인해주세요.');
    status('답글 창에 링크를 넣었습니다. 내용을 확인한 뒤 댓글을 게시하세요.');
  });
  request({type:'THREAD_BLOG_READ'}).then(ready=>{
    if(!ready)return;
    commentDraft=ready;
    if(el('post').value || el('topic').value || el('blogSource').value)return;
    el('draftMode').value=blogThreadMode;
    el('post').value=ready.post;
    el('blogUrl').value=ready.link;
    renderBlog();
  }).catch(()=>{});
  action('draft',async()=>{
    const isBlog=el('draftMode').value===blogThreadMode;
    const source=el(isBlog?'blogSource':'topic').value;
    if(!source.trim())throw Error(isBlog?'블로그 원문을 입력해주세요.':'주제를 입력해주세요.');
    if(isBlog)blogLink(el('blogUrl').value);
    status('Gemini가 게시글을 작성하고 있습니다.');
    seriesSeed=crypto.randomUUID();
    const result=await generate('article',source);
    resetPrompts();el('post').value=result.text;
    renderBlog();
    result.prompts.forEach((prompt,i)=>{
      const label=document.createElement('label'),field=document.createElement('textarea');
      label.textContent=(i+1)+'번 이미지 프롬프트';field.value=prompt;field.oninput=clearPhotos;
      label.append(field);el('prompts').append(label);
    });
    el('images').hidden=!result.prompts.length;status('게시글을 확인하세요.');
  });
  action('images',async()=>{
    if(prompts().some(f=>!f.value.trim()))throw Error('이미지 프롬프트를 입력해주세요.');
    clearPhotos();
    batch=crypto.randomUUID();
    for(const field of prompts()){
      status('이미지 생성 중 · '+(files.length+1)+'/'+prompts().length+'장');
      const {data}=await generate('image',field.value+'\n최종 캔버스: '+el('ratio').value+(el('ratio').value==='3:4'?' (1080×1440 세로)':''));
      const blob=await (await fetch(data)).blob();
      files.push(new File([blob],'threads-'+(files.length+1)+'.'+blob.type.split('/')[1],{type:blob.type}));
      const img=document.createElement('img');img.src=data;img.alt=files.length+'번 이미지';el('gallery').append(img);
    }
    status('이미지가 준비되었습니다.');
  });
  action('insert',async()=>{
    const mode=el('draftMode').value;
    const post=validateThreadPost(el('post').value,mode);
    const link=mode===blogThreadMode?blogLink(el('blogUrl').value):'';
    if(files.length!==Number(el('count').value))throw Error('선택한 장수의 이미지를 먼저 생성해주세요.');
    if(!editor())createButton()?.click();
    for(let i=0;i<35&&!editor();i++)await sleep(100);
    const field=editor(),dialog=field?.closest('[role="dialog"]');
    if(!field || !dialog)throw Error('Threads에서 새 작성창을 연 뒤 다시 눌러주세요.');
    const normalize=s=>mode===blogThreadMode?s.trim().replace(/\r\n/g,'\n'):s.replace(/\s+/g,' ').trim();
    const previews=()=>[...dialog.querySelectorAll('img')].filter(img=>visible(img) && mediaPreview(img));
    const pending=lastAttachment?.dialog===dialog && lastAttachment.post===post
      && files.length===lastAttachment.files.length && files.every((file,i)=>file===lastAttachment.files[i]);
    if (!pending) {
      if(field.innerText.trim() || previews().length || dialog.querySelector('video'))throw Error('작성 중인 내용이 있습니다. 빈 작성창을 열어주세요.');
      field.focus();
      document.execCommand('insertText',false,post);
    }
    if(normalize(field.innerText)!==normalize(post))throw Error('게시글 입력 결과를 확인해주세요.');
    const ready = async()=>{
      if(mode===blogThreadMode) {
        commentDraft=await request({type:'THREAD_BLOG_SAVE',post,link});
        status('본문을 입력했습니다. 직접 게시한 뒤 답글 창을 열고 첫 댓글 링크를 넣으세요.');
      } else {
        status(files.length?'글과 사진 '+files.length+'장을 입력했습니다. 확인한 뒤 직접 게시하세요.'
          :'글을 입력했습니다. 확인한 뒤 직접 게시하세요.');
      }
    };
    if(!files.length){await ready();return;}

    const previewCount=()=>{
      const removeControls=[...dialog.querySelectorAll('button[aria-label],[role="button"][aria-label]')].filter(button=>
        visible(button) && /^(?:사진|이미지|미디어)\s*(?:삭제|제거)|^(?:remove|delete)\s+(?:photo|image|media)/i.test(button.getAttribute('aria-label')));
      return Math.max(previews().length,removeControls.length);
    };
    const count=previewCount();
    if(count!==files.length){
      if(count>0)throw Error('사진 '+count+'장을 확인했습니다. 작성창에서 첨부 상태를 확인해주세요.');
      const data=new DataTransfer();
      files.forEach(file=>data.items.add(file));
      const input=[...dialog.querySelectorAll('input[type="file"]')].find(item=>
        !item.disabled && /image|\.(?:png|jpe?g|webp)/i.test(item.accept) && (files.length===1 || item.multiple));
      if(pending && lastAttachment.path==='paste')throw Error('글은 입력됐습니다. 사진 미리보기가 보이지 않으면 작성창의 사진 버튼으로 첨부해주세요.');
      const useInput=input && !pending;
      lastAttachment={dialog,post,files:[...files],path:useInput?'input':'paste'};
      if(useInput){
        input.files=data.files;
        input.dispatchEvent(new Event('change',{bubbles:true}));
      }else{
        field.focus();
        field.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true,composed:true}));
      }
      for(let i=0;i<50 && previewCount()<files.length && dialog.isConnected;i++)await sleep(100);
    }
    if(!dialog.isConnected || previewCount()!==files.length){
      throw Error('글은 입력됐습니다. 사진 '+previewCount()+'/'+files.length+'장이 확인됐습니다. 작성창의 미리보기를 확인해주세요.');
    }
    if(normalize(field.innerText)!==normalize(post))throw Error('사진 첨부 후 게시글 내용을 확인해주세요.');
    await ready();
  });
  function open(){
    el('offer').hidden=true;el('resume').hidden=true;el('work').hidden=false;
    el('status').hidden=false;box.removeAttribute('data-folded');handles.forEach(handle=>handle.hidden=false);
    if(expandedSize){
      const r=host.getBoundingClientRect();
      place(r.x,r.y,expandedSize.width,expandedSize.height);
      expandedSize=null;
    }
  }
  function fold(){
    if(box.hasAttribute('data-folded'))return;
    const r=host.getBoundingClientRect();
    expandedSize={width:r.width,height:r.height};
    el('offer').hidden=true;el('work').hidden=true;el('resume').hidden=false;el('status').hidden=true;
    box.setAttribute('data-folded','');handles.forEach(handle=>handle.hidden=true);
    Object.assign(box.style,{width:'min(300px, 100vw)',height:'',maxHeight:''});
    const compact=host.getBoundingClientRect();
    place(r.x,r.y,compact.width,compact.height);
  }
  el('yes').onclick=open;el('resume').onclick=open;el('later').onclick=()=>{fold();void request({type:'THREAD_DISMISS'}).catch(()=>{});};el('fold').onclick=fold;
  function mount(){if(!closed && !host.isConnected && (createButton()||editor())){document.body.append(host);void decorate();}}
  request({type:'THREAD_PREF'}).then(hidden=>{if(hidden && !el('offer').hidden)fold();}).catch(()=>{});
  mount();const observer=new MutationObserver(()=>{if(!host.isConnected)mount();});
  observer.observe(document.body,{childList:true,subtree:true});
})();
