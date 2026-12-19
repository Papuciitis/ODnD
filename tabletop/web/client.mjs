import {applyDelta} from './view-sync.mjs';

export function apiAddress(value) {
  if (!value) return '';
  const url=new URL(value);
  if (url.username || url.password || (url.protocol!=='https:' && !(url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) {
    throw new Error('Use an HTTPS game server, or localhost for the local preview.');
  }
  return url.origin;
}
export function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
}
export function invitation(text) {
  let params;
  if (/^[a-f0-9]{16}$/.test(text.trim())) return {id:text.trim()};
  try {params=new URLSearchParams(new URL(text).hash.slice(1));} catch {throw new Error('Paste a complete invitation link or the 16-character game code.');}
  const id=params.get('room'),key=params.get('key'),server=params.get('server');
  if (!id || !/^[a-f0-9]{16}$/.test(id) || (key && !/^[a-f0-9]{64}$/.test(key))) throw new Error('This game invitation is invalid.');
  return {id,key,server:server ? apiAddress(server) : ''};
}
export class GameClient {
  constructor({onState,onStatus}) {this.onState=onState;this.onStatus=onStatus;this.api='';this.generation=0;}
  setServer(value) {this.api=apiAddress(value);}
  async request(route,{key,body,raw=false,ack=false,keepalive=false,method=body===undefined?'GET':'POST'}={}) {
    if (!this.api) throw new Error('Connect a game server in Connection settings, or start the local preview.');
    let response;
    try {
      response=await fetch(this.api+route,{method,keepalive,
        headers:{...(ack?{Accept:'application/vnd.odnd.ack+json'}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...(key?{Authorization:'Bearer '+key}:{})},
        ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
    } catch {throw new Error('Could not reach the game server. Reconnect to check whether your last change saved.');}
    if (!response.ok) {
      let problem;try {problem=await response.json();} catch {}
      const error=new Error(problem?.error || 'The game server could not complete that action.');
      error.status=response.status;throw error;
    }
    return raw ? response : response.json();
  }
  disconnect() {
    this.stream=null;this.generation++;clearTimeout(this.retry);clearInterval(this.heartbeat);
    if (this.socket) this.socket.close();this.socket=null;this.ready=false;
  }
  connect(id,key) {
    this.disconnect();this.id=id;this.key=key;this.attempt=0;
    const generation=this.generation;
    const open=()=>{
      if (generation!==this.generation) return;
      this.onStatus('connecting');
      const socket=new WebSocket(this.api.replace(/^http/,'ws')+`/api/rooms/${id}/socket`);
      this.socket=socket;let lastMessage=Date.now();
      const stream=this.stream={view:null,online:[],updates:false,target:0};
      const current=()=>this.stream===stream && generation===this.generation && socket===this.socket && this.id===id && this.key===key;
      const accept=view=>{
        if(!current() || view.id!==id || view.revision<stream.view?.revision)return;
        stream.view=view;
        const resumed=!this.ready;this.ready=true;this.attempt=0;
        if(resumed)this.onStatus('ready');
        this.onState(view,stream.online);
      };
      // Never replay the action. Recover only this player's current view.
      // If a second gap arrived during the read, catch up before returning.
      stream.refresh=revision=>{
        stream.target=Math.max(revision,stream.target);
        if(!stream.recovery){
          stream.recovery=(async()=>{
            do{
              const target=stream.target;
              const snapshot=await this.request('/api/rooms/'+id+'/view',{key});
              if(!current())return;
              if(snapshot.id!==id || snapshot.self.id!==stream.view.self.id || snapshot.revision<target)throw new Error('Refresh the table.');
              accept(snapshot);
            }while(current() && stream.view.revision<stream.target);
          })().catch(()=>{if(current())socket.close();}).finally(()=>{stream.recovery=null;});
        }
        return stream.recovery;
      };
      socket.onopen=()=>{
        if(generation!==this.generation || socket!==this.socket){socket.close();return;}
        socket.send(JSON.stringify({type:'hello',key,updates:true}));
        clearInterval(this.heartbeat);
        this.heartbeat=setInterval(()=>{
          if (Date.now()-lastMessage>65000) {socket.close();return;}
          if(socket.readyState===WebSocket.OPEN) socket.send('ping');
        },25000);
      };
      socket.onmessage=event=>{
        if(generation!==this.generation || socket!==this.socket)return;
        lastMessage=Date.now();if(event.data==='pong')return;
        try {
          const message=JSON.parse(event.data);
          if(message.type==='state' && message.view.id===id){
            stream.updates=message.updates===true;stream.online=message.online || [];accept(message.view);
          }else if(stream.updates && message.type==='presence'){
            stream.online=message.online;this.onState(stream.view,stream.online);
          }else if(stream.updates && message.type==='delta' && message.id===id){
            if(message.online)stream.online=message.online;
            if(message.revision<=stream.view.revision){
              if(message.online)this.onState(stream.view,stream.online);
              return;
            }
            if(message.base!==stream.view.revision){stream.refresh(message.revision);return;}
            accept(applyDelta(stream.view,message));
          }
        } catch {socket.close();}
      };
      socket.onerror=()=>{};
      socket.onclose=event=>{
        if(generation!==this.generation || socket!==this.socket)return;
        this.stream=null;this.ready=false;clearInterval(this.heartbeat);
        if(event.code===1008){this.onStatus('blocked');return;}
        this.onStatus('offline');
        this.retry=setTimeout(open,Math.min(10000,1000*2**this.attempt++)+Math.random()*200);
      };
    };
    open();
  }
  async room(route,options={}) {
    const stream=this.stream,ack=route==='command' && this.ready && stream?.updates;
    const current=()=>stream===this.stream && this.ready;
    let result;
    try{result=await this.request(`/api/rooms/${this.id}/${route}`,{key:this.key,ack,...options});}
    catch(error){
      if(ack && current() && error.status===409)await stream.refresh(stream.view.revision);
      throw error;
    }
    if(!ack || result.self)return result;
    // The server sends the socket update before acknowledging the write.
    // HTTP can overtake it. Give the frame a chance, then recover if missing.
    if(current() && stream.view.revision<result.revision){
      await new Promise(resolve=>setTimeout(resolve,100));
      if(current() && stream.view.revision<result.revision)await stream.refresh(result.revision);
    }
    if(!current() || result.id!==this.id || stream.view.revision<result.revision)throw new Error('Reconnect to check the saved change.');
    return stream.view;
  }
}
