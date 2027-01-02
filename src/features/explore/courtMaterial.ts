import type { MeshLambertMaterial } from 'three'
// Physical metres in xy. The third channel is a material category, not photo colour.
export function surfaceMaterial(mat: MeshLambertMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 finishUV; varying vec3 finish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfinish=finishUV;')
    shader.fragmentShader =
      `
 varying vec3 finish;
 float fleck(vec2 p) {
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
 }
 float patina(vec2 p){
   vec2 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(fleck(i),fleck(i+vec2(1.,0.)),f.x),
        mix(fleck(i+vec2(0.,1.)),fleck(i+1.),f.x),f.y);
 }
 float masonry(vec2 p,vec2 size,float stagger,float gap) {
 vec2 cell=p/size;
 cell.x+=stagger*mod(floor(cell.y),2.);
 vec2 edge=(.5-abs(fract(cell)-.5))*size;
 float insideTile=smoothstep(.001,gap,min(edge.x,edge.y));
 return mix(.52,.86+.22*fleck(floor(cell)),insideTile);
 }
 ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
 #include <color_fragment>
 vec2 p=finish.xy;
 float group=finish.z;
 float factor=1.;
 float grain=fleck(floor(p*65.));
 if(group>.5&&group<1.5){
 float age=patina(p*vec2(1.,.43))*.65+patina(p*6.)*.35;
 float joints=masonry(p+vec2(.001,.004)*sin(p.yx*19.),vec2(.37,.135),.5,.014);
 factor=mix(joints,1.,.66*smoothstep(.3,.84,age))*(.68+.42*age+.14*grain);
 diffuseColor.rgb*=mix(vec3(.76,.81,.83),vec3(1.),age);
 } else if(group>1.5&&group<2.5){
 float wave=cos(p.x*33.);
 factor=(.83+.16*wave)*(.91+.09*smoothstep(.0,.055,fract(p.y*3.)));
 } else if(group>2.5&&group<3.5){
 vec2 rough=p+vec2(sin(p.y*11.),cos(p.x*8.))*.018;
 rough+=.053*(vec2(patina(p*6.),patina(p*3.))-.5);
 factor=masonry(rough,vec2(.55,.27),.43,.034)*(.67+.23*grain+.34*patina(p*2.));
 } else if(group>3.5&&group<4.5){
 factor=masonry(p+sin(p.yx*17.)*.009,vec2(.61,.46),.48,.035)*(.89+.16*grain);
 } else if(group>4.5&&group<5.5){
 factor=masonry(p,vec2(.21,.34),.5,.017)*(.96+.08*grain);
 } else if(group>5.5&&group<6.5){
 factor=(.93+.08*cos(130.*p.x+sin(p.y*4.)))*masonry(p,vec2(.19,6.),0.,.009);
 } else if(group>6.5&&group<7.5){
 factor=masonry(p+.004*sin(p.yx*12.),vec2(.53,.365),.5,.023)*(.65+.2*grain+.39*patina(p*.57));
 } else if(group>11.5){
 vec2 face=p+vec2(patina(p*.86),patina(p*1.52))*.27;
 float vein=abs(sin(face.y*3.8+face.x*1.25+patina(face*1.6)*1.8));
 factor=(.62+.38*patina(face)+.22*grain+.11*patina(p*10.))*(.66+.34*smoothstep(.0,.15,vein));
 } else if(group>10.5){
 factor=(.68+.24*patina(p*.71)+.17*grain+.14*patina(p*17.));
 } else if(group>8.5){
 float age=.45*patina(p*2.)+.36*patina(p*9.)+.19*grain;
 float damp=1.-smoothstep(-2.45,-1.45,p.y+.25*patina(p*4.));
 vec2 joints=p+vec2(patina(p*5.),patina(p*7.))*.04;
 factor=(.56+.68*age)*mix(1.,.56,damp);
 if(group<9.5)factor*=masonry(joints,vec2(.44,.255),.48,.024);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.72,.89,.68),damp*.76);
 } else if(group>7.5){
 factor=.59+.18*grain+.15*fleck(floor(p*4.))+.36*patina(p*.65);
 }
 float sharp=1.-smoothstep(.016,.175,max(fwidth(p.x),fwidth(p.y)));
 diffuseColor.rgb*=mix(1.,factor,sharp);
 `,
      )
  }
}
