(function(global){
  const modeIcons={quick:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3 5 14h6l-1 7 8-11h-6z"/></svg>',deep:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5c.9 4.9 3.1 7.1 8 8-4.9.9-7.1 3.1-8 8-.9-4.9-3.1-7.1-8-8 4.9-.9 7.1-3.1 8-8z"/></svg>'};
  const words={zh:{quick:'快速',deep:'深度',dialog:'模型与思考模式',title:'选择模型',close:'关闭模型选择',loading:'读取模型…',legacy:'旧版会话',choose:'选择模型',aria:(name,mode)=>`${name}，${mode}，选择模型与思考模式`,list:'内置模型',fresh:'新',mode:'思考模式',
    noWebModel:'此模型不支持当前联网选择',noWebMode:'此模式不支持当前联网选择',noMode:name=>'此模型暂不支持'+name,pickMode:'请选择此模型支持的思考模式',webNote:'当前模式不支持联网，请调整选择',catalog:'模型目录暂不可用，请稍后再试',checking:'正在核对模型，请稍后发送',pick:'请选择可用模型',webNotice:'当前模型模式不支持联网，请调整选择',requested:'这是本轮选择的模型，实际版本以服务方为准',
    reasons:{legacy_session:'此会话使用旧版内核，请新建会话选择模型',default_not_configured:'管理员尚未设置默认模型',default_unavailable:'默认模型暂不可用，请选择其他可用模型',policy_unavailable:'模型设置暂不可用',device_context_missing:'账号缺少新版问答所需的设备上下文'}},
    en:{quick:'Fast',deep:'Deep',dialog:'Model and thinking mode',title:'Choose a model',close:'Close model picker',loading:'Loading models…',legacy:'Older conversation',choose:'Choose a model',aria:(name,mode)=>`${name}, ${mode}, choose model and thinking mode`,list:'Built-in models',fresh:'New',mode:'Thinking',
    noWebModel:'This model cannot search the web',noWebMode:'This mode cannot search the web',noMode:name=>name+' is not available for this model',pickMode:'Choose a thinking mode this model supports',webNote:'This mode cannot search the web. Choose another.',catalog:'Models are unavailable. Try again shortly.',checking:'Checking models. Try again in a moment.',pick:'Choose an available model',webNotice:'This choice cannot search the web. Choose another.',requested:'The model chosen for this turn; the provider decides the exact version',
    reasons:{legacy_session:'This conversation uses an older version. Start a new one to choose a model.',default_not_configured:'No default model has been set',default_unavailable:'The default model is unavailable. Choose another.',policy_unavailable:'Model settings are unavailable',device_context_missing:'The account is missing details needed by the new version'}}};
  function modeIcon(mode){const node=document.createElement('span');node.className='model-picker-mode-icon';node.innerHTML=modeIcons[mode]||'';return node;}
  // A quiet letter mark; maker logos are not ours to redraw.
  const initials=name=>(/^[a-z]+/iu.exec(name)?.[0]||name).slice(0,2);
  function create({mount,load,notice=()=>{},webRequested=()=>false,locale=()=>'zh'}) {
    const t=()=>words[locale()]||words.zh;
    const button=document.createElement('button');button.type='button';button.className='model-picker-trigger';button.hidden=true;button.setAttribute('aria-haspopup','dialog');mount.prepend(button);
    const dialog=document.createElement('dialog');dialog.className='model-picker-dialog';dialog.tabIndex=-1;
    const head=document.createElement('div');head.className='model-picker-head';const title=document.createElement('strong');
    const close=document.createElement('button');close.type='button';close.textContent='×';head.append(title,close);
    const body=document.createElement('div');body.className='model-picker-body';const note=document.createElement('p');note.className='model-picker-note';note.setAttribute('aria-live','polite');dialog.append(head,body,note);document.body.append(dialog);
    let data=null,value=null,epoch=0,loading=false,context='',error='',lastChecked=0,placementFrame=0,openedAt=0,openWidth=0;
    const showNotice=text=>{notice(text);note.textContent=text;note.hidden=false;};
    const modes=['quick','deep'];
    function label(text,className){const span=document.createElement('span');span.className=className;span.textContent=text;return span;}
    function selectModel(model){value={modelRef:model.modelRef,mode:value?.mode||'quick'};render();dialog.querySelector(`[data-model-ref="${model.modelRef}"]`)?.focus({preventScroll:true});}
    function render(){button.hidden=!data?.enabled;button.disabled=loading;
      const text=t();dialog.setAttribute('aria-label',text.dialog);title.textContent=text.title;close.setAttribute('aria-label',text.close);
      const focused=dialog.contains(document.activeElement)?document.activeElement:null;
      const focusModel=focused?.dataset.modelRef,focusMode=focused?.dataset.mode;
      const m=data?.models?.find(x=>x.modelRef===value?.modelRef);
      button.replaceChildren(label(loading?text.loading:m?m.name:data?.legacy?text.legacy:text.choose,'model-picker-current'));
      if(m)button.append(label(text[value.mode]||text.quick,'model-picker-current-mode'));
      const chevron=label('','model-picker-chevron');chevron.setAttribute('aria-hidden','true');button.append(chevron);
      button.setAttribute('aria-label',m?text.aria(m.name,text[value.mode]||text.quick):button.textContent);
      button.setAttribute('aria-expanded',String(dialog.open));body.replaceChildren();
      const list=document.createElement('div');list.className='model-picker-list';list.setAttribute('role','group');list.setAttribute('aria-label',text.list);
      for(const model of data?.models||[]){
        const option=document.createElement('button');option.type='button';option.className='model-picker-model';option.dataset.modelRef=model.modelRef;
        const selected=value?.modelRef===model.modelRef;option.setAttribute('aria-pressed',String(selected));
        const mark=label(initials(model.name),'model-picker-mark');mark.setAttribute('aria-hidden','true');option.append(mark,label(model.name,'model-picker-name'));if(model.isNew===true)option.append(label(text.fresh,'model-picker-new'));
        const check=label('','model-picker-check');check.setAttribute('aria-hidden','true');option.append(check);
        option.disabled=webRequested()&&!Object.values(model.modes).some(info=>info.webSearch);
        if(option.disabled)option.title=text.noWebModel;
        option.addEventListener('click',()=>selectModel(model));list.append(option);
      }
      if(m){const section=document.createElement('div');section.className='model-picker-mode-row';
        section.append(label(text.mode,'model-picker-mode-label'));
        const group=document.createElement('div');group.className='model-picker-modes';group.setAttribute('role','group');group.setAttribute('aria-label',text.mode);
        for(const mode of modes){const info=m.modes[mode],name=text[mode];const option=document.createElement('button');option.type='button';option.className='model-picker-option';option.dataset.mode=mode;option.append(modeIcon(mode),name);
          option.setAttribute('aria-pressed',String(value.mode===mode));option.disabled=!info||(webRequested()&&!info.webSearch);
          if(option.disabled)option.title=!info?text.noMode(name):text.noWebMode;
          option.addEventListener('click',()=>{value={modelRef:m.modelRef,mode};render();dialog.close();});group.append(option);}
        section.append(group);body.append(section);glide(group,'.model-picker-option[aria-pressed="true"]','mode');
      }
      if(list.childElementCount){body.append(label(text.list,'model-picker-caption'),list);glide(list,'.model-picker-model[aria-pressed="true"]','list');}
      const info=m?.modes[value?.mode];
      note.textContent=error||text.reasons[data?.reason]||(m&&!info?text.pickMode:m&&webRequested()&&!info?.webSearch?text.webNote:'');
      note.hidden=!note.textContent;
      if(focusModel)list.querySelector(`[data-model-ref="${focusModel}"]`)?.focus({preventScroll:true});
      else if(focusMode)body.querySelector(`[data-mode="${focusMode}"]`)?.focus({preventScroll:true});
      place();
    }
    // Arrow keys move within each choice group; Enter/Space confirms the focused choice.
    body.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      const group=e.target.closest('[role="group"]');if(!group)return;
      const choices=[...group.querySelectorAll('button:not(:disabled)')],index=choices.indexOf(e.target);if(index<0)return;e.preventDefault();
      const next=e.key==='Home'?0:e.key==='End'?choices.length-1:(index+(['ArrowUp','ArrowLeft'].includes(e.key)?-1:1)+choices.length)%choices.length;
      choices[next]?.focus();
    });
    // One highlight travels between choices, so a switch reads as movement, not a repaint.
    const places={};
    function glide(host,selector,key){
      const target=dialog.open&&host.querySelector(selector);if(!target){delete places[key];return;}
      const next={x:target.offsetLeft,y:target.offsetTop,w:target.offsetWidth,h:target.offsetHeight},from=places[key];places[key]=next;
      const thumb=document.createElement('span');thumb.className='model-picker-thumb';thumb.setAttribute('aria-hidden','true');
      Object.assign(thumb.style,{left:next.x+'px',top:next.y+'px',width:next.w+'px',height:next.h+'px'});host.prepend(thumb);host.classList.add('has-thumb');
      if(!from||(from.x===next.x&&from.y===next.y)||global.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
      thumb.animate?.([{transform:`translate(${from.x-next.x}px,${from.y-next.y}px)`,width:from.w+'px'},{transform:'none',width:next.w+'px'}],{duration:340,easing:'cubic-bezier(.22,1,.36,1)'});
    }
    let pendingCatalog;
    function refresh(conversationId='',keepSelection=false){
      pendingCatalog=loadCatalog(conversationId,keepSelection);
      return pendingCatalog;
    }
    async function loadCatalog(conversationId,keepSelection){
      const same=keepSelection||context===conversationId;context=conversationId;const current=++epoch,quiet=keepSelection&&Boolean(data?.models?.length);loading=!quiet;if(!quiet)render();
      try{const next=await load(conversationId);if(current!==epoch)return;data=next;error='';lastChecked=Date.now();
        const previous=same&&value;value=previous?previous:next.defaultSelection?{...next.defaultSelection}:null;
      }catch{if(current!==epoch||quiet)return;error=t().catalog;data={enabled:true,models:[]};value=null;}
      finally{if(current===epoch){loading=false;render();}}
    }
    function capture(){if(!data||loading){showNotice(t().checking);return null;}if(!data.enabled||data.legacy)return undefined;
      const m=data.models?.find(x=>x.modelRef===value?.modelRef),info=m?.modes[value?.mode];
      if(!info){showNotice(error||t().reasons[data.reason]||t().pick);return null;}
      if(webRequested()&&!info.webSearch){showNotice(t().webNotice);return null;}
      return {...value};}
    function place(){
      if(!dialog.open)return;
      const r=button.getBoundingClientRect(),phone=global.matchMedia?.('(max-width: 640px), (hover: none)')?.matches,edge=phone?12:16;
      // A wide touch screen keeps the button at the right edge, where only its left side moves with the name.
      const narrow=global.matchMedia?.('(max-width: 640px)')?.matches;
      dialog.style.position='fixed';dialog.style.margin='0';
      const w=dialog.offsetWidth,h=dialog.offsetHeight,left=Math.max(edge,Math.min(narrow?r.left:r.right-w,innerWidth-w-edge));
      // On a phone it rests on the button itself; with more room it clears the whole composer.
      const shell=phone?r:button.closest('form')?.getBoundingClientRect()||r;const above=shell.top-h-8,below=shell.bottom+8;
      const top=Math.max(12,Math.min(above>=12?above:below,innerHeight-h-12));
      dialog.style.left=left+'px';dialog.style.top=top+'px';
      // It grows out of the button and shrinks back into it.
      dialog.style.transformOrigin=`${r.left+r.width/2-left}px ${r.top+r.height/2-top}px`;
    }
    function followMovingAnchor(){
      place();
      // Follow an existing composer transition, then stop measuring when it settles.
      // A closing phone keyboard moves it too, without any animation to watch.
      const moving=Date.now()-openedAt<700||document.getAnimations?.().some(a=>a.playState==='running'&&a.effect?.target?.contains?.(button));
      if(dialog.open&&moving)placementFrame=requestAnimationFrame(followMovingAnchor);
    }
    button.addEventListener('click',event=>{openedAt=Date.now();openWidth=innerWidth;dialog.showModal();render();if(Date.now()-lastChecked>=60000)void refresh(context,true);
      place();placementFrame=requestAnimationFrame(followMovingAnchor);button.setAttribute('aria-expanded','true');
      if(event.detail)dialog.focus({preventScroll:true});else (body.querySelector('.model-picker-model[aria-pressed="true"]:not(:disabled)')||body.querySelector('.model-picker-model:not(:disabled)')||close).focus({preventScroll:true});});
    close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{cancelAnimationFrame(placementFrame);button.setAttribute('aria-expanded','false');button.focus({preventScroll:true});});
    // The official picker rereads its list when the page is shown again; so does this one.
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&data?.enabled&&!data.legacy&&!loading&&Date.now()-lastChecked>=60000)void refresh(context,true);});
    global.addEventListener('scroll',place,true);
    dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
    // Some phones report a closing keyboard as a resize; only a new width dismisses.
    global.addEventListener('resize',()=>{if(!dialog.open)return;if(innerWidth!==openWidth)dialog.close();else place();});
    return {refresh,pending:()=>loading?pendingCatalog:null,capture,render,button,dialog};
  }
  function renderSelection(target,value,locale='zh'){
    if(!value||!['quick','deep'].includes(value.mode)||typeof value.name!=='string')return;
    const text=words[locale]||words.zh;let node=target.querySelector('.model-answer-selection');if(!node){node=document.createElement('details');node.className='model-answer-selection';target.append(node);}
    node.replaceChildren();const summary=document.createElement('summary');summary.textContent=value.name+' · '+text[value.mode];
    const hint=document.createElement('span');hint.textContent=text.requested;node.append(summary,hint);
  }
  global.ChatModelPicker={create,renderSelection};
})(globalThis);
