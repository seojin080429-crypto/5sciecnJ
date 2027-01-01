import glob,os,re,json,unicodedata,hashlib
O='/tmp/split8/'
f=[f for f in glob.glob(os.path.expanduser('~/Downloads/*.html')) if '전과목_통합본_수정_12-30_8차' in unicodedata.normalize('NFC',f)][0]
b=open(f,'rb').read(); assert hashlib.sha256(b).hexdigest()=='acaf6b8efde50c4e638cea33e8a65342627f84f649177a9b919ef58bb347acaa'
s=b.decode(); J=json.JSONDecoder()
im=s.index('var IMG=')+8; IMG,e=J.raw_decode(s[im:]); a1=im+e
ik=s.index('var DK=',a1)+7; DK,e=J.raw_decode(s[ik:]); a2=ik+e
io=s.index('var OTH=',a2)+8; OTH,e=J.raw_decode(s[io:]); a3=io+e
PRE,MID,MID2,POST=s[:im],s[a1:ik],s[a2:io],s[a3:]
def rep(t,x,y):
    assert t.count(x)==1,(x[:60],t.count(x)); return t.replace(x,y)
NM={"is1":"통합과학1","chem":"화학","earth":"지구과학","energy":"물질과 에너지","react":"화학 반응의 세계"}
def js(o): return json.dumps(o,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
man=[]
for d in DK:
    txt=d['h']+d['css']; keys=set(re.findall(r'@@(\w+)@@',txt))
    miss=[k for k in keys if k not in IMG]
    use={k:v for k,v in IMG.items() if k in keys or k in('r_'+d['s'],'o_'+d['s'])}
    code=f"{NM[d['s']]} {d['c']}"
    p=rep(POST,'var ORD=["is1", "chem", "earth", "energy", "react"]',f'var ORD=["{d["s"]}"]')
    p=rep(p,"nm='2027_윈터_수업PPT_전과목_통합본_수정.html'","nm="+js(f"Zero. {code.replace('통합과학1','통합과학')}_수정.html"))
    i=p.index("h+='<button data-ot=\"1\""); j=p.index("</button></div><p class=\"hint\">",i)
    p=p[:i]+"h+='"+p[j+len('</button>'):]            # OT 단추: 강의 하나짜리에는 OT를 넣지 않아요
    pre=rep(PRE,'<title>오준석T 2027 윈터 수업 PPT</title>',f'<title>{code}. {d["t"]}</title>')
    out=(pre+js(use)+MID+js([d])+MID2+'""'+p).encode()
    n=f"{d['s']}_{d['c']}"; open(O+f'html/{n}.html','wb').write(out)
    man.append(dict(n=n,code=code,s=d['s'],c=d['c'],slides=d['n'],html_bytes=len(out),html_sha256=hashlib.sha256(out).hexdigest(),missing=miss,imgs=len(use)))
json.dump(man,open(O+'man.json','w'),ensure_ascii=False,indent=0)
print(len(man),sum(m['html_bytes'] for m in man),max(m['html_bytes'] for m in man),[m['code'] for m in man if m['missing']])
