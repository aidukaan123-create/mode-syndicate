import numpy as np,subprocess,sys
from scipy.spatial import Delaunay,cKDTree
from matplotlib.path import Path
from body import *
FPC=64; REC=16; T=1.12
def smp(p,q,h):
    n=max(1,int(round(np.linalg.norm(np.subtract(q,p))/h)));return [np.array(p)+(np.array(q)-p)*i/n for i in range(n)]
def poly(pts,h):  # closed polyline of (point,tag); segment tag = tag of its start
    P=[];K=[]
    for i,(p,t) in enumerate(pts):
        s=smp(p,pts[(i+1)%len(pts)][0],h);P+=s;K+=[t]*len(s)
    return np.array(P),K
def bez(p,c1,c2,q,n=24):
    t=np.linspace(0,1,n)[:,None];p,c1,c2,q=map(np.array,(p,c1,c2,q));return (1-t)**3*p+3*t*(1-t)**2*c1+3*t*t*(1-t)*c2+t**3*q
REPLAY=[False,[]];CNT=[]
def resample(c,h):
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))];n=CNT.pop(0) if REPLAY[0] else max(2,int(round(d[-1]/h)));REPLAY[1].append(n);s=np.linspace(0,d[-1],n+1);return np.c_[np.interp(s,d,c[:,0]),np.interp(s,d,c[:,1])]
def panel(out,h):
    p=Path(out);lo,hi=out.min(0),out.max(0);ys=np.arange(lo[1],hi[1],h*.866);g=[]
    for j,y in enumerate(ys):
        x=np.arange(0 if j%2==0 else h/2,hi[0],h);x=np.r_[-x[x>0][::-1],x];g.append(np.c_[x,np.full(len(x),y)])
    g=np.concatenate(g);g=g[p.contains_points(g)];
    # denser outline for distance
    d,_=cKDTree(np.concatenate([out,(out+np.roll(out,-1,0))/2])).query(g);g=g[d>h*.62]
    A=np.r_[out,g];t=Delaunay(A).simplices;c=A[t].mean(1);t=t[p.contains_points(c)]
    a=A[t];ar=np.cross(np.c_[a[:,1]-a[:,0],np.zeros(len(t))],np.c_[a[:,2]-a[:,0],np.zeros(len(t))])[:,2]
    t[ar<0]=t[ar<0][:,::-1];return A,t[np.abs(ar)>1e-7]
class Garment:pass
def sew(front,ft,back,bt,corners):
    """front/back outlines; vertices tagged 'seam' are shared when they coincide"""
    fo,fk=front;bo,bk=back
    FA,FT=ft;BA,BT=bt;nF=len(FA);m=np.zeros(len(BA),int);n=nF;tr=cKDTree(FA[:len(fo)]);ex=[]
    for i in range(len(BA)):
        if i<len(bo):
            d,j=tr.query(BA[i])
            if d<1e-6 and (fk[j]=='seam' or any(np.hypot(*(np.abs(BA[i]*[1,0])+BA[i]*[0,1]-q))<1e-6 for q in corners)):m[i]=j;continue
        m[i]=n;n+=1;ex.append(i)
    g=Garment();g.uv=np.r_[FA,BA[ex]];g.tri=np.r_[FT,m[BT][:,::-1]];g.side=np.r_[np.ones(nF),-np.ones(len(ex))];g.nF=nF
    g.seam=np.zeros(n,bool);g.seam[[j for i,j in enumerate(m) if j<nF]]=True;return g
def warp(g,B0,B1):
    '''harmonic move of the interior when the outline goes from B0 to B1'''
    import scipy.sparse as sp,scipy.sparse.linalg as sl
    n=len(g.uv);E=np.unique(np.sort(np.r_[g.tri[:,[0,1]],g.tri[:,[1,2]],g.tri[:,[2,0]]],1),axis=0)
    A=sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(n,n));A=(A+A.T).tocsr();L=sp.diags(np.asarray(A.sum(1)).ravel())-A
    fx=np.array(sorted(B0));fr=np.setdiff1d(np.arange(n),fx);d=np.zeros((n,2));d[fx]=[B1[i]-g.uv[i] for i in fx]
    L=L.tocsr();lu=sl.splu(L[fr][:,fr].tocsc());r=-L[fr][:,fx]@d[fx];d[fr]=np.c_[lu.solve(r[:,0]),lu.solve(r[:,1])];return g.uv+d
