#!/usr/bin/env python3
"""Disposable local provider validation; no real account, provider, or hosted DB."""
import os, subprocess, tempfile, pathlib, secrets, urllib.request, urllib.error, json, time, socket, sys, re, http.server, threading, shutil, hashlib, tarfile, argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--repo',required=True,type=pathlib.Path,help='Divvy checkout with exact synthetic loopback production build and installed dependencies')
parser.add_argument('--provider-dir',required=True,type=pathlib.Path,help='Directory containing the two pinned official release archives')
parser.add_argument('--pg-bindir',type=pathlib.Path,default=os.environ.get('PG_BINDIR'),help='PostgreSQL17 bin directory (or PG_BINDIR)')
parser.add_argument('--gateway-port',type=int,default=54321,help='Must match the NEXT_PUBLIC_SUPABASE_URL used at build time')
parser.add_argument('--app-port',type=int,default=55625)
parser.add_argument('--pg-port',type=int,default=55621)
parser.add_argument('--auth-port',type=int,default=55622)
parser.add_argument('--rest-port',type=int,default=55623)
args=parser.parse_args()
repo=args.repo.resolve()
assetdir=args.provider_dir.resolve()
if args.pg_bindir is None:parser.error('--pg-bindir or PG_BINDIR is required')
pgbin=pathlib.Path(args.pg_bindir).resolve()
if not all((pgbin/f).is_file() for f in ('initdb','pg_ctl','psql')):parser.error('Missing PostgreSQL binaries')
if not (repo/'.next/BUILD_ID').is_file() or not (repo/'node_modules/next/dist/bin/next').is_file():
    parser.error('Build the candidate locally first with the documented synthetic env and install dependencies')
ports=(args.pg_port,args.auth_port,args.rest_port,args.gateway_port,args.app_port)
if len(set(ports))!=5 or any(p<1024 or p>65535 for p in ports):parser.error('Choose five unique unprivileged loopback ports')
archives={
 'auth-v2.200.0-amd64.tar.xz':'99584134a45538a950f880ed53edc2a08164e08b1d5fd8c61afde968c856bb3f',
 'postgrest-v18.0-linux-static-x86-64.tar.xz':'28729c0247706677e65ceeeea73f39601eddcd86006721593c888dc031e93776'
}
for filename,expected in archives.items():
    with (assetdir/filename).open('rb') as file:
        if hashlib.file_digest(file,'sha256').hexdigest()!=expected:raise SystemExit('Official release checksum mismatch: '+filename)
local_opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
for port in ports:
    with socket.socket() as s:s.bind(('127.0.0.1',port))
pgport, authport, restport, gatewayport, appport=ports
def run(cmd, **opts):
    return subprocess.run(cmd,check=True,**opts)
def psql(content=None,files=()):
    command=[str(pgbin/'psql'),'-qX','-v','ON_ERROR_STOP=1']
    for f in files:command+=['-f',str(f)]
    return run(command,input=content,text=True,env=pgenv,cwd=candidate,capture_output=True)
def request(port,path,payload=None, token=None, status=200):
    headers={'Content-Type':'application/json'}
    if token:headers['Authorization']='Bearer '+token
    if payload is not None:payload=json.dumps(payload).encode()
    req=urllib.request.Request('http://127.0.0.1:%s%s'%(port,path),data=payload,headers=headers)
    try:
        with local_opener.open(req,timeout=4) as response:
            code=response.status;data=response.read()
    except urllib.error.HTTPError as e:
        code=e.code;data=e.read()
    actual=json.loads(data) if data else None
    if isinstance(status,tuple):assert code in status,f'{path} returned HTTP {code}, expected {status}'
    else:assert code==status,f'{path} returned HTTP {code}, expected {status}'
    return actual
def ready(port,path,proc):
    for _ in range(45):
        if proc.poll() is not None:raise RuntimeError('Provider process stopped before readiness')
        try:
            local_opener.open('http://127.0.0.1:%s%s'%(port,path),timeout=.5).close();return
        except Exception:time.sleep(.15)
    raise RuntimeError('Provider readiness timeout')
def rpc(name, payload, actor=None,status=200):
    return request(restport,'/rpc/'+name,payload,actor,status)
