// Shader code shared by every material: sky, waves, under-water light, haze.
import { quality } from './globals.js';
export const WAVES = 6;
// Reads inside branches and loops name their mip level: otherwise graphics drivers must run every branch for every pixel.
export const GLSL_UNI = (quality.lite ? '#define LITE\n' : '') + /* glsl */`
uniform float uTime; uniform vec3 uCamPos; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uTrueSun;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uCloudLit; uniform vec3 uCloudShade; uniform float uNight;
uniform sampler2D uHeightTex; uniform sampler2D uSurfTex; uniform sampler2D uSplatTex; uniform sampler2D uNoise; uniform sampler2D uLace;
uniform sampler2D uWaveA; uniform sampler2D uWaveB; uniform sampler2D uCaustic; uniform sampler2D uCloudPano;
uniform vec4 uSwell[${WAVES}]; uniform float uUnder; uniform vec3 uWaterDeep; uniform vec3 uWaterShallow; uniform float uFogAmt; uniform vec4 uWind; uniform vec3 uPlayer; uniform vec2 uRes; uniform vec4 uWx;
`;
export const GLSL_BASE = /* glsl */`
float sat(float x){return clamp(x,0.,1.);} vec3 sat3(vec3 x){return clamp(x,vec3(0.),vec3(1.));}
float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
mat2 rot2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
`;
export const GLSL_SKY = /* glsl */`
vec3 skyBase(vec3 d){
  float y=max(d.y,0.); float mu=max(dot(d,uTrueSun),0.);
  vec3 c=mix(uHorizon,uZenith,1.-exp(-y*2.9));
  c+=uGlow*(pow(mu,5.)*.34+pow(mu,40.)*.55)*exp(-y*.6)+uGlow*pow(mu,2.)*.22*exp(-y*5.);
  return c;
}
vec4 cloudAt(vec3 d){ float u=atan(d.z,d.x)*.15915494+.5; float v=sqrt(clamp(d.y,0.,1.)); return textureLod(uCloudPano,vec2(u,v),0.); }
vec3 cloudLight(vec4 c,vec3 d){
  float mu=max(dot(d,uTrueSun),0.);
  vec3 col=uCloudShade*mix(.46,.96,c.g)+uCloudLit*(c.r*1.10+.62*c.r*c.r*c.g)*(1.+.7*pow(mu,8.));
  return mix(skyBase(normalize(vec3(d.x,.02,d.z))),col,c.b);
}
vec3 skyColor(vec3 d,float disc){
  vec3 c=skyBase(d);
  if(uNight>.01&&d.y>0.){ vec3 g=floor(d*170.); float h=fract(sin(dot(g,vec3(12.9898,78.233,37.719)))*43758.5453); vec3 fr=fract(d*170.)-.5;
    c+=vec3(.75,.85,1.)*step(.9965,h)*smoothstep(.45,.05,length(fr))*uNight*sat(d.y*4.)*(1.+sin(uTime*3.+h*900.)*.35)*1.6; }
  float mu=dot(d,uTrueSun);
  c+=uSunColor*disc*(smoothstep(.99955,.99985,mu)*18.+pow(sat(mu),900.)*1.2)*step(-.03,uTrueSun.y)*(1.-uWx.x);
  if(uNight>.01){ float mm=dot(d,uSunDir); c+=vec3(.9,.95,1.1)*disc*uNight*(smoothstep(.9993,.9995,mm)*2.2+pow(sat(mm),350.)*.18); }
  vec4 cl=cloudAt(d); if(d.y>-.01) c=mix(c,cloudLight(cl,d),cl.a*smoothstep(-.005,.012,d.y));
  if(uWx.x>.01){ // a lid of rolling storm cloud
    vec2 q=d.xz/(max(d.y,0.)+.16); float n=textureLod(uNoise,q*.055+uTime*vec2(.0021,.0013),1.).r,n2=textureLod(uNoise,q*.16-uTime*vec2(.0012,.0034),0.).r; float k=smoothstep(.22,.78,n*.68+n2*.32);
    vec3 s=mix(uZenith*.55+uHorizon*.10,uHorizon*.92+uZenith*.12,k*.75+.25*exp(-max(d.y,0.)*5.)); s+=vec3(.55,.62,.80)*uWx.z*(.35+k); c=mix(c,s,sat(uWx.x*1.25)*(.80+.17*smoothstep(.0,.2,d.y))); }
  return c;
}
vec3 hazeColor(vec3 rd){ vec3 d=normalize(vec3(rd.x,abs(rd.y)*.35+.035,rd.z)); vec3 c=skyBase(d); return uWx.x>.01?mix(c,uHorizon*.67+uZenith*.25+vec3(.30,.34,.44)*uWx.z,sat(uWx.x*1.25)*.96):c; }
vec3 airFog(vec3 col,vec3 wp){
  vec3 v=wp-uCamPos; float dist=length(v); vec3 rd=v/max(dist,1e-3);
  float h=exp(-max(min(uCamPos.y,wp.y),0.)*.012); float f=1.-exp(-pow(dist*.00040*uFogAmt,1.18)*(.35+.65*h));
  return mix(col,hazeColor(rd),sat(f));
}
`;
export const GLSL_WAVES = /* glsl */`
vec4 terr(vec2 p){ return textureLod(uHeightTex,(p+512.5)/1024.,0.); }
// one travelling breaker: x = height, y = forward throw, z = foam
// broad: how wide the crest must at least be (in metres) for the mesh to follow it without jagged teeth
vec3 breaker(float d,vec2 p,float lam,float spd,float brk,float zone,float tail,float amp,float broad){
  float env=smoothstep(zone,zone*.35,d)*smoothstep(-tail,-tail*.15,d); if(env<=.001) return vec3(0.);
  float wob=(textureLod(uNoise,p*.0052,2.).r-.5)*1.5; float ph=(d+spd*uTime)/lam+wob; float id=floor(ph),f=fract(ph);
  float h1=hash12(vec2(id,7.)); float along=textureLod(uNoise,p*.0031+vec2(id*.37,h1),5.).r;
  float A=amp*env*mix(.35,1.,h1)*smoothstep(.34,.58,along); // read soft, so a wave tapers off at its ends
  float broke=smoothstep(brk,brk*.25,d); float least=min(broad/lam,.20),fr=max(mix(.085,.035,broke),least),bk=max(mix(.17,.24,broke),least);
  float x=f-.42; float w=x<0.?fr:bk; float h=exp(-x*x/(w*w)); h*=1.-broke*.35*smoothstep(0.,max(.11,least*1.6),x); // the water drops away behind the lip, gently enough for the mesh
  float foam=broke*(smoothstep(-.06,.0,x)*exp(-max(x,0.)*3.2))+smoothstep(.72,1.,h)*smoothstep(brk*1.9,brk,d)*.8;
  return vec3(A*h,A*h*h*mix(.5,1.5,broke),foam*sat(A*2.2/amp));
}
vec3 surf(vec2 p,vec4 t,float broad){
  vec3 a=breaker(t.g,p,15.,2.7,11.,46.,5.,.62,broad);
  vec3 b=breaker(t.a,p,44.,6.2,13.,88.,34.,1.9,broad)*step(.02,t.b);
  return a+b;
}
vec3 surf(vec2 p,vec4 t){ return surf(p,t,0.); }
vec3 swellAt(vec2 p,float ex,out vec2 sl){
  vec3 o=vec3(0.); sl=vec2(0.);
  for(int i=0;i<${WAVES};i++){ vec4 w=uSwell[i]; float k=w.z,A=w.w*ex; float ph=dot(w.xy,p)*k-sqrt(9.81*k)*uTime+float(i)*1.7; float s=sin(ph),c=cos(ph);
    o.xz-=w.xy*A*.78*c; o.y+=A*s; sl+=w.xy*A*k*c; }
  return o;
}
vec4 rippleA(vec2 p){ return texture2D(uWaveA,p/43.); }
vec4 rippleB(vec2 p){ return texture2D(uWaveB,rot2(.61)*p/7.7); }
float waterY(vec2 p){ // height of the surface above a fixed point (used for the water line on the lens)
  vec4 t=terr(p); vec2 sl; vec3 s=swellAt(p,t.b,sl); vec2 q=p-s.xz; t=terr(q); s=swellAt(q,t.b,sl);
  float rip=mix(.45,1.,t.b); return s.y+surf(q,t).x+textureLod(uWaveA,q/43.,0.).x*rip+textureLod(uWaveB,rot2(.61)*q/7.7,0.).x*rip;
}
`;
export const GLSL_UNDER = /* glsl */`
const vec3 ABS_DOWN=vec3(.031,.014,.013);   // light lost on the way down
const vec3 ABS_VIEW=vec3(.047,.021,.018);   // light lost on the way to the eye
float causticAt(vec3 wp,float lod){
  float dep=max(-wp.y,0.); vec2 uv=wp.xz+uSunDir.xz/max(uSunDir.y,.25)*dep; float l=clamp(dep*.10,0.,2.6)+lod;
  float a=textureLod(uCaustic,uv/11.3,l).r, b=textureLod(uCaustic,rot2(.9)*uv/17.9+.37,l).r;
  return a*.62+b*.62;
}
vec3 underInscatter(vec3 rd,float camDepth){
  float up=rd.y*.5+.5; vec3 deep=uWaterDeep,shal=uWaterShallow; float s=dot(uSunColor,vec3(.33))*.62+.02;
  vec3 c=mix(deep*.55,deep*1.25,smoothstep(0.,.55,up)); c=mix(c,shal*.95,smoothstep(.42,1.,up)*exp(-camDepth*.045));
  float mu=max(dot(rd,uSunDir),0.); c+=shal*(pow(mu,3.)*.35+pow(mu,18.)*.8)*exp(-camDepth*.06);
  return c*s*exp(-camDepth*.028)+vec3(.002,.009,.016);
}
vec3 underFog(vec3 col,vec3 rd,float dist,float camDepth){ vec3 T=exp(-ABS_VIEW*dist); return col*T+underInscatter(rd,camDepth)*(1.-exp(-ABS_VIEW.yyz*dist*1.35)); }
`;
export const GLSL_ALL = GLSL_UNI + GLSL_BASE + GLSL_SKY + GLSL_WAVES + GLSL_UNDER;