def tee(b,s,base=None):
    """s: 0 = size S, 1 = size XXL. Coordinates are the A-pose coronal plane, metres."""
    m=b.sex=='male';h=.0118
    A=b.head['upperarm01.L'];El=b.head['lowerarm01.L'];d=(El-A)[:2];L=np.linalg.norm(d);d/=L;nr=np.array([-d[1],d[0]])
    V=b.V[np.unique(b.tri)]
    top=lambda x:V[(np.abs(V[:,0]-x)<.012)&(V[:,1]<b.head['neck03'][1])][:,1].max()
    W=(.258 if m else .232)+s*(.052 if m else .055)
    nw=.076 if m else .079
    hw=(.094 if m else .080)+s*.022;hc=hw-.004;sl=L*(.80 if m else .70)+s*.035
    N=np.array([nw,top(nw)+.006]);sx=A[0]+.004+s*.02
    Sh=np.array([sx,top(A[0])+.012+s*.004]);
    ce=A[:2]+d*sl;C1=ce+nr*hc;C2=ce-nr*hc
    ln=(.70 if m else .64)+s*.055;hem=N[1]-ln
    U=np.array([W,A[1]-(.165 if m else .148)-s*.025])
    if C2[0]<U[0]+.02:C2=np.array([U[0]+.025,C2[1]])
    Wh=W+(.0 if m else .014);wa=W-(.004 if m else .016*(1-.6*s))
    side=bez(U,U+[0,-.12],[wa,hem+.30],[wa,hem+.24],14)[1:-1];side2=bez([wa,hem+.24],[wa,hem+.14],[Wh,hem+.1],[Wh,hem],12)
    under=bez(C2,C2+(C2-C1)*0+d*-.05,U+[.012,.012],U,8)
    shc=bez(Sh,Sh+[.02,-.004],C1-d*.10,C1,12)
    def outline(drop):
        neck=resample(bez([0,N[1]-drop],[nw*.62,N[1]-drop],[nw,N[1]-drop*.55],N,60),h*.72)
        xs=np.linspace(nw,Sh[0],12)[1:-1];ty=np.array([top(x) for x in xs])+.007;ty=np.convolve(np.r_[N[1],ty,Sh[1]],[.25,.5,.25],'valid');sh=resample(np.r_[[N],np.c_[xs,ty],shc],h);cf=resample(np.r_[[C1],[C2]],h);un=resample(np.r_[under,side,side2],h);he=resample(np.array([[Wh,hem],[0,hem]]),h)
        P=np.r_[neck[:-1],sh[:-1],cf[:-1],un[:-1],he];K=['neck']*(len(neck)-1)+['seam']*(len(sh)-1)+['cuff']*(len(cf)-1)+['seam']*(len(un)-1)+['hem']*len(he)
        Mi=P[1:-1][::-1]*[-1,1];return np.r_[P,Mi],K+K[1:-1][::-1]
    global CNT
    REPLAY[1]=[];REPLAY[0]=base is not None
    if base is not None:CNT[:]=list(base.cnt)
    F=outline(.078 if m else .080);B=outline(.016)
    if base is None:
        g=sew(F,panel(F[0],h),B,panel(B[0],h),[C1,np.array([Wh,hem])]);g.cnt=list(REPLAY[1])
        tf=cKDTree(g.uv[g.side>0]);fi=np.where(g.side>0)[0];tb=cKDTree(g.uv[(g.side<0)|g.seam]);bi=np.where((g.side<0)|g.seam)[0]
        g.of=fi[tf.query(F[0])[1]];g.ob=bi[tb.query(B[0])[1]]
    else:
        g=Garment();g.uv=base.uv;g.tri=base.tri;g.side=base.side;g.seam=base.seam;g.nF=base.nF
        o={};[o.__setitem__(i,p) for i,p in zip(base.ob,B[0])];[o.__setitem__(i,p) for i,p in zip(base.of,F[0])]
        g.uv=warp(g,list(o),o)
    REPLAY[0]=False
    def dist(kinds):
        o=np.full(len(g.uv),9.)
        for (P,K),mask in((F,g.side>0),(B,g.side<0)):
            q=np.array([P[i] for i in range(len(P)) if K[i] in kinds]);dd,_=cKDTree(q).query(g.uv);dd2=dd
            o=np.where(mask|g.seam,np.minimum(o,dd2),o)
        return o
    g.dn=dist(['neck']);g.dc=dist(['cuff']);g.dh=g.uv[:,1]-hem
    pts=np.array([F[0][i] for i in range(len(F[0])) if F[1][i]=='seam']);dS,_=cKDTree(pts).query(g.uv);g.ds=dS
    sh=np.array([p for p in pts if p[1]>U[1]+.0 and abs(p[0])<abs(C1[0])+.01])
    k=np.clip(dS/.13,0,1);zc=A[2]*.7;g.x0=np.c_[g.uv,zc+g.side*np.where(g.seam,0,1)*.19*np.sqrt(1-(1-k)**2)]
    g.F=F;g.B=B;g.hem=hem;g.N=N;g.kind='tee';g.meta=dict(chest=W*200,length=ln*100);return g
