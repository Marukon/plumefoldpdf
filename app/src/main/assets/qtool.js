let binary,compiled,nodeFactory;
export async function qpdf(files,args){
 let factory;
 if(typeof process!=='undefined'&&process.versions?.node){
   const {readFile}=await import('node:fs/promises');const {compileFunction}=await import('node:vm');
   // Exercise the browser runtime without installing Emscripten's Node process handlers.
   nodeFactory??=compileFunction(await readFile(new URL('./vendor/qpdf/qpdf.js',import.meta.url),'utf8')+';return Module;', ['process','exports','module'])(undefined,undefined,undefined);
   factory=nodeFactory;
   binary??=await (await import('node:fs/promises')).readFile(new URL('./vendor/qpdf/qpdf.wasm',import.meta.url));
 }else{
   factory=(await import('./vendor/qpdf/qpdf.mjs')).default;
   binary??=new Uint8Array(await (await fetch(new URL('./vendor/qpdf/qpdf.wasm',import.meta.url))).arrayBuffer());
 }
 compiled??=await WebAssembly.compile(binary);const errors=[];const m=await factory({instantiateWasm(imports,done){const i=new WebAssembly.Instance(compiled,imports);done(i,compiled);return i.exports;},print:()=>{},printErr:s=>errors.push(String(s)),quit:(c,e)=>{throw e}});
 for(const [key,data] of Object.entries(files))m.FS.writeFile(key,data);
 const code=m.callMain(args);
 if(code!==0&&code!==3)throw Error('PDF 结构处理失败：'+errors.slice(-2).join(' '));
 return m.FS.readFile('out.pdf');
}