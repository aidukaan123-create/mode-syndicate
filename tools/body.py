import json,numpy as np,re
D='/root/w/mh/makehuman/data/'
import os
if not os.path.exists(D): D=os.path.expanduser('~')+'/w/mh/makehuman/data/'
def load_obj():
    V=[];G={};g=None
    for l in open(D+'3dobjs/base.obj'):
        if l.startswith('v '):V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '):g=l.split()[1]
        elif l.startswith('f '):G.setdefault(g,[]).append([int(t.split('/')[0])-1 for t in l.split()[1:]])
    return np.array(V),G
def target(V,name,w):
    for l in open(D+'targets/'+name):
        if l[0]=='#' or not l.strip():continue
        a=l.split();V[int(a[0])]+=w*np.array([float(a[1]),float(a[2]),float(a[3])])
def tris(fs):
    o=[]
    for f in fs:
        o.append(f[:3]); 
        if len(f)==4:o.append([f[0],f[2],f[3]])
    return np.array(o)
def Rx(a):c,s=np.cos(a),np.sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def Ry(a):c,s=np.cos(a),np.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a):c,s=np.cos(a),np.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def Rax(k,a):
    k=k/np.linalg.norm(k);K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]])
    return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
rad=np.radians
def cyc(tab):
    p=np.array([t[0] for t in tab])/100.;v=np.array([t[1] for t in tab],float)
    # periodic smooth via fourier fit
    x=np.linspace(0,1,200,endpoint=False);y=np.interp(x,p,v)
    c=np.fft.rfft(y);c[7:]=0
    n=len(x)
    return lambda t:(c[0].real+2*sum((c[k]*np.exp(2j*np.pi*k*t)).real for k in range(1,7)))/n
