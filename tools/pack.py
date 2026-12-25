import sys,pickle,gzip,json,io
from cloth import *
from matplotlib.tri import Triangulation
from scipy.ndimage import gaussian_filter1d as gf
sx=sys.argv[1];D_=pickle.load(open(f'sim_{sx}.pkl','rb'));b=Body(sx);m=sx=='male'
FI=[4*j-1 for j in range(1,17)];FI=[FI[-1]]+FI[:-1]   # frame j has phase j/16
def nrm(X,T):
    n=np.zeros_like(X);q=X[T];c=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
    for i in range(3):np.add.at(n,T[:,i],c)
    return n/(np.linalg.norm(n,axis=1)[:,None]+1e-12)
def loops(T):
    nx=dict(boundary(T));L=[]
    while nx:
        a,_=next(iter(nx.items()));l=[a];c=nx.pop(a)
        while c!=a and c in nx:l.append(c);c=nx.pop(c)
        L.append(l)
    return L
def clean(X,T,k=1,extra=None):
    """a whisper of smoothing removes solver noise but keeps the folds"""
    E=np.unique(np.sort(np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]],1),axis=0);import scipy.sparse as sp
    n=X.shape[1];A=sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(n,n));A=(A+A.T).tocsr();deg=np.asarray(A.sum(1)).ravel()[:,None]
    bd=np.zeros(n,bool);bd[np.unique(boundary(T))]=True;o=[]
    LL_=loops(T)
    for x in X:
        x=x.copy()
        for l in LL_:x[l]=gf(x[l],1.3 if len(l)<90 else 1.8,axis=0,mode='wrap')
        for _ in range(k):x=np.where(bd[:,None],x,.45*x+.55*(A@x)/deg)
        if extra is not None:
            for _ in range(7):x=np.where((extra>0)[:,None]&~bd[:,None],x*(1-.6*extra[:,None])+.6*extra[:,None]*(A@x)/deg,x)
        o.append(x)
    return np.array(o)
def hemmed(X,N,T,depth,th=.0032):
    """turn every open edge under so the cloth has visible thickness"""
    X2=[X];N2=[N];T2=[T];src=[np.arange(X.shape[1])];n=X.shape[1];nb={}
    for t in T:
        for i in range(3):nb.setdefault(t[i],set()).update((t[(i+1)%3],t[(i+2)%3]))
    for l in loops(T):
        s=set(l);inn=[[q for q in nb[a] if q not in s] or [a] for a in l]
        d=np.stack([X[:,i].mean(1)-X[:,a] for a,i in zip(l,inn)],1);d/=np.linalg.norm(d,axis=2)[...,None]+1e-9
        P=X[:,l];Nn=N[:,l]
        for a_,c_,nn in((.0,-th,-d),(depth,-th*1.1,-Nn)):X2.append(P+Nn*c_+d*a_);N2.append(nn);src.append(np.array(l))
        k=len(l);r0=np.array(l);r1=np.arange(n,n+k);r2=r1+k;n+=2*k
        for u,v in((r0,r1),(r1,r2)):
            un,vn=np.roll(u,-1),np.roll(v,-1);T2+= [np.c_[u,v,un],np.c_[un,v,vn]]
    return np.concatenate(X2,1),np.concatenate(N2,1),np.concatenate(T2),np.concatenate(src)
out=[]  # (name,array,mode)
meta={'sex':sx,'frames':16,'mesh':{}}
def q8(a):return np.clip(np.round(a*255),0,255).astype(np.uint8)
def octn(n):
    n=n/(np.abs(n).sum(-1,keepdims=True)+1e-12);x,y,z=n[...,0],n[...,1],n[...,2]
    X=np.where(z>=0,x,(1-np.abs(y))*np.where(x>=0,1,-1));Y=np.where(z>=0,y,(1-np.abs(x))*np.where(y>=0,1,-1))
    return (np.round((X*.5+.5)*255).astype(np.uint32)<<8|np.round((Y*.5+.5)*255).astype(np.uint32)).astype(np.uint16)
