#!/usr/bin/env python3
"""แปลงไฟล์ PDF "แผนการดำเนินงาน" (แบบ ผด.02 / ผด.02/1) เป็นไฟล์ JSON สำหรับระบบค้นหา

ใช้งาน:  python tools/pdf_to_json.py แผนการดำเนินงาน_2571.pdf -o data/2571.json
ต้องติดตั้ง: pip install pdfplumber
หมายเหตุ: ออกแบบตามรูปแบบเอกสารของ อบต.ตาคลี ปี 2570 หากรูปแบบตารางเปลี่ยน
ให้ตรวจยอด "รวม" ที่สคริปต์พิมพ์ออกมาเทียบกับเอกสารทุกครั้ง
"""
import argparse, hashlib, json, re, sys
import pdfplumber
PUA={0xF700:'',0xF701:'\u0e34',0xF702:'\u0e35',0xF703:'\u0e36',0xF704:'\u0e37',
0xF705:'\u0e48',0xF706:'\u0e49',0xF707:'\u0e4a',0xF708:'\u0e4b',0xF709:'\u0e4c',
0xF70A:'\u0e48',0xF70B:'\u0e49',0xF70C:'\u0e4a',0xF70D:'\u0e4b',0xF70E:'\u0e4c',
0xF70F:'\u0e0d',0xF710:'\u0e31',0xF711:'\u0e4d',0xF712:'\u0e47',
0xF713:'\u0e48',0xF714:'\u0e49',0xF715:'\u0e4a',0xF716:'\u0e4b',0xF717:'\u0e4c',
0xF718:'\u0e38',0xF719:'\u0e39',0xF71A:'\u0e3a'}
def fix(s):
    s=''.join(PUA.get(ord(c),c) if 0xF700<=ord(c)<=0xF71F else c for c in s)
    s=s.replace('\u0e4d\u0e32','\u0e33')
    return s

def chars_text(cs, size_gap=0):
    out=[]; prev=None; line_top=None
    for c in cs:
        t=c['text']
        if line_top is None: line_top=c['top']
        elif abs(c['top']-line_top)>3 or (prev is not None and c['x0']<prev['x0']-6):
            out.append('\n'); line_top=c['top']
        out.append(t); prev=c
    s=fix(''.join(out))
    s=re.sub(r'[ \t]+(?=[\u0e31\u0e33-\u0e3a\u0e47-\u0e4e])','',s)
    return s
def page_lines(pg,chars=None):
    runs=[]; cur=[]; 
    for c in (pg.chars if chars is None else chars):
        if cur and (abs(c['top']-cur[-1]['top'])>3 or c['x0']<cur[-1]['x0']-6): runs.append(cur); cur=[]
        cur.append(c)
    if cur: runs.append(cur)
    lines={}
    for r in runs:
        key=round(r[0]['top']/4)
        lines.setdefault(key,[]).append(r)
    res=[]
    for k in sorted(lines):
        rs=sorted(lines[k],key=lambda r:r[0]['x0'])
        res.append(' '.join(chars_text(r).replace('\n',' ') for r in rs))
    return res

def tidy(s):
    s=re.sub(r'(?<=[\u0e00-\u0e7f])[ \t]+\n[ \t]*(?=[\u0e00-\u0e7f])',' ',s)
    s=re.sub(r'(?<=[\u0e00-\u0e7f])\n[ \t]*(?=[\u0e00-\u0e7f])','',s)
    return re.sub(r'\s+',' ',s).strip()
def cell_text(chars,bbox):
    if not bbox: return ''
    x0,t,x1,b=bbox
    cs=[c for c in chars if x0-0.5<=(c['x0']+c['x1'])/2<=x1+0.5 and t-0.5<=(c['top']+c['bottom'])/2<=b+0.5]
    return tidy(chars_text(cs))
