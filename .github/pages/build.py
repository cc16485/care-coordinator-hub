#!/usr/bin/env python3
"""Publish only the approved public files of this website, and refuse anything internal.

Caring Companions, 2026-12-19 (Samantha's OK, exposure containment step 2).
GitHub Pages used to publish the WHOLE repository, so internal documents, database
scripts, tests and server code were public. This script builds the folder that is
published instead:

  1. Copies only the tracked files that match .github/pages/public-files.txt
  2. FAILS if any published file is a prohibited kind (docs, SQL, tests, server code,
     env/credential files, data exports, security reports) or contains a secret pattern
  3. FAILS if a published page loads or links to a file in this repository that is
     NOT published (so a forgotten file breaks the deploy loudly, not the site quietly)
  4. Prints the complete published file manifest (path, bytes, sha256)

To publish a new public file: add it (or its folder) to .github/pages/public-files.txt.
Usage: python3 .github/pages/build.py [out_dir]   (default _site; --check builds to a temp dir)
"""
import fnmatch, hashlib, json, os, re, shutil, subprocess, sys, base64, tempfile

ROOT = subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip()
os.chdir(ROOT)
CFG = '.github/pages/public-files.txt'

# Paths that may never be published, whatever the list says.
PROHIBITED_PATHS = [
    '*.md', '*.markdown', '*.sql', '*.py', '*.pyc', '*.ts', '*.tsx', '*.sh', '*.bash', '*.ps1',
    '*.yml', '*.yaml', '*.toml', '*.ini', '*.lock', '*.diff', '*.patch', '*.b64', '*.live',
    '*.bak', '*.orig', '*.log', '*.csv', '*.tsv', '*.xlsx', '*.xls', '*.sqlite', '*.db', '*.dump',
    '*.pem', '*.key', '*.p12', '*.pfx', '*.crt', '*.jks', '*.keystore', '*.env', '.env*', '*.env.*',
    '*.ipynb', '*.har', '*.gs', '.git*', '*.swp', '.DS_Store', '*.zip', '*.tar', '*.gz', '*.7z',
    'package.json', 'package-lock.json', 'tsconfig*.json', 'deno.json', 'deno.lock',
    '*_accept.json', '*secret*', '*credential*', '*password*', '*passwd*', '*token*.json',
    'CLAUDE*', 'AGENTS*', 'SECURITY*', '*SECURITY*', '*security-audit*', '*exposure-audit*', '*audit-20*', '*-findings*',
    '*_test.*', '*_test_*', '*.test.*', 'test_*', 'test-*', '*-test.*', '*_tests.*', '*fixture*', '*mock-data*', '*stub*', '*.spec.*',
]
PROHIBITED_DIRS = ['tests', 'test', 'test_stubs', '__tests__', 'supabase', 'sql', 'node_modules',
                   '.wrangler', '.github', '.git', '.claude', 'retired', 'fixtures', 'migrations',
                   'backups', 'exports', 'internal']

