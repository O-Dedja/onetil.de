"""Validated source refresh, with honest publication status and atomic writes."""
import argparse
import json
import os
from datetime import UTC, date, datetime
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
    if series in ('wikipedia','san-francisco'):
        from onetil_engine.acquisition.world_hourly import (
            fetch_san_francisco,
            fetch_wikipedia,
        )
        return fetch_wikipedia() if series=='wikipedia' else fetch_san_francisco()
    if series=='bitcoin':
        previous=json.loads(target.read_text())['observations'] if target.exists() else None
        return fetch_bitcoin_daily(previous=previous)
    if series in ('demand','wind'): return fetch_wind_daily() if series=='wind' else fetch_daily()
    if series=='stackoverflow':
        from onetil_engine.acquisition.world_stack import fetch_stack
        return fetch_stack()
    from onetil_engine.acquisition.world_daily import (
        fetch_ice,
        fetch_noise,
        fetch_visitors,
    )
    return {'arctic-ice':fetch_ice,'hong-kong':fetch_visitors,'nyc-noise':fetch_noise}[series]()


PENDING = 75  # source is late or still accumulating: not a failure
MAX_LAG_DAYS = 7  # beyond this, a late daily source is an outage


def overdue(latest, expected):
    return (date.fromisoformat(expected) - date.fromisoformat(latest)).days > MAX_LAG_DAYS


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--series',choices=list(SERIES),default='demand');args=parser.parse_args()
    profile=SERIES[args.series]
    target=ROOT/'data/comparison'/(profile['sourceFile']+'.json')
    artifact=ROOT/'web/public/studies'/(profile['artifact']+'.json')
    status=artifact.with_name(profile['artifact']+'-status.json')
    prior_report=json.loads(status.read_text()) if status.exists() else {}
    now=datetime.now(UTC)
    frequency=profile.get('frequency','daily')
    if frequency=='hourly':
        from datetime import timedelta

        from onetil_engine.acquisition.world_hourly import hour_floor, iso
        expected=iso(hour_floor(now)-timedelta(hours=1))
    else:
        expected=local_yesterday(now,profile['timeZone']).isoformat()
    report={'condition':'ok','frequency':frequency,'checkedAt':now.isoformat(),'requiredDate':expected,'lastAvailableDate':None,'message':''}
    try:
        source=fetch(args.series,target)
        latest=source['observations'][-1]['date']
        report.update(lastAvailableDate=latest,historyCount=len(source['observations']))
        source['provenance'].update(dayTimeZone=profile['timeZone'],expectedObservation=expected,publicationStatus='current' if latest==expected else 'delayed')
        if latest!=expected:
            report.update(condition='delayed',message=(f'The latest complete published hour is {latest}. This source publishes behind real time; forecasts use that actual cutoff and refresh hourly.' if frequency=='hourly' else f'Awaiting the complete local-calendar observation for {expected}; last available complete day is {latest}.'))
            # First seed is an explicitly delayed historical snapshot, never a fake current observation.
            previous=json.loads(artifact.read_text())
            if previous['status']=='ready' and frequency!='hourly':
                write(status,report)
                print(report['message'])
                raise SystemExit(1 if overdue(latest,expected) else PENDING)
            if previous['status']!='ready': report['message']+=' Initial forecasts use only this verified historical cutoff.'
        write(target,source)
        write(status,report)
        print(f"{profile['name']}: {len(source['observations'])} complete observations through {latest}")
    except SourcePending as error:
        report.update(condition=error.condition,message=str(error),lastAvailableDate=error.last or prior_report.get('lastAvailableDate'),historyCount=error.count if error.count is not None else prior_report.get('historyCount'))
        write(status,report)
        print(error)
        raise SystemExit(PENDING if error.condition in ('delayed','insufficient-history','rate-limited','quota-limited','backfilling') else 1) from None
    except Exception as error:  # noqa: BLE001 - isolate external-provider failures and publish an honest failure status.
        previous=json.loads(artifact.read_text())
        latest=previous.get('observations',[])
        report.update(condition='failed',message=f"Source validation failed ({'HTTP '+str(error.code) if isinstance(error,HTTPError) else type(error).__name__}); previous forecasts retained.",lastAvailableDate=latest[-1]['date'] if latest else prior_report.get('lastAvailableDate'),historyCount=prior_report.get('historyCount'))
        write(status,report)
        raise SystemExit(report['message']) from None


if __name__=='__main__':main()
