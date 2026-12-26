import * as THREE from 'three';

// ── Sky and horizon ──────────────────────────────────────────────────────────
// Everything past the playable map, in two draws: a dome that paints air, sunlit
// cumulus and layered mountain ridges, and a disc that carries land or sea out to
// meet it. Nothing here is a picture, so it follows the clock and the weather.

const NOISE = `
  float skHash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float skNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(skHash(i),skHash(i+vec2(1.,0.)),f.x),mix(skHash(i+vec2(0.,1.)),skHash(i+vec2(1.,1.)),f.x),f.y); }
  float skFbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<OCT;i++){ s+=a*skNoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.7; a*=.5; } return s; }`;

export interface Skydome {
  dome: THREE.Mesh;
  land: THREE.Mesh;
  uniforms: {
    top: { value: THREE.Color }; bottom: { value: THREE.Color };
    sunColor: { value: THREE.Color }; sunDir: { value: THREE.Vector3 };
    cover: { value: number }; night: { value: number }; time: { value: number };
    ridge: { value: number };
    haze: { value: THREE.Color };
    ground: { value: THREE.Color }; sea: { value: THREE.Color };
    /** Map centre xz and half-size: which side of the map a far point lies on. */
    map: { value: THREE.Vector4 };
    /** How much open water leaves the map north, east, south, west. */
    water: { value: THREE.Vector4 };
    light: { value: number };
  };
}

