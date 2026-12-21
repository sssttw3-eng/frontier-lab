from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit,unquote
import subprocess,collections,pathlib
class Parse(HTMLParser):
 def __init__(self,f):
  super().__init__(); self.ids=set(); self.links=[]; self.feed(pathlib.Path(f).read_text())
 def handle_starttag(self,t,a):
  d=dict(a)
  if d.get('id'): self.ids.add(d['id'])
  if t=='a' and d.get('href'): self.links.append(d['href'])
files=set(subprocess.check_output(['git','ls-files']).decode().splitlines())
pages={f:Parse(f) for f in files if f.endswith('.html')}
bad=collections.defaultdict(list)
for f,p in pages.items():
 for u in p.links:
  v=urlsplit(urljoin('https://sssttw3-eng.github.io/frontier-lab/'+f,u))
  if v.hostname!='sssttw3-eng.github.io' or u=='#': continue
  dest=unquote(v.path.removeprefix('/frontier-lab/'))
  if not dest or dest.endswith('/'): dest+='index.html'
  if dest not in files or (v.fragment and dest in pages and unquote(v.fragment) not in pages[dest].ids):bad[u].append(f)
print(len(pages),sum(len(p.links) for p in pages.values()),sum(map(len,bad.values())))
for u,fs in bad.items():print(len(fs),u,fs[:2])
if bad: raise SystemExit(1)
