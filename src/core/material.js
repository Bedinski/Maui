import * as THREE from 'three';
import { U, quality } from './globals.js';
import { GLSL_ALL } from './glsl.js';
import { useBlock, lightsFromBlock } from './shared.js';
// All solid things use one lighting recipe: a soft two-step cel ramp, cool painted shade, brush-stroke
// variation in the colour, and proper under-water light (caustics, colour loss with depth).
const LIGHTS = `#ifdef FOLIAGE
#define SHINE ( 1.0 - 0.75 * vLeaf )
#else
#define SHINE 1.0
#endif
` + THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  `float rawNL = dot( geometryNormal, directLight.direction );
	#ifdef FOLIAGE
	float dotNL = 0.08 + smoothstep( -0.6, 0.12, rawNL ) * 0.56 + smoothstep( 0.2, 0.7, rawNL ) * 0.44;
	dotNL += pow( saturate( dot( -geometryViewDir, directLight.direction ) ), 4.0 ) * 0.55;
	dotNL = mix( smoothstep( 0.0, 0.26, rawNL ) * 0.66 + smoothstep( 0.32, 0.86, rawNL ) * 0.34, dotNL, vLeaf ); // bark and nuts share the mesh but are lit as solid things
	#else
	float dotNL = smoothstep( 0.0, 0.26, rawNL ) * 0.66 + smoothstep( 0.32, 0.86, rawNL ) * 0.34;
	#endif`).replace('reflectedLight.directSpecular += irradiance * specularBRDF', 'reflectedLight.directSpecular += min( specularBRDF, vec3( 6.0 ) ) * smoothstep( 0.0, 0.2, rawNL ) * directLight.color * SHINE')
  .replace('vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', s => quality.lite ? `#ifdef FOLIAGE\n\tvec3 specularBRDF = vec3( 0.0 ); // leaves fill the screen and barely shine: phones skip their highlights\n\t#else\n\t${s}\n\t#endif` : s)
  // there is no mirror picture of the surroundings here, so skip its maths, and use the plain form for sky light
  + `
#undef RE_IndirectSpecular
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse( irr, p, n, v, c, m, rl ) rl.indirectDiffuse += ( irr ) * BRDF_Lambert( m.diffuseContribution ) * 0.955
`;
// shadow edges: a fixed soft filter. The stock one turns its samples at random per pixel, which shows as a fine grid
{ const C = THREE.ShaderChunk, s = C.shadowmap_pars_fragment, a = s.indexOf('vec2 radius = shadowRadius * texelSize;'), b = s.indexOf(') * 0.2;', a); if (a > 0 && b > a) C.shadowmap_pars_fragment = s.slice(0, a) + `vec2 su = shadowCoord.xy * shadowMapSize, sb = floor( su + 0.5 ), st = su + 0.5 - sb; sb = ( sb - 0.5 ) * texelSize; float sz = shadowCoord.z;
#define SH(x,y) texture( shadowMap, vec3( sb + vec2( x, y ) * texelSize, sz ) )

#if defined( FOLIAGE ) || ${quality.lite ? 1 : 0}
${`vec2 w0 = 3.0 - 2.0 * st, w1 = 1.0 + 2.0 * st, o0 = ( 2.0 - st ) / w0 - 1.0, o1 = st / w1 + 1.0;
shadow = ( w0.x * w0.y * SH( o0.x, o0.y ) + w1.x * w0.y * SH( o1.x, o0.y ) + w0.x * w1.y * SH( o0.x, o1.y ) + w1.x * w1.y * SH( o1.x, o1.y ) ) / 16.0;`}
#else
${`vec2 w0 = 4.0 - 3.0 * st, w2 = 1.0 + 3.0 * st, o0 = ( 3.0 - 2.0 * st ) / w0 - 2.0, o1 = ( 3.0 + st ) / 7.0, o2 = st / w2 + 2.0;
shadow = ( w0.y * ( w0.x * SH( o0.x, o0.y ) + 7.0 * SH( o1.x, o0.y ) + w2.x * SH( o2.x, o0.y ) ) + 7.0 * ( w0.x * SH( o0.x, o1.y ) + 7.0 * SH( o1.x, o1.y ) + w2.x * SH( o2.x, o1.y ) ) + w2.y * ( w0.x * SH( o0.x, o2.y ) + 7.0 * SH( o1.x, o2.y ) + w2.x * SH( o2.x, o2.y ) ) ) / 144.0;`}
#endif
vec2 se = min( shadowCoord.xy, 1.0 - shadowCoord.xy ); shadow = mix( 1.0, shadow, smoothstep( 0.0, 0.07, min( se.x, se.y ) ) );` + s.slice(b + 8); else console.warn('shadow filter not replaced'); }
const FRAG_LIGHTS = lightsFromBlock(THREE.ShaderChunk.lights_fragment_begin).replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSun;')
  .replace(/(getPointLightInfo\([^;]*;[\s\S]*?)(RE_Direct\([^;]*;)/, '$1if( directLight.color.r + directLight.color.g + directLight.color.b > 0.002 ) { $2 }'); // lamps that are off or far away cost nothing
const WIND = {
  none: '',
  // trunks only lean; each frond rides up and down as one piece, slowly, so its shadow does too
  palm: `{ vec3 o=(modelMatrix*IM[3]).xyz; float ph=o.x*.11+o.z*.09; float gust=.55+.45*sin(uTime*.37+ph*.6); float lean=aWind.x*aWind.x*(sin(uTime*.9+ph)*.28+.42)*gust*uWind.z;
    wp4.xz+=uWind.xy*lean; float fl=aWind.y; float a=uTime*(1.15+aWind.z*.35)+aWind.z*6.28+ph; wp4.y+=sin(a)*fl*.11*gust*uWind.z; wp4.xz+=uWind.xy*(sin(a*.8+1.)*.07+.12*gust)*fl*uWind.z; }`,
  leaf: `{ vec3 o=(modelMatrix*IM[3]).xyz; float ph=o.x*.13+o.z*.1; float a=uTime*1.7+wp4.x*.8+wp4.z*.7; float g=.5+.5*sin(uTime*.4+ph); wp4.xyz+=vec3(uWind.x,.25,uWind.y)*sin(a)*.05*aWind.x*(.6+g)*uWind.z; wp4.xz+=uWind.xy*aWind.y*.05*(sin(uTime*.8+ph)+1.)*g*uWind.z; }`,
  sea: `{ vec3 o=(modelMatrix*IM[3]).xyz; float hgt=max(wp4.y-o.y,0.); float ph=o.x*.35+o.z*.31; float s=sin(uTime*.85+ph)+.35*sin(uTime*2.1+ph*2.+hgt*1.5); wp4.xz+=vec2(.8,.6)*s*SEAFLEX*hgt*hgt; }`,
};
let id = 0;
export function makeMat(opts = {}) {
  const { wind = 'none', foliage = false, seaflex = 0.05, vertPars = '', vert = '', local = '', fragPars = '', albedo = '', normal = '', post = '', uniforms = {}, paint = 0.16, rim = 0.16, key = '', lift = 0, under = null, ink = !foliage, lod = !/grass|weed|ground|rock/.test(key), depthMat = null, attrWind = wind === 'palm' || wind === 'leaf', ...mp } = opts;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...mp });
  const patchVertex = (sh) => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
#ifndef LIBV
#define LIBV
uniform float uTime; uniform vec3 uCamPos; uniform vec4 uWind; uniform vec3 uPlayer; uniform sampler2D uHeightTex; uniform sampler2D uSplatTex; uniform sampler2D uNoise; uniform sampler2D uSurfTex;
varying vec3 vWP; varying float vInst; varying float vLod; varying float vLeaf; uniform vec3 uSunDir;
#ifdef USE_INSTANCING
#define IM instanceMatrix
#else
#define IM mat4(1.)
#endif
#define SEAFLEX ${seaflex.toFixed(4)}
${attrWind ? 'attribute vec3 aWind;' : ''}
#endif
${vertPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${local}`)
      .replace('#include <project_vertex>', `
vec4 wp4 = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
wp4 = instanceMatrix * wp4; wp4.w = 1.; vLod = 0.;
{ // the unused bottom row carries two distances: where the near and far versions trade places (minus on the far one), and where the thing ends
  float sw=instanceMatrix[0][3],en=instanceMatrix[1][3]; if(sw!=0.||en>0.){ vec3 io=instanceMatrix[3].xyz; float ld=length(io-uCamPos); if(en>0.) wp4.xyz=mix(io,wp4.xyz,smoothstep(en,en*.8,ld)); if(sw!=0.){ float f=smoothstep(abs(sw)*${quality.lite ? '.95' : '.88'},abs(sw)*${quality.lite ? '1.05' : '1.12'},ld); vLod=sw>0.?f:f-1.; } } }
vInst = fract( dot( instanceMatrix[3].xyz, vec3( 0.137, 0.0, 0.219 ) ) );
#else
vInst = 0.5; vLod = 0.;
#endif
wp4 = modelMatrix * wp4;
${vert}
${WIND[wind]}
vWP = wp4.xyz; vLeaf = ${attrWind ? 'step( 0.0001, aWind.z )' : '1.'};
vec4 mvPosition = viewMatrix * wp4;
gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
vec4 worldPosition = wp4;${lift ? ` worldPosition.xyz += uSunDir * vLeaf * ${lift.toFixed(2)}; /* a crown is not speckled by its own leaves, only shaded by what stands in front of it */` : ''}
#endif`);
    sh.vertexShader = useBlock(sh.vertexShader);
  };
  m.onBeforeCompile = (sh) => {
    patchVertex(sh);
    sh.fragmentShader = (foliage ? '#define FOLIAGE\n' : '') + sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_ALL}\nvarying vec3 vWP; varying float vInst; varying float vLod; varying float vLeaf; vec3 gSun=vec3(1.); vec3 gAmb=vec3(1.); float gUnder=0.; vec3 gEmit=vec3(0.); vec3 gN=vec3(0.,1.,0.);\n${fragPars}`)
      .replace('#include <lights_physical_pars_fragment>', LIGHTS)
      .replace('#include <color_fragment>', `#include <color_fragment>
${lod ? `if(vLod!=0.){ float lg=ign(gl_FragCoord.xy); if(vLod>0.?lg<vLod:lg>=1.+vLod) discard; }` : ''}
${paint ? `{ vec2 bp=abs(vWP.xz)+vWP.y*vec2(.73,.41); float br=texture2D(uNoise,bp*.31).g-.5, bl=texture2D(uNoise,bp*.047).r-.5; diffuseColor.rgb*=1.+(br*.9+bl*1.1)*${paint.toFixed(3)}; }` : ''}
${(foliage || wind !== 'none') && !/grass|weed/.test(key) ? `{ vec3 cv=vWP-uCamPos; float cd=length(cv); if(cd<7.){ // leaves and trunks melt away close to the lens, and wherever they would hide the player
  float see=smoothstep(.45,1.3,cd); vec3 cp=uPlayer+vec3(0.,1.05,0.)-uCamPos; float pl=dot(cp,cp),pk=dot(cv,cp)/max(pl,.01); if(pl<56.&&pk>0.&&pk<.9&&vWP.y>uPlayer.y+.55) see=min(see,max(smoothstep(.40,.85,length((cv-cp*pk)*vec3(1.,.72,1.))),smoothstep(.72,.9,pk)));
  if(see<1.&&ign(gl_FragCoord.xy)>see) discard; } }` : ''}
diffuseColor.rgb=clamp(diffuseColor.rgb,vec3(.004),vec3(1.));
gUnder=smoothstep(.12,-.18,vWP.y);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
gN=inverseTransformDirection(normal,viewMatrix);
${foliage ? `if(!gl_FrontFacing&&vLeaf>.5){ gN=-gN; ${under ? `diffuseColor.rgb*=vec3(${under.map(v => v.toFixed(3))});` : ''} } // both sides of a leaf are lit as part of the whole crown` : ''}
${normal}
${albedo}
float dep=max(-vWP.y,0.);
if(gUnder>0.){ vec3 T=exp(-ABS_DOWN*dep*1.15); float ca=causticAt(vWP,0.); float face=sat(gN.y*.75+.45); vec3 cs=T*(.42+ca*1.55*mix(.35,1.,face)); gSun=mix(gSun,cs,gUnder); gAmb=mix(gAmb,(exp(-ABS_DOWN*dep*.75)*vec3(.80,1.0,1.03))*(.88+.35*sat(gN.y)),gUnder); }
if(gUnder<1.){ // damp line where the sea has just been, giving way to the light under water
  float wetl=max(smoothstep(.75,.12,vWP.y),uWx.x*.62*sat(gN.y*1.4))*(1.-gUnder); diffuseColor.rgb*=mix(1.,.72,wetl); roughnessFactor=mix(roughnessFactor,roughnessFactor*.55,wetl); }
normal=normalize((viewMatrix*vec4(gN,0.)).xyz);`)
      .replace('#include <lights_fragment_begin>', FRAG_LIGHTS)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.indirectDiffuse*=gAmb*mix(mix(${foliage ? 'mix(vec3(1.45,1.48,1.60),vec3(1.62,1.70,1.50),vLeaf)' : 'vec3(1.26,1.28,1.42)'},vec3(1.),uNight),vec3(1.),gUnder); // shade on land stays open and a little blue, never black`)
      .replace('#include <opaque_fragment>', `
{ vec3 V=normalize(uCamPos-vWP); float fr=pow(1.-sat(dot(V,gN)),3.5); vec3 rc=mix(mix(uHorizon,uGlow,.25)*.8,mix(uWaterShallow,vec3(.8),.45)*.8*dot(uSunColor,vec3(.33)),gUnder); outgoingLight+=diffuseColor.rgb*0.+rc*fr*${rim.toFixed(3)}*(.35+.65*sat(gN.y+.4)); }
outgoingLight+=gEmit;
${post}
outgoingLight=min(outgoingLight,vec3(6.));
#include <opaque_fragment>
if(uUnder<.5&&gUnder<.99) gl_FragColor.rgb=mix(airFog(gl_FragColor.rgb,vWP),gl_FragColor.rgb,gUnder);${ink ? '' : '\ngl_FragColor.a=1.-vLeaf; // no ink round every leaf'}`)
      .replace('#include <fog_fragment>', ''); sh.fragmentShader = useBlock(sh.fragmentShader);
  };
  const k = 'm' + (key || id++) + wind + foliage + seaflex + paint + rim + lift;
  m.customProgramCacheKey = () => k;
  m.userData.mkDepth = (k = vertPars ? 'own' + key : '#lod') => {
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking, side: m.side, alphaTest: m.alphaTest, map: m.alphaTest ? m.map : null });
    d.onBeforeCompile = patchVertex; d.customProgramCacheKey = () => k + 'd'; return d;
  }; if (wind !== 'none' || vert || local) m.userData.depth = m.userData.mkDepth(k);
  return m;
}
// turns a loaded GLB material into ours, keeping its pictures
export function fromStandard(src, opts = {}) {
  return makeMat({ map: src.map, normalMap: src.normalMap, color: src.color?.clone?.() ?? 0xffffff, side: src.side, roughness: 0.8, ...opts });
}
export const bindDepth = (mesh) => { if (mesh.material.userData?.depth) mesh.customDepthMaterial = mesh.material.userData.depth; return mesh; };
