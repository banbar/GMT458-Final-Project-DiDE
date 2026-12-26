"""Run a read-only local DiDE workload using one authenticated session."""
import argparse
import csv
from datetime import datetime
import getpass
import http.client
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parent
PATH = '/api/admin/analytics?state=all&eps=2000&min=3'


LOGIN_ERRORS = {
    'wrongPassword': 'DiDE parolası kabul edilmedi. burak hesabının parolasını kontrol et.',
    'totp_gecersiz': 'Parola doğru. DiDE için yeni bir kod gir. Telefon ve Mac saatlerini kontrol et.',
    'totp_gerekli': 'İki aşamalı doğrulama gerekiyor. Kodu girdiysen hesap ayarını kontrol et.',
    'accountNotFound': 'Kullanıcı adı bulunamadı.',
    'kullanici_pasif': 'Hesap pasif.',
    'emailNotVerified': 'E-posta doğrulanmamış.',
}


def api(path, data=None, token=None):
    conn = http.client.HTTPConnection('127.0.0.1', 3000, timeout=10)
    try:
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = 'Bearer ' + token
        conn.request('POST' if data else 'GET', path, json.dumps(data) if data else None, headers)
        response = conn.getresponse()
        if response.status != 200:
            try:
                payload = json.loads(response.read(8192))
            except (ValueError, UnicodeError):
                payload = {}
            code = payload.get('error') if isinstance(payload, dict) else None
            if path == '/api/auth/login' and isinstance(code, str) and code in LOGIN_ERRORS:
                raise ValueError(f'HTTP {response.status} [{code}] {LOGIN_ERRORS[code]}')
            raise ValueError(f'{path} HTTP {response.status} (unknown error)')
        return json.load(response)
    finally:
        conn.close()


def summary(file, users):
    with file.open(encoding='utf-8-sig', newline='') as stream:
        rows = list(csv.DictReader(stream))
    if not rows:
        raise ValueError('Empty JTL file')
    times = sorted(int(r['elapsed']) for r in rows)
    start = min(int(r['timeStamp']) for r in rows)
    end = max(int(r['timeStamp']) + int(r['elapsed']) for r in rows)
    failures = sum(r['success'].lower() != 'true' for r in rows)
    return dict(users=users, peak_threads=max(int(r['grpThreads']) for r in rows),
                samples=len(rows), errors=failures, error_pct=round(100*failures/len(rows), 2),
                mean_ms=round(sum(times)/len(times), 2), p95_ms=times[math.ceil(.95*len(times))-1],
                requests_per_sec=round(1000*len(times)/max(1,end-start), 2))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--full', action='store_true', help='Run 1, 10, 50 and 100 local threads')
    full = parser.parse_args().full
    jmeter = shutil.which('jmeter')
    if not jmeter:
        sys.exit('Run brew install jmeter first.')
    if not sys.stdin.isatty():
        sys.exit('Use an interactive terminal for login.')
    username = input('Supervisor username [burak]: ').strip() or 'burak'
    password = getpass.getpass('DiDE password: ')
    if not password:
        sys.exit('Parola boş. Giriş isteği gönderilmedi.')
    if password != password.strip():
        sys.exit('Parolanın başında veya sonunda boşluk var. Giriş isteği gönderilmedi.')
    totp = ''.join(getpass.getpass('DiDE Authenticator (6 rakam): ').split())
    if len(totp) != 6 or not totp.isascii() or not totp.isdigit():
        sys.exit('Kod 6 rakam olmalı. Giriş isteği gönderilmedi.')
    result = api('/api/auth/login',dict(usernameOrEmail=username,password=password,totp=totp))
    token = result.get('token')
    if not token or result.get('user',{}).get('role') not in ('supervisor','admin'):
        sys.exit('Supervisor login failed.')
    points = api(PATH,token=token)['points']
    if not points or not all('cluster' in p for p in points):
        sys.exit('No usable DBSCAN result.')
    print('Preflight OK | points:',len(points),'| clusters:',len({p['cluster'] for p in points if p['cluster'] is not None}))
    out = ROOT/'runs'/(datetime.now().strftime('%Y%m%d-%H%M%S') + ('-full' if full else '-smoke'))
    out.mkdir(parents=True)
    print('Results:',out)
    for users in ([1,10,50,100] if full else [1]):
        folder = out/f'u{users}'
        folder.mkdir()
        cmd = [jmeter,'-n','-t',str(ROOT/'analytics.jmx'),'-l','samples.jtl','-j','jmeter.log',
               '-e','-o','html',f'-Jusers={users}',f'-Jexpected={len(points)}',
               '-Jseconds=30' if full else '-Jseconds=5','-Jramp=5' if full else '-Jramp=1',
               '-Jjmeter.save.saveservice.output_format=csv','-Jjmeter.save.saveservice.print_field_names=true',
               '-Jjmeter.save.saveservice.timestamp_format=ms','-Jjmeter.save.saveservice.thread_counts=true',
               '-Jjmeter.save.saveservice.requestHeaders=false','-Jjmeter.save.saveservice.response_data=false']
        subprocess.run(cmd,cwd=folder,env=dict(os.environ,DIDE_JMETER_TOKEN=token),check=True)
        row = summary(folder/'samples.jtl',users)
        row['points']=len(points)
        with (out/'summary.csv').open('a',newline='') as f:
            writer=csv.DictWriter(f,fieldnames=row)
            if users==1:
                writer.writeheader()
            writer.writerow(row)
        print(row)
        print('Report:',folder/'html'/'index.html')
        if row['errors'] or row['peak_threads'] != users:
            sys.exit('Check the report before increasing the load.')
        if full and users<100:
            time.sleep(5)
    print('PASS',out/'summary.csv')


if __name__=='__main__':
    try:
        main()
    except (OSError,ValueError,KeyError,subprocess.CalledProcessError,http.client.HTTPException) as error:
        sys.exit(str(error))
