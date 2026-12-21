// Core keeps no copy wider than 1600px and refuses very large pictures (today's phone
// cameras exceed its limit), so a photo is made smaller before it is sent.
const MAX_SIDE=2048,MAX_BYTES=8*1024*1024;

export async function shrinkPhoto(file:File):Promise<Blob>{
 // The bitmap already has the camera's rotation applied.
 const bitmap=await createImageBitmap(file).catch(()=>null);
 if(!bitmap)return file;
 try{
  const scale=Math.min(1,MAX_SIDE/Math.max(bitmap.width,bitmap.height));
  if(scale===1&&file.size<=MAX_BYTES)return file;
  const canvas=document.createElement("canvas");
  canvas.width=Math.round(bitmap.width*scale);
  canvas.height=Math.round(bitmap.height*scale);
  const context=canvas.getContext("2d");
  if(!context)return file;
  // JPEG has no transparency.
  context.fillStyle="#fff";
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const smaller=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",0.85));
  return smaller??file;
 }finally{bitmap.close()}
}
