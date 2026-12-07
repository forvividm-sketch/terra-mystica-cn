(function(root){
  'use strict';
  const make=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
  const option=(value,name)=>{const n=make('option',name);n.value=value;return n;};
  function mount(box,mark){
    const status=make('p'),pool=make('ul'),controls=make('form'),bid=make('input'),faction=make('select'),position=make('select');
    const submit=make('button'),pass=make('button','放弃本次竞价'),summary=make('p');
    status.setAttribute('role','status');pool.className='fi-auction-lots';controls.className='fi-auction-controls';
    bid.type='number';bid.step=1;bid.dataset.auction='amount';faction.dataset.auction='faction';position.dataset.auction='position';
    const field=(name,n)=>{const l=make('label',name);l.className='choice-field';l.append(n);controls.append(l);return l;};
    const bidField=field('出价（分）',bid),factionField=field('派系',faction),posField=field('首轮顺位',position);
    submit.type='submit';submit.className='primary';submit.dataset.auction='submit';
    pass.type='button';pass.className='secondary';pass.dataset.auction='pass';
    controls.append(submit,pass);box.append(status,pool,summary,controls);
    let signature='',send,moves=[],context;
    function selected(){
      return moves.find(o=>o.cmd.type==='auction-choose'&&o.cmd.faction===faction.value&&o.cmd.position===Number(position.value))||
        moves.find(o=>o.cmd.type==='auction-bid'&&o.cmd.amount===Number(bid.value)&&bid.value!=='');
    }
    const sync=()=>{submit.disabled=!selected();if(context)mark(faction,faction.value||null,context);};
    bid.oninput=faction.onchange=position.onchange=sync;
    controls.onsubmit=e=>{e.preventDefault();const cmd=selected()?.cmd;if(cmd)send(cmd);};
    pass.onclick=()=>{const cmd=moves.find(o=>o.cmd.type==='auction-pass')?.cmd;if(cmd)send(cmd);};
    return function draw(a,seat,busy,onAction,ctx){
      context=ctx;
      send=onAction;const rules=root.FrontierFireIceAuction,own=a.actor===seat;
      const slot=id=>'第 '+(a.seats.indexOf(id)+1)+' 席',name=id=>root.Frontier.factions[id].name;
      moves=own&&!busy?rules.options(a):[];
      const selecting=moves.some(o=>o.cmd.type==='auction-choose'),next=[JSON.stringify(a.actions),a.seats.join(','),a.pool.join(','),a.actor,ctx.merchants].join(':');
      if(next!==signature){
        signature=next;pool.replaceChildren(...a.pool.map(id=>mark(make('li',name(id)),id,context)));
        const wins=a.actions.filter(cmd=>cmd.type==='auction-choose');
        summary.replaceChildren();
        if(wins.length)summary.append('已定：');
        wins.forEach((c,i)=>{
          if(i)summary.append('；');
          summary.append(mark(make('span',name(c.faction)),c.faction,context),' · 第 '+c.position+' 位');
        });
        if(own){
          const all=rules.options(a),prices=all.filter(o=>o.cmd.type==='auction-bid').map(o=>o.cmd.amount);
          if(prices.length){bid.min=Math.min(...prices);bid.max=Math.max(...prices);bid.value=bid.min;}
          const choose=all.filter(o=>o.cmd.type==='auction-choose');
          if(choose.length){
            faction.replaceChildren(...[...new Set(choose.map(o=>o.cmd.faction))].map(id=>option(id,name(id))));
            position.replaceChildren(...[...new Set(choose.map(o=>o.cmd.position))].map(n=>option(n,'第 '+n+' 位')));
          }
        }
      }
      status.textContent=slot(a.actor)+(own?'（本席）':'')+' · '+(a.phase==='choose'?'确定派系和首轮位置':'竞价')+
        (a.highSeat?' · 最高 '+a.highBid+' 分（'+slot(a.highSeat)+'）':'');
      controls.hidden=!own;bidField.hidden=selecting;factionField.hidden=posField.hidden=!selecting;
      pass.hidden=!moves.some(o=>o.cmd.type==='auction-pass');submit.textContent=selecting?'领取派系与位置':'出价';
      bid.disabled=faction.disabled=position.disabled=busy;sync();
    };
  }
  root.FrontierAuctionView=Object.freeze({mount});
})(globalThis);
