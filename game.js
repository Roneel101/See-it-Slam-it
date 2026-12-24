// The phone that starts the game is the referee: it holds the state and
// sends it to everyone else. The other phones only send what was tapped.
const COLORS={Red:'#d62828',Blue:'#1d6fd8',Green:'#2a9d4b',Purple:'#8338ec',Orange:'#e8590c',Pink:'#d6336c'};
const LETTERS='ABCDEFGHIJKLMNOPRSTUVWY';
// a card is the number of a picture in cards/
const PICTURE_COUNT=72;
function shuffle(a){
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
// every picture comes up once before any repeats, even across games and refreshes
let deck=JSON.parse(localStorage.deck||'[]');
function randomCard(taken=[]){
  if(!deck.length){
    deck=shuffle(Array.from({length:PICTURE_COUNT},(_,i)=>i+1));
    if(taken.includes(deck.at(-1)))deck.unshift(deck.pop());
  }
  const c=deck.pop();
  localStorage.deck=JSON.stringify(deck);
  return c;
}
const PREFIX='letterswat-';
const $=id=>document.getElementById(id);
let peer,hostConn,state,me=null,isHost=false,code='',tv=false; // tv: a big screen that only watches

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
  game={phase:'lobby',target,players:{},cards:[],letter:'?',buzzer:null,locked:[],votes:{},msg:'',sound:'',n:0};
}
function stopHosting(){guests.clear();game=null}
function send(){
  if(!game)return;
  const s={...game,host:me};
  guests.forEach((color,c)=>c.open&&c.send({state:s,you:color}));
  show(s);
}
function sound(name){game.sound=name;game.n++}
function ready(msg){
  Object.assign(game,{phase:'ready',letter:'?',buzzer:null,locked:[],votes:{},msg});
}
function reject(why){
  sound('no');
  const color=game.buzzer,who=label(color);
  game.players[color].score--;game.locked.push(color);
  Object.assign(game,{buzzer:null,votes:{}});
  if(online().every(c=>game.locked.includes(c))){newCards();ready(`${why} ${who} loses a point. No winner, new picture!`)}
  else Object.assign(game,{phase:'open',msg:`${why} ${who} loses a point and is out for this letter. Slam it!`});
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
    Object.assign(game,{phase:'open',buzzer:null,votes:{},msg:'Nobody left to vote. Slam again!'});return;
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
  if(a.type==='flip'&&g.phase==='ready'){g.phase='open';g.letter=nextLetter();g.msg='Slam it!';sound('flip')}
  else if(a.type==='slam'&&g.phase==='open'&&!g.locked.includes(color)){
    Object.assign(g,{phase:'vote',buzzer:color,votes:{},msg:`${label(color)} slammed! Say your word, then everyone votes.`});sound('slam');
  }
  else if(a.type==='vote'&&g.phase==='vote'&&color!==g.buzzer){
    g.votes[color]=!!a.agree;
    if(others().every(c=>c in g.votes))countVotes();
  }
  else if(a.type==='letter'&&g.phase==='open'){g.letter=nextLetter();g.locked=[];g.msg='New letter. Slam it!';sound('flip')}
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
function fail(text){const old=peer;peer=null;old?.destroy();state=me=hostConn=null;shown='';screen('home');$('error').textContent=text}
// drop any earlier attempt, for example after a double tap on Join
function reset(){const old=peer;peer=null;old?.destroy();state=me=hostConn=null;shown='';heard=0}
function hostGame(){
  reset();tv=false;
  code=Array.from({length:4},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random()*24|0]).join('');
  isHost=true;guests.clear();newGame();
  const mine=peer=new Peer(PREFIX+code,window.PEER_OPTIONS);
  mine.on('open',()=>peer===mine&&send());
  mine.on('connection',c=>peer===mine&&welcome(c));
  mine.on('disconnected',()=>peer===mine&&!mine.destroyed&&mine.reconnect());
  mine.on('error',e=>{
    if(peer!==mine||state)return; // a running game carries on
    if(e.type==='unavailable-id')hostGame();
    else fail("Couldn't start a game. Check your internet and try again.");
  });
}
function joinGame(c,asTv=false){
  reset();
  code=c.toUpperCase();isHost=false;tv=asTv;
  const mine=peer=new Peer(window.PEER_OPTIONS);
  setTimeout(()=>{if(peer===mine&&!state)fail("Couldn't reach that game. Check the code and try again.")},12000);
  mine.on('open',()=>{
    if(peer!==mine||hostConn)return;
    hostConn=mine.connect(PREFIX+code,{reliable:true});
    hostConn.on('data',d=>{
      if(peer!==mine)return;
      const first=!state;me=d.you;show(d.state);
      // after a refresh or a drop, take the same color again
      const last=sessionStorage.getItem('color-'+code);
      if(first&&!me&&last&&!tv)tap({type:'color',color:last});
    });
    hostConn.on('close',()=>{
      if(peer!==mine)return; // we left on purpose
      $('code').value=code;fail('Lost the connection. Tap Join to get back in.');
    });
  });
  mine.on('error',()=>{if(peer===mine&&!state)fail("Couldn't find that game. Check the code.")});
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
  const old=peer;peer=null;
  $('error').textContent='';
  sessionStorage.removeItem('color-'+code);
  if(isHost){stopHosting();isHost=false}
  old?.destroy();
  hostConn=state=me=null;shown='';heard=0;
  wake?.release();
  $('code').value='';$('share').textContent='Copy invite link';
  history.replaceState(null,'',location.pathname);
  screen('home');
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
let shown='';
function pop(el){
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    el.animate([{transform:'scale(.6) rotate(-6deg)',opacity:0},{transform:'scale(1.06) rotate(1deg)',opacity:1},{transform:'none'}],{duration:350,easing:'ease-out'});
}
function show(s){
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
    [...$('target').children].forEach(b=>b.setAttribute('aria-pressed',+b.textContent===s.target));
    $('start').disabled=!me||playing.length<2;
    $('wait').textContent=!me?'Tap a color to join.':playing.length<2?'Waiting for at least one more player…':isHost?`${playing.length} players in.`:'Waiting for the game to start…';
    return;
  }
  screen('game');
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
  $('again').hidden=s.phase!=='over'||!isHost;
  $('slam').style.setProperty('--c',COLORS[me]);
  $('slam').hidden=s.phase==='over';
  $('slam').disabled=s.phase!=='open'||s.locked.includes(me);
  if(tv)['flip','yes','no','skip','newletter','again','slam'].forEach(id=>$(id).hidden=true);
}

