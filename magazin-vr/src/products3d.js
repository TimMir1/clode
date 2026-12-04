import * as THREE from 'three';
import catalog from './catalog.json';
const palette={dairy:'#347da6',bread:'#ac743a',veg:'#697f39',fruit:'#bc6c2f',grocery:'#a34839',meat:'#9e4b54',deli_fr:'#c49c41',freezer1:'#387c91',freezer2:'#36568b',drk_isl:'#3e786a',house_sh:'#79669a'};
export function createProductDisplays(parent){
 const cell=256,cols=15,rows=12,canvas=document.createElement('canvas');canvas.width=cols*cell;canvas.height=rows*cell;const ctx=canvas.getContext('2d');
 const lines=(text,x,y,width)=>{let line='',row=0;for(const word of text.split(' ')){const t=line?line+' '+word:word;if(ctx.measureText(t).width>width&&line){ctx.fillText(line,x,y+row*25);line=word;row++;if(row>=5)return}else line=t}ctx.fillText(line,x,y+row*25)};
 catalog.forEach((p,i)=>{const x=(i%cols)*cell,y=Math.floor(i/cols)*cell;ctx.fillStyle=palette[p.category];ctx.fillRect(x,y,cell,cell);ctx.fillStyle='#fbf4df';ctx.fillRect(x+12,y+36,cell-24,cell-64);ctx.fillStyle='#ffffff';ctx.font='bold 14px sans-serif';ctx.fillText('НАРОДНЫЙ • '+p.id.toUpperCase(),x+17,y+24);ctx.fillStyle='#20372d';ctx.font='bold 21px sans-serif';lines(p.name,x+23,y+65,210);ctx.fillStyle='#f9ecc6';ctx.fillRect(x+16,y+228,224,4)});
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;const material=new THREE.MeshStandardMaterial({map:texture,roughness:.72,metalness:0});
 const meshes=[],byId=new Map();
 const fixtures={dairy:{x:.4,w:4.9,z:6.8,levels:[.3,.72,1.14,1.56]},meat:{x:7.3,w:2,z:6.8,levels:[.3,.72,1.14,1.56]},deli_fr:{x:9.5,w:2,z:6.8,levels:[.3,.72,1.14,1.56]},bread:{x:11.8,w:1.6,z:6.85,levels:[.45,.85,1.25]},grocery:{x:1.8,w:3.6,z:3.4,levels:[.2,.58,.96,1.34],sides:2},drk_isl:{x:7.2,w:3.6,z:3.4,levels:[.2,.58,.96,1.34],sides:2},house_sh:{x:.15,z:2.6,w:3.6,levels:[.2,.62,1.04,1.46],side:true}};
 for(const category of Object.keys(palette)){
  const items=catalog.filter(p=>p.category===category),f=fixtures[category];
  items.forEach((p,j)=>{let x,y,z,width,height,depth,normal=new THREE.Vector3(0,0,-1);
   if(f){const sideCount=f.sides||1,perSide=Math.ceil(items.length/sideCount),side=Math.floor(j/perSide),k=j%perSide,columns=Math.ceil(perSide/f.levels.length),row=Math.floor(k/columns),column=k%columns;
    width=Math.min(.38,(f.w-.14)/columns*.74);height=.27;depth=.21;y=f.levels[Math.min(row,f.levels.length-1)]+.012+height/2;
    if(f.side){x=f.x+.45;z=f.z+.08+(column+.5)*(f.w-.16)/columns;normal.set(1,0,0)}else{x=f.x+.07+(column+.5)*(f.w-.14)/columns;z=f.z+(side?.62:.17);if(side)normal.set(0,0,1)}
   }else if(category==='veg'||category==='fruit'){
    const base=category==='veg'?2.2:4.5;const columns=5,row=Math.floor(j/columns),column=j%columns;
    x=13.22+row*.16;z=base+.12+column*.36;y=1.10+row*.16;width=.28;height=.12;depth=.12;normal.set(-1,0,0);if(row>0){const stand=new THREE.Mesh(new THREE.BoxGeometry(.145,row*.16,.30),new THREE.MeshStandardMaterial({color:0x9b713f,roughness:.9}));stand.position.set(x,1.04+row*.08,z);parent.add(stand);}
   }else{
    const base=category==='freezer1'?.4:1.5;const columns=3,row=Math.floor(j/columns),column=j%columns;
    x=base+.13+column*.23;z=.85+row*.28;y=.725;width=.20;height=.08;depth=.24;normal.set(0,1,0);
   }
   const geometry=new THREE.BoxGeometry(width,height,depth);const uv=geometry.attributes.uv,index=catalog.indexOf(p),u0=(index%cols)/cols,v0=1-(Math.floor(index/cols)+1)/rows;
   for(let q=0;q<uv.count;q++)uv.setXY(q,u0+(uv.getX(q)*.98+.01)/cols,v0+(uv.getY(q)*.98+.01)/rows);
   const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);if(f?.side||category==='veg'||category==='fruit')mesh.rotation.y=Math.PI/2;
   mesh.userData.productId=p.id;mesh.userData.normal=normal;mesh.userData.height=height;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);meshes.push(mesh);byId.set(p.id,mesh);
  });
 }
 return {meshes,byId,texture};
}
