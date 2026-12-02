export const uid=()=>crypto.randomUUID();
export const papers={A4:[595.276,841.89],A3:[841.89,1190.55],A5:[419.528,595.276],Letter:[612,792]};
export const card=(node,label,marks=[])=>({id:uid(),node,label,marks});
export function number(v,min,max,integer=false){
  if(String(v).trim()===''||!Number.isFinite(+v)||+v<min||+v>max||(integer&&!Number.isInteger(+v)))throw Error('请输入 '+min+' 至 '+max+(integer?' 的整数。':' 之间的数值。'));return +v;
}
// Shift the decimal exponent before flooring: a whole-byte MB limit must stay inclusive.
export function megabytesToBytes(mb){
 const [mantissa,exp=0]=String(mb).split('e');
 return Math.floor(Number(mantissa+'e'+(Number(exp)+6)));
}
export function range(txt,n){
 const ids=new Set();for(const s of txt.replace(/[，、]/g,',').replace(/[–—－]/g,'-').split(',')){
 const m=s.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)throw Error('页码示例：1,3–5');let a=number(m[1],1,n,true),b=number(m[2]??a,a,n,true);for(let i=a;i<=b;i++)ids.add(i-1);}
 return [...ids].sort((a,b)=>a-b);
}
export function parts(cards,mode,value){
 const n=cards.length;if(!n)throw Error('请先添加页面。');
 if(mode==='single')return [cards];
 if(mode==='range')return value.trim().split(/[;；\n]/).map(s=>range(s,n).map(i=>cards[i]));
 let starts=[0];if(mode==='fixed'){const k=number(value,1,100000,true);for(let i=k;i<n;i+=k)starts.push(i);}
 else if(mode==='cuts')starts.push(...range(value,n-1).map(i=>i+1));
 else if(mode==='marks'){const depth=number(value,1,32,true);cards.forEach((c,i)=>{if(i&&c.marks?.some(m=>m[0]<=depth))starts.push(i)});if(starts.length===1&&!cards[0].marks?.some(m=>m[0]<=depth))throw Error('所选层级没有书签。');}
 else throw Error('未知拆分方式');return starts.map((x,i)=>cards.slice(x,starts[i+1]??n));
}
export function replaceGroup(all,selected,newCards){
 const first=all.findIndex(p=>selected.has(p.id));if(first<0)throw Error('请先选择页面。');return all.flatMap((p,i)=>i===first?newCards:selected.has(p.id)?[]:[p]);
}
export function interleave(front,back,reverse){if(!front.length||!back.length)throw Error('需要正面和背面两组页面。');let b=reverse?back.slice().reverse():back;return Array.from({length:Math.max(front.length,b.length)},(_,i)=>[front[i],b[i]].filter(Boolean)).flat();}
export function sourceIds(n){return n.kind==='src'?[n.sid]:n.kind==='grid'?n.items.flatMap(sourceIds):n.child?sourceIds(n.child):[];}
export function geometry(n,sourceSize){
 if(n.kind==='src')return sourceSize(n);
 if(n.kind==='blank'||n.kind==='grid'||n.kind==='size')return n.size;
 const [w,h]=geometry(n.child,sourceSize);
 if(n.kind==='rotate')return n.angle%180?[h,w]:[w,h];
 if(n.kind==='crop')return [w*(n.box[2]-n.box[0]),h*(n.box[3]-n.box[1])];
 throw Error('未知页面变换');
}
export function gridPages(pages,rows,cols,size,gap,column){
 let out=[];for(let i=0;i<pages.length;i+=rows*cols){let group=pages.slice(i,i+rows*cols);out.push(card({kind:'grid',items:group.map(p=>p.node),rows,cols,size,gap,column},'拼版 · '+group.length+' 页',group.flatMap(p=>p.marks)));}return out;
}
export function divide(c,rows,cols){
 let res=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)res.push(card({kind:'crop',child:c.node,box:[x/cols,y/rows,(x+1)/cols,(y+1)/rows]},c.label+' · '+(res.length+1),res.length?[]:c.marks));return res;
}
export class History{
 constructor(cards=[]){this.cards=cards;this.past=[];this.future=[];}
 set(next){this.past.push(this.cards);if(this.past.length>35)this.past.shift();this.future=[];this.cards=next;}
 undo(){if(this.past.length){this.future.push(this.cards);this.cards=this.past.pop();}}
 redo(){if(this.future.length){this.past.push(this.cards);this.cards=this.future.pop();}}
}
