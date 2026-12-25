import * as T from 'three';
import { COLORS } from './config.js';

const FR = 16, TW = 2048;
const lin = (h) => new T.Color(h);

async function fetchBin(url, onp) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  const total = +r.headers.get('content-length') || 2.2e6;
  const rd = r.body.getReader(), parts = [];
  let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onp?.(Math.min(1, n / total)); }
  let blob = new Blob(parts);
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  return blob.arrayBuffer();
}
function parse(buf) {
  const hl = new DataView(buf).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const base = 4 + hl, A = {};
  const K = { float32: Float32Array, uint16: Uint16Array, uint32: Uint32Array, uint8: Uint8Array, int8: Int8Array };
  for (const [k, [off, shape, dt, mode]] of Object.entries(meta.arrays)) {
    const n = shape.reduce((a, b) => a * b, 1);
    if (mode === 'raw') { const C = K[dt]; A[k] = new C(buf.slice(base + off, base + off + n * C.BYTES_PER_ELEMENT)); continue; }
    // byte-split, frame-delta coded 16-bit positions
    const [F, V, C] = shape, src = new Uint8Array(buf, base + off, n * 2), out = new Uint16Array(TW * Math.ceil(F * V / TW) * 4), pl = V * C * F;
    for (let b = 0; b < 2; b++) for (let c = 0; c < C; c++) { /* order: byte, channel, frame, vertex */
      let q = b * pl + c * F * V;
      for (let f = 0; f < F; f++) for (let v = 0; v < V; v++, q++) out[(f * V + v) * 4 + c] |= src[q] << (8 * b);
    }
    for (let i = V * 4, e = F * V * 4; i < e; i++) out[i] = out[i] + out[i - V * 4];
    const t = new T.DataTexture(out, TW, Math.ceil(F * V / TW), T.RGBAIntegerFormat, T.UnsignedShortType);
    t.internalFormat = 'RGBA16UI'; t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 2; t.needsUpdate = true;
    A[k] = t; A[k + '_n'] = V;
  }
  return { meta, A };
}

/* ---------- shader pieces ---------- */
const BAKED = (two) => `
uniform highp usampler2D tS;${two ? 'uniform highp usampler2D tX;' : ''}
uniform ivec4 uF; uniform vec4 uW; uniform float uSize; uniform int uN; uniform vec3 uLo; uniform float uSc;
vec3 octD(uint o){ vec2 e=vec2(float(o>>8u),float(o&255u))/255.*2.-1.; vec3 v=vec3(e,1.-abs(e.x)-abs(e.y)); if(v.z<0.) v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.); return normalize(v); }
uvec4 gt(highp usampler2D t,int f){ int i=f*uN+gl_VertexID; return texelFetch(t,ivec2(i%${TW},i/${TW}),0); }
void baked(highp usampler2D t,out vec3 p,out vec3 n){ uvec4 a=gt(t,uF.x),b=gt(t,uF.y),c=gt(t,uF.z),d=gt(t,uF.w);
 p=(vec3(a.xyz)*uW.x+vec3(b.xyz)*uW.y+vec3(c.xyz)*uW.z+vec3(d.xyz)*uW.w)/65535.*uSc+uLo;
 n=normalize(mix(octD(b.w),octD(c.w),clamp(uW.z,0.,1.))+1e-5); }
void garment(out vec3 p,out vec3 n){ baked(tS,p,n);${two ? ' if(uSize>0.001){ vec3 q,m; baked(tX,q,m); p=mix(p,q,uSize); n=normalize(mix(n,m,uSize)); }' : ''} }
`;
const NOISE = `
float hs(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return ns(p)*.55+ns(p*2.3+7.)*.3+ns(p*5.1+3.)*.15; }
vec3 bump(vec3 vp,vec3 n,float h){ vec3 sx=dFdx(vp),sy=dFdy(vp); vec3 r1=cross(sy,n),r2=cross(n,sx); float d=dot(sx,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*n-g); }
`;
function patch(mat, U, v, f) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + v.head)
      .replace('#include <beginnormal_vertex>', v.normal).replace('#include <begin_vertex>', v.pos).replace('#include <project_vertex>', '#include <project_vertex>\n' + (v.tuck || ''));
    if (f) {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + f.head)
        .replace('#include <color_fragment>', f.color).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (f.rough || ''))
        .replace('#include <normal_fragment_maps>', f.normal || '').replace('#include <opaque_fragment>', (f.out || '') + '\n#include <opaque_fragment>');
    }
  };
  mat.customProgramCacheKey = () => v.head.length + (v.tuck || '') + '|' + v.pos + '|' + (f ? f.color + f.normal + (f.out || '') : '');
  return mat;
}
const depthOf = (U, v) => patch(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }), U, v, null);