def ctx_update(lines,ctx):
    c=dict(ctx)
    head=[]
    for l in lines:
        if l.startswith('ลำดับ'): break
        head.append(l)
    h=' '.join(head)
    if 'ผด.01' in lines[0] or 'ส่วนที่' in lines[0]: pass
    if re.search(r'สำหรับโครงการที่เกินศักยภาพ',h): c['sec']='เกินศักยภาพ'
    elif re.search(r'เงินอุดหนุนเฉพาะกิจ',h): c['sec']='อุดหนุนเฉพาะกิจ'
    elif re.search(r'กรณีกันเงิน',h): c['sec']='กันเงิน'
    m=re.search(r'ยุทธศาสตร์ที่\s*(\d+)\s+(.*?)\s+(?=\d+\.\d+\s*กลยุทธ์)',h)
    if m: c['sn']=int(m.group(1)); c['sname']=m.group(2).strip()
    m=re.search(r'\d+\.\d+\s*กลยุทธ์\s*:\s*(.*?)\s*(?=\(\d+\)\s*แผนงาน|$)',h)
    if m: c['tactic']=m.group(1).strip()
    m=re.search(r'\(\d+\)\s*(แผนงาน.*)$',h)
    if m: c['plan']=m.group(1).strip()
    m=re.search(r'ประเภทครุภัณฑ์\s*:\s*(.*?)\s*(?=\d+\.\d+\s*กลยุทธ์)',h)
    if m: c['etype']=m.group(1).strip()
    return c