# Content that must never be published.
SECRET_PATTERNS = [
    (r'-----BEGIN [A-Z ]*PRIVATE KEY-----', 'private key'),
    (r'\bAKIA[0-9A-Z]{16}\b', 'AWS access key'),
    (r'\b(?:sk|rk)_live_[0-9A-Za-z]{10,}', 'Stripe live secret key'),
    (r'\bghp_[0-9A-Za-z]{30,}|\bgithub_pat_[0-9A-Za-z_]{30,}', 'GitHub token'),
    (r'\bxox[abpr]-[0-9A-Za-z-]{10,}', 'Slack token'),
    (r'\bAIza[0-9A-Za-z_-]{35}\b', None),  # Google browser keys are public by design; reported only
    (r'\bsb_secret_[0-9A-Za-z_-]{10,}', 'Supabase secret key'),
    (r'SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["\']ey', 'Supabase service role key'),
    (r'\bpk_[0-9a-f]{32}\b', None),
]
SSN = re.compile(r'(?<![\d-])(\d{3})-(\d{2})-(\d{4})(?![\d-])')
SSN_TEST_OK = {'123-45-6789', '529-12-3456', '000-00-0000', '111-11-1111', '999-99-9999'}
JWT = re.compile(r'eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}')
TEXT_EXT = {'.html', '.htm', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt', '.xml', '.vtt', '.srt'}
WEB_EXT = r'(?:html?|js|mjs|css|json|webmanifest|svg|png|jpe?g|gif|webp|avif|ico|pdf|mp4|webm|mp3|m4a|wav|vtt|srt|woff2?|ttf|otf|txt|xml)'


def tracked():
    return subprocess.check_output(['git', 'ls-files', '-z'], text=True).split('\0')[:-1]


SHARED = 'shared-with-server:'


def patterns():
    """List lines. 'shared-with-server: <exact path>' approves ONE file that lives in a server folder
    but is also loaded by a public page (one copy of shared rules). It is still type- and secret-checked."""
    out, shared = [], set()
    for line in open(CFG, encoding='utf-8'):
        line = line.split('#', 1)[0].strip()
        if line.startswith(SHARED):
            shared.add(line[len(SHARED):].strip())
        elif line:
            out.append(line)
    return out, shared


def match(path, pat):
    if pat.endswith('/'):
        return path.startswith(pat)
    # A pattern without a folder matches top-level files only; a folder pattern covers its subfolders too.
    if '/' not in pat and '/' in path:
        return False
    return fnmatch.fnmatchcase(path, pat)


def prohibited(path, shared=()):
    parts = path.split('/')
    if path not in shared and any(p.lower() in PROHIBITED_DIRS for p in parts[:-1]):
        return 'internal folder'
    name = parts[-1]
    low = name.lower()
    if name == 'CNAME' or name == '.nojekyll':
        return None
    for pat in PROHIBITED_PATHS:
        if fnmatch.fnmatchcase(low, pat.lower()):
            return 'prohibited file type (%s)' % pat
    return None


def jwt_role(token_payload):
    try:
        pad = token_payload + '=' * (-len(token_payload) % 4)
        return json.loads(base64.urlsafe_b64decode(pad)).get('role')
    except Exception:
        return None


def scan(path, data):
    problems, notes = [], []
    try:
        text = data.decode('utf-8')
    except UnicodeDecodeError:
        return problems, notes
    for pat, label in SECRET_PATTERNS:
        if re.search(pat, text):
            (problems if label else notes).append(label or ('public browser key pattern ' + pat[:12]))
    for m in JWT.finditer(text):
        role = jwt_role(m.group(1))
        if role not in ('anon', None):
            problems.append('JWT with role %r (only anon keys may be public)' % role)
    for m in SSN.finditer(text):
        v = m.group(0)
        if v in SSN_TEST_OK or v.startswith('987-65-432') or m.group(1) in ('000', '666') or m.group(1)[0] == '9':
            continue
        problems.append('Social Security number pattern %s-xx-xxxx' % m.group(1))
    return problems, notes


REF_RES = [
    re.compile(r'''(?:src|href|data-src|poster|action|content)\s*=\s*["']([^"'#?]+)'''),
    re.compile(r'''url\(\s*["']?([^"')#?]+)'''),
    re.compile(r'''["'`]((?:\.{0,2}/)?[A-Za-z0-9_./-]+\.''' + WEB_EXT + r''')(?:[?#][^"'`]*)?["'`]'''),
]


def references(path, text):
    base = os.path.dirname(path)
    found = set()
    for rx in REF_RES:
        for m in rx.finditer(text):
            ref = m.group(1).strip()
            if not ref or re.match(r'^[a-z][a-z0-9+.-]*:', ref, re.I) or ref.startswith('//') or '${' in ref or '{{' in ref:
                continue
            p = ref.lstrip('/') if ref.startswith('/') else os.path.normpath(os.path.join(base, ref))
            p = p.replace('\\', '/')
            if p.startswith('../'):
                continue
            found.add(p)
    return found


def main():
    check_only = '--check' in sys.argv
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = tempfile.mkdtemp() if check_only else (args[0] if args else '_site')
    files = tracked()
    tset = set(files)
    pats, shared = patterns()
    for f in sorted(shared):
        if f not in tset:
            errors_pre = 'Shared file not in the repository: %s' % f
            print(errors_pre); sys.exit(1)
        if not f.endswith('.js'):
            print('Only .js files may be shared with the server: %s' % f); sys.exit(1)
    chosen = sorted(set(f for f in files if any(match(f, p) for p in pats)) | shared)
    errors, notes = [], []
    for p in pats:
        if not any(match(f, p) for f in files):
            errors.append('List entry matches nothing in the repository: %s' % p)
    for f in chosen:
        why = prohibited(f, shared)
        if why:
            errors.append('NOT ALLOWED TO PUBLISH %s: %s' % (f, why))
    pub = set(chosen)
    if os.path.exists(out):
        shutil.rmtree(out)
    os.makedirs(out)
    manifest = []
    for f in chosen:
        data = open(f, 'rb').read()
        probs, nts = scan(f, data)
        errors += ['SECRET OR PERSONAL DATA in %s: %s' % (f, p) for p in probs]
        notes += ['%s: %s' % (f, n) for n in nts]
        dest = os.path.join(out, f)
        os.makedirs(os.path.dirname(dest) or out, exist_ok=True)
        with open(dest, 'wb') as fh:
            fh.write(data)
        manifest.append((f, len(data), hashlib.sha256(data).hexdigest()))
        if os.path.splitext(f)[1].lower() in TEXT_EXT:
            for ref in references(f, data.decode('utf-8', 'replace')):
                cands = [ref, ref + '.html', ref.rstrip('/') + '/index.html']
                hit = next((c for c in cands if c in tset), None)
                if hit and hit not in pub:
                    errors.append('MISSING FROM PUBLIC LIST: %s uses %s (in the repo, not published)' % (f, hit))
    open(os.path.join(out, '.nojekyll'), 'w').close()
    print('Published files: %d' % len(manifest))
    for f in sorted(shared):
        print('shared with the server (approved by name): ' + f)
    for f, n, h in manifest:
        print('  %s  %d  %s' % (h[:16], n, f))
    for n in sorted(set(notes)):
        print('note: ' + n)
    if errors:
        print('\nDEPLOYMENT REFUSED (%d problems):' % len(errors))
        for e in sorted(set(errors)):
            print('  - ' + e)
        sys.exit(1)
    print('\nAll checks passed.')


if __name__ == '__main__':
    main()
