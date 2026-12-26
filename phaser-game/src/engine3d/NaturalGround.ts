import { GROUND_NOISE } from './Daylight';

// ── Natural ground ───────────────────────────────────────────────────────────
// One description of earth for every outdoor map. The painted tile map says what
// lies where; this says what it looks like underfoot: grit and pebbles in the
// dirt, ripples in the sand, thatch and clover under the grass, plus a height
// that lights it. Borders wander, so nothing outdoors ends on a tile edge.

export const EARTH = `${GROUND_NOISE}
  /** Where the ground at p is really read from: borders meander by a third of a tile. */
  vec2 pkWander(vec2 p){
    vec2 a=vec2(pkNoise(p*1.15+3.1),pkNoise(p*1.15+19.7))-.5, b=vec2(pkNoise(p*4.7+7.3),pkNoise(p*4.7+31.9))-.5;
    return a*.46+b*.17;
  }
  vec2 pkCells(vec2 p,out float id){                     // x: nearest stone centre, y: gap to the next
    vec2 i=floor(p),f=fract(p); float d1=9.,d2=9.; id=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 g=vec2(float(x),float(y)); float h=pkHash(i+g), k=pkHash(i+g+17.3);
      vec2 o=g+vec2(h,k)*.76+.12-f; float d=dot(o,o);
      if(d<d1){d2=d1;d1=d;id=fract(h*7.7+k);}else d2=min(d2,d);
    }
    return vec2(sqrt(d1),sqrt(d2)-sqrt(d1));
  }
  /** base: painted colour (linear). Returns shaded colour; h is relief in tiles. */
  vec3 pkEarth(vec2 p,vec3 base,float range,out float h,out float rough){
    float lum=dot(base,vec3(.3333));
    float grass=smoothstep(1.10,1.5,base.g/max(base.r,.004))*smoothstep(1.1,1.5,base.g/max(base.b,.004));
    float dry=smoothstep(1.05,1.4,base.r/max(base.g,.004))*smoothstep(1.2,1.9,base.r/max(base.b,.004))*(1.-grass);
    float sand=dry*smoothstep(.42,.60,lum);
    float dirt=dry*(1.-sand);
    float close=1.-smoothstep(9.,26.,range);
    float broad=pkNoise(p*.21)*.6+pkNoise(p*.53+5.)*.4, mid=pkNoise(p*1.9+11.), fine=pkNoise(p*7.3), grit=pkNoise(p*23.);
    vec3 c=base; h=0.; rough=.92;

    // Trodden earth: packed pale crowns, damp hollows, stones pressed into the surface
    vec3 soil=base*mix(vec3(.60,.56,.52),vec3(1.16,1.12,1.04),smoothstep(.18,.82,broad*.55+mid*.45));
    soil*=.80+.26*fine+.20*grit;
    float id; vec2 warp=vec2(pkNoise(p*5.3),pkNoise(p*5.3+9.))-.5; vec2 stone=pkCells(p*2.7+warp*.75,id);
    float size=mix(.02,.27,smoothstep(.72,1.,id))*step(.72,id), pebble=smoothstep(size,size-.07,stone.x)*close;
    vec3 rock=mix(base*vec3(.52,.54,.60),base*vec3(.92,.96,1.06),fract(id*9.1))*(.72+.5*grit);
    soil=mix(soil*(1.-.32*smoothstep(size+.13,size,stone.x)*step(.72,id)*close),rock,pebble);
    c=mix(c,soil,dirt); h+=dirt*(fine*.020+grit*.007+mid*.02+pebble*.030);

    float ripple=sin(p.x*5.2+p.y*13.+pkNoise(p*1.3)*7.)*.5+.5;
    vec3 dune=base*mix(vec3(.88,.86,.84),vec3(1.06,1.04,1.),ripple*.45+broad*.55)*(.93+.12*grit);
    c=mix(c,dune,sand); h+=sand*(ripple*.016+grit*.004);

    // Between the blades: shaded thatch, moss and lighter clover
    vec3 sod=base*mix(vec3(.50,.56,.42),vec3(1.08,1.05,.80),smoothstep(.2,.8,broad*.5+mid*.5));
    sod=mix(sod,base*vec3(1.22,1.10,.62),smoothstep(.62,.86,pkNoise(p*.37+40.))*.45);
    sod*=.72+.34*fine+.22*grit;
    c=mix(c,sod,grass); h+=grass*(fine*.030+grit*.012);

    float other=clamp(1.-grass-dry,0.,1.);
    c=mix(c,base*(mix(vec3(.84,.86,.90),vec3(1.08,1.06,1.02),broad)*(.90+.14*fine+.08*grit)),other); h+=other*(fine*.008+grit*.003);
    return c;
  }`;

/** Turns relief into light: call after the surface normal is known. */
export const EARTH_BUMP = `{
  vec3 q=-vViewPosition, dx=dFdx(q), dy=dFdy(q);
  vec3 r1=cross(dy,normal), r2=cross(normal,dx); float det=dot(dx,r1);
  float fade=1.-smoothstep(7.,24.,length(q));
  vec3 g=sign(det)*(dFdx(pkRelief)*r1+dFdy(pkRelief)*r2);
  normal=normalize(abs(det)*normal-g*fade*1.15);
}`;