const KNIT = `
// height of the knit in mm; q is the flat pattern in mm, w fades it out before it can alias
float pique(vec2 q){ q*=.56; vec2 a=q, b=q+vec2(.5,.5); vec2 c=abs(fract(a)-.5), d=abs(fract(b)-.5); float m=min(length(c*vec2(1.,.9)),length(d*vec2(1.,.9))); return -smoothstep(.42,.06,m); }
float jersey(vec2 q){ float x=q.x*.95; float s=abs(fract(x)-.5); return -smoothstep(.30,.5,s)*.8-.35*abs(sin(3.1416*(q.y*1.1+s*1.4))); }
float fade(vec2 q,float f){ vec2 w=fwidth(q)*f; return 1.-smoothstep(.22,.62,max(w.x,w.y)); }
vec3 dye(vec3 a,vec3 b,float lv,float h,vec2 q,out float wet){ float n=(fb(q*.018)-.5)*.16+(fb(vec2(q.x*.12,q.y*.02))-.5)*.05; float e=lv*1.34-.17-h-n; float m=smoothstep(-.012,.02,e); wet=(lv>.001&&lv<.999)?smoothstep(.10,0.,abs(e-.02)):0.; vec3 c=mix(a,b,m); return c*(1.-.28*wet); }
`;

