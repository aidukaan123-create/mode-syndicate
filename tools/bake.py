import sys,time,pickle
from cloth import *
sx=sys.argv[1];t0=time.time();b=Body(sx)
tl=timeline(4);P=np.stack([b.frame(*t)[0] for t in tl]).astype(np.float32);print('body',time.time()-t0)
used=b.used;rm=-np.ones(len(b.V),int);rm[used]=np.arange(len(used))
face=b.V[:,1]>b.head['neck03'][1]+.04
hand=np.zeros(len(b.V),bool)
for s_ in 'LR':
    w=b.head['wrist.'+s_];hand|=(np.abs(b.V[:,0])>abs(w[0]))
def coll(mask):
    t=b.tri[mask[b.tri].all(1)];u=np.unique(t);r=-np.ones(len(b.V),int);r[u]=np.arange(len(u));return u,r[t]
# trousers
leg=(b.V[:,1]<b.head['upperleg01.L'][1]+.2)&(np.abs(b.V[:,0])<b.head['lowerarm01.L'][0]*.86)
u,t=coll(leg);g=trousers(b);foot=b.V[u][:,1]<b.head['foot.L'][1]+.03
th=np.where(foot,.012,.0)
tr=cKDTree(b.V[u]);_,nn=tr.query(g.x0[g.pin]);
nv=np.zeros((len(u),3));q=b.V[u][t];n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);[np.add.at(nv,t[:,i],n) for i in range(3)];nv/=np.linalg.norm(nv,axis=1)[:,None]
# waistband hugs the body: angular map onto the waist ring
ring=np.where(np.abs(b.V[u][:,1]-g.wy)<.018)[0];ra=np.arctan2(b.V[u][ring,0],b.V[u][ring,2]);pinf=[]
idx=[]
for i in g.pin:
    x,z=g.uv[i,0]/max(abs(g.uv[g.pin,0]).max(),1e-6),g.side[i];a=np.arctan2(x,z*np.sqrt(max(0,1-x*x)));dd=np.abs(np.angle(np.exp(1j*(ra-a))));idx.append(ring[np.argsort(dd)[:3]])
idx=np.array(idx);off=nv[idx].mean(1)*.006
pinf=P[:,u][:,idx].mean(2)+off
e,L,C=cons(g,2e-8,3e-6)
legs0=np.unique(b.tri[((b.V[:,1]<g.wy+.05)&(np.abs(b.V[:,0])<.30)&(b.V[:,1]>.35)&(b.W[:,[i for i,n in enumerate(b.order) if 'arm' in n or 'wrist' in n or 'finger' in n or 'meta' in n]].sum(1)<.05))[b.tri].all(1)])
BT=np.stack([barrel(P[i,legs0],b.head['upperleg01.L'][1]-.075,g.wy-.015,.003,10) for i in range(len(P))])
X=run('tr_'+sx,g,np.concatenate([P[:,u],BT],1),np.r_[t,barrel_tri(10)+len(u)],np.r_[th,np.zeros(BT.shape[1])],pinf,e,L,C,.004,.25,1.2,S=16)
print('trousers',X.shape,time.time()-t0);g.X=X
write_obj(f'c_{sx}_tr.obj',X[-1],g.tri)
# need trouser motion through the whole timeline for the shirt: re-run recording everything is costly, so collide with a slightly inflated body below the waist
up=(~face)&(b.V[:,1]>g.wy-.02)&(np.abs(b.V[:,0])<b.head['lowerarm01.L'][0]*1.02)
u,t=coll(up)
legs=np.unique(b.tri[((b.V[:,1]<g.wy+.12)&(np.abs(b.V[:,0])<.30)&(b.V[:,1]>.35)&(b.W[:,[i for i,n in enumerate(b.order) if 'arm' in n or 'wrist' in n or 'finger' in n or 'meta' in n]].sum(1)<.05))[b.tri].all(1)])
hipd=P[:,legs];BR=np.stack([barrel(hipd[i],b.head['upperleg01.L'][1]-.20,g.wy+.05,.012) for i in range(len(P))])
CV=np.concatenate([P[:,u],BR],1);t=np.r_[t,barrel_tri()+len(u)];th=np.zeros(CV.shape[1])
out=dict(tr=g);base=tee(b,.4);base.X=None
for nm,s in(('S',0.),('X',1.)):
    k=tee(b,s,base);short=lambda i,j:.955 if (k.dn[i]<.02 and k.dn[j]<.02) else 1.
    hemf=lambda i,j:.03 if min(k.dh[i],k.dh[j],k.dc[i],k.dc[j])<.03 else 1.
    e,L,C=cons(k,3e-8,1.0e-6,short,hemf)
    X=run('te_'+sx+nm,k,CV,t,th,None,e,L,C,.0045,.5,1.0,S=16,selfr=.0065)
    k.X=X;out['tee'+nm]=k;print(nm,X.shape,len(k.tri),k.meta,time.time()-t0)
    write_obj(f'c_{sx}_{nm}.obj',X[-1],k.tri)
    print('loop err',np.abs(X[-1]-X[0]).max() if len(X)>FPC-1 else 0)
write_obj(f'c_{sx}_b.obj',P[-1],b.tri)
pickle.dump(out,open(f'sim_{sx}.pkl','wb'))
