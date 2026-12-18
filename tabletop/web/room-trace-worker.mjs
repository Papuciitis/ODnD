import {traceRoom} from './room-trace.mjs';

// The canvas buffer is transferred here once per click, never uploaded.
self.onmessage=({data})=>{
  try{self.postMessage(traceRoom(data));}
  catch(error){self.postMessage({error:error.message});}
};