function makeModel(d, dyeU) {
  const { meta, A } = d, g = new T.Group();
  const sh = { uF: { value: new T.Vector4() }, uW: { value: new T.Vector4() }, uSize: { value: 0 }, uLo: { value: new T.Vector3(...meta.lo) }, uSc: { value: meta.sc }, uPolo: { value: 1 }, uTrim: { value: 1 } };
  const baked = (s, x, attrs, index, two) => {
    const geo = new T.BufferGeometry(), n = A[s + '_n'];
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    for (const [k, a, z, nm] of attrs) geo.setAttribute(k, new T.BufferAttribute(a, z, nm));
    geo.setIndex(new T.BufferAttribute(index, 1)); geo.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 3);
    return [geo, { ...sh, ...dyeU, tS: { value: A[s] }, ...(two ? { tX: { value: A[x] } } : {}), uN: { value: n } }];
  };
  const add = (geo, mat, U, v) => { const m = new T.Mesh(geo, mat); m.customDepthMaterial = depthOf(U, v); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };

  /* shirt */
  {
    const [geo, U] = baked('teeS', 'teeX', [['aUv', A.tee_uv, 3], ['aD', A.tee_d, 4], ['aA', A.tee_a, 4, true]], A.tee_i, true);
    const v = { head: BAKED(true) + 'attribute vec3 aUv; attribute vec4 aD,aA; varying vec3 vUv3; varying vec4 vD,vA; uniform float uPolo;',
      normal: 'vec3 gp,gn; garment(gp,gn); vec3 objectNormal=gn;', pos: 'vUv3=aUv; vD=aD; vA=aA; vec3 transformed=gp+gn*(1.-aA.y)*(.0012*(1.-uPolo)*smoothstep(.0195,.018,aD.x)+.0008*smoothstep(.0225,.021,aD.z));' };
    const vd = { ...v, normal: '', pos: 'vec3 gp,gn; garment(gp,gn); vUv3=aUv; vD=aD; vA=aA; vec3 transformed=gp;' };
    const f = {
      head: 'varying vec3 vUv3; varying vec4 vD,vA; uniform vec3 cA,cB; uniform float uLv,uPolo;' + KNIT,
      color: `
 vec2 q=vUv3.xy*1000.; float wet; vec3 cc=dye(cA,cB,uLv,vA.w,q,wet);
 float line=0.; // stitching
 float px=fwidth(vD.z)+1e-6; line=max(line,1.-smoothstep(.0005,.0005+px*1.2,abs(vD.z-.0205))); line=max(line,1.-smoothstep(.0005,.0005+px*1.2,abs(vD.z-.0155)));
 float pc=fwidth(vD.y)+1e-6; float cuffW=mix(.0195,.027,uPolo); line=max(line,1.-smoothstep(.0006,.0006+pc*1.2,abs(vD.y-cuffW)));
 float pn=fwidth(vD.x)+1e-6; line=max(line,(1.-uPolo)*(1.-smoothstep(.0007,.0007+pn*1.2,abs(vD.x-.0185))));
 float seam=1.-smoothstep(.0008,.0022+fwidth(vD.w)*1.2,vD.w);
 cc*=1.-.34*line-.30*seam;
 float ao=pow(vA.x,1.25); cc*=mix(vec3(.30),vec3(1.),ao); cc*=1.-.45*step(.5,vA.y);
 cc*=.985+.03*hs(floor(q*1.4));
 diffuseColor.rgb=cc;`,
      rough: 'roughnessFactor=mix(roughnessFactor,.42,wet);',
      normal: `
 { float k=mix(jersey(q),pique(q),uPolo)*fade(q,mix(.95,.56,uPolo));
   float rib=0.; if(uPolo<.5&&vD.x<.0185){ float an=atan(vUv3.x,-vUv3.y+.02+(vUv3.z<0.?.06:0.)); rib=sin(an*230.)*(1.-smoothstep(.6,2.,fwidth(an*230.))); k=0.; }
   if(uPolo>.5&&vD.y<.027){ float an=dot(vUv3.xy,vec2(sign(vUv3.x)*.753,.658))*1000.; rib=sin(an*2.2)*(1.-smoothstep(.6,2.,fwidth(an*2.2))); k=0.; }
   float h=(k*.16+rib*.22-line*.35-seam*.4)*.001; normal=bump(-vViewPosition,normal,h); }`,
      out: `{ float fr=pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.); outgoingLight+=diffuseColor.rgb*fr*.22*vA.x; }`,
    };
    const mat = patch(new T.MeshPhysicalMaterial({ roughness: .88, metalness: 0, sheen: .25, sheenRoughness: .6, sheenColor: 0xffffff, side: T.DoubleSide, envMapIntensity: 1 }), U, v, f);
    add(geo, mat, U, vd);
  }
  /* collar, placket, buttons */
  {
    const [geo, U] = baked('trimS', 'trimX', [['aUv', A.trim_uv, 3]], A.trim_i, true);
    const v = { head: BAKED(true) + 'attribute vec3 aUv; varying vec3 vUv3;', normal: 'vec3 gp,gn; garment(gp,gn); vec3 objectNormal=gn;', pos: 'vUv3=aUv; vec3 transformed=gp;' };
    const vd = { ...v, normal: '', pos: 'vec3 gp,gn; garment(gp,gn); vUv3=aUv; vec3 transformed=gp;' };
    const f = {
      head: 'varying vec3 vUv3; uniform vec3 cA,cB; uniform float uLv,uTrim;' + KNIT,
      color: `
 if(uTrim<.999&&hs(floor(vUv3.xy*900.)+gl_FragCoord.xy*.01)>uTrim) discard;
 vec2 q=vUv3.xy*1000.; float part=vUv3.z; float lvl=part<.25?.97:(part<.75?.86+.1*smoothstep(-.15,0.,vUv3.y-1.55):.93);
 float wet; vec3 cc=dye(cA,cB,uLv,lvl,q,wet); float line=0.;
 if(part<.25){ float r=vUv3.y/.006; line=1.-smoothstep(.10,.10+fwidth(r)*1.3,abs(r-12.6)); cc*=mix(.62,1.,smoothstep(1.5,4.5,r)); cc*=.97; }
 else if(part<.75){ line=1.-smoothstep(.0004,.0004+fwidth(vUv3.x)*1.3,abs(abs(vUv3.x)-.0132)); }
 else cc=mix(cc,vec3(dot(cc,vec3(.33))),.35)*.55+.32*vec3(.92,.88,.82);
 cc*=1.-.30*line; diffuseColor.rgb=cc;`,
      rough: 'if(vUv3.z>.75) roughnessFactor=.28;',
      normal: `{ float part=vUv3.z; float k=0.,rib=0.; if(part<.25){ float a=vUv3.x*2600.; rib=sin(a)*(1.-smoothstep(.6,2.,fwidth(a))); } else if(part<.75) k=pique(q)*fade(q,.56); normal=bump(-vViewPosition,normal,(k*.14+rib*.10-line*.35)*.001); }`,
      out: `{ float fr=pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.); outgoingLight+=diffuseColor.rgb*fr*.2; }`,
    };
    const mat = patch(new T.MeshPhysicalMaterial({ roughness: .86, sheen: .25, sheenRoughness: .6, sheenColor: 0xffffff, side: T.DoubleSide }), U, v, f);
    g.userData.trim = add(geo, mat, U, vd);
  }
  /* trousers */
  {
    const [geo, U0] = baked('tr', null, [['aUv', A.tr_uv, 3], ['aA', A.tr_a, 4, true]], A.tr_i, false); const U = { ...U0 };
    const v = { head: BAKED(false) + 'attribute vec3 aUv; attribute vec4 aA; varying vec3 vUv3; varying vec4 vA;', normal: 'vec3 gp,gn; garment(gp,gn); vec3 objectNormal=gn;', tuck: `gl_Position.z+=.016/gl_Position.w*smoothstep(${(meta.hemY - .035).toFixed(4)},${(meta.hemY + .002).toFixed(4)},aUv.y);`, pos: 'vUv3=aUv; vA=aA; vec3 transformed=gp;' };
    const vd = { ...v, tuck: '', normal: '', pos: 'vec3 gp,gn; garment(gp,gn); vUv3=aUv; vA=aA; vec3 transformed=gp;' };
    const f = { head: 'varying vec3 vUv3; varying vec4 vA; uniform vec3 cLeg;' + KNIT,
      color: 'vec2 q=vUv3.xy*1000.; diffuseColor.rgb=cLeg*mix(.35,1.,pow(vA.x,1.3)); float tw=sin((q.x+q.y)*2.2)*fade(q,.7);', normal: 'normal=bump(-vViewPosition,normal,tw*.00006);' };
    add(geo, patch(new T.MeshPhysicalMaterial({ roughness: .95, sheen: .08, sheenRoughness: .5, sheenColor: 0xffffff, side: T.DoubleSide }), U, v, f), U, vd);
  }
  /* skin, hair, shoes */
  const nb = meta.nb, bones = [...Array(nb)].map(() => new T.Matrix4());
  {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(A.sk_p, 3)); geo.setAttribute('normal', new T.BufferAttribute(A.sk_n, 3, true));
    geo.setAttribute('aW', new T.BufferAttribute(A.sk_w, 4, true)); geo.setAttribute('aB', new T.BufferAttribute(A.sk_b, 4)); geo.setAttribute('aT', new T.BufferAttribute(A.sk_t, 1, true));
    geo.setIndex(new T.BufferAttribute(A.sk_i, 1));
    const U = { uB: { value: bones }, cSkin: { value: lin(meta.sex === 'male' ? '#6b3f2a' : '#8d5c42') }, cLeg: dyeU.cLeg, cShoe: dyeU.cShoe };
    const v = { head: `attribute vec4 aW,aB; attribute float aT; varying float vT; varying vec3 vO; uniform mat4 uB[${nb}]; mat4 skm(){ return uB[int(aB.x+.5)]*aW.x+uB[int(aB.y+.5)]*aW.y+uB[int(aB.z+.5)]*aW.z+uB[int(aB.w+.5)]*aW.w; }`,
      normal: 'mat4 sm=skm(); vec3 objectNormal=normalize(mat3(sm)*normal);', pos: 'vT=aT; vO=position; vec3 transformed=(sm*vec4(position,1.)).xyz;' };
    const vd = { ...v, normal: '', pos: 'vT=aT; vO=position; vec3 transformed=(skm()*vec4(position,1.)).xyz;' };
    const f = { head: `varying float vT; varying vec3 vO; uniform vec3 cSkin,cShoe;`,
      color: `
 vec3 cc=cSkin; float hair=step(.4,vT)*step(vT,.62), shoe=step(.62,vT), eye=step(.2,vT)*step(vT,.4);
 cc=mix(cc,cSkin*.55,eye); vec3 hc=vec3(.017,.012,.010); cc=mix(cc,hc,hair);
 cc=mix(cc,mix(cShoe,vec3(.72,.70,.66),smoothstep(.86,.9,vT)),shoe); diffuseColor.rgb=cc;`,
      rough: 'roughnessFactor=mix(roughnessFactor,.62,hair); roughnessFactor=mix(roughnessFactor,.5,shoe);',
      normal: 'if(hair>.5){ float a=atan(vO.x,vO.y-1.6)*150.+ns(vO.yz*60.)*2.; normal=bump(-vViewPosition,normal,sin(a)*.0002*(1.-smoothstep(.8,2.4,fwidth(a)))); }',
      out: `{ float nv=saturate(dot(normalize(vViewPosition),normal)); float sk=1.-hair-shoe; outgoingLight+=sk*cSkin*vec3(1.25,.55,.35)*pow(1.-nv,2.2)*.30; }` };
    const mat = patch(new T.MeshPhysicalMaterial({ roughness: .5, clearcoat: 0, specularIntensity: .7, side: T.DoubleSide }), U, v, f);
    geo.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 3); add(geo, mat, U, vd);
  }
  g.position.y = meta.lift;
  const wrap = new T.Group(); wrap.add(g);
  const B = A.bones;
  return { root: wrap, meta, sh, trim: g.userData.trim, step(ph) {
    const x = ((ph % 1) + 1) % 1 * FR, i = Math.floor(x), t = x - i, t2 = t * t, t3 = t2 * t;
    const F = [(i + 15) % 16, i % 16, (i + 1) % 16, (i + 2) % 16], W = [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2];
    sh.uF.value.set(...F); sh.uW.value.set(...W);
    for (let b = 0; b < nb; b++) { const e = bones[b].elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { let s = 0; for (let k = 0; k < 4; k++) s += W[k] * B[(F[k] * nb + b) * 12 + r * 4 + c]; e[c * 4 + r] = s; } }
  } };
}