LO=np.array([-1.,-.1,-1.]);SC=2.2
def frames(name,X,N):
    q=np.clip(np.round((X-LO)/SC*65535),0,65535).astype(np.uint16);o=octn(N);a=np.dstack([q.reshape(-1,3),o.reshape(-1,1)[:,None][:,0][:, :].reshape(-1,1,1)[:, :,0]]) if False else np.concatenate([q,o[...,None]],-1)
    out.append((name,a,'delta'))
def attr(name,a):out.append((name,np.ascontiguousarray(a),'raw'))
def idx(name,T):out.append((name,np.asarray(T).reshape(-1).astype(np.uint16 if T.max()<65536 else np.uint32),'raw'))
# --- poses
A=[];BP=[]
for j in range(16):P,M=b.frame(j/16);BP.append(P);A.append(M)
A=np.array(A);BP=np.array(BP)
LIFT=.016
# --- cloth
tr=D_['tr'];S=D_['teeS'];X=D_['teeX']
def prep(g,dep,k=1):
    ex=None if g.kind=='tr' else np.clip(1-g.ds/.05,0,1)*(g.uv[:,1]>b.head['upperarm01.L'][1]-.10)
    Y=clean(g.X[FI].astype(float),g.tri,k,ex);N=np.array([nrm(x,g.tri) for x in Y]);return Y,N
armv=[i for i in b.used if b.W[i,[k for k,n in enumerate(b.order) if 'arm0' in n]].sum()>.8]
def ao(Y,N,extra):
    r=0
    for f in(0,4,8,12):
        P=np.r_[Y[f],BP[f][armv],extra[f]];tr_=cKDTree(P);d,i=tr_.query(Y[f],k=90);v=P[i]-Y[f][:,None];l=np.linalg.norm(v,axis=2)+1e-6
        r=r+(np.clip((v*N[f][:,None]).sum(2)/l-.08,0,1)*np.exp(-l/.05)).sum(1)/np.exp(-l/.05).sum(1)
    return np.clip(1-r/4*2.6,0,1)