def parse_pdf(path):
    items=[]; subtotals=[]; ctx={'sec':'main'}
    with pdfplumber.open(path) as p:
        for i,pg in enumerate(p.pages):
            pno=i+1
            if pg.width<pg.height: continue  # หน้าคำนำ/สารบัญ (แนวตั้ง) ไม่มีตารางโครงการ
            lines=page_lines(pg)
            if not lines: continue
            if (lines[0].startswith('แผนการดำเนินงาน') and 'ผด.' not in lines[0]):
                ctx=ctx_update(lines,ctx); continue
            t1=' '.join(lines[:3])
            if 'ผด.01' in lines[0] and 'แบบ' in lines[0] or 'บัญชีสรุป' in t1: 
                ctx=ctx_update(lines,ctx); continue
            kind='equip' if 'ครุภัณฑ์' in t1 else 'project'
            if kind=='project': ctx.pop('etype',None)
            ctx_prev=dict(ctx)
            ctx=ctx_update(lines,ctx)
            tbs=pg.find_tables()
            if not tbs: continue
            tables=sorted([t for t in tbs if (t.bbox[2]-t.bbox[0])>400],key=lambda t:t.bbox[1])
            if not tables: continue
            prev_bot=0
            for ti,tb in enumerate(tables):
                if len(tables)>1:
                    band=[c for c in pg.chars if prev_bot-2<=c["top"]<tb.bbox[1]]
                    ctx=ctx_update(page_lines(pg,band) or [""],ctx_prev if ti==0 else ctx)
                prev_bot=tb.bbox[3]
                rows=tb.rows
                texts=[]
                chars=[c for c in pg.chars if c['top']<pg.height-32]
                first=None; mrow=None
                for ri,r in enumerate(rows):
                    cells=r.cells
                    t0=cell_text(chars,cells[0]) if cells and cells[0] else ''
                    if mrow is None and any(c and 'ต.ค.' in cell_text(chars,c) for c in cells[6:8]): mrow=ri
                    if first is None and (re.match(r'^\d+$',t0) or t0=='รวม'): first=ri
                if first is None: continue
                mx=[(c[0],c[2]) for c in rows[mrow].cells[6:18] if c] if mrow is not None else []
                if len(mx)<12: mx=last_mx
                last_mx=mx
                # bars
                segs=[(r['x0'],r['x1'],(r['top']+r['bottom'])/2) for r in pg.rects if r['bottom']-r['top']<2.5 and r['x1']-r['x0']>6]
                segs+=[(l['x0'],l['x1'],(l['top']+l['bottom'])/2) for l in pg.lines if abs(l['top']-l['bottom'])<3 and l['x1']-l['x0']>6]
                def split_row(cells,top,bot):
                    """return list of (top,bot) sub-ranges, one per project number found in column 0"""
                    if not cells[0]: return [(top,bot)]
                    x0,_,x1,_=cells[0]
                    cs=[c for c in chars if x0-0.5<=(c['x0']+c['x1'])/2<=x1+0.5 and top-0.5<=c['top']<=bot]
                    lines={}
                    for c in cs: lines.setdefault(round(c['top']/3),[]).append(c)
                    starts=[]
                    for k in sorted(lines):
                        tx=''.join(c['text'] for c in lines[k]).strip()
                        if re.match(r'^\d{1,3}$',tx): starts.append(min(c['top'] for c in lines[k]))
                    if len(starts)<=1: return [(top,bot)]
                    rngs=[]
                    for j,st in enumerate(starts):
                        a=top if j==0 else st-2
                        b=bot if j==len(starts)-1 else starts[j+1]-2
                        rngs.append((a,b))
                    return rngs
                def sub_text(cell,a,b):
                    if not cell: return ''
                    x0,_,x1,_=cell
                    cs=[c for c in chars if x0-0.5<=(c['x0']+c['x1'])/2<=x1+0.5 and a-0.5<=(c['top']+c['bottom'])/2<=b+0.5]
                    return tidy(chars_text(cs))
                for ri in range(first,len(rows)):
                    cells=rows[ri].cells
                    if len(cells)<7: continue
                    top,bot=rows[ri].bbox[1],rows[ri].bbox[3]
                    t0all=cell_text(chars,cells[0]) if cells[0] else ''
                    if t0all=='รวม':
                        b=re.sub(r'[^\d]','',cell_text(chars,cells[3]) if cells[3] else '')
                        subtotals.append((pno,int(b) if b else 0)); continue
                    for (a,bt) in split_row(cells,top,bot):
                        t0=sub_text(cells[0],a,bt); name=sub_text(cells[1],a,bt)
                        if not name or not re.match(r'^\d+$',t0): continue
                        b=re.sub(r'[^\d]','',sub_text(cells[3],a,bt))
                        months=set()
                        for x0,x1,y in segs:
                            if a+3<y<bt-3 and x0>=mx[0][0]-4 and x1<=mx[-1][1]+4:
                                for mi,(aa,bb) in enumerate(mx):
                                    if min(x1,bb)-max(x0,aa)>(bb-aa)*0.35: months.add(mi)
                        st=sub_text(cells[18],a,bt) if len(cells)>18 and cells[18] else ''
                        items.append(dict(page=pno,no=t0,kind=kind,sec=ctx.get('sec'),name=name,detail=sub_text(cells[2],a,bt),budget=int(b) if b else 0,
                            place=sub_text(cells[4],a,bt),dept=sub_text(cells[5],a,bt),sn=ctx.get('sn'),sname=ctx.get('sname'),tactic=ctx.get('tactic'),
                            plan=ctx.get('plan'),etype=ctx.get('etype') if kind=='equip' else None,months=sorted(months),status=st))
    return items,subtotals


MF=['ตุลาคม','พฤศจิกายน','ธันวาคม','มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน']
DEPT=[('ไฟฟ้า','การไฟฟ้าส่วนภูมิภาค'),('อบจ','อบจ.นครสวรรค์'),('ป้องกัน','งานป้องกันฯ'),('เกษตร','งานส่งเสริมการเกษตร'),
      ('สวัสดิการ','งานส่งเสริมสวัสดิการสังคม'),('สาธารณสุข','งานบริหารงานสาธารณสุข'),('สาธาณสุข','งานบริหารงานสาธารณสุข'),
      ('ช่าง','กองช่าง'),('การศึกษา','กองการศึกษา'),('คลัง','กองคลัง'),('เจ้าหน้าที่','กองการเจ้าหน้าที่'),('สำนักปลัด','สำนักปลัด')]
SEC_LABEL={'กันเงิน':'กันเงินไว้แล้ว (งบปีก่อน)','เกินศักยภาพ':'เกินศักยภาพ อบต.','อุดหนุนเฉพาะกิจ':'เงินอุดหนุนเฉพาะกิจ'}

