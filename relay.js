// Talks to the relay (relay/worker.js). It offers the small part of the
// PeerJS interface the game uses: peers, connections and their events.
const RELAY_URL='wss://letterswat-relay.roneelp12.workers.dev';

class Events{
  handlers={};
  on(name,fn){(this.handlers[name]||=[]).push(fn);return this}
  emit(name,value){this.handlers[name]?.forEach(fn=>fn(value))}
}
// a socket that pings, and gives up if the relay goes quiet
function relaySocket(path,onMessage,onClose){
  const ws=new WebSocket((window.RELAY_OVERRIDE||RELAY_URL)+path);
  let seen=Date.now(),done=false;
  const end=code=>{if(done)return;done=true;clearInterval(beat);ws.close();onClose(code)};
  const beat=setInterval(()=>{
    if(Date.now()-seen>75000)end(1006);
    else if(ws.readyState===1)ws.send('ping');
  },15000);
  ws.onmessage=e=>{seen=Date.now();if(!done&&e.data!=='pong')onMessage(JSON.parse(e.data))};
  ws.onclose=e=>end(e.code);
  return {send:m=>ws.readyState===1&&ws.send(JSON.stringify(m)),close:()=>{done=true;clearInterval(beat);ws.close()}};
}
class Conn extends Events{
  open=false;
  constructor(write,shut){super();this.send=write;this.close=shut}
}
// new Peer(id) hosts a game under that code; new Peer() joins one
class Peer extends Events{
  disconnected=false;destroyed=false;conns=new Map();
  key=localStorage.relayKey||=Math.random().toString(36).slice(2);
  constructor(id){
    super();
    this.code=id?.replace('letterswat-','');
    if(this.code)this.listen();else setTimeout(()=>!this.destroyed&&this.emit('open'));
  }
  fail(type){if(!this.destroyed)this.emit('error',{type})}
  listen(){
    let up=false;
    this.socket=relaySocket(`/${this.code}?role=host&key=${this.key}`,m=>{
      if(m.t==='ok'){up=true;this.disconnected=false;this.emit('open')}
      else if(m.t==='join'){
        const c=new Conn(d=>this.socket.send({id:m.id,d}),()=>{});
        this.conns.set(m.id,c);this.emit('connection',c);c.open=true;c.emit('open');
      }
      else if(m.t==='data')this.conns.get(m.id)?.emit('data',m.d);
      else if(m.t==='leave'){const c=this.conns.get(m.id);this.conns.delete(m.id);if(c){c.open=false;c.emit('close')}}
    },code=>{
      if(this.destroyed)return;
      this.conns.forEach(c=>{c.open=false;c.emit('close')});this.conns.clear();
      if(code===4009)return this.fail('unavailable-id');
      if(!up)this.fail('network');
      this.disconnected=true;this.emit('disconnected');
    });
  }
  reconnect(){
    if(this.destroyed||this.waiting)return;
    this.waiting=setTimeout(()=>{this.waiting=null;if(!this.destroyed)this.listen()},1500);
  }
  connect(id){
    let up=false;
    const code=id.replace('letterswat-','');
    const c=new Conn(d=>this.socket.send({d}),()=>this.socket.close());
    this.socket=relaySocket(`/${code}?role=guest`,m=>{
      if(m.t==='ok'){up=true;c.open=true;c.emit('open')}
      else c.emit('data',m.d);
    },close=>{
      c.open=false;
      if(this.destroyed)return;
      if(up)c.emit('close');else this.fail(close===4004?'peer-unavailable':'network');
    });
    return c;
  }
  destroy(){this.destroyed=true;clearTimeout(this.waiting);this.socket?.close();this.conns.clear()}
}