export function createSkydome(constrained: boolean): Skydome {
  const uniforms: Skydome['uniforms'] = {
    top: { value: new THREE.Color(0x2675d4) }, bottom: { value: new THREE.Color(0xb9d9ef) },
    sunColor: { value: new THREE.Color(0xffefcf) }, sunDir: { value: new THREE.Vector3(-.4, .55, -.73) },
    cover: { value: .8 }, night: { value: 0 }, time: { value: 0 }, ridge: { value: 1 },
    haze: { value: new THREE.Color(0xc4dcea) },
    ground: { value: new THREE.Color(0x5f9050) }, sea: { value: new THREE.Color(0x1f6f98) },
    map: { value: new THREE.Vector4(0, 0, 1, 1) }, water: { value: new THREE.Vector4() },
    light: { value: 1 },
  };
  const defines = { OCT: constrained ? 3 : 5, ROCK: 'mix(top*.42+vec3(.012,.035,.03),top*.55+vec3(.004,.006,.012),night)' };
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms, defines,
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top,bottom,sunColor,sunDir,haze; uniform float cover,night,time,ridge;
      ${NOISE}
      void main(){
        vec3 d=normalize(vP); float y=max(d.y,0.); float az=atan(d.x,-d.z);
        vec3 s=normalize(sunDir); float toSun=max(dot(d,s),0.);
        // Air: deep overhead, thinning to a pale band just above the horizon
        vec3 col=mix(bottom,top,1.-exp(-y*4.6));
        col=mix(col,top*.86,smoothstep(.35,1.,y)*.55);
        col+=sunColor*(1.-night*.85)*(.20*pow(toSun,9.)+.5*pow(toSun,90.));
        col+=sunColor*mix(7.,1.6,night)*smoothstep(.99935,.99965,toSun);

        vec3 lit=mix(vec3(1.),sunColor,.42)*mix(1.32,.10,night)+bottom*.10;
        vec3 dim=mix(top,bottom,.62)*mix(.80,.62,night)+vec3(.045)*(1.-night);
        vec3 under=mix(bottom,vec3(dot(bottom,vec3(.3333))),.45)*mix(.86,.60,night)+sunColor*.05*(1.-night);
        // Fair-weather cumulus overhead, shaded by looking a little way towards the sun
        vec2 p=d.xz/(y+.42)*1.9+vec2(time*.006,time*.0022);
        float n=skFbm(p), edge=mix(.68,.46,cover);
        float a=smoothstep(edge,edge+.09,n)*smoothstep(.20,.42,y);
        if(a>.003){
          float through=skFbm(p+normalize(s.xz+1e-4)*.17);
          float light=clamp(.66+(n-through)*3.-(n-edge)*1.3,0.,1.);
          vec3 c=mix(dim,lit,light)+sunColor*(1.-night)*pow(toSun,14.)*(1.-smoothstep(edge+.03,edge+.16,n))*.7;
          col=mix(col,c,a*.92);
        }
        // Cumulus standing along the horizon in two depths: heaped tops, flat bases
        if(d.y<.46&&d.y>.02) for(int i=0;i<2;i++){
          float k=float(i), size=mix(1.,1.75,k), foot=mix(.085,.125,k);
          vec2 ring=vec2(cos(az),sin(az))*size;
          vec2 q=vec2(az*size,0.)+vec2(time*.0009*(1.+k)+k*31.,k*7.);
          float mass=skNoise(ring*2.3+k*11.+time*.0006);                  // where a cloud stands
          float top_=foot+mix(.10,.24,cover)*smoothstep(mix(.62,.34,cover),.86,mass);
          float puff=skFbm(vec2(q.x*7.,y*15.*size)+k*5.);
          float body=(top_-y)/.10+(puff-.5)*3.1;
          float c=smoothstep(-.02,.16,body)*smoothstep(foot-.035,foot+.012,y+(puff-.5)*.05)*smoothstep(.0,.055,top_-foot);
          if(c>.003){
            float up=skFbm(vec2(q.x*7.+s.x*.35,y*15.*size+.42)+k*5.);
            float rise=clamp((y-foot)/max(top_-foot,.02),0.,1.);
            float light=clamp(.20+rise*.62+(puff-up)*2.7,0.,1.);
            vec3 tone=mix(under,lit,light);
            col=mix(col,mix(tone,bottom,.34*(1.-k)),c*.96);
          }
        }
        // Three ridgelines, each paler than the one in front of it
        vec3 rock=ROCK; float aa=fwidth(d.y)+.0006;
        if(d.y<.15) for(int i=0;i<3;i++){
          float k=float(i); vec2 r=vec2(cos(az),sin(az))*(5.2+k*2.6)+k*17.3;
          float m=2.*skNoise(r)-1., peak=1.-sqrt(m*m+.03);
          float h=.012+.018*(2.-k)+(.074-.014*k)*(peak*.50+.62*skFbm(r*2.6)-.06);
          h*=ridge;
          float slope=skFbm(r*6.+vec2(0.,d.y*34.));
          vec3 face=mix(rock*(.80+.42*slope),bottom,(.80-.19*k)+.12*(1.-clamp(d.y/max(h,.001),0.,1.)));
          col=mix(col,face,smoothstep(h+aa,h-aa,d.y));
        }
        col=mix(col,mix(bottom,haze,.5),smoothstep(-.01,-.22,d.y));      // mist below a summit
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), domeMat);
  dome.frustumCulled = false;
  dome.renderOrder = 60;          // after the scenery, so hidden sky costs nothing
  dome.name = 'skydome';

  const landMat = new THREE.ShaderMaterial({
    uniforms, defines,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; uniform vec3 haze,ground,sea,sunColor,bottom,top; uniform vec4 map,water; uniform float time,night,light;
      ${NOISE}
      void main(){
        vec2 o=(vW.xz-map.xy)/map.zw;
        vec4 side=pow(max(vec4(-o.y,o.x,o.y,-o.x),0.),vec4(6.)); side/=dot(side,vec4(1.))+1e-4;
        float wet=smoothstep(.42,.58,dot(side,water)+(skNoise(vW.xz*.16)-.5)*.16);
        float range=length(vW.xz-cameraPosition.xz);
        // Woods and clearings, too far away to be more than tone
        float wood=skFbm(vW.xz*.12), fine=skNoise(vW.xz*1.3);
        vec3 soil=ground*mix(.86,1.22,smoothstep(.30,.66,wood))*(.90+.2*fine);
        vec3 col=soil*(.35*bottom+.75*sunColor)*light;
        vec2 w=vW.xz*vec2(.55,1.5)+time*vec2(.10,.24);
        float wave=skNoise(w)*.6+skNoise(w*2.7+4.)*.4;
        vec3 swell=mix(sea*(.72+.5*wave)*mix(.30,1.,light),bottom,.14+.34*smoothstep(14.,70.,range)+.34*(1.-light)*smoothstep(.35,.7,wave))*mix(1.,.55,night);
        swell+=sunColor*smoothstep(.79,.93,wave)*.22*(1.-night*.7);
        col=mix(col,swell,wet);
        // Dissolve into the foot of the front ridge, so land and mountain are one place
        vec3 far=mix(ROCK*1.01,bottom,.54);
        col=mix(col,far,smoothstep(10.,92.,range));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const land = new THREE.Mesh(new THREE.CircleGeometry(148, 48).rotateX(-Math.PI / 2), landMat);
  land.frustumCulled = false;
  land.position.y = -.1;
  land.renderOrder = 50;
  land.name = 'far-land';
  land.visible = false;
  return { dome, land, uniforms };
}
