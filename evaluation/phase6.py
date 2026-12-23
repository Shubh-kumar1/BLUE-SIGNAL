"""Only called from the isolated local.py PostgreSQL harness."""
import concurrent.futures, threading, time, requests, psycopg

def measure(dsn,base,tokens):
    assert base=="http://127.0.0.1:18421" and "@127.0.0.1:" in dsn
    with psycopg.connect(dsn) as db:
        db.execute("""insert into posts(user_id,title,description)
          select (select id from users where username=case when n<=10 then 'citizentest' else 'authoritytest' end),
          'QA','Synthetic report '||n from generate_series(1,1000) n""")
        db.execute("insert into reports(user_id,post_id) select user_id,id from posts where user_id=(select id from users where username='citizentest') or id<=100")
    local=threading.local()
    def request(i):
        if not hasattr(local,'session'):
            local.session=requests.Session()
        url='/api/users/citizentest' if i%2 else '/api/auth/authority/hotspots'
        start=time.perf_counter()
        res=local.session.get(base+url,headers={'Authorization':'Bearer '+tokens[i%2]},timeout=20)
        res.raise_for_status()
        data=res.json()
        if i%2:
            assert len(data['user']['posts'])==10 and all(p['username']=='citizentest' for p in data['user']['posts'])
        else:
            assert len(data['hotspots'])==100
        return (time.perf_counter()-start)*1000
    output=[]
    for clients in [1,10,20]:
        with concurrent.futures.ThreadPoolExecutor(clients) as pool:
            list(pool.map(request,range(2*clients)))
            start=time.perf_counter()
            times=sorted(pool.map(request,range(300)))
            output.append(dict(clients=clients,passed=len(times),rps=round(300/(time.perf_counter()-start),2),p95_ms=round(times[284],2)))
    return output