Yt,Nt=prep(tr,.01)
_k=np.clip((tr.uv[:,1]-(S.hem-.03))/.06,0,1);_k=_k*_k*(3-2*_k);Yt=Yt-Nt*(.022*_k)[None,:,None]
YS,NS=prep(S,.012);YX,NX=prep(X,.012)
aS=ao(YS,NS,Yt)*.5+ao(YX,NX,Yt)*.5
hS=hemmed(YS,NS,S.tri,.014);hX=hemmed(YX,NX,S.tri,.014);src=hS[3]
frames('teeS',hS[0],hS[1]);frames('teeX',hX[0],hX[1]);idx('tee_i',hS[2])
inner=np.zeros(len(src));inner[len(S.uv):]=1
uv=(S.uv*.5+X.uv*.5)[src];uvm=uv.copy();uvm[:,1]-=S.N[1]-.0
attr('tee_uv',np.c_[uvm,S.side[src]].astype(np.float32))
attr('tee_d',np.c_[np.minimum(S.dn,.2)[src],np.minimum(S.dc,.2)[src],np.clip(S.dh,0,.2)[src],np.minimum(S.ds,.2)[src]].astype(np.float32))
attr('tee_a',q8(np.c_[aS[src]*(1-.55*inner),inner,S.seam[src],np.clip((S.uv[src,1]-S.hem)/(S.uv[:,1].max()-S.hem),0,1)]))
# trousers: drop what the shirt always covers
keep=(tr.uv[:,1]<S.hem+.05)[tr.tri].any(1);T=tr.tri[keep];u=np.unique(T);r=-np.ones(len(tr.uv),int);r[u]=np.arange(len(u));T=r[T]
aT=ao(Yt,Nt,YS)
hT=hemmed(Yt[:,u],Nt[:,u],T,.012);s2=hT[3];frames('tr',hT[0],hT[1]);idx('tr_i',hT[2])
attr('tr_uv',np.c_[tr.uv[u][s2],tr.side[u][s2]].astype(np.float32));z=np.zeros(len(s2));attr('tr_a',q8(np.c_[aT[u][s2],z,z,z]))
# --- polo trim: collar, placket, buttons
def trim(g,Y,N):
    fr=[];nm=[];uvt=[];tris=[];part=[];n0=0
    tf=(g.side[g.tri]>=0).all(1)&((g.uv[g.tri].mean(1)[:,1]>-9));nF=len(g.tri)
    # split triangles into panels: front triangles are counter-clockwise in the pattern
    q=g.uv[g.tri];ar=(q[:,1,0]-q[:,0,0])*(q[:,2,1]-q[:,0,1])-(q[:,1,1]-q[:,0,1])*(q[:,2,0]-q[:,0,0]);pan=[g.tri[ar>0],g.tri[ar<0]]
    tcs=[q[ar>0],q[ar<0]]
    def loc(p,side):
        Tt=pan[side];tq=tcs[side];cen=tq.mean(1);k=cKDTree(cen);I=[];W=[]
        for pt in p:
            best=None
            for c in k.query(pt,k=14)[1]:
                a,b_,c_=tq[c];M_=np.array([b_-a,c_-a]).T;w=np.linalg.solve(M_,pt-a);w=np.array([1-w.sum(),*w]);mn=w.min()
                if best is None or mn>best[0]:best=(mn,c,w)
                if mn>=-1e-9:break
            w=np.clip(best[2],0,1);I.append(Tt[best[1]]);W.append(w/w.sum())
        return np.array(I),np.array(W)
    def at(L,f):I,W=L;P=(Y[f][I]*W[...,None]).sum(1);Nn=(N[f][I]*W[...,None]).sum(1);return P,Nn/np.linalg.norm(Nn,axis=1)[:,None]
    # neckline loop: front half from centre to the wearer's left shoulder, across the back, home again
    Fp,Fk=g.F;Bp,Bk=g.B
    fn=np.array([p for p,k in zip(Fp,Fk) if k=='neck']);fr_r=fn[fn[:,0]>=0];fr_r=np.r_[fr_r[np.argsort(-fr_r[:,1])][::-1],[g.N]];fr_r=fr_r[np.argsort(fr_r[:,0])]
    bn=np.array([p for p,k in zip(Bp,Bk) if k=='neck']);bk=np.r_[[g.N],bn[np.argsort(-bn[:,0])],[g.N*[-1,1]]]
    def rs(c,n):
        d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))];s=np.linspace(0,d[-1],n);return np.c_[np.interp(s,d,c[:,0]),np.interp(s,d,c[:,1])]
    nf,nb_=30,34;f1=rs(fr_r,nf);gap=.0045
    f1[0,0]=gap;b1=rs(bk,nb_)
    P2=np.r_[f1[:-1],b1,(f1*[-1,1])[::-1][1:]];side=np.r_[np.zeros(nf-1),np.ones(nb_),np.zeros(nf-1)].astype(int);n=len(P2)
    s=np.linspace(0,1,n);mid=np.abs(s-.5)*2  # 1 at the front ends, 0 at the nape
    tg=np.gradient(P2,axis=0);
    def outw(P2):
        o=np.zeros_like(P2)
        for i in range(n):
            a,b_=max(i-1,0),min(i+1,n-1)
            if side[i]==0:
                t=P2[min(i+1,nf-1)]-P2[max(i-1,0)] if i<nf else P2[b_]-P2[max(i-1,nf-1+nb_)] if i>nf-1+nb_ else P2[b_]-P2[i]
                t=t/np.linalg.norm(t);v=np.array([t[1],-t[0]]);o[i]=v if v[1]<0 or abs(P2[i,0])>.06 else -v
            else:
                t=P2[min(i+1,nf-2+nb_)]-P2[max(i-1,nf-1)];t=t/np.linalg.norm(t);v=np.array([t[1],-t[0]]);o[i]=v if v[1]<0 else -v
        return o
    o2=outw(P2)
    e=.030+.0*mid+.036*np.clip((mid-.62)/.38,0,1)**1.6
    # at the front ends the leaf runs outward to a point
    k=np.clip((mid-.80)/.20,0,1)**1.3;sg=np.where(s<.5,1,-1);dv=o2*(1-k[:,None])+np.c_[sg*.62,-np.ones(n)*.80]*k[:,None];dv/=np.linalg.norm(dv,axis=1)[:,None]
    rowsE=[1.,.72,.44];LL=[]
    for q_ in rowsE:
        p=P2+dv*(e*q_)[:,None];Lf=[loc(p[i:i+1],side[i]) for i in range(n)];LL.append((np.concatenate([l[0] for l in Lf]),np.concatenate([l[1] for l in Lf])))
    base=[loc(P2[i:i+1]+o2[i:i+1]*.002,side[i]) for i in range(n)];base=(np.concatenate([l[0] for l in base]),np.concatenate([l[1] for l in base]))
    hs=.031-.008*mid
    def sm(Z,sig):return np.dstack([gf(Z[None,:,k_],sig,axis=1,mode='nearest') for k_ in range(3)])[0]
    COL=[]
    for f in range(16):
        P,Nn=at(base,f);P=sm(P,1.4);c=P[[n//2,0,-1,nf-1,nf-2+nb_]].mean(0);hz=P-c;hz[:,1]=0;hz/=np.linalg.norm(hz,axis=1)[:,None]
        M=A[f][b.order.index('neck01')][:3,:3];up=M@np.array([0,.985,.17]);
        rows=[P-hz*.004-up*.008]
        for a_ in(.35,.7,.95):rows.append(P-hz*(.002+.010*a_)+up*(hs*a_)[:,None])
        topc=P-hz*.009+up*(hs*1.05)[:,None];rows.append(topc);rows.append(topc+hz*.0045+up*.0005)
        rows.append(topc+hz*.0078-up*.003)
        ends=[sm(at(l,f)[0]+at(l,f)[1]*o_,1.5) for l,o_ in zip(LL,(.0052,.0085,.0125))]
        a0=rows[-1];z0=ends[2]
        for a_ in(.33,.66):rows.append(a0*(1-a_)+z0*a_+hz*.0035*np.sin(np.pi*a_)+up*.002*np.sin(np.pi*a_))
        rows+= [ends[2],(ends[2]+ends[1])/2,ends[1],(ends[1]+ends[0])/2,ends[0]]
        inn=at(LL[0],f);rows.append(sm(inn[0]+inn[1]*.0026,1.5));rows.append(ends[1]-sm(at(LL[1],f)[1],1.5)*.004)
        COL.append(np.array(rows))
    COL=np.array(COL);R_=COL.shape[1];T_=[]
    for i in range(R_-1):
        for j in range(n-1):a=i*n+j;T_+=[(a,a+1,a+n),(a+1,a+n+1,a+n)]
    T_=np.array(T_);C=COL.reshape(16,-1,3)
    NC=np.array([nrm(x,T_) for x in C])
    # orientation: leaf normals must agree with the cloth beneath
    if (NC[0].reshape(R_,n,3)[12]*at(LL[0],0)[1]).sum()<0:T_=T_[:,::-1];NC=-NC
    uvc=np.dstack([np.repeat((s*.42)[None],R_,0),np.repeat((np.arange(R_)*.006)[:,None],n,1)]).reshape(-1,2)
    fr.append(C);nm.append(NC);tris.append(T_);uvt.append(uvc);part.append(np.zeros(len(uvc)));n0=C.shape[1]
    # placket
    w=.0165;top=Fp[0][1];ln=.150;ny=30;xs=np.array([-1,-.985,-.5,0,.5,.985,1])*w;ys=np.linspace(top-.001,top-ln,ny)
    lift=np.array([.0002,.0030,.0033,.0033,.0033,.0030,.0002]);G=np.array([[x,y] for y in ys for x in xs]);Lp=loc(G,0);PL=[]
    for f in range(16):P,Nn=at(Lp,f);li=np.tile(lift,ny);li[-7:]=.0002;PL.append(P+Nn*li[:,None])
    PL=np.array(PL);k7=7;Tp=np.array([t for i in range(ny-1) for j in range(k7-1) for a in[i*k7+j] for t in((a,a+k7,a+1),(a+1,a+k7,a+k7+1))])
    NP=np.array([nrm(x,Tp) for x in PL])
    if (NP[0]*at(Lp,0)[1]).sum()<0:Tp=Tp[:,::-1];NP=-NP
    fr.append(PL);nm.append(NP);tris.append(Tp+n0);uvt.append(G);part.append(np.full(len(G),.5));n0+=PL.shape[1]
    # buttons
    for by in(.022,.066,.110):
        Lb=loc(np.array([[0,top-by],[.004,top-by]]),0);na=20;pr=[(0,.0021),(.0034,.0020),(.0042,.0030),(.0056,.0028),(.0060,.0012),(.0060,-.001)];BB=[];BN=[]
        for f in range(16):
            P,Nn=at(Lb,f);nn=Nn[0];ux=P[1]-P[0];ux-=nn*(ux@nn);ux/=np.linalg.norm(ux);vy=np.cross(nn,ux);o_=P[0]+nn*.0036
            BB.append(np.array([o_+(ux*np.cos(a)+vy*np.sin(a))*r_+nn*h_ for r_,h_ in pr for a in np.arange(na)*2*np.pi/na]))
        BB=np.array(BB);Tb=np.array([t for i in range(len(pr)-1) for j in range(na) for a,c_ in[(i*na+j,i*na+(j+1)%na)] for t in((a,a+na,c_),(c_,a+na,c_+na))])
        NB=np.array([nrm(x,Tb) for x in BB]);
        NB[:,:na]=NB[:,na:2*na].mean(1,keepdims=True)
        fr.append(BB);nm.append(NB);tris.append(Tb+n0);uvt.append(np.zeros((BB.shape[1],2)));part.append(np.ones(BB.shape[1]));n0+=BB.shape[1]
    return np.concatenate(fr,1),np.concatenate(nm,1),np.concatenate(tris),np.concatenate(uvt),np.concatenate(part)
cS=trim(S,YS,NS);cX=trim(X,YX,NX)
frames('trimS',cS[0],cS[1]);frames('trimX',cX[0],cX[1]);idx('trim_i',cS[2]);attr('trim_uv',np.c_[cS[3],cS[4]].astype(np.float32))
# --- skin, eyes, hair, shoes: ordinary skinning
V=b.V;N0=np.zeros_like(V);N0[b.used]=0
q=V[b.tri];c=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);[np.add.at(N0,b.tri[:,i],c) for i in range(3)];N0/=np.linalg.norm(N0,axis=1)[:,None]+1e-12
ua=b.head['upperarm01.L'];armm=np.abs(V[:,0])>ua[0]+.055;nk=(V[:,1]>ua[1]-.075)&(np.abs(V[:,0])<.155)&(V[:,2]>-.3)
kp=armm|nk
VV=[];NN_=[];WW=[];PT=[];TT=[];n0=0
def add(v,n,w,p,t):
    global n0
    VV.append(v);NN_.append(n);WW.append(w);PT.append(np.full(len(v),p) if np.isscalar(p) else p);TT.append(t+n0);n0+=len(v)
def sub(mask,T):t=T[mask[T].all(1)];u=np.unique(t);r=-np.ones(len(V),int);r[u]=np.arange(len(u));return u,r[t]
u,t=sub(kp&(V[:,1]>.5),b.tri)
hd=b.head['head'];hy=V[u][:,1].max();
# lips: a gentle tint from the mouth region
mouth=np.zeros(len(V))
add(V[u],N0[u],b.W[u],0.,t)
hi=b.order.index('head')
for g_ in('helper-l-eye','helper-r-eye'):
    tt=tris(b.G[g_]);u,t=sub(np.isin(np.arange(len(V)),np.unique(tt)),tt);v=V[u];cc=(v.max(0)+v.min(0))/2;n=v-cc;n/=np.linalg.norm(n,axis=1)[:,None]
    w=np.zeros((len(u),len(b.order)));w[:,hi]=1
    rad_=np.hypot(v[:,0]-cc[0],v[:,1]-cc[1]);add(v,n,w,.25+.0*rad_,t)
# hair
hm=V[:,1]>b.head['neck03'][1]-.02
HH=hy-b.head['head'][1];z0,z1=V[hm&(V[:,1]>hd[1]+.06)][:,2].min(),V[hm&(V[:,1]>hy-.10)][:,2].max()
def line(z):  # hairline height for depth z
    s=(z-z0)/(z1-z0);return np.interp(s,[0,.30,.46,.52,.62,.74,.84,.93,1.02],np.array([.02,.03,.075,.085,.10,.165,.195,.212,.225])*(HH/.23) if m else np.array([.01,.03,.085,.10,.125,.175,.200,.215,.228])*(HH/.23))+hd[1]-.02
earx=np.abs(V[:,0])>np.abs(V[hm&(V[:,1]>hy-.09)][:,0]).max()+.004
dd=V[:,1]-line(V[:,2]);hmask=hm&(dd>-.012)&~earx
# only the outer scalp
u,t=sub(hmask,b.tri);v=V[u];
# laplacian smooth normals for a clean shell
hN=N0[u].copy();nb=[set() for _ in u]
for q_ in t:
    for i in range(3):nb[q_[i]].update((q_[(i+1)%3],q_[(i+2)%3]))
for _ in range(6):hN=np.array([hN[list(s_)].mean(0) if s_ else hN[i] for i,s_ in enumerate(nb)]);hN/=np.linalg.norm(hN,axis=1)[:,None]+1e-9
off=(.0125 if m else .0095)*np.clip((dd[u]+.012)/.030,0,1)**.7-.0015
if m:off+=.013*np.clip((v[:,1]-(hy-.055))/.05,0,1)*np.clip((v[:,2]-z0)/(z1-z0)*1.3-.2,0,1)
be=np.unique(boundary(t));ring=np.zeros(len(u),bool);ring[be]=True;r2=np.array([any(ring[q_] for q_ in s_) for s_ in nb])&~ring
off[r2]*=.7;off[ring]=-.004
hv=v+hN*off[:,None]
nn=np.zeros_like(hv);q=hv[t];c=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);[np.add.at(nn,t[:,i],c) for i in range(3)];nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12
w=np.zeros((len(u),len(b.order)));w[:,hi]=1;add(hv,nn,w,.5,t)
if not m:
    bc=np.array([0,hd[1]+.118*(HH/.23),z0-.022]);R_=np.array([.044,.043,.038]);na,ny=28,18;th=np.linspace(0,np.pi,ny);ph=np.arange(na)*2*np.pi/na
    n=np.array([[np.sin(a)*np.cos(p),np.cos(a),np.sin(a)*np.sin(p)] for a in th for p in ph]);v=bc+n*R_
    t=np.array([x for i in range(ny-1) for j in range(na) for a,c_ in[(i*na+j,i*na+(j+1)%na)] for x in((a,c_,a+na),(c_,c_+na,a+na))]);w=np.zeros((len(v),len(b.order)));w[:,hi]=1;add(v,n,w,.5,t)
