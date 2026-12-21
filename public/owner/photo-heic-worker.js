self.addEventListener('message',async event=>{
 try{
  const {file}=event.data||{};
  if(!(file instanceof Blob))throw new Error('HEIC photo data is unavailable.');
  const {decodeHeicToJpeg}=await import('./photo-heic-decoder.js');
  const result=await decodeHeicToJpeg(file);
  if(result.blob)self.postMessage({blob:result.blob});
  else self.postMessage(result,[result.pixels]);
 }catch(error){self.postMessage({error:String(error?.message||'HEIC conversion failed.')});}
});