HIP=cyc([(0,27),(10,25),(20,16),(30,6),(40,-4),(50,-10),(55,-10),(62,-3),(70,12),(80,25),(87,29),(95,28),(100,27)])
KNEE=cyc([(0,4),(8,12),(15,16),(25,11),(40,4),(48,6),(55,18),(62,36),(70,54),(74,56),(82,42),(90,16),(96,3),(100,4)])
ANK=cyc([(0,0),(6,-6),(15,2),(30,7),(45,11),(52,4),(60,-14),(64,-17),(72,-6),(80,1),(90,2),(100,0)])
class Body:
    def __init__(s,sex):
        s.sex=sex;V,G=load_obj();s.G=G
        for r in('caucasian','asian','african'):target(V,f'macrodetails/{r}-{sex}-young.target',1/3)
        if sex=='male':mix=[('maxmuscle','averageweight',.38),('averagemuscle','averageweight',.32),('averagemuscle','minweight',.3)];h=.42
        else:mix=[('averagemuscle','averageweight',.45),('averagemuscle','minweight',.55)];h=.40
        for m,w,k in mix:
            target(V,f'macrodetails/universal-{sex}-young-{m}-{w}.target',k)
            target(V,f'macrodetails/height/{sex}-young-{m}-{w}-maxheight.target',k*h)
            target(V,f'macrodetails/proportions/{sex}-young-{m}-{w}-idealproportions.target',k*.85)
        V*=.1
        V*=(1.87/2.034 if sex=='male' else 1.77/1.886)
        bt=tris(G['body']);s.tri=bt
        used=np.unique(bt)
        V[:,1]-=V[used,1].min()
        s.used=used
        # soften the chest that sits under cloth
        nb=[set() for _ in V]
        for t in bt:
            for i in range(3):nb[t[i]]|={t[(i+1)%3],t[(i+2)%3]}
        top=V[used,1].max();ch=[i for i in used if .70*top<V[i,1]<.80*top and V[i,2]>.02 and abs(V[i,0])<.19]
        for _ in range(14):
            N={i:V[list(nb[i])].mean(0) for i in ch}
            for i in ch:V[i]=.4*V[i]+.6*N[i]
        s.V=V
        sk=json.load(open(D+'rigs/default.mhskel'));s.bones=sk['bones']
        J=sk['joints'];s.head={n:V[J[b['head']]].mean(0) for n,b in s.bones.items()}
        s.order=[]
        def add(n):
            if n in s.order:return
            p=s.bones[n]['parent']
            if p:add(p)
            s.order.append(n)
        for n in s.bones:add(n)
        W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
        s.W=np.zeros((len(V),len(s.order)),np.float32)
        for i,n in enumerate(s.order):
            for v,w in W.get(n,[]):s.W[v,i]=w
        t=s.W.sum(1);s.W[t>0]/=t[t>0][:,None];s.W[t==0,0]=1
    def fk(s,R,root=np.zeros(3)):
        M={}
        for n in s.order:
            r=R.get(n,np.eye(3));h=s.head[n];L=np.eye(4);L[:3,:3]=r;L[:3,3]=h-r@h
            p=s.bones[n]['parent'];M[n]=(M[p]@L) if p else L
            if not p:M[n][:3,3]+=root
        return M
    def pose(s,t,arm=1.,gait=1.):
        """t: gait phase 0..1 (left heel strike at 0); arm 0..1 lowers the arms from the A-pose; gait 0..1 amplitude"""
        R={};f=s.sex=='female';a=2*np.pi*t;g=gait
        yaw=rad(7 if f else 5)*np.cos(a)*g           # left side forward at left strike -> -y rot
        lst=rad(5.5 if f else 3)*np.sin(a)*g
        R['root']=Ry(-yaw)@Rz(lst)
        for i,(b,k) in enumerate((('spine05',.1),('spine04',.2),('spine03',.3),('spine02',.25),('spine01',.15))):
            R[b]=Ry(yaw*2.0*k)@Rz(-lst*1.25*k)
        R['spine03']=R['spine03']@Rx(rad(-1.5*arm))
        R['neck02']=Ry(-yaw*.5);R['head']=Ry(-yaw*.5)@Rz(lst*.2)
        for sd,sg,ph in(('L',1,t),('R',-1,t+.5)):
            h,k,an=HIP(ph),KNEE(ph),ANK(ph)
            h*=.92;k*=.95
            st=(7.2 if f else 5.2)*g
            # counter the pelvis motion so legs swing in the sagittal plane
            R['upperleg01.'+sd]=Rz(-lst)@Ry(yaw)@Rz(rad(-sg*st))@Rx(rad(-h*g))
            R['lowerleg01.'+sd]=Rx(rad(k*g))
            R['foot.'+sd]=Rx(rad(-(an)*g))@Rz(rad(sg*st*.6))
            sw=(15 if f else 17)*np.cos(2*np.pi*(ph+.5))*g   # arm opposite to leg
            low=35 if f else 33.5
            dn=-sg*rad(low)*arm
            R['clavicle.'+sd]=Rz(-sg*rad(3)*arm)
            Z=Rz(dn);R['upperarm01.'+sd]=Rx(rad(-(sw-2)))@Z
            ax=Z.T@np.array([1.,0,0])
            fl=rad(-31*arm+(13*(.5+.5*np.cos(2*np.pi*(ph+.5))))*g)
            R['lowerarm01.'+sd]=Rax(ax,-fl)
            # relaxed fingers: curl toward the palm
            wr=s.head['wrist.'+sd];mc=s.head['finger3-1.'+sd]-wr
            across=s.head['finger5-1.'+sd]-s.head['finger2-1.'+sd]
            for fi in range(2,6):
                for j,c in((1,16+3*(fi-2)),(2,24),(3,14)):
                    R[f'finger{fi}-{j}.{sd}']=Rax(across,sg*rad(c)*arm)
            R[f'finger1-2.{sd}']=Rax(across,sg*rad(10)*arm)
        return R
    def frame(s,t,arm=1.,gait=1.):
        M=s.fk(s.pose(t,arm,gait))
        A=np.stack([M[n] for n in s.order])
        S=np.einsum('vb,bij->vij',s.W,A)
        P=np.einsum('vij,vj->vi',S[:,:3,:3],s.V)+S[:,:3,3]
        dy=-P[s.used,1].min();P[:,1]+=dy;A[:,1,3]+=dy
        return P,A
def write_obj(fn,V,T):
    with open(fn,'w') as f:
        for v in V:f.write('v %.5f %.5f %.5f\n'%tuple(v))
        for t in T:f.write('f %d %d %d\n'%tuple(t+1))
if __name__=='__main__':
    for sx in('male','female'):
        b=Body(sx);print(sx,b.V[b.used].min(0),b.V[b.used].max(0))
        for k in('upperarm01.L','lowerarm01.L','wrist.L','neck01','neck03','head','upperleg01.L','lowerleg01.L','foot.L'):print(k,b.head[k].round(3))
        P,_=b.frame(0,0,0);write_obj(f'{sx}_rest.obj',P,b.tri)
        for i in(0,3,5,8):
            P,_=b.frame(i/16);write_obj(f'{sx}_{i}.obj',P,b.tri)