# shoes
for sd,sg in(('L',1),('R',-1)):
    an=b.head['foot.'+sd];tp=b.head['toe3-1.'+sd];ax=(tp-an)*[1,0,1];ax/=np.linalg.norm(ax);la=np.array([ax[2],0,-ax[0]])
    fv=V[b.used];fv=fv[(fv[:,0]*sg>0)&(fv[:,1]<.095)];r=fv-an*[1,0,1];s_=r@ax;l_=r@la;y=r[:,1]
    a0,a1=s_.min(),s_.max();ns,na=30,36;sv=np.linspace(0,1,ns);ph=np.arange(na)*2*np.pi/na;dr=np.c_[np.sin(ph),np.cos(ph)];rows=[];cen=[]
    for q_ in sv:
        c_=a0+(a1-a0)*np.clip(q_,.05,.93);k=np.abs(s_-c_)<.018;p=np.c_[l_[k],np.minimum(y[k],.075 if q_<.52 else 9)];c2=np.array([(p[:,0].max()+p[:,0].min())/2,.03]);rows.append(((p-c2)@dr.T).max(0));cen.append(c2)
    rows=gf(np.array(rows),1.3,axis=0,mode='nearest');rows=gf(rows,.8,axis=1,mode='wrap');cen=gf(np.array(cen),1.5,axis=0,mode='nearest')
    d=ph[1];dsu=(np.roll(rows,-1,1)-np.roll(rows,1,1))/(2*d);tg=np.c_[np.cos(ph),-np.sin(ph)]
    pt=cen[:,None]+(rows+.006)[...,None]*dr+dsu[...,None]*tg
    # round the ends
    en=np.sqrt(np.clip(1-np.clip((.10-sv)/.10,0,1)**2.4,0,1))*np.sqrt(np.clip(1-np.clip((sv-.86)/.14,0,1)**2.4,0,1));en=np.maximum(en,.02)
    pt[...,0]=cen[:,None,0]+(pt[...,0]-cen[:,None,0])*en[:,None];pt[...,1]=np.maximum(.012+(pt[...,1]-.012)*(.35+.65*en[:,None]),-LIFT)
    fl=pt[...,1]<.010;pt[...,1]=np.where(fl,-LIFT,pt[...,1]);
    sp=a0-.012+(a1-a0+.026)*sv
    v=(an*[1,0,1])+sp[:,None,None]*ax+pt[...,0:1]*la+pt[...,1:2]*np.array([0,1,0]);v=v.reshape(-1,3)
    t=np.array([x for i in range(ns-1) for j in range(na) for a,c_ in[(i*na+j,i*na+(j+1)%na)] for x in((a,c_,a+na),(c_,c_+na,a+na))])
    q=v[t];c=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);nn=np.zeros_like(v);[np.add.at(nn,t[:,i],c) for i in range(3)];nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9
    if ((v-v.mean(0))*nn).sum()<0:nn=-nn;t=t[:,::-1]
    w=np.zeros((len(v),len(b.order)));w[:,b.order.index('foot.'+sd)]=1;add(v,nn,w,np.where(v[:,1]<.006,1.,.75),t)
