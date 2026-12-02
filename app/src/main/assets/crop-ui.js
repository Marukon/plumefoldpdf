import {$,el,modal,button} from './ui.js';
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export async function editBox(engine,c,split=false){
 const data=await engine.call('thumb',{node:c.node,width:700}),url=URL.createObjectURL(new Blob([data],{type:'image/png'}));
 try{return await modal(split?'自定分割线':'裁剪选中页',(body,close)=>{
 let box=[0,0,1,1],axis='x',pos=.5;const stage=el('div',null,'cropstage'),img=el('img'),overlay=el('div',null,'cropbox'),line=el('div',null,'cutline'),fields=el('div',null,'fields'),inputs=[];img.src=url;img.alt='选区首页预览';stage.append(img,split?line:overlay);body.append(stage);
 function sync(){
  overlay.style.cssText='left:'+box[0]*100+'%;top:'+box[1]*100+'%;width:'+(box[2]-box[0])*100+'%;height:'+(box[3]-box[1])*100+'%';
  line.style.cssText=axis==='x'?'left:'+pos*100+'%;top:0;height:100%;width:3px':'top:'+pos*100+'%;left:0;width:100%;height:3px';
  if(split)inputs[0].value=+(pos*100).toFixed(1);else inputs.forEach((a,i)=>a.value=+((i<2?box[i]:1-box[i])*100).toFixed(1));
 }
 function field(name,i){let l=el('label',name),a=el('input');a.type='number';a.step='0.1';a.min='0';a.max='99.9';inputs.push(a);l.append(a);fields.append(l);a.onchange=()=>{let v=Number(a.value)/100;if(!Number.isFinite(v))return sync();if(split)pos=clamp(v,.001,.999);else box[i]=i<2?clamp(v,0,box[i+2]-.001):clamp(1-v,box[i-2]+.001,1);sync()};}
 if(split){let lab=el('label','方向'),s=el('select');s.add(new Option('纵切 · 左右两页','x'));s.add(new Option('横切 · 上下两页','y'));lab.append(s);fields.append(lab);s.onchange=()=>{axis=s.value;sync()};field('分割位置（%）',0);}
 else ['左边距','上边距','右边距','下边距'].forEach((k,i)=>field(k+'（%）',i));
 let drag=null;stage.onpointerdown=e=>{let r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;drag=[Math.abs(x-box[0])<Math.abs(x-box[2])?0:2,Math.abs(y-box[1])<Math.abs(y-box[3])?1:3];stage.setPointerCapture(e.pointerId);if(split){pos=clamp(axis==='x'?x:y,.001,.999);sync()}};
 stage.onpointermove=e=>{if(!drag)return;let r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;if(split)pos=clamp(axis==='x'?x:y,.001,.999);else{const [h,v]=drag;box[h]=h===0?clamp(x,0,box[2]-.001):clamp(x,box[0]+.001,1);box[v]=v===1?clamp(y,0,box[3]-.001):clamp(y,box[1]+.001,1);}sync()};stage.onpointerup=stage.onpointercancel=()=>drag=null;
 body.append(fields,button('应用到选中页',()=>close(split?{axis,pos}:box),'primary'));sync();
 });}finally{URL.revokeObjectURL(url)}
}