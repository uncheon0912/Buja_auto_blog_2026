import {busy, htmlOf} from './2026-11-18-core.mjs';
import {getBlob, dataUrlOf} from './2026-11-18-assets.mjs';
import {hasHomeSource, homeFormOf, homePost} from './2026-11-21-home-post.mjs';

export function mountHomePanel({api, act, click, getState, sync, notice, confirmCleanup}) {
  const $ = id => document.getElementById(id);
  const fields = {person:'homePerson',background:'homeBackground',date:'homeDate',
    source:'homeSource',excerpt:'homeExcerpt',provider:'homeProvider'};
  let timer, dirty = false, pending = false, photoSignature = '', resultSignature = '', versionSignature = '';
  const urls = new Map();
  const form = () => homeFormOf(Object.fromEntries(Object.entries(fields).map(([key,id])=>[key,$(id).value])));
  const fill = () => {
    const state = getState();
    if (!state) return;
    for (const [key,id] of Object.entries(fields)) $(id).value = state.home.form[key];
    dirty = false;
  };
  const sourceHint = () => {
    $('homeSourceHint').textContent = hasHomeSource(form()) ? '입력한 날짜와 출처를 근황 문단에 함께 표시합니다.'
      : '날짜, 출처 URL, 발췌문을 모두 입력하면 근황 문단을 작성합니다.';
  };
  async function flush() {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    try { await api('HOME_SAVE_FORM',{form:form()}); }
    catch (error) { dirty = true; throw error; }
  }
  $('homeForm').addEventListener('input', event => {
    if (!Object.values(fields).includes(event.target.id)) return;
    dirty = true;
    sourceHint();
    $('homeTransfer').disabled = true;
    clearTimeout(timer);
    timer = setTimeout(()=>act(flush),350);
  });

  async function withPending(task) {
    if (pending) return;
    await flush();
    pending = true;
    render();
    try { await task(); }
    finally { pending = false; await sync(); }
  }

  const attachUrl = (node,id) => {
    if (!urls.has(id)) urls.set(id,getBlob(id).then(blob=>URL.createObjectURL(blob)).catch(()=>null));
    void urls.get(id).then(url=>{ if(url && node.isConnected)node.src=url; });
  };
  function renderPhotos(images) {
    const signature = images.map(({id})=>id).join(',');
    if (signature === photoSignature) {
      const inputs = $('homePhotos').querySelectorAll('input');
      for (const [index,input] of inputs.entries()) {
        if (input!==document.activeElement) input.value=images[index].caption;
      }
      return;
    }
    photoSignature = signature;
    const entries = images.map((image,index)=>{
      const li = document.createElement('li');
      li.className = 'home-photo';
      const row = document.createElement('div');
      row.className = 'row';
      const img = document.createElement('img');
      img.alt = image.originalName || '코디 사진';
      const name = document.createElement('strong');
      name.textContent = image.originalName || '코디 사진';
      row.append(img,name);
      const label = document.createElement('label');
      label.textContent = '사진 '+(index+1)+' 캡션';
      const caption = document.createElement('input');
      caption.maxLength = 1000;
      caption.value = image.caption;
      label.append(caption);
      const actions = document.createElement('div');
      actions.className = 'row';
      function button(title, action, disabled=false) {
        const button = document.createElement('button');
        button.type = 'button';
        button.disabled = disabled;
        button.textContent = title;
        button.addEventListener('click',()=>act(async()=>{
          if(action==='remove' && !await confirmCleanup('코디 사진 삭제','현재 홈판 작업에서 이 사진을 삭제합니다.'))return;
          await withPending(()=>api('HOME_EDIT_IMAGE',{id:image.id,action,caption:caption.value}));
        }));
        actions.append(button);
      }
      caption.addEventListener('change',()=>act(()=>api('HOME_EDIT_IMAGE',{id:image.id,action:'caption',caption:caption.value})));
      button('위로','up',index===0);
      button('아래로','down',index===images.length-1);
      button('삭제','remove');
      li.append(row,label,actions);
      attachUrl(img,image.id);
      return li;
    });
    $('homePhotos').replaceChildren(...entries);
  }

  $('homeFiles').addEventListener('change',()=>act(async()=>{
    const files = [...$('homeFiles').files];
    $('homeFiles').value = '';
    if (!files.length) return;
    const {images} = getState().home;
    if (images.length + files.length > 10) throw Error('사진은 최대 10장까지 추가할 수 있습니다.');
    if (images.reduce((total,file)=>total+file.size,0)+files.reduce((total,file)=>total+file.size,0)>20*1024*1024) {
      throw Error('사진 전체 용량을 20MB 이하로 줄여주세요.');
    }
    if (files.some(file=>file.size>8*1024*1024 || !['image/png','image/jpeg','image/webp'].includes(file.type))) {
      throw Error('장당 8MB 이하 PNG·JPEG·WebP 사진을 선택해주세요.');
    }
    await withPending(async()=>{
      for (const file of files) await api('HOME_ADD_IMAGE',{name:file.name,data:await dataUrlOf(file)});
    });
  }));

  $('homeForm').addEventListener('submit',event=>{
    event.preventDefault();
    void act(()=>withPending(()=>api('HOME_GENERATE')));
  });
  click('homeCancel',()=>withPending(()=>api('CANCEL')));
  click('homeRecover',async()=>{
    const {job} = getState();
    if (await confirmCleanup('AI 입력창 초기화','작업 창에 남아 있는 입력을 비우고 홈판 초안을 작성합니다.')) {
      await withPending(()=>api('HOME_GENERATE',{recoverJobId:job.id}));
    }
  });
  for (const [id,mode] of [['homeTransfer','new'],['homeRetry','retry'],['homeRestart','restart']]) {
    click(id,()=>withPending(async()=>{
      const result = await api('HOME_TRANSFER',{mode});
      notice(result.message,result.status!=='done');
    }));
  }
  click('homeRestore',async()=>{
    if(!await confirmCleanup('홈판 초안 복원','선택한 버전의 초안·사진 순서·캡션을 불러옵니다.'))return;
    await withPending(()=>api('HOME_RESTORE',{id:$('homeVersions').value}));
    fill();
    render();
  });

  function render() {
    const state = getState();
    if (!state || $('homeWorkspace').hidden) return;
    const {home,homeConnection:connection,job,homeTransfer} = state;
    const post = homePost(home);
    const generating = busy(job);
    const isHomeJob = job?.home;
    const connected = connection?.platform==='naver' && !connection.invalid;
    $('homeFields').disabled = pending || generating;
    $('homeGenerate').disabled = pending || generating || !home.images.length;
    $('homeCancel').hidden = !isHomeJob || !generating;
    $('homeCancel').disabled = pending;
    $('homeRecover').hidden = !isHomeJob || job.status!=='error' || !job.blockedComposerDigest;
    $('homeTransfer').disabled = pending || dirty || generating || !connected || !post || post.stale
      || ['running','done','review','retryable','blocked'].includes(homeTransfer?.status);
    for (const [id,allowed] of [['homeRetry',['retryable']],['homeRestart',['review','retryable','blocked']]]) {
      $(id).hidden = !connected || !allowed.includes(homeTransfer?.status);
      $(id).disabled = pending || dirty || generating || !post || post.stale;
    }
    $('homeStatus').textContent = isHomeJob && generating ? 'AI가 첨부한 사진과 자료로 초안을 작성하고 있습니다.'
      : isHomeJob && job.status==='error' ? job.error
      : post?.stale ? '사진이나 근황 자료가 변경됐습니다. 현재 입력으로 초안을 다시 작성해주세요.'
      : homeTransfer?.message || (post ? (connected ? '사진과 글을 확인한 뒤 네이버에 넣으세요.' : '네이버 블로그의 새 글쓰기 탭을 먼저 연결해주세요.')
        : '사진을 추가하면 코디 해설과 함께 미리보기에 표시됩니다.');
    sourceHint();
    renderPhotos(home.images);
    const signature = JSON.stringify([post?.draft.id,post?.images.map(image=>image.id)]);
    if (resultSignature !== signature) {
      resultSignature = signature;
      $('homePreview').innerHTML = post ? htmlOf(post.draft,{}, {preview:true,images:post.images,platform:'naver',inlinePhotos:true}) : '';
      for (const frame of $('homePreview').querySelectorAll('[data-preview-image]')) {
        const image = document.createElement('img');
        image.alt = frame.textContent || '코디 참고 사진';
        image.loading = 'lazy';
        frame.prepend(image);
        attachUrl(image,frame.dataset.previewImage);
      }
    }
    const versions = home.history.map(entry=>entry.id).join(',');
    if (versionSignature !== versions) {
      versionSignature = versions;
      $('homeVersions').replaceChildren(...home.history.map(entry=>new Option(entry.result.draft.title+' · '+new Date(entry.at).toLocaleString('ko-KR'),entry.id)));
    }
    $('homeArchive').hidden = !home.history.length;
    $('homeRestore').disabled = pending || generating;
  }
  window.addEventListener('pagehide',()=>{
    void flush().catch(()=>{});
    for(const url of urls.values()) void url.then(value=>{if(value)URL.revokeObjectURL(value);});
  });
  return {fill,flush,render};
}
