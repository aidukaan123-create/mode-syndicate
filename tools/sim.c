#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef float f3[3];
#define F(i,n) for(int i=0;i<(n);i++)
static void*rd(FILE*f,size_t s,size_t n){void*p=malloc(s*n+4);if(fread(p,s,n,f)!=n)exit(2);return p;}
int main(int c,char**v){ // in out
 FILE*f=fopen(v[1],"rb");int h[8];fread(h,4,8,f);int N=h[0],E=h[1],B=h[2],K=h[3],NT=h[4],R0=h[5],S=h[6],P=h[7];
 float par[8];fread(par,4,8,f);float dt=par[0]/S,thk=par[1],mu=par[2],damp=par[3],selfr=par[4];
 f3*x=rd(f,12,N);int*e=rd(f,8,E);float*L=rd(f,4,E);float*C=rd(f,4,E);int*T=rd(f,12,NT);
 float*bth=rd(f,4,B);f3*bf=rd(f,12,(size_t)B*K);int*pin=rd(f,4,P);f3*pf=rd(f,12,(size_t)P*K);fclose(f);
 f3*vel=calloc(N,12),*p=malloc(12*N),*bn=malloc(12*B),*b0,*b1;float*w=malloc(4*N);F(i,N)w[i]=1;F(i,P)w[pin[i]]=0;
 float*lam=malloc(4*E);
 #define NN 6
 int*nn=malloc(4*NN*N);float cs=.05f;int GX=64,GY=64,GZ=64;int*head=malloc(4*GX*GY*GZ),*nx=malloc(4*B);
 int*sh=malloc(4*(1<<18)),*sn=malloc(4*N);
 FILE*o=fopen(v[2],"wb");
 f3*nr=malloc(12*B);
 F(k,K-1){
  b0=bf+(size_t)k*B;b1=bf+(size_t)(k+1)*B;
  memset(bn,0,12*B);F(t,NT){int*a=T+3*t;float u[3],q[3];F(d,3){u[d]=b1[a[1]][d]-b1[a[0]][d];q[d]=b1[a[2]][d]-b1[a[0]][d];}
   float n[3]={u[1]*q[2]-u[2]*q[1],u[2]*q[0]-u[0]*q[2],u[0]*q[1]-u[1]*q[0]};F(j,3)F(d,3)bn[a[j]][d]+=n[d];}
  F(i,B){float l=sqrtf(bn[i][0]*bn[i][0]+bn[i][1]*bn[i][1]+bn[i][2]*bn[i][2])+1e-12;F(d,3)bn[i][d]/=l;}
  memset(head,-1,4*GX*GY*GZ);
  #define CL(a,m) ((a)<0?0:(a)>=(m)?(m)-1:(a))
  #define CI(q,d,off,m) CL((int)floorf(((q)[d]+off)/cs),m)
  F(i,B){int g=(CI(b1[i],0,1.2f,GX)*GY+CI(b1[i],1,.3f,GY))*GZ+CI(b1[i],2,1.2f,GZ);nx[i]=head[g];head[g]=i;}
  F(i,N){float bd[NN];int*n=nn+NN*i;F(j,NN){bd[j]=1e9;n[j]=-1;}
   int gx=CI(x[i],0,1.2f,GX),gy=CI(x[i],1,.3f,GY),gz=CI(x[i],2,1.2f,GZ);
   for(int a=gx-1;a<=gx+1;a++)for(int b=gy-1;b<=gy+1;b++)for(int d=gz-1;d<=gz+1;d++){if(a<0||b<0||d<0||a>=GX||b>=GY||d>=GZ)continue;
    for(int q=head[(a*GY+b)*GZ+d];q>=0;q=nx[q]){float s=0;F(z,3){float t=x[i][z]-b1[q][z];s+=t*t;}
     if(s<bd[NN-1]){int j=NN-1;while(j>0&&bd[j-1]>s){bd[j]=bd[j-1];n[j]=n[j-1];j--;}bd[j]=s;n[j]=q;}}}}
  F(s,S){float a=(s+1.f)/S,a0=(float)s/S;
   F(i,N){F(d,3)p[i][d]=x[i][d];if(w[i]>0){vel[i][1]-=9.8f*dt;float l=0;F(d,3){vel[i][d]*=1-damp*dt;l+=vel[i][d]*vel[i][d];}l=sqrtf(l);float m=l>4?4/l:1;F(d,3)x[i][d]+=vel[i][d]*m*dt;}}
   F(i,P)F(d,3)x[pin[i]][d]=pf[(size_t)k*P+i][d]*(1-a)+pf[(size_t)(k+1)*P+i][d]*a;
   F(q,E){int i=e[2*q],j=e[2*q+1];float ws=w[i]+w[j];if(ws==0)continue;float d0=x[i][0]-x[j][0],d1=x[i][1]-x[j][1],d2=x[i][2]-x[j][2];float l=sqrtf(d0*d0+d1*d1+d2*d2)+1e-9;float cc=l-L[q];
    float la=-cc/(ws+C[q]/(dt*dt))/l;d0*=la;d1*=la;d2*=la;x[i][0]+=w[i]*d0;x[i][1]+=w[i]*d1;x[i][2]+=w[i]*d2;x[j][0]-=w[j]*d0;x[j][1]-=w[j]*d1;x[j][2]-=w[j]*d2;}
   if(selfr>0&&s%3==0){ // light self repulsion
    memset(sh,-1,4*(1<<18));
    #define HS(X,Y,Z) ((unsigned)((X)*73856093)^(unsigned)((Y)*19349663)^(unsigned)((Z)*83492791))&((1<<18)-1)
    F(i,N){int g=HS((int)floorf(x[i][0]/selfr),(int)floorf(x[i][1]/selfr),(int)floorf(x[i][2]/selfr));sn[i]=sh[g];sh[g]=i;}
    F(i,N){int X=floorf(x[i][0]/selfr),Y=floorf(x[i][1]/selfr),Z=floorf(x[i][2]/selfr);for(int A=X-1;A<=X+1;A++)for(int BB=Y-1;BB<=Y+1;BB++)for(int D=Z-1;D<=Z+1;D++)for(int j=sh[HS(A,BB,D)];j>=0;j=sn[j])if(j<i){
      float d0=x[i][0]-x[j][0],d1=x[i][1]-x[j][1],d2=x[i][2]-x[j][2],l=d0*d0+d1*d1+d2*d2;if(l<selfr*selfr&&l>1e-12&&w[i]+w[j]>0){l=sqrtf(l);float z=.5f*(selfr-l)/l;x[i][0]+=w[i]*z*d0;x[i][1]+=w[i]*z*d1;x[i][2]+=w[i]*z*d2;x[j][0]-=w[j]*z*d0;x[j][1]-=w[j]*z*d1;x[j][2]-=w[j]*z*d2;}}}
   }
   F(i,N){if(w[i]==0)continue;int*n=nn+NN*i;if(n[0]<0)continue;float W=0,sd=0,N3[3]={0},bv[3]={0};
    F(j,NN){int q=n[j];if(q<0)break;float r[3],l=0,dd=0;F(d,3){float bp=b0[q][d]*(1-a)+b1[q][d]*a;r[d]=x[i][d]-bp;l+=r[d]*r[d];dd+=r[d]*bn[q][d];}
      float ww=1/(l+4e-5f);W+=ww;sd+=ww*(dd-bth[q]);F(d,3){N3[d]+=ww*bn[q][d];bv[d]+=ww*(b1[q][d]-b0[q][d])/S;}}
    sd=sd/W-thk;if(sd<0){if(sd<-.02f)sd=-.02f;float l=sqrtf(N3[0]*N3[0]+N3[1]*N3[1]+N3[2]*N3[2])+1e-9;F(d,3){N3[d]/=l;x[i][d]-=sd*N3[d];}
      float t[3],nd=0;F(d,3){t[d]=x[i][d]-p[i][d]-bv[d]/W;nd+=t[d]*N3[d];}float tl=0;F(d,3){t[d]-=nd*N3[d];tl+=t[d]*t[d];}tl=sqrtf(tl)+1e-12;float m=mu*-sd/tl;if(m>1)m=1;F(d,3)x[i][d]-=m*t[d];}}
   F(i,N)F(d,3)vel[i][d]=(x[i][d]-p[i][d])/dt;
  }
  if(k+1>=R0)fwrite(x,12,N,o);
 }
 fclose(o);}
