"""Run against the private authoring tree. Publish only the resulting shells.
Private artifacts MUST be outside the git work tree, in an access-controlled location.
"""
from pathlib import Path
import sys, json, re, gzip, base64, os, subprocess
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]).resolve()
if root==out or root in out.parents:
    raise SystemExit('Choose a destination outside the site')
if any((p/'.git').exists() for p in [out,*out.parents]) and subprocess.run(['git','check-ignore','-q',str(out)+'/'],cwd=out.parent).returncode:
    raise SystemExit('Choose a private destination outside any repository')
os.umask(0o077)
out.mkdir(parents=True,exist_ok=False)
source=root/'mock-design'
payload={}
for pattern in ['company/*.html','theme-*-0[234].html','deck-?.html']:
    for p in sorted(source.glob(pattern)):
        if p.name=='index.html': continue
        rel=p.relative_to(source)
        html=p.read_text()
        if 'data-fl-private' in html: raise ValueError('Use original source: '+str(p))
        if pattern.startswith('company'):
            start=html.index('<h2 class="sec">事業概要')
            end=html.index('<p style="margin-top:34px"',start)
        elif pattern.startswith('theme'):
            start=html.index('</div>',html.index('<div class="meta">'))+6
            end=html.index('<div class="backlinks">',start)
        else:
            start=html.index('</section>',html.index('<section class="slide cover"'))+10
            end=html.index('<script>',start)
        body=html[start:end]
        if len(body)<100: raise ValueError(str(rel))
        key=str(rel.with_suffix('')).replace('/','-')
        if not re.fullmatch('[a-z0-9-]+',key) or key in payload: raise ValueError(key)
        payload[key]=base64.b64encode(gzip.compress(body.encode(),mtime=0)).decode()
        shell=html[:start]+'<div data-fl-private="'+key+'" aria-live="polite">会員限定の内容です。</div>'+html[end:]
        assert body not in shell
        for name,data in [('originals',html),('shells',shell)]:
            dest=out/name/rel
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_text(data)
(out/'PaidLibrary.gs').write_text("""// PRIVATE. Generated from trusted editorial sources. Never publish this file to GitHub.
function paidContent_(b) {
  if (!b || typeof b.id !== 'string' || typeof b.token !== 'string' || b.token.length < 64 ||
      !/^[a-z0-9-]+$/.test(b.id)) return {error:'not_authorized'};
  var row = find_('token', b.token);
  if (!row || !row.subscription || !activeSub_(row.subscription)) return {error:'not_authorized'};
  var library = """+json.dumps(payload)+""";
  if (!Object.prototype.hasOwnProperty.call(library,b.id)) return {error:'not_found'};
  var compressed = Utilities.newBlob(Utilities.base64Decode(library[b.id]), 'application/x-gzip');
  return {html:Utilities.ungzip(compressed).getDataAsString('UTF-8')};
}
""")
print('private entries',len(payload))
