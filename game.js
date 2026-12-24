// The phone that starts the game is the referee: it holds the state and
// sends it to everyone else. The other phones only send what was tapped.
const COLORS={Red:'#d62828',Blue:'#1d6fd8',Green:'#2a9d4b',Purple:'#8338ec',Orange:'#e8590c',Pink:'#d6336c'};
const LETTERS='ABCDEFGHIJKLMNOPRSTUVWY';
// a card is the number of a picture in cards/
const PICTURE_COUNT=79;
function shuffle(a){
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
// every picture comes up once before any repeats, even across games and refreshes
// a saved shuffle is thrown away when pictures have been added since
let deck=+localStorage.deckSize===PICTURE_COUNT?JSON.parse(localStorage.deck||'[]'):[];
function randomCard(taken=[]){
  if(!deck.length){
    deck=shuffle(Array.from({length:PICTURE_COUNT},(_,i)=>i+1));
    if(taken.includes(deck.at(-1)))deck.unshift(deck.pop());
  }
  const c=deck.pop();
  localStorage.deck=JSON.stringify(deck);
  localStorage.deckSize=PICTURE_COUNT;
  return c;
}
const PREFIX='letterswat-';
const $=id=>document.getElementById(id);
let peer,hostConn,state,me=null,isHost=false,code='',tv=false,retryUntil=0; // tv: a big screen that only watches

// lets a phone that dropped or refreshed reclaim its own color
const pid=localStorage.pid??=Math.random().toString(36).slice(2);

// ---------- referee (host phone only) ----------
let game;
const guests=new Map(); // connection -> color (or null before picking)
const label=c=>game.players[c]?.name||c;
const clean=n=>[...String(n??'').replace(/\s+/g,' ').trim()].slice(0,12).join('').trim();
const online=()=>Object.keys(game.players).filter(c=>game.players[c].online);
const others=()=>online().filter(c=>c!==game.buzzer);
const newCards=()=>game.cards=[randomCard(game.cards)];
// every letter comes up once, in a fresh random order, before any repeats
let letters=[];
function nextLetter(){
  if(!letters.length){
    letters=[...LETTERS];
    shuffle(letters);
    if(letters.at(-1)===game.letterWas)letters.unshift(letters.pop());
  }
  return game.letterWas=letters.pop();
}

function newGame(target=10){
  game={phase:'lobby',target,players:{},cards:[],letter:'?',buzzer:null,locked:[],votes:{},msg:'',sound:'',n:0,penalty:true,timer:0,left:0,round:0};
}
function stopHosting(){clearInterval(clock);clearTimeout(judge);pending=[];guests.clear();game=null}
// the host keeps a copy, so a closed tab or a locked phone does not lose the game
function save(){localStorage.saved=JSON.stringify({code,me,game,at:Date.now()})}
function savedGame(){
  try{const s=JSON.parse(localStorage.saved);return Date.now()-s.at<12*3600e3?s:null}catch{return null}
}
function send(){
  if(!game)return;
  save();
  const s={...game,host:me};
  guests.forEach((color,c)=>c.open&&c.send({state:s,you:color}));
  show(s);
}
function sound(name){game.sound=name;game.n++}
let clock,judge,pending=[];
const SLAM_WINDOW=350;
function openRound(msg){
  clearInterval(clock);clearTimeout(judge);pending=[];
  Object.assign(game,{phase:'open',msg,round:game.round+1,left:game.timer});
  if(!game.timer)return;
  const round=game.round;
  clock=setInterval(()=>{
    if(!game||game.phase!=='open'||game.round!==round)return clearInterval(clock);
    if(pending.length)return; // someone is already in
    if(--game.left<=0){clearInterval(clock);newCards();ready("Time's up! New picture.");sound('no')}
    else if(game.left<=3)sound('tick');
    send();
  },1000);
}
// Each phone reports how fast it reacted after it saw the letter. Waiting a
// moment and taking the fastest stops the host phone from always winning ties.
function slam(color,ms){
  const round=game.round;
  if(pending.some(p=>p.color===color))return;
  pending.push({color,ms:Math.max(0,+ms||0)});
  if(pending.length>1)return;
  judge=setTimeout(()=>{
    if(!game||game.phase!=='open'||game.round!==round)return;
    const first=pending.filter(p=>game.players[p.color]?.online).sort((a,b)=>a.ms-b.ms)[0];
    pending=[];
    if(!first)return;
    clearInterval(clock);
    Object.assign(game,{phase:'vote',left:0,buzzer:first.color,votes:{},msg:`${label(first.color)} slammed! Say your word, then everyone votes.`});
    sound('slam');send();
  },SLAM_WINDOW);
}
function ready(msg){
  clearInterval(clock);
  Object.assign(game,{phase:'ready',left:0,letter:'?',buzzer:null,locked:[],votes:{},msg});
}
function reject(why){
  sound('no');
  const color=game.buzzer,who=label(color),cost=game.penalty?' loses a point and':'';
  if(game.penalty)game.players[color].score--;
  game.locked.push(color);
  Object.assign(game,{buzzer:null,votes:{}});
  if(online().every(c=>game.locked.includes(c))){newCards();ready(`${why} No winner, new picture!`)}
  else openRound(`${why} ${who}${cost} is out for this letter. Slam it!`);
}
function accept(){
  const who=label(game.buzzer),p=game.players[game.buzzer];
  p.score++;
  if(p.score>=game.target){sound('win');game.phase='over';game.msg=`🏆 ${who} wins!`;return}
  sound('yes');
  newCards();
  ready(`${who} keeps the card!`);
}
function countVotes(){
  if(!others().length){
    Object.assign(game,{buzzer:null,votes:{}});openRound('Nobody left to vote. Slam again!');return;
  }
  const v=Object.values(game.votes),agree=v.filter(Boolean).length;
  // a tie goes to the answerer
  agree>=v.length-agree?accept():reject('Voted down!');
}
// every tap from every phone ends up here
function act(color,a){
  if(a.type==='color'){
    const p=game.players[a.color];
    if(!Object.hasOwn(COLORS,a.color)||(p?.online&&p.pid!==a.pid)||(color&&game.phase!=='lobby'))return color;
    if(color)delete game.players[color];
    const name=clean(a.name)||(p?.pid===a.pid?p.name:'');
    game.players[a.color]={score:p?.score??0,online:true,pid:a.pid,name};
    return a.color;
  }
  if(!color)return color;
  if(a.type==='name'){game.players[color].name=clean(a.name);return color}
  const g=game;
  if(a.type==='flip'&&g.phase==='ready'){g.letter=nextLetter();openRound('Slam it!');sound('flip')}
  else if(a.type==='slam'&&g.phase==='open'&&a.round===g.round&&!g.locked.includes(color))slam(color,a.ms);
  else if(a.type==='vote'&&g.phase==='vote'&&color!==g.buzzer){
    g.votes[color]=!!a.agree;
    if(others().every(c=>c in g.votes))countVotes();
  }
  else if(a.type==='letter'&&g.phase==='open'){g.letter=nextLetter();g.locked=[];openRound('New letter. Slam it!');sound('flip')}
  else if(a.type==='skip'&&g.phase==='open'){newCards();ready('No winner. New picture!')}
  return color;
}
function start(){
  if(online().length<2)return;
  Object.values(game.players).forEach(p=>p.score=0);
  newCards();ready('Tap Flip when everyone is ready.');send();
}
function welcome(conn){
  conn.on('open',()=>{guests.set(conn,null);send()});
  conn.on('data',a=>{
    if(!game||!a||typeof a!=='object')return;
    const color=act(guests.get(conn)??null,a);
    // forget any older connection from before a refresh
    if(color)guests.forEach((c,old)=>old!==conn&&c===color&&guests.set(old,null));
    guests.set(conn,color);send();
  });
  conn.on('close',()=>{
    if(!game)return;
    const color=guests.get(conn);guests.delete(conn);
    if(color){
      if(game.phase==='lobby')delete game.players[color];else game.players[color].online=false;
      if(game.phase==='vote'&&others().every(c=>c in game.votes))countVotes();
    }
    send();
  });
}

// ---------- connecting ----------
function fail(text){
  const old=peer;peer=null;old?.destroy();state=me=hostConn=null;shown='';
  screen('home');$('error').textContent=text;offerResume();
}
// drop any earlier attempt, for example after a double tap on Join
function reset(){const old=peer;peer=null;old?.destroy();state=me=hostConn=null;shown='';heard=0;round=0;slammed=0}
const newCode=()=>Array.from({length:4},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random()*24|0]).join('');
// with saved set, carry on an earlier game under the same code
function hostGame(saved,tries=0){
  reset();tv=false;retryUntil=0;isHost=true;guests.clear();
  if(saved){
    code=saved.code;game=saved.game;
    Object.values(game.players).forEach(p=>p.online=false);
    me=game.players[saved.me]?saved.me:null;
    if(me)game.players[me].online=true;
    if(game.phase==='open'||game.phase==='vote')ready('Game resumed. Tap Flip when everyone is back.');
  }else{code=newCode();newGame()}
  const mine=peer=new Peer(PREFIX+code,window.PEER_OPTIONS);
  mine.on('open',()=>peer===mine&&send());
  mine.on('connection',c=>peer===mine&&welcome(c));
  mine.on('disconnected',()=>peer===mine&&!mine.destroyed&&mine.reconnect());
  mine.on('error',e=>{
    if(peer!==mine||state)return; // a running game carries on
    if(e.type==='unavailable-id'&&!saved)hostGame();
    // the server can take a little while to free the old code
    else if(e.type==='unavailable-id'&&tries<20){
      $('error').textContent='Reopening your game…';
      setTimeout(()=>peer===mine&&hostGame(saved,tries+1),3000);
    }
    else fail("Couldn't start a game. Check your internet and try again.");
  });
}
// the connection dropped: keep trying for two minutes before giving up
function retry(){
  if(Date.now()>retryUntil){retryUntil=0;$('code').value=code;fail('Lost the connection. Tap Join to get back in.');return}
  $('msg').textContent=$('wait').textContent='Reconnecting…';
  const old=peer;peer=null;old?.destroy();state=hostConn=null;
  const wait=peer={destroy(){}}; // stands in until the next attempt
  setTimeout(()=>peer===wait&&joinGame(code,tv,true),2000);
}
function joinGame(c,asTv=false,again=false,tries=0){
  if(!again){reset();retryUntil=0;slammed=0}else{const old=peer;peer=null;old?.destroy();state=hostConn=null}
  code=c.toUpperCase();isHost=false;tv=asTv;
  const mine=peer=new Peer(window.PEER_OPTIONS);
  const lost=text=>{
    if(peer!==mine)return; // we left on purpose
    if(retryUntil)retry();else fail(text);
  };
  setTimeout(()=>{if(!state)lost(`Game ${code} isn't answering. Check the code, keep the host phone awake with the game open, and use the same Wi-Fi.`)},again?8000:12000);
  mine.on('open',()=>{
    if(peer!==mine||hostConn)return;
    hostConn=mine.connect(PREFIX+code,{reliable:true});
    hostConn.on('data',d=>{
      if(peer!==mine)return;
      if(d.bye){retryUntil=0;fail('The host ended the game.');return}
      const first=!state;me=d.you;retryUntil=0;show(d.state);
      // after a refresh or a drop, take the same color again
      const last=sessionStorage.getItem('color-'+code);
      if(first&&!me&&last&&!tv)tap({type:'color',color:last});
    });
    hostConn.on('close',()=>{
      if(peer!==mine)return;
      retryUntil||=Date.now()+120000;retry();
    });
  });
  mine.on('error',e=>{
    if(peer!==mine||state)return;
    // the host phone may only be busy for a moment, so ask a few more times
    if(e.type==='peer-unavailable'&&!retryUntil&&tries<2){
      $('error').textContent='Looking for the game…';
      setTimeout(()=>peer===mine&&joinGame(code,tv,true,tries+1),2500);
    }
    else if(e.type==='peer-unavailable')lost(`Game ${code} isn't answering. Check the code, keep the host phone awake with the game open, and use the same Wi-Fi.`);
    else if(e.type==='browser-incompatible')lost("This browser can't join. Try a laptop or another browser.");
    else lost(`Couldn't connect (${e.type}). Check the internet on this device.`);
  });
}
function offerResume(){
  const s=savedGame();
  $('resume').hidden=!s;
  if(s)$('resume').textContent=`↩ Resume your game ${s.code}`;
}
// keep the screen awake during a game: a sleeping phone drops out and stalls the vote
let wake,waking=false;
async function stayAwake(){
  if(waking||(wake&&!wake.released)||document.visibilityState!=='visible')return;
  waking=true;
  try{wake=await navigator.wakeLock?.request('screen')}catch{}
  waking=false;
}
function leave(){
  if(isHost&&!confirm('Leave? This ends the game for everyone.'))return;
  const old=peer;peer=null;retryUntil=0;
  sessionStorage.removeItem('color-'+code);
  if(isHost){
    // tell the others this is on purpose, then give the message time to arrive
    guests.forEach((_,c)=>c.open&&c.send({bye:true}));
    stopHosting();isHost=false;delete localStorage.saved;
    setTimeout(()=>old?.destroy(),300);
  }else old?.destroy();
  hostConn=state=me=null;shown='';heard=0;round=0;
  wake?.release();
  $('error').textContent='';$('code').value='';$('share').textContent='Copy invite link';
  history.replaceState(null,'',location.pathname);
  screen('home');offerResume();
}
function tap(a){
  if(a.type==='color'){a.pid=pid;a.name=$('name').value}
  if(isHost){me=act(me,a);send()}
  else hostConn?.send(a);
}

