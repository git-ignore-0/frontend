// Native Web Locks boundary for the existing VM harness; financial transitions still execute real code.
export function csaTestLocks(){
 const held=new Set();
 return {held,request(name,options,work){
  if(options.mode!=="exclusive"||options.ifAvailable!==true)throw Error("Unexpected CSA lock options");
  if(held.has(name))return Promise.resolve(work(null));
  held.add(name);
  try{return Promise.resolve(work({name,mode:'exclusive'})).finally(()=>held.delete(name))}
  catch(error){held.delete(name);return Promise.reject(error)}
 }};
}
