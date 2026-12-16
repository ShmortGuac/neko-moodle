import {WebGLRenderer, Scene, OrthographicCamera, TorusKnotGeometry, ShaderMaterial, Mesh, Points, BufferGeometry, Float32BufferAttribute, PointsMaterial} from 'three';

// One reusable canvas follows the active view. Keep the CSS fallback on older GPUs.
const canvas = document.createElement('canvas');
canvas.setAttribute('aria-hidden','true');
const gl = canvas.getContext('webgl2',{alpha:true,antialias:true});
if(gl){
 const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
 const scene=new Scene(), camera=new OrthographicCamera(-2,2,2,-2,.1,30);
 camera.position.z=8;
 const sculpture=new Mesh(new TorusKnotGeometry(.91,.35,320,48,2,3),new ShaderMaterial({
 vertexShader:`varying vec3 n; varying vec2 coord;
 void main(){coord=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 n; varying vec2 coord;
 void main(){
 vec3 v=normalize(n);
 float bands=sin(coord.x*754.);
 float y=v.y+.23*v.x+.028*bands;
 float shade=.15+.65*smoothstep(-.36,.64,y);
 shade+=.47*exp(-65.*pow(abs(y+.56),2.))-.36*exp(-110.*pow(abs(y-.19),2.));
 shade+=.26*pow(1.-abs(v.z),3.)+.07*bands;
 gl_FragColor=vec4(vec3(shade),1.);
 }`
 }));
 scene.add(sculpture);
 const dots=new BufferGeometry();
 dots.setAttribute('position',new Float32BufferAttribute(Array.from({length:156},()=>Math.random()*5-2.5),3));
 const dust=new Points(dots,new PointsMaterial({size:1.65,color:0x999999,transparent:true,opacity:.58,sizeAttenuation:false}));
 scene.add(dust);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let target,visible=false,frame,last=0,time=0,dx=0,dy=0;
 function draw(now){
   if(now-last>33||!last||reduced.matches){
     last=now;
     if(!reduced.matches)time+=.005;
     sculpture.rotation.x+=((.42+Math.sin(time)*.13+dy)-sculpture.rotation.x)*.05;
     sculpture.rotation.y+=((-.28+Math.sin(time*.8)*.18+dx)-sculpture.rotation.y)*.05;
     sculpture.rotation.z=.3+time*.17;
     dust.rotation.z=-time*.28;
     renderer.render(scene,camera);
   }
   if(!reduced.matches)frame=requestAnimationFrame(draw);
 }
 function update(){
   cancelAnimationFrame(frame);
   if(!visible||document.hidden||!target)return;
   const w=target.clientWidth,h=target.clientHeight;
   if(!w||!h)return;
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
   renderer.setSize(w,h,false);
   camera.right=2*Math.max(w/h,1);camera.left=-camera.right;
   camera.top=2*Math.max(h/w,1);camera.bottom=-camera.top;
   camera.updateProjectionMatrix();
   last=0;draw(performance.now());
 }
 const resize=new ResizeObserver(update);
 const observer=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;update()});
 function attach(){
   const next=document.querySelector('[data-sculpture]');
   if(target===next)return;
   resize.disconnect();observer.disconnect();visible=false;target=next;update();
   if(target){target.append(canvas);resize.observe(target);observer.observe(target);}
 }
 addEventListener('pointermove',e=>{if(visible&&!reduced.matches){dx=(e.clientX/innerWidth-.5)*.36;dy=(e.clientY/innerHeight-.5)*.28;}});
 reduced.addEventListener('change',update);
 document.addEventListener('visibilitychange',update);
 const app=document.querySelector('#app');
 if(app)new MutationObserver(attach).observe(app,{subtree:true,childList:true});
 attach();
}