v=np.concatenate(VV);n=np.concatenate(NN_);w=np.concatenate(WW);p=np.concatenate(PT);t=np.concatenate(TT)
# merge bones that never move relative to each other
key={};mp=np.zeros(len(b.order),int);sel=[]
for i in range(len(b.order)):
    k=tuple(np.round(A[:,i,:3].ravel(),5));
    if k not in key:key[k]=len(sel);sel.append(i)
    mp[i]=key[k]
w2=np.zeros((len(v),len(sel)));[np.add.at(w2.T,mp[i],w[:,i]) for i in range(len(mp))]
us=np.where(w2.max(0)>.002)[0];w2=w2[:,us];sel=np.array(sel)[us];ix=np.argsort(-w2,1)[:,:4];ww=np.take_along_axis(w2,ix,1);ww/=ww.sum(1)[:,None]
qw=np.round(ww*255).astype(int);qw[:,0]+=255-qw.sum(1)
attr('sk_p',v.astype(np.float32));attr('sk_n',np.round(n*127).astype(np.int8).reshape(-1,3));attr('sk_w',qw.astype(np.uint8));attr('sk_b',ix.astype(np.uint8));attr('sk_t',q8(p))
idx('sk_i',t);attr('bones',A[:,sel,:3].astype(np.float32))
meta.update(nb=len(sel),lo=LO.tolist(),sc=SC,lift=LIFT,height=float(hy),head=hd.tolist(),neckY=float(S.N[1]),hemY=float(S.hem),fit=[S.meta,X.meta],counts={'tee':hS[0].shape[1],'tr':hT[0].shape[1],'trim':cS[0].shape[1],'skin':len(v)})
blob=io.BytesIO();ar={}
for nme,a,mode in out:
    raw=a
    if mode=='delta':raw=np.concatenate([a[:1],(a[1:].astype(np.int32)-a[:-1].astype(np.int32)).astype(np.uint16)]);raw=np.stack([(raw&255).astype(np.uint8),(raw>>8).astype(np.uint8)]).transpose(0,3,1,2)
    while blob.tell()%4:blob.write(b'\0')
    ar[nme]=[blob.tell(),list(a.shape),str(a.dtype),mode];blob.write(np.ascontiguousarray(raw).tobytes())
meta['arrays']=ar;h=json.dumps(meta).encode();h+=b' '*(-len(h)%4)
import os;os.makedirs('site/assets',exist_ok=True)
d=gzip.compress(len(h).to_bytes(4,'little')+h+blob.getvalue(),9);open(f'site/assets/{sx}.bin','wb').write(d)
print(sx,len(d)/1e6,'MB',meta['counts'],len(sel),'bones')
# debug view
for f in(0,):
    write_obj(f'p_{sx}_tee.obj',hS[0][f],hS[2]);write_obj(f'p_{sx}_tr.obj',hT[0][f],hT[2]);write_obj(f'p_{sx}_trim.obj',cS[0][f],cS[2])
    H=np.einsum('vk,vkij->vij',ww,A[f][sel][:,:3][ix]);q=np.einsum('vij,vj->vi',H[:,:,:3],v)+H[:,:,3];write_obj(f'p_{sx}_skin.obj',q,t)