// ---------- screen ----------
let audio,muted=false,heard=0;
function beep(freq,dur=.12,type='square',delay=0){
  if(muted||!audio)return;
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+delay;
  o.type=type;o.frequency.value=freq;
  g.gain.setValueAtTime(.15,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(g).connect(audio.destination);o.start(t);o.stop(t+dur);
}
// phones only allow sound after a tap
addEventListener('pointerdown',()=>{audio??=new AudioContext();audio.resume()});
const SOUND={
  flip:()=>beep(600,.08,'triangle'),
  slam:()=>beep(110,.25),
  tick:()=>beep(900,.05,'sine'),
  yes:()=>{beep(523,.12,'triangle');beep(784,.25,'triangle',.12)},
  no:()=>beep(160,.35,'sawtooth'),
  win:()=>[523,659,784,1047].forEach((f,i)=>beep(f,.25,'triangle',i*.15))
};
function screen(id){
  ['home','lobby','game'].forEach(s=>$(s).hidden=s!==id);
  document.body.classList.toggle('tv',tv&&id!=='home');
}
function tile(color,p,extra=''){
  const el=document.createElement('div'),dot=document.createElement('i'),who=document.createElement('span'),score=document.createElement('b');
  el.className='tile '+extra;el.style.setProperty('--c',COLORS[color]);
  dot.textContent=[...(p.name||color)][0].toUpperCase();
  who.textContent=(p.name||color)+(color===me?' (you)':'')+(p.online?'':' · away');
  if(!p.online)el.style.opacity=.5;
  score.textContent=p.score;
  el.append(dot,who,score);return el;
}
let shown='',round=0,sawRound=0,slammed=0;
function confetti(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(let i=0;i<120;i++){
    const bit=document.createElement('i');bit.className='confetti';
    bit.style.left=Math.random()*100+'vw';bit.style.background=Object.values(COLORS)[i%6];
    document.body.append(bit);
    bit.animate([{transform:'translateY(0) rotate(0)'},{transform:`translate(${Math.random()*160-80}px,110vh) rotate(${Math.random()*900}deg)`}],
      {duration:2200+Math.random()*1800,delay:Math.random()*900,easing:'ease-in'}).onfinish=()=>bit.remove();
  }
}
let drawn='';
function drawQR(){
  const link=`${location.origin}${location.pathname}?room=${code}`;
  if(drawn===link)return;
  drawn=link;
  $('url').href=link;$('url').textContent=link.replace(/^https?:\/\//,'');
  const q=qrcode(0,'M');q.addData(link);q.make();
  $('qr').innerHTML=q.createSvgTag({cellSize:4,margin:8,scalable:true});
}
function pop(el){
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    el.animate([{transform:'scale(.6) rotate(-6deg)',opacity:0},{transform:'scale(1.06) rotate(1deg)',opacity:1},{transform:'none'}],{duration:350,easing:'ease-out'});
}
function show(s){
  // start the reaction clock when this screen first shows a new round
  if(s.phase==='open'&&s.round!==round){round=s.round;sawRound=performance.now()}
  const won=s.phase==='over'&&state?.phase!=='over';
  state=s;
  stayAwake();
  if(me)sessionStorage.setItem('color-'+code,me);
  if(s.n!==heard){heard=s.n;SOUND[s.sound]?.()}
  const playing=Object.entries(s.players).filter(([,p])=>p.online);
  // someone who joins late, or returns, picks a color first
  // do not overwrite a name while it is being typed
  if(me&&document.activeElement!==$('name')&&!$('name').value)$('name').value=s.players[me].name;
  if(s.phase==='lobby'||(!me&&!tv)){
    screen('lobby');
    $('room').textContent=code;
    drawQR();
    $('share').hidden=$('pickhead').hidden=$('name').hidden=tv;
    if(tv){
      $('colors').replaceChildren(...playing.map(([color,p])=>tile(color,p,'joined')));
      $('hostonly').hidden=$('start').hidden=true;
      $('wait').textContent=playing.length?`Waiting for the game to start…`:'Join on your phone with this code.';
      return;
    }
    if($('colors').firstElementChild?.tagName!=='BUTTON')$('colors').replaceChildren(...Object.entries(COLORS).map(([name,hex])=>{
      const b=document.createElement('button');b.className='swatch';b.dataset.color=name;
      b.style.background=hex;b.style.setProperty('--c',hex);
      b.onclick=()=>tap({type:'color',color:name});
      return b;
    }));
    [...$('colors').children].forEach(b=>{
      const name=b.dataset.color,taken=s.players[name]?.online,who=taken&&s.players[name].name||name;
      b.textContent=name===me?`✓ ${who}`:who;
      b.disabled=taken&&name!==me;b.setAttribute('aria-pressed',name===me);
    });
    $('hostonly').hidden=$('start').hidden=!isHost||s.phase!=='lobby';
    document.querySelectorAll('[data-opt]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===String(s[b.dataset.opt])));
    $('start').disabled=!me||playing.length<2;
    $('wait').textContent=!me?'Tap a color to join.':playing.length<2?'Waiting for at least one more player…':isHost?`${playing.length} players in.`:'Waiting for the game to start…';
    return;
  }
  screen('game');
  const over=s.phase==='over';
  $('cards').hidden=$('letter').hidden=over;
  $('final').hidden=!over;
  if(over)$('final').replaceChildren(...Object.entries(s.players).sort((a,b)=>b[1].score-a[1].score).map(([color,p],i)=>{
    const el=tile(color,p);el.querySelector('i').textContent=['🥇','🥈','🥉'][i]??i+1;return el;
  }));
  if(won)confetti();
  $('count').hidden=!s.left;$('count').textContent=`⏱ ${s.left}`;
  $('scores').replaceChildren(...Object.entries(s.players).map(([color,p])=>tile(color,p,color===s.buzzer?'active':'')));
  $('ranking').replaceChildren(...Object.entries(s.players).sort((a,b)=>b[1].score-a[1].score)
    .map(([color,p])=>tile(color,p,color===s.buzzer?'active':'')));
  $('boardgoal').textContent=`First to ${s.target}`;
  // the big screen announces who slammed
  const banner=$('banner');
  banner.hidden=!(tv&&s.buzzer);
  const news=`${s.phase==='over'} ${s.buzzer}`;
  if(!banner.hidden&&banner.dataset.news!==news){
    const who=s.players[s.buzzer].name||s.buzzer;
    banner.textContent=s.phase==='over'?`🏆 ${who} wins!`:`✋ ${who} slammed it!`;banner.style.setProperty('--c',COLORS[s.buzzer]);pop(banner);
  }
  banner.dataset.news=banner.hidden?'':news;
  if($('letter').textContent!==s.letter){$('letter').textContent=s.letter;pop($('letter'))}
  $('goal').textContent=`First to ${s.target}`;
  const mine=s.buzzer===me,voting=s.phase==='vote'&&!mine;
  const key=s.cards.join();
  if(key!==shown){ // redraw only when the picture changes
    shown=key;
    $('cards').replaceChildren(...s.cards.map(c=>{
      const d=document.createElement('div'),img=document.createElement('img');
      d.className='card';img.src=`cards/${c}.jpg`;img.alt='picture card';d.append(img);
      pop(d);return d;
    }));
  }
  const voters=playing.filter(([name])=>name!==s.buzzer).length;
  $('msg').textContent=tv&&s.phase==='over'?'':tv&&s.phase==='vote'?`Say your word! ${Object.keys(s.votes).length} of ${voters} voted`
    :voting&&me in s.votes?'Vote sent. Waiting for the others…':s.msg;
  $('flip').hidden=s.phase!=='ready';
  $('yes').hidden=$('no').hidden=!voting||me in s.votes;
  $('skip').hidden=$('newletter').hidden=s.phase!=='open';
  $('again').hidden=$('rematch').hidden=s.phase!=='over'||!isHost;
  $('rematch').disabled=playing.length<2;
  $('slam').style.setProperty('--c',COLORS[me]);
  $('slam').hidden=s.phase==='over';
  $('slam').disabled=s.phase!=='open'||s.locked.includes(me)||slammed===s.round;
  if(tv)['flip','yes','no','skip','newletter','rematch','again','slam'].forEach(id=>$(id).hidden=true);
}

function choices(id,key,list){
  list.forEach(([text,value])=>{
    const b=document.createElement('button');b.className='plain';b.textContent=text;
    b.dataset.opt=key;b.dataset.value=value;
    b.onclick=()=>{game[key]=value;send()};$(id).append(b);
  });
}
choices('target','target',[[5,5],[10,10],[15,15]]);
choices('penalty','penalty',[['On',true],['Off',false]]);
choices('limit','timer',[['Off',0],['15s',15],['30s',30]]);
$('host').onclick=()=>{$('error').textContent='';hostGame()};
$('resume').onclick=()=>{const s=savedGame();if(s){$('error').textContent='Reopening your game…';hostGame(s)}};
$('join').onsubmit=e=>{e.preventDefault();$('error').textContent='Connecting…';state=null;joinGame($('code').value.trim())};
$('watch').onclick=()=>{
  if(!$('code').reportValidity())return;
  $('error').textContent='Connecting…';joinGame($('code').value.trim(),true);
};
$('start').onclick=start;
$('rematch').onclick=start;
$('name').value=localStorage.playerName||'';
$('name').oninput=()=>{localStorage.playerName=$('name').value;tap({type:'name',name:$('name').value})};
document.querySelectorAll('.menu').forEach(b=>b.onclick=leave);
$('again').onclick=()=>{game.phase='lobby';for(const c of Object.keys(game.players))if(!game.players[c].online)delete game.players[c];send()};
$('share').onclick=async()=>{
  const link=`${location.origin}${location.pathname}?room=${code}`;
  try{await navigator.clipboard.writeText(link);$('share').textContent='Link copied!'}
  catch{$('share').textContent=link}
};
function mySlam(){
  if(state?.phase!=='open'||slammed===state.round)return;
  slammed=state.round;$('slam').disabled=true;
  tap({type:'slam',round:state.round,ms:performance.now()-sawRound});
}
$('slam').onpointerdown=mySlam;
$('slam').onclick=e=>{if(!e.detail)mySlam()}; // keyboard
$('flip').onclick=()=>tap({type:'flip'});
$('newletter').onclick=()=>tap({type:'letter'});
$('skip').onclick=()=>tap({type:'skip'});
$('yes').onclick=()=>tap({type:'vote',agree:true});
$('no').onclick=()=>tap({type:'vote',agree:false});
$('mute').onclick=()=>{muted=!muted;$('mute').textContent=muted?'🔇 Sound off':'🔊 Sound on'};
addEventListener('pagehide',()=>peer?.destroy());
// coming back with the browser's Back button would show a dead game
addEventListener('pageshow',e=>e.persisted&&location.reload());
document.addEventListener('visibilitychange',()=>{
  if(state)stayAwake();
  // a phone that was locked or in another app may have dropped off the server
  if(isHost&&document.visibilityState==='visible'&&peer?.disconnected&&!peer.destroyed)peer.reconnect();
});
const invited=new URLSearchParams(location.search).get('room');
offerResume();
// a scanned QR code or invite link goes straight in
if(invited&&savedGame()?.code!==invited){$('code').value=invited.slice(0,4);$('error').textContent='Connecting…';joinGame($('code').value)}
