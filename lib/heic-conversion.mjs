export const HEIC_CONVERSION_TIMEOUT_MS=40_000;

export async function convertWithTimeout(filename,convert,timeoutMs=HEIC_CONVERSION_TIMEOUT_MS){
 const controller=new AbortController();let timer;
 try{
  return await Promise.race([
   Promise.resolve().then(()=>convert(controller.signal)),
   new Promise((_,reject)=>{timer=setTimeout(()=>{reject(new Error('HEIC conversion timed out.'));controller.abort();},timeoutMs);})
  ]);
 }catch{
  throw new Error(`Could not convert ${filename}. Save it as JPEG and try again.`);
 }finally{clearTimeout(timer);}
}

export function convertHeicInWorker(file,signal){
 return new Promise((resolve,reject)=>{
  const worker=new Worker('/owner/photo-heic-worker.js',{type:'module',name:'photo-heic-converter'});
  let settled=false;
  const finish=(error,value)=>{
   if(settled)return;settled=true;signal?.removeEventListener('abort',onAbort);worker.terminate();
   if(error)reject(error);else resolve(value);
  };
  const onAbort=()=>finish(new Error('HEIC conversion was cancelled.'));
  if(signal?.aborted){onAbort();return;}
  signal?.addEventListener('abort',onAbort,{once:true});
  worker.addEventListener('message',event=>{
   const result=event.data||{};if(result.error){finish(new Error(result.error));return;}
   if(result.blob instanceof Blob){finish(null,result.blob);return;}
   try{
    const width=Number(result.width),height=Number(result.height),pixels=result.pixels;
    if(!Number.isInteger(width)||!Number.isInteger(height)||!(pixels instanceof ArrayBuffer)||pixels.byteLength!==width*height*4)throw new Error('HEIC decoder returned incomplete image data.');
    const source=document.createElement('canvas');source.width=width;source.height=height;
    const context=source.getContext('2d',{alpha:false});if(!context)throw new Error('Photo canvas is unavailable.');
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0);finish(null,source);
   }catch(error){finish(error);}
  });
  worker.addEventListener('error',event=>finish(event.error||new Error('HEIC decoder worker failed.')),{once:true});
  worker.postMessage({file});
 });
}
