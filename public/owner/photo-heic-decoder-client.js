import libheif from 'libheif-js/wasm-bundle.js';

const MAX_PIXELS=50_000_000;

export async function decodeHeicToJpeg(file){
 const decoder=new libheif.HeifDecoder();
 const images=decoder.decode(new Uint8Array(await file.arrayBuffer()));
 if(!images?.length)throw new Error('No image was found in the HEIC file.');
 const image=images[0],width=Number(image.get_width()),height=Number(image.get_height());
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width*height>MAX_PIXELS)throw new Error('The HEIC image is too large to prepare safely.');
 const decoded=await new Promise((resolve,reject)=>{
  try{image.display({data:new Uint8ClampedArray(width*height*4),width,height},result=>result?resolve(result):reject(new Error('HEIC pixels could not be decoded.')));}
  catch(error){reject(error);}
 });
 if(typeof OffscreenCanvas!=='function')return {width,height,pixels:decoded.data.buffer};
 const scale=Math.min(1,2048/Math.max(width,height)),targetWidth=Math.max(1,Math.round(width*scale)),targetHeight=Math.max(1,Math.round(height*scale));
 const source=new OffscreenCanvas(width,height),sourceContext=source.getContext('2d',{alpha:false});
 if(!sourceContext)throw new Error('HEIC photo canvas is unavailable.');
 sourceContext.putImageData(new ImageData(decoded.data,width,height),0,0);
 const target=new OffscreenCanvas(targetWidth,targetHeight),targetContext=target.getContext('2d',{alpha:false});
 if(!targetContext)throw new Error('HEIC photo canvas is unavailable.');
 targetContext.drawImage(source,0,0,targetWidth,targetHeight);source.width=0;source.height=0;
 return {blob:await target.convertToBlob({type:'image/jpeg',quality:0.82})};
}
