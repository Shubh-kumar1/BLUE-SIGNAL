"""From repository root, run python docs/handbook.py with reportlab and pypdf."""
from pathlib import Path
import re
from xml.sax.saxutils import escape
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from pypdf import PdfReader

raw = Path('BLUESIGNAL_MASTER_CONTEXT.md').read_text(encoding='utf8')
sections = raw.split('\n## ')[1:]
chapters = dict(s.strip().split('\n',1) for s in sections)
out = 'docs/BlueSignal-Handbook.pdf'
c = Canvas(out, pagesize=(595,842))
c.setTitle('BlueSignal | Engineering handbook')
navy, teal = '#0A2D46', '#006E69'
page = 0
def block(s, size=12, bold=False, color=navy):
    global y
    p = Paragraph(s,ParagraphStyle('body',fontName='Helvetica-Bold' if bold else 'Helvetica',
        fontSize=size,leading=size*1.37,textColor=color))
    _, h = p.wrap(495,800)
    y -= h
    assert y>54,(page,y,s[:40])
    p.drawOn(c,50,y)
    y -= 12

def start(label):
    global y,page
    if page:
        c.showPage()
    page += 1
    c.bookmarkPage(str(page))
    c.addOutlineEntry(label,str(page))
    c.setFillColor(navy)
    c.rect(0,766,595,76,fill=1,stroke=0)
    c.setFillColor('#60E5CC')
    c.setFont('Helvetica-Bold',13)
    c.drawString(50,797,'BlueSignal   /   Engineering handbook')
    c.setFillColor('#FFFFFF')
    c.setFont('Helvetica',10)
    c.drawRightString(545,797,'APPLICATION   9b3b524')
    c.setFillColor(teal)
    c.drawString(50,30,'github.com/Shubh-kumar1/BLUE-SIGNAL')
    c.linkURL('https://github.com/Shubh-kumar1/BLUE-SIGNAL',(50,25,300,45))
    c.drawRightString(545,30,f'{page:02}')
    y=736
    block(escape(label),24,True)

def body(s,size=12):
    for para in s.strip().split('\n\n'):
        if para.startswith('[Milestone'):
            links=re.findall(r'\[([^\]]+)\]\(([^)]+)\)',para)
            block(' &nbsp; / &nbsp; '.join(f'<a href="{u}">{t}</a>' for t,u in links),10,True,teal)
        else:
            block(escape(para),size)

start('Flood reporting and intelligence')
body(chapters['Project context'])
block('Reading guide',16,True,teal)
body('02–04   Origins, architecture and storage<br/>05–11   Phases 1–13 and evidence<br/>12–14   Setup, study path and open work<br/>15–18   Interview practice<br/>19   New chat handover'.replace('<br/>','\n\n'),11)
for h in list(chapters)[1:4]:
    start(h)
    body(chapters[h],12 if h == "Limitations and next work" else 13)
phases=[k for k in chapters if k.startswith('Phase ')]
for i,h in enumerate(phases):
    if i%2==0:
        start('Development history')
    block(escape(h),16,True,teal)
    body(chapters[h],11.5)
for h in ['Run and maintain','Learning path','Limitations and next work']:
    start(h)
    body(chapters[h],12 if h == "Limitations and next work" else 13)
for i,entry in enumerate(chapters['Interview guide'].strip().split('### ')[1:]):
    if i%4==0:
        start('Interview practice')
    q,a=entry.strip().split('\n\n')
    block(escape(q),14,True,teal)
    body(a)
start('New chat handover')
block('Attach BLUESIGNAL_MASTER_CONTEXT.md and replace the task placeholder. Share only sanitized files.',13,True,teal)
body(chapters['New chat prompt'],13)
c.save()
pages=PdfReader(out).pages
assert len(pages)==19 and all(len(p.extract_text())>250 for p in pages)
assert sum(len(p.get('/Annots',[])) for p in pages)>=58
print(len(pages),'pages verified')
