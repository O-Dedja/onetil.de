"""Validated source refresh, with honest publication status and atomic writes."""
import argparse
import json
import os
from datetime import UTC, datetime
from pathlib import Path
from urllib.error import HTTPError

from onetil_engine.acquisition.bitcoin import fetch_bitcoin_daily
from onetil_engine.acquisition.smard import fetch_daily, fetch_wind_daily
from onetil_engine.acquisition.world_common import SourcePending, local_yesterday
from onetil_engine.comparison_series import SERIES

ROOT=Path(__file__).resolve().parents[1]


def write(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    temporary=path.with_suffix('.tmp');temporary.write_text(json.dumps(data,indent=2,allow_nan=False)+'\n');os.replace(temporary,path)


def fetch(series,target):
    if series=='bitcoin':
        previous=json.loads(target.read_text())['observations'] if target.exists() else None
        return fetch_bitcoin_daily(previous=previous)
    if series in ('demand','wind'): return fetch_wind_daily() if series=='wind' else fetch_daily()
    if series=='stackoverflow':
        from onetil_engine.acquisition.world_stack import fetch_stack
        return fetch_stack()
    if series=='fraser':
        from onetil_engine.acquisition.world_fraser import fetch_fraser
        return fetch_fraser()
    from onetil_engine.acquisition.world_daily import (
        fetch_ice,
        fetch_noise,
        fetch_visitors,
    )
    return {'arctic-ice':fetch_ice,'hong-kong':fetch_visitors,'nyc-noise':fetch_noise}[series]()


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--series',choices=list(SERIES),default='demand');args=parser.parse_args()
    profile=SERIES[args.series]
    target=ROOT/'data/comparison'/(profile['sourceFile']+'.json')
    artifact=ROOT/'web/public/studies'/(profile['artifact']+'.json')
    status=artifact.with_name(profile['artifact']+'-status.json')
    prior_report=json.loads(status.read_text()) if status.exists() else {}
    now=datetime.now(UTC)
    expected=local_yesterday(now,profile['timeZone']).isoformat()
    report={'condition':'ok','checkedAt':now.isoformat(),'requiredDate':expected,'lastAvailableDate':None,'message':''}
    try:
        source=fetch(args.series,target)
        latest=source['observations'][-1]['date']
        report.update(lastAvailableDate=latest,historyCount=len(source['observations']))
        source['provenance'].update(dayTimeZone=profile['timeZone'],expectedObservation=expected,publicationStatus='current' if latest==expected else 'delayed')
        if latest!=expected:
            report.update(condition='delayed',message=f'Awaiting the complete local-calendar observation for {expected}; last available complete day is {latest}.')
            # First seed is an explicitly delayed historical snapshot, never a fake current observation.
            previous=json.loads(artifact.read_text())
            if previous['status']=='ready':
                write(status,report)
                raise SystemExit(report['message'])
            report['message']+=' Initial forecasts use only this verified historical cutoff.'
        write(target,source)
        write(status,report)
        print(f"{profile['name']}: {len(source['observations'])} complete observations through {latest}")
    except SourcePending as error:
        report.update(condition=error.condition,message=str(error),lastAvailableDate=error.last,historyCount=error.count)
        write(status,report)
        raise SystemExit(str(error)) from None
    except Exception as error:  # noqa: BLE001 - isolate external-provider failures and publish an honest failure status.
        previous=json.loads(artifact.read_text())
        latest=previous.get('observations',[])
        report.update(condition='failed',message=f"Source validation failed ({'HTTP '+str(error.code) if isinstance(error,HTTPError) else type(error).__name__}); previous forecasts retained.",lastAvailableDate=latest[-1]['date'] if latest else prior_report.get('lastAvailableDate'),historyCount=prior_report.get('historyCount'))
        write(status,report)
        raise SystemExit(report['message']) from None


if __name__=='__main__':main()