def trousers(b):
    m=b.sex=='male';h=.0145;H=b.head['upperleg01.L'];Kn=b.head['lowerleg01.L'];Fo=b.head['foot.L']
    wy=H[1]+(.10 if m else .11);ww=.182 if m else .160;hx=H[0]+(.140 if m else .148);cr=H[1]-(.120 if m else .132)
    lw=.114 if m else .124;bot=.030
    d=(Fo-Kn)[:2];ax=lambda y:Fo[0]+(y-Fo[1])/(d[1])*d[0]
    out=bez([ww,wy],[ww+.02,wy-.08],[hx,H[1]+.03],[hx,H[1]-.03],14)
    out=np.r_[out,bez([hx,H[1]-.03],[hx+.006,Kn[1]+.2],[ax(Kn[1])+lw+.004,Kn[1]+.1],[ax(bot)+lw,bot],30)[1:]]
    inn=bez([ax(bot)-lw,bot],[ax(Kn[1])-lw+.004,Kn[1]],[.022,Kn[1]+.25],[.0,cr],30)
    P=np.r_[resample(np.array([[0,wy],[ww,wy]]),h)[:-1],resample(out,h)[:-1],resample(np.array([out[-1],inn[0]]),h)[:-1],resample(inn,h)]
    n1=len(resample(np.array([[0,wy],[ww,wy]]),h))-1
    P=np.r_[P,P[1:-1][::-1]*[-1,1]];K=[]
    for p in P:K.append('waist' if abs(p[1]-wy)<1e-6 else 'cuff' if abs(p[1]-bot)<1e-6 else 'seam')
    fr=panel(P,h);g=Garment();nF=len(P)
    # share only seam vertices
    A,Tt=fr;mp=np.zeros(len(A),int);n=len(A);ex=[]
    lo=min(out[-1][0],inn[0][0]);hi=max(out[-1][0],inn[0][0])
    for i in range(len(A)):
        op=i<nF and ((K[i]=='waist' and abs(A[i,0])<ww-1e-6) or (K[i]=='cuff' and lo+1e-6<abs(A[i,0])<hi-1e-6))
        if i<nF and not op:mp[i]=i
        else:mp[i]=n;n+=1;ex.append(i)
    g.uv=np.r_[A,A[ex]];g.tri=np.r_[Tt,mp[Tt][:,::-1]];g.side=np.r_[np.ones(len(A)),-np.ones(len(ex))]
    g.seam=np.zeros(n,bool);g.seam[[j for i,j in enumerate(mp) if j<len(A)]]=True
    q=np.array([p for p,k in zip(P,K) if k=='seam']);dS,_=cKDTree(q).query(g.uv);g.ds=dS
    k=np.clip(dS/.10,0,1);g.x0=np.c_[g.uv,.01+g.side*np.where(g.seam,0,1)*.15*np.sqrt(1-(1-k)**2)]
    g.pin=np.where(np.abs(g.uv[:,1]-wy)<.004)[0];g.dc=g.uv[:,1]-bot;g.wy=wy;g.kind='tr';return g
