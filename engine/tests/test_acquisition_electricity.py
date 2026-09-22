from unittest.mock import MagicMock, patch

from onetil_engine.acquisition.electricity import GermanyElectricityDemandSource


@patch("onetil_engine.acquisition.electricity.urllib.request.urlopen")
def test_filters_germany_and_parses_demand(mock_urlopen):
    response = MagicMock()
    response.read.return_value = (
        b"Entity,Code,Month,Electricity demand\n"
        b"Germany,DEU,2020-01,50.5\n"
        b"France,FRA,2020-01,45.0\n"
        b"Germany,DEU,2020-02,51.25\n"
    )
    response.__enter__.return_value = response
    response.__exit__.return_value = False
    mock_urlopen.return_value = response

    raw = GermanyElectricityDemandSource().fetch()

    assert [(point.date, point.value) for point in raw.observations] == [
        ("2020-01-01", 50.5),
        ("2020-02-01", 51.25),
    ]
    assert raw.provenance.units == "terawatt-hours (TWh)"