[5,10,15].forEach(n=>{
  const b=document.createElement('button');b.className='plain';b.textContent=n;
  b.onclick=()=>{game.target=n;send()};$('target').append(b);
});
$('host').onclick=()=>{$('error').textContent='';state=null;hostGame()};
$('join').onsubmit=e=>{e.preventDefault();$('error').textContent='Connecting…';state=null;joinGame($('code').value.trim())};
$('watch').onclick=()=>{
  if(!$('code').reportValidity())return;
  $('error').textContent='Connecting…';joinGame($('code').value.trim(),true);
};
$('start').onclick=start;
$('name').value=localStorage.playerName||'';
$('name').oninput=()=>{localStorage.playerName=$('name').value;tap({type:'name',name:$('name').value})};
document.querySelectorAll('.menu').forEach(b=>b.onclick=leave);
$('again').onclick=()=>{game.phase='lobby';for(const c of Object.keys(game.players))if(!game.players[c].online)delete game.players[c];send()};
$('share').onclick=async()=>{
  const link=`${location.origin}${location.pathname}?room=${code}`;
  try{await navigator.clipboard.writeText(link);$('share').textContent='Link copied!'}
  catch{$('share').textContent=link}
};
$('slam').onpointerdown=()=>tap({type:'slam'});
$('slam').onclick=e=>{if(!e.detail)tap({type:'slam'})}; // keyboard
$('flip').onclick=()=>tap({type:'flip'});
$('newletter').onclick=()=>tap({type:'letter'});
$('skip').onclick=()=>tap({type:'skip'});
$('yes').onclick=()=>tap({type:'vote',agree:true});
$('no').onclick=()=>tap({type:'vote',agree:false});
$('mute').onclick=()=>{muted=!muted;$('mute').textContent=muted?'🔇 Sound off':'🔊 Sound on'};
addEventListener('pagehide',()=>peer?.destroy());
// coming back with the browser's Back button would show a dead game
addEventListener('pageshow',e=>e.persisted&&location.reload());
document.addEventListener('visibilitychange',()=>state&&stayAwake());
const invited=new URLSearchParams(location.search).get('room');
if(invited){$('code').value=invited.slice(0,4)}