def cons(g,ks,kb,short=None,hem=None):
    t=g.tri;E={}
    for a,b_,c in t:
        for i,j,k in((a,b_,c),(b_,c,a),(c,a,b_)):E.setdefault((min(i,j),max(i,j)),[]).append(k)
    e=[];L=[];C=[]
    for (i,j),o in E.items():
        l=np.linalg.norm(g.uv[i]-g.uv[j]);e.append((i,j));L.append(l*(short(i,j) if short else 1));C.append(ks)
        if len(o)==2:
            # flat rest distance of the opposite vertices, unfolded about the edge
            p,q=g.uv[i],g.uv[j];u=(q-p)/l;w=[]
            for k in o:r=g.uv[k]-p;w.append((r@u,abs(r[0]*u[1]-r[1]*u[0])))
            e.append(tuple(o));L.append(np.hypot(w[0][0]-w[1][0],w[0][1]+w[1][1]));C.append(kb*(hem(o[0],o[1]) if hem else 1))
    e=np.array(e);L=np.array(L);C=np.array(C);r=np.random.default_rng(1).permutation(len(e));return e[r],L[r],C[r]
def barrel(P,y0,y1,infl,ny=22,na=56):
    '''smooth convex hip form around posed vertices P (n,3): what a hem actually hangs over'''
    a=np.linspace(0,2*np.pi,na,endpoint=False);D=np.c_[np.sin(a),np.cos(a)];sup=[];cen=[]
    ys=np.linspace(y1,y0,ny)
    for y in ys:
        q=P[np.abs(P[:,1]-y)<.028][:,[0,2]];c=(q.max(0)+q.min(0))/2;sup.append(((q-c)@D.T).max(0));cen.append(c)
    sup=np.array(sup);cen=np.array(cen)
    for _ in range(3):sup[1:-1]=(sup[:-2]+2*sup[1:-1]+sup[2:])/4;cen[1:-1]=(cen[:-2]+2*cen[1:-1]+cen[2:])/4
    d=a[1];ds=(np.roll(sup,-1,1)-np.roll(sup,1,1))/(2*d);T_=np.c_[np.cos(a),-np.sin(a)]
    X=cen[:,None]+(sup+infl)[...,None]*D+ds[...,None]*T_
    V=np.dstack([X[...,0],np.repeat(ys[:,None],na,1),X[...,1]]).reshape(-1,3);return V
def barrel_tri(ny=22,na=56):
    t=[]
    for i in range(ny-1):
        for j in range(na):a,b=i*na+j,i*na+(j+1)%na;t+=[(a,a+na,b),(b,a+na,b+na)]
    return np.array(t)
def boundary(tri):
    E={}
    for t in tri:
        for i in range(3):E[(t[i],t[(i+1)%3])]=1
    return [(a,b) for a,b in E if (b,a) not in E]
def timeline(cycles=4):
    """list of (phase,arm,gait) for each simulated frame"""
    fr=[(0,0,0)]*22
    for i in range(60):s=(i+1)/60;s=s*s*(3-2*s);fr.append((0,s,0))
    n=FPC*cycles
    for i in range(n+1):g=min(1,i/70);g=g*g*(3-2*g);fr.append(((i/FPC)%1,1,g))
    return fr
def run(name,g,colV,colT,thk_b,pinf,e,L,C,thk,mu,damp,S=14,selfr=0.):
    K=len(colV);R0=K-FPC
    f=open(name+'.in','wb');np.array([len(g.x0),len(e),colV.shape[1],K,len(colT),R0,S,0 if pinf is None else len(g.pin)],np.int32).tofile(f)
    np.array([T/FPC,thk,mu,damp,selfr,0,0,0],np.float32).tofile(f)
    g.x0.astype(np.float32).tofile(f);e.astype(np.int32).tofile(f);L.astype(np.float32).tofile(f);C.astype(np.float32).tofile(f);colT.astype(np.int32).tofile(f)
    thk_b.astype(np.float32).tofile(f);colV.astype(np.float32).tofile(f)
    if pinf is not None:g.pin.astype(np.int32).tofile(f);pinf.astype(np.float32).tofile(f)
    f.close();subprocess.check_call(['./sim',name+'.in',name+'.out']);import os;os.remove(name+'.in')
    X=np.fromfile(name+'.out',np.float32).reshape(-1,len(g.x0),3);assert np.isfinite(X).all();return X
def loop(X):
    """64 or 65 recorded frames -> closed 64-frame loop"""
    X=X[-FPC-0:];d=X[-1]-X[0] if len(X)>FPC else 0
    return X
