/** Les programmes de la carte graphique. La lumière cuite arrive en trois parts : soleil, ciel, rebonds. */
const TETE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform mat4 uVue, uOmbreM; uniform vec3 uOeil, uSoleil, uZenith, uHorizon, uAmbiance, uLampe, uVersLampe, uCouleur;
uniform float uBrume, uTemps, uBande, uAlerte;
const vec3 VERS=normalize(vec3(-.62,.5,-.34)), LAMPE=vec3(-20.,54.,12.);
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float bruit(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*bruit(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
`;
const LUM = `
uniform sampler2DShadow uOmbre;
vec3 voute(vec3 d){float y=max(d.y,0.),s=max(dot(d,VERS),0.);vec3 c=mix(uHorizon,uZenith,1.-exp(-y*3.6));c+=uSoleil*(.05*pow(s,6.)+.18*pow(s,60.));return c;}
vec3 ciel(vec3 d){vec3 c=voute(d);float y=max(d.y,.03);vec2 q=d.xz/(y+.12);float n=smoothstep(.48,.86,fbm(q*vec2(.55,1.5)+vec2(uTemps*.004,3.)));c=mix(c,uHorizon*1.12+uSoleil*.07,n*.5*smoothstep(0.,.25,d.y));c+=uSoleil*6.*smoothstep(.99955,.9998,dot(d,VERS));return c;}
vec3 brouillard(vec3 c,vec3 p){vec3 v=p-uOeil;float d=length(v);v/=d;float f=1.-exp(-pow(d*uBrume,1.35)*exp(-max(p.y,0.)*.012));return mix(c,voute(normalize(vec3(v.x,max(v.y,.02),v.z))),clamp(f,0.,.96));}
float ombre(vec3 p,float biais){vec4 q=uOmbreM*vec4(p,1.);vec3 s=q.xyz*.5+.5;if(any(greaterThan(abs(q.xy),vec2(.98)))||s.z>1.)return 1.;float r=6.2831*h2(gl_FragCoord.xy),t=0.;for(int i=0;i<8;i++){float a=r+float(i)*2.4,l=sqrt((float(i)+.5)/8.)*.0016;t+=texture(uOmbre,vec3(s.xy+vec2(cos(a),sin(a))*l,s.z-biais));}return t/8.;}
vec3 lampe(vec3 p){vec3 v=p-LAMPE;float d=length(v),c=dot(v/d,normalize(vec3(20.,-54.,-11.)));return uLampe*smoothstep(.74,.975,c)*(3400./(d*d));}
vec3 bande(vec3 p){float x=p.x*.8+p.z*.35-uBande;return vec3(.05,.16,1.9)*(exp(-abs(x)*1.1)*2.4+exp(-max(-x,0.)*.09)*step(x,0.)*.28);}
`;
const SORTIE = `out vec4 o; void fin(vec3 c,vec3 p){o=vec4(max(c,0.),length(p-uOeil));}`;

export const VILLE_V = `${TETE}layout(location=0) in vec3 aP;layout(location=1) in float aM;layout(location=2) in vec2 aL;uniform float uEch;out vec3 vP;out vec2 vL;flat out float vM;
void main(){vP=aP*uEch;vL=vec2(aL.x,1.-aL.y);vM=aM;gl_Position=uVue*vec4(vP,1.);}`;
export const VILLE_F = `${TETE}${LUM}in vec3 vP;in vec2 vL;flat in float vM;uniform sampler2D uLum;${SORTIE}
void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));vec3 l=texture(uLum,vL).rgb;l=l*l*1.25;int m=int(vM+.5);
vec3 a=m==0?vec3(.86,.84,.80):m==1?vec3(.56,.36,.19):m==2?vec3(.30,.025,.06):m==3?vec3(.035,.06,.44):m==4?vec3(.58,.60,.62):vec3(.012);
float cote=1.-smoothstep(.3,.7,abs(n.y));vec2 q=abs(n.x)>abs(n.z)?vP.zy:vP.xy;
if(m==0){float f=clamp(1.-fwidth(vP.y*22.)*.9,0.,1.);float s=bruit(vec2(q.x*.35+floor(vP.y*22.)*7.,vP.y*22.));a*=mix(1.,.80+.34*s,cote*f);a*=mix(1.,.93+.1*bruit(vec2(q.x*.12,vP.y*3.1)),cote);}
else if(m<5){float g=bruit(q*vec2(9.,34.));a*=.9+.18*g;a*=.93+.12*bruit(vP.xz*.7+vP.y);}
float s=ombre(vP,.0012);vec3 e=uSoleil*(l.r*s+l.b*.9)+uAmbiance*l.g+lampe(vP)*max(dot(n,uVersLampe),0.)*s*.9;
fin(brouillard(a*(e+bande(vP)*(.35+l.g)),vP),vP);}`;

export const SOL_V = `${TETE}layout(location=0) in vec2 aP;out vec3 vP;void main(){vP=vec3(aP.x,0.,aP.y)*900.;gl_Position=uVue*vec4(vP,1.);}`;
export const SOL_F = `${TETE}${LUM}in vec3 vP;uniform sampler2D uLum,uFormulaire,uTampon;uniform vec4 uSceau;uniform float uOnde;${SORTIE}
float trait(float x,float pas,float e){float d=abs(fract(x/pas+.5)-.5)*pas,w=fwidth(x);return (1.-smoothstep(e,e+w*1.5,d))*clamp(e*2./w,.0,1.);}
void main(){vec2 u=vP.xz/240.+.5;vec3 l=vec3(1.,1.,.0);if(all(lessThan(abs(u-.5),vec2(.5)))){l=texture(uLum,u).rgb;l=l*l*1.25;}
float loin=smoothstep(100.,119.,max(abs(vP.x),abs(vP.z)));l=mix(l,vec3(.95,1.,.08),loin);
vec3 a=vec3(.87,.855,.82)*(.965+.05*bruit(vP.xz*1.7)+.03*bruit(vP.xz*21.)*clamp(1.-fwidth(vP.x)*18.,0.,1.));vec3 encre=vec3(.05,.11,.62);
vec2 f=vP.xz/vec2(86.,60.)+.5;float dedans=step(max(abs(f.x-.5),abs(f.y-.5)),.5);
float g=max(trait(vP.x-5.7,11.4,.05),trait(vP.z-6.6,13.2,.05))*(1.-dedans);a=mix(a,encre,g*.55);
if(dedans>.5)a=mix(a,encre,texture(uFormulaire,f).r*.92);
vec2 t=mat2(cos(-.22),sin(-.22),-sin(-.22),cos(-.22))*(vP.xz-uSceau.xy)/(uSceau.z*2.)+.5;if(uSceau.w>0.&&all(lessThan(abs(t-.5),vec2(.5)))){float k=texture(uTampon,t).r*(.72+.4*bruit(vP.xz*2.6));a=mix(a,mix(encre,vec3(.62,.01,.05),uAlerte),clamp(k,0.,1.)*uSceau.w);}
float s=ombre(vP,.0009);vec3 e=uSoleil*(l.r*s+l.b*.9)+uAmbiance*l.g*(.55+.45*s)+lampe(vP)*max(uVersLampe.y,0.)*s*.9;
float r=length(vP.xz-uSceau.xy);e+=vec3(.12,.3,2.6)*exp(-abs(r-uOnde*70.)*.55)*(1.-uOnde)*step(.001,uOnde);
vec3 v=normalize(vP-uOeil),n=vec3(0,1,0);vec3 c=a*(e+bande(vP)*(.4+l.g*.6));c+=voute(reflect(v,n))*pow(1.-max(-v.y,0.),5.)*.12*l.g;
fin(brouillard(c,vP),vP);}`;

/** Tout ce qui brille : le stylo, le tampon et l'encre reflètent la ville par le même panorama. */
const REFLET = `uniform sampler2D uPano;
vec3 monde(vec3 d,float r){vec2 u=vec2(atan(d.x,-d.z)/6.2831853+.5,.5-asin(clamp(d.y,-1.,1.))/3.1415927);vec4 p=textureLod(uPano,u,r*6.);vec3 l=p.rgb*p.rgb*1.25;vec3 b=vec3(.8,.785,.75)*(uSoleil*(l.r+l.b)+uAmbiance*l.g+uLampe*.3*smoothstep(.1,-.6,d.y));return mix(mix(voute(d),(uZenith+uHorizon)*.5,r*.4),b,p.a);}
vec3 eclat(vec3 n,vec3 v,float r,vec3 vers,vec3 c){vec3 h=normalize(vers-v);float a=r*r,d=max(dot(n,h),0.);d=d*d*(a*a-1.)+1.;return c*min(a*a/(3.14159*d*d),60.)*max(dot(n,vers),0.)*.25;}
`;
export const OBJET_V = `${TETE}layout(location=0) in vec3 aP;layout(location=1) in float aM;layout(location=2) in vec3 aN;uniform float uEch;uniform mat4 uPose;out vec3 vP,vN,vQ;flat out float vM;
void main(){vQ=aP*uEch;vec4 p=uPose*vec4(vQ,1.);vP=p.xyz;vN=mat3(uPose)*aN;vM=aM;gl_Position=uVue*p;}`;
export const OBJET_F = `${TETE}${LUM}${REFLET}in vec3 vP,vN,vQ;flat in float vM;uniform float uPlume;${SORTIE}
void main(){vec3 n=normalize(vN),v=normalize(vP-uOeil);if(dot(n,v)>0.)n=-n;int m=int(vM+.5);
vec3 f0=m==0?vec3(1.,.70,.31):m==1?vec3(.80,.79,.77):vec3(.045);float r=m==0?.17:m==1?.15:m==3?.42:.07;vec3 dif=m==2?uCouleur:m==3?vec3(.012):m==4?vec3(.36,.15,.06):vec3(0.);
if(uPlume>.5&&m<2&&vQ.y<9.1){float k=vQ.y,x=abs(vQ.x);float g=sin((x*1.7-k)*9.)*smoothstep(4.9,5.6,k)*smoothstep(8.4,7.9,k)*(m==1?1.:0.);float bord=1.-smoothstep(.0,.05,abs(x-(k-4.9)*.42))*1.;n=normalize(n+vec3(sign(vQ.x)*g*.16,g*.10,0.));r+=abs(g)*.06;r+=.05*bruit(vQ.xy*vec2(40.,6.));}
if(m==4){dif*=.55+.7*fbm(vec2(vQ.y*.35,atan(vQ.x,vQ.z)*3.)*vec2(1.,3.));r=.22;}
float c=max(dot(n,-v),0.),fr=pow(1.-c,5.);vec3 F=f0+(max(vec3(1.-r),f0)-f0)*fr;if(m==3)F*=.5;
float s=ombre(vP+n*.45,.0026);vec3 d=reflect(v,n);float sol=smoothstep(0.,3.,vP.y+d.y*2.);
vec3 e=uSoleil*max(dot(n,VERS),0.)*s+uAmbiance*(.55+.45*n.y)+lampe(vP)*max(dot(n,uVersLampe),0.)*s;
vec3 col=dif*e*(1.-F)+monde(d,r)*F*mix(.62,1.,sol);col+=eclat(n,v,r+.03,VERS,uSoleil)*F*s+eclat(n,v,r+.03,uVersLampe,lampe(vP))*F*s;fin(brouillard(col,vP),vP);}`;

export const ENCRE_V = `${TETE}layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aS;uniform float uTrace,uCasse;out vec3 vP,vN;out vec2 vS;
void main(){vec3 p=aP;float b=floor(aS.x/2.2),t=uTrace-aS.x;p.y*=1.+.9*exp(-max(t,0.)*1.1);vec2 k=vec2(h1(b+3.),h1(b+17.))-.5;p.xz+=k*uCasse*4.6;p.y+=uCasse*h1(b+5.)*1.3;vP=p;vN=aN;vS=aS;gl_Position=uVue*vec4(p,1.);}`;
export const ENCRE_F = `${TETE}${LUM}${REFLET}in vec3 vP,vN;in vec2 vS;uniform float uTrace;${SORTIE}
void main(){if(vS.x>uTrace)discard;vec3 n=normalize(vN+vec3(bruit(vP.xz*2.3)-.5,0.,bruit(vP.zx*2.3+9.)-.5)*.22),v=normalize(vP-uOeil);
vec3 a=mix(vec3(.012,.04,.66),vec3(.55,.008,.03),uAlerte);float c=max(dot(n,-v),0.),F=.045+.95*pow(1.-c,5.);float s=ombre(vP+vec3(0,.1,0),.0012);
vec3 e=uSoleil*max(dot(n,VERS),0.)*s+uAmbiance+lampe(vP)*max(dot(n,uVersLampe),0.)*s;vec3 col=a*e+monde(reflect(v,n),.05)*F*1.5+eclat(n,v,.10,VERS,uSoleil)*.16*s+eclat(n,v,.16,uVersLampe,lampe(vP))*.2*s;
col+=a*.5*exp(-max(uTrace-vS.x,0.)*.5);fin(brouillard(col,vP),vP);}`;

const FEUILLES = `
uniform int uF0,uF1;uniform float uMel,uArret,uRemplies;uniform vec2 uPile;
mat3 rot(vec3 a){vec3 c=cos(a),s=sin(a);return mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y)*mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x)*mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1);}
void pose(int f,float i,out vec3 p,out vec3 a,out float pli){float r=h1(i+1.),q=h1(i+51.),w=h1(i+91.),t=uArret;pli=.0;
if(f==1){float k=fract(r+t*.028),g=q*6.2831+t*.16+k*5.;float R=mix(62.,22.,k)+w*10.;p=vec3(cos(g)*R,2.+k*k*54.+3.*sin(t+i),sin(g)*R);a=vec3(sin(t*.9+i)*1.1,g+t*.4,cos(t*.7+i*2.)*1.1);pli=1.4;}
else if(f==2){float n=37.,k=mod(i,n),l=floor(i/n);float g=(k+.5*mod(l,2.))/n*6.2831-t*.035;vec2 e=vec2(52.,50.);p=vec3(cos(g)*e.x,5.6+l*10.4+.35*sin(t*.8+i),sin(g)*e.y);a=vec3(1.45+.05*sin(t*.6+i*2.),-g-1.5708,0.);pli=.22;}
else if(f==3){float n=74.,k=mod(i,n),l=floor(i/n);float g=(k+l*.5)/n*6.2831;vec2 e=vec2(58.+l*9.,42.+l*8.);p=vec3(cos(g)*e.x,15.+l*10.+5.*r,sin(g)*e.y);a=vec3(-.5+w*.5,g+q*2.,r-.5);pli=.9;}
else if(f==4){float c=mod(i,4.),n=floor(i/4.);p=vec3(uPile.x+(c-1.5)*8.7,.06+n*(.05+.022*c),uPile.y+(mod(c,2.)-.5)*1.4);a=vec3(0.,(c-1.4)*.09+(r-.5)*.07,0.);}
else if(f==5){float g=q*6.2831+t*(.7+r);float R=14.+w*48.;p=vec3(cos(g)*R,3.+r*34.+4.*sin(t*2.+i),sin(g)*R);a=vec3(t*2.*(r-.5)+i,g,t*2.4*(w-.5)+i);pli=2.4;}
else{p=vec3(cos(q*6.28)*(70.+w*30.),-6.,sin(q*6.28)*(60.+w*30.));a=vec3(0.,q*6.,0.);}}
void place(vec2 c,float i,out vec3 P,out vec3 N){vec3 p0,a0,p1,a1;float b0,b1;pose(uF0,i,p0,a0,b0);pose(uF1,i,p1,a1,b1);float d=h1(i+7.)*.45,m=clamp((uMel-d)/.55,0.,1.);m=m*m*(3.-2.*m);vec3 p=mix(p0,p1,m);p.y+=sin(m*3.1416)*7.;vec3 ec=p-uOeil;float le=length(ec);p+=ec/le*max(0.,(uF1==2?9.:24.)-le)*(uF1==4?0.:1.);vec3 a=mix(a0,a1,m);float b=mix(b0,b1,m)+sin(m*3.1416)*.8;
float y=b*(.5*sin(c.x*2.1+uArret*2.+i)+.4*sin(c.y*2.7+uArret*1.6+i*2.));float dx=b*1.05*cos(c.x*2.1+uArret*2.+i),dz=b*1.08*cos(c.y*2.7+uArret*1.6+i*2.);
mat3 R=rot(a);P=p+R*vec3(c.x*3.15,y,c.y*4.45);N=normalize(R*vec3(-dx/3.15,1.,-dz/4.45));}`;
export const FEUILLE_V = `${TETE}${FEUILLES}layout(location=0) in vec2 aP;out vec3 vP,vN;out vec2 vC;flat out float vI;void main(){float i=float(gl_InstanceID);place(aP,i,vP,vN);vC=aP;vI=i;gl_Position=uVue*vec4(vP,1.);}`;
export const FEUILLE_F = `${TETE}${LUM}in vec3 vP,vN;in vec2 vC;flat in float vI;uniform float uRemplies;uniform sampler2D uTampon;${SORTIE}
void main(){vec3 n=normalize(vN),v=normalize(vP-uOeil);if(!gl_FrontFacing)n=-n;vec2 u=vC*.5+.5;float px=fwidth(u.y)*30.;vec3 a=vec3(.90,.885,.85);
float net=clamp(1.4-px,0.,1.);float l=floor(u.y*22.),y=fract(u.y*22.),long_=.3+.6*h1(l+vI*3.);float marge=step(.1,u.x)*step(u.x,.1+long_*.8);
float txt=marge*step(.35,y)*step(y,.62)*step(2.,l)*step(l,8.);float tete=step(.1,u.x)*step(u.x,.46)*step(.045,u.y)*step(u.y,.075);a=mix(a,vec3(.12,.12,.15),max(txt*.55,tete)*mix(.45,1.,net));
if(l>10.&&l<18.){float cadre=step(.1,u.x)*step(u.x,.9)*step(.0,y)*step(y,.09);a=mix(a,vec3(.15,.2,.6),cadre*.6*net);float ok=smoothstep(0.,1.,uRemplies*1.6-h1(vI+30.)*.6-(l-10.)*.06);float main_=step(.14,u.x)*step(u.x,.14+ok*(.25+.45*h1(l+vI)))*smoothstep(.22,.06,abs(y-.52-.17*sin(u.x*120.+l)));a=mix(a,vec3(.03,.08,.62),main_*mix(.5,1.,net));}
float s=ombre(vP+n*.25,.0018);float dl=dot(n,VERS),face=max(dl,0.)+max(-dl,0.)*.42;vec3 e=uSoleil*face*s+uAmbiance*(.72+.28*n.y)+uSoleil*.07;float dk=dot(n,uVersLampe);e+=lampe(vP)*(max(dk,0.)+max(-dk,0.)*.4)*s;
vec3 c=a*(e+bande(vP)*.6);fin(brouillard(c,vP),vP);}`;

export const TOUR_V = `${TETE}layout(location=0) in vec3 aP;uniform float uTours[12];out vec3 vP;flat out float vI;void main(){int i=gl_InstanceID;float h=uTours[i];vI=h;vP=vec3((float(i)-5.5)*5.7+aP.x*2.25,(aP.y+.5)*abs(h),aP.z*3.1+1.);gl_Position=uVue*vec4(vP,1.);}`;
export const TOUR_F = `${TETE}${LUM}in vec3 vP;flat in float vI;${SORTIE}
void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));float cote=1.-step(.5,n.y);vec3 a=vI>0.?mix(vec3(.02,.05,.62),vec3(.86,.84,.80),cote):mix(vec3(.45,.03,.07),vec3(.86,.72,.70),cote);
float f=clamp(1.-fwidth(vP.y*20.)*.9,0.,1.);a*=mix(1.,.78+.36*bruit(vec2(floor(vP.y*20.)*7.+vP.x*.3,vP.y*20.)),cote*f);
float s=ombre(vP+n*.2,.0016);vec3 e=uSoleil*(max(dot(n,VERS),0.)*s+.10)+uAmbiance*(.62+.38*n.y)*mix(.55,1.,smoothstep(0.,5.,vP.y+n.y*5.))+lampe(vP)*max(dot(n,uVersLampe),0.)*s;fin(brouillard(a*e,vP),vP);}`;

export const POUSSIERE_V = `${TETE}uniform float uTaille;out float vA;void main(){float i=float(gl_VertexID);vec3 b=vec3(h1(i),h1(i+400.),h1(i+800.));vec3 p=(fract(b+vec3(.004,.0016,.002)*uTemps*(.4+b.zxy)-uOeil/vec3(60.,34.,60.))-.5)*vec3(60.,34.,60.)+uOeil;p.y=abs(p.y);gl_Position=uVue*vec4(p,1.);float d=length(p-uOeil);gl_PointSize=clamp(uTaille*(.05+.05*b.x)/d,1.,9.);vA=smoothstep(30.,14.,d)*smoothstep(1.5,5.,d)*(.4+.6*sin(uTemps*.7+i)*.5+.3);}`;
export const POUSSIERE_F = `${TETE}in float vA;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.1,r)*vA*.32;o=vec4((uSoleil*.55+uLampe*.4+uAmbiance*.3)*a,0.);}`;

export const CIEL_V = `#version 300 es
out vec2 vU;void main(){vU=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(vU*2.-1.,1.,1.);}`;
export const CIEL_F = `${TETE}${LUM}in vec2 vU;uniform mat4 uInv;out vec4 o;void main(){vec4 a=uInv*vec4(vU*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uOeil);o=vec4(ciel(d),900.);}`;

export const OMBRE_F = `#version 300 es
precision lowp float;void main(){}`;

export const FLOU_F = `#version 300 es
precision highp float;in vec2 vU;uniform sampler2D uI;uniform vec2 uPas;uniform float uSeuil;out vec4 o;
vec3 l(vec2 d){vec3 c=min(textureLod(uI,vU+d*uPas,0.).rgb,vec3(24.));return uSeuil>0.?c*smoothstep(uSeuil,uSeuil*2.4,max(c.r,max(c.g,c.b))):c;}
void main(){o=vec4((l(vec2(0))*4.+l(vec2(1))+l(vec2(-1))+l(vec2(1,-1))+l(vec2(-1,1))+(l(vec2(2,0))+l(vec2(-2,0))+l(vec2(0,2))+l(vec2(0,-2)))*.5)/10.,1.);}`;
/** Profondeur de champ : ce qui est loin du sujet se fond, sans baver sur ce qui est net. */
export const CHAMP_F = `#version 300 es
precision highp float;in vec2 vU;uniform sampler2D uI;uniform vec2 uPas;uniform float uPoint,uOuverture;out vec4 o;
float c(float d){return clamp((abs(d-uPoint)/max(d,.1)-.12)*uOuverture,0.,1.);}
void main(){vec4 m=textureLod(uI,vU,0.);float cm=c(m.a);vec3 s=m.rgb;float t=1.;for(int i=1;i<26;i++){float a=float(i)*2.39996,r=sqrt(float(i)/26.);vec4 q=textureLod(uI,vU+vec2(cos(a),sin(a))*r*uPas*13.,0.);float k=c(q.a);float w=q.a>m.a?min(k,cm*1.6):k;w=smoothstep(r-.12,r+.12,w);s+=min(q.rgb,vec3(14.))*w;t+=w;}o=vec4(s/t,cm);}`;
export const FIN_F = `#version 300 es
precision highp float;in vec2 vU;uniform sampler2D uI,uC,uB1,uB2,uB3;uniform float uExpo,uTemps,uAsp,uVoile;out vec4 o;
vec3 neutre(vec3 c){float x=min(c.r,min(c.g,c.b)),d=x<.08?x-6.25*x*x:.04;c-=d;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float e=.24,n=1.-e*e/(p+e-.76);c*=n/p;float g=1.-1./(.15*(p-n)+1.);return mix(c,vec3(n),g);}
void main(){vec3 n=texture(uI,vU).rgb;vec4 f=texture(uC,vU);vec3 c=mix(n,f.rgb,smoothstep(.04,.3,f.a));c+=texture(uB1,vU).rgb*.10+texture(uB2,vU).rgb*.10+texture(uB3,vU).rgb*.12;
c=clamp(neutre(c*uExpo),0.,1.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));c=mix(c,c*c*(3.-2.*c),.32);float gr=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(gr),c,1.1),0.);vec2 q=(vU-.5)*vec2(min(uAsp,1.5),1.);c*=1.-dot(q,q)*.34;float g=fract(sin(dot(gl_FragCoord.xy+fract(uTemps)*91.,vec2(12.9898,78.233)))*43758.5453)-.5;c+=g*.022;o=vec4(c*uVoile,1.);}`;
export { FEUILLES };
