#!/root/pinmoo-acme-dns/venv/bin/python
import csv
import json
import os
import subprocess
import sys
import time

from aliyunsdkcore.client import AcsClient
from aliyunsdkalidns.request.v20150109.AddDomainRecordRequest import AddDomainRecordRequest
from aliyunsdkalidns.request.v20150109.DeleteDomainRecordRequest import DeleteDomainRecordRequest
from aliyunsdkalidns.request.v20150109.DescribeDomainRecordsRequest import DescribeDomainRecordsRequest

ZONE = 'acme-validation.pinmooconsulting.com'
RR = '_acme-challenge'

with open('/root/pinmoo-acme-dns/accesskey.csv', encoding='utf-8-sig', newline='') as source:
    credentials = next(csv.DictReader(source))
client = AcsClient(credentials['AccessKey ID'], credentials['AccessKey Secret'], 'cn-hangzhou')

def call(request):
    return json.loads(client.do_action_with_exception(request))

def list_records(zone):
    request = DescribeDomainRecordsRequest()
    request.set_DomainName(zone)
    return call(request)

def main():
    mode = sys.argv[1]
    if mode == 'check':
        list_records(ZONE)
        print('validation zone read: allowed')
        try:
            list_records('pinmooconsulting.com')
        except Exception as error:
            if getattr(error, 'error_code', None) != 'Forbidden.RAM':
                raise
            print('parent zone read: denied')
            return
        raise RuntimeError('Parent zone read unexpectedly allowed')
    domain = os.environ.get('CERTBOT_DOMAIN', '')
    if domain not in ('pinmooconsulting.com', '*.pinmooconsulting.com', ZONE):
        raise ValueError('Unexpected certificate domain')
    if mode == 'auth':
        value = os.environ['CERTBOT_VALIDATION']
        request = AddDomainRecordRequest()
        request.set_DomainName(ZONE)
        request.set_RR(RR)
        request.set_Type('TXT')
        request.set_Value(value)
        record_id = call(request)['RecordId']
        try:
            for _ in range(60):
                result = subprocess.run(['dig', '+short', '+time=3', '+tries=1', '@223.5.5.5', 'TXT', RR + '.' + ZONE], capture_output=True, text=True, timeout=6)
                if '"' + value + '"' in result.stdout:
                    print(record_id)
                    return
                time.sleep(5)
        except Exception:
            cleanup(record_id)
            raise
        cleanup(record_id)
        raise RuntimeError('DNS propagation timed out')
    if mode == 'cleanup':
        cleanup(os.environ['CERTBOT_AUTH_OUTPUT'].strip())
        return
    raise ValueError('Unknown operation')

def cleanup(record_id):
    if not record_id.isdigit():
        raise ValueError('Invalid record ID')
    request = DeleteDomainRecordRequest()
    request.set_RecordId(record_id)
    call(request)

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(type(error).__name__ + ': ' + str(error), file=sys.stderr)
        sys.exit(1)
