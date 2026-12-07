(function () {
  'use strict';
  const game = window.Frontier, art = window.TerraArt,seaCards=window.FrontierMerchantsComponents,seaMap=window.FrontierMerchantsMap;
  const cardInfo=id=>seaCards?.labels[id]?{name:seaCards.labels[id],effect:seaCards.effects[id]}:art.get(id);
  const $ = id => document.getElementById(id);
  const localKey = 'tm.frontier.v2', seatKey = localKey + '.seat', modeKey = localKey + '.mode', foldKey = localKey + '.folds', botSpeedKey = localKey + '.botspeed';
  let panelFolds = {round:false,cult:false,order:false,action:false,advice:false,economy:false,market:false,proj:true,digest:false};
  let lastTrackGameKey = '', lastTrackState = null, recentAiCells = [], recentAiLogs = [];
  function loadPanelFolds(){
    try{
      const raw=localStorage.getItem(foldKey);
      if(!raw)return;
      const parsed=JSON.parse(raw);
      if(parsed && typeof parsed==='object'){
        for(const k of ['round','cult','order','action','advice','economy','market','proj','digest']){
          if(typeof parsed[k]==='boolean')panelFolds[k]=parsed[k];
        }
      }
    }catch{}
  }
  function savePanelFolds(){
    try{localStorage.setItem(foldKey,JSON.stringify(panelFolds));}catch{}
  }
  function setFoldButton(btnId,labelText,iconId,iconFirst,expanded,titleText){
    const btn=$(btnId);if(!btn)return;
    btn.setAttribute('aria-expanded',String(expanded));
    btn.title=titleText;
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
    svg.setAttribute('class','icon fold-icon');svg.setAttribute('aria-hidden','true');
    use.setAttribute('href','#'+iconId);svg.append(use);
    const span=make('span','fold-label',labelText);
    btn.replaceChildren(...(iconFirst?[svg,span]:[span,svg]));
  }
  function syncAdviceFold(){
    const advBox=$('nextStepBox'),advBody=$('nextStepBody'),advTitle=$('nextStepTitle');
    if(!advBox || !advBody)return;
    if(panelFolds.advice)advBox.dataset.collapsed='true';else delete advBox.dataset.collapsed;
    advBody.hidden=!!panelFolds.advice;
    if(advTitle)advTitle.textContent=panelFolds.advice?'行动建议（已收起）':advBox.dataset.waiting==='true'?'回合提示':'行动建议';
    setFoldButton('toggleAdviceBox',panelFolds.advice?'展开':'收起',panelFolds.advice?'chevDownIcon':'chevUpIcon',false,!panelFolds.advice,panelFolds.advice?'展开行动建议':'收起行动建议');
  }
  function syncProjFold(s){
    const pBtn=$('toggleProjBtn'),pBox=$('scoreProjBox');
    if(!pBtn || !pBox)return;
    const canProj=!!s && running() && typeof game.projectFinalScore==='function';
    pBtn.hidden=!canProj || !!panelFolds.order;
    if(!canProj){pBox.hidden=true;return;}
    pBox.hidden=!!panelFolds.proj;
    setFoldButton('toggleProjBtn',panelFolds.proj?'估分明细':'收起估分',panelFolds.proj?'chevDownIcon':'chevUpIcon',false,!panelFolds.proj,panelFolds.proj?'展开终局分预测排行与分项明细':'收起终局分预测排行');
  }
  function syncDigestFold(){
    const dBox=$('botDigestBox'),dList=$('botDigestList'),dTitle=$('botDigestTitle');
    if(!dBox || !dList)return;
    if(panelFolds.digest)dBox.dataset.collapsed='true';else delete dBox.dataset.collapsed;
    dList.hidden=!!panelFolds.digest;
    const count=recentAiLogs.length;
    if(dTitle)dTitle.textContent=panelFolds.digest?'对手刚完成 '+count+' 步（已收起）':'对手刚完成（'+count+' 步）';
    setFoldButton('toggleBotDigest',panelFolds.digest?'展开':'收起',panelFolds.digest?'chevDownIcon':'chevUpIcon',false,!panelFolds.digest,panelFolds.digest?'展开对手最新动态':'收起对手最新动态');
  }
  function syncPanelFolds(s){
    if(!s)return;
    const who=running()?game.actor(s):null;
    const rBox=$('roundPanel'),rBody=$('roundPanelBody'),rLbl=$('roundCollapsedLabel');
    if(rBox && rBody){
      if(panelFolds.round)rBox.dataset.collapsed='true';else delete rBox.dataset.collapsed;
      rBody.hidden=!!panelFolds.round;
      if(rLbl){rLbl.hidden=!panelFolds.round;rLbl.textContent='回合奖励 · 第 '+s.round+' 轮';}
      setFoldButton('toggleRoundPanel',panelFolds.round?'展开':'收回',panelFolds.round?'chevRightIcon':'chevLeftIcon',true,!panelFolds.round,panelFolds.round?'向右展开回合奖励':'向左收回回合奖励');
    }
    const cBox=$('cultSection'),cBody=$('cultPanelBody'),cSum=$('cultHeadSummary');
    if(cBox && cBody){
      if(panelFolds.cult)cBox.dataset.collapsed='true';else delete cBox.dataset.collapsed;
      cBody.hidden=!!panelFolds.cult;
      const ref=seat()||who||s.order[0],cp=s.players[ref]?.cult;
      if(cSum)cSum.textContent=panelFolds.cult?(cp?'火'+cp.fire+' · 水'+cp.water+' · 地'+cp.earth+' · 风'+cp.air:'已收回'):'点神殿席派祭司';
      setFoldButton('toggleCultPanel',panelFolds.cult?'展开':'收回',panelFolds.cult?'chevLeftIcon':'chevRightIcon',!!panelFolds.cult,!panelFolds.cult,panelFolds.cult?'向左展开信仰轨':'向右收回信仰轨');
    }
    const oBox=$('orderSection'),oBody=$('orderPanelBody'),oTag=$('orderModeTag');
    if(oBox && oBody){
      if(panelFolds.order)oBox.dataset.collapsed='true';else delete oBox.dataset.collapsed;
      oBody.hidden=!!panelFolds.order;
      if(oTag){
        const leadProj=panelFolds.order && running() && typeof game.projectFinalScore==='function'?game.projectFinalScore(s):null;
        const leadId=leadProj?.leaders?.[0];
        oTag.textContent=panelFolds.order && who && s.players[who]
          ? '当前：'+boardName(s,who)+' '+s.players[who].vp+'分'+(leadId && leadProj.seats[leadId]?' · 领跑：'+boardName(s,leadId)+' 估'+leadProj.seats[leadId].total+'👑':'')
          : panelFolds.order && leadId && leadProj.seats[leadId]
            ? '领跑：'+boardName(s,leadId)+' 估'+leadProj.seats[leadId].total+'👑'
            : (s.fireIce?.variableOrder?'按让过顺位':'固定座次');
      }
      setFoldButton('toggleOrderPanel',panelFolds.order?'展开':'收回',panelFolds.order?'chevLeftIcon':'chevRightIcon',!!panelFolds.order,!panelFolds.order,panelFolds.order?'向左展开顺位':'向右收回顺位');
    }
    syncProjFold(s);
    const aBox=$('actionPanel'),aBody=$('actionPanelBody'),aLbl=$('actionCollapsedLabel');
    if(aBox && aBody){
      if(panelFolds.action)aBox.dataset.collapsed='true';else delete aBox.dataset.collapsed;
      aBody.hidden=!!panelFolds.action;
      if(aLbl)aLbl.textContent='选择行动'+(who?' · '+boardName(s,who):'');
      setFoldButton('toggleActionPanel',panelFolds.action?'展开':'收回',panelFolds.action?'chevLeftIcon':'chevRightIcon',!!panelFolds.action,!panelFolds.action,panelFolds.action?'向左展开选择行动':'向右收回选择行动');
    }
    syncAdviceFold();
    syncDigestFold();
    const cultDone=!cBox || cBox.hidden || !!panelFolds.cult;
    const allRailCollapsed=cultDone && !!panelFolds.order && !!panelFolds.action;
    const deskGrid=document.querySelector('.desk-grid');
    if(deskGrid){
      if(allRailCollapsed)deskGrid.dataset.railCollapsed='true';else delete deskGrid.dataset.railCollapsed;
    }
    if($('cultCollapsedLabel'))$('cultCollapsedLabel').hidden=!allRailCollapsed;
    if($('orderCollapsedLabel'))$('orderCollapsedLabel').hidden=!allRailCollapsed;
    if($('actionCollapsedLabel'))$('actionCollapsedLabel').hidden=!allRailCollapsed;
    const sideKeys=['round',...((cBox && !cBox.hidden)?['cult']:[]),'order','action'];
    const allSidesFolded=sideKeys.every(k=>!!panelFolds[k]);
    const sideBtn=$('toggleSheets');
    if(sideBtn){
      sideBtn.hidden=false;
      sideBtn.setAttribute('aria-pressed',String(allSidesFolded));
      sideBtn.title=allSidesFolded?'一键展开左右两侧全部面板':'一键收回左右两侧全部面板，切换全景大地图';
      sideBtn.textContent=allSidesFolded?'展开两侧面板':'收回两侧面板';
    }
    const eBox=$('economySection'),eBody=$('economyPanelBody'),eSum=$('economySummary');
    if(eBox && eBody){
      if(panelFolds.economy)eBox.dataset.collapsed='true';else delete eBox.dataset.collapsed;
      eBody.hidden=!!panelFolds.economy;
      if(eSum){
        if(panelFolds.economy){
          const slots=[...($('publicPowers')?.querySelectorAll('.power-slot')||[])];
          const freeCount=slots.filter(el=>!el.dataset.usedBy).length;
          eSum.textContent=(slots.length?'空闲公共格 '+freeCount+'/'+slots.length+' · ':'')+'点击右侧按钮展开公共行动与资源兑换';
        }else eSum.textContent='占用行动 · 每格每轮一次';
      }
      setFoldButton('toggleEconomyPanel',panelFolds.economy?'展开':'收起',panelFolds.economy?'chevDownIcon':'chevUpIcon',false,!panelFolds.economy,panelFolds.economy?'展开公共行动':'收起公共行动');
    }
    const mBox=$('tileMarket'),mBody=$('marketPanelBody'),mSum=$('marketSummary');
    if(mBox && mBody){
      if(panelFolds.market)mBox.dataset.collapsed='true';else delete mBox.dataset.collapsed;
      mBody.hidden=!!panelFolds.market;
      if(mSum){
        if(panelFolds.market){
          const parts=[];
          if($('bonusSheet')&&!$('bonusSheet').hidden&&$('bonusTotal')?.textContent)parts.push('奖励卷 '+$('bonusTotal').textContent);
          if($('favorMarket')&&!$('favorMarket').hidden&&$('favorMarketTotal')?.textContent)parts.push('恩惠 '+$('favorMarketTotal').textContent);
          if($('townSupply')&&!$('townSupply').hidden&&$('townTotal')?.textContent)parts.push('城镇 '+$('townTotal').textContent);
          mSum.textContent=parts.join(' · ')||'已收起挑板子';
        }else mSum.textContent='公共奖励卷 · 恩惠板块 · 城镇板块（悬停查效果，领板阶段可直接点选）';
      }
      setFoldButton('toggleMarketPanel',panelFolds.market?'展开':'收起',panelFolds.market?'chevDownIcon':'chevUpIcon',false,!panelFolds.market,panelFolds.market?'展开挑板子':'收起挑板子');
    }
  }
  function setPanelFold(key,collapsed){
    panelFolds[key]=!!collapsed;
    savePanelFolds();
    if(key==='advice' && !panelFolds.advice)drawTurn();
    syncPanelFolds(current());
  }
  const staticPages = /\.(github\.io|pages\.dev|netlify\.app|vercel\.app)$/i.test(location.hostname);
  const served = ['http:', 'https:'].includes(location.protocol) && !staticPages;
  const modeNames = {host:'房主',human:'真人',automa:'Automa',open:'等待加入',closed:'关闭','ai.easy':'简单电脑','ai.standard':'标准电脑','ai.hard':'困难电脑'};
  const levels=game.difficulties||['easy','standard'],isLevel=value=>levels.includes(value);
  const terrain = {forest:'森林',mountains:'山地',plains:'平原',river:'河流',swamp:'沼泽',lakes:'湖泊',desert:'沙漠',wasteland:'荒原',ice:'冰原',volcano:'火山'};
  const cultNames={fire:'火',water:'水',earth:'地',air:'风'};
  const faction = id => game.factions[id];
  const nameOf = id => faction(id)?.name || id;
  const boardName=(s,id)=>s.solo&&s.solo.bot===id?(s.solo.label||s.solo.name||'简朴族'):nameOf(id);
  const soloNames={automalein:'Automalein',automa:'Automa',automachtig:'Automächtig',ultoma:'Ultoma',alptrauma:'Alptrauma'};
  const soloModes={base:'基础版','fire-ice':'火与冰',merchants:'海洋商人','fire-ice-merchants':'火与冰＋海洋商人',intro:'固定入门局'};
  const soloFace=(s,id,round)=>{
    if(!s?.solo?.full)return '';
    const f=s.solo.roundFaces?.[round-1]||s.solo.settings?.faces?.[round]||window.FrontierSoloComponents?.roundFace(id,round);
    return Number.isInteger(f?.vp)?'Automa 让过 +'+f.vp+' 分'+(cultNames[f.cult]?' · 轮牌宗教：'+cultNames[f.cult]:''):'';
  };
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const color=(s,id)=>window.FrontierBoard.pieceColor(s,id);
  const sprite = (id,cls) => {
    if(art.hasExtra?.(id)){
      const el=make('img',cls||'');el.src=art.extraUrl(id);el.alt='';return el;
    }
    if(seaCards?.labels[id]){
      const el=make('span',['merchant-card',cls].filter(Boolean).join(' '));
      const mark=id.startsWith('ms-r')?'轮':id.startsWith('ms-b-')?'卷':id.startsWith('ms-f-')?'惠':'镇';
      el.textContent=mark;el.dataset.cardKind=mark;el.setAttribute('aria-hidden','true');return el;
    }
    const a=window.FrontierBoard.pieceArt(id),el=make('img',[cls,a.tone].filter(Boolean).join(' '));el.src=a.url||art.url(a.id);el.alt='';return el;
  };
  const portrait=(id,state,cls)=>art.hasExtra?.('faction-bust-'+id)?sprite('faction-bust-'+id,cls):sprite(game.classicSeats.includes(id)?faction(id).portrait:color(state,id)+'-stronghold',cls);
  const opt = (value,text) => { const el = make('option','',text); el.value = value; return el; };
  const show = (id,visible) => { $(id).hidden = !visible; };
  const session = {
    read(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    write(k,v) { try { if (v) sessionStorage.setItem(k,v); else sessionStorage.removeItem(k); return true; } catch { return false; } }
  };

  let offline = game.initial(), mode = 'local', difficulty = 'standard', localStatus = '新练习', badSave = false;
  let human='witches', localHumans=['witches'], botLevels={engineers:'standard'};
  const abilityNames={desert:'沙暴',lakes:'免费贸易站',wasteland:'双行动',auren:'要塞祈祷',giants:'要塞双铲',
    architects:'要塞移桥','children-of-the-wyrm':'水上布码',conspirators:'易换恩惠',enlightened:'要塞充能',
    prospectors:'要塞征税','time-travelers':'时空跃迁',selkies:'要塞航铲',geologists:'调整辉石'};
  let selected = null, choiceIndex = 0, selectedExchange = 'power-coin', availableOptions = [], botTimer, pollTimer;
  let token = served ? session.read(seatKey) : null, snap = null, info = null, netBusy = false;
  let polling = false, generation = 0, connectionOK = false, message = '', roomSignature = '';
  let infoSignature = '', ticketSignature = '', roomDismissed = false;
  let checkSoloRoom=null;
  let previewKey='', previewState=null, draft=null;
  const mapScales=[1,1.5,2.5,4];
  let zoomIndex=0, panStart=null, panMoved=false;
  let favorChoice='', favorTrack='', priestChoice=null, townChoice='', townSummit='',scrollChoice='',bonusTrack='';
  function current() {
    if (mode==='local') return offline;
    if (snap?.state) return snap.state;
    const ids=(snap?.seats||[]).filter(s=>s.mode!=='closed').map(s=>s.id);
    const key=ids.join(',');
    if (!previewState || previewKey!==key) {
      previewKey=key;previewState=ids.length>=2 ? game.initial(ids) : game.initial();
    }
    return previewState;
  }
  const seat = () => mode === 'lan' ? (snap?.playingAs || snap?.seat) : localHumans.includes(game.actor(offline))?game.actor(offline):human;
  const roomHostSeat = room => room?.hostSeat??room?.seats?.find(r=>r.mode==='host')?.id;
  const isHost = () => mode==='lan' && !!snap && snap.seat===roomHostSeat(snap);
  const running = () => mode !== 'lan' || !!snap?.started;
  const hasEconomy = s => mode!=='lan' || !snap?.started || Object.hasOwn(s,'usedPower');
  const hasSpatial = s => typeof game.spatial==='function' && Array.isArray(s.bridgeSites) && Array.isArray(s.bridges);
  const hasCultOrders=s=>!!s.cultOrders && typeof game.cultOptions==='function';
  const priestSupply=(s,who)=>hasCultOrders(s)?game.priestSupply(s,who):7-s.players[who].priests;
  const favorLeft=(s,id)=>game.favors[id].copies-s.order.filter(who=>s.players[who].favors.includes(id)).length;
  const hasTowns=s=>Array.isArray(s.towns) && !!game.townTiles;
  const hasShipping=(s,id)=>Number.isInteger(s.players[id]?.shipping);
  const hasDigRate=(s,id)=>Number.isInteger(s.players[id]?.digRate);
  const six=s=>Array.isArray(s.roundTiles);
  const drill=s=>s.scenario || (six(s)?'frontier-six-rounds':'frontier-two-rounds');
  const drawMode='classic-base-draw',fireIce='fire-ice',seaOnly='merchants',mixed='fire-ice-merchants';
  const hasFire=id=>id===fireIce||id===mixed,hasSea=id=>id===seaOnly||id===mixed,expanded=id=>hasFire(id)||hasSea(id),seeded=id=>id===drawMode||expanded(id);
  const expansionName=id=>id===mixed?'火与冰＋海洋商人':id===seaOnly?'海洋商人':'火与冰';
  const seaPhase=s=>s.phase.startsWith('sea-'),landTrader=id=>id==='dwarves'||id==='fakirs';
  const classic=s=>s.scenario==='classic-base-five'||seeded(s.scenario);
  const earlyTerrain=new Set(['ice-maidens','yetis','shapeshifters','riverwalkers','selkies','snow-shamans','geologists','changelings']);
  const fiPhase=s=>s.phase.startsWith('fi-');
  const landPhase=s=>s.phase==='landscape-choice';
  const fanPhase=s=>s.phase==='fan-choice';
  const fanActionTypes=new Set(['architects-move-bridge','chash-track','wyrm-river','conspirators-swap','djinn-swap','enlightened-power','goblin-treasure','prospectors-coins','time-travelers-power','geologists-rock','ember-lava-start']);
  const fiPhases={'fi-favor':'选择起始恩惠','fi-terrain':'选择起始地形','fi-djinn-cult':'选择起始宗教','fi-changeling-b':'指定换形族副色 B','fi-changeling-c':'指定换形族副色 C','fi-benefit':'领取派系奖励','fi-choice':'处理派系能力'};
  function choiceLabel(o){
    if(o.cmd.type==='sea-trade')return o.detail;
    if(o.cmd.type==='sea-sail'&&o.cmd.pay)return o.label+' · 第 '+o.cmd.pay+' 碗付 1 魔力';
    const p=o.payment;if(!p)return o.label;
    return o.label+' · '+(p.vpCost?'扣 '+p.vpCost+' 分':p.remove?'弃碗 '+p.remove.join('/'):p.element?cultNames[p.element]+'教 −'+p.cost:p.spend+' 魔力');
  }
  const finals={random:'随机抽一项',none:'不使用',...window.FrontierFireIceOptions?.tiles,'trade-markers':'最多贸易标记'};
  const mapNames={original:'基础原图',...window.FrontierFireIceMap?.names,...seaMap?.names};
  const finalName=(value,seed,scenario)=>value==='random'&&Number.isInteger(seed)?finals[hasSea(scenario)?seaCards.drawFinal(seed,hasFire(scenario)):window.FrontierFireIceOptions.drawTile(seed)]:finals[value];
  function expansionForm(prefix){
    const box=$(prefix+'FireIce'),field=(id,title)=>{const label=make('label','choice-field',title),select=make('select');select.id=prefix+id;label.append(select);box.append(label);return select;};
    const method=field('FiMethod','派系分配'),map=field('FiMap','地图'),final=field('FiFinal','额外终局计分'),check=make('input'),line=make('label','after-choice'),note=make('small');
    method.append(opt('normal',prefix==='local'?'指定派系':'按席轮选'),opt('auction','纸面竞拍（40 分预算）'));
    check.id=prefix+'FiOrder';check.type='checkbox';line.append(check,document.createTextNode(' 按让过顺序排列下一轮'));box.append(line,note);
    const preferred=make('input'),extra=make('label','after-choice');preferred.type='checkbox';preferred.id=prefix+'PreferNew';
    extra.append(preferred,document.createTextNode(' 奖励卷中至少两张海商新卷'));box.insertBefore(extra,note);
    const scenario=()=>$(prefix+'Scenario').value;
    function configure(id,restore){
      if(box.dataset.scenario===id && !restore)return;
      const sea=hasSea(id),fire=hasFire(id),maps=game.allMaps||seaMap.keys||game.fireIceMaps||[];
      box.dataset.scenario=id;box.querySelector('legend').textContent=expansionName(id);
      map.replaceChildren(...maps.map(k=>opt(k,mapNames[k])));map.value=maps.includes(restore?.map)?restore.map:sea?'lakes':fireIce;
      final.replaceChildren(...Object.entries(finals).filter(([k])=>k==='trade-markers'?sea:fire||['none','random'].includes(k)).map(([k,v])=>opt(k,v)));
      final.value=restore?.final||'random';if(!final.value)final.value='random';
      line.hidden=!fire;extra.hidden=!sea;check.checked=fire&&!!restore?.variableOrder;preferred.checked=sea&&!!restore?.preferNew;
      method.value=fire&&restore?.auction?'auction':'normal';method.parentElement.hidden=!fire;
    }
    return {value:()=>({map:map.value,final:final.value,variableOrder:check.checked,...(hasSea(scenario())&&preferred.checked?{preferNew:true}:{})}),auction:()=>hasFire(scenario())&&method.value==='auction',
      set(v){if(expanded(scenario()))configure(scenario(),v||{});},
      render(visible,seed,update){box.hidden=!visible;if(!visible)return;configure(scenario());
        method.onchange=map.onchange=final.onchange=check.onchange=preferred.onchange=update;note.textContent=final.value==='random'&&Number.isInteger(seed)?'本局计分：'+finalName('random',seed,scenario()):'';}};
  }
  const tileLeft=(s,id)=>game.townStock(s,seat()||s.active||s.order[0]).find(tile=>tile.id===id)?.left??0;
  const editionNames={'':'既定牌池',early:'初版基础',v3:'基础 v3.0'};
  const editionCounts={'':'9 种回合牌 · 10 种奖励卷 · 10 枚城镇板块',early:'8 种回合牌 · 9 种奖励卷 · 10 枚城镇板块',v3:'9 种回合牌 · 10 种奖励卷 · 14 枚城镇板块'};
  const favorText=(s,id)=>game.favors[id].description+(!hasTowns(s) && id==='favor-fire-2'?'本旧版棋局不结算城镇。':'');
  const actionable = () => running() && game.actor(current()) === seat() &&
    (mode === 'local' || (!!snap && connectionOK && !netBusy));
  const terms=window.FrontierTermHelp.mount($('termTooltip'),()=>{
    const s=current();return {merchants:!!s.fleet,landscapes:!!s.landscapes,practice:!six(s),hasTowns:hasTowns(s)};
  });
  const mark=terms.mark, factionInfo=(key,ctx)=>window.FrontierFactionHelp.lookup(key,ctx);
  const automaId=s=>s?.solo?.opponent||s?.solo?.faction||'simpletons';
  const playerTerm=(s,id)=>s?.solo?.bot===id?'automa-'+automaId(s):'faction-'+id;
  const liveContext=(s,id)=>({merchants:!!s.fleet,landscapes:!!s.landscapes,hasTowns:hasTowns(s),strongholdAvailable:!!s.strongholdsEnabled&&
    (!!s.fullStrongholds||id==='witches'||id==='engineers')});
  const strongholdText=(s,id)=>factionInfo('faction-'+id,liveContext(s,id))?.stronghold||'';
  const previewContext=(scenario,landscapes=false)=>({merchants:hasSea(scenario),landscapes:!!landscapes,hasTowns:true,strongholdAvailable:true});
  const markedFactions=new WeakMap();
  function factionMark(el,key,ctx){
    const sig=[key,ctx.merchants,ctx.landscapes,ctx.hasTowns,ctx.strongholdAvailable].join('|');
    if(markedFactions.get(el)!==sig){markedFactions.set(el,sig);mark(el,key,ctx);}
    return el;
  }
  const playerLabel=(s,id,el)=>factionMark(el,playerTerm(s,id),liveContext(s,id));
  const pickMark=(el,id,ctx)=>factionMark(el,id?'faction-'+id:null,ctx);
  function statusOwner(s,id,text){
    const status=make('span','slot-status',text),name=id&&boardName(s,id);
    if(name&&text.startsWith(name)){
      const label=playerLabel(s,id,make('span','',name));label.removeAttribute('tabindex');
      status.replaceChildren(label,text.slice(name.length));
    }
    return status;
  }
  const indexes=new WeakMap();
  function candidateIndex(before,groups,ctx){
    let box=indexes.get(before);
    if(!box){
      box=make('details','faction-index');box.append(make('summary','','候选派系能力'));
      before.before(box);indexes.set(before,box);
    }
    const signature=JSON.stringify([groups,ctx]);
    if(box.dataset.pool===signature)return;
    box.dataset.pool=signature;const list=make('ul','fi-auction-lots');
    for(const [prefix,ids] of groups)for(const id of ids){
      const key=prefix+'-'+id,info=factionInfo(key,ctx);
      if(info)list.append(factionMark(make('li','term-word',info.name),key,ctx));
    }
    if(box.lastElementChild.tagName==='UL')box.lastElementChild.replaceWith(list);else box.append(list);
  }
  const roundId=(s,n)=>s.roundTiles?.[n-1]||'practice-round-'+n;
  function deckPreview(prefix) {
    const node=$(prefix+'Draw'),row=make('div','deal-seed'),label=make('label','','局号'),input=make('input'),reroll=make('button','icon-button'),lists=make('div','deal-lists');
    input.id=prefix+'Seed';label.htmlFor=input.id;input.type='text';input.inputMode='numeric';input.maxLength=10;
    input.value=String(window.FrontierDraw.newSeed());input.setAttribute('aria-describedby',prefix+'SeedNote');
    reroll.type='button';reroll.id=prefix+'Reroll';reroll.title='换一组牌';reroll.setAttribute('aria-label',reroll.title);
    reroll.innerHTML='<svg class="icon" aria-hidden="true"><use href="#restartIcon"></use></svg>';
    const note=make('small','seed-warning','局号须为 0 至 4294967295 的整数。');note.id=prefix+'SeedNote';note.hidden=true;
    const groups=[['roundTiles','回合牌'],['bonusPool','奖励卷']].map(([id,name])=>{
      const box=make('div'),list=make('ol');list.dataset.deck=id;box.append(mark(make('h4','',name),id==='roundTiles'?'term-round':'term-bonus',{practice:false}),list);lists.append(box);return list;
    });
    const editionField=make('label','choice-field','牌池'),version=make('select'),counts=make('p','deal-edition');
    version.id=prefix+'Edition';editionField.htmlFor=version.id;editionField.append(version);
    for(const [id,name] of Object.entries(editionNames))version.append(opt(id,name));
    const mapField=make('label','choice-field','棋盘地图'),baseMapSel=make('select');
    baseMapSel.id=prefix+'BaseMap';mapField.htmlFor=baseMapSel.id;mapField.append(baseMapSel);
    for(const k of (game.allMaps||seaMap.keys||['original']))baseMapSel.append(opt(k,mapNames[k]));
    baseMapSel.value='original';
    const landLine=make('label','after-choice'),landCheck=make('input');
    landCheck.type='checkbox';landCheck.id=prefix+'Landscapes';
    landLine.append(landCheck,document.createTextNode(' 启用特殊地形（迷你扩展 20 种专属地形）'));
    const fanLine=make('label','after-choice'),fanCheck=make('input');
    fanCheck.type='checkbox';fanCheck.id=prefix+'FanFactions';
    fanLine.append(fanCheck,document.createTextNode(' 启用出版粉丝派系'));
    row.append(label,input,reroll);node.append(editionField,counts,mapField,landLine,fanLine,row,note,lists);
    let update,onFan,signature=null;
    input.oninput=()=>update?.();
    version.onchange=()=>update?.();
    baseMapSel.onchange=()=>update?.();
    landCheck.onchange=()=>update?.();
    fanCheck.onchange=()=>{onFan?.();update?.();};
    reroll.onclick=()=>{let n=window.FrontierDraw.newSeed();if(n===seed())n=(n+1)>>>0;input.value=String(n);update?.();};
    function seed(){return /^\d{1,10}$/.test(input.value) && window.FrontierDraw.validSeed(Number(input.value))?Number(input.value):null;}
    const edition=()=>version.value||undefined;
    return {seed,edition,baseMap:()=>baseMapSel.value||'original',
      setBaseMap(v){const all=game.allMaps||seaMap.keys||['original'];baseMapSel.value=all.includes(v)?v:'original';},
      landscapes:()=>landCheck.checked,setLandscapes(v){landCheck.checked=!!v;},
      fanFactions:()=>fanCheck.checked,setFanFactions(v){fanCheck.checked=!!v;},onFanToggle(fn){onFan=fn;},
      setEdition(value){version.value=Object.hasOwn(editionNames,value)?value:'';},
      set(value){if(window.FrontierDraw.validSeed(value))input.value=String(value);},
      render(enabled,order,onchange,editions=game.editions||[]){
        update=onchange;node.hidden=!enabled;if(!enabled)return true;
        editionField.hidden=!editions.length;
        for(const o of version.options)o.disabled=o.value!=='' && !editions.includes(o.value);
        if(version.value && !editions.includes(version.value))version.value='';
        const scenario=$(prefix+'Scenario').value,sea=hasSea(scenario),prefer=sea&&$(prefix+'PreferNew').checked;
        mapField.hidden=scenario!==drawMode;
        counts.textContent=sea?'海洋商人 · 12 种回合牌 · '+editionNames[version.value]:editionNames[version.value]+' · '+editionCounts[version.value];
        const val=seed(),ok=val!==null;note.hidden=ok;input.setAttribute('aria-invalid',String(!ok));
        lists.hidden=!ok || order.length<2;if(lists.hidden)return false;
        const key=[val,version.value,scenario,prefer,order.join(',')].join(':');if(signature===key)return true;signature=key;
        const deal=sea?seaCards.draw(order,val,edition(),prefer):window.FrontierDraw.draw(order,val,edition());
        for(const group of groups)group.replaceChildren(...deal[group.dataset.deck].map((id,i)=>{
          const a=cardInfo(id),item=make('li'),round=group.dataset.deck==='roundTiles';
          item.dataset.card=id;mark(item,id,{round:round?i+1:undefined,merchants:sea,practice:false,hasTowns:true});item.append(sprite(id),make('span','',(round?(i+1)+' · ':'')+a.name));return item;
        }));
        return true;
      }};
  }
  const localDeck=deckPreview('local'),roomDeck=deckPreview('room');
  const localFi=expansionForm('local'),roomFi=expansionForm('room');
  const auctionKey=localKey+'.auction',drawLocalAuction=window.FrontierAuctionView.mount($('localAuctionTable'),pickMark),drawRoomAuction=window.FrontierAuctionView.mount($('roomAuctionPane'),pickMark);
  let bidding=null;
  function loadBid(){
    try{
      const str=localStorage.getItem(auctionKey);if(!str)return;
      const v=JSON.parse(str),a=window.FrontierFireIceAuction;
      if(!Array.isArray(v.seats)||v.seats[0]!==game.seats[0]||v.seats.some((id,i)=>!game.seats.includes(id)||i&&!(v.levels?.[id]==='human'||isLevel(v.levels?.[id])))||!Array.isArray(v.actions)||v.actions.length>256)return;
      let state=a.create(v.seats,v.seed,!!v.settings?.fanFactions);for(const cmd of v.actions)state=a.apply(state,cmd,state.actor);
      if(state.phase!=='done')bidding={...v,state};
    }catch{/* A corrupt pregame cannot replace the board save. */}
  }
  function persistBid(){
    try{
      if(!bidding){localStorage.removeItem(auctionKey);return;}
      const {state,...rest}=bidding;localStorage.setItem(auctionKey,JSON.stringify({...rest,actions:state.actions}));
    }catch{localStatus='竞拍存档不可用';}
  }
  function bidView(){
    stopBot();const form=$('localDialog');form.classList.add('auctioning');$('localAuctionPane').hidden=false;$('localTitle').textContent=expansionName(bidding.scenario)+' · 派系竞拍';
    if(!form.open)form.showModal();
    drawLocalAuction(bidding.state,bidding.state.actor,false,cmd=>{
      const a=bidding.state;bidding.state=window.FrontierFireIceAuction.apply(a,cmd,a.actor);advanceBid();
    },previewContext(bidding.scenario));
  }
  function advanceBid(){
    const rules=window.FrontierFireIceAuction;
    let a=bidding.state;
    for(let count=0;a.phase!=='done'&&a.actor!==bidding.seats[0]&&bidding.levels[a.actor]!=='human';count++){
      if(count>256)throw Error('电脑竞拍行动超限。');
      a=rules.apply(a,rules.computer(a,bidding.levels[a.actor]),a.actor);
    }
    bidding.state=a;
    if(a.phase!=='done'){persistBid();bidView();return;}
    const {order,lineup}=rules.result(a),prefs=bidding.levels;
    const next=game.initial(order,bidding.scenario===mixed?mixed:fireIce,bidding.seed,bidding.edition,{...bidding.settings,auction:{seats:a.seats,actions:a.actions}});
    recordAutoBackup();
    human=lineup[bidding.seats[0]];localHumans=bidding.seats.filter((id,i)=>!i||prefs[id]==='human').map(id=>lineup[id]);
    botLevels=Object.fromEntries(bidding.seats.filter(id=>isLevel(prefs[id])).map(id=>[lineup[id],prefs[id]]));
    difficulty=Object.values(botLevels)[0]||'standard';badSave=false;bidding=null;persistBid();$('localDialog').close();setLocal(next);
  }

  const slotsKey = localKey + '.slots';
  function unpackLocalSave(rawObj) {
    if (!rawObj || typeof rawObj !== 'object') throw Error('存档内容无效');
    const packet = rawObj.packet && typeof rawObj.packet === 'object' ? rawObj.packet : rawObj;
    const restored = game.decode(packet.game);
    const local = packet.human ?? 'witches', people = packet.humans ?? [local], fallback = isLevel(packet.difficulty) ? packet.difficulty : 'standard';
    if (!Array.isArray(people) || people[0] !== local || new Set(people).size !== people.length || people.some(id => !restored.order.includes(id))) {
      throw Error('本地真人席位不符');
    }
    if (restored.solo) {
      const expected = restored.order.filter(id => id !== restored.solo.bot);
      if (people.length !== expected.length || expected.some((id, i) => id !== people[i])) throw Error('单人盒真人席位不符');
      const normPacket = { difficulty: 'standard', human: local, ...(people.length > 1 ? { humans: people.slice() } : {}), botLevels: {}, game: game.encode(restored) };
      return { restored, human: local, localHumans: people.slice(), botLevels: {}, difficulty: 'standard', packet: normPacket, title: typeof rawObj.title === 'string' ? rawObj.title.trim() : '' };
    }
    const bots = restored.order.filter(id => !people.includes(id));
    if (!restored.order.includes(local) || (!packet.botLevels && restored.order.join(',') !== 'witches,engineers') ||
      (packet.botLevels && (typeof packet.botLevels !== 'object' || Object.keys(packet.botLevels).length !== bots.length ||
      bots.some(id => !isLevel(packet.botLevels[id]))))) {
      throw Error('人机席位不符');
    }
    const resolvedBots = Object.fromEntries(bots.map(id => [id, packet.botLevels?.[id] || fallback]));
    const normPacket = { difficulty: fallback, human: local, ...(people.length > 1 ? { humans: people.slice() } : {}), botLevels: resolvedBots, game: game.encode(restored) };
    return { restored, human: local, localHumans: people.slice(), botLevels: resolvedBots, difficulty: fallback, packet: normPacket, title: typeof rawObj.title === 'string' ? rawObj.title.trim() : '' };
  }
  function loadLocal() {
    try {
      const saved = localStorage.getItem(localKey);
      if (!saved) return;
      const u = unpackLocalSave(JSON.parse(saved));
      offline = u.restored; human = u.human; localHumans = u.localHumans; botLevels = u.botLevels; difficulty = u.difficulty;
      localStatus = offline.solo ? '已恢复单人盒棋局' : offline.fullStrongholds ? '已恢复本地棋局' : '已恢复旧版棋局';
    } catch { badSave = true; localStatus = '本地存档不可读，原档保留'; }
  }
  function currentLocalPacket() {
    return { difficulty, human, ...(localHumans.length > 1 ? { humans: localHumans } : {}), botLevels, game: game.encode(offline) };
  }
  function saveLocal() {
    if (badSave) return;
    try {
      localStorage.setItem(localKey, JSON.stringify(currentLocalPacket()));
      localStatus = '本地已保存';
    } catch { localStatus = '本地存储不可用，关闭后将失去进度'; }
  }
  function formatSaveTime() {
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function describeSaveState(s, mainHuman) {
    const modeLabel = s.solo ? ('单人盒·' + (soloNames[s.solo.level] || 'Automa')) : s.fireIce ? expansionName(s.scenario) : s.scenario === drawMode ? '经典随机局' : classic(s) ? '经典自由局' : six(s) ? '六轮练习' : '两轮练习';
    const seedPart = Number.isInteger(s.seed) ? ' · 局号 ' + s.seed : '';
    const roundPart = s.phase === 'done' ? ' · 已完局' : ' · 第 ' + s.round + ' 轮';
    const scores = s.order.map(id => boardName(s, id) + ' ' + s.players[id].vp + '分').join(' / ');
    return modeLabel + seedPart + roundPart + ' · 行动 ' + s.actions.length + ' · ' + scores;
  }
  function defaultSaveTitle(s, mainHuman) {
    const h = mainHuman || s.order[0];
    return boardName(s, h) + ' · ' + (s.phase === 'done' ? '终局' : '第' + s.round + '轮') + (Number.isInteger(s.seed) ? ' · 局' + s.seed : ' · 步' + s.actions.length);
  }
  function readSaveSlots() {
    try {
      const raw = localStorage.getItem(slotsKey);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(x => x && typeof x === 'object' && x.id && x.packet) : [];
    } catch { return []; }
  }
  function writeSaveSlots(list) {
    try { localStorage.setItem(slotsKey, JSON.stringify(list.slice(0, 25))); return true; }
    catch { return false; }
  }
  function recordAutoBackup() {
    if (mode !== 'local' || !offline || !Array.isArray(offline.actions) || offline.actions.length < 1) return;
    try {
      const packet = currentLocalPacket();
      const slots = readSaveSlots().filter(x => x.id !== 'auto-backup');
      const snapEntry = {
        id: 'auto-backup',
        auto: true,
        title: '上一局进度备份 · ' + defaultSaveTitle(offline, human),
        savedAt: formatSaveTime(),
        summary: describeSaveState(offline, human),
        packet,
      };
      writeSaveSlots([snapEntry, ...slots]);
    } catch {}
  }
  function encodeSaveCode(envelope) {
    const bytes = new TextEncoder().encode(JSON.stringify(envelope));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'TMSAVE1:' + btoa(bin);
  }
  function decodeSaveCode(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw Error('请先粘贴存档码或 JSON 内容');
    if (trimmed.startsWith('TMSAVE1:')) {
      const bin = atob(trimmed.slice(8).replace(/\s+/g, ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    return JSON.parse(trimmed);
  }
  function downloadSaveFile(title, summary, packet) {
    const safe = String(title || '存档').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || '存档';
    const payload = JSON.stringify({ kind: 'tm-local-save', version: 1, title, savedAt: formatSaveTime(), summary, packet }, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = make('a');
    a.href = url;
    a.download = '神秘大地_' + safe + '.tmsave.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function applyUnpackedSave(unpacked, labelTitle) {
    const prevSame = offline && JSON.stringify(currentLocalPacket().game) === JSON.stringify(unpacked.packet.game);
    if (!prevSame) recordAutoBackup();
    human = unpacked.human;
    localHumans = unpacked.localHumans;
    botLevels = unpacked.botLevels;
    difficulty = unpacked.difficulty;
    badSave = false;
    bidding = null;
    persistBid();
    offline = unpacked.restored;
    clearSelection();
    saveLocal();
    localStatus = '已载入存档' + (labelTitle ? '：' + labelTitle : '');
    render();
    scheduleBot();
  }
  const llmBot=window.FrontierLlmBot;
  let llmConfig=llmBot?llmBot.defaultConfig():{enabled:false},botSeq=0;
  function loadLlmConfig(){
    if(!llmBot)return;
    try{const raw=localStorage.getItem(llmBot.STORAGE_KEY);if(raw)llmConfig=llmBot.normalizeConfig(JSON.parse(raw));}
    catch{llmConfig=llmBot.defaultConfig();}
  }
  function saveLlmConfig(next){
    if(!llmBot)return;
    llmConfig=llmBot.normalizeConfig(next);
    try{localStorage.setItem(llmBot.STORAGE_KEY,JSON.stringify(llmConfig));}catch{}
  }
  const BOT_SPEED_ORDER = ['normal', 'slow', 'fast', 'paused'];
  const BOT_SPEED_META = {
    normal: { label: '电脑:正常', mainMs: 1450, offerMs: 600 },
    slow: { label: '电脑:慢速', mainMs: 2450, offerMs: 950 },
    fast: { label: '电脑:快速', mainMs: 380, offerMs: 240 },
    paused: { label: '电脑:暂停', mainMs: null, offerMs: null },
  };
  let botSpeed = 'normal', botSpeedExplicit = false;
  function loadBotSpeed() {
    try {
      const raw = localStorage.getItem(botSpeedKey);
      if (raw && Object.hasOwn(BOT_SPEED_META, raw)) {
        botSpeed = raw;
        botSpeedExplicit = true;
      }
    } catch {}
  }
  function saveBotSpeed() {
    try { localStorage.setItem(botSpeedKey, botSpeed); } catch {}
  }
  function botDelayMs(s) {
    if (botSpeed === 'paused') return null;
    if (navigator.webdriver && !botSpeedExplicit) return 380;
    const meta = BOT_SPEED_META[botSpeed] || BOT_SPEED_META.normal;
    return (s.phase === 'offer' || s.phase === 'after') ? meta.offerMs : meta.mainMs;
  }
  function isBotPending() {
    if (mode !== 'local' || !offline || offline.phase === 'done') return false;
    const who = game.actor(offline);
    return !!who && !localHumans.includes(who);
  }
  function syncBotSpeedUI() {
    const btn = $('botSpeedBtn'), lbl = $('botSpeedLabel'), stepBtn = $('botStepBtn');
    if (btn) {
      btn.hidden = mode !== 'local';
      btn.dataset.speed = botSpeed;
      btn.setAttribute('aria-pressed', String(botSpeed === 'paused'));
      const meta = BOT_SPEED_META[botSpeed] || BOT_SPEED_META.normal;
      if (lbl) lbl.textContent = meta.label;
      btn.title = '切换电脑行动速度（当前：' + meta.label.replace('电脑:', '') + '；点击切换 正常/慢速/快速/暂停）';
    }
    if (stepBtn) {
      const pending = isBotPending();
      stepBtn.hidden = !(mode === 'local' && botSpeed === 'paused');
      stepBtn.disabled = !pending;
      const who = pending ? game.actor(offline) : null;
      stepBtn.title = pending ? '单步执行「' + boardName(offline, who) + '」的下一步行动' : '当前轮到真人操作';
    }
  }
  function cycleBotSpeed() {
    const idx = BOT_SPEED_ORDER.indexOf(botSpeed);
    botSpeed = BOT_SPEED_ORDER[(idx + 1) % BOT_SPEED_ORDER.length];
    botSpeedExplicit = true;
    saveBotSpeed();
    syncBotSpeedUI();
    render();
    scheduleBot();
  }
  function clearSelection() { selected = null; choiceIndex = 0; draft=null; favorChoice=''; favorTrack=''; priestChoice=null; townChoice=''; townSummit=''; scrollChoice='';bonusTrack=''; }
  function stopBot() { clearTimeout(botTimer); botSeq++; }
  function scheduleBot(forceStep = false) {
    stopBot();
    syncBotSpeedUI();
    const who=game.actor(offline);
    if (mode !== 'local' || !who || localHumans.includes(who) || $('localDialog').open || $('soloDialog').open || $('lanDialog').open || $('llmDialog')?.open || $('saveDialog')?.open) return;
    if (botSpeed === 'paused' && !forceStep) {
      if (!badSave && $('saveStatus')) {
        $('saveStatus').textContent = localStatus + ' · ⏸ 电脑已暂停（待「' + boardName(offline, who) + '」行动，可点顶部「单步」）';
      }
      return;
    }
    const delay = forceStep ? 60 : botDelayMs(offline);
    if (delay === null) return;
    if (!badSave && (!navigator.webdriver || botSpeedExplicit) && $('saveStatus')) {
      $('saveStatus').textContent = localStatus + ' · 🤖 正在观看「' + boardName(offline, who) + '」' + (offline.phase === 'offer' ? '回应吸魔' : '行动') + '…';
    }
    const before = offline, seq = botSeq;
    botTimer = setTimeout(async () => {
      if (mode !== 'local' || offline !== before || seq !== botSeq) return;
      try {
        if (!before.solo && botLevels[who] === 'hard' && llmBot && llmConfig.enabled) {
          localStatus = '大模型 AI 思考中（' + (llmConfig.model || 'LLM') + '）…';
          render();
          const res = await llmBot.chooseAsync(before, llmConfig, game);
          if (mode !== 'local' || offline !== before || seq !== botSeq) return;
          const cmd = res.cmd || game.computer(before, 'hard');
          if (!cmd) throw Error('电脑未找到合法行动');
          offline = game.dispatch(before, cmd, who);
          clearSelection(); saveLocal();
          if (res.source === 'llm') localStatus = '本地已保存 · 大模型决策' + (res.reason ? '：' + res.reason : '');
          else if (res.source === 'fallback-hard') localStatus = '本地已保存 · 大模型回退困难 AI（' + (res.error || '异常') + '）';
          render(); scheduleBot();
          return;
        }
        const cmd = game.computer(before,botLevels[who]);
        if (!cmd) throw Error('电脑未找到合法行动');
        setLocal(game.dispatch(before,cmd,who));
      } catch (error) { localStatus = error.message; render(); }
    }, delay);
  }
  function setLocal(next) { offline = next; clearSelection(); saveLocal(); render(); scheduleBot(); }
  function goLocal() {
    if (netBusy) return;
    generation++; netBusy = false; polling = false;
    mode = 'local'; session.write(modeKey,'local'); closeDialog();
    clearSelection(); render(); scheduleBot();
  }
  function restart() {
    if (mode !== 'local') return;
    if (!confirm('按原席位重新开局并替换本地进度？')) return;
    recordAutoBackup();
    badSave = false; setLocal((offline.solo||expanded(offline.scenario)||offline.landscapes||offline.fanFactions||offline.customMap)?game.replayStart(offline):game.initial(offline.order,drill(offline),offline.seed,offline.edition));
  }
  function rotateFirst(ids,first){const i=ids.indexOf(first);return i>0?[...ids.slice(i),...ids.slice(0,i)]:ids;}
  function selectStarter(id,order,label){
    const sel=$(id),sig=order.join(',')+label;
    if(sel.dataset.seats===sig)return;
    const old=sel.value;sel.replaceChildren(opt('',label),...order.slice(1).map(k=>opt(k,nameOf(k))));
    sel.value=order.slice(1).includes(old)?old:'';sel.dataset.seats=sig;
  }
  function setupLocal(newClassic=false){
    if(mode!=='local')return;
    stopBot();
    if(bidding){bidView();return;}
    const preset=expanded(newClassic) && offline.scenario!==newClassic;
    const form=$('localDialog'),picker=$('localHuman'),peopleField=$('localPeople'),botField=$('localComputerCount');
    const modes=offline.solo&&!preset?{[human==='witches'?'engineers':'witches']:'standard'}:preset?(hasFire(newClassic)?{dragonlords:'standard'}:{engineers:'standard'}):{...botLevels,...Object.fromEntries(localHumans.slice(1).map(id=>[id,'human']))};
    form.classList.remove('auctioning');$('localAuctionPane').hidden=true;$('localTitle').textContent='本机对局席位';
    const auctionLevels={};
    if(!preset && offline.fireIce?.auction){
      const a=offline.fireIce.auction,rules=window.FrontierFireIceAuction,ownership=rules.result(rules.replay(a.seats,offline.seed,a.actions,!!offline.fanFactions)).lineup;
      for(const id of a.seats.slice(1))auctionLevels[id]=botLevels[ownership[id]]||'human';
    }
    $('localScenario').value=expanded(newClassic)?newClassic:newClassic?drawMode:drill(offline);$('localFirst').value='';
    localDeck.setEdition(offline.edition);
    localDeck.setBaseMap(!newClassic && offline.customMap ? offline.customMap : 'original');
    localDeck.setLandscapes(!newClassic && offline.landscapes);
    localDeck.setFanFactions(!newClassic && offline.fanFactions);
    if(seeded(offline.scenario))localDeck.set(offline.seed);
    localFi.set(offline.scenario===$('localScenario').value?offline.fireIce:null);
    const withFans=()=>seeded($('localScenario').value) && localDeck.fanFactions();
    const roster=()=>{
      const sc=$('localScenario').value,base=hasFire(sc)?game.fireIceSeats:seeded(sc)?game.classicSeats:game.seats;
      if(!withFans())return base;
      const fanPool=hasFire(sc)?(game.fanSeats||game.fanBaseSeats||[]):(game.fanBaseSeats||[]);
      return [...base,...fanPool];
    };
    const active=v=>v==='human'||isLevel(v);
    let previous=preset?(hasFire(newClassic)?'yetis':'witches'):human, lastAuction=null,pending=null;
    const roleOpts=(sel,closed)=>sel.append(opt('closed',closed||'关闭'),opt('human','本地真人'),...levels.map(v=>opt(v,modeNames['ai.'+v])));
    peopleField.replaceChildren(...[1,2,3,4,5].map(n=>opt(n,n+' 人')));
    function size(){
      return {people:Number(peopleField.value),bots:Number(botField.value)};
    }
    function resize(ids,table,allowed,people,bots){
      const remaining={human:people-1,bot:bots},selected=[],next={};
      const place=(id,role)=>{
        if(!allowed(id,selected)||selected.includes(id))return;
        const group=role==='human'?'human':'bot';if(remaining[group]===0)return;
        selected.push(id);next[id]=role;remaining[group]--;
      };
      for(const id of ids)if(active(table[id]))place(id,table[id]);
      for(const id of ids)place(id,remaining.human>0?'human':'standard');
      for(const id of ids)table[id]=next[id]||'closed';
    }
    function redraw(){
      const scenario=$('localScenario').value;
      localFi.render(expanded(scenario),localDeck.seed(),redraw);
      const auction=localFi.auction(),ids=auction?game.seats:roster();
      const mine=auction?ids[0]:ids.includes(previous)?previous:ids[0],others=ids.filter(id=>id!==mine);
      const table=auction?auctionLevels:modes,exp=hasFire(scenario);
      const allowed=(id,taken)=>auction || (exp?game.fireIceAvailable([mine,...taken],{},withFans()).includes(id):![mine,...taken].some(f=>faction(f).color===faction(id).color));
      if(auction && lastAuction!==true && !Object.keys(auctionLevels).length){
        const occupants=roster().filter(id=>id!==previous&&active(modes[id]));
        for(const [i,id] of occupants.slice(0,4).entries())auctionLevels[game.seats[i+1]]=modes[id];
      }
      if(lastAuction!==auction && lastAuction!==null)pending=pending||size();
      if(auction && lastAuction===null && !pending)pending={people:preset?1:localHumans.length,bots:preset?1:Object.keys(botLevels).length};
      lastAuction=auction;
      if(pending){resize(others,table,allowed,pending.people,pending.bots);pending=null;}
      picker.parentElement.hidden=$('localFirst').parentElement.hidden=auction;
      $('startLocal').textContent=auction?'开始竞拍':'开始新局';
      if(!auction){
        if(picker.dataset.ids!==ids.join(',')){picker.replaceChildren(...ids.map(id=>opt(id,nameOf(id))));picker.dataset.ids=ids.join(',');}
        previous=mine;picker.value=mine;pickMark(picker,mine,previewContext(scenario));
      }
      const occupied=[];
      for(const id of others.filter(id=>active(table[id]))){
        if(!allowed(id,occupied)||occupied.length===4){table[id]='closed';continue;}
        occupied.push(id);
      }
      const bots=occupied.filter(id=>isLevel(table[id])),people=1+occupied.length-bots.length;
      peopleField.value=String(people);
      botField.replaceChildren(...Array.from({length:6-people},(_,n)=>opt(n,n+' 席')));
      botField.options[0].disabled=people===1;botField.value=String(bots.length);
      $('localBots').replaceChildren(...others.map((id,i)=>{
        const row=make('div','roster-row'),list=make('select'),blocked=!active(table[id])&&(!allowed(id,occupied)?'同色已占用':occupied.length===4?'五席已满':'');
        list.dataset[auction?'auctionSeat':'localSeat']=id;list.setAttribute('aria-label',(auction?'第 '+(i+2)+' 席':nameOf(id)+'席位'));
        roleOpts(list,blocked);list.value=table[id]||'closed';list.disabled=!!blocked;
        list.onchange=()=>{table[id]=list.value;redraw();$('localBots').querySelector('[data-'+(auction?'auction':'local')+'-seat="'+id+'"]').focus();};
        const label=auction?make('span','','第 '+(i+2)+' 席'):pickMark(make('span','term-word',nameOf(id)),id,previewContext(scenario));
        row.append(auction?make('span'):portrait(id),label,list);return row;
      }));
      const pool=[mine,...occupied];
      $('localSeatCount').textContent=people+' 位本机真人 · '+bots.length+' 个派系电脑 · 共 '+pool.length+' 席'+(pool.length<2?'（至少两席）':'');
      if(!auction){
        selectStarter('localFirst',pool,nameOf(mine)+'（本地席）');
        const first=$('localFirst'),refreshFirst=()=>pickMark(first,first.value||mine,previewContext(scenario));
        first.onchange=refreshFirst;refreshFirst();
      }
      const valid=localDeck.render(seeded(scenario),pool,redraw);
      $('startLocal').disabled=pool.length<2 || !valid;
    }
    localDeck.onFanToggle(()=>{pending=size();});
    peopleField.onchange=botField.onchange=()=>{const request=size();request.bots=Math.max(request.people===1?1:0,Math.min(5-request.people,request.bots));pending=request;redraw();};
    $('localScenario').onchange=()=>{pending=size();redraw();};
    picker.onchange=()=>{modes[previous]=active(modes[picker.value])?modes[picker.value]:difficulty;previous=picker.value;redraw();};
    $('startLocal').onclick=()=>{
      const withLands=localDeck.landscapes(),withFan=withFans();
      if(localFi.auction()){
        const seats=game.seats.filter((id,i)=>i===0||active(auctionLevels[id]));
        if(seats.length<2||!confirm('开始纸面竞拍？竞拍结束后将以新棋局替换本地进度。'))return;
        const seed=localDeck.seed(),roles=Object.fromEntries(seats.slice(1).map(id=>[id,auctionLevels[id]]));
        bidding={seats,seed,levels:roles,scenario:$('localScenario').value,settings:{...localFi.value(),...(withLands?{landscapes:true}:{}),...(withFan?{fanFactions:true}:{})},edition:localDeck.edition(),state:window.FrontierFireIceAuction.create(seats,seed,withFan)};advanceBid();return;
      }
      const mine=picker.value,others=roster().filter(id=>id!==mine && active(modes[id]));
      if(!others.length || !confirm('开始新局并替换本地进度？'))return;
      const rule=$('localScenario').value;
      const customMap=rule===drawMode && localDeck.baseMap()!=='original'?localDeck.baseMap():null;
      const extraFlags={...(customMap?{map:customMap}:{}),...(withLands?{landscapes:true}:{}),...(withFan?{fanFactions:true}:{})};
      const localSettings=expanded(rule)?{...localFi.value(),...extraFlags}:seeded(rule)&&Object.keys(extraFlags).length?extraFlags:undefined;
      const start=game.initial(rotateFirst([mine,...others],$('localFirst').value),rule,seeded(rule)?localDeck.seed():undefined,seeded(rule)?localDeck.edition():undefined,localSettings);
      recordAutoBackup();
      human=mine;localHumans=[mine,...others.filter(id=>modes[id]==='human')];
      botLevels=Object.fromEntries(others.filter(id=>isLevel(modes[id])).map(id=>[id,modes[id]]));
      difficulty=Object.values(botLevels)[0]||'standard';badSave=false;form.close();setLocal(start);
    };
    redraw();form.showModal();
  }
  const soloRoomAvailable=()=>isHost()&&!!token&&snap.canSoloPlus===true&&!snap.started&&!snap.draft;
  const soloGuests=()=>snap?.seats.filter(r=>r.mode==='human')||[];
  function setupSolo(network=false){
    if(network){
      if(!soloRoomAvailable()||netBusy||!connectionOK||soloGuests().length!==1)return;
    }else{
      if(mode!=='local'||typeof game.initialSolo!=='function')return;
      if(bidding){bidView();return;}
      stopBot();
    }
    const dlg=$('soloDialog'),field=$('soloHuman'),level=$('soloLevel'),seed=$('soloSeed'),rules=$('soloMode'),map=$('soloMap');
    const opp=$('soloOpponent'),home=$('soloTerrain'),humanHome=$('soloHumanTerrain'),end=$('soloFinal'),warning=$('soloWarning');
    const people=$('soloPeople'),second=$('soloSecond'),secondHome=$('soloSecondTerrain'),firstSeat=$('soloFirstSeat');
    const openingRevision=network?snap.revision:null,roomIds=network?[snap.seat,soloGuests()[0].id]:[];
    const getMenu=typeof game.initialSoloTable==='function'?game.soloMenu:null;
    const full=getMenu?(getMenu({}).modes||Object.keys(soloModes).filter(k=>k!=='intro'&&getMenu({mode:k}).maps.length)):[];
    const localSolo=network?null:offline.solo,saved=localSolo?.settings||{},ability=$('soloAbility');
    function fill(el,ids,label,preferred){
      const value=preferred??el.value;
      el.replaceChildren(...ids.map((id,i)=>opt(id,label(id,i))));
      if(ids.includes(value))el.value=value;
      return el.value;
    }
    if(network&&!full.length)return;
    fill(rules,network?full:[...full,'intro'],id=>soloModes[id],localSolo&&!localSolo.full?'intro':saved.mode||full[0]||'intro');
    people.value=network||saved.secondHuman?'2':'1';
    show('soloFirstField',network);show('soloPeopleField',!network);
    const role=id=>id===roomIds[0]?'房主':'访客';
    if(network)fill(firstSeat,roomIds,id=>role(id)+' · '+nameOf(id)+'席',roomIds[0]);
    fill(level,game.soloLevels,(id,i)=>(i+1)+' · '+soloNames[id],localSolo?.level||game.soloLevels[0]);
    seed.value=String(localSolo?offline.seed:window.FrontierDraw.newSeed());
    $('soloTitle').textContent=network?'联机单人盒':'单人盒';
    $('startSolo').textContent=network?'开始联机单人盒':'开始单人局';
    $('soloPreview').open=false;
    let next=null,validation='',requestError='';
    function updateSubmit(){
      const stale=network&&(!soloRoomAvailable()||snap.revision!==openingRevision);
      warning.textContent=(stale?'大厅席位或配置已变更，请关闭设置并重新核对席位。':network&&!connectionOK?'连接中断，正在重试。':'')||validation||requestError;
      warning.hidden=!warning.textContent;
      $('startSolo').disabled=!next||network&&(stale||netBusy||!connectionOK);
      $('closeSolo').disabled=network&&netBusy;
    }
    checkSoloRoom=network?updateSubmit:null;
    function refresh(restore){
      const intro=rules.value==='intro',s={mode:rules.value},pre=restore||{},catalog=window.FrontierSolo?.factions||{};
      if(intro)people.value='1';people.disabled=intro||network;
      const pair=people.value==='2';show('soloSecondField',pair);
      $('soloHumanLabel').textContent=network?'首位 · '+role(firstSeat.value)+'派系':pair?'首位真人派系':'真人派系';
      $('soloSecondLabel').textContent=network?'次位 · '+role(roomIds.find(id=>id!==firstSeat.value))+'派系':'第二位真人';
      if(intro){
        fill(map,['original'],id=>mapNames[id]);fill(field,game.soloHumans,nameOf,pre.human);
        fill(opp,['simpletons'],()=>'简朴族');fill(end,[],id=>id);fill(home,['lakes'],id=>terrain[id]);fill(humanHome,[],id=>id);
      }else{
        s.map=fill(map,getMenu(s).maps,id=>mapNames[id]||id,pre.map);
        s.human=fill(field,getMenu(s).humans,nameOf,pre.human);
        const humanTerrains=getMenu(s).humanTerrains||[];
        if(humanTerrains.length)s.humanTerrain=fill(humanHome,humanTerrains,id=>terrain[id],pre.humanTerrain);
        else fill(humanHome,[],id=>id);
        if(pair)s.secondHuman=fill(second,getMenu(s).secondHumans,nameOf,pre.secondHuman);
        const secondTerrains=pair?getMenu(s).secondTerrains||[]:[];
        if(secondTerrains.length)s.secondTerrain=fill(secondHome,secondTerrains,id=>terrain[id],pre.secondTerrain);
        else fill(secondHome,[],id=>id);
        const menu=getMenu(s);
        s.opponent=fill(opp,menu.opponents,id=>menu.opponentNames[id]||catalog[id]?.name||id,pre.opponent);
        s.terrain=fill(home,getMenu(s).terrains,id=>terrain[id],pre.terrain);
        s.final=fill(end,getMenu(s).finals,id=>finals[id]||id,pre.final);
      }
      map.disabled=intro||map.options.length===1;opp.disabled=intro||opp.options.length===1;
      show('soloHumanTerrainField',!intro&&humanHome.options.length>1);show('soloTerrainField',!intro);
      show('soloSecondTerrainField',pair&&secondHome.options.length>1);
      show('soloFinalField',!intro&&end.options.length>1);
      const ctx=previewContext(s.mode);
      pickMark(field,field.value,ctx);pickMark(second,pair?second.value:null,ctx);
      factionMark(opp,'automa-'+opp.value,ctx);
      const peopleIds=[...new Set([...field.options,...(pair?second.options:[])].map(o=>o.value))];
      candidateIndex($('soloPreview'),[['faction',peopleIds],['automa',[...opp.options].map(o=>o.value)]],ctx);
      ability.textContent=intro?'基础原图 · 固定六轮':catalog[opp.value]?.summary||'';ability.hidden=!ability.textContent;
      const pairing=$('soloPairingNote'),rule=!intro&&getMenu(s).pairingRule;
      pairing.textContent=({'third-seat':'双真人变体：简朴族固定为第三席。',giants:'单人规则书第 12 页：巨人不能对阵荒芜族。',
        'unverified-spades':'荒芜族、共生族按铲费定色；当前真人派系的官方选色规则待核，暂不开放这两组对局。'})[rule]||'';pairing.hidden=!pairing.textContent;
      next=null;validation='';requestError='';
      if(!/^\d{1,10}$/.test(seed.value)||!window.FrontierDraw.validSeed(Number(seed.value)))validation='局号须为 0 至 4294967295 的整数。';
      else try{
        next=intro?game.initialSolo(field.value,Number(seed.value),level.value):game.initialSoloTable({...s,level:level.value,seed:Number(seed.value)});
      }catch(e){validation=e.message;}
      updateSubmit();
      $('soloRoundList').replaceChildren(...(next?.roundTiles||[]).map((id,i)=>{
        const row=make('li'),body=make('div'),f=soloFace(next,id,i+1);row.dataset.tile=id;mark(row,id,{round:i+1,merchants:!!next.fleet,practice:false,note:f});
        body.append(make('span','','第 '+(i+1)+' 轮 · '+cardInfo(id).name));if(f)body.append(make('small','',f));
        row.append(sprite(id),body);return row;
      }));
    }
    for(const el of [rules,map,field,opp,end,home,humanHome,level,people,second,secondHome,firstSeat])el.onchange=()=>refresh();
    seed.oninput=()=>refresh();$('soloReroll').onclick=()=>{seed.value=String(window.FrontierDraw.newSeed());refresh();};
    refresh(network?{map:'original',human:roomIds[0],secondHuman:roomIds[1],terrain:'lakes'}:{...saved,human});
    $('soloForm').onsubmit=async e=>{
      e.preventDefault();updateSubmit();if($('startSolo').disabled)return;
      if(network){
        const {mode,map,final,human,secondHuman,humanTerrain,secondTerrain,terrain,seed,level}=next.solo.settings;
        await mutation('start-solo',{revision:openingRevision,firstSeat:firstSeat.value,settings:{mode,map,final,human,secondHuman,humanTerrain,secondTerrain,terrain,seed,level}});
        if(dlg.open&&checkSoloRoom===updateSubmit){requestError=message||'开局未成功，请重试。';updateSubmit();}
        return;
      }
      if(!confirm('开启单人盒并替换本地进度？'))return;
      recordAutoBackup();
      human=field.value;localHumans=people.value==='2'?[human,second.value]:[human];botLevels={};difficulty='standard';badSave=false;dlg.close();setLocal(next);
    };
    dlg.showModal();
  }
  function undo() {
    if (mode !== 'local') return;
    let cursor = game.replayStart(offline), previous;
    for (const cmd of offline.actions) {
      const who = game.actor(cursor);
      if (localHumans.includes(who)) previous = cursor;
      cursor = game.dispatch(cursor,cmd,who);
    }
    if (previous) setLocal(previous);
  }
  async function issue(cmd) {
    if (!cmd || !actionable()) return;
    if (mode === 'lan') { await mutation('action',{revision:snap.revision,cmd},true); return; }
    try { setLocal(game.dispatch(offline,cmd,seat())); }
    catch (error) { localStatus = error.message; render(); }
  }
  function issueMain(cmd) {
    if (!cmd || !actionable()) return;
    const after=$('afterChoice').checked && current().phase==='action';
    $('afterChoice').checked=false;
    $('waiveReward').checked=false;
    issue(after ? {...cmd,after:true} : cmd);
  }
  function economicChoice(kind,id,specificRow=null) {
    if (draft || !actionable() || !hasEconomy(current())) return;
    const row=specificRow || game.economy(current()).find(o => o.kind===kind && (!id || (o.cmd.id||o.cmd.type)===id));
    if (!row?.legal) return;
    const waive=kind==='power' && $('waiveReward').checked, loss=row.burn || 0;
    const forfeitsPriest=kind==='power' && id==='priest' && seat()!=='riverwalkers' && priestSupply(current(),seat())===0;
    if (loss || waive || forfeitsPriest) {
      const parts=[];
      if (loss) parts.push('从第二碗永久弃 '+loss+' 枚筹码。');
      if (waive || forfeitsPriest) parts.push('支付 '+row.costText+' 并占用「'+row.label+'」行动格，本次不领取资源。');
      else if (kind!=='burn') parts.push('支付 '+row.costText+' 执行「'+row.label+'」。');
      if (!confirm(parts.join('\n')+'\n确认执行？')) return;
    }
    if (kind==='power') {
      $('waiveReward').checked=false;
      issueMain(waive ? {...row.cmd,take:false} : row.cmd);
    }
    else issue(row.cmd);
  }
  function drawEconomy(s) {
    const nameOf=id=>boardName(s,id);
    const modern=hasEconomy(s), rows=game.economy(s), mine=actionable() && modern, who=game.actor(s);
    const free=mine && !draft && (s.phase==='action'||s.phase==='after');
    const pictures={priest:color(s,who || s.order[0])+'-priest',workers:'worker',coins:'coin-5'};
    show('waiveField',mine && s.phase==='action');
    $('waiveReward').disabled=!!draft;
    if (!running() || who!==seat() || s.phase!=='action' || !modern) $('waiveReward').checked=false;
    const powerSlots=[];
    for(const slotId of ['priest','workers','coins']){
      const cands=rows.filter(o=>o.kind==='power'&&o.cmd.id===slotId);
      if(!cands.length)continue;
      const best=cands.find(o=>o.legal&&!o.cmd.coinPay&&!o.burn)||cands.find(o=>o.legal&&!o.burn)||cands.find(o=>o.legal)||cands[0];
      powerSlots.push(best);
    }
    $('publicPowers').replaceChildren(...powerSlots.map(o=>{
      const btn=make('button','power-slot'), heading=make('strong'), bill=make('small');
      btn.type='button'; btn.dataset.power=o.cmd.id; btn.dataset.usedBy=o.usedBy || '';
      btn.dataset.burn=String(o.burn || 0);mark(btn,'public-'+o.cmd.id,{note:o.detail});
      btn.disabled=!mine || !!draft || !o.legal;
      heading.append(sprite(pictures[o.cmd.id]),document.createTextNode(o.label));
      bill.textContent=o.costText+(o.burn && o.legal ? ' · 弃 '+o.burn+' 枚' : '');
      const status=o.usedBy ? nameOf(o.usedBy)+'已占用'+(who==='yetis'&&mine&&o.legal?' · 可再用':'') : !running() ? '等待开局' : !modern ? '旧版房间' :
        s.phase==='done' ? '已结算' : !mine || s.phase!=='action' ? '空闲' : !o.legal ? o.detail :
        $('waiveReward').checked || (o.cmd.id==='priest' && who!=='riverwalkers' && priestSupply(s,who)===0) ? '仅占位 · 不领取资源' : '可执行';
      btn.append(heading,bill,statusOwner(s,o.usedBy,status));
      btn.onclick=()=>economicChoice('power',o.cmd.id,o);
      return btn;
    }));
    const spatial=hasSpatial(s)?game.spatial(s):[];
    const actionIcon=(symbol)=>{
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
      svg.setAttribute('class','icon spade-icon');svg.setAttribute('aria-hidden','true');use.setAttribute('href','#'+symbol);svg.append(use);return svg;
    };
    for (const row of spatial.filter(r=>r.kind==='power')) {
      const btn=make('button','power-slot'), head=make('strong'), cost=make('small');
      btn.type='button';btn.dataset.spatial=row.id;btn.dataset.power=row.id;btn.dataset.usedBy=row.usedBy || '';
      btn.dataset.burn=String(row.burn || 0);btn.setAttribute('aria-pressed',String(draft?.id===row.id));
      head.append(row.id==='bridge'?sprite(color(s,who || s.order[0])+'-bridge'):actionIcon('spadeIcon'),document.createTextNode(row.label));
      cost.textContent=row.price+' 魔力'+(row.burn && row.legal ? ' · 弃 '+row.burn+' 枚':'');
      const target=mine && row.legal && game.plans(s,row.id).some(p=>p.cmd.take!==false);
      const note=row.usedBy?nameOf(row.usedBy)+'已占用'+(who==='yetis'&&mine&&row.legal?' · 可再用':''):!running()?'等待开局':s.phase==='done'?'已结算':
        !mine || s.phase!=='action'?'空闲':!row.legal?'不可执行':$('waiveReward').checked?'仅占位 · 放弃收益':
        target?'选择目标':row.id==='bridge'?'无可用桥桩':'无可用地块';
      mark(btn,'public-'+row.id,{note:row.detail});btn.disabled=!mine||!row.legal||(!target&&!$('waiveReward').checked);
      btn.append(head,cost,statusOwner(s,row.usedBy,note));btn.onclick=()=>beginDraft(row.id);
      $('publicPowers').append(btn);
    }
    if(s.fleet){
      const slots=[['sea-obtain','公共获船',4],['sea-begin','公共移船',4],['sea-favor','公共恩惠',5]];
      for(const [type,title,base] of slots){
        const row=availableOptions.find(o=>o.cmd.type===type && o.cmd.source==='power'),used=s.usedPower[type];
        const btn=make('button','power-slot'),head=make('strong'),price=window.FrontierFireIceFactions.powerPrice(who,base);
        const waive=$('waiveReward').checked,ready=!!row&&mine&&!draft&&!waive;
        btn.type='button';btn.dataset.power=type;btn.dataset.usedBy=used||'';btn.dataset.burn=String(row?.cmd.burn||0);btn.disabled=!ready;
        head.append(type==='sea-favor'?sprite('favor-water-1'):actionIcon('sailIcon'),document.createTextNode(title));
        const status=used?nameOf(used)+'已占用'+(ready?' · 可再用':''):s.phase==='done'?'已结算':!mine||s.phase!=='action'?'空闲':waive?'请取消只占位':row?'可执行':'不可执行';
        const text=price+' 魔力'+(type==='sea-favor'?' · 1 祭司':'')+(row?.cmd.burn?' · 弃 '+row.cmd.burn+' 枚':'');
        btn.append(head,make('small','',text),statusOwner(s,used,status));mark(btn,'public-'+type,{note:row?.detail});
        btn.onclick=()=>{if(ready && (!row.cmd.burn||confirm(row.detail+'确认执行？')))issueMain(row.cmd);};$('publicPowers').append(btn);
      }
    }
    const eng=spatial.find(r=>['engineer-bridge','architects-bridge','atlanteans-bridge'].includes(r.id));
    const scrollSpade=spatial.find(r=>r.id==='bonus-spade'),hasSpadeScroll=s.bonus?.held[who]==='bonus-spade'||s.bonus?.extraHeld?.[who]==='bonus-spade';
    const factionSpade=spatial.find(r=>r.id==='giants-spades'||r.id==='selkies-spade');
    show('giantField',!!factionSpade && (who==='giants'||who==='selkies') && s.phase==='action' && running());
    if(factionSpade){
      $('giantSpades').textContent=who==='selkies'?'海豹要塞 · 1 铲＋临时 +1 航运':'要塞免费双铲';
      $('giantSpades').disabled=!mine||!factionSpade.legal||!game.plans(s,factionSpade.id).some(o=>o.cmd.take!==false);
      $('giantSpades').title=factionSpade.detail||'';$('giantSpades').onclick=()=>beginDraft(factionSpade.id);
    }
    show('bonusSpadeField',hasSpadeScroll && s.phase==='action' && running());
    $('bonusSpade').disabled=!mine || !scrollSpade?.legal || !game.plans(s,'bonus-spade').some(o=>o.cmd.take!==false);
    $('bonusSpade').onclick=()=>beginDraft('bonus-spade');
    const bonusCult=mine && !draft && s.phase==='action'?availableOptions.filter(o=>o.cmd.type==='bonus-cult'):[];
    show('bonusCultField',bonusCult.length>0);
    if(bonusCult.length){
      const use=bonusCult.find(o=>o.cmd.element===bonusTrack)||bonusCult[0];bonusTrack=use.cmd.element;
      fillSelect('bonusCultTrack',bonusCult.map(o=>o.cmd.element),bonusTrack,null,el=>cultNames[el]+'教');
      mark($('bonusCultTrack'),'cult-track-'+bonusTrack,{cultState:s,cultPlayer:who});
      $('bonusCultApply').title=use.detail;$('bonusCultApply').onclick=()=>issueMain(use.cmd);
    }
    const bridgeField=$('engineerBridgeField'),hasSpecialBridge=!!eng && ['engineers','architects','atlanteans'].includes(who);
    show('engineerBridgeField',hasSpecialBridge && running() && s.phase==='action');
    if(hasSpecialBridge){
      const bMeta=who==='architects'?['建筑师专属',' 祭司架桥','1 祭司 · 不占公共格']:who==='atlanteans'?['亚特兰蒂斯专属',' 工人架桥','2 工人 · 不占公共格']:['工程师专属',' 工人架桥','2 工人 · 不占公共格'];
      bridgeField.firstElementChild.textContent=bMeta[0];
      $('engineerBridge').replaceChildren(sprite(color(s,who)+'-bridge'),document.createTextNode(bMeta[1]));
      bridgeField.lastElementChild.textContent=bMeta[2];
      $('engineerBridge').disabled=!mine || !eng.legal;
      $('engineerBridge').title=eng.detail || '';
      $('engineerBridge').setAttribute('aria-pressed',String(draft?.id===eng.id));
      $('engineerBridge').onclick=()=>beginDraft(eng.id);
    }
    const tracks=mine && !draft && s.phase==='action' ? availableOptions.filter(o=>o.cmd.type==='favor-action') : [];
    show('favorActionField',tracks.length>0);
    if(tracks.length) {
      const track=tracks.find(o=>o.cmd.id===favorTrack)||tracks[0];
      favorTrack=track.cmd.id;
      fillSelect('favorActionTrack',tracks.map(o=>o.cmd.id),favorTrack,null,id=>cultNames[id]+'教');
      mark($('favorActionTrack'),'cult-track-'+favorTrack,{cultState:s,cultPlayer:who});
      $('favorActionDetail').textContent=track.detail;
      $('favorActionApply').onclick=()=>issueMain(track.cmd);
    }
    const exKey=o=>o.cmd.id||o.cmd.type;
    const convert=rows.filter(o=>o.kind==='convert'), option=convert.find(o=>exKey(o)===selectedExchange)||convert[0];
    const select=$('convertChoice');
    if (select.dataset.keys!==convert.map(exKey).join(',')) {
      select.dataset.keys=convert.map(exKey).join(',');
      select.replaceChildren(...convert.map(o=>opt(exKey(o),o.label)));
    }
    if (option) select.value=selectedExchange=exKey(option);
    select.disabled=!free; $('convertApply').disabled=!free || !option?.legal;
    const detail=$('convertDetail');
    detail.dataset.burn=String(option?.legal ? option.burn : 0);
    detail.textContent=!modern ? '旧版房间不支持资源行动。' : !running() ? '等待开局。' : s.phase==='done' ? '本局已结算。' : !free ?
      (draft ? '取消当前计划后可兑换。' : s.phase==='offer' ? '吸魔回应时不可兑换。' : '仅在本席行动时可兑换。') : option?.detail || '';
    const burn=rows.find(o=>o.kind==='burn');
    $('burnPower').disabled=!free || !burn?.legal;
    $('burnNote').textContent=free && burn ? burn.detail : '从第二碗永久弃 1 枚，另移 1 枚至第三碗。';
    drawCult(s);
  }

  function drawCult(s) {
    const nameOf=id=>boardName(s,id);
    const modern=hasCultOrders(s);
    show('cultSection',modern);
    if(!modern)return;
    const ready=actionable() && !draft && s.phase==='action', me=seat();
    const choices=ready?game.cultOptions(s):[];
    const find=(id,slot)=>choices.find(o=>o.cmd.id===id && o.cmd.slot===slot);
    const choice=priestChoice && find(priestChoice.id,priestChoice.slot);
    if(!choice)priestChoice=null;
    const board=$('cultBoard'), columns=make('div','cult-columns'), legend=make('div','cult-legend');
    const elements=Object.keys(cultNames);
    function token(who,i,css){
      const node=make('span',css),tone=color(s,who);
      node.dataset.cultSeat=who;node.dataset.number=i+1;node.dataset.tone=tone;
      node.append(sprite('disc-'+tone),make('b','',String(i+1)));
      return node;
    }
    legend.setAttribute('role','group');legend.setAttribute('aria-label','棋子与派系');
    s.order.forEach((who,i)=>{
      const entry=playerLabel(s,who,make('span','cult-legend-seat'));entry.dataset.cultSeat=who;
      entry.append(token(who,i,'cult-token'),make('span','cult-legend-name',nameOf(who)));legend.append(entry);
    });
    columns.append(...Object.entries(cultNames).map(([id,name])=>{
      const row=make('div','cult-order'), head=make('div','cult-order-head'),ladder=make('ol','cult-ladder');
      row.dataset.order=id;
      const trackTerm='cult-track-'+id, ctx={cultState:s,cultPlayer:s.active||me};
      head.append(mark(make('strong','cult-order-name',name+'教'),trackTerm,ctx));
      ladder.reversed=true;ladder.start=10;ladder.setAttribute('aria-label',name+'教轨道');
      for(let step=10;step>=0;step--){
        const cell=make('li','cult-level'),band=make('div','cult-level-head'),marks=make('div','cult-marks');
        const gain=window.FrontierCultHelp.chargeAt(step),members=s.order.filter(who=>s.players[who].cult[id]===step);
        cell.dataset.step=step;cell.value=step;
        cell.tabIndex=step===(s.players[ctx.cultPlayer]?.cult?.[id]??0)?0:-1;
        cell.setAttribute('aria-label',[name+'教第 '+step+' 格',step===10?'轨顶':null,gain?'充 '+gain+' 魔力':null,
          members.length?members.map(nameOf).join('、'):'空格'].filter(Boolean).join(' · '));
        mark(cell,trackTerm,{...ctx,cultStep:step,note:members.length?'本格：'+members.map(nameOf).join('、')+'。':''});
        band.append(make('span','cult-level-number',String(step)));
        if(step===10){
          cell.dataset.crown='true';
          if(hasTowns(s))band.append(make('span','cult-key','钥'));
        }
        if(gain){
          cell.dataset.charge=gain;
          const reward=make('span','cult-charge');reward.append(sprite('power'),document.createTextNode('+'+gain));band.append(reward);
        }
        if(choice?.cmd.id===id&&choice.to===step)cell.dataset.preview='true';
        for(const who of members){
          const i=s.order.indexOf(who),marker=token(who,i,'cult-marker cult-token');
          marker.setAttribute('role','img');
          marker.setAttribute('aria-label',nameOf(who)+' · '+name+'教 '+step+' 格'+(step===10?' · 已登顶':''));
          marker.tabIndex=-1;mark(marker,trackTerm,{cultState:s,cultPlayer:who,cultStep:step});
          if(step===10)marker.dataset.summit=who;
          marks.append(marker);
        }
        cell.append(band,marks);ladder.append(cell);
      }
      // Each column has a single tab stop among its levels; arrow keys inspect without moving pieces.
      ladder.onkeydown=e=>{
        const cell=e.target.closest('[data-step]');if(!cell||e.altKey||e.ctrlKey||e.metaKey)return;
        const n=Number(cell.dataset.step),k=elements.indexOf(id);
        let next=n,element=id;
        if(e.key==='ArrowUp')next=Math.min(10,n+1);
        else if(e.key==='ArrowDown')next=Math.max(0,n-1);
        else if(e.key==='Home')next=10;
        else if(e.key==='End')next=0;
        else if(e.key==='ArrowLeft')element=elements[Math.max(0,k-1)];
        else if(e.key==='ArrowRight')element=elements[Math.min(elements.length-1,k+1)];
        else return;
        e.preventDefault();
        const target=columns.querySelector('[data-order="'+element+'"] [data-step="'+next+'"]');
        target.closest('ol').querySelector('[tabindex="0"]').tabIndex=-1;target.tabIndex=0;target.focus();
      };
      const slots=make('div','cult-slots');
      for(const index of [0,1,2,3,'return']){
        const returned=index==='return', owner=returned?null:s.cultOrders[id][index], n=returned?1:index===0?3:2;
        const option=find(id,index), on=!!option && option===choice;
        const btn=make('button','cult-slot'), strong=make('strong','','+'+n);
        btn.type='button';btn.dataset.slot=index;btn.dataset.owner=owner||'';
        btn.disabled=!option;
        btn.setAttribute('aria-pressed',String(on));
        const mode=returned?'归还供应':owner?nameOf(owner)+'已常驻':'空席';
        btn.setAttribute('aria-label',name+'教 · '+(returned?'退回祭司':'第 '+(index+1)+' 常驻席')+' · 增加 '+n+' 格 · '+mode);
        mark(btn,trackTerm,{...ctx,cultSlot:n,cultSlotOwner:owner});
        if(owner)strong.prepend(sprite(color(s,owner)+'-priest'));
        const occupant=make('span','slot-occ',returned?'归还':owner?nameOf(owner):'空席');
        if(owner){playerLabel(s,owner,occupant);occupant.removeAttribute('tabindex');}
        btn.append(strong,occupant);
        btn.onclick=()=>{
          selected=null;choiceIndex=0;priestChoice=option.cmd;drawTurn();drawCult(current());
          $('cultBoard').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
        };
        slots.append(btn);
      }
      row.append(head,ladder,slots);return row;
    }));
    board.replaceChildren(legend,columns);
    const quote=$('cultQuote');
    quote.textContent=choice?choice.detail:!running()?'等待开局。':s.phase==='done'?'本局已结算。':!ready ?
      (draft?'河岸行动规划中。':s.phase==='action'?'等待'+nameOf(game.actor(s))+'行动。':'仅在主要行动时派遣祭司。') :
      !s.players[me].priests?'手中没有祭司。':!choices.length?'没有可派遣的位置。':'派遣 1 名手中祭司。';
    show('cultFoot',!!choice);
    show('cultConfirm',!!choice);
    if(choice){
      $('cultAfter').checked=$('afterChoice').checked;
      $('cultApply').onclick=()=>issueMain(choice.cmd);
    }
  }

  function drawPlayers(s) {
    const nameOf=id=>boardName(s,id);
    const who = running() ? game.actor(s) : null;
    $('players').replaceChildren(...s.order.map(id => {
      const p = s.players[id], meta = faction(id), card = make('article','faction-card ' + id);
      card.dataset.faction = id;
      card.dataset.turnState = !running() || s.phase === 'done' ? 'idle' :
        s.phase === 'offer' && who === id ? 'responding' :
        p.passed ? 'passed' :
        (who === id || s.active === id) ? 'acting' : 'idle';
      const header = make('div','faction-head'), identity = make('div','identity');
      const tone=color(s,id);
      card.dataset.tone=tone;
      if(s.solo?.bot===id){
        identity.append(sprite(tone+'-stronghold','faction-portrait'),playerLabel(s,id,make('h4','faction-name',nameOf(id))));
        header.append(identity,make('small','seat-label','单人盒 · '+soloNames[s.solo.level]));
        const info=s.solo,score=make('p','fleet-status','得分 '+p.vp+' · 余牌 '+Math.max(0,info.deck.length-info.cursor)+' 张');
        card.dataset.automa=automaId(s);
        card.append(header,score,make('p','income-row','行动牌 '+(info.action??'待翻')+' · 辅助牌 '+(info.support??'待翻')),
          make('p','income-row','标记建筑：'+(info.marked.join('、')||'无')));
        if(info.full){
          const catalog=window.FrontierSolo?.factions?.[card.dataset.automa];
          if(catalog?.summary){
            const details=make('details','fi-ability');details.append(make('summary','','Automa 派系能力'),make('p','',catalog.summary));card.append(details);
          }
          if(info.youth)card.append(make('p','income-row','幼生地形：'+terrain[info.youth]+' · 工人方块 '+(info.cubes?.length||0)));
          if(info.blighted||info.fallow)card.append(make('p','income-row',[info.blighted?'荒芜地形：'+terrain[info.blighted]:null,info.fallow?'休耕地形：'+terrain[info.fallow]:null].filter(Boolean).join(' · ')));
          for(const goal of info.goals||[]){
            const label=window.FrontierSolo?.goalNames?.[goal]||('目标 '+goal);
            const done=!!info.achieved?.includes(goal),row=make('p','income-row',(done?'已达成：':'目标：')+label);
            row.dataset.automaGoal=goal;row.dataset.complete=done;card.append(row);
          }
          if(s.fleet)card.append(mark(make('p','fleet-status','贸易标记 '+(s.fleet.markers[id]?.length||0)),'term-marker'));
        }
        return card;
      }
      identity.append(portrait(id,s,'faction-portrait'),playerLabel(s,id,make('h4','faction-name',meta.name)));
      const controlled = mode === 'lan' ? modeNames[snap?.seats.find(s => (snap.lineup?.[s.id]||s.id)===id)?.mode] : localHumans.includes(id) ? (localHumans.length===1?'本地':'本地真人 '+(localHumans.indexOf(id)+1)) : modeNames['ai.'+botLevels[id]];
      const tag = [controlled,id === seat() && mode === 'lan' ? '本席' : '',p.passed ? '已让过' : who === id ? '行动中' : ''].filter(Boolean).join(' · ');
      const badge=make('small','seat-label',tag);
      if(mode==='local' && isLevel(botLevels[id]) && s.order.length>2){
        const sel=make('select','seat-level');sel.dataset.liveLevel=id;sel.setAttribute('aria-label',nameOf(id)+'电脑难度');
        sel.append(...levels.map(level=>opt(level,modeNames['ai.'+level])));sel.value=botLevels[id];
        sel.onchange=()=>{if(!isLevel(sel.value))return;botLevels[id]=sel.value;saveLocal();render();scheduleBot();};
        badge.replaceChildren(sel,document.createTextNode(p.passed?' · 已让过':who===id?' · 行动中':''));
      }
      header.append(identity,badge);
      const resources = make('div','resources');
      for (const [key,label,asset] of [
        ['coins','币','coin-1'],['workers','工','worker'],['priests','祭司',tone+'-priest'],['vp','分','disc-'+tone]
      ]) {
        const row = make('span','resource');
        row.dataset.resource = key;
        row.append(sprite(asset),make('span','',label),make('b','',p[key]));
        resources.append(row);
      }
      const bowls = make('div','bowls');
      const bowlHead = mark(make('span','bowls-label','魔力碗'),'term-bowls');
      const bowlCycle = make('div','bowl-cycle');
      const makeFlowArrow = () => {
        const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
        svg.setAttribute('viewBox','0 0 18 14');svg.setAttribute('class','bowl-flow-arrow');svg.setAttribute('aria-hidden','true');
        path.setAttribute('d','M2 7h12m-4-4 4 4-4 4');svg.append(path);return svg;
      };
      p.bowls.forEach((n,i) => {
        if (i > 0) bowlCycle.append(makeFlowArrow());
        const b = make('span','bowl-well');
        b.dataset.bowl = i + 1;
        if (n === 0) b.dataset.empty = 'true';
        if (i === 2 && n > 0) b.dataset.ready = 'true';
        b.title = '第' + (i + 1) + '碗';
        const gems = make('span','bowl-gems');
        gems.setAttribute('aria-hidden','true');
        for (let gIdx = 0; gIdx < Math.min(12, n); gIdx++) gems.append(make('i','bowl-gem'));
        b.append(sprite('bowl-' + (i + 1)), make('b','bowl-count',['Ⅰ','Ⅱ','Ⅲ'][i] + ' · ' + n), gems);
        bowlCycle.append(b);
      });
      bowls.append(bowlHead, bowlCycle);
      card.append(header,resources,bowls);
      if(s.fleet){
        const land=landTrader(id),pieces=s.fleet.ships[id].filter(Boolean),dock=s.fleet.docks[id],trade=s.fleet.markers[id];
        const yard=s.board.find(h=>h.owner===id&&h.building==='shipyard'),kind=land?'市场':'船厂';
        const row=make('p','fleet-status',(land?'仓库 ':'码头 ')+(dock||'待放置')+' · '+kind+' '+(yard?.id||'未建')+' · '+(land?'商人 ':'船 ')+pieces.length+'/3 · ');
        row.append(mark(make('span','term-word','贸易标记'),'term-marker'),' '+trade.length+'/15');
        row.dataset.fleet=id;row.title=[...pieces,...trade].join(' · ');terms.annotate(row);card.append(row);
      }
      if(!game.classicSeats.includes(id)){
        const ability=make('details','fi-ability'),text=make('p','',factionInfo('faction-'+id,liveContext(s,id)).effect);
        terms.annotate(text);ability.append(make('summary','','派系能力'),text);card.append(ability);
      }
      if(p.startingTerrain){
        const text=['起始：'+terrain[p.startingTerrain]];
        if(id==='shapeshifters')text.push('家园：'+terrain[p.currentTerrain||p.startingTerrain]);
        if(id==='riverwalkers'&&p.unlocked)text.push('已解锁：'+p.unlocked.map(k=>terrain[k]).join('、'));
        card.append(make('p','stronghold-status',text.join(' · ')));
      }
      if(id==='cultists')card.append(make('p','stronghold-status','邻居吸魔：任一接受时推进一格宗教；可吸魔但全放弃时充 1 魔力。'));
      if(id==='halflings')card.append(make('p','stronghold-status','每使用一铲得 1 分。'));
      if(id==='darklings')card.append(make('p','stronghold-status','付费改地每步用 1 祭司，得 2 分；免费铲无此得分。'));
      if(id==='giants')card.append(make('p','stronghold-status','改造任何非家园地形均须双铲，直接改为荒原。'));
      if(id==='alchemists')card.append(make('p','stronghold-status','自由兑换：1 分换 1 币，2 币换 1 分；终局每 2 币得 1 分。'));
      if(id==='mermaids')card.append(make('p','stronghold-status','航运最高 5 级；宣告河镇时可跨一格河连接建筑。'));
      if(s.landscapes && game.landscapes?.[id]){
        const lMeta=game.landscapes[id],lHex=s.board.find(h=>h.owner===id && h.building==='landscape');
        const lRow=make('p','stronghold-status');
        lRow.dataset.landscape=lHex?lHex.id:'unplaced';
        const lTag=mark(make('span','term-word',lMeta.name),'landscape-'+id);
        lRow.append(document.createTextNode('特殊地形：'),lTag,document.createTextNode(lHex?' · 已铺 '+lHex.id:' · 待铺（'+lMeta.prereqText+'）'));
        card.append(lRow);
      }
      if(id==='atlanteans' && p.atlanteansMilestones){
        const m=p.atlanteansMilestones;
        card.append(make('p','stronghold-status','要塞城镇里程碑：7魔力'+(m.m7?'✓':'')+' · 10魔力'+(m.m10?'✓':'')+' · 16魔力'+(m.m16?'✓':'')));
      }
      if(id==='chash-dallah')card.append(make('p','stronghold-status','专属收入轨：第 '+(p.chashTrack||0)+' / 4 格'));
      if(id==='djinn')card.append(make('p','stronghold-status','神灯剩余：'+(p.lamps??0)+' / 3 盏'));
      if(id==='goblins')card.append(make('p','stronghold-status','宝藏持有：'+(p.treasures??0)+' 枚'));
      if(id==='treasurers' && p.treasury){
        const tr=p.treasury,tRow=make('p','stronghold-status','金库封存：'+tr.coins+' 币 · '+tr.workers+' 工 · '+tr.priests+' 祭司');
        tRow.dataset.treasury='true';card.append(tRow);
      }
      if(id==='children-of-the-wyrm' && s.wyrmTokens?.length){
        card.append(make('p','stronghold-status','水上魔力筹码：'+s.wyrmTokens.join('、')));
      }
      if(id==='firewalkers'){
        const pyRow=make('p','stronghold-status','火标位置：'+(p.pyro??0)+' 分 · 可扣余量 '+Math.max(0,p.vp-(p.pyro??0))+' 分');
        pyRow.dataset.pyro=String(p.pyro??0);card.append(pyRow);
      }
      if(id==='geologists'){
        const buildable=window.FrontierFanFi?.geologistsBuildable(p)||[];
        const rkRow=make('p','stronghold-status','圆环：'+(terrain[p.ringTerrain]||'待选')+' · 辉石('+(p.rocks?.length||0)+'/7)：'+(p.rocks?.length?p.rocks.map(k=>terrain[k]).join('、'):'无')+' · 可建：'+(buildable.map(k=>terrain[k]).join('、')||'无'));
        rkRow.dataset.rocks='true';card.append(rkRow);
      }
      if(id==='changelings' && p.changelingTerrains && p.changelingSupply){
        const ct=p.changelingTerrains,sup=p.changelingSupply;
        const nextDw=sup.dwellings.find(Boolean),nextTp=sup.tradingPosts.find(Boolean),nextTe=sup.temples.find(Boolean);
        const chRow=make('p','stronghold-status','三色：A '+(terrain[ct.A]||'待选')+' · B '+(terrain[ct.B]||'待选')+' · C '+(terrain[ct.C]||'待选')+' ｜ 待取：宅 '+(nextDw||'无')+(sup.slot9?'(9格'+sup.slot9+')':'(9格已建)')+' · 站 '+(nextTp||'无')+' · 庙 '+(nextTe||'无'));
        chRow.dataset.changelingSupply='true';card.append(chRow);
      }
      if(id==='kingdom-of-ember'){
        const stacked=Object.entries(s.emberStacks||{}).filter(([c,v])=>v>1&&s.board.some(h=>h.id===c&&h.owner==='kingdom-of-ember')).map(([c,v])=>c+'×'+v);
        const emRow=make('p','stronghold-status','叠层火山：'+(stacked.length?stacked.join('、'):'暂无（升级建筑或获铲可叠片）'));
        emRow.dataset.emberStatus='true';card.append(emRow);
      }
      if(s.bonus?.held[id]){
        const key=s.bonus.held[id], info=cardInfo(key),held=make('p','held-scroll');
        held.dataset.held=key;mark(held,key);
        const state=key==='bonus-spade'||key==='bonus-cult'?(s.bonus.used[id]?' · 本轮已用':' · 本轮可用'):'';
        held.append(sprite(key),make('strong','',info.name+state));card.append(held);
      }
      if(s.bonus?.extraHeld?.[id]){
        const key=s.bonus.extraHeld[id], info=cardInfo(key),held=make('p','held-scroll');
        held.dataset.extraHeld=key;mark(held,key);
        const state=key==='bonus-spade'||key==='bonus-cult'?(s.bonus.extraUsed?.[id]?' · 本轮已用':' · 本轮可用'):'';
        held.append(sprite(key),make('strong','',info.name+state));card.append(held);
      }
      if(s.sanctuariesEnabled){
        const own=s.board.filter(h=>h.owner===id);
        const maxDw=id==='changelings'?9:8;
        const dwellings=Math.max(0,maxDw-own.filter(h=>h.building==='dwelling').length);
        const posts=Math.max(0,4-own.filter(h=>h.building==='trading-post').length);
        const temples=3-own.filter(h=>h.building==='temple').length;
        const sanctuary=own.some(h=>h.building==='sanctuary')?0:1;
        const supply=make('div','piece-supply');supply.append(make('span','supply-title','供应'));
        supply.setAttribute('aria-label',meta.name+'建筑供应');
        const pieces=[['dwelling','住宅',dwellings,maxDw],['trading-post','贸易站',posts,4],['temple','神庙',temples,3],['sanctuary','圣所',sanctuary,1]];
        const fortified=s.strongholdsEnabled && (s.fullStrongholds||id==='witches'||id==='engineers');
        const fort=fortified && own.some(h=>h.building==='stronghold');
        if(fortified)pieces.push(['stronghold','要塞',fort?0:1,1]);
        for(const [piece,label,left,total] of pieces){
          const item=make('span');item.setAttribute('data-'+piece+'-stock',left);
          mark(item,'term-'+piece,{note:(piece==='stronghold'?strongholdText(s,id):'')+label+'供应：剩 '+left+' 座，共 '+total+' 座。'});
          item.append(sprite(tone+'-'+piece),document.createTextNode(label+' '+left+'/'+total));supply.append(item);
        }
        card.append(supply);
        if(fort && id==='witches'){
          const flight=make('p','stronghold-status','女巫飞行 · '+(p.flightUsed?'本轮已用':p.passed?'已让过':'本轮可用'));
          flight.dataset.flight=p.flightUsed?'used':p.passed?'passed':'ready';card.append(flight);
        }else if(fort && id==='engineers'){
          const points=game.bridgePassPoints(s,id);
          const bridges=make('p','stronghold-status','要塞计分桥 '+points/3+' 座 · 让过 '+points+' 分');
          bridges.dataset.bridgeVp=points;card.append(bridges);
        }else if(fort && s.fullStrongholds && abilityNames[id]){
          const note=id==='wasteland' && s.doubleRemaining?'剩 '+s.doubleRemaining+' 个主要行动':p.strongholdUsed?'本轮已用':p.passed?'已让过':'本轮可用';
          const ability=make('p','stronghold-status',abilityNames[id]+' · '+note);
          ability.dataset.fortAbility=id;card.append(ability);
        }
      }
      const range=game.rangeInfo?.(s,id),shipping=hasShipping(s,id);
      if(shipping || range){
        const merchants=!!s.fleet&&landTrader(id),passage=s.bonus?.held[id]==='bonus-passage'||s.bonus?.extraHeld?.[id]==='bonus-passage';
        const level=make('p','shipping-level',merchants?'永久范围标记 · 第 '+s.fleet.ranges[id]+'/4 档':shipping?'航运 '+p.shipping+' 级'+(id==='snow-shamans'?'（让过免费升）':'')+(passage?(p.passed?' · 次轮奖励卷临时 +1':' · 奖励卷临时 +1'):''):'无航运');
        if(merchants)level.dataset.rangeLevel=s.fleet.ranges[id];else if(shipping)level.dataset.shipping=p.shipping;
        if(hasDigRate(s,id)){
          const unit=id==='enlightened'?'魔力':'工人';
          const rate=make('span','','每铲 '+p.digRate+' '+unit+(id==='fakirs'?'（最低 2 工人）':''));rate.dataset.digRate=p.digRate;
          level.append(' · ',rate);
        }
        terms.annotate(level);card.append(level);
        if(range){
          const tunnel=range.kind==='tunnel',name=tunnel?'隧道':'飞毯',cost=tunnel?range.actionCost.workers+' 工人':range.actionCost.priests+' 祭司';
          const fleet=window.FrontierMerchantsFleet;
          const reach=merchants?'商队 '+fleet.mobility(s,id)+' 步 · '+name+'距离 '+fleet.range(s,id)+' 格':name+' · 最远越过 '+(range.maxHexDistance-1)+' 格';
          const row=make('p','stronghold-status',reach+' · '+cost+' · +'+range.actionVp+' 分');
          row.dataset.range=range.kind;row.title='仅在需要跨格时支付；隔格建筑不视为相邻。';card.append(row);
          if(merchants&&passage){
            const note=p.passed?'让过取得的临时卷 · 次轮行动生效':'临时卷生效 · 商队 '+fleet.mobility(s,id,true)+' 步 · '+name+'距离 '+fleet.range(s,id,true)+' 格';
            card.append(make('p','stronghold-status',note));
          }
        }
      }
      if(hasCultOrders(s)){
        const pool=priestSupply(s,id);
        const locked=id==='riverwalkers'&&p.unlocked?7-p.unlocked.length:0;
        const vaulted=p.treasury?.priests||0;
        card.append(make('p','priest-stock','祭司：手中 '+p.priests+' · 供应 '+pool+' · 常驻 '+(7-pool-p.priests-locked-vaulted)+(locked?' · 地形盘 '+locked:'')+(vaulted?' · 金库 '+vaulted:'')));
      }
      if (p.cult && Array.isArray(p.favors)) {
        const tracks=make('div','cult-tracks'); tracks.setAttribute('aria-label','宗教轨道');
        for(const [key,label] of Object.entries(cultNames)) {
          const track=make('span','cult-step');track.dataset.cult=key;mark(track,'cult-track-'+key,{cultState:s,cultPlayer:id});
          track.append(document.createTextNode(label),make('b','',p.cult[key]));tracks.append(track);
        }
        card.append(tracks);
        if(p.favors.length){
          const holdings=make('div','favor-holdings');holdings.append(make('span','','恩惠'));
          for(const key of p.favors) {
            const info=game.favors[key], item=make('span','favor-owned');item.dataset.favor=key;
            mark(item,key);item.append(sprite(key),document.createTextNode(info.name));holdings.append(item);
          }
          card.append(holdings);
        }
      }
      if(hasTowns(s)){
        const towns=s.towns.filter(t=>t.owner===id), keys=p.keys||0;
        const free=game.keysLeft(s,id);
        const ledger=make('div','town-ledger'), summary=make('p','','城镇 '+towns.length+' · 可用城钥 '+free+' / '+keys);
        summary.dataset.keysFree=String(free);terms.annotate(summary);ledger.append(summary);
        for(const t of towns){
          const tile=game.townTiles[t.tile], row=make('div','town-owned');
          row.dataset.townTile=t.tile||'pending';mark(row,t.tile||'term-town');
          if(tile)row.append(sprite(t.tile));
          row.append(make('strong','',tile?.name||'待领城镇板块'),make('span','',t.cells.join(' · ')+(t.anchorCell?'（锚于 '+t.anchorCell+'）':'')));
          ledger.append(row);
        }
        card.append(ledger);
      }
      if (s.round < (six(s)?6:2) && s.phase !== 'done') {
        const income = game.income(s,id);
        const power=Math.min(2*p.bowls[0]+p.bowls[1],income.power);
        const extraVp=id==='firewalkers'&&s.board.filter(h=>h.owner==='firewalkers'&&h.building==='temple').length>=2?2:0;
        card.append(make('p','income-row','下轮收入：'+income.coins+' 币、'+income.workers+' 工、'+income.priests+' 祭司、'+power+' 魔力'+(extraVp?'、+'+extraVp+' 分':'')+
          (s.fleet&&Number.isInteger(income.ships)?'、'+income.ships+(landTrader(id)?' 名商人':' 艘船'):'')));
      }
      return card;
    }));
  }
  let lastSheetWide=null;
  function syncSheetResponsive(){
    const wide=window.innerWidth>=960;
    if(wide===lastSheetWide)return;
    lastSheetWide=wide;
    for(const id of ['roundSheet','bonusSheet','favorMarket','townSupply']){
      const el=$(id);if(el)el.open=wide;
    }
  }
  function drawTownSupply(s){
    const modern=hasTowns(s),pickable=modern && actionable() && ['town','setup-town'].includes(s.phase);
    show('townSupply',modern);show('townLegend',modern && s.towns.length>0);
    if(!modern)return;
    let left=0;
    $('townStock').replaceChildren(...game.townStock(s,seat()||s.active||s.order[0]).map(({id,left:n})=>{
      const tile=game.townTiles[id],row=make('li'), info=make('div');
      left+=n;row.dataset.tile=id;row.dataset.left=String(n);mark(row,id);
      if(pickable && n>0){
        row.classList.add('market-pickable');
        if(townChoice===id)row.classList.add('market-picked');
        row.onclick=()=>{townChoice=id;townSummit='';drawTurn();drawMarket(current());};
      }
      info.append(make('strong','',tile.name+' ×'+n),make('small','',tile.description));
      row.append(sprite(id),info);return row;
    }));
    $('townTotal').textContent='剩余 '+left+' 枚';
  }
  function drawFavorMarket(s){
    const box=$('favorMarket'),list=$('favorMarketList');
    if(!box||!list)return;
    const modern=!!game.favors && s.order.some(id=>Array.isArray(s.players[id]?.favors));
    show('favorMarket',modern);
    if(!modern)return;
    const me=seat()||s.active||s.order[0],owned=new Set(s.players[me]?.favors||[]);
    const pickable=actionable() && !!s.pendingFavor?.remaining && ['favor','town'].includes(s.phase);
    const ids=Object.getOwnPropertyNames(game.favors).filter(id=>s.fleet||!id.startsWith('ms-'));
    let totalLeft=0;
    list.replaceChildren(...ids.map(id=>{
      const f=game.favors[id],n=favorLeft(s,id),row=make('li'),info=make('div');
      totalLeft+=n;row.dataset.favorTile=id;row.dataset.left=String(n);mark(row,id,{hasTowns:hasTowns(s)});
      if(pickable && n>0 && !owned.has(id)){
        row.classList.add('market-pickable');
        if(favorChoice===id)row.classList.add('market-picked');
        row.onclick=()=>{favorChoice=id;drawTurn();drawMarket(current());};
      }
      const badge=owned.has(id)?' · 本席已持':'';
      info.append(make('strong','',cultNames[f.element]+' +'+f.steps+' · '+f.name+' ×'+n+badge),make('small','',favorText(s,id)));
      row.append(sprite(id),info);return row;
    }));
    if($('favorMarketTotal'))$('favorMarketTotal').textContent='剩余 '+totalLeft+' 块';
  }
  function drawMarket(s){
    drawTownSupply(s);
    drawFavorMarket(s);
    if(s.bonus && $('bonusSheetList')){
      const canPick=actionable() && !$('bonusField').hidden;
      const curBase=(scrollChoice||'').split('@')[0];
      const curTrack=(scrollChoice||'').includes('@')?'@'+(scrollChoice||'').split('@')[1]:'';
      let freeCount=0;
      for(const li of $('bonusSheetList').children){
        const id=li.dataset.bonus;
        const owner=s.order.find(who=>s.bonus.held[who]===id||s.bonus.extraHeld?.[who]===id);
        if(!owner)freeCount++;
        li.classList.toggle('market-pickable',!!(canPick && !owner));
        li.classList.toggle('market-picked',!!(canPick && !owner && (curBase===id || curBase.split('+').includes(id))));
        if(canPick && !owner){
          li.onclick=()=>{
            const opts=[...$('bonusPick').options].map(o=>o.value).filter(Boolean);
            const exact=opts.find(v=>v===id+curTrack)||opts.find(v=>v.split('@')[0]===id)||opts.find(v=>v.split('@')[0].split('+').includes(id));
            if(exact){scrollChoice=exact;drawTurn();drawMarket(current());}
          };
        }else li.onclick=null;
      }
      if($('bonusTotal'))$('bonusTotal').textContent='可用 '+freeCount+' 张';
    }
    const anyMarket=['bonusSheet','favorMarket','townSupply'].some(id=>$(id)&&!$(id).hidden);
    if($('tileMarket'))show('tileMarket',anyMarket);
    syncSheetResponsive();
  }
  function setMapZoom(index) {
    if(index<0 || index>=mapScales.length)return;
    const view=$('mapWindow'), fractionX=(view.scrollLeft+view.clientWidth/2)/(view.scrollWidth||1),
      fractionY=(view.scrollTop+view.clientHeight/2)/(view.scrollHeight||1);
    zoomIndex=index;view.style.setProperty('--map-scale',mapScales[index]*100+'%');
    view.classList.toggle('zoomed',index>0);view.tabIndex=index>0?0:-1;
    view.scrollLeft=index?fractionX*view.scrollWidth-view.clientWidth/2:0;
    view.scrollTop=index?fractionY*view.scrollHeight-view.clientHeight/2:0;
    $('zoomLevel').value=mapScales[index]*100+'%';$('zoomOut').disabled=$('mapFit').disabled=!index;
    $('zoomIn').disabled=index===mapScales.length-1;
  }
  const wheelCycle=['forest','mountains','wasteland','desert','plains','swamp','lakes'];
  const terrainPaint={forest:'#3b7954',mountains:'#737779',wasteland:'#b74a40',desert:'#d0a733',plains:'#916644',swamp:'#493f50',lakes:'#4e79af',ice:'#8bc3d1',volcano:'#b84f34',river:'#3b7a8c'};
  const pipPaint={green:'#3b7954',gray:'#737779',red:'#b74a40',yellow:'#d0a733',black:'#493f50',blue:'#4e79af',brown:'#916644',orange:'#df773b',white:'#dcebed'};
  function spadeCostTag(s,who,land){
    if(!who||!s.players[who]||s.solo?.bot===who||land==='river')return '';
    const p=s.players[who],f=faction(who),base=f?.terrain;
    if(who==='riverwalkers'){
      if(!wheelCycle.includes(land))return '';
      return p.unlocked?.includes(land)?(land===p.startingTerrain?'起色':'已开'):'待开';
    }
    if(who==='geologists'){
      if(!wheelCycle.includes(land))return '';
      if(p.rocks?.includes(land))return '辉石';
      if(window.FrontierFanFi?.geologistsBuildable(p).includes(land))return '可建';
      return '';
    }
    if(who==='changelings' && p.changelingTerrains){
      if(land===p.changelingTerrains.A)return 'A家园';
      if(land===p.changelingTerrains.B)return 'B色';
      if(land===p.changelingTerrains.C)return 'C色';
    }
    if(base==='volcano'){
      if(land==='volcano')return '家园';
      if(!wheelCycle.includes(land))return '';
      return who==='acolytes'?'祭礼':who==='firewalkers'?'扣分':who==='kingdom-of-ember'?'熔岩流':'弃码';
    }
    if(base==='ice'){
      if(land==='ice')return '家园';
      if(!wheelCycle.includes(land)||!p.startingTerrain)return '';
      if(land===p.startingTerrain)return '1铲';
      const d=Math.abs(wheelCycle.indexOf(land)-wheelCycle.indexOf(p.startingTerrain));
      return Math.min(d,7-d)+'铲';
    }
    const home=p.currentTerrain||p.startingTerrain||base;
    if(!wheelCycle.includes(home)||!wheelCycle.includes(land))return '';
    if(land===home)return '家园';
    if(who==='giants')return '2铲';
    const d=Math.abs(wheelCycle.indexOf(land)-wheelCycle.indexOf(home));
    return Math.min(d,7-d)+'铲';
  }
  function inspectHex(cellId){
    const out=$('hexHoverInfo');if(!out)return;
    if(!cellId){out.textContent='';return;}
    const s=current(),hex=s.board.find(h=>h.id===cellId);
    if(!hex){out.textContent='';return;}
    const nameOf=id=>boardName(s,id),me=seat()||game.actor(s)||s.order[0];
    const parts=[hex.id+' · '+(terrain[hex.terrain]||hex.terrain)];
    const tag=!hex.owner?spadeCostTag(s,me,hex.terrain):'';
    if(tag)parts.push(nameOf(me)+'：'+tag);
    if(hex.owner&&hex.building){
      const bName=hex.building==='landscape'?(game.landscapes?.[hex.owner]?.name||'特殊地形'):{dwelling:'住宅','trading-post':'贸易站',temple:'神庙',sanctuary:'圣所',stronghold:'要塞',shipyard:landTrader(hex.owner)?'市场':'船厂'}[hex.building]||hex.building;
      parts.push(nameOf(hex.owner)+bName);
    }
    const town=hasTowns(s)&&s.towns.find(t=>t.cells.includes(cellId)||t.river===cellId);
    if(town)parts.push(game.townTiles[town.tile]?.name||'已成镇');
    if(s.phase==='offer' && s.offer?.cell===cellId)parts.push('⚡当前吸魔来源');
    else if(recentAiCells.includes(cellId))parts.push('对手刚操作');
    out.textContent=parts.join(' · ');
  }
  function isLocalControlledSeat(id) {
    if (mode === 'lan') return id === (snap?.playingAs || snap?.seat);
    return localHumans.includes(id);
  }
  function trackGameKeyOf(s) {
    return [mode, s.scenario || '', s.seed ?? '', (s.order || []).join(',')].join('|');
  }
  function collectChangedCells(prev, next, who, cmd) {
    const found = [];
    const pushCell = c => { if (c && !found.includes(c)) found.push(c); };
    if (Array.isArray(prev.board) && Array.isArray(next.board)) {
      for (let i = 0; i < next.board.length; i++) {
        const bh = prev.board[i], ah = next.board[i];
        if (bh && ah && (bh.terrain !== ah.terrain || bh.building !== ah.building || bh.owner !== ah.owner || bh.soloCube !== ah.soloCube)) {
          pushCell(ah.id);
        }
      }
    }
    if ((next.bridges?.length || 0) > (prev.bridges?.length || 0)) {
      const nb = next.bridges[next.bridges.length - 1];
      if (nb) { pushCell(nb.a); pushCell(nb.b); }
    }
    if (who && next.fleet?.ships?.[who]) {
      const oldShips = new Set((prev.fleet?.ships?.[who] || []).filter(Boolean));
      for (const sc of next.fleet.ships[who]) if (sc && !oldShips.has(sc)) pushCell(sc);
    }
    if (cmd?.cell) pushCell(cmd.cell);
    return found;
  }
  function trackOpponentMoves(s) {
    if (!s || !Array.isArray(s.board) || !Array.isArray(s.actions) || !running()) {
      lastTrackGameKey = ''; lastTrackState = null; recentAiCells = []; recentAiLogs = [];
      return;
    }
    const gKey = trackGameKeyOf(s);
    if (gKey !== lastTrackGameKey || !lastTrackState || s.actions.length < lastTrackState.actions.length) {
      lastTrackGameKey = gKey; lastTrackState = s; recentAiCells = []; recentAiLogs = [];
      return;
    }
    if (s.actions.length === lastTrackState.actions.length) {
      lastTrackState = s;
      return;
    }
    const delta = s.actions.length - lastTrackState.actions.length;
    if (delta <= 32) {
      let cur = lastTrackState;
      for (let i = lastTrackState.actions.length; i < s.actions.length; i++) {
        const cmd = s.actions[i];
        const who = game.actor(cur);
        let next;
        try { next = game.dispatch(cur, cmd, who); } catch { cur = s; break; }
        if (who && isLocalControlledSeat(who)) {
          if (cmd?.type !== 'leech') {
            recentAiCells = [];
            recentAiLogs = [];
          }
        } else if (who) {
          const cells = collectChangedCells(cur, next, who, cmd);
          for (const c of cells) {
            recentAiCells = [c, ...recentAiCells.filter(x => x !== c)].slice(0, 6);
          }
          const addedLogs = (next.log || []).slice((cur.log || []).length);
          for (const line of addedLogs) {
            if (/放弃\s*\d+\s*魔力/.test(line)) continue;
            const cellMatch = cells[0] || line.match(/\b([A-I]\d{1,2})\b/)?.[1] || null;
            recentAiLogs.push({ seat: who, text: line, cell: cellMatch });
          }
          if (recentAiLogs.length > 6) recentAiLogs = recentAiLogs.slice(-6);
        }
        cur = next;
      }
    } else {
      recentAiCells = collectChangedCells(lastTrackState, s, null, null).slice(0, 6);
    }
    lastTrackState = s;
  }
  function renderBotDigest(s) {
    const box = $('botDigestBox'), list = $('botDigestList');
    if (!box || !list) return;
    const visible = running() && s.phase !== 'done' && recentAiLogs.length > 0;
    box.hidden = !visible;
    if (!visible) return;
    syncDigestFold();
    list.replaceChildren(...recentAiLogs.map(item => {
      const li = make('li', 'bot-digest-item');
      const pip = make('i', 'order-pip');
      const tone = color(s, item.seat);
      pip.style.background = pipPaint[tone] || '#6c7a70';
      const txt = make('span', 'bot-digest-text', item.text);
      li.append(pip, txt);
      if (item.cell) {
        li.dataset.cell = item.cell;
        li.classList.add('digest-clickable');
        li.title = '点击在地图定位 ' + item.cell;
        li.onclick = () => {
          inspectHex(item.cell);
          window.FrontierFX?.notifySelect?.(item.cell);
          const g = $('board')?.querySelector('[data-cell="' + item.cell + '"]');
          g?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        };
      }
      return li;
    }));
  }
  function describeOfferSource(s) {
    if (s.phase !== 'offer' || !s.offer?.from) return '';
    const srcName = boardName(s, s.offer.from);
    if (s.offer.trade) return '来源：「' + srcName + '」在 ' + (s.offer.cell || '邻岸') + ' 开展贸易触发吸魔。';
    const hex = s.offer.cell ? s.board.find(h => h.id === s.offer.cell) : null;
    if (hex) {
      const bLabel = hex.building === 'landscape'
        ? (game.landscapes?.[hex.owner]?.name || '特殊地形')
        : ({ dwelling: '住宅', 'trading-post': '贸易站', temple: '神庙', sanctuary: '圣所', stronghold: '要塞', shipyard: landTrader(hex.owner) ? '市场' : '船厂' }[hex.building] || '相邻建筑');
      return '来源：「' + srcName + '」在 ' + hex.id + '（' + bLabel + '）触发吸魔。';
    }
    return '来源：「' + srcName + '」的相邻行动触发吸魔。';
  }
  function drawOverview(s){
    const bar=$('turnOrderBar'),wheel=$('terrainWheel'),btn=$('toggleSheets');
    if(!bar||!wheel||!btn)return;
    const nameOf=id=>boardName(s,id),who=running()?game.actor(s):null;
    const order=(s.turnOrder&&s.turnOrder.length===s.order.length)?s.turnOrder:s.order;
    const proj=running() && typeof game.projectFinalScore==='function'?game.projectFinalScore(s):null;
    if($('orderModeTag'))$('orderModeTag').textContent=s.fireIce?.variableOrder?'按让过顺位':'固定座次';
    bar.replaceChildren(...order.map((id,idx)=>{
      const p=s.players[id],pill=make('button','order-pill'),pip=make('i','order-pip');
      pill.type='button';pill.dataset.orderSeat=id;
      const tone=color(s,id);pip.style.background=pipPaint[tone]||'#6c7a70';
      const state=!running()||s.phase==='done'?'idle':s.phase==='offer'&&who===id?'responding':p.passed?'passed':(who===id||s.active===id)?'acting':'idle';
      pill.dataset.turn=state;
      const label=playerLabel(s,id,make('b','',nameOf(id)));label.removeAttribute('tabindex');
      const note=state==='responding'?'回应':state==='acting'?'行动':p.passed?'已过':'';
      pill.append(pip,document.createTextNode((idx+1)+'. '),label,make('span','',p.vp+'分'));
      if(proj && proj.seats[id]){
        const ps=proj.seats[id],isLead=proj.leaders.includes(id);
        if(isLead)pill.dataset.leader='true';
        const badge=make('span','proj-badge',(proj.isFinal?'终':'估')+ps.total+(isLead?'👑':''));
        badge.dataset.projTotal=String(ps.total);
        const tip=proj.sixRounds
          ? ('终局预测 '+ps.total+' 分 = 面板 '+ps.base+' + 连通 '+ps.area+'（'+ps.size+'栋）+ 宗教 '+ps.cultTotal+'（火'+ps.cults.fire+'/水'+ps.cults.water+'/地'+ps.cults.earth+'/风'+ps.cults.air+'）'+(s.solo?.bot===id?(ps.soloEnd?' + 地标 '+ps.soloEnd:''):' + 余源 '+ps.resources)+(proj.extraTile?' + 终局牌 '+ps.fireIce:'')+(ps.pendingPass?' ｜ 本轮待领让过 +'+ps.pendingPass:''))
          : ('当前得分 '+ps.total+' 分（连通 '+ps.size+' 栋；两轮练习不含六轮终局加分）'+(ps.pendingPass?' ｜ 本轮待领让过 +'+ps.pendingPass:''));
        badge.title=tip;
        pill.title=tip;
        pill.append(badge);
      }
      if(note)pill.append(make('em','','· '+note));
      pill.onclick=()=>{
        const card=document.querySelector('.faction-card[data-faction="'+id+'"]');
        if(!card)return;
        card.scrollIntoView({behavior:'smooth',block:'nearest'});
        card.classList.add('flash-focus');
        setTimeout(()=>card.classList.remove('flash-focus'),900);
      };
      return pill;
    }));
    const pBox=$('scoreProjBox');
    if(pBox){
      if(!proj){
        pBox.replaceChildren();
      }else{
        const extraTitle=proj.extraTile?(finals[proj.extraTile]||'额外终局牌'):'';
        const capText=proj.isFinal
          ? '终局正式结算排行'
          : proj.sixRounds
            ? '实时终局分预测（假设此刻立即终局结算：连通·四教·余源'+(extraTitle?'·'+extraTitle:'')+'）'
            : '两轮练习实时排行（不含六轮终局加分）';
        const cap=make('div','score-proj-caption',capText);
        const topScore=proj.seats[proj.ranked[0]]?.total??0;
        const rows=proj.ranked.map((id,rIdx)=>{
          const ps=proj.seats[id],isLead=proj.leaders.includes(id),gap=ps.total-topScore;
          const row=make('div','score-proj-row');
          row.dataset.projSeat=id;
          if(isLead)row.dataset.leader='true';
          const main=make('div','score-proj-main');
          const left=make('span','score-proj-who');
          const pip=make('i','order-pip');
          pip.style.background=pipPaint[color(s,id)]||'#6c7a70';
          const nm=playerLabel(s,id,make('b','',nameOf(id)));
          nm.removeAttribute('tabindex');
          left.append(document.createTextNode((rIdx+1)+'. '),pip,nm);
          if(isLead)left.append(make('span','proj-crown-tag',proj.leaders.length>1?'👑并列领跑':'👑领跑'));
          const right=make('span','score-proj-total');
          right.append(make('strong','',ps.total+' 分'));
          if(!isLead)right.append(make('small','score-proj-gap','−'+Math.abs(gap)));
          main.append(left,right);
          const sub=make('div','score-proj-detail');
          if(proj.sixRounds){
            const parts=[
              '面板 '+ps.base,
              '连通 +'+ps.area+'('+ps.size+'栋)',
              '宗教 +'+ps.cultTotal,
            ];
            if(s.solo?.bot===id){
              if(ps.soloEnd)parts.push('地标 +'+ps.soloEnd);
            }else{
              parts.push('余源 +'+ps.resources);
            }
            if(proj.extraTile){
              const ev=proj.extraValues?.[id];
              parts.push((extraTitle||'终局牌')+(ev!==undefined?'('+ev+')':'')+' +'+ps.fireIce);
            }
            sub.append(make('span','',parts.join(' · ')));
          }else{
            sub.append(make('span','','面板 '+ps.base+' · 最大连通 '+ps.size+' 栋'));
          }
          if(ps.pendingPass>0){
            sub.append(make('span','proj-pass-note','本轮待领让过 +'+ps.pendingPass));
          }
          row.append(main,sub);
          return row;
        });
        pBox.replaceChildren(cap,...rows);
      }
    }
    const ref=seat()||who||s.order[0];
    const hasIce=s.order.some(id=>faction(id)?.terrain==='ice')||s.board.some(h=>h.terrain==='ice');
    const hasVolcano=s.order.some(id=>faction(id)?.terrain==='volcano')||s.board.some(h=>h.terrain==='volcano');
    const lands=[...wheelCycle,...(hasIce?['ice']:[]),...(hasVolcano?['volcano']:[])];
    wheel.replaceChildren(...lands.map(t=>{
      const chip=make('span','wheel-chip'),sw=make('i','wheel-swatch'),cost=spadeCostTag(s,ref,t);
      chip.dataset.wheelTerrain=t;if(cost==='家园'||cost==='起色')chip.dataset.home='true';
      sw.style.background=terrainPaint[t]||'#888';
      chip.append(sw,make('span','',terrain[t]||t));
      if(cost)chip.append(make('span','wheel-cost',cost));
      chip.onpointerenter=()=>{$('board').dataset.filterTerrain=t;};
      chip.onpointerleave=()=>{delete $('board').dataset.filterTerrain;};
      return chip;
    }));
  }
  function drawMap(s,settings){
    const largeMap=classic(s)||!!s.solo;
    if($('mapZoom').hidden===largeMap){show('mapZoom',largeMap);setMapZoom(0);}
    const board=$('board');
    delete board.dataset.filterTerrain;
    board.setAttribute('aria-label',s.fireIce?(mapNames[s.fireIce.map]||'火与冰')+'六角地图':s.customMap?(mapNames[s.customMap]||'自定义')+'六角地图':largeMap?'基础版六角地图':'边境商路六角地图');
    const leechCell=running() && s.phase==='offer' && s.offer?.cell ? s.offer.cell : null;
    FrontierBoard.draw(board,s,{onHover:inspectHex,aiHighlights:running() && s.phase!=='done'?recentAiCells:[],leechSource:leechCell,...settings});
    if(!hasTowns(s))return;
    for(const t of s.towns)for(const id of t.river?[...t.cells,t.river]:t.cells){
      const h=board.querySelector('[data-cell="'+id+'"]');
      if(!h)continue;
      const river=id===t.river,isAnchor=id===t.anchorCell,label=h.getAttribute('aria-label')+' · '+(river?'河镇连接 · ':isAnchor?'城镇板块锚点 · ':'')+(game.townTiles[t.tile]?.name || '城镇');
      h.dataset.town=t.owner;if(isAnchor)h.dataset.townAnchor='true';h.setAttribute('aria-label',label);h.querySelector('title').textContent=label;
      const marker=document.createElementNS('http://www.w3.org/2000/svg','path');
      if(river)h.dataset.townRiver=t.owner;
      marker.setAttribute('class',river?'river-town-mark':'town-map-mark');
      marker.setAttribute('d',river?'M-10 13 0 8 10 13v11H-10z M-3 24v-6h6v6':'M-22 11l6 6-6 6-6-6z');
      h.insertBefore(marker,h.querySelector('.hex-hit'));
    }
  }
  const bridgeAction = id => ['bridge','engineer-bridge','architects-bridge','atlanteans-bridge'].includes(id);
  const distinct = list => [...new Set(list.filter(v=>v!=null && v!==''))];
  const otherEnd = (cmd,id) => cmd.a===id ? cmd.b : cmd.b===id ? cmd.a : null;
  const landName = (s,id) => id+' · '+(terrain[s.board.find(h=>h.id===id)?.terrain] || id);
  function fillSelect(id,items,value,blank,label) {
    const list=blank==null ? [] : [opt('',blank)];
    $(id).replaceChildren(...list,...items.map(item=>opt(item,label(item))));
    $(id).value=value||'';
  }
  const adviceCache=new WeakMap();
  function stripAfter(cmd){
    if(!cmd||!cmd.after)return cmd;
    const plain={...cmd};delete plain.after;return plain;
  }
  function computeHumanAdvice(s){
    if(!s || s.phase==='done' || typeof game.computer!=='function')return null;
    const who=game.actor(s);
    if(!who || s.solo?.bot===who)return null;
    if(adviceCache.has(s))return adviceCache.get(s);
    let rec=null;
    try{rec=game.computer(s,'hard');}catch{rec=null;}
    if(!rec){adviceCache.set(s,null);return null;}
    const plain=stripAfter(rec),raw=JSON.stringify(plain);
    let label='';
    if(plain.type==='spatial' && hasSpatial(s)){
      const slot=game.spatial(s).find(r=>r.id===plain.id);
      const plan=game.plans(s,plain.id).find(p=>JSON.stringify(p.cmd)===raw);
      label=(slot?.label||plain.id)+'：'+(plan?.label||plain.cell||'');
    }else if(['power','convert','burn','enlightened-token','firewalkers-pyro'].includes(plain.type) && hasEconomy(s)){
      const row=game.economy(s).find(r=>JSON.stringify(r.cmd)===raw || (r.cmd.type===plain.type && r.cmd.id===plain.id));
      label=(plain.type==='power'?'公共行动 · ':'免费兑换 · ')+(row?.label||plain.id||plain.type);
    }else if(plain.type==='send-priest' && hasCultOrders(s)){
      const row=game.cultOptions(s).find(r=>r.cmd.id===plain.id && r.cmd.slot===plain.slot);
      label='派遣祭司 · '+(row?.label||cultNames[plain.id]+'教');
    }else{
      const opt=game.options(s).find(o=>JSON.stringify(o.cmd)===raw);
      if(opt)label=(opt.cell && !opt.label.startsWith(opt.cell)?opt.cell+' · ':'')+opt.label;
    }
    const out=label?{cmd:rec,plain,label}:null;
    adviceCache.set(s,out);
    return out;
  }
  function locateRecommendedMove(s,advice){
    if(!advice || !actionable())return;
    const {cmd,plain}=advice,raw=JSON.stringify(plain);
    if(cmd.after && $('afterChoice') && !$('afterChoice').hidden)$('afterChoice').checked=true;
    if(plain.type==='spatial'){
      beginDraft(plain.id);
      if(!draft)return;
      if(plain.gain){
        const q0=quote(s),gi=q0.gains?.findIndex(g=>JSON.stringify(g.cmd)===raw)??-1;
        if(gi>=0)draft.gain=String(gi);
      }else if(bridgeAction(plain.id)){
        draft.first=plain.a||'';draft.second=plain.b||'';
      }else{
        Object.assign(draft,{first:plain.cell||'',terrain:plain.terrain||'',build:!!plain.build,second:plain.second||'',secondTerrain:plain.secondTerrain||'',variant:''});
        const q1=quote(s),mv=q1.variants?.find(v=>JSON.stringify(v.cmd)===raw);
        if(mv)draft.variant=q1.varKey(mv);
      }
      drawDraft(s);
      $('perform')?.scrollIntoView({behavior:'smooth',block:'nearest'});
      $('perform')?.focus();
      return;
    }
    if(plain.type==='send-priest'){
      if(panelFolds.cult)setPanelFold('cult',false);
      selected=null;choiceIndex=0;priestChoice={id:plain.id,slot:plain.slot};
      if(cmd.after && $('cultAfter'))$('cultAfter').checked=true;
      drawTurn();drawCult(s);
      $('cultApply')?.scrollIntoView({behavior:'smooth',block:'nearest'});
      $('cultApply')?.focus();
      return;
    }
    if(plain.type==='power'){
      if(panelFolds.economy)setPanelFold('economy',false);
      const btn=$('publicPowers')?.querySelector('[data-power="'+plain.id+'"]');
      btn?.scrollIntoView({behavior:'smooth',block:'nearest'});btn?.focus();
      return;
    }
    if(['convert','burn','enlightened-token','firewalkers-pyro'].includes(plain.type)){
      if(panelFolds.economy)setPanelFold('economy',false);
      if(plain.type==='burn'){$('burnPower')?.scrollIntoView({behavior:'smooth',block:'nearest'});$('burnPower')?.focus();return;}
      selectedExchange=plain.id||plain.type;drawEconomy(s);
      $('convertApply')?.scrollIntoView({behavior:'smooth',block:'nearest'});$('convertApply')?.focus();
      return;
    }
    if(plain.type==='setup-bonus'||plain.type==='pass'){
      const base=plain.bonus2?plain.bonus+'+'+plain.bonus2:(plain.bonus||plain.id||'pass');
      scrollChoice=plain.track?base+'@'+plain.track:base;
      drawTurn();drawMarket(s);
      const btn=plain.type==='pass'?$('pass'):$('perform');
      btn?.scrollIntoView({behavior:'smooth',block:'nearest'});btn?.focus();
      return;
    }
    if(plain.type==='favor'){
      favorChoice=plain.id;drawTurn();drawMarket(s);$('perform')?.focus();return;
    }
    if(plain.type==='town'){
      townChoice=plain.id;townSummit=raw;drawTurn();drawMarket(s);$('perform')?.focus();return;
    }
    if(['shipping','dig-rate','double-turn'].includes(plain.type)){
      const btn=$(plain.type==='shipping'?'shippingApply':plain.type==='dig-rate'?'digRateApply':'doubleApply');
      btn?.scrollIntoView({behavior:'smooth',block:'nearest'});btn?.focus();return;
    }
    if(plain.type==='favor-action'){
      if(panelFolds.economy)setPanelFold('economy',false);
      favorTrack=plain.id;drawEconomy(s);$('favorActionApply')?.scrollIntoView({behavior:'smooth',block:'nearest'});$('favorActionApply')?.focus();return;
    }
    if(plain.type==='bonus-cult'){
      if(panelFolds.economy)setPanelFold('economy',false);
      bonusTrack=plain.element;drawEconomy(s);$('bonusCultApply')?.scrollIntoView({behavior:'smooth',block:'nearest'});$('bonusCultApply')?.focus();return;
    }
    if(plain.type==='leech'){
      const btn=plain.accept==='coin'?$('takeCampCoin'):plain.accept?$('perform'):$('decline');
      btn?.scrollIntoView({behavior:'smooth',block:'nearest'});btn?.focus();return;
    }
    for(const [fieldId,selId,btnId] of [
      ['fireIceActionField','fireIceAction','fireIceApply'],
      ['landscapeActionField','landscapeAction','landscapeApply'],
      ['seaActionField','seaAction','seaApply']
    ]){
      if(!$(fieldId)?.hidden && [...$(selId).options].some(o=>o.value===raw)){
        $(selId).value=raw;$(selId).dispatchEvent(new Event('change'));
        $(btnId)?.scrollIntoView({behavior:'smooth',block:'nearest'});$(btnId)?.focus();return;
      }
    }
    if(!$('factionCultField')?.hidden && plain.element){
      $('factionCultTrack').value=plain.element;$('factionCultApply')?.focus();return;
    }
    if(!$('darkConvertField')?.hidden && Number.isInteger(plain.count)){
      $('darkConvertCount').value=String(plain.count);$('darkConvertApply')?.focus();return;
    }
    const cellOpt=availableOptions.find(o=>o.cell && JSON.stringify(o.cmd)===raw);
    if(cellOpt){
      selected=cellOpt.cell;
      const here=availableOptions.filter(x=>x.cell && x.cell===cellOpt.cell);
      choiceIndex=Math.max(0,here.findIndex(x=>JSON.stringify(x.cmd)===raw));
      drawTurn();
      $('perform')?.scrollIntoView({behavior:'smooth',block:'nearest'});$('perform')?.focus();
    }
  }
  function renderNextStepHint(s,ctx={}){
    const box=$('nextStepBox'),guideEl=$('nextStepGuide'),sugRow=$('nextStepSuggestRow'),sugText=$('nextStepSuggestText'),locBtn=$('nextStepLocate');
    if(!box||!guideEl||!sugRow||!sugText||!locBtn)return;
    if(!running()||s.phase==='done'){show('nextStepBox',false);return;}
    const who=game.actor(s),myTurn=actionable(),nameOf=id=>boardName(s,id);
    show('nextStepBox',true);
    if(!myTurn){
      box.dataset.waiting='true';
      syncAdviceFold();
      if(panelFolds.advice)return;
      guideEl.textContent='当前等待「'+(who?nameOf(who):'系统')+'」操作；可悬停地图或下方「挑板子」提前规划路线。';
      show('nextStepSuggestRow',false);
      return;
    }
    delete box.dataset.waiting;
    syncAdviceFold();
    if(panelFolds.advice)return;
    let guide='';
    if(ctx.draft){
      const d=draft,q=ctx.quote;
      if(d.waive)guide='下一步：已勾仅占位，点「确认占位」即可消耗魔力抢占该行动格。';
      else if(q.gains)guide='下一步：在「派系收益」选择铲子转换项，再点「领取收益」。';
      else if(q.bridge)guide=!d.first?'下一步：点击地图高亮桥岸或在「起岸」选第 1 端。':!d.second?'下一步：点击对岸地块选第 2 端。':'下一步：核对桥位后点「确认架桥」。';
      else if(!d.first)guide='下一步：点击地图带亮框地块或在「首格」选择要改造的目标格。';
      else if(q.canBuild && !d.build)guide='下一步：勾选「☑ 同时建造住宅」可一步铲完直接造房；也可仅改地形后点「确认改造」。';
      else if(d.build)guide='下一步：已勾选同时建住宅'+(q.variants?.length>1?'（可在「结算方式」切换付费或退船等）':'')+(q.seconds.length?'，若有余铲可选「余铲地块」':'')+'，点确认执行。';
      else guide='下一步：选定目标地形'+(q.variants?.length>1?'与「结算方式」（如铺设特殊地形）':'')+'后，点「确认改造」。';
      guideEl.textContent=guide;
      show('nextStepSuggestRow',false);
      return;
    }
    if(priestChoice){
      guideEl.textContent='下一步：已在信仰轨预览祭司落位，点信仰轨下方「确认派遣」执行（或点取消）。';
      show('nextStepSuggestRow',false);
      return;
    }
    if(s.phase==='setup-dwelling')guide='下一步：点击地图高亮的本族地形格，免费放置起始'+(who==='atlanteans'?'要塞':'住宅')+'。';
    else if(s.phase==='setup-bonus')guide='下一步：在「起始奖励卷」下拉框或下方「挑板子」点选 1 张奖励卷，再点「领取奖励卷」。';
    else if(s.phase==='setup-town')guide='下一步：在下拉框或下方「挑板子 · 城镇板块」选 1 枚板块，点「领取城镇板块」。';
    else if(s.phase==='sea-dock')guide='下一步：点击地图高亮的起始建筑放置'+(landTrader(who)?'仓库':'码头')+'。';
    else if(fiPhase(s))guide='下一步：在地图或「火与冰 · 派系选择」下拉框选定项目后确认。';
    else if(s.phase==='offer'){
      const srcNote=describeOfferSource(s);
      guide=(srcNote?srcNote+' ':'')+(s.offer.cost===0?'下一步：本次吸魔免费（扣 0 分），可直接点「接受 '+s.offer.amount+' 魔力」。':'下一步：权衡支付 '+s.offer.cost+' 分换取 '+s.offer.amount+' 魔力，点「接受」或「放弃魔力」。');
    }
    else if(s.phase==='town')guide='下一步：已连成城镇！在下拉框或下方「挑板子 · 城镇板块」选 1 枚板块，点「领取城镇板块」。';
    else if(s.phase==='favor')guide='下一步：在下拉框或下方「挑板子 · 恩惠板块」选 1 块恩惠，点「领取恩惠」。';
    else if(s.phase==='cult-spade')guide='下一步：点击地图高亮空地使用轮末免费奖励铲（仅改地形，不可建房），或点「放弃剩余奖励铲」。';
    else if(s.phase==='halfling-works')guide='下一步：点击高亮空地分配要塞 3 把免费铲；改出平原后可在其中 1 格付费建住宅。';
    else if(s.phase==='darklings-convert')guide='下一步：选择工人换祭司数量（0–3 名），点「确认转换」。';
    else if(s.phase==='cultists-reward')guide='下一步：选择 1 条信仰轨免费推进 1 格，点「确认推进」。';
    else if(s.phase==='sea-move')guide='下一步：点击高亮河格或对手建筑移动船只／商人；移完后在海商下拉框选「结束移动」。';
    else if(s.phase==='sea-trade')guide='下一步：点击带船的交易建筑选择贸易奖励，点「确认行动」。';
    else if(s.phase==='sea-choice'||landPhase(s)||fanPhase(s))guide='下一步：点击地图目标格或在结算下拉框选择奖励后确认。';
    else if(s.phase==='after')guide='下一步：如需补充转换可在「资源兑换」操作，否则点「结束本回合」。';
    else if(ctx.here?.length){
      const canBuildHere=ctx.here.some(o=>o.cmd.build),cur=ctx.tileChoice;
      if(canBuildHere && cur && !cur.cmd.build && cur.cmd.type!=='build'){
        guide='下一步：当前选中「'+cur.label+'」（仅铲地）；若想一步铲完直接造房，请在「行动」下拉框改选「改造并建住宅」再点确认。';
      }else{
        guide='下一步：已选 '+selected+'「'+(cur?.label||'')+'」，核对费用后点按钮执行；也可改点其他地块。';
      }
    }else{
      const needScroll=s.bonus && (six(s)?s.round<6:s.round<2) && !ctx.canPass;
      guide='下一步：点地图高亮格铲地／建房／升级，或点右上方信仰轨派祭司，或点下方「公共行动」'+(needScroll?'；若本轮结束，先选下轮奖励卷即可点「让过」。':'。');
    }
    guideEl.textContent=guide;
    const advice=computeHumanAdvice(s);
    show('nextStepSuggestRow',!!advice);
    if(advice){
      sugText.textContent='建议行动：'+advice.label;
      locBtn.onclick=()=>locateRecommendedMove(current(),advice);
    }
  }
  function beginDraft(id) {
    const s=current(), row=hasSpatial(s) && game.spatial(s).find(r=>r.id===id);
    if(!actionable() || !row?.legal || s.phase!=='action') return;
    const plans=game.plans(s,id);
    const waive=row.kind==='power' && $('waiveReward').checked;
    if(!plans.some(p=>waive ? p.cmd.take===false : p.cmd.take!==false)) return;
    if(panelFolds.action){panelFolds.action=false;savePanelFolds();syncPanelFolds(s);}
    selected=null;
    draft={id,row,plans,waive,first:'',terrain:'',build:false,second:'',secondTerrain:'',variant:'',gain:'',
      revision:mode==='lan'?snap.revision:null,step:s.actions.length};
    drawTurn();drawEconomy(s);
    (waive?$('perform'):$('riverPrimary')).focus();
  }
  function validDraft() {
    return draft && actionable() && hasSpatial(current()) && current().phase==='action' && current().actions.length===draft.step &&
      (mode!=='lan' || draft.revision===snap.revision);
  }
  function quote(s) {
    const d=draft, bridge=bridgeAction(d.id), plans=d.plans.filter(p=>p.cmd.take!==false);
    const gains=plans.filter(p=>p.cmd.gain);
    if(gains.length){
      if(gains.length===1)d.gain='0';
      return {bridge:false,gains,firsts:[],seconds:[],soils:[],endSoils:[],variants:[],
        chosen:d.waive?d.plans.find(p=>p.cmd.take===false):d.gain===''?null:gains[Number(d.gain)]};
    }
    const firsts=distinct(plans.flatMap(p=>bridge?[p.cmd.a,p.cmd.b]:[p.cmd.cell]));
    const at=plans.filter(p=>bridge?otherEnd(p.cmd,d.first):p.cmd.cell===d.first);
    const soils=distinct(at.map(p=>p.cmd.terrain));
    const buildSoils=distinct(at.filter(p=>p.cmd.build).map(p=>p.cmd.terrain));
    const home=s.players[seat()].currentTerrain||faction(seat()).terrain;
    if(!soils.includes(d.terrain)) d.terrain=soils.includes(home)?home:buildSoils[0]||soils[0]||'';
    const here=bridge?at:at.filter(p=>(p.cmd.terrain || '')===d.terrain);
    const canBuild=here.some(p=>p.cmd.build), canSkipBuild=here.some(p=>!p.cmd.build);
    if(!canBuild) d.build=false;
    else if(!canSkipBuild) d.build=true;
    const built=bridge?here:here.filter(p=>!!p.cmd.build===d.build);
    const endpoint=p=>bridge?otherEnd(p.cmd,d.first):p.cmd.second;
    const seconds=distinct(built.map(endpoint));
    if(!seconds.includes(d.second)) d.second='';
    const choices=built.filter(p=>(endpoint(p)||'')===d.second);
    const endSoils=distinct(choices.map(p=>p.cmd.secondTerrain));
    if(!endSoils.includes(d.secondTerrain)) d.secondTerrain=endSoils[0]||'';
    const variants=choices.filter(p=>(p.cmd.secondTerrain||'')===d.secondTerrain);
    const varKey=p=>JSON.stringify({landscape:!!p.cmd.landscape,ship:p.cmd.ship??null,slot9:!!p.cmd.slot9,coinPay:p.cmd.coinPay||0,burn:p.cmd.burn||0});
    const varLabel=p=>{
      const parts=[];
      if(bridge)parts.push('架设桥梁');
      else if(p.cmd.landscape)parts.push('铺设'+(game.landscapes?.[seat()]?.name||'特殊地形'));
      else if(p.cmd.build)parts.push(p.cmd.ship!==undefined?(landTrader(seat())?'退商人建宅（免住宅费）':'退船建宅（免住宅费）'):'付费建宅'+(p.cmd.slot9?'（要塞第 9 格）':''));
      else parts.push('仅改造地形');
      if(p.cmd.slot9 && p.cmd.ship!==undefined)parts.push('要塞第 9 格');
      if(p.cmd.coinPay)parts.push('沙达拉代付 '+p.cmd.coinPay+' 币');
      if(p.cmd.burn)parts.push('牺牲 '+p.cmd.burn+' 筹码');
      return parts.join(' · ');
    };
    const defaultVar=variants.find(p=>p.cmd.ship===undefined && !p.cmd.landscape && !p.cmd.slot9 && !p.cmd.coinPay)||variants[0];
    if(!variants.some(p=>varKey(p)===d.variant)) d.variant=defaultVar?varKey(defaultVar):'';
    const chosen=d.waive?d.plans.find(p=>p.cmd.take===false):
      variants.find(p=>varKey(p)===d.variant)||defaultVar;
    return {bridge,firsts,soils,canBuild,canSkipBuild,seconds,endSoils,variants,varKey,varLabel,chosen};
  }
  function drawDraft(s) {
    const nameOf=id=>boardName(s,id);
    show('fireIceActionField',false);
    show('landscapeActionField',false);
    show('seaActionField',false);
    show('factionCultField',false);
    show('riverTownField',false);
    show('darkConvertField',false);show('finishWorks',false);show('takeCampCoin',false);
    const d=draft, q=quote(s);
    show('doubleField',false);
    show('bonusField',false);
    show('shippingField',false);
    show('digRateField',false);
    show('favorField',false);
    show('townField',false);
    show('favorSupply',false);
    show('riverPlanner',!d.waive);show('riverCancel',true);show('choiceField',false);show('decline',false);
    show('pass',false);show('offerQueue',false);show('perform',true);show('afterField',true);
    $('phaseLabel').textContent='第 '+s.round+' 轮 · '+nameOf(seat())+'行动';terms.annotate($('phaseLabel'));
    $('actionTitle').textContent=d.row.label+(d.waive?' · 仅占位':'');
    $('riverPrimaryLabel').textContent=q.gains?'派系收益':q.bridge?'起岸':'首格';
    $('riverSecondaryLabel').textContent=q.bridge?'对岸':'余铲地块';
    if(q.gains)fillSelect('riverPrimary',q.gains.map((_,i)=>String(i)),d.gain,'选择收益',i=>q.gains[Number(i)].label);
    else fillSelect('riverPrimary',q.firsts,d.first,'请选择',id=>landName(s,id));
    fillSelect('riverTerrain',q.soils,d.terrain,null,t=>terrain[t]||t);
    fillSelect('riverSecondary',q.seconds,d.second,q.bridge?'请选择':'不使用余铲',id=>landName(s,id));
    fillSelect('riverSecondTerrain',q.endSoils,d.secondTerrain,null,t=>terrain[t]||t);
    const showVariants=!d.waive && q.variants && q.variants.length>1;
    show('riverVariantField',showVariants);
    if(showVariants)fillSelect('riverVariant',q.variants.map(q.varKey),d.variant,null,k=>q.varLabel(q.variants.find(v=>q.varKey(v)===k)));
    const homeBuild=!q.bridge && d.first && q.canBuild && !q.canSkipBuild &&
      (!d.terrain || d.terrain===s.board.find(h=>h.id===d.first)?.terrain);
    show('riverTerrainField',!homeBuild && !q.bridge && !!d.first && q.soils.length>0);
    show('riverSecondaryField',!!d.first && q.seconds.length>0);
    show('riverSecondTerrainField',q.endSoils.length>0 && !!d.second);
    show('riverBuildField',!q.bridge && q.canBuild);
    $('riverBuild').checked=d.build;$('riverBuild').disabled=!q.canSkipBuild;
    const available=d.waive?[]:d.first ? distinct([...q.firsts,...q.seconds]) : q.firsts;
    drawMap(s,{selected:d.first,secondary:d.second,available,interactive:!d.waive&&!q.gains,onPick:selectCell,
      actionLabel:q.bridge?'可选桥岸':'可改造',bridgePreview:q.bridge && d.first && d.second?{a:d.first,b:d.second,owner:seat()}:null});
    $('actionDetail').textContent=q.chosen?.detail || (q.gains?'选择铲奖励的用途。':q.bridge && d.first?'选择桥桩另一端。':'选择标记地块。')+' '+d.row.detail;
    $('perform').textContent=d.waive?'确认占位':q.gains?'领取收益':q.bridge?'确认架桥':q.chosen?.cmd.landscape?'确认铺设':homeBuild?'确认建造':'确认改造';
    $('perform').disabled=!q.chosen;
    renderBotDigest(s);
    renderNextStepHint(s,{draft:true,quote:q});
    $('perform').onclick=()=>{
      if(!validDraft()) return;
      const plan=quote(current()).chosen;
      if(!plan) return;
      const loss=plan.cmd.burn || 0;
      if((loss || d.waive) && !confirm((loss?'从第二碗永久弃 '+loss+' 枚筹码。\n':'')+
        (d.waive?'付费占用公共格，不执行地块行动。\n':'')+plan.detail+'\n确认执行？')) return;
      draft=null;issueMain(plan.cmd);
    };
  }
  function selectFirst(id) {
    Object.assign(draft,{first:id,terrain:'',build:false,second:'',secondTerrain:'',variant:''});
  }
  function selectCell(id) {
    const onRiver=availableOptions.some(o=>o.cmd.type==='river-town'&&o.cell===id);
    if (!actionable() || (!['action','setup-dwelling','cult-spade','halfling-works'].includes(current().phase) && !fiPhase(current()) && !landPhase(current()) && !fanPhase(current()) && !seaPhase(current()) && !current().halflingWorks && !onRiver)) return;
    if(panelFolds.action){panelFolds.action=false;savePanelFolds();syncPanelFolds(current());}
    if(priestChoice){priestChoice=null;drawCult(current());}
    if(draft) {
      if(!validDraft() || draft.waive) return;
      const q=quote(current());
      if(draft.first && q.seconds.includes(id)) {draft.second=id;draft.secondTerrain='';}
      else if(q.firsts.includes(id)) selectFirst(id);
      else return;
      drawDraft(current());return;
    }
    selected = id; choiceIndex = 0;
    if(current().halflingWorks || onRiver){townChoice='';townSummit='';favorChoice='';}
    drawTurn();
    window.FrontierFX?.notifySelect?.(id);
  }
  function drawTurn() {
    const nameOf=id=>boardName(current(),id);
    const s = current(), me = seat(), who = running() ? game.actor(s) : null, myTurn = actionable();
    if(draft && validDraft()) { drawDraft(s);return; }
    draft=null;show('riverPlanner',false);show('riverCancel',false);
    const canFavor=!!s.players[me]?.cult && Array.isArray(s.players[me].favors) && !!game.favors;
    availableOptions = myTurn ? game.options(s).filter(o=>o.cmd.type!=='spatial' &&
      (canFavor || !['temple','sanctuary','favor','favor-action'].includes(o.cmd.type))) : [];
    const sharedReward=s.phase==='town'||s.phase==='favor';
    const fi=availableOptions.filter(o=>o.cmd.type.startsWith('fi-')&&(!o.cell||(sharedReward&&o.cmd.type==='fi-bridge')));
    show('fireIceActionField',!!fi.length);
    if(fi.length){
      const list=$('fireIceAction'),codes=fi.map(o=>JSON.stringify(o.cmd)),idx=Math.max(0,codes.indexOf(list.value)),picked=fi[idx];
      list.replaceChildren(...fi.map((o,i)=>opt(codes[i],choiceLabel(o))));list.value=codes[idx];
      $('fireIceQuote').textContent=picked.detail||'';$('fireIceApply').onclick=()=>picked.cmd.type==='fi-shift'?issueMain(picked.cmd):issue(picked.cmd);
    }
    const landOpts=landPhase(s)||fanPhase(s)?availableOptions:
      s.phase==='action'?availableOptions.filter(o=>fanActionTypes.has(o.cmd.type)||o.cmd.coinPay):[];
    show('landscapeActionField',landOpts.length>0);
    if(landOpts.length){
      $('landscapeActionField').querySelector('label').textContent=landPhase(s)?'特殊地形 · 结算选择':fanPhase(s)?'粉丝派系 · 能力结算':'派系专属行动';
      const list=$('landscapeAction'),codes=landOpts.map(o=>JSON.stringify(o.cmd)),idx=Math.max(0,codes.indexOf(list.value)),picked=landOpts[idx];
      list.replaceChildren(...landOpts.map((o,i)=>opt(codes[i],choiceLabel(o))));list.value=codes[idx];
      $('landscapeQuote').textContent=picked.detail||'';
      $('landscapeApply').onclick=()=>s.phase==='action'?issueMain(picked.cmd):issue(picked.cmd);
    }
    const marine=availableOptions.filter(o=>o.cmd.type.startsWith('sea-')&&o.cmd.source!=='power'&&!o.cell);
    show('seaActionField',marine.length>0);
    if(marine.length){
      const list=$('seaAction'),codes=marine.map(o=>JSON.stringify(o.cmd)),idx=Math.max(0,codes.indexOf(list.value)),picked=marine[idx];
      list.replaceChildren(...marine.map((o,i)=>opt(codes[i],choiceLabel(o))));list.value=codes[idx];
      mark(list,cultNames[picked.cmd.element]?'cult-track-'+picked.cmd.element:null,{cultState:s,cultPlayer:who});
      $('seaQuote').textContent=picked.detail||'';$('seaApply').onclick=()=>s.phase==='action'?issueMain(picked.cmd):issue(picked.cmd);
    }
    const double=availableOptions.find(o=>o.cmd.type==='double-turn');
    const dark=availableOptions.filter(o=>o.cmd.type==='darklings-convert');
    show('darkConvertField',dark.length>0);
    if(dark.length){
      const sel=$('darkConvertCount'),picked=dark.find(o=>String(o.cmd.count)===sel.value);
      fillSelect('darkConvertCount',dark.map(o=>String(o.cmd.count)),picked?String(picked.cmd.count):'','选择数量',n=>n==='0'?'不转换':n+' 工人 → '+n+' 祭司');
      $('darkConvertApply').disabled=!picked;$('darkConvertApply').title=picked?.detail||'';
      $('darkConvertApply').onclick=()=>issue(picked?.cmd);
    }
    const works=availableOptions.find(o=>o.cmd.type==='halfling-finish');
    show('finishWorks',!!works);
    if(works)$('finishWorks').onclick=()=>{if(confirm('结束本次要塞改造，放弃剩余铲和建造机会？'))issue(works.cmd);};
    const cultChoice=availableOptions.filter(o=>['auren-cult','cultists-cult'].includes(o.cmd.type));
    show('factionCultField',cultChoice.length>0);
    if(cultChoice.length){
      const auren=cultChoice[0].cmd.type==='auren-cult',select=$('factionCultTrack');
      const chosen=cultChoice.find(o=>o.cmd.element===select.value)||cultChoice[0];
      fillSelect('factionCultTrack',cultChoice.map(o=>o.cmd.element),chosen.cmd.element,null,e=>cultNames[e]+'教');
      mark(select,'cult-track-'+chosen.cmd.element,{cultState:s,cultPlayer:who});
      $('factionCultLabel').textContent=auren?'奥伦族 · 要塞行动':'教徒 · 邻居吸魔奖励';
      $('factionCultApply').textContent=auren?'推进两格':'领取宗教奖励';
      $('factionCultApply').title=chosen.detail;
      $('factionCultApply').onclick=()=>{if(auren)issueMain(chosen.cmd);else issue(chosen.cmd);};
    }
    show('doubleField',!!double);
    if(double){
      $('doubleQuote').textContent=double.detail;
      $('doubleApply').onclick=()=>{if(confirm('发动本轮双行动？'))issue(double.cmd);};
    }
    const shipping=myTurn && s.phase==='action' && hasShipping(s,me) && game.shippingOption(s,me);
    show('shippingField',!!shipping);
    if(shipping){
      let quote=shipping.detail;
      if(shipping.vp){
        const temporary=Number(s.bonus?.held[me]==='bonus-passage'||s.bonus?.extraHeld?.[me]==='bonus-passage');
        const before=game.shippingReach(s,me), after=game.shippingReach(s,me,shipping.level+temporary);
        const newLands=s.board.filter(h=>!h.owner && after.has(h.id) && !before.has(h.id));
        if(newLands.length)quote+=' 新增可达空地：'+newLands.map(h=>h.id).join('、')+'。';
        if(!shipping.legal)quote+=' 资源不足。';
      }
      $('shippingApply').disabled=!shipping.legal;
      $('shippingQuote').textContent=quote;
      $('shippingApply').onclick=()=>issueMain(shipping.legal?shipping.cmd:null);
    }
    const dig=myTurn && s.phase==='action' && hasDigRate(s,me) && game.digOption?.(s,me);
    show('digRateField',!!dig);
    if(dig){
      $('digRateApply').disabled=!dig.legal;
      $('digRateQuote').textContent=dig.detail+(!dig.legal && dig.nextRate?' 资源不足。':'');
      $('digRateApply').onclick=()=>issueMain(dig.legal?dig.cmd:null);
    }
    const cells = [...new Set(availableOptions.map(x => x.cell).filter(Boolean))];
    const rivers=availableOptions.filter(o=>o.cmd.type==='river-town'),riverAction=rivers.find(o=>o.cell===selected);
    show('riverTownField',rivers.length>0);
    if(rivers.length)fillSelect('riverTownPick',rivers.map(o=>o.cell),riverAction?.cell,'选择河格',id=>id+' · 河镇');
    drawMap(s,{selected:selected || s.pendingFavor?.cell,available:cells,interactive:myTurn && (['action','setup-dwelling','cult-spade','halfling-works'].includes(s.phase)||fiPhase(s)||landPhase(s)||fanPhase(s)||seaPhase(s)||!!works||rivers.length>0),onPick:selectCell});
    const forfeit=availableOptions.find(o=>o.cmd.type==='cult-spade-forfeit');
    show('forfeitSpades',!!forfeit);
    $('forfeitSpades').onclick=()=>{if(forfeit && confirm('放弃剩余 '+s.cleanup.remaining+' 铲轮末奖励？'))issue(forfeit.cmd);};
    const passing=availableOptions.filter(x=>x.cmd.type==='pass');
    const scrolls=availableOptions.filter(x=>x.cmd.type==='setup-bonus'||(x.cmd.type==='pass' && (x.cmd.bonus||x.cmd.track)));
    const scrollKey=o=>{
      const base=o.cmd.bonus2?o.cmd.bonus+'+'+o.cmd.bonus2:(o.cmd.bonus||o.cmd.id||'pass');
      return o.cmd.track?base+'@'+o.cmd.track:base;
    };
    const scrollLabel=key=>{
      const [base,trk]=key.split('@');
      const trkText=trk==='shipping'?'免费升航运':trk==='dig'?'免费升铲率':'';
      if(base==='pass')return trkText;
      if(base.includes('+')){
        const [b1,b2]=base.split('+'),c=(s.bonus.coins[b1]||0)+(s.bonus.coins[b2]||0);
        return cardInfo(b1).name+'＋'+cardInfo(b2).name+(c?' · +'+c+' 币':'')+(trkText?' · '+trkText:'');
      }
      return cardInfo(base).name+(s.bonus.coins[base]?' · +'+s.bonus.coins[base]+' 币':'')+(trkText?' · '+trkText:'');
    };
    const picked=scrolls.find(o=>scrollKey(o)===scrollChoice);
    const canPass=passing.length?((passing[0].cmd.bonus||passing[0].cmd.track)?picked:passing[0]):null;
    show('bonusField',!!scrolls.length);
    if(scrolls.length){
      $('bonusLabel').textContent=s.phase==='setup-bonus'?'起始奖励卷':!scrolls[0].cmd.bonus&&scrolls[0].cmd.track?'让过时免费推进':scrolls[0].cmd.bonus2?'让过时领取双卷':'让过时领取';
      fillSelect('bonusPick',scrolls.map(scrollKey),picked&&scrollKey(picked),!scrolls[0].cmd.bonus&&scrolls[0].cmd.track?'选择免费推进轨道':'选择奖励卷',scrollLabel);
      const firstKey=picked&&(picked.cmd.bonus||picked.cmd.id)?(picked.cmd.bonus||picked.cmd.id):'term-bonus';
      mark($('bonusPick'),firstKey);mark($('bonusPreview'),picked&&(picked.cmd.bonus||picked.cmd.id)?firstKey:null);
      $('bonusPreview').hidden=!picked;
      if(picked){
        if(picked.cmd.bonus2){
          const d1=cardInfo(picked.cmd.bonus),d2=cardInfo(picked.cmd.bonus2),c=(s.bonus.coins[picked.cmd.bonus]||0)+(s.bonus.coins[picked.cmd.bonus2]||0);
          $('bonusPreview').replaceChildren(sprite(picked.cmd.bonus),sprite(picked.cmd.bonus2),make('small','',d1.name+'：'+d1.effect+' ／ '+d2.name+'：'+d2.effect+(c?'；共拿 '+c+' 币并充 '+(2*c)+' 魔力。':'')));
        }else if(picked.cmd.bonus||picked.cmd.id){
          const id=picked.cmd.bonus||picked.cmd.id,data=cardInfo(id);
          $('bonusPreview').replaceChildren(sprite(id),make('small','',(picked.cmd.track?'雪萨满免费升'+(picked.cmd.track==='shipping'?'航运':'铲率')+'；':'')+data.effect+(s.bonus.coins[id]?'；立即拿取 '+s.bonus.coins[id]+' 币。':'')));
        }else{
          $('bonusPreview').replaceChildren(make('small','',picked.detail));
        }
      }
    }
    const tile = s.board.find(h => h.id === selected);
    const here = availableOptions.filter(x => x.cell && x.cell === selected);
    const offer = s.phase === 'offer' && myTurn;
    const after = s.phase === 'after', finish=availableOptions.find(x=>x.cmd.type==='finish');
    show('afterField',myTurn && s.phase==='action' && !riverAction && hasEconomy(s));
    if (!running() || who!==me || s.phase!=='action' || !hasEconomy(s)) $('afterChoice').checked=false;
    show('offerQueue',s.phase==='offer' && running());
    const waiting=hasTowns(s)?s.towns.filter(t=>t.owner===s.active && t.tile===null):[];
    if (s.phase==='offer') $('offerQueue').textContent='回应顺序：'+[s.offer,...s.queue].map(o=>nameOf(o.to)+'（'+o.amount+'）').join(' → ')+
      (waiting.length?'；随后由'+nameOf(s.active)+'领取城镇板块'+(s.pendingFavor?'和恩惠':'')+'。':
      s.pendingFavor?'；回应结束后由'+nameOf(s.active)+'选择恩惠。':'');
    if(s.phase==='offer')terms.annotate($('offerQueue'));
    const accept = availableOptions.find(x => x.cmd.type === 'leech' && x.cmd.accept === true);
    const campCoinOpt = availableOptions.find(x => x.cmd.type === 'leech' && x.cmd.accept === 'coin');
    const reject = availableOptions.find(x => x.cmd.type === 'leech' && x.cmd.accept === false);
    const resolving=s.phase==='favor'||s.phase==='town'||s.phase==='setup-town', gifts=availableOptions.filter(o=>o.cmd.type==='favor');
    const towns=availableOptions.filter(o=>o.cmd.type==='town');
    const favor=s.phase==='favor'||(resolving && gifts.length>0), town=s.phase==='town'||s.phase==='setup-town'||(resolving && towns.length>0);
    const gift=gifts.find(o=>o.cmd.id===favorChoice);
    show('favorField',resolving && gifts.length>0 && myTurn && canFavor);
    if(resolving && gifts.length && myTurn && canFavor){
      fillSelect('favorChoice',gifts.map(o=>o.cmd.id),gift?.cmd.id,'选择恩惠板块',id=>{
        const f=game.favors[id];return cultNames[f.element]+' +'+f.steps+' · '+f.name;
      });
      $('favorCount').textContent='待领 '+s.pendingFavor.remaining+' 块';
      const view=$('favorPreview');view.replaceChildren();mark($('favorChoice'),gift?.cmd.id||'term-favor');mark(view,gift?.cmd.id);
      if(gift) {
        const f=game.favors[gift.cmd.id], body=make('div');
        const quantity=favorLeft(s,gift.cmd.id);
        body.append(make('strong','',f.name),make('span','',cultNames[f.element]+'教 · 当前 '+s.players[me].cult[f.element]+' 格'+
          (Number.isInteger(quantity)?' · 剩 '+quantity+' 块':'')));
        view.append(sprite(gift.cmd.id),body);
      }
      view.hidden=!gift;
    }
    const canChooseTown=town && myTurn && towns.length>0;
    show('townField',canChooseTown);
    let reward;
    if(canChooseTown){
      const own=game.townTiles[townChoice], choices=towns.filter(o=>o.cmd.id===townChoice);
      fillSelect('townChoice',distinct(towns.map(o=>o.cmd.id)),townChoice,'选择城镇板块',id=>game.townTiles[id].name+' · '+game.townTiles[id].vp+' 分');
      $('townCount').textContent='待领 '+waiting.length+' 枚';
      show('summitField',choices.length>1);
      if(choices.length>1){
        const values=choices.map(o=>JSON.stringify(o.cmd)),shipping=choices.some(o=>Object.hasOwn(o.cmd,'advance')),anchor=choices.some(o=>Object.hasOwn(o.cmd,'anchor'));
        $('townRewardLabel').textContent=shipping?'航运奖励':anchor?'城镇置放／登顶':'登顶宗教';
        fillSelect('townSummit',values,townSummit,shipping?'选择航运奖励':anchor?'选择城镇板块置放位置':'选择登顶宗教',value=>choices[values.indexOf(value)].label);
        reward=choices.find(o=>JSON.stringify(o.cmd)===townSummit);
      }else reward=choices[0];
      const view=$('townPreview');view.replaceChildren();view.hidden=!own;mark($('townChoice'),own?townChoice:'term-town');mark(view,own?townChoice:null);
      if(own){
        const body=make('div');body.append(make('strong','',own.name),make('span','','供应剩 '+tileLeft(s,townChoice)+' 枚'));
        view.append(sprite(townChoice),body);
      }
    }
    const tileChoice=here[choiceIndex]||here[0],workAction=tileChoice?.cmd.type.startsWith('halfling-')?tileChoice:null;
    const offerPrimary = accept || campCoinOpt;
    const action = riverAction || (s.phase==='setup-bonus'?picked:resolving ? (workAction||reward||gift) : after ? finish : offer ? offerPrimary : tileChoice);
    const inspect=['temple','sanctuary'].includes(action?.cmd.type);let favorNote='';
    const favorBuilding=s.pendingFavor && s.board.find(h=>h.id===s.pendingFavor.cell)?.building;
    const giftSource=s.fleet&&s.pendingFavor?.cell===null?'公共行动':favorBuilding==='stronghold'?'要塞':favorBuilding==='sanctuary'?'圣所':'神庙';
    const favorAt=(s.pendingFavor?.cell?s.pendingFavor.cell+' · ':'')+giftSource;
    show('favorSupply',inspect);
    if(inspect){
      const stock=window.FrontierFavors.available(s,me).map(id=>[id,game.favors[id]]);
      const count=Math.min(stock.length,me==='wasteland'?2:1);
      favorNote=count?'\n若有邻居吸魔，结算后再领取 '+count+' 块恩惠。':'\n供应中没有可领的恩惠。';
      $('favorStock').replaceChildren(...stock.map(([id,f])=>{
        const li=make('li'),body=make('div');
        body.append(make('strong','',cultNames[f.element]+' +'+f.steps+' · '+f.name+' ×'+favorLeft(s,id)),
          make('span','',favorText(s,id)));mark(li,id);li.append(sprite(id),body);return li;
      }));
    }else $('favorSupply').open=false;
    const choice = $('choice');
    show('choiceField',myTurn && here.length > 1);
    if (here.length > 1) {
      choice.replaceChildren(...here.map((o,i) => opt(String(i),choiceLabel(o))));
      choice.value = String(choiceIndex);
    }
    show('takeCampCoin',!!(accept && campCoinOpt));
    if(accept && campCoinOpt)$('takeCampCoin').onclick=()=>issue(campCoinOpt.cmd);
    show('decline',!!reject); show('pass',!!passing.length); show('perform',!(fiPhase(s)&&!cells.length) && !(landPhase(s)&&!cells.length) && !(fanPhase(s)&&!cells.length) && !['cultists-reward','darklings-convert'].includes(s.phase) && (s.phase!=='done' || mode==='local' || isHost()));
    $('pass').disabled = !canPass; $('pass').title = canPass?.detail || '';
    const bridgePoints=canPass && s.strongholdsEnabled && me==='engineers'?game.bridgePassPoints(s,me):0;
    $('pass').textContent=bridgePoints?'让过 · 桥 +'+bridgePoints+' 分':'让过';
    $('perform').disabled = !action; $('decline').disabled = !reject;
    $('perform').textContent = s.phase==='setup-bonus' && myTurn?'领取奖励卷':resolving && myTurn && !workAction && !riverAction ? (gift?'领取恩惠':town?'领取城镇板块':'领取恩惠') : action ? action.label : '确认行动';
    $('decline').textContent = reject?.label || '放弃魔力';
    $('perform').onclick = () => {
      if (action?.cell && s.phase==='action' && !riverAction) issueMain(action.cmd);
      else issue(action?.cmd);
    };
    $('decline').onclick = () => issue(reject?.cmd);
    $('pass').onclick = () => {
      const takenName=canPass?.cmd.bonus?(cardInfo(canPass.cmd.bonus).name+(canPass.cmd.bonus2?'＋'+cardInfo(canPass.cmd.bonus2).name:'')):'';
      if (canPass && confirm((takenName?'领取「'+takenName+'」。':'')+(bridgePoints?'要塞桥梁得 '+bridgePoints+' 分。':'')+'让过后，本轮不可再主动行动或兑换。确认让过？')) {
        $('afterChoice').checked=false; $('waiveReward').checked=false; issue(canPass.cmd);
      }
    };
    $('phaseLabel').textContent = '第 '+s.round+' 轮 · '+(who ? nameOf(who)+(s.phase==='offer' ? '回应魔力' : town ? '结算建城' : favor ? '选择恩惠' : after ? '行动后兑换' : '行动') : running() ? '结算' : '等待开局');
    if(s.doubleRemaining)$('phaseLabel').textContent+=' · 混沌双行动 '+(3-s.doubleRemaining)+'/2';
    let title, detail;
    if (!running()) {title='等待房主开局'; detail='席位与联机设置位于局域网房间。';}
    else if(['setup-dwelling','setup-bonus'].includes(s.phase)){
      $('phaseLabel').textContent='开局 · '+nameOf(s.active);
      const buildWord=s.active==='atlanteans'?'放置初始要塞':'放置初始住宅';
      title=(myTurn?'':'等待'+nameOf(s.active))+(s.phase==='setup-dwelling'?buildWord:'选择起始奖励卷');
      detail=action?.detail||(s.phase==='setup-dwelling'?'本族家园地形 · 免费放置。':'选择尚未领取的奖励卷。');
    }
    else if(s.phase==='setup-town'){
      $('phaseLabel').textContent='开局 · '+nameOf(s.active);
      title=(myTurn?'':'等待'+nameOf(s.active))+'选择初始城镇板块';
      detail=action?.detail||'亚特兰蒂斯人起始要塞直接建城，选择 1 枚城镇板块。';
    }
    else if(fiPhase(s)){
      $('phaseLabel').textContent=(s.phase==='fi-djinn-cult'?'开局 · ':'火与冰 · ')+nameOf(who);
      title=(myTurn?'':'等待'+nameOf(who))+(fiPhases[s.phase]||'选择派系行动');
      detail=action?.detail||(cells.length?'选择标记地块。':'');
    }
    else if(fanPhase(s)){
      $('phaseLabel').textContent='派系能力 · '+nameOf(who);
      title=(myTurn?'':'等待'+nameOf(who))+'结算派系能力';
      detail=action?.detail||landOpts[0]?.detail||(cells.length?'选择标记地块或下拉菜单项。':'');
    }
    else if(landPhase(s)){
      const lName=game.landscapes?.[who]?.name||'特殊地形';
      $('phaseLabel').textContent='特殊地形 · '+nameOf(who);
      title=(myTurn?'':'等待'+nameOf(who))+'结算'+lName;
      detail=action?.detail||landOpts[0]?.detail||(cells.length?'选择标记地块或下拉菜单项。':'');
    }
    else if(seaPhase(s)){
      const task={'sea-dock':landTrader(who)?'放置仓库':'放置码头','sea-move':landTrader(who)?'移动商人':'移动船只','sea-trade':'结算贸易','sea-choice':'领取海商奖励'};
      $('phaseLabel').textContent='海洋商人 · '+nameOf(who);
      title=(myTurn?'':'等待'+nameOf(who))+(task[s.phase]||'海商行动');
      detail=action?.detail||marine[0]?.detail||(cells.length?'可选位置：'+cells.join('、')+'。':'');
    }
    else if(s.phase==='cult-spade'){
      $('phaseLabel').textContent='第 '+s.round+' 轮末 · '+nameOf(s.active);
      title=(myTurn?'轮末奖励铲':'等待'+nameOf(s.active)+'处理奖励铲')+' · 剩 '+s.cleanup.remaining+' 铲';
      detail=action?.detail||'奖励铲可改造地形，本次不建住宅、不购买额外铲。';
    }
    else if(s.phase==='cultists-reward'){
      $('phaseLabel').textContent='第 '+s.round+' 轮 · 教徒奖励';
      title=myTurn?'选择宗教轨道':'等待教徒选择宗教轨道';
      detail='已有邻居接受魔力，教徒可在一条宗教轨推进一格。';
    }
    else if(s.phase==='halfling-works' || workAction){
      $('phaseLabel').textContent='第 '+s.round+' 轮 · 半身人要塞';
      title=(myTurn?'要塞改造':'等待半身人改造')+' · 剩 '+s.halflingWorks.remaining+' 铲';
      detail=action?.detail||'可分配剩余铲数，至多付费建一座住宅；建宅后结束本次奖励。';
    }
    else if(s.phase==='darklings-convert'){
      $('phaseLabel').textContent='第 '+s.round+' 轮 · 黑暗族要塞';
      title=myTurn?'转换祭司':'等待黑暗族转换祭司';
      detail='每付 1 工人领取 1 祭司，上限 3 名，亦可不转换。';
    }
    else if (s.phase === 'done') {
      title = s.solo?'单人盒六轮结束':s.fireIce?expansionName(s.scenario)+'六轮结束':classic(s)?'基础六轮结束':six(s)?'六轮练习结束':'两轮练习结束';
      detail = s.finalScore ? s.finalScore.winners.map(nameOf).join('、')+(s.finalScore.winners.length>1?' 并列第一':' 获胜') :
        s.order.map(id => nameOf(id)+' '+s.players[id].vp+' 分').join('，')+'。';
      if (mode === 'local') { $('perform').disabled = false; $('perform').textContent='重新开局'; $('perform').onclick=restart; }
      else if (isHost()) {
        $('perform').disabled=netBusy || !connectionOK; $('perform').textContent='返回大厅再开一局';
        $('perform').onclick=()=>mutation('rematch',{revision:snap.revision});
      }
    } else if (mode === 'lan' && !connectionOK) {title='正在恢复连接';detail='连接恢复后将同步房主棋局。';}
    else if (mode === 'lan' && netBusy) { title='正在同步';detail='等待房主确认行动。'; }
    else if (who !== me) { title='等待'+nameOf(who)+(s.phase==='offer' ? '回应' : town ? '领取城镇板块' : favor ? '选择恩惠' : after ? '结束兑换' : '行动');detail=s.phase==='offer' ? '等待受益方决定是否获得魔力。' : town ? '已建城 · 待领 '+waiting.length+' 枚城镇板块。' : favor ? favorAt+' · 待领 '+s.pendingFavor.remaining+' 块。' : mode==='lan' ? '轮到对方行动。' : nameOf(who)+'正在考虑本轮行动。'; }
    else if(town) {title='城镇成立';detail=action?.detail||game.townTiles[townChoice]?.description||
      (gifts.length?'可先领取城镇板块或恩惠。':waiting.map(t=>t.cells.join(' · ')).join('；'));}
    else if (favor) {title=favorAt+'恩惠';detail=gift?(hasTowns(s)?gift.detail:favorText(s,gift.cmd.id)):'等待领取'+giftSource+'恩惠。';}
    else if (after) {title='行动后兑换';detail='主要行动已结算。可继续兑换资源或燃烧筹码，结束后交给下一席。';}
    else if (offer) {
      title=s.offer.amount>0?'接受 '+s.offer.amount+' 魔力？':'领取流动市集 1 钱币？';
      const srcNote=describeOfferSource(s);
      detail=(srcNote?srcNote+' ':'')+((accept&&campCoinOpt?accept.detail+' 亦可改为免费拿 1 钱币。':offerPrimary?.detail)||('获得魔力需要支付 '+s.offer.cost+' 分。'));
    } else if (tile) {
      title=tile.id+' · '+(terrain[tile.terrain]||tile.terrain);
      detail=action?action.detail+favorNote:'此地块没有可执行的行动。';
      if(action?.cmd.type==='stronghold')detail+=' 要塞：'+strongholdText(s,me);
    } else {
      title=cells.length ? '选择行动' : '选择资源行动或让过';
      detail=cells.length ? '可选择标记地块或公共魔力行动。' : '当前没有合法地图行动，可检查资源行动或让过。';
    }
    if(riverAction){title=riverAction.cell+' · 宣告河镇';detail=riverAction.detail;}
    $('actionTitle').textContent = title; $('actionDetail').textContent = detail;
    renderBotDigest(s);
    renderNextStepHint(s,{here,tileChoice,canPass});
    terms.annotate($('phaseLabel'));terms.annotate($('actionTitle'));terms.annotate($('actionDetail'));
  }
  function roundDisplay(s){
    const nameOf=id=>boardName(s,id);
    const ids=six(s)?s.roundTiles:[], tiles=window.FrontierRounds.tiles,track=$('roundTrack');
    const key=(ids.join(',')||'two')+(s.solo?.full?'|'+JSON.stringify(s.solo.roundFaces):'');
    const boardTitle=document.querySelector('.desk-title h2');
    if(s.solo)boardTitle.replaceChildren('单人盒 · ',playerLabel(s,s.solo.bot,make('span','term-word',nameOf(s.solo.bot))));
    else boardTitle.textContent=s.fireIce?expansionName(s.scenario):'边境商路';
    const modTags=(s.customMap?' · '+(mapNames[s.customMap]||s.customMap):'')+(s.landscapes?' · 特殊地形':'')+(s.fanFactions?' · 粉丝派系':'');
    $('scenarioTag').textContent=s.solo?[soloModes[s.solo.settings?.mode||'intro'],s.solo.settings?.secondHuman?'双真人':null,soloNames[s.solo.level],'局号 '+s.seed].filter(Boolean).join(' · '):s.fireIce?'六轮 · 局号 '+s.seed+modTags:s.scenario===drawMode?(editionNames[s.edition||'']+' · 局号 '+s.seed+modTags):classic(s)?'基础地图 · 自由开局':ids.length?'六轮练习 · 固定局面':'两轮练习';
    show('fireIceSummary',!!s.fireIce);
    if(s.fireIce){
      const summary=$('fireIceSummary'),id=s.fireIce.final,name=finalName(id,s.seed,s.solo?.settings?.mode||s.scenario);
      const label=window.FrontierTermData.lookup(id)?mark(make('span','term-word',name),id):name;
      summary.replaceChildren(mapNames[s.fireIce.map]+' · 终局：',label,' · '+(s.fireIce.variableOrder?'顺位：'+(s.turnOrder||s.order).map(nameOf).join(' → '):'固定顺位')+(s.landscapes?' · 已启用特殊地形':'')+(s.fanFactions?' · 已启用粉丝派系':''));
    }
    show('bonusSheet',!!s.bonus);
    if(s.bonus){
      $('bonusSheetList').replaceChildren(...s.bonus.pool.map(id=>{
        const a=cardInfo(id),row=make('li'),body=make('div'),owner=s.order.find(who=>s.bonus.held[who]===id||s.bonus.extraHeld?.[who]===id);
        row.dataset.bonus=id;mark(row,id);
        const title=make('strong','',a.name+' · ');
        title.append(owner?playerLabel(s,owner,make('span','',nameOf(owner))):'供应 '+s.bonus.coins[id]+' 币');
        body.append(title,make('small','',a.effect));
        row.append(sprite(id),body);return row;
      }));
    }
    if(track.dataset.tiles!==key){
      track.dataset.tiles=key;track.classList.toggle('six',!!ids.length);
      track.replaceChildren(make('span','','轮次'));
      for(let i=0;i<(ids.length||2);i++){
        if(i)track.append(make('i'));
        const n=make('b','',String(i+1).padStart(2,'0'));n.dataset.round=i+1;
        mark(n,roundId(s,i+1),{round:i+1,note:soloFace(s,ids[i],i+1)});track.append(n);
      }
      if(ids.length){
        $('roundSheetList').replaceChildren(...ids.map((id,i)=>{
          const a=cardInfo(id),row=make('li'),info=make('div');
          const scoring=window.FrontierTermData.lookup(id,{round:i+1,merchants:!!s.fleet});
          const effect=i===5?scoring.action+'第六轮无轮末奖励。':scoring.effect;
          info.append(make('strong','','第 '+(i+1)+' 轮 · '+a.name),make('small','',effect));
          const face=soloFace(s,id,i+1);mark(row,id,{round:i+1,note:face});if(face)info.append(make('small','',face));row.append(sprite(id),info);return row;
        }));
      }else{
        $('roundSheetList').replaceChildren(...[
          [1,'贸易站 +3 分','练习第 1 轮：每次升级贸易站 +3 分。'],
          [2,'住宅 +2 分','练习第 2 轮：每次建造住宅 +2 分；全员让过后结束练习。']
        ].map(([rNum,titleText,desc])=>{
          const row=make('li'),badge=make('span','round-practice-badge','R'+rNum),info=make('div');
          info.append(make('strong','','第 '+rNum+' 轮 · '+titleText),make('small','',desc));
          mark(row,roundId(s,rNum),{round:rNum});
          row.append(badge,info);return row;
        }));
      }
    }
    show('roundSheet',true);
    Array.from($('roundSheetList').children).forEach((li,i)=>{
      const active=i===s.round-1;
      if(ids.length && active)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
      if(active)li.dataset.activeRound='true';else delete li.dataset.activeRound;
    });
    const hasTT=s.order.includes('time-travelers') && ids.length===6;
    const ttPrev=hasTT?((s.round+4)%6)+1:0, ttNext=hasTT?(s.round%6)+1:0;
    for(const b of track.querySelectorAll('[data-round]')){
      const rNum=Number(b.dataset.round);
      if(rNum===s.round)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
      if(hasTT && (rNum===ttPrev || rNum===ttNext))b.dataset.ttActive='true';else delete b.dataset.ttActive;
    }
    const t=tiles[ids[s.round-1]],events={dwelling:'住宅','trading-post':'贸易站',monument:'要塞或圣所',spade:'每铲',town:'城镇',temple:'神庙'};
    $('roundScore').textContent=s.fleet?window.FrontierTermData.lookup(roundId(s,s.round),{merchants:true}).action:t?events[t.event]+' +'+t.vp+' 分':s.round===1?'贸易站 +3 分':'住宅 +2 分';
    mark($('roundScore'),roundId(s,s.round),{round:s.round,note:soloFace(s,ids[s.round-1],s.round)});
    show('finalLedger',!!s.finalScore);
    if(s.finalScore){
      $('finalRows').replaceChildren(...s.order.slice().sort((a,b)=>s.players[b].vp-s.players[a].vp).map(id=>{
        const f=s.finalScore.seats[id],row=make('article');row.dataset.finalSeat=id;
        row.append(playerLabel(s,id,make('strong','',nameOf(id))),make('b','',f.total+' 分'),
          make('small','','行动 '+f.base+' · 最大连通群 '+f.size+' 栋（+'+f.area+'） · 资源 +'+f.resources),
          make('small','',Object.entries(f.cults).map(([el,num])=>cultNames[el]+'教 +'+num).join(' · ')));
        const extra=s.finalScore.fireIce;
        if(extra)row.append(make('small','',finals[extra.tile]+' '+extra.values[id]+' · +'+f.fireIce+' 分'));
        return row;
      }));
    }
  }
  function render() {
    const s = current();
    trackOpponentMoves(s);
    syncBotSpeedUI();
    $('modeLocal').setAttribute('aria-pressed',mode==='local'); $('modeLan').setAttribute('aria-pressed',mode==='lan');
    show('difficultyField',mode==='local' && !offline.solo && offline.order.length===2 && localHumans.length===1); $('difficulty').value=botLevels[offline.order.find(id=>!localHumans.includes(id))]||difficulty;
    for(const o of $('difficulty').options)o.disabled=!isLevel(o.value);
    show('localSetup',mode==='local');
    show('newClassic',mode==='local');show('newFireIce',mode==='local'&&game.scenarios.includes(fireIce));
    show('newMerchants',mode==='local'&&game.scenarios.includes(seaOnly));show('newSolo',mode==='local'&&typeof game.initialSolo==='function');
    if($('saveMgrBtn'))show('saveMgrBtn',mode==='local');
    if($('llmConfigBtn')){
      show('llmConfigBtn',mode==='local'&&!!llmBot);
      if(llmConfig.enabled)$('llmConfigBtn').dataset.llmActive='true';else delete $('llmConfigBtn').dataset.llmActive;
    }
    $('undo').disabled = mode!=='local' || !offline.actions.length; $('restart').disabled = mode!=='local';
    roundDisplay(s);
    $('moves').textContent=running() ? '行动 '+s.actions.length : '开局棋盘预览';
    $('saveStatus').textContent=mode==='local' ? localStatus : message || (connectionOK ? '局域网 · '+(isHost()?'房主':'来宾')+' · '+nameOf(seat())+(snap?.persistent?' · 自动存档':'') : '局域网连接中');
    const log=$('logList'),lines=running()?s.log:['等待联机棋局开始。'];
    while(log.children.length>lines.length)log.lastElementChild.remove();
    lines.forEach((line,i)=>{
      const old=log.children[i];if(old?.textContent===line)return;
      const li=make('li','',line);terms.annotate(li);if(old)old.replaceWith(li);else log.append(li);
    });
    $('logList').scrollTop=$('logList').scrollHeight;
    drawPlayers(s); drawTurn(); drawEconomy(s); drawMarket(s); drawOverview(s); syncPanelFolds(s);
    window.FrontierFX?.notifyRender(s);
  }
  function showDialog() { if (!$('lanDialog').open) $('lanDialog').showModal(); }
  function closeDialog() { if ($('lanDialog').open) $('lanDialog').close(); }
  function draftCards(d,prefix=''){
    const el=$('draftDeck');el.replaceChildren(prefix);
    const ctx={merchants:hasSea(d.scenario),practice:false,hasTowns:true};
    for(const [key,label,term] of [['roundTiles','回合牌','term-round'],['bonusPool','奖励卷','term-bonus']]){
      el.append(mark(make('span','term-word',label),term,ctx),'：');
      d.deal[key].forEach((id,i)=>{
        if(i)el.append('、');
        el.append(mark(make('span','term-word',cardInfo(id).name),id,{...ctx,round:key==='roundTiles'?i+1:undefined}));
      });
      el.append('。');
    }
  }
  function drawFactionDraft(d,host){
    show('draftLobby',!!d);if(!d)return;
    const auction=!!d.auction;show('roomAuctionPane',auction);show('draftOrder',!auction);
    $('draftTitle').textContent=auction?'派系竞拍':'轮选派系';
    $('cancelDraft').textContent=auction?'取消竞拍':'取消轮选';
    if(auction){
      $('draftStatus').textContent=expansionName(d.scenario)+' · 局号 '+d.seed+' · '+mapNames[d.settings.map]+' · 终局：'+finalName(d.settings.final,d.seed,d.scenario);
      draftCards(d);
      show('pickForm',false);show('cancelDraft',host);$('cancelDraft').disabled=netBusy||!connectionOK;
      drawRoomAuction(d.auction,snap.seat,netBusy||!connectionOK,cmd=>mutation('auction-action',{revision:snap.revision,cmd}),previewContext(d.scenario));
      return;
    }
    const mine=d.active===snap.seat, list=$('pickFaction'),nr=id=>d.order.indexOf(id)+1;
    const expansion=expanded(d.scenario);
    $('draftStatus').textContent=(expansion?expansionName(d.scenario)+' · ':'')+editionNames[d.edition||'']+' · 局号 '+d.seed+' · 第 '+nr(d.active)+' 席'+(mine?'（本席）':'')+'选择派系';
    $('draftOrder').replaceChildren(...d.order.map(id=>{
      const row=make('li'),pick=d.picks[id];row.dataset.draftSeat=id;
      if(d.active===id)row.setAttribute('aria-current','step');
      if(pick)row.append(portrait(pick,{players:{[pick]:{startingTerrain:d.startTerrains?.[pick]}}}));
      const label=make('span','','第 '+nr(id)+' 席'+(id===snap.seat?' · 本席':'')+'：');
      if(pick)label.append(pickMark(make('span','term-word',nameOf(pick)),pick,previewContext(d.scenario)),
        (d.startTerrains?.[pick]?' · '+terrain[d.startTerrains[pick]]:'')+(pick==='ice-maidens'&&d.iceFavor?' · '+game.favors[d.iceFavor].name:''));
      else label.append(id===d.active?'选择中':'待轮选');
      row.append(label);return row;
    }));
    draftCards(d,expansion?mapNames[d.settings.map]+' · 终局：'+finalName(d.settings.final,d.seed,d.scenario)+' · '+(d.settings.variableOrder?'让过顺位':'固定顺位')+'。':'');
    show('pickForm',mine);show('cancelDraft',host);
    $('cancelDraft').disabled=netBusy || !connectionOK;
    if(mine){
      const available=d.available.join(',');
      if(list.dataset.ids!==available){list.replaceChildren(...d.available.map(id=>opt(id,nameOf(id)+' · '+(terrain[faction(id).terrain]||'自选地形'))));list.dataset.ids=available;}
      const ctx=previewContext(d.scenario);pickMark(list,list.value,ctx);candidateIndex($('pickApply'),[['faction',d.available]],ctx);
      const immediate=expansion && earlyTerrain.has(list.value);show('pickTerrainField',immediate);
      if(immediate){
        const sel=$('pickTerrain'),key=d.terrainChoices.join(',');
        if(sel.dataset.pool!==key){sel.replaceChildren(...d.terrainChoices.map(t=>opt(t,terrain[t])));sel.dataset.pool=key;}
        sel.disabled=netBusy||!connectionOK;
      }
      const favor=immediate&&list.value==='ice-maidens';show('pickFavorField',favor);
      if(favor){
        const sel=$('pickFavor');
        const choices=Object.getOwnPropertyNames(game.favors).filter(id=>hasSea(d.scenario)||!id.startsWith('ms-')).map(id=>game.favors[id]);
        if(sel.options.length!==choices.length)sel.replaceChildren(...choices.map(o=>opt(o.id,cultNames[o.element]+' +'+o.steps+' · '+o.name)));
        sel.disabled=netBusy||!connectionOK;$('pickFavorNote').textContent=game.favors[sel.value].description;mark(sel,sel.value,{hasTowns:true});
      }
      list.disabled=$('pickApply').disabled=netBusy || !connectionOK || !d.available.length;
    }
  }
  function drawBotPrefs(rows,enabled,expansion){
    const bots=rows.filter(r=>r.mode?.startsWith('ai.')),group=$('computerPrefsList');
    show('computerPrefs',enabled && !!bots.length);if(!enabled || !bots.length)return;
    const scenario=$('roomScenario').value,withFan=seeded(scenario)&&roomDeck.fanFactions();
    const signature=JSON.stringify([bots,netBusy,connectionOK,expansion,scenario,withFan]);
    if(group.dataset.signature===signature)return;group.dataset.signature=signature;
    group.replaceChildren(...bots.map(r=>{
      const row=make('label','bot-preference'),select=make('select');
      select.dataset.botSeat=r.id;select.setAttribute('aria-label',nameOf(r.id)+'席的电脑候选派系');
      select.title='轮选到本席时，如候选颜色已被占用，电脑改选剩余派系。';
      const baseIds=expansion?game.fireIceSeats:game.classicSeats;
      const fanPool=expansion?(game.fanSeats||game.fanBaseSeats||[]):(game.fanBaseSeats||[]);
      const ids=withFan?[...baseIds,...fanPool]:baseIds;
      select.replaceChildren(opt('auto','电脑自选'),...ids.map(id=>opt(id,nameOf(id))));
      select.value=ids.includes(r.preferredFaction)?r.preferredFaction:'auto';select.disabled=netBusy||!connectionOK;
      pickMark(select,select.value==='auto'?null:select.value,previewContext(scenario));
      select.onchange=()=>mutation('bot-faction',{revision:snap.revision,seat:r.id,faction:select.value});
      row.append(make('span','',nameOf(r.id)+'席'),select);return row;
    }));
  }
  function roomView() {
    if (!$('lanDialog').open) return;
    checkSoloRoom?.();
    const claimed = !!snap && !!token, host = claimed && isHost();
    const picking=claimed?snap.draft:null, lobby=claimed && !snap.started && !picking;
    drawFactionDraft(picking,host);
    const scenarios=snap?.scenarios || info?.scenarios || [];
    show('roomScenarioField',host && lobby && scenarios.length>1);
    for(const o of $('roomScenario').options)o.disabled=!scenarios.includes(o.value);
    if(scenarios.length&&!scenarios.includes($('roomScenario').value))$('roomScenario').value=scenarios[0];
    const rows = snap?.seats || info?.seats || [];
    const recover = !claimed && !token && served && info?.recoverSeat;
    const entry=!claimed && !token && served && !!info && !recover;
    const restored=!!(claimed?snap:info)?.restored, persistent=!!(claimed?snap:info)?.persistent;
    const joining=entry&&!info.started, canClaimHost=entry&&info.canHost&&!info.hostClaimed&&(joining||restored);
    const pending=entry&&restored&&info.hostClaimed&&Array.isArray(info.resumeSeats)?info.resumeSeats:[];
    const tickets=host&&restored&&snap.resumeCodes?Object.entries(snap.resumeCodes):[];
    show('roomSaveStatus',persistent);
    $('roomSaveStatus').textContent=persistent?(restored?'已载入房主存档 · 自动保存':'房主电脑自动保存进度'):'';
    show('recoverRoom',!!recover); $('recoverRoom').disabled=netBusy;
    $('recoverRoom').textContent=recover ? '恢复'+nameOf(recover)+'席位' : '恢复席位';
    show('fileHelp',!served); show('lobby',joining||canClaimHost||pending.length>0);
    const details=host&&(lobby||tickets.length>0);
    show('roomDetails',details);show('roomUrlField',details&&!!snap.joinUrls?.length);show('roomCodeField',host&&lobby);
    show('resumeTickets',tickets.length>0);show('resumeForm',pending.length>0);
    const signature=JSON.stringify([tickets,snap?.lineup]);
    if(signature!==ticketSignature){
      ticketSignature=signature;
      $('resumeCodes').replaceChildren(...tickets.map(([id,code])=>{
        const row=make('div'),assigned=snap.lineup?.[id],label=nameOf(id)+'席'+(assigned&&assigned!==id?' · '+nameOf(assigned):'');
        const value=make('dd','',code);value.dataset.seat=id;
        row.append(make('dt','',label),value);return row;
      }));
    }
    show('roomRoster',served && rows.length>0 && !picking);
    show('retryRoom',served && !connectionOK && (!info || !!token));
    show('hostRoom',canClaimHost);
    const hostSlot=roomHostSeat(claimed?snap:info);
    $('hostRoom').textContent=restored&&hostSlot?'领回'+nameOf(hostSlot)+'席（房主）':restored?'领回房主席位':'领取房主席位';
    $('hostRoom').disabled=netBusy;
    const opens=info?.openSeats || [];
    show('joinForm',joining && info.hostClaimed && opens.length>0);
    const opts=JSON.stringify([opens,pending]);
    if (opts!==infoSignature) {
      infoSignature=opts;
      const old=$('joinSeat').value;
      $('joinSeat').replaceChildren(...opens.map(id => opt(id,nameOf(id))));
      if (opens.includes(old)) $('joinSeat').value=old;
      const prior=$('resumeSeat').value;
      $('resumeSeat').replaceChildren(...pending.map(id=>opt(id,nameOf(id)+'席')));
      if(pending.includes(prior))$('resumeSeat').value=prior;
    }
    $('resumeRoom').disabled=netBusy||pending.length===0;
    $('joinRoom').disabled=netBusy; const startOK=host && lobby && rows.filter(s=>s.mode!=='closed').length>=2 && !rows.some(s=>s.mode==='open');
    const selection=$('roomScenario').value,deal=host && lobby && scenarios.includes(selection) && seeded(selection),expansion=deal && expanded(selection);
    roomFi.render(expansion,roomDeck.seed(),roomView);
    const auction=expansion&&roomFi.auction();
    const original=rows.filter(r=>r.mode!=='closed').map(r=>r.id),pickFirst=deal && !auction && snap.canChooseStarter;
    show('roomFirstField',!!pickFirst);
    if(pickFirst && original.length)selectStarter('roomFirst',original,nameOf(original[0])+'席（默认）');
    const drawOK=roomDeck.render(deal,rotateFirst(original,pickFirst?$('roomFirst').value:''),roomView,snap?.editions||info?.editions||[]);
    show('roomDraftField',deal && !!snap.canDraft && !expansion);
    drawBotPrefs(rows,deal && !auction && snap.canDraft && snap.canPrefer && (expansion||$('roomDraft').checked),hasFire(selection));
    show('startRoom',host && lobby); $('startRoom').disabled=netBusy || !connectionOK || !startOK || !drawOK;
    const plus=soloRoomAvailable(),visitors=soloGuests().length;
    show('roomSoloPlus',plus);$('roomSoloPlus').disabled=!plus||netBusy||!connectionOK||visitors!==1;
    show('roomSoloNote',plus);
    $('roomSoloNote').textContent=visitors>1?'此变体仅容纳房主与一名访客。':visitors===0?'等待一名访客入席。':'房主与访客各操控一席，简朴族为第三席。';
    show('leaveRoom',lobby && !host); $('leaveRoom').disabled=netBusy || !connectionOK;
    $('startRoom').title=startOK ? '' : '等待所有开放席位加入，或将空席改为电脑或关闭。';
    if (details) {
      $('roomCode').textContent=lobby?snap.code || '':'';
      $('roomUrls').replaceChildren(...(snap.joinUrls||[]).map(url=>make('div','',url)));
    } else { $('roomCode').textContent=''; $('roomUrls').replaceChildren(); }
    const sig=JSON.stringify([rows,host,!!snap?.started,!!picking,snap?.lineup,netBusy,connectionOK]);
    if (sig!==roomSignature) {
      roomSignature=sig;
      $('seatsConfig').replaceChildren(...rows.map(r => {
        const line=make('div','roster-row'), assigned=snap?.lineup?.[r.id]||r.id;
        const label=r.mode==='automa'?(snap?.state?.solo?.label||'简朴族'):nameOf(assigned);
        const name=make('span','',label+(r.id===snap?.seat ? ' · 本席' : ''));
        // Lobby IDs denote seats. Only a running game's lineup identifies a faction.
        if(snap?.started&&snap.state)playerLabel(snap.state,assigned,name);
        line.append(sprite(color(snap?.state,assigned)+'-dwelling'),name);
        if (host && !snap.started && !['host','human'].includes(r.mode)) {
          const select=make('select');
          select.dataset.seat=r.id;select.setAttribute('aria-label',nameOf(r.id)+'席位');
          select.append(...['open',...(snap.difficulties||['easy','standard']).map(v=>'ai.'+v).filter(v=>modeNames[v]),'closed'].map(m=>opt(m,modeNames[m])));
          select.value=r.mode;select.disabled=netBusy || !connectionOK;
          select.onchange=()=>mutation('config',{revision:snap.revision,seat:r.id,mode:select.value});
          line.append(select);
        } else if (host && !snap.started && r.mode==='human') {
          const group=make('small','',modeNames[r.mode]), release=make('button','release-seat','移出');
          release.dataset.release=r.id; release.type='button'; release.disabled=netBusy || !connectionOK;
          release.setAttribute('aria-label','移出'+nameOf(r.id)+'席玩家');
          release.onclick=()=>{if (confirm('移出'+nameOf(r.id)+'席玩家并开放席位？现有连接将失效。')) mutation('release',{revision:snap.revision,seat:r.id});};
          group.append(release);line.append(group);
        } else line.append(make('small','',modeNames[r.mode]));
        return line;
      }));
    }
    let text = message;
    if (!text) {
      if (!served) text='当前为离线文件。';
      else if (tickets.length) text='请将各席的一次性恢复码分别交给对应的玩家。';
      else if (claimed) text=picking?'已锁定席位，按座次选择不同地形颜色的派系。':snap.started ? '联机对局进行中。' : host ? '配置真人与电脑席位，邀请同网段设备加入。' : '已加入，等待房主开始。';
      else if (!info) text='正在连接房主服务。';
      else if (recover) text='此浏览器有已加入的席位，可恢复到当前'+(info.started ? '棋局。' : '大厅。');
      else if (restored && !info.hostClaimed) text=info.canHost?'存档已就绪，可从本机领回房主席位。':'存档已就绪，等待房主领回席位。';
      else if (pending.length) text='选择原席位，输入房主提供的本席恢复码。';
      else if (info.started) text='房间已开始，当前标签没有已加入的席位。';
      else if (!info.hostClaimed) text=info.canHost ? '从本机领取房主席位，建立多人对局。' : '等待房主领取席位。';
      else text=opens.length ? '选择开放席位并输入房间配对码。' : '暂时没有开放席位。';
    }
    $('lanStatus').textContent=text;
  }
  async function api(path,body,auth) {
    const headers={}; if (body) headers['Content-Type']='application/json';
    if (auth && token) headers.Authorization='Bearer '+token;
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),8000);
    try {
      const response=await fetch('/api/'+path,{method:body ? 'POST':'GET',headers,body:body ? JSON.stringify(body) : undefined,
        credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
      const data=await response.json().catch(()=>({}));
      if (!response.ok || (!data.protocol && !data.left && !Array.isArray(data.seats))) {
        const error=Error(data.error || '此地址没有可用的房主服务。');error.status=response.status;throw error;
      }
      return data;
    } finally {clearTimeout(timer);}
  }
  function applySnapshot(data) {
    if (snap && data.revision<snap.revision) return;
    const changed=!snap || data.revision!==snap.revision || !connectionOK;
    const starting=data.started && !snap?.started, returning=!data.started && snap?.started, pickStart=data.draft && !snap?.draft;
    snap=data; connectionOK=true;
    if (changed) { clearSelection(); render(); }
    if (starting) {
      closeRoomSolo();
      if(data.restored&&data.resumeCodes&&Object.keys(data.resumeCodes).length)showDialog();else closeDialog();
    }
    if (returning || pickStart) { showDialog(); roomView(); }
  }
  function clearSeat(expired=false) {
    closeRoomSolo();
    token=null; snap=null; info=null; connectionOK=false; roomSignature='';
    session.write(seatKey,null); session.write(modeKey,expired?'lan':'local'); mode='local'; stopBot(); showDialog(); clearSelection();
  }
  function errText(error) {return error.status ? error.message : '连接中断，正在重试。';}
  async function poll() {
    if (!served || polling || netBusy || (!(mode==='lan' && token) && !$('lanDialog').open)) return;
    const epoch=generation, auth=mode==='lan' && !!token;
    polling=true;
    try {
      const data=await api(auth ? 'state':'info',null,auth);
      if (epoch!==generation || netBusy) return;
      if (auth) {
        const needsRender=!connectionOK || message==='连接中断，正在重试。';
        if (needsRender) message='';
        applySnapshot(data); if (needsRender) render();
      } else { info=data; if (!errorNotice() || message==='原席位凭证已失效。') message=''; }
    } catch(error) {
      if (epoch!==generation || netBusy) return;
      if (auth && [401,403].includes(error.status)) { clearSeat(true);message='原席位凭证已失效。'; }
      else { connectionOK=false; if (!auth) info=null; message=errText(error); }
      render();
    } finally { if (epoch===generation) polling=false; roomView(); }
  }
  function errorNotice() { return message && message!=='连接中断，正在重试。'; }
  async function mutation(path,body,auth=!!token) {
    if (netBusy || !served) return;
    if (['host','join','recover','resume-seat'].includes(path) && !session.write(modeKey,session.read(modeKey)||'lan')) {
      message='浏览器未开放会话存储。请允许此站点保存席位后再加入。';roomView();return;
    }
    const epoch=++generation; polling=false; netBusy=true; message=''; roomView(); render();
    try {
      const data=await api(path,body,auth);
      if (epoch!==generation) return;
      if (data.left) { clearSeat();message='席位已退出，可重新加入。'; }
      else {
        if (data.token) {
        token=data.token; session.write(seatKey,token); session.write(modeKey,'lan');
        mode='lan'; stopBot(); $('joinCode').value='';$('resumeCode').value='';
        }
        applySnapshot(data);
      }
    } catch(error) {
      if (epoch!==generation) return;
      message=errText(error);
      if (error.status===401 && auth) {clearSeat(true);message='原席位凭证已失效。';}
      else if (!error.status) connectionOK=false;
    } finally {
      if (epoch===generation) {netBusy=false;render();roomView();await poll();}
    }
  }
  function openRoom() {
    clearSelection();stopBot();roomDismissed=false; message='';showDialog();
    if (served && token) { if (mode!=='lan') connectionOK=false;mode='lan'; stopBot(); session.write(modeKey,'lan'); }
    render(); roomView(); poll();
  }
  $('modeLocal').onclick=goLocal;
  $('modeLan').onclick=openRoom;
  $('closeRoom').onclick=()=>closeDialog();
  $('lanDialog').addEventListener('close',()=>{roomDismissed=true;if(mode==='local')scheduleBot();});
  $('retryRoom').onclick=()=>{message='';poll();};
  $('hostRoom').onclick=()=>mutation('host',{},false);
  $('recoverRoom').onclick=()=>mutation('recover',{},false);
  $('joinForm').onsubmit=e=>{e.preventDefault();const code=$('joinCode').value.trim(), id=$('joinSeat').value;if(code && id) mutation('join',{code,seat:id},false);};
  $('resumeForm').onsubmit=e=>{e.preventDefault();const seat=$('resumeSeat').value,code=$('resumeCode').value.trim().toLowerCase();if(info?.resumeSeats?.includes(seat)&&/^[0-9a-f]{12}$/.test(code))mutation('resume-seat',{seat,code},false);};
  $('roomScenario').onchange=roomView;
  $('roomFirst').onchange=roomView;
  $('roomSoloPlus').onclick=()=>setupSolo(true);
  $('roomDraft').onchange=roomView;
  $('pickFaction').onchange=$('pickFavor').onchange=roomView;
  $('pickForm').onsubmit=e=>{e.preventDefault();if(snap?.draft?.active===snap.seat && snap.draft.available.includes($('pickFaction').value))mutation('pick-faction',{revision:snap.revision,faction:$('pickFaction').value,...(!$('pickTerrainField').hidden?{terrain:$('pickTerrain').value}:{}),...(!$('pickFavorField').hidden?{favor:$('pickFavor').value}:{})});};
  $('cancelDraft').onclick=()=>{if(isHost() && snap.draft && confirm('取消本次派系分配并返回大厅？现有席位保留。'))mutation('cancel-draft',{revision:snap.revision});};
  $('startRoom').onclick=()=>{
    const scenario=$('roomScenarioField').hidden?'frontier-two-rounds':$('roomScenario').value;
    const withLands=seeded(scenario) && roomDeck.landscapes(), withFan=seeded(scenario) && roomDeck.fanFactions();
    const customMap=scenario===drawMode && roomDeck.baseMap()!=='original'?roomDeck.baseMap():null;
    const extraFlags={...(customMap?{map:customMap}:{}),...(withLands?{landscapes:true}:{}),...(withFan?{fanFactions:true}:{})};
    const roomSettings=expanded(scenario)?{...roomFi.value(),...extraFlags}:Object.keys(extraFlags).length?extraFlags:undefined;
    mutation('start',{revision:snap.revision,...(scenario==='frontier-two-rounds'?{}:{scenario}),...(seeded(scenario)?{seed:roomDeck.seed()}:{}),
      ...(seeded(scenario) && roomDeck.edition()?{edition:roomDeck.edition()}:{}),...(roomSettings?{settings:roomSettings}:{}),
      ...(hasFire(scenario) && roomFi.auction()?{auction:true}:expanded(scenario) || (!$('roomDraftField').hidden && $('roomDraft').checked)?{draft:true}:{}),...(!$('roomFirstField').hidden && $('roomFirst').value?{firstSeat:$('roomFirst').value}:{})});
  };
  $('leaveRoom').onclick=()=>{if (confirm('退出当前席位并开放给其他玩家？')) mutation('leave',{revision:snap.revision});};
  $('choice').onchange=()=>{choiceIndex=Number($('choice').value);drawTurn();};
  $('fireIceAction').onchange=drawTurn;
  $('landscapeAction').onchange=drawTurn;
  $('seaAction').onchange=drawTurn;
  $('factionCultTrack').onchange=drawTurn;
  $('darkConvertCount').onchange=drawTurn;
  $('favorChoice').onchange=()=>{favorChoice=$('favorChoice').value;townChoice='';townSummit='';selected=null;choiceIndex=0;drawTurn();};
  $('riverTownPick').onchange=()=>{if($('riverTownPick').value)selectCell($('riverTownPick').value);else{selected=null;choiceIndex=0;drawTurn();}};
  $('townChoice').onchange=()=>{townChoice=$('townChoice').value;townSummit='';favorChoice='';selected=null;choiceIndex=0;drawTurn();};
  $('townSummit').onchange=()=>{townSummit=$('townSummit').value;drawTurn();};
  $('favorActionTrack').onchange=()=>{favorTrack=$('favorActionTrack').value;drawEconomy(current());};
  $('zoomOut').onclick=()=>setMapZoom(zoomIndex-1);$('zoomIn').onclick=()=>setMapZoom(zoomIndex+1);
  $('mapFit').onclick=()=>setMapZoom(0);
  const mapView=$('mapWindow');
  mapView.addEventListener('wheel',e=>{
    if($('mapZoom').hidden || !(e.ctrlKey || e.metaKey))return;
    e.preventDefault();
    setMapZoom(zoomIndex + (e.deltaY < 0 ? 1 : -1));
  },{passive:false});
  mapView.onpointerdown=e=>{
    panMoved=false;
    if(e.pointerType==='mouse' && ((zoomIndex && e.button===0) || (zoomIndex && e.button===1))){
      if(e.button===1)e.preventDefault();
      panStart={x:e.clientX,y:e.clientY,left:mapView.scrollLeft,top:mapView.scrollTop,id:e.pointerId};
    }
  };
  mapView.onpointermove=e=>{
    if(!panStart || panStart.id!==e.pointerId)return;
    const dx=e.clientX-panStart.x,dy=e.clientY-panStart.y;
    if(!panMoved && Math.hypot(dx,dy)<5)return;
    if(!panMoved){mapView.setPointerCapture(e.pointerId);mapView.classList.add('dragging');panMoved=true;}
    mapView.scrollLeft=panStart.left-dx;mapView.scrollTop=panStart.top-dy;e.preventDefault();
  };
  function endPan(){panStart=null;mapView.classList.remove('dragging');}
  window.addEventListener('pointerup',endPan);mapView.onpointercancel=endPan;
  mapView.addEventListener('click',e=>{if(panMoved){e.stopPropagation();panMoved=false;}},true);
  $('bonusCultTrack').onchange=()=>{bonusTrack=$('bonusCultTrack').value;drawEconomy(current());};
  $('bonusPick').onchange=()=>{scrollChoice=$('bonusPick').value;drawTurn();drawMarket(current());};
  $('cultCancel').onclick=()=>{
    const old=priestChoice;priestChoice=null;drawTurn();drawCult(current());
    if(old)$('cultBoard').querySelector('[data-order="'+old.id+'"] [data-slot="'+old.slot+'"]')?.focus({preventScroll:true});
  };
  $('cultAfter').onchange=()=>{$('afterChoice').checked=$('cultAfter').checked;};
  $('afterChoice').onchange=()=>{$('cultAfter').checked=$('afterChoice').checked;};
  $('riverCancel').onclick=()=>{const id=draft?.id;clearSelection();drawTurn();drawEconomy(current());
    (['engineer-bridge','architects-bridge','atlanteans-bridge'].includes(id)?$('engineerBridge'):(id==='giants-spades'||id==='selkies-spade')?$('giantSpades'):id==='bonus-spade'?$('bonusSpade'):$('publicPowers').querySelector('[data-power="'+id+'"]'))?.focus();};
  $('riverPrimary').onchange=e=>{if(validDraft()){if(quote(current()).gains)draft.gain=e.target.value;else selectFirst(e.target.value);drawDraft(current());}};
  $('riverTerrain').onchange=e=>{if(validDraft()){Object.assign(draft,{terrain:e.target.value,build:false,second:'',secondTerrain:'',variant:''});drawDraft(current());}};
  $('riverBuild').onchange=e=>{if(validDraft()){draft.build=e.target.checked;draft.variant='';drawDraft(current());}};
  if($('riverVariant'))$('riverVariant').onchange=e=>{if(validDraft()){draft.variant=e.target.value;drawDraft(current());}};
  $('riverSecondary').onchange=e=>{if(validDraft()){draft.second=e.target.value;draft.secondTerrain='';draft.variant='';drawDraft(current());}};
  $('riverSecondTerrain').onchange=e=>{if(validDraft()){draft.secondTerrain=e.target.value;draft.variant='';drawDraft(current());}};
  $('engineerBridge').onclick=()=>beginDraft('engineer-bridge');
  $('convertChoice').onchange=()=>{selectedExchange=$('convertChoice').value;drawEconomy(current());};
  $('convertApply').onclick=()=>economicChoice('convert',selectedExchange);
  $('burnPower').onclick=()=>economicChoice('burn');
  $('waiveReward').onchange=()=>drawEconomy(current());
  $('localSetup').onclick=()=>offline.solo?setupSolo():setupLocal();
  function closeRoomSolo(){
    if(checkSoloRoom&&$('soloDialog').open)$('soloDialog').close();
    checkSoloRoom=null;
  }
  $('newSolo').onclick=()=>setupSolo();$('closeSolo').onclick=()=>$('soloDialog').close();
  $('soloDialog').addEventListener('cancel',e=>{if(checkSoloRoom&&netBusy)e.preventDefault();});
  $('soloDialog').addEventListener('close',()=>{if(!$('soloDialog').open){checkSoloRoom=null;if(mode==='local')scheduleBot();}});
  $('newClassic').onclick=()=>setupLocal(true);
  $('newFireIce').onclick=()=>setupLocal(fireIce);
  $('newMerchants').onclick=()=>setupLocal(seaOnly);
  $('localAuctionCancel').onclick=()=>{if(confirm('取消竞拍并保留原棋局？')){bidding=null;persistBid();$('localDialog').close();}};
  $('closeLocal').onclick=()=>$('localDialog').close();
  $('localDialog').addEventListener('close',scheduleBot);
  $('difficulty').onchange=()=>{difficulty=isLevel($('difficulty').value)?$('difficulty').value:'standard';
    if(offline.order.length===2 && localHumans.length===1)botLevels[offline.order.find(id=>id!==human)]=difficulty;
    saveLocal();render();scheduleBot();};
  if($('llmConfigBtn')){
    const readLlmForm=()=>llmBot.normalizeConfig({
      enabled:$('llmEnabled').checked,endpoint:$('llmEndpoint').value,apiKey:$('llmApiKey').value,
      model:$('llmModel').value,timeoutMs:Number($('llmTimeout').value)
    });
    $('llmConfigBtn').onclick=()=>{
      if(!llmBot)return;
      stopBot();
      $('llmEnabled').checked=!!llmConfig.enabled;
      $('llmEndpoint').value=llmConfig.endpoint;
      $('llmApiKey').value=llmConfig.apiKey;
      $('llmModel').value=llmConfig.model;
      $('llmTimeout').value=String(llmConfig.timeoutMs);
      $('llmStatus').textContent=llmConfig.enabled?'当前已启用大模型接管「困难」电脑席位。':'当前使用内置离线困难 AI。';
      $('llmDialog').showModal();
    };
    $('closeLlm').onclick=()=>$('llmDialog').close();
    $('llmDialog').addEventListener('close',()=>{if(mode==='local')scheduleBot();});
    $('llmTestBtn').onclick=async()=>{
      $('llmTestBtn').disabled=true;
      $('llmStatus').textContent='正在测试接口连接…';
      const res=await llmBot.ping(readLlmForm());
      $('llmTestBtn').disabled=false;
      $('llmStatus').textContent=res.ok?'连接成功，返回预览：'+res.preview:'连接失败：'+res.error;
    };
    $('llmForm').onsubmit=e=>{
      e.preventDefault();
      saveLlmConfig(readLlmForm());
      $('llmDialog').close();
      localStatus=llmConfig.enabled?'已启用大模型 AI（'+llmConfig.model+'）':'已切换为内置离线 AI';
      render();
    };
  }
  if($('saveMgrBtn') && $('saveDialog')){
    const setSaveNotice=(msg,isErr=false)=>{
      const el=$('saveDialogStatus');if(!el)return;
      el.textContent=msg||'';
      if(isErr)el.dataset.error='true';else delete el.dataset.error;
    };
    const copyTextWithFallback=async code=>{
      const box=$('saveCodeInput');
      if(box){box.value=code;box.focus();box.select();}
      try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(code);return true;}}catch{}
      try{return document.execCommand('copy');}catch{return false;}
    };
    const renderSaveDialog=(notice='',isErr=false)=>{
      $('saveCurrentInfo').textContent='当前桌面进度：'+describeSaveState(offline,human);
      setSaveNotice(notice,isErr);
      const all=readSaveSlots();
      const autoSlot=all.find(x=>x.id==='auto-backup');
      const manualSlots=all.filter(x=>x.id!=='auto-backup');
      const slots=autoSlot?[autoSlot,...manualSlots]:manualSlots;
      $('saveSlotCount').textContent='（共 '+slots.length+' 份）';
      const list=$('saveSlotList');
      if(!slots.length){
        list.replaceChildren(make('li','save-slot-empty','暂无本机存档。输入备注名点「保存新档」即可留存当前残局；开新局时也会自动保留上一局备份。'));
        return;
      }
      list.replaceChildren(...slots.map(slot=>{
        const li=make('li','save-slot-item');
        li.dataset.slotId=slot.id;
        if(slot.auto)li.dataset.auto='true';
        const head=make('div','save-slot-head');
        const titleEl=make('strong','save-slot-title',slot.auto?'[自动备份] '+slot.title.replace(/^上一局进度备份 · /,''):slot.title);
        const timeEl=make('small','save-slot-time',slot.savedAt||'');
        head.append(titleEl,timeEl);
        const metaEl=make('small','save-slot-meta',slot.summary||'');
        const actions=make('div','save-slot-actions');
        const loadBtn=make('button','primary save-btn-load','载入');loadBtn.type='button';
        loadBtn.onclick=()=>{
          try{
            const u=unpackLocalSave(slot);
            if(offline.actions.length>0 && !confirm('载入「'+slot.title+'」？（当前桌面进度将自动留存在备份槽位）'))return;
            applyUnpackedSave(u,slot.title);
            $('saveDialog').close();
          }catch(err){setSaveNotice('该存档无法载入：'+(err.message||'数据损坏'),true);}
        };
        actions.append(loadBtn);
        if(!slot.auto){
          const overBtn=make('button','secondary save-btn-overwrite','覆盖');overBtn.type='button';
          overBtn.onclick=()=>{
            if(!confirm('用当前桌面进度覆盖槽位「'+slot.title+'」？'))return;
            const next=readSaveSlots().map(x=>x.id===slot.id?{...x,savedAt:formatSaveTime(),summary:describeSaveState(offline,human),packet:currentLocalPacket()}:x);
            writeSaveSlots(next);
            renderSaveDialog('已覆盖更新槽位「'+slot.title+'」。');
          };
          actions.append(overBtn);
        }
        const expBtn=make('button','secondary save-btn-export','导出');expBtn.type='button';
        expBtn.onclick=()=>{downloadSaveFile(slot.title,slot.summary,slot.packet);setSaveNotice('已导出文件：'+slot.title);};
        const copyBtn=make('button','secondary save-btn-copy','复制码');copyBtn.type='button';
        copyBtn.onclick=async()=>{
          const code=encodeSaveCode({kind:'tm-local-save',version:1,title:slot.title,savedAt:slot.savedAt,packet:slot.packet});
          const ok=await copyTextWithFallback(code);
          setSaveNotice(ok?'已复制「'+slot.title+'」的存档码。':'已生成存档码至下方文本框，请按 Ctrl+C 复制。');
        };
        const delBtn=make('button','secondary save-btn-delete','删除');delBtn.type='button';
        delBtn.onclick=()=>{
          if(!confirm('确认删除存档「'+slot.title+'」？'))return;
          writeSaveSlots(readSaveSlots().filter(x=>x.id!==slot.id));
          renderSaveDialog('已删除存档「'+slot.title+'」。');
        };
        actions.append(expBtn,copyBtn,delBtn);
        li.append(head,metaEl,actions);
        return li;
      }));
    };
    const saveEntryToSlots=(title,packet,summary)=>{
      const all=readSaveSlots();
      const autoSlot=all.find(x=>x.id==='auto-backup');
      const manual=all.filter(x=>x.id!=='auto-backup');
      const entry={
        id:'slot-'+Date.now()+'-'+Math.random().toString(36).slice(2,6),
        auto:false,
        title,
        savedAt:formatSaveTime(),
        summary,
        packet,
      };
      const merged=autoSlot?[autoSlot,entry,...manual]:[entry,...manual];
      return writeSaveSlots(merged);
    };
    $('saveMgrBtn').onclick=()=>{
      if(mode!=='local')return;
      stopBot();
      $('saveSlotName').value=defaultSaveTitle(offline,human);
      $('saveCodeInput').value='';
      renderSaveDialog('');
      $('saveDialog').showModal();
    };
    $('closeSaveDialog').onclick=()=>$('saveDialog').close();
    $('saveDialog').addEventListener('close',()=>{if(mode==='local')scheduleBot();});
    $('saveCreateForm').onsubmit=e=>{
      e.preventDefault();
      const title=$('saveSlotName').value.trim()||defaultSaveTitle(offline,human);
      const ok=saveEntryToSlots(title,currentLocalPacket(),describeSaveState(offline,human));
      if(ok)renderSaveDialog('已保存至槽位「'+title+'」。');
      else renderSaveDialog('浏览器存储空间不足，可使用下方「导出当前为文件」。',true);
    };
    $('exportCurrentFileBtn').onclick=()=>{
      const title=$('saveSlotName').value.trim()||defaultSaveTitle(offline,human);
      downloadSaveFile(title,describeSaveState(offline,human),currentLocalPacket());
      setSaveNotice('已导出当前棋局文件：'+title);
    };
    $('copyCurrentCodeBtn').onclick=async()=>{
      const title=$('saveSlotName').value.trim()||defaultSaveTitle(offline,human);
      const code=encodeSaveCode({kind:'tm-local-save',version:1,title,savedAt:formatSaveTime(),packet:currentLocalPacket()});
      const ok=await copyTextWithFallback(code);
      setSaveNotice(ok?'已复制当前存档码，可直接粘贴保存或发给朋友。':'已生成存档码至下方文本框，请按 Ctrl+C 复制。');
    };
    $('importSaveFileBtn').onclick=()=>$('importSaveFileInput').click();
    $('importSaveFileInput').onchange=async e=>{
      const file=e.target.files?.[0];
      e.target.value='';
      if(!file)return;
      try{
        const text=await file.text();
        const u=unpackLocalSave(decodeSaveCode(text));
        const label=u.title||file.name.replace(/\.tmsave\.json$|\.json$/i,'')||defaultSaveTitle(u.restored,u.human);
        if(offline.actions.length>0 && !confirm('导入并载入文件「'+label+'」？（当前桌面进度将自动留存在备份槽位）'))return;
        saveEntryToSlots(label,u.packet,describeSaveState(u.restored,u.human));
        applyUnpackedSave(u,label);
        $('saveDialog').close();
      }catch(err){setSaveNotice('文件导入失败：'+(err.message||'非有效存档文件'),true);}
    };
    $('loadCodeBtn').onclick=()=>{
      try{
        const u=unpackLocalSave(decodeSaveCode($('saveCodeInput').value));
        const label=u.title||defaultSaveTitle(u.restored,u.human);
        if(offline.actions.length>0 && !confirm('载入粘贴的存档「'+label+'」？（当前桌面进度将自动留存在备份槽位）'))return;
        applyUnpackedSave(u,label);
        $('saveDialog').close();
      }catch(err){setSaveNotice('载入失败：'+(err.message||'存档码格式有误'),true);}
    };
    $('saveCodeToSlotBtn').onclick=()=>{
      try{
        const u=unpackLocalSave(decodeSaveCode($('saveCodeInput').value));
        const label=u.title||$('saveSlotName').value.trim()||defaultSaveTitle(u.restored,u.human);
        saveEntryToSlots(label,u.packet,describeSaveState(u.restored,u.human));
        renderSaveDialog('已将粘贴存档存入槽位「'+label+'」。');
      }catch(err){setSaveNotice('存入失败：'+(err.message||'存档码格式有误'),true);}
    };
  }
  $('restart').onclick=restart; $('undo').onclick=undo;
  window.addEventListener('keydown',e=>{
    if($('mapZoom').hidden||e.ctrlKey||e.metaKey||e.altKey)return;
    if($('localDialog').open||$('soloDialog').open||$('lanDialog').open||$('llmDialog')?.open||$('saveDialog')?.open)return;
    const tag=document.activeElement?.tagName;
    if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA')return;
    if(e.key===']'||e.key==='='||e.key==='+'){e.preventDefault();setMapZoom(zoomIndex+1);}
    else if(e.key==='['||e.key==='-'){e.preventDefault();setMapZoom(zoomIndex-1);}
    else if(e.key==='0'&&zoomIndex>0){e.preventDefault();setMapZoom(0);}
  });
  window.addEventListener('resize',()=>{syncSheetResponsive();});
  window.addEventListener('pagehide',()=>{stopBot();clearInterval(pollTimer);});
  window.addEventListener('pageshow',event=>{if(event.persisted){scheduleBot();startPolling();poll();}});
  function startPolling() {clearInterval(pollTimer);if(served) pollTimer=setInterval(poll,1100);}
  document.querySelectorAll('img[data-art]').forEach(img=>{img.src=art.url(img.dataset.art);});
  for(const [selector,id] of [
    ['#bonusSheet summary,#bonusLabel,#bonusSpadeField > span,#bonusCultField label','term-bonus'],
    ['#roundSheet summary','term-round'],['#townSupply summary,#townLegend','term-town'],['#favorSupply summary,#favorMarket summary','term-favor'],
    ['#cultTitle','term-order'],['#powerTitle','term-power'],['#burnPower','term-burn'],['#pass','term-pass']
  ])document.querySelectorAll(selector).forEach(el=>mark(el,id));
  if($('toggleSheets'))$('toggleSheets').onclick=()=>{
    const s=current(),cBox=$('cultSection');
    const sideKeys=['round',...((cBox && !cBox.hidden)?['cult']:[]),'order','action'];
    const next=!sideKeys.every(k=>!!panelFolds[k]);
    for(const k of sideKeys)panelFolds[k]=next;
    savePanelFolds();
    syncPanelFolds(s);
  };
  if($('toggleRoundPanel'))$('toggleRoundPanel').onclick=e=>{e.stopPropagation();setPanelFold('round',!panelFolds.round);};
  if($('roundPanel'))$('roundPanel').onclick=e=>{if(panelFolds.round && !e.target.closest('button'))setPanelFold('round',false);};
  if($('toggleCultPanel'))$('toggleCultPanel').onclick=e=>{e.stopPropagation();setPanelFold('cult',!panelFolds.cult);};
  if($('cultSection'))$('cultSection').onclick=e=>{if(panelFolds.cult && !e.target.closest('button'))setPanelFold('cult',false);};
  if($('toggleOrderPanel'))$('toggleOrderPanel').onclick=e=>{e.stopPropagation();setPanelFold('order',!panelFolds.order);};
  if($('toggleProjBtn'))$('toggleProjBtn').onclick=e=>{e.stopPropagation();setPanelFold('proj',!panelFolds.proj);};
  if($('orderSection'))$('orderSection').onclick=e=>{if(panelFolds.order && !e.target.closest('button'))setPanelFold('order',false);};
  if($('toggleActionPanel'))$('toggleActionPanel').onclick=e=>{e.stopPropagation();setPanelFold('action',!panelFolds.action);};
  if($('actionPanel'))$('actionPanel').onclick=e=>{if(panelFolds.action && !e.target.closest('button'))setPanelFold('action',false);};
  if($('toggleAdviceBox'))$('toggleAdviceBox').onclick=e=>{e.stopPropagation();setPanelFold('advice',!panelFolds.advice);};
  if($('nextStepBox'))$('nextStepBox').onclick=e=>{if(panelFolds.advice && !e.target.closest('button'))setPanelFold('advice',false);};
  if($('toggleBotDigest'))$('toggleBotDigest').onclick=e=>{e.stopPropagation();setPanelFold('digest',!panelFolds.digest);};
  if($('botDigestBox'))$('botDigestBox').onclick=e=>{if(panelFolds.digest && !e.target.closest('button'))setPanelFold('digest',false);};
  if($('botSpeedBtn'))$('botSpeedBtn').onclick=()=>cycleBotSpeed();
  if($('botStepBtn'))$('botStepBtn').onclick=()=>scheduleBot(true);
  if($('toggleEconomyPanel'))$('toggleEconomyPanel').onclick=()=>setPanelFold('economy',!panelFolds.economy);
  if($('toggleMarketPanel'))$('toggleMarketPanel').onclick=()=>setPanelFold('market',!panelFolds.market);
  window.FrontierFX?.mount();
  loadPanelFolds();loadBotSpeed();loadLlmConfig();loadLocal();loadBid();render();scheduleBot();startPolling();
  if (served && session.read(modeKey)!=='local' && !roomDismissed) openRoom();
  else if(bidding)bidView();
})();
