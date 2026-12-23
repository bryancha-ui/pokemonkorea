import * as THREE from 'three';
import type { ThreeStage } from './ThreeStage';
import { sampleTimeOfDay } from './TimeOfDay';

const noise = `
float hash(vec2 a){vec3 b=fract(a.xyx*vec3(.1031,.1099,.1211));b+=dot(b,b.yzx+31.32);return fract((b.x+b.y)*b.z);}
float valueNoise(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),b.x),b.y);
}
float cloud(vec2 p){
 return .55*valueNoise(p)+.26*valueNoise(p*2.14)+.13*valueNoise(p*4.45)+.06*valueNoise(p*9.1);
}`;
const finish = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** Pokémon Legends: Arceus (Hisui) watercolor sky dome, ukiyo-e scroll clouds,
 *  Sacred Peak northern Space-Time Rift vortex, and celadon-indigo open sea. */
export function travelSky(root: THREE.Group, stage: ThreeStage, ocean: boolean) {
  const uniforms = {
    time: { value: 0 },
    low: { value: new THREE.Color() },
    high: { value: new THREE.Color() },
    light: { value: new THREE.Color() },
    dir: { value: new THREE.Vector3() },
    night: { value: 0 },
    sunset: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(137, 40, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 ray;
  void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 low,high,light,dir;
  uniform float time,night,sunset;
  varying vec3 ray;
  ${noise}
  void main(){
    vec3 v=normalize(ray);
    float d=length(v-dir);
    float y=max(v.y,0.);
    vec3 parchmentLow=mix(low,vec3(.98,.94,.84),(.34-.22*night)*(1.-sunset*.35));
    vec3 hisuiHigh=mix(high,vec3(.30,.50,.76),(.24-.16*night));
    vec3 col=mix(parchmentLow,hisuiHigh,smoothstep(-.02,.38,y));
    col+=light*(.28+.55*sunset)*exp(-d*2.6);
    vec2 p=v.xz/(.13+y)*vec2(.88,1.26)+vec2(time*.0075,sin(v.x*2.4)*.08);
    float c=cloud(p);
    float a=smoothstep(.47,.58,c)*smoothstep(.014,.18,y);
    float crest=exp(-pow((c-.53)/.042,2.));
    vec3 rim=mix(vec3(1.26,1.20,1.02),vec3(1.36,.68,.28),sunset);
    vec3 shade=mix(vec3(.42,.50,.66),vec3(.58,.29,.20),sunset);
    vec3 cloudCol=mix(rim*(1.-night*.86),shade*(1.-night*.72),smoothstep(.53,.76,c));
    cloudCol+=vec3(.24,.19,.10)*crest*(1.-night*.8);
    col=mix(col,cloudCol,a*.90);
    vec3 riftDir=normalize(vec3(-.06,.27,-.96));
    float riftDist=length(v-riftDir);
    float riftAng=atan(v.y-riftDir.y,v.x-riftDir.x);
    float riftSwirl=.5+.5*sin(riftAng*4.-time*1.35+riftDist*22.);
    float riftGlow=exp(-riftDist*8.5)*(.28+.24*night)*(.72+.28*riftSwirl);
    float riftCore=exp(-riftDist*28.)*(.42+.28*night);
    col+=mix(vec3(.46,.28,.78),vec3(.38,.86,.92),riftSwirl)*riftGlow+vec3(.88,.76,1.)*riftCore;
    float stars=step(.996,hash(floor(v.xz*390.)))*smoothstep(.08,.42,y);
    col+=light*(.32*exp(-d*12.)+3.8*(1.-smoothstep(.032,.035,d)))+stars*night;
    gl_FragColor=vec4(col,1.);
  ${finish}`,
    }),
  );
  sky.name = 'travel-sky';
  sky.frustumCulled = false;
  sky.renderOrder = -50;
  sky.userData.noShadow = true;
  root.add(sky);
  if (ocean) {
    const oceanMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(550, 680),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `varying vec3 wp;
   void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
        fragmentShader: `uniform vec3 low,high,light,dir;
   uniform float time,night,sunset;varying vec3 wp;
   ${noise}
   void main(){
    vec3 v=normalize(wp-cameraPosition);
    vec2 p=wp.xz;
    float range=length(cameraPosition-wp);
    float ripple=valueNoise(vec2(p.x*2.4,p.y*9.2)+vec2(.11,.82)*time);
    float swell=valueNoise(p*.68+vec2(.11,-.12)*time);
    float shore=clamp(-v.y*1.85,0.,1.);
    float glitter=pow(max(dot(normalize(v.xz),normalize(dir.xz)),0.),110.);
    float glint=smoothstep(.48,.84,ripple)*glitter*exp(-abs(v.y+dir.y)*2.);
    vec3 sea=mix(vec3(.045,.135,.245),vec3(.11,.49,.47),shore)*(.66+swell*.64)*(1.-night*.80);
    sea+=mix(high,low,.52)*(.16+.16*ripple);
    sea+=light*(glint*2.2+smoothstep(.85,.97,ripple)*.34);
    vec3 horizonMist=mix(low,vec3(.96,.92,.82),(.28-.20*night));
    gl_FragColor=vec4(mix(sea,horizonMist,smoothstep(34.,133.,range)*.84),1.);
   ${finish}`,
      }),
    );
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.name = 'open-sea';
    oceanMesh.position.set(106, 0, 169);
    oceanMesh.userData.noShadow = true;
    root.add(oceanMesh);
  }
  let last = -1;
  return (time: number) => {
    sky.position.copy(stage.camera.position);
    uniforms.time.value = time;
    const hour = stage.getTimeOfDayState().hour;
    if (hour === last) return;
    last = hour;
    const s = sampleTimeOfDay(hour),
      night = THREE.MathUtils.smoothstep(s.starOpacity, 0.14, 0.95);
    const sunset = Math.max(0, 1 - Math.min(Math.abs(hour - 17.8), Math.abs(hour - 6.2)) / 2.1);
    uniforms.night.value = night;
    uniforms.sunset.value = sunset;
    uniforms.low.value
      .copy(s.skyBottom)
      .lerp(new THREE.Color(0xf6efe0), 0.24 * (1 - night))
      .lerp(new THREE.Color(0xffaf59), sunset * 0.85);
    uniforms.high.value
      .copy(s.skyTop)
      .lerp(new THREE.Color(0x4b79b6), 0.22 * (1 - night))
      .lerp(new THREE.Color(0x5082c4), sunset * 0.73);
    uniforms.light.value
      .set(0xfff1ce)
      .lerp(new THREE.Color(0xffae48), sunset)
      .lerp(new THREE.Color(0x80afff), night)
      .multiplyScalar(1 - 0.68 * night);
    uniforms.dir.value.set(0.85, 0.09 + 0.48 * (1 - sunset), -0.48).normalize();
    if (stage.scene.fog instanceof THREE.Fog) {
      stage.scene.fog.color.copy(uniforms.low.value);
      stage.scene.fog.near = 12;
      stage.scene.fog.far = ocean ? 94 : 56;
    }
  };
}