export class Stage {
  constructor(canvas, { still = false } = {}) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: still, powerPreference: 'high-performance' });
    if (!r.capabilities.isWebGL2 && r.capabilities.isWebGL2 !== undefined) throw new Error('webgl2');
    r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.setClearColor(0, 0);
    this.s = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1, .1, 40);
    // softbox environment
    const e = new T.Scene(); const bx = (c, i, p, s) => { const m = new T.Mesh(new T.PlaneGeometry(...s), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); e.add(m); };
    e.add(new T.Mesh(new T.SphereGeometry(20, 24, 12), new T.MeshBasicMaterial({ color: new T.Color(.42, .42, .43), side: T.BackSide })));
    bx('#fff6ea', 5, [-5, 5, 6], [5, 7]); bx('#eaf2ff', 3.2, [8, 3, -1], [3, 8]); bx('#ffffff', 3, [0, 9, 0], [8, 8]); bx('#ffffff', 2.2, [-7, 3, -6], [3, 8]); bx('#3a3a3a', 1, [0, -6, 0], [16, 16]);
    const pm = new T.PMREMGenerator(r); this.s.environment = pm.fromScene(e, .03).texture; this.s.environmentIntensity = .62;
    const key = this.key = new T.DirectionalLight('#fff3e4', 2.7); key.position.set(-2.6, 4.2, 3.4); key.target.position.set(0, 1, 0); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.5, bottom: -1.6, near: 1, far: 10 }); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 5;
    const rim = new T.DirectionalLight('#dfe9ff', 1.5); rim.position.set(3, 3, -3.5);
    this.rig = new T.Group(); this.rig.add(key, key.target, rim); this.s.add(this.rig);
    const fl = this.floor = new T.Mesh(new T.CircleGeometry(6, 48), new T.ShadowMaterial({ opacity: .26 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; this.s.add(fl);
    // contact shadow blob
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(.5, 'rgba(0,0,0,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    this.blobMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false });
    this.U = { cA: { value: lin(COLORS.haldi.cloth) }, cB: { value: lin(COLORS.haldi.cloth) }, uLv: { value: 0 }, cLeg: { value: lin(COLORS.haldi.leg) }, cShoe: { value: lin('#ece7dc') } };
    this.m = {}; this.phase = 0; this.still = still;
  }
  async load(sex, onp) {
    const d = parse(await fetchBin(`assets/${sex}.bin`, onp)); const m = makeModel(d, this.U); m.step(0);
    const b = new T.Mesh(new T.PlaneGeometry(1.1, 1.1), this.blobMat); b.rotation.x = -Math.PI / 2; b.position.y = .003; m.root.add(b);
    m.root.visible = false; this.s.add(m.root); this.m[sex] = m; return m;
  }
  size(w, h, dpr) { this.w = w; this.h = h; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  /** v: {az,y,d,sx,sy,lv,a,b,size,polo,swap,turn} */
  draw(v, dt = 0) {
    const { cam, U } = this; this.phase += dt;
    const D = v.d * (this.w / this.h < .8 ? 1 : 1);
    cam.position.set(Math.sin(v.az) * D, v.y + (v.el || 0) * D, Math.cos(v.az) * D); cam.lookAt(0, v.y, 0);
    cam.setViewOffset(this.w, this.h, -v.sx * this.w, -v.sy * this.h, this.w, this.h);
    this.rig.rotation.y = v.az * .85;
    const A = COLORS[v.a], B = COLORS[v.b]; U.cA.value.set(A.cloth); U.cB.value.set(B.cloth); U.uLv.value = v.lv; U.cLeg.value.set(A.leg).lerp(new T.Color(B.leg), v.lv);
    const rx = Math.cos(v.az), rz = -Math.sin(v.az), span = D * .42 * Math.max(1, this.w / this.h) * .62 + .5;
    for (const [sex, m] of Object.entries(this.m)) {
      const off = sex === 'male' ? -v.swap : 1 - v.swap; m.root.visible = Math.abs(off) < .98; if (!m.root.visible) continue;
      m.root.position.set(rx * off * span, 0, rz * off * span); m.root.rotation.y = v.turn || 0;
      m.sh.uSize.value = v.size; m.sh.uPolo.value = v.polo > .5 ? 1 : 0; m.sh.uTrim.value = v.polo; m.trim.visible = v.polo > .01; m.step(this.phase + (sex === 'male' ? 0 : .37));
      if (Math.abs(off) < .5) { this.key.target.position.x = 0; }
    }
    this.r.render(this.s, cam);
  }
}