def dept_group(s):
    for k,v in DEPT:
        if k in s: return v
    return 'อื่น ๆ / ไม่ระบุ'

def build(raw,year,equip_strategy=6):
    out=[]; seen={}
    for o in raw:
        st=re.sub(r'\s*เดือน',' เดือน',o['status']).strip()
        st=re.sub(r'^\s*ดำเนินการ','',st).strip()
        m=list(o['months'])
        if not m:  # อ่านแถบช่วงเวลาไม่ได้ ใช้เดือนที่ระบุว่าแล้วเสร็จแทน
            m=list(range(12)) if 'ตลอด' in st else sorted({i for i,n in enumerate(MF) if n in st})
        main=o['sec']=='main'
        ty='c' if o['sec']=='กันเงิน' else ('x' if not main else ('e' if o['kind']=='equip' else 'p'))
        h=hashlib.sha1('|'.join([ty,o['name'],str(o['budget']),o['place'],o['dept']]).encode()).hexdigest()[:8]
        seen[h]=seen.get(h,0)+1
        iid=f"{year}-{h}"+(f"-{seen[h]}" if seen[h]>1 else '')
        out.append(dict(id=iid,p=o['page'],no=o['no'],k='e' if o['kind']=='equip' else 'p',ty=ty,sl=SEC_LABEL.get(o['sec'],''),
            n=o['name'],d=o['detail'],b=o['budget'],pl=o['place'],dp=o['dept'],dg=dept_group(o['dept']),
            s=equip_strategy if o['kind']=='equip' else o['sn'],sn=o['sname'] or '',t=o['tactic'] or '',
            pn=re.sub(r'\s*พ\.ศ\.\d{4}.*$','',o['plan'] or '').strip(),et=o['etype'] or '',m=m,st=st))
    for o in out:  # หน่วยงานที่อ่านไม่ได้ ให้ใช้ตามโครงการลักษณะเดียวกัน
        if o['dg']=='อื่น ๆ / ไม่ระบุ':
            peers=[x['dg'] for x in out if x['pn']==o['pn'] and x['n'][:25]==o['n'][:25] and x['dg']!=o['dg']]
            if peers: o['dg']=max(set(peers),key=peers.count)
    return out

def main():
    ap=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('pdf'); ap.add_argument('-o','--out',required=True)
    ap.add_argument('--year',type=int,help='ปีงบประมาณ พ.ศ. (ถ้าไม่ระบุจะอ่านจากเอกสาร)')
    ap.add_argument('--equip-strategy',type=int,default=6,help='ยุทธศาสตร์ที่ใช้จัดกลุ่มครุภัณฑ์ (ค่าเริ่มต้น 6)')
    a=ap.parse_args()
    year=a.year
    if not year:
        with pdfplumber.open(a.pdf) as p:
            for pg in p.pages[:12]:
                m=re.search(r'ปีงบประมาณ\s*พ\.ศ\.\s*(\d{4})',' '.join(page_lines(pg)))
                if m: year=int(m.group(1)); break
    if not year: sys.exit('อ่านปีงบประมาณจากเอกสารไม่ได้ กรุณาระบุ --year')
    raw,sub=parse_pdf(a.pdf)
    items=build(raw,year,a.equip_strategy)
    json.dump(items,open(a.out,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
    from collections import Counter
    c=Counter(o['ty'] for o in items)
    print(f"ปีงบประมาณ {year}: อ่านได้ {len(items)} รายการ (โครงการ {c['p']}, ครุภัณฑ์ {c['e']}, กันเงิน {c['c']}, นอกแผน {c['x']})")
    print('งบประมาณรวมโครงการตามแผน:',f"{sum(o['b'] for o in items if o['ty']=='p'):,}",'บาท')
    print('ยอด "รวม" ที่เอกสารระบุ (หน้า, บาท):',sub)
    print('กรุณาเทียบจำนวนและงบกับ "บัญชีสรุป (ผด.01)" ในเอกสารก่อนนำไปใช้')

if __name__=='__main__': main()