class LoopbackGateway(http.server.BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def proxy(self):
        if self.path.startswith('/auth/v1/'):
            port=authport;path=self.path[len('/auth/v1'):]
        elif self.path.startswith('/rest/v1/'):
            port=restport;path=self.path[len('/rest/v1'):]
        else:
            self.send_error(404);return
        body=self.rfile.read(int(self.headers.get('Content-Length','0'))) if self.headers.get('Content-Length') else None
        headers={key:value for key,value in self.headers.items() if key.lower() not in ('host','content-length','connection','transfer-encoding')}
        # This is an opaque test API key, not a fabricated JWT. User bearer
        # tokens are forwarded verbatim from the actual Auth service.
        if headers.get('Authorization')=='Bearer local-build-only':headers.pop('Authorization')
        req=urllib.request.Request(f'http://127.0.0.1:{port}'+path,data=body,headers=headers,method=self.command)
        try:
            response=local_opener.open(req,timeout=15)
        except urllib.error.HTTPError as e:response=e
        except Exception:
            self.send_error(502);return
        with response:
            data=response.read()
            self.send_response(response.status)
            for key,value in response.headers.items():
                if key.lower() not in ('content-length','transfer-encoding','connection','date','server'):
                    self.send_header(key,value)
            self.send_header('Content-Length',str(len(data)));self.end_headers()
            if self.command!='HEAD':self.wfile.write(data)
    do_GET=proxy
    do_POST=proxy
    do_PATCH=proxy
    do_DELETE=proxy
    do_HEAD=proxy

def log(msg):print(msg,flush=True)
with tempfile.TemporaryDirectory(prefix='divvy-provider-') as d:
    temp=pathlib.Path(d);procs=[];logs=[];gateway=None
    root=temp/'providers';root.mkdir()
    candidate=temp/'candidate';candidate.mkdir()
    # All writes happen under this private temp directory. Never load .env files.
    for filename in archives:
        with tarfile.open(assetdir/filename,'r:xz') as bundle:bundle.extractall(root,filter='data')
    for filename in ('package.json','next.config.mjs','lib/previewEnvironment.mjs'):
        (candidate/filename).parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(repo/filename,candidate/filename)
    shutil.copytree(repo/'public',candidate/'public')
    shutil.copytree(repo/'node_modules',candidate/'node_modules',symlinks=True)
    shutil.copytree(repo/'.next',candidate/'.next',ignore=shutil.ignore_patterns('cache','trace','diagnostics'))
    (candidate/'tests/db').mkdir(parents=True)
    for filename in ('fixture.sql','member-departure-fixture.sql'):
        shutil.copy2(repo/'tests/db'/filename,candidate/'tests/db'/filename)
    (candidate/'supabase').mkdir()
    shutil.copytree(repo/'supabase/migrations',candidate/'supabase/migrations')
    shutil.copy2(pathlib.Path(__file__).with_name('test-local-provider-sdk.mjs'),candidate/'provider-sdk.mjs')
    base={'PATH':str(pgbin)+':/usr/bin:/bin','LANG':'C.UTF-8','HOME':str(root)}
    log('Official pinned release checksums verified; private build+fixture copy prepared')
    pw=secrets.token_hex(24);authpw=secrets.token_hex(24);restpw=secrets.token_hex(24);secret=secrets.token_hex(32)
    pgpass=temp/'pgpass';pgpass.write_text(f'127.0.0.1:{pgport}:*:divvy_local:{pw}\n');pgpass.chmod(0o600)
    pwfile=temp/'password';pwfile.write_text(pw+'\n');pwfile.chmod(0o600)
    pgenv=base|{'PGHOST':'127.0.0.1','PGPORT':str(pgport),'PGUSER':'divvy_local','PGDATABASE':'postgres','PGPASSFILE':str(pgpass)}
    started=False
    try:
        run([str(pgbin/'initdb'),'-D',str(temp/'data'),'-U','divvy_local','--no-locale','-E','UTF8','-A','scram-sha-256','--pwfile',str(pwfile)],env=pgenv,stdout=subprocess.DEVNULL)
        run([str(pgbin/'pg_ctl'),'-D',str(temp/'data'),'-l',str(temp/'pg.log'),'-o',f"-p {pgport} -c listen_addresses=127.0.0.1 -c unix_socket_directories=''",'start'],env=pgenv)
        started=True
        psql("create database divvy_test;\n")
        pgenv['PGDATABASE']='divvy_test'
        psql(f"""create role anon nologin;
create role authenticated nologin;
create role postgres nologin;
create role service_role nologin;
create role supabase_auth_admin login password '{authpw}';
create role authenticator login noinherit password '{restpw}';
grant anon,authenticated to authenticator;
create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path=auth,public;
grant usage on schema auth to authenticated,anon;
grant create on database divvy_test to supabase_auth_admin;
""")
        authenv=base|{'GOTRUE_DB_DRIVER':'postgres','GOTRUE_DB_DATABASE_URL':f'postgresql://supabase_auth_admin:{authpw}@127.0.0.1:{pgport}/divvy_test?sslmode=disable','GOTRUE_DB_NAMESPACE':'auth','GOTRUE_API_HOST':'127.0.0.1','PORT':str(authport),'API_EXTERNAL_URL':f'http://127.0.0.1:{authport}','GOTRUE_SITE_URL':'http://127.0.0.1:3000','GOTRUE_JWT_SECRET':secret,'GOTRUE_JWT_AUD':'authenticated','GOTRUE_JWT_DEFAULT_GROUP_NAME':'authenticated','GOTRUE_JWT_EXP':'3600','GOTRUE_EXTERNAL_EMAIL_ENABLED':'true','GOTRUE_MAILER_AUTOCONFIRM':'true','GOTRUE_DISABLE_SIGNUP':'false','GOTRUE_DB_MAX_POOL_SIZE':'4','GOTRUE_LOG_LEVEL':'error','GOTRUE_METRICS_ENABLED':'false'}
        migration=run([str(root/'auth'),'migrate'],env=authenv,cwd=root,capture_output=True,text=True)
        log('Official Auth migrations command PASS')
        authlog=temp/'auth.log'; af=authlog.open('w');logs.append(af)
        auth=subprocess.Popen([str(root/'auth'),'serve'],env=authenv,cwd=root,stdout=af,stderr=subprocess.STDOUT);procs.append(auth)
        try:ready(authport,'/health',auth)
        except Exception:
            raise RuntimeError('Auth readiness failed (private process log not exported)')
        log('AUTH v2.200.0 real binary /health PASS; email autoconfirm isolated')
        identities=[];tokens=[];accounts=[]
        for i in range(1,4):
            email=f'test{i}@example.invalid';password=secrets.token_urlsafe(24)
            signup=request(authport,'/signup',{'email':email,'password':password},status=(200,201))
            session=request(authport,'/token?grant_type=password',{'email':email,'password':password})
            token=session['access_token'];user=request(authport,'/user',token=token)
            assert user['email']==email and user['id']==session['user']['id']
            assert user.get('email_confirmed_at')
            identities.append(user['id']);tokens.append(token);accounts.append({'id':user['id'],'email':email,'password':password})
        a,b,c=identities;at,bt,ct=tokens
        log('AUTH signup + password login + GET /user for 3 synthetic users: PASS (actual tokens, no credentials printed)')
        # Adapt ONLY copied fixture to actual provider auth users. Keep application SQL exact.
        text=(candidate/'tests/db/fixture.sql').read_text()
        text=text.replace('create role anon;\ncreate role authenticated;\n\\ir auth.sql\n','')
        text=re.sub(r"insert into auth\.users select.*?from generate_series\(1,4\) i;\n",'',text,flags=re.S)
        for i,uid in enumerate(identities,1):text=text.replace(f'00000000-0000-0000-0000-00000000000{i}',uid)
        (candidate/'tests/db/provider-fixture.sql').write_text(text)
        fixture=(candidate/'tests/db/member-departure-fixture.sql').read_text().replace('\\ir fixture.sql','\\ir provider-fixture.sql').replace('create role service_role;\n','')
        (candidate/'tests/db/provider-departure-fixture.sql').write_text(fixture)
        files=[candidate/'tests/db/provider-departure-fixture.sql']+sorted((candidate/'supabase/migrations').glob('20261225*.sql'))
        try:psql(files=files)
        except subprocess.CalledProcessError as e:
            raise RuntimeError('Candidate fixture/migration application failed') from None
        log(f'Application fixture with official Auth schema + {len(files)-1} candidate migrations: PASS')
        g='00000000-0000-0000-0000-000000000010';other='00000000-0000-0000-0000-000000000020'
        psql("grant usage on schema public to anon,authenticated;")
        restenv=base|{'PGRST_DB_URI':f'postgresql://authenticator:{restpw}@127.0.0.1:{pgport}/divvy_test?sslmode=disable','PGRST_DB_SCHEMAS':'public','PGRST_DB_ANON_ROLE':'anon','PGRST_JWT_SECRET':secret,'PGRST_JWT_AUD':'authenticated','PGRST_SERVER_HOST':'127.0.0.1','PGRST_SERVER_PORT':str(restport),'PGRST_DB_POOL':'4','PGRST_LOG_LEVEL':'crit'}
        restlog=temp/'rest.log';rf=restlog.open('w');logs.append(rf)
        rest=subprocess.Popen([str(root/'postgrest')],env=restenv,cwd=root,stdout=rf,stderr=subprocess.STDOUT);procs.append(rest)
        try:ready(restport,'/',rest)
        except Exception:
            raise RuntimeError('PostgREST readiness failed (private process log not exported)')
        log('PostgREST v18.0 real binary schema-scoped HTTP readiness PASS')
        issue=rpc('divvy_issue_invite_receipt',{'p_group':g,'p_email':'test2@example.invalid'},at)
        token=issue['token']; assert issue['userId']==a and issue['divvyId']==g
        preview=rpc('divvy_invite_preview_receipt',{'p_token':token},bt);assert preview['userId']==b and preview['divvyId']==g
        denied=rpc('divvy_redeem_invite_receipt',{'p_token':token,'p_group':other},bt,status=(400,409));assert denied['code']=='P1520'
        accepted=rpc('divvy_redeem_invite_receipt',{'p_token':token,'p_group':g},bt);assert accepted['userId']==b and accepted['divvyId']==g
        log('Actual JWT/PostgREST invite issue+preview+wrong-reviewed-group rollback+accept PASS')
        expense='25000000-0000-0000-0000-000000000001'
        psql(f"""insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
values('{expense}','{g}','{b}',10.01,'other','Synthetic history','2026-12-14','BRL');
insert into expensesplits values('{expense}','{b}',10.01);""")
        csvargs={'p_group':g,'p_from':'2026-12-14','p_to':'2026-12-14'}
        balargs={'p_group':g,'p_from':None,'p_to':None,'p_include_payments':True}
        csvbefore=rpc('divvy_expense_csv_snapshot',csvargs,at);before=rpc('divvy_balance_snapshot',balargs,at)
        assert csvbefore['userId']==a and csvbefore['count']==1 and csvbefore['rows'][0]['amount']=='10.01'
        assert before['expenseCount']==1 and before['splitCount']==1 and before['memberCount']==2
        denied=rpc('divvy_balance_snapshot',balargs,ct,status=(400,403));assert denied['code']=='42501'
        denied=rpc('divvy_expense_csv_snapshot',csvargs,ct,status=(400,403));assert denied['code']=='P1491'
        denied=rpc('divvy_balance_snapshot',balargs,None,status=(401,403,404));assert 'code' in denied
        # Corrupt token must fail signature check at HTTP boundary.
        tokenparts=at.split('.'); tokenparts[-1]=('X' if tokenparts[-1][0]!='X' else 'Y')+tokenparts[-1][1:]
        invalid=rpc('divvy_balance_snapshot',balargs,'.'.join(tokenparts),status=401);assert 'code' in invalid
        log('Actual HTTP scoped balance/CSV and outsider/anon/tampered JWT denial PASS')
        status=rpc('divvy_leave_group_status',{'p_divvy_id':g},bt);assert status['state']=='eligible'
        left=rpc('divvy_leave_group',{'p_divvy_id':g},bt);assert left=={'divvyId':g,'userId':b,'departed':True}
        # Authentication persists, RLS access is revoked.
        assert request(authport,'/user',token=bt)['id']==b
        denied=rpc('divvy_balance_snapshot',balargs,bt,status=(400,403));assert denied['code']=='42501'
        denied=rpc('divvy_expense_csv_snapshot',csvargs,bt,status=(400,403));assert denied['code']=='P1491'
        assert request(restport,'/expenses?divvyid=eq.'+g,token=bt)==[]
        after=rpc('divvy_balance_snapshot',balargs,at); csvafter=rpc('divvy_expense_csv_snapshot',csvargs,at)
        assert csvafter==csvbefore and after['expenses']==before['expenses'] and after['splits']==before['splits']
        assert [m['former'] for m in after['members'] if m['user_id']==b]==[True]
        again=rpc('divvy_issue_invite_receipt',{'p_group':g,'p_email':'test2@example.invalid'},at)
        assert rpc('divvy_redeem_invite_receipt',{'p_token':again['token'],'p_group':g},bt)['divvyId']==g
        rejoined=rpc('divvy_balance_snapshot',balargs,at)
        assert rejoined['memberCount']==before['memberCount'] and [m['former'] for m in rejoined['members'] if m['user_id']==b]==[False]
        assert rpc('divvy_expense_csv_snapshot',csvargs,at)==csvbefore
        log('Actual JWT + RLS departure, former access revoked, historical balance/CSV retained, rejoin deduped: PASS')
        # Real app server and the real providers, with a prefix-only loopback gateway.
        assert (candidate/'.next/BUILD_ID').is_file(), 'Build exact candidate first'
        gateway=http.server.ThreadingHTTPServer(('127.0.0.1',gatewayport),LoopbackGateway)
        threaded=threading.Thread(target=gateway.serve_forever,daemon=True);threaded.start()
        node=shutil.which('node')
        appbase=f'http://localhost:{appport}';gatewaybase=f'http://127.0.0.1:{gatewayport}'
        appenv=base|{'PATH':str(pathlib.Path(node).parent)+':'+base['PATH'],'NEXT_TELEMETRY_DISABLED':'1','NODE_ENV':'production','NEXT_PUBLIC_SUPABASE_URL':gatewaybase,'NEXT_PUBLIC_SUPABASE_ANON_KEY':'local-build-only','NEXT_PUBLIC_APP_URL':appbase,'NEXT_PUBLIC_SITE_URL':appbase,'DIVVY_SETTLEMENT_LEDGER_ENABLED':'1','DIVVY_RECURRING_ENABLED':'1','DIVVY_EXPENSE_EDIT_ENABLED':'1','DIVVY_PROFILE_PAYMENT_METHODS_ENABLED':'1'}
        applog=temp/'next.log';nf=applog.open('w');logs.append(nf)
        appproc=subprocess.Popen([node,'node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',str(appport)],cwd=candidate,env=appenv,stdout=nf,stderr=subprocess.STDOUT);procs.append(appproc)
        ready(appport,'/auth/login',appproc)
        sdk=subprocess.run([node,'provider-sdk.mjs'],input=json.dumps({'accounts':accounts,'g':g,'expense':expense,'app':appbase,'gateway':gatewaybase}),text=True,cwd=candidate,env=appenv,capture_output=True)
        for line in sdk.stdout.splitlines():
            if line.endswith(': PASS'):log(line)
        if sdk.returncode:raise RuntimeError('SDK/Next integration assertion failed; private diagnostics excluded')
        log('ALL REQUESTED LOCAL AUTH + POSTGREST + NEXT CHECKS PASS; synthetic DB fixture, no hosted services; not real email/OAuth/MFA/Storage/browser UAT.')
    except Exception as error:
        # No provider body, token, password, cookie, signed URL or SQL log on failure.
        if isinstance(error,AssertionError):
            print('Local provider assertion failed after the last PASS checkpoint.',file=sys.stderr)
        elif isinstance(error,subprocess.CalledProcessError):
            print('Local provider subprocess failed; exit',error.returncode,file=sys.stderr)
        else:print('Local provider gate failed:',type(error).__name__,file=sys.stderr)
        sys.exit(1)
    finally:
        if gateway is not None:gateway.shutdown();gateway.server_close()
        for proc in reversed(procs):
            if proc.poll() is None:
                proc.terminate()
                try:proc.wait(timeout=5)
                except subprocess.TimeoutExpired:proc.kill();proc.wait()
        for f in logs:f.close()
        if started:subprocess.run([str(pgbin/'pg_ctl'),'-D',str(temp/'data'),'-m','fast','stop'],env=pgenv,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
